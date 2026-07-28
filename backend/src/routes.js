const express = require("express");
const {
    createHttpError,
    normalizeDocumentFilters,
    normalizeSubjectFilters,
    sanitizeText,
    normalizeTags,
    isSafeImagePath,
    isAllowedValue,
    isHexColor,
    parsePositiveInteger,
    stripDangerousKeys,
    authenticateAdmin,
    hasValidAdminAccess,
} = require("./utils");
const { config } = require("./config");
const { DOCUMENT_STATUSES, DOCUMENT_COLLECTIONS, DOCUMENT_ICONS, SUBJECT_ICONS } = require("./models");

const writeLimiter = require("./utils").createRateLimiter({
    windowMs: config.rateLimitWindowMs,
    max: config.writeRateLimitMax,
});

function parseDocumentInput(body, { partial = false } = {}) {
    const input = stripDangerousKeys(body || {});
    const output = {};

    if (!partial || input.sourceId !== undefined) {
        output.sourceId = sanitizeText(input.sourceId, { maxLength: 80 });
    }

    if (!partial || input.collection !== undefined) {
        output.collection = sanitizeText(input.collection, { maxLength: 32 });
    }

    if (!partial || input.docNumber !== undefined) {
        output.docNumber = sanitizeText(input.docNumber, { maxLength: 32 });
    }

    if (!partial || input.title !== undefined) {
        output.title = sanitizeText(input.title, { maxLength: 160 });
    }

    if (!partial || input.description !== undefined) {
        output.description = sanitizeText(input.description, { maxLength: 1000 });
    }

    if (!partial || input.status !== undefined) {
        output.status = sanitizeText(input.status, { maxLength: 24 });
    }

    if (!partial || input.tags !== undefined) {
        output.tags = normalizeTags(input.tags);
    }

    if (!partial || input.modifiedAgo !== undefined) {
        const modifiedAgo = sanitizeText(input.modifiedAgo, { maxLength: 32 });
        output.modifiedAgo = modifiedAgo || (partial ? undefined : "Just now");
    }

    if (!partial || input.trending !== undefined) {
        output.trending = Boolean(input.trending);
    }

    if (!partial || input.locked !== undefined) {
        output.locked = Boolean(input.locked);
    }

    if (!partial || input.image !== undefined) {
        const image = sanitizeText(input.image, { maxLength: 255 });
        if (image) {
            output.image = image;
        } else if (!partial) {
            output.image = undefined;
        }
    }

    if (!partial || input.icon !== undefined) {
        const icon = sanitizeText(input.icon, { maxLength: 24 });
        if (icon) {
            output.icon = icon;
        } else if (!partial) {
            output.icon = undefined;
        }
    }

    if (!partial || input.year !== undefined) {
        if (input.year !== undefined && input.year !== "") {
            output.year = parsePositiveInteger(input.year, undefined, { min: 1, max: 12 });
        } else if (!partial) {
            output.year = undefined;
        }
    }

    if (!partial || input.sortOrder !== undefined) {
        if (input.sortOrder !== undefined && input.sortOrder !== "") {
            output.sortOrder = parsePositiveInteger(input.sortOrder, 0, { min: 0, max: 100000 });
        } else if (!partial) {
            output.sortOrder = 0;
        }
    }

    return output;
}

function validateDocumentInput(input, { partial = false } = {}) {
    const errors = [];

    if (!partial && !input.sourceId) {
        errors.push("sourceId is required");
    }

    if (!partial && !input.collection) {
        errors.push("collection is required");
    } else if (input.collection && !isAllowedValue(input.collection, DOCUMENT_COLLECTIONS)) {
        errors.push(`collection must be one of: ${DOCUMENT_COLLECTIONS.join(", ")}`);
    }

    if (!partial && !input.docNumber) {
        errors.push("docNumber is required");
    }

    if (!partial && !input.title) {
        errors.push("title is required");
    }

    if (!partial && !input.description) {
        errors.push("description is required");
    }

    if (!partial && !input.status) {
        errors.push("status is required");
    } else if (input.status && !isAllowedValue(input.status, DOCUMENT_STATUSES)) {
        errors.push(`status must be one of: ${DOCUMENT_STATUSES.join(", ")}`);
    }

    if (partial && Object.prototype.hasOwnProperty.call(input, "sourceId") && input.sourceId === "") {
        errors.push("sourceId cannot be empty");
    }

    if (partial && Object.prototype.hasOwnProperty.call(input, "collection") && input.collection === "") {
        errors.push("collection cannot be empty");
    }

    if (partial && Object.prototype.hasOwnProperty.call(input, "docNumber") && input.docNumber === "") {
        errors.push("docNumber cannot be empty");
    }

    if (partial && Object.prototype.hasOwnProperty.call(input, "title") && input.title === "") {
        errors.push("title cannot be empty");
    }

    if (partial && Object.prototype.hasOwnProperty.call(input, "description") && input.description === "") {
        errors.push("description cannot be empty");
    }

    if (partial && Object.prototype.hasOwnProperty.call(input, "status") && input.status === "") {
        errors.push("status cannot be empty");
    }

    if (input.tags && (!Array.isArray(input.tags) || input.tags.length > 12)) {
        errors.push("tags must be an array with at most 12 items");
    }

    if (partial && Object.prototype.hasOwnProperty.call(input, "modifiedAgo") && input.modifiedAgo === "") {
        errors.push("modifiedAgo cannot be empty");
    }

    if (partial && Object.prototype.hasOwnProperty.call(input, "icon") && input.icon === "") {
        errors.push("icon cannot be empty");
    }

    if (input.image !== undefined && input.image && !isSafeImagePath(input.image)) {
        errors.push("image must be a relative path or https URL");
    }

    if (input.icon !== undefined && input.icon && !isAllowedValue(input.icon, DOCUMENT_ICONS)) {
        errors.push(`icon must be one of: ${DOCUMENT_ICONS.join(", ")}`);
    }

    if (input.year !== undefined && input.year !== null && input.year !== "" && Number.isNaN(Number(input.year))) {
        errors.push("year must be a number");
    }

    if (errors.length > 0) {
        throw createHttpError(400, "Invalid document payload", errors);
    }

    return input;
}

function validateSubject(subject) {
    const errors = [];

    if (!subject.sourceId) {
        errors.push("sourceId is required");
    }

    if (!subject.inventoryId) {
        errors.push("inventoryId is required");
    }

    if (!subject.title) {
        errors.push("title is required");
    }

    if (!subject.description) {
        errors.push("description is required");
    }

    if (!subject.iconName) {
        errors.push("iconName is required");
    } else if (!isAllowedValue(subject.iconName, SUBJECT_ICONS)) {
        errors.push(`iconName must be one of: ${SUBJECT_ICONS.join(", ")}`);
    }

    if (!subject.volumeLabel) {
        errors.push("volumeLabel is required");
    }

    if (!subject.headerColor) {
        errors.push("headerColor is required");
    } else if (!isHexColor(subject.headerColor)) {
        errors.push("headerColor must be a hex color");
    }

    if (errors.length > 0) {
        throw createHttpError(400, "Invalid subject payload", errors);
    }

    return subject;
}

function createRoutes(store) {
    const router = express.Router();

    const adminAuth = authenticateAdmin(config);

    router.get("/overview", async (req, res, next) => {
        try {
            const overview = await store.getOverview();
            res.json({
                ok: true,
                data: overview,
            });
        } catch (error) {
            next(error);
        }
    });

    router.get("/inventory", async (req, res, next) => {
        try {
            res.json({
                ok: true,
                data: store.getInventories(),
            });
        } catch (error) {
            next(error);
        }
    });

    router.get("/subjects", async (req, res, next) => {
        try {
            const filters = normalizeSubjectFilters(req.query);
            const result = await store.listSubjects(filters);
            res.json({
                ok: true,
                data: result.data.map((subject) => store.serializeSubject(subject)),
                meta: result.meta,
            });
        } catch (error) {
            next(error);
        }
    });

    router.get("/subjects/:id", async (req, res, next) => {
        try {
            const subject = await store.getSubjectById(sanitizeText(req.params.id, { maxLength: 80 }));
            if (!subject) {
                throw createHttpError(404, "Subject not found");
            }

            res.json({
                ok: true,
                data: store.serializeSubject(subject),
            });
        } catch (error) {
            next(error);
        }
    });

    router.get("/documents", async (req, res, next) => {
        try {
            const filters = normalizeDocumentFilters(req.query);
            const canViewLocked = hasValidAdminAccess(req, config);
            const result = await store.listDocuments(filters);
            const documents = result.data.map((document) => store.serializeDocument(document, { canViewLocked }));

            res.json({
                ok: true,
                data: documents,
                meta: result.meta,
            });
        } catch (error) {
            next(error);
        }
    });

    router.get("/documents/:id", async (req, res, next) => {
        try {
            const sourceId = sanitizeText(req.params.id, { maxLength: 80 });
            const document = await store.getDocumentById(sourceId);

            if (!document) {
                throw createHttpError(404, "Document not found");
            }

            const canViewLocked = hasValidAdminAccess(req, config);

            if (document.locked && !canViewLocked) {
                throw createHttpError(404, "Document not found");
            }

            res.json({
                ok: true,
                data: store.serializeDocument(document, { canViewLocked: true }),
            });
        } catch (error) {
            next(error);
        }
    });

    router.post("/documents", writeLimiter, adminAuth, async (req, res, next) => {
        try {
            const document = validateDocumentInput(parseDocumentInput(req.body, { partial: false }));

            if (!document.sourceId) {
                throw createHttpError(400, "sourceId is required");
            }

            const saved = await store.createDocument(document);

            res.status(201).json({
                ok: true,
                data: store.serializeDocument(saved, { canViewLocked: true }),
            });
        } catch (error) {
            next(error);
        }
    });

    router.patch("/documents/:id", writeLimiter, adminAuth, async (req, res, next) => {
        try {
            const sourceId = sanitizeText(req.params.id, { maxLength: 80 });
            const input = validateDocumentInput(parseDocumentInput(req.body, { partial: true }), {
                partial: true,
            });

            if (input.sourceId && input.sourceId !== sourceId) {
                throw createHttpError(400, "sourceId cannot be changed");
            }

            const existing = await store.getDocumentById(sourceId);
            if (!existing) {
                throw createHttpError(404, "Document not found");
            }

            const updated = await store.updateDocument(sourceId, input);
            res.json({
                ok: true,
                data: store.serializeDocument(updated, { canViewLocked: true }),
            });
        } catch (error) {
            next(error);
        }
    });

    router.delete("/documents/:id", writeLimiter, adminAuth, async (req, res, next) => {
        try {
            const sourceId = sanitizeText(req.params.id, { maxLength: 80 });
            const removed = await store.deleteDocument(sourceId);

            if (!removed) {
                throw createHttpError(404, "Document not found");
            }

            res.json({
                ok: true,
                data: store.serializeDocument(removed, { canViewLocked: true }),
            });
        } catch (error) {
            next(error);
        }
    });

    router.get("/search", async (req, res, next) => {
        try {
            const filters = normalizeDocumentFilters({
                ...req.query,
                collection: undefined,
            });

            const result = await store.listDocuments(filters);
            const canViewLocked = hasValidAdminAccess(req, config);
            const documents = result.data.map((document) => store.serializeDocument(document, { canViewLocked }));

            res.json({
                ok: true,
                data: documents,
                meta: result.meta,
            });
        } catch (error) {
            next(error);
        }
    });

    return router;
}

module.exports = {
    createRoutes,
    parseDocumentInput,
    validateDocumentInput,
    validateSubject,
};

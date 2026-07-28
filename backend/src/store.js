const { mongoose, Document, Subject } = require("./models");
const { clone, escapeRegExp } = require("./utils");
const { inventoryItems, documents: seedDocuments, subjects: seedSubjects } = require("./seed");

function normalizeLimit(limit, fallback = 12, max = 50) {
    const parsed = Number.parseInt(limit, 10);

    if (Number.isNaN(parsed)) {
        return fallback;
    }

    return Math.min(Math.max(parsed, 1), max);
}

function normalizePage(page, fallback = 1) {
    const parsed = Number.parseInt(page, 10);
    if (Number.isNaN(parsed) || parsed < 1) {
        return fallback;
    }
    return parsed;
}

function matchesText(value, query) {
    if (!query) {
        return true;
    }

    return String(value || "").toLowerCase().includes(query.toLowerCase());
}

function matchesDocumentCriteria(document, criteria = {}) {
    if (criteria.collection && document.collection !== criteria.collection) {
        return false;
    }

    if (criteria.year !== undefined && criteria.year !== null && Number(document.year) !== Number(criteria.year)) {
        return false;
    }

    if (criteria.locked !== undefined && Boolean(document.locked) !== Boolean(criteria.locked)) {
        return false;
    }

    if (criteria.trending !== undefined && Boolean(document.trending) !== Boolean(criteria.trending)) {
        return false;
    }

    if (criteria.query) {
        const query = String(criteria.query).toLowerCase();
        const haystack = [
            document.docNumber,
            document.title,
            document.description,
            ...(Array.isArray(document.tags) ? document.tags : []),
        ]
            .join(" ")
            .toLowerCase();

        if (!haystack.includes(query)) {
            return false;
        }
    }

    return true;
}

function matchesSubjectCriteria(subject, criteria = {}) {
    if (criteria.inventoryId && subject.inventoryId !== criteria.inventoryId) {
        return false;
    }

    if (criteria.query) {
        const query = String(criteria.query).toLowerCase();
        const haystack = [
            subject.title,
            subject.description,
            subject.volumeLabel,
            subject.inventoryId,
        ]
            .join(" ")
            .toLowerCase();

        if (!haystack.includes(query)) {
            return false;
        }
    }

    return true;
}

function serializeDocument(document, { canViewLocked = false } = {}) {
    if (!document) {
        return null;
    }

    const locked = Boolean(document.locked);
    const restricted = locked && !canViewLocked;

    return {
        id: document.sourceId,
        collection: document.collection,
        docNumber: document.docNumber,
        title: document.title,
        description: restricted ? "Restricted document." : document.description,
        status: locked ? "Locked" : document.status,
        tags: restricted ? [] : Array.isArray(document.tags) ? document.tags : [],
        modifiedAgo: document.modifiedAgo,
        trending: Boolean(document.trending),
        locked,
        image: restricted ? undefined : document.image,
        icon: document.icon,
        year: document.year,
        sortOrder: document.sortOrder ?? 0,
    };
}

function serializeSubject(subject) {
    if (!subject) {
        return null;
    }

    return {
        id: subject.sourceId,
        inventoryId: subject.inventoryId,
        title: subject.title,
        description: subject.description,
        iconName: subject.iconName,
        volumeLabel: subject.volumeLabel,
        headerColor: subject.headerColor,
        sortOrder: subject.sortOrder ?? 0,
    };
}

function createMemoryStore() {
    let documents = clone(seedDocuments);
    let subjects = clone(seedSubjects);

    return {
        mode: "memory",
        async bootstrap() {
            return {
                documents: documents.length,
                subjects: subjects.length,
            };
        },
        async close() {},
        getInventories() {
            return clone(inventoryItems);
        },
        async listDocuments(criteria = {}) {
            const filtered = documents
                .filter((document) => matchesDocumentCriteria(document, criteria))
                .sort((a, b) => {
                    const orderDiff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
                    if (orderDiff !== 0) {
                        return orderDiff;
                    }
                    return String(a.title).localeCompare(String(b.title));
                });

            const page = normalizePage(criteria.page);
            const limit = normalizeLimit(criteria.limit);
            const total = filtered.length;
            const totalPages = Math.max(1, Math.ceil(total / limit));
            const currentPage = Math.min(page, totalPages);
            const start = (currentPage - 1) * limit;

            return {
                data: filtered.slice(start, start + limit),
                meta: {
                    total,
                    page: currentPage,
                    limit,
                    totalPages,
                },
            };
        },
        async getDocumentById(sourceId) {
            return documents.find((document) => document.sourceId === sourceId) || null;
        },
        async createDocument(input) {
            const existingIndex = documents.findIndex((document) => document.sourceId === input.sourceId);
            if (existingIndex >= 0) {
                documents[existingIndex] = {
                    ...documents[existingIndex],
                    ...clone(input),
                };
                return documents[existingIndex];
            }

            const document = clone(input);
            documents.push(document);
            return document;
        },
        async updateDocument(sourceId, input) {
            const existingIndex = documents.findIndex((document) => document.sourceId === sourceId);
            if (existingIndex < 0) {
                return null;
            }

            documents[existingIndex] = {
                ...documents[existingIndex],
                ...clone(input),
            };

            return documents[existingIndex];
        },
        async deleteDocument(sourceId) {
            const existingIndex = documents.findIndex((document) => document.sourceId === sourceId);
            if (existingIndex < 0) {
                return null;
            }

            const [removed] = documents.splice(existingIndex, 1);
            return removed;
        },
        async listSubjects(criteria = {}) {
            const filtered = subjects
                .filter((subject) => matchesSubjectCriteria(subject, criteria))
                .sort((a, b) => {
                    const orderDiff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
                    if (orderDiff !== 0) {
                        return orderDiff;
                    }
                    return String(a.title).localeCompare(String(b.title));
                });

            return {
                data: filtered,
                meta: {
                    total: filtered.length,
                },
            };
        },
        async getSubjectById(sourceId) {
            return subjects.find((subject) => subject.sourceId === sourceId) || null;
        },
        async getOverview() {
            return {
                documents: documents.length,
                subjects: subjects.length,
                inventoryItems: inventoryItems.length,
                lockedDocuments: documents.filter((document) => document.locked).length,
                trendingDocuments: documents.filter((document) => document.trending).length,
            };
        },
        serializeDocument,
        serializeSubject,
    };
}

function buildMongoDocumentQuery(criteria = {}) {
    const query = {};

    if (criteria.collection) {
        query.collection = criteria.collection;
    }

    if (criteria.year !== undefined && criteria.year !== null) {
        query.year = Number(criteria.year);
    }

    if (criteria.locked !== undefined) {
        query.locked = Boolean(criteria.locked);
    }

    if (criteria.trending !== undefined) {
        query.trending = Boolean(criteria.trending);
    }

    if (criteria.query) {
        const regex = new RegExp(escapeRegExp(String(criteria.query)), "i");
        query.$and = query.$and || [];
        query.$and.push({
            $or: [
                { docNumber: regex },
                { title: regex },
                { description: regex },
                { tags: regex },
            ],
        });
    }

    return query;
}

function createMongoStore() {
    return {
        mode: "mongo",
        async bootstrap() {
            const documentBulkOps = seedDocuments.map((document) => ({
                updateOne: {
                    filter: { sourceId: document.sourceId },
                    update: { $setOnInsert: document },
                    upsert: true,
                },
            }));

            const subjectBulkOps = seedSubjects.map((subject) => ({
                updateOne: {
                    filter: { sourceId: subject.sourceId },
                    update: { $setOnInsert: subject },
                    upsert: true,
                },
            }));

            if (documentBulkOps.length > 0) {
                await Document.bulkWrite(documentBulkOps, { ordered: false });
            }

            if (subjectBulkOps.length > 0) {
                await Subject.bulkWrite(subjectBulkOps, { ordered: false });
            }

            return {
                documents: await Document.countDocuments(),
                subjects: await Subject.countDocuments(),
            };
        },
        async close() {
            await mongoose.disconnect();
        },
        getInventories() {
            return clone(inventoryItems);
        },
        async listDocuments(criteria = {}) {
            const query = buildMongoDocumentQuery(criteria);
            const page = normalizePage(criteria.page);
            const limit = normalizeLimit(criteria.limit);
            const skip = (page - 1) * limit;

            const [items, total] = await Promise.all([
                Document.find(query)
                    .sort({ sortOrder: 1, title: 1 })
                    .skip(skip)
                    .limit(limit)
                    .lean({ getters: true }),
                Document.countDocuments(query),
            ]);

            const totalPages = Math.max(1, Math.ceil(total / limit));
            return {
                data: items,
                meta: {
                    total,
                    page: Math.min(page, totalPages),
                    limit,
                    totalPages,
                },
            };
        },
        async getDocumentById(sourceId) {
            return Document.findOne({ sourceId }).lean({ getters: true });
        },
        async createDocument(input) {
            return Document.findOneAndUpdate(
                { sourceId: input.sourceId },
                { $set: input },
                {
                    new: true,
                    upsert: true,
                    runValidators: true,
                    setDefaultsOnInsert: true,
                }
            ).lean({ getters: true });
        },
        async updateDocument(sourceId, input) {
            return Document.findOneAndUpdate(
                { sourceId },
                { $set: input },
                {
                    new: true,
                    runValidators: true,
                }
            ).lean({ getters: true });
        },
        async deleteDocument(sourceId) {
            return Document.findOneAndDelete({ sourceId }).lean({ getters: true });
        },
        async listSubjects(criteria = {}) {
            const query = {};

            if (criteria.inventoryId) {
                query.inventoryId = criteria.inventoryId;
            }

            if (criteria.query) {
                const regex = new RegExp(escapeRegExp(String(criteria.query)), "i");
                query.$or = [
                    { title: regex },
                    { description: regex },
                    { volumeLabel: regex },
                    { inventoryId: regex },
                ];
            }

            const items = await Subject.find(query)
                .sort({ sortOrder: 1, title: 1 })
                .lean({ getters: true });

            return {
                data: items,
                meta: {
                    total: items.length,
                },
            };
        },
        async getSubjectById(sourceId) {
            return Subject.findOne({ sourceId }).lean({ getters: true });
        },
        async getOverview() {
            const [documents, lockedDocuments, trendingDocuments, subjects, inventoryCount] =
                await Promise.all([
                    Document.countDocuments(),
                    Document.countDocuments({ locked: true }),
                    Document.countDocuments({ trending: true }),
                    Subject.countDocuments(),
                    Promise.resolve(inventoryItems.length),
                ]);

            return {
                documents,
                subjects,
                inventoryItems: inventoryCount,
                lockedDocuments,
                trendingDocuments,
            };
        },
        serializeDocument,
        serializeSubject,
    };
}

module.exports = {
    createMemoryStore,
    createMongoStore,
    serializeDocument,
    serializeSubject,
    matchesDocumentCriteria,
    matchesSubjectCriteria,
};

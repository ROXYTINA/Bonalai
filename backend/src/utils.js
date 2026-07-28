const crypto = require("crypto");

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function createHttpError(status, message, details) {
    const error = new Error(message);
    error.status = status;
    if (details !== undefined) {
        error.details = details;
    }
    return error;
}

function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sanitizeText(value, { maxLength = 255 } = {}) {
    if (value === undefined || value === null) {
        return "";
    }

    const text = String(value).replace(/[\u0000-\u001F\u007F]/g, "").trim();
    return text.slice(0, maxLength);
}

function sanitizeMaybeString(value, options) {
    const text = sanitizeText(value, options);
    return text.length > 0 ? text : undefined;
}

function normalizeTags(value, maxItems = 12) {
    if (!Array.isArray(value)) {
        return [];
    }

    return value
        .map((tag) => sanitizeText(tag, { maxLength: 40 }))
        .filter(Boolean)
        .slice(0, maxItems);
}

function isSafeImagePath(value) {
    if (typeof value !== "string" || value.length === 0) {
        return false;
    }

    return /^\/[A-Za-z0-9_./-]+$/.test(value) || /^https:\/\/[A-Za-z0-9.-]+(?:\/[A-Za-z0-9_./?=&%-]*)?$/.test(value);
}

function isHexColor(value) {
    return typeof value === "string" && /^#[0-9A-Fa-f]{3,8}$/.test(value);
}

function isAllowedValue(value, allowedValues) {
    return allowedValues.includes(value);
}

function parsePositiveInteger(value, fallback, { min = 1, max = Number.MAX_SAFE_INTEGER } = {}) {
    const parsed = Number.parseInt(value, 10);

    if (Number.isNaN(parsed)) {
        return fallback;
    }

    if (parsed < min) {
        return min;
    }

    if (parsed > max) {
        return max;
    }

    return parsed;
}

function parseBoolean(value) {
    if (typeof value === "boolean") {
        return value;
    }

    if (value === undefined || value === null) {
        return false;
    }

    return ["1", "true", "yes", "on"].includes(String(value).trim().toLowerCase());
}

function normalizeDocumentFilters(input = {}) {
    const filters = {
        collection: sanitizeMaybeString(input.collection, { maxLength: 32 }),
        inventoryId: sanitizeMaybeString(input.inventoryId, { maxLength: 32 }),
        query: sanitizeMaybeString(input.q ?? input.query, { maxLength: 100 }),
        page: parsePositiveInteger(input.page, 1, { min: 1, max: 1000000 }),
        limit: parsePositiveInteger(input.limit, 12, { min: 1, max: 50 }),
    };

    if (input.year !== undefined && input.year !== "") {
        filters.year = parsePositiveInteger(input.year, undefined, { min: 1, max: 12 });
    }

    if (input.locked !== undefined && input.locked !== "") {
        filters.locked = parseBoolean(input.locked);
    }

    if (input.trending !== undefined && input.trending !== "") {
        filters.trending = parseBoolean(input.trending);
    }

    return filters;
}

function normalizeSubjectFilters(input = {}) {
    return {
        inventoryId: sanitizeMaybeString(input.inventoryId, { maxLength: 32 }),
        query: sanitizeMaybeString(input.q ?? input.query, { maxLength: 100 }),
    };
}

function paginate(items, page = 1, limit = 12) {
    const safePage = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
    const safeLimit = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 12;
    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / safeLimit));
    const currentPage = Math.min(safePage, totalPages);
    const start = (currentPage - 1) * safeLimit;
    const data = items.slice(start, start + safeLimit);

    return {
        data,
        meta: {
            total,
            page: currentPage,
            limit: safeLimit,
            totalPages,
            hasNextPage: currentPage < totalPages,
            hasPreviousPage: currentPage > 1,
        },
    };
}

function computeRelativeLabel(date) {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
        return "Just now";
    }

    const diff = Math.max(0, Date.now() - date.getTime());
    const seconds = Math.floor(diff / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);
    const weeks = Math.floor(days / 7);
    const months = Math.floor(days / 30);
    const years = Math.floor(days / 365);

    if (seconds < 60) {
        return "Just now";
    }

    if (minutes < 60) {
        return `${minutes}m ago`;
    }

    if (hours < 24) {
        return `${hours}h ago`;
    }

    if (days < 7) {
        return `${days}d ago`;
    }

    if (weeks < 5) {
        return `${weeks}w ago`;
    }

    if (months < 12) {
        return `${months}mo ago`;
    }

    return `${years}y ago`;
}

function safeCompare(a, b) {
    const left = Buffer.from(String(a));
    const right = Buffer.from(String(b));

    if (left.length !== right.length) {
        return false;
    }

    return crypto.timingSafeEqual(left, right);
}

function hasValidAdminAccess(req, config) {
    if (!config || !config.adminApiKey) {
        return false;
    }

    const bearer = req.get("authorization");
    const provided = req.get("x-admin-key") || (bearer || "").replace(/^Bearer\s+/i, "");

    if (!provided) {
        return false;
    }

    return safeCompare(provided, config.adminApiKey);
}

function stripDangerousKeys(value) {
    if (Array.isArray(value)) {
        return value.map(stripDangerousKeys);
    }

    if (!value || typeof value !== "object") {
        return value;
    }

    const output = {};
    for (const [key, entry] of Object.entries(value)) {
        if (key.startsWith("$") || key.includes(".")) {
            continue;
        }

        output[key] = stripDangerousKeys(entry);
    }

    return output;
}

function createRateLimiter({ windowMs, max }) {
    const hits = new Map();

    return function rateLimiter(req, res, next) {
        const now = Date.now();
        const key = req.ip || req.socket?.remoteAddress || "unknown";
        const bucket = hits.get(key);

        if (!bucket || now - bucket.startedAt >= windowMs) {
            hits.set(key, { startedAt: now, count: 1 });
            return next();
        }

        bucket.count += 1;

        if (bucket.count > max) {
            const retryAfter = Math.max(1, Math.ceil((windowMs - (now - bucket.startedAt)) / 1000));
            res.setHeader("Retry-After", String(retryAfter));
            return next(createHttpError(429, "Too many requests"));
        }

        return next();
    };
}

function createRequestContext() {
    return function requestContext(req, res, next) {
        const requestId = crypto.randomUUID();
        req.requestId = requestId;
        res.setHeader("X-Request-Id", requestId);

        const startedAt = Date.now();
        res.on("finish", () => {
            const duration = Date.now() - startedAt;
            const status = res.statusCode;
            console.log(
                `${requestId} ${req.method} ${req.originalUrl} ${status} ${duration}ms`
            );
        });

        next();
    };
}

function setSecurityHeaders(req, res, next) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Permitted-Cross-Domain-Policies", "none");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    res.setHeader("Cache-Control", "no-store");

    if (process.env.NODE_ENV === "production") {
        res.setHeader("Strict-Transport-Security", "max-age=15552000; includeSubDomains");
    }

    next();
}

function authenticateAdmin(config) {
    return function adminAuth(req, res, next) {
        if (!config.adminApiKey) {
            return next(createHttpError(503, "Admin access is not configured"));
        }

        const bearer = req.get("authorization");
        const provided = req.get("x-admin-key") || (bearer || "").replace(/^Bearer\s+/i, "");

        if (!provided) {
            return next(createHttpError(401, "Missing admin credentials"));
        }

        if (!hasValidAdminAccess(req, config)) {
            return next(createHttpError(403, "Invalid admin credentials"));
        }

        return next();
    };
}

function maskLockedDocument(document) {
    return {
        ...document,
        description: "Restricted document.",
        tags: [],
        image: undefined,
    };
}

module.exports = {
    clone,
    createHttpError,
    escapeRegExp,
    sanitizeText,
    sanitizeMaybeString,
    normalizeTags,
    isSafeImagePath,
    isHexColor,
    isAllowedValue,
    parsePositiveInteger,
    parseBoolean,
    normalizeDocumentFilters,
    normalizeSubjectFilters,
    paginate,
    computeRelativeLabel,
    safeCompare,
    hasValidAdminAccess,
    stripDangerousKeys,
    createRateLimiter,
    createRequestContext,
    setSecurityHeaders,
    authenticateAdmin,
    maskLockedDocument,
};

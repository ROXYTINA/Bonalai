require("dotenv").config();

function parseBoolean(value, fallback = false) {
    if (value === undefined || value === null || value === "") {
        return fallback;
    }

    return ["1", "true", "yes", "on"].includes(String(value).trim().toLowerCase());
}

function parseInteger(value, fallback, min, max) {
    const parsed = Number.parseInt(value, 10);

    if (Number.isNaN(parsed)) {
        return fallback;
    }

    if (typeof min === "number" && parsed < min) {
        return min;
    }

    if (typeof max === "number" && parsed > max) {
        return max;
    }

    return parsed;
}

function parseList(value, fallback) {
    if (!value) {
        return fallback;
    }

    const items = String(value)
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean);

    return items.length > 0 ? items : fallback;
}

const allowedOriginsFallback = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
];

const config = {
    nodeEnv: process.env.NODE_ENV || "development",
    port: parseInteger(process.env.PORT, 5000, 1, 65535),
    mongoUri: (process.env.MONGO_URI || "").trim(),
    adminApiKey: (process.env.ADMIN_API_KEY || "").trim(),
    corsOrigins: parseList(process.env.CORS_ORIGIN, allowedOriginsFallback),
    useDemoData:
        parseBoolean(process.env.USE_DEMO_DATA) || !(process.env.MONGO_URI || "").trim(),
    requestBodyLimit: process.env.REQUEST_BODY_LIMIT || "100kb",
    trustProxy: parseBoolean(process.env.TRUST_PROXY),
    rateLimitWindowMs: parseInteger(
        process.env.RATE_LIMIT_WINDOW_MS,
        15 * 60 * 1000,
        1000,
        24 * 60 * 60 * 1000
    ),
    rateLimitMax: parseInteger(process.env.RATE_LIMIT_MAX, 200, 1, 5000),
    writeRateLimitMax: parseInteger(process.env.WRITE_RATE_LIMIT_MAX, 30, 1, 1000),
    seedOnBoot: !parseBoolean(process.env.DISABLE_SEED_DATA),
};

module.exports = {
    config,
    parseBoolean,
    parseInteger,
    parseList,
};

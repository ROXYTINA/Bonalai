const express = require("express");
const cors = require("cors");
const { config } = require("./config");
const {
    createRateLimiter,
    createRequestContext,
    setSecurityHeaders,
    createHttpError,
} = require("./utils");
const { createRoutes } = require("./routes");

function createCorsOptions() {
    const allowedOrigins = new Set(config.corsOrigins);

    return {
        origin(origin, callback) {
            if (!origin) {
                return callback(null, true);
            }

            if (allowedOrigins.has(origin)) {
                return callback(null, true);
            }

            return callback(createHttpError(403, "CORS origin not allowed"));
        },
        methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization", "X-Admin-Key"],
        optionsSuccessStatus: 204,
        maxAge: 600,
    };
}

function createApp(store) {
    const app = express();
    const apiLimiter = createRateLimiter({
        windowMs: config.rateLimitWindowMs,
        max: config.rateLimitMax,
    });

    app.disable("x-powered-by");
    app.set("trust proxy", config.trustProxy);

    app.use(setSecurityHeaders);
    app.use(createRequestContext());
    app.use(cors(createCorsOptions()));
    app.use(express.json({ limit: config.requestBodyLimit, strict: true }));
    app.use(express.urlencoded({ extended: false, limit: config.requestBodyLimit }));
    app.use(apiLimiter);

    const healthHandler = (req, res) => {
        res.json({
            ok: true,
            status: "healthy",
            mode: store.mode,
            uptime: Math.round(process.uptime()),
        });
    };

    app.get("/health", healthHandler);
    app.get("/api/health", healthHandler);

    app.use("/api/v1", createRoutes(store));

    app.use((req, res, next) => {
        next(createHttpError(404, "Route not found"));
    });

    app.use((error, req, res, next) => {
        const isBodyParseError =
            error &&
            (error.type === "entity.parse.failed" ||
                (error instanceof SyntaxError && Object.prototype.hasOwnProperty.call(error, "body")));
        const status = Number(error.status) >= 400 ? Number(error.status) : isBodyParseError ? 400 : 500;
        const payload = {
            ok: false,
            error: {
                message: status === 500 ? "Internal server error" : error.message,
                requestId: req.requestId,
            },
        };

        if (Array.isArray(error.details) && error.details.length > 0) {
            payload.error.details = error.details;
        }

        if (status === 500 && config.nodeEnv !== "production") {
            payload.error.debug = error.stack;
        }

        res.status(status).json(payload);
    });

    return app;
}

module.exports = {
    createApp,
};

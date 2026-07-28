const { config } = require("./config");
const { mongoose } = require("./models");
const { createMemoryStore, createMongoStore } = require("./store");
const { createApp } = require("./app");

async function bootstrap() {
    let store;

    if (config.useDemoData) {
        store = createMemoryStore();
        await store.bootstrap();
    } else {
        await mongoose.connect(config.mongoUri, {
            serverSelectionTimeoutMS: 5000,
            maxPoolSize: 10,
        });

        store = createMongoStore();

        if (config.seedOnBoot) {
            await store.bootstrap();
        }
    }

    const app = createApp(store);

    const server = app.listen(config.port, () => {
        console.log(`Backend listening on port ${config.port} (${store.mode} mode)`);
    });

    const shutdown = async () => {
        server.close(async () => {
            try {
                if (store && typeof store.close === "function") {
                    await store.close();
                }
            } catch (error) {
                console.error("Error during shutdown:", error);
            } finally {
                process.exit(0);
            }
        });
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
}

bootstrap().catch((error) => {
    console.error("Failed to start backend:", error);
    process.exit(1);
});

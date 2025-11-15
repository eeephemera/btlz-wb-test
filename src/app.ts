import knex, { migrate, seed } from "#postgres/knex.js";
import { fetchAndSaveTariffs } from "#services/wb-api.js";
import { syncTariffsToGoogleSheets } from "#services/google-sheets.js";
import log4js from "log4js";

const logger = log4js.getLogger("App");
logger.level = "info";

// Configure log4js
log4js.configure({
    appenders: {
        console: { type: "console" },
    },
    categories: {
        default: { appenders: ["console"], level: "info" },
    },
});

/**
 * Runs migrations and seeds on startup
 */
async function initializeDatabase() {
    try {
        logger.info("Running database migrations...");
        await migrate.latest();
        logger.info("Running database seeds...");
        await seed.run();
        logger.info("Database initialization completed");
    } catch (error) {
        logger.error("Database initialization failed:", error);
        throw error;
    }
}

/**
 * Scheduler for hourly WB API fetch
 */
function startTariffScheduler() {
    const HOUR_MS = 60 * 60 * 1000; // 1 hour in milliseconds

    // Run immediately on startup
    fetchAndSaveTariffs().catch((error) => {
        logger.error("Initial tariff fetch failed:", error);
    });

    // Then run every hour
    setInterval(() => {
        fetchAndSaveTariffs().catch((error) => {
            logger.error("Scheduled tariff fetch failed:", error);
        });
    }, HOUR_MS);

    logger.info("Tariff scheduler started (runs every hour)");
}

/**
 * Scheduler for Google Sheets sync
 * Runs every 5 minutes to keep sheets updated
 */
function startGoogleSheetsScheduler() {
    const SYNC_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes in milliseconds

    // Run immediately on startup (after a short delay to allow initial data fetch)
    setTimeout(() => {
        syncTariffsToGoogleSheets().catch((error) => {
            logger.error("Initial Google Sheets sync failed:", error);
        });
    }, 30 * 1000); // Wait 30 seconds for initial data

    // Then run every 5 minutes
    setInterval(() => {
        syncTariffsToGoogleSheets().catch((error) => {
            logger.error("Scheduled Google Sheets sync failed:", error);
        });
    }, SYNC_INTERVAL_MS);

    logger.info("Google Sheets sync scheduler started (runs every 5 minutes)");
}

/**
 * Graceful shutdown handler
 */
function setupGracefulShutdown() {
    const shutdown = async (signal: string) => {
        logger.info(`Received ${signal}, shutting down gracefully...`);
        try {
            await knex.destroy();
            logger.info("Database connections closed");
            process.exit(0);
        } catch (error) {
            logger.error("Error during shutdown:", error);
            process.exit(1);
        }
    };

    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
}

/**
 * Main application entry point
 */
async function main() {
    try {
        logger.info("Starting application...");

        // Initialize database
        await initializeDatabase();

        // Start schedulers
        startTariffScheduler();
        startGoogleSheetsScheduler();

        // Setup graceful shutdown
        setupGracefulShutdown();

        logger.info("Application started successfully");
        logger.info("Services running:");
        logger.info("  - WB API tariff fetch: every hour");
        logger.info("  - Google Sheets sync: every 5 minutes");
    } catch (error) {
        logger.error("Failed to start application:", error);
        process.exit(1);
    }
}

// Start the application
main();
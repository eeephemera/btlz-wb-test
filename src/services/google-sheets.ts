import { google } from "googleapis";
import env from "#config/env/env.js";
import knex from "#postgres/knex.js";
import log4js from "log4js";

const logger = log4js.getLogger("Google-Sheets");
logger.level = "info";

/**
 * Initializes Google Sheets API client
 */
function getSheetsClient() {
    if (!env.GOOGLE_SERVICE_ACCOUNT_EMAIL || !env.GOOGLE_PRIVATE_KEY) {
        throw new Error("Google Sheets credentials are not set in environment variables");
    }

    const auth = new google.auth.JWT({
        email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
        key: env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, "\n"),
        scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });

    return google.sheets({ version: "v4", auth });
}

/**
 * Gets all spreadsheet IDs from database
 */
async function getSpreadsheetIds(): Promise<string[]> {
    const spreadsheets = await knex("spreadsheets").select("spreadsheet_id");
    return spreadsheets.map((row: { spreadsheet_id: string }) => row.spreadsheet_id);
}

/**
 * Gets tariff data from database, sorted by coefficient ascending
 */
async function getTariffsFromDB(): Promise<Array<{
    date: string;
    coefficient: number;
    region: string | null;
    box_type: string | null;
}>> {
    const today = new Date().toISOString().split("T")[0];
    
    const tariffs = await knex("tariffs")
        .select("date", "coefficient", "region", "box_type")
        .where("date", today)
        .orderBy("coefficient", "asc");

    return tariffs;
}

/**
 * Updates a single Google Sheet with tariff data
 */
async function updateSpreadsheet(
    sheetsClient: any,
    spreadsheetId: string,
    tariffs: Array<{
        date: string;
        coefficient: number;
        region: string | null;
        box_type: string | null;
    }>
): Promise<void> {
    const sheetName = "stocks_coefs";

    try {
        // Check if spreadsheet exists
        let spreadsheet;
        try {
            spreadsheet = await sheetsClient.spreadsheets.get({
                spreadsheetId,
            });
        } catch (error: any) {
            if (error.code === 404) {
                logger.warn(`Spreadsheet ${spreadsheetId} not found, skipping...`);
                return;
            }
            throw error;
        }

        // Check if sheet exists, create if not
        const sheets = spreadsheet.data.sheets || [];
        const sheetExists = sheets.some((sheet: any) => sheet.properties?.title === sheetName);

        if (!sheetExists) {
            // Create the sheet
            await sheetsClient.spreadsheets.batchUpdate({
                spreadsheetId,
                requestBody: {
                    requests: [
                        {
                            addSheet: {
                                properties: {
                                    title: sheetName,
                                },
                            },
                        },
                    ],
                },
            });
            logger.info(`Created sheet ${sheetName} in spreadsheet ${spreadsheetId}`);
        }

        // Clear existing data in the sheet
        try {
            await sheetsClient.spreadsheets.values.clear({
                spreadsheetId,
                range: `${sheetName}!A1:Z1000`,
            });
        } catch (error: any) {
            // Ignore if range doesn't exist yet
            if (error.code !== 400) {
                throw error;
            }
        }

        // Prepare header row
        const headerRow = ["Date", "Coefficient", "Region", "Box Type"];

        // Prepare data rows
        const dataRows = tariffs.map((tariff) => [
            tariff.date,
            tariff.coefficient.toString(),
            tariff.region || "",
            tariff.box_type || "",
        ]);

        // Write data to sheet
        await sheetsClient.spreadsheets.values.update({
            spreadsheetId,
            range: `${sheetName}!A1`,
            valueInputOption: "RAW",
            requestBody: {
                values: [headerRow, ...dataRows],
            },
        });

        logger.info(`Updated spreadsheet ${spreadsheetId}, sheet ${sheetName} with ${tariffs.length} records`);
    } catch (error: any) {
        logger.error(`Error updating spreadsheet ${spreadsheetId}:`, error.message);
        // Don't throw - continue with other spreadsheets
    }
}

/**
 * Main function to sync tariffs to all Google Sheets
 */
export async function syncTariffsToGoogleSheets(): Promise<void> {
    try {
        logger.info("Starting Google Sheets sync...");

        const spreadsheetIds = await getSpreadsheetIds();
        if (spreadsheetIds.length === 0) {
            logger.warn("No spreadsheet IDs found in database, skipping sync");
            return;
        }

        const tariffs = await getTariffsFromDB();
        if (tariffs.length === 0) {
            logger.warn("No tariff data found in database for today, skipping sync");
            return;
        }

        const sheetsClient = getSheetsClient();

        // Update all spreadsheets
        for (const spreadsheetId of spreadsheetIds) {
            await updateSpreadsheet(sheetsClient, spreadsheetId, tariffs);
        }

        logger.info(`Successfully synced tariffs to ${spreadsheetIds.length} spreadsheet(s)`);
    } catch (error) {
        logger.error("Failed to sync tariffs to Google Sheets:", error);
        throw error;
    }
}


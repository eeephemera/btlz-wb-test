import env from "#config/env/env.js";
import knex from "#postgres/knex.js";
import log4js from "log4js";

const logger = log4js.getLogger("WB-API");
logger.level = process.env.NODE_ENV === "production" ? "info" : "debug";

interface TariffData {
    coefficient?: number;
    region?: string;
    box_type?: string;
    [key: string]: any; // For additional fields from API
}

/**
 * Fetches tariff data from Wildberries API
 * @returns Promise with tariff data array
 */
async function fetchTariffsFromAPI(): Promise<TariffData[]> {
    const baseUrl = "https://common-api.wildberries.ru/api/v1/tariffs/box";
    const token = env.WB_TOKEN;

    if (!token) {
        throw new Error("WB_TOKEN is not set in environment variables");
    }

    // Проверяем, что токен не пустой
    const trimmedToken = token.trim();
    if (!trimmedToken) {
        throw new Error("WB_TOKEN is empty");
    }

    // Получаем дату в формате ГГГГ-ММ-ДД (сегодня)
    const today = new Date().toISOString().split("T")[0];
    
    // Формируем URL с параметром date
    const apiUrl = `${baseUrl}?date=${today}`;

    // Логируем первые и последние символы токена для отладки (безопасно)
    logger.debug(`Token length: ${trimmedToken.length}, starts with: ${trimmedToken.substring(0, 10)}...`);
    logger.debug(`Fetching tariffs for date: ${today}`);

    try {
        // Попробуем разные форматы заголовка Authorization
        const authFormats = [
            trimmedToken, // Просто токен
            `Bearer ${trimmedToken}`, // С Bearer
        ];

        let lastError: Error | null = null;

        for (const authHeader of authFormats) {
            const headers: Record<string, string> = {
                "Content-Type": "application/json",
                Authorization: authHeader,
            };

            logger.debug(`Trying Authorization format: ${authHeader.substring(0, 20)}...`);

            try {
                const response = await fetch(apiUrl, {
                    method: "GET",
                    headers,
                });

                if (response.ok) {
                    const responseData = await response.json();
                    
                    // Обрабатываем структуру ответа WB API: { "response": { "data": {} } }
                    let data: any;
                    if (responseData.response && responseData.response.data) {
                        data = responseData.response.data;
                    } else if (responseData.data) {
                        data = responseData.data;
                    } else {
                        data = responseData;
                    }
                    
                    // Преобразуем объект в массив, если нужно
                    let tariffs: TariffData[];
                    if (Array.isArray(data)) {
                        tariffs = data;
                    } else if (typeof data === "object" && data !== null) {
                        // Если data - объект, преобразуем его в массив
                        // Возможно, это объект с ключами-регионами или типами коробов
                        tariffs = Object.entries(data).map(([key, value]: [string, any]) => ({
                            ...value,
                            region: value.region || key,
                        }));
                    } else {
                        tariffs = [];
                    }
                    
                    logger.info(`Successfully fetched ${tariffs.length} tariff records from WB API for date ${today}`);
                    return tariffs;
                }

                // Если получили 401, пробуем следующий формат
                if (response.status === 401) {
                    const errorText = await response.text();
                    logger.debug(`401 error with format, trying next... Response: ${errorText.substring(0, 200)}`);
                    lastError = new Error(`Unauthorized with format: ${authHeader.substring(0, 20)}...`);
                    continue;
                }

                // Для других ошибок сразу выбрасываем
                const errorText = await response.text();
                let errorData;
                try {
                    errorData = JSON.parse(errorText);
                } catch {
                    errorData = { message: errorText };
                }

                logger.error(`WB API error: ${response.status} ${response.statusText}`, errorData);
                throw new Error(`WB API error: ${response.status} ${response.statusText}. ${JSON.stringify(errorData)}`);
            } catch (fetchError: any) {
                // Если это не 401, пробуем следующий формат
                if (fetchError.message?.includes("401") || fetchError.message?.includes("Unauthorized")) {
                    lastError = fetchError;
                    continue;
                }
                throw fetchError;
            }
        }

        // Если все форматы не сработали
        if (lastError) {
            throw lastError;
        }
        throw new Error("Failed to authenticate with WB API using any format");
    } catch (error) {
        logger.error("Error fetching tariffs from WB API:", error);
        throw error;
    }
}

/**
 * Normalizes tariff data to ensure it has required fields
 */
function normalizeTariffData(data: TariffData): TariffData {
    // Extract coefficient - it might be in different fields
    const coefficient = data.coefficient ?? data.coef ?? data.stocks_coef ?? data.value ?? 0;
    
    return {
        coefficient: typeof coefficient === "number" ? coefficient : parseFloat(String(coefficient)) || 0,
        region: data.region ?? data.regionName ?? data.region_name ?? "",
        box_type: data.box_type ?? data.boxType ?? data.type ?? "",
        ...data,
    };
}

/**
 * Saves tariff data to database for the current day
 * Updates existing records if they exist for the same day
 */
async function saveTariffsToDB(tariffs: TariffData[]): Promise<void> {
    const today = new Date().toISOString().split("T")[0]; // YYYY-MM-DD format

    try {
        // Start transaction
        await knex.transaction(async (trx: any) => {
            // Delete existing records for today (to update with fresh data)
            await trx("tariffs").where("date", today).delete();

            // Insert new records
            if (tariffs.length > 0) {
                const records = tariffs.map((tariff) => {
                    const normalized = normalizeTariffData(tariff);
                    return {
                        date: today,
                        coefficient: normalized.coefficient,
                        region: normalized.region || null,
                        box_type: normalized.box_type || null,
                        raw_data: normalized,
                        updated_at: knex.fn.now(),
                    };
                });

                await trx("tariffs").insert(records);
                logger.info(`Saved ${records.length} tariff records for ${today}`);
            } else {
                logger.warn(`No tariff data to save for ${today}`);
            }
        });
    } catch (error) {
        logger.error("Error saving tariffs to DB:", error);
        throw error;
    }
}

/**
 * Main function to fetch and save tariffs
 */
export async function fetchAndSaveTariffs(): Promise<void> {
    try {
        logger.info("Starting tariff fetch from WB API...");
        const tariffs = await fetchTariffsFromAPI();
        await saveTariffsToDB(tariffs);
        logger.info("Tariff fetch and save completed successfully");
    } catch (error) {
        logger.error("Failed to fetch and save tariffs:", error);
        throw error;
    }
}


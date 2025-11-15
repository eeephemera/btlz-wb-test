/**
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function seed(knex) {
    await knex("spreadsheets")
        .insert([
            { spreadsheet_id: "1o2hHTHrvtJsj5CAs14j5-PvhN4kw1nDw8QsmvCB1so4" }
        ])
        .onConflict(["spreadsheet_id"])
        .ignore();
}

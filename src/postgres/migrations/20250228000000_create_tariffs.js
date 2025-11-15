/**
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function up(knex) {
    return knex.schema.createTable("tariffs", (table) => {
        table.increments("id").primary();
        table.date("date").notNullable();
        table.decimal("coefficient", 10, 4).notNullable();
        table.string("region", 255);
        table.string("box_type", 100);
        table.jsonb("raw_data"); // Store full API response for flexibility
        table.timestamp("created_at").defaultTo(knex.fn.now());
        table.timestamp("updated_at").defaultTo(knex.fn.now());
        
        // Index for efficient queries by date
        table.index("date");
        // Index for sorting by coefficient
        table.index("coefficient");
    });
}

/**
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function down(knex) {
    return knex.schema.dropTable("tariffs");
}


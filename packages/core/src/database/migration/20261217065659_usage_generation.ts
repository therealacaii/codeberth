import type { DatabaseMigration } from "../migration.js"

const migration: DatabaseMigration.Migration = {
  id: "20261217065659_usage_generation",
  statements: [
    `ALTER TABLE \`usage_attempt\` ADD \`generate_reason\` text;`,
    `ALTER TABLE \`usage_attempt\` ADD \`generation_id\` text;`,
    `ALTER TABLE \`usage_attempt\` ADD \`generation_retry\` text;`,
    `ALTER TABLE \`usage_attempt\` ADD \`tool_choice_fallback\` integer;`,
  ],
}

export default migration

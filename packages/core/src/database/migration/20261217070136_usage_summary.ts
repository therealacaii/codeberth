import type { DatabaseMigration } from "../migration.js"

const migration: DatabaseMigration.Migration = {
  id: "20261217070136_usage_summary",
  statements: [
    `ALTER TABLE \`usage_attempt\` ADD \`summary_id\` text;`,
    `ALTER TABLE \`usage_attempt\` ADD \`summary_trigger\` text;`,
    `ALTER TABLE \`usage_attempt\` ADD \`summary_created\` integer;`,
    `ALTER TABLE \`usage_attempt\` ADD \`summary_ready\` integer;`,
    `ALTER TABLE \`usage_attempt\` ADD \`summary_wait\` integer;`,
    `ALTER TABLE \`usage_attempt\` ADD \`summary_outcome\` text;`,
    `CREATE INDEX \`usage_summary_idx\` ON \`usage_attempt\` (\`summary_id\`) WHERE "usage_attempt"."summary_id" IS NOT NULL;`,
  ],
}

export default migration

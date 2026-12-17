import type { DatabaseMigration } from "../migration.js"

const migration: DatabaseMigration.Migration = {
  id: "20261215143832_usage_budget",
  statements: [
    `ALTER TABLE \`usage_attempt\` ADD \`budget_scope\` text;`,
    `ALTER TABLE \`usage_attempt\` ADD \`budget_owner\` text;`,
    `CREATE INDEX \`usage_budget_time_idx\` ON \`usage_attempt\` (\`budget_scope\`,\`time_started\`);`,
  ],
}

export default migration

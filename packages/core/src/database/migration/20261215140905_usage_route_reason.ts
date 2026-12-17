import type { DatabaseMigration } from "../migration.js"

const migration: DatabaseMigration.Migration = {
  id: "20261215140905_usage_route_reason",
  statements: [`ALTER TABLE \`usage_attempt\` ADD \`route_reason\` text;`],
}

export default migration

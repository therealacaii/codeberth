import type { DatabaseMigration } from "../migration.js"

const migration: DatabaseMigration.Migration = {
  id: "20261215184150_usage_quota_hold",
  statements: [`ALTER TABLE \`session_v2\` ADD \`quota_hold\` integer;`],
}

export default migration

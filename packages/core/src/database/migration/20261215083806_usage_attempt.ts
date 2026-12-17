import type { DatabaseMigration } from "../migration.js"

const migration: DatabaseMigration.Migration = {
  id: "20261215083806_usage_attempt",
  statements: [
    `
        CREATE TABLE \`usage_attempt\` (
          \`id\` text PRIMARY KEY,
          \`scope\` text NOT NULL,
          \`project_id\` text NOT NULL,
          \`session_id\` text,
          \`message_id\` text,
          \`user_message_id\` text,
          \`agent\` text,
          \`step_id\` text NOT NULL,
          \`ordinal\` integer,
          \`operation\` text NOT NULL,
          \`connection_id\` text,
          \`provider_id\` text,
          \`model_id\` text,
          \`video_id\` text,
          \`time_started\` integer NOT NULL,
          \`time_first_token\` integer,
          \`time_ended\` integer,
          \`status\` integer,
          \`outcome\` text NOT NULL,
          \`spend\` text,
          CONSTRAINT \`fk_usage_attempt_session_id_session_v2_id_fk\` FOREIGN KEY (\`session_id\`) REFERENCES \`session_v2\`(\`id\`) ON DELETE CASCADE
        );
      `,
    `CREATE INDEX \`usage_scope_time_idx\` ON \`usage_attempt\` (\`scope\`,\`time_started\`);`,
    `CREATE INDEX \`usage_connection_time_idx\` ON \`usage_attempt\` (\`scope\`,\`connection_id\`,\`time_started\`);`,
    `CREATE INDEX \`usage_session_message_idx\` ON \`usage_attempt\` (\`session_id\`,\`message_id\`);`,
    `CREATE UNIQUE INDEX \`usage_video_charge_idx\` ON \`usage_attempt\` (\`scope\`,\`video_id\`) WHERE "usage_attempt"."video_id" IS NOT NULL AND "usage_attempt"."spend" IS NOT NULL AND "usage_attempt"."operation" = 'video-result';`,
  ],
}

export default migration

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_tasks" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "environment_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "start_datetime" DATETIME,
    "end_datetime" DATETIME,
    "is_all_day" BOOLEAN NOT NULL DEFAULT false,
    "created_by" TEXT NOT NULL,
    "assigned_to" TEXT,
    "proposal_status" TEXT NOT NULL DEFAULT 'NONE',
    "outcome" TEXT NOT NULL DEFAULT 'NONE',
    "reminder_sent_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tasks_environment_id_fkey" FOREIGN KEY ("environment_id") REFERENCES "environments" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "tasks_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "tasks_assigned_to_fkey" FOREIGN KEY ("assigned_to") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_tasks" ("assigned_to", "created_at", "created_by", "description", "end_datetime", "environment_id", "id", "is_all_day", "proposal_status", "start_datetime", "title") SELECT "assigned_to", "created_at", "created_by", "description", "end_datetime", "environment_id", "id", "is_all_day", "proposal_status", "start_datetime", "title" FROM "tasks";
DROP TABLE "tasks";
ALTER TABLE "new_tasks" RENAME TO "tasks";
CREATE INDEX "tasks_environment_id_start_datetime_idx" ON "tasks"("environment_id", "start_datetime");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

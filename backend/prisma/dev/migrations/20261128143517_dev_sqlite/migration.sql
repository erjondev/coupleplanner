-- CreateTable
CREATE TABLE "mental_load_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "couple_id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "frequency_days" INTEGER,
    "due_date" DATETIME,
    "remind_before_days" INTEGER,
    "renew_every_days" INTEGER,
    "quantity" INTEGER,
    "threshold" INTEGER,
    "full_quantity" INTEGER,
    "unit" TEXT,
    "owner_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'TODO',
    "last_done_at" DATETIME,
    "next_due_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "mental_load_items_couple_id_fkey" FOREIGN KEY ("couple_id") REFERENCES "couples" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "mental_load_items_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "mental_load_items_couple_id_category_idx" ON "mental_load_items"("couple_id", "category");

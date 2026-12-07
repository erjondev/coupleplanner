-- CreateEnum
CREATE TYPE "MentalLoadCategory" AS ENUM ('FOOD', 'HYGIENE', 'HOME', 'ADMIN', 'SOCIAL', 'LOGISTICS', 'CLOTHING', 'DIGITAL', 'SAFETY');

-- CreateEnum
CREATE TYPE "MentalLoadItemType" AS ENUM ('RECURRING', 'STOCK', 'DEADLINE', 'ONE_OFF');

-- CreateTable
CREATE TABLE "mental_load_items" (
    "id" TEXT NOT NULL,
    "couple_id" TEXT NOT NULL,
    "category" "MentalLoadCategory" NOT NULL,
    "type" "MentalLoadItemType" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "frequency_days" INTEGER,
    "due_date" TIMESTAMP(3),
    "remind_before_days" INTEGER,
    "renew_every_days" INTEGER,
    "quantity" INTEGER,
    "threshold" INTEGER,
    "full_quantity" INTEGER,
    "unit" TEXT,
    "owner_id" TEXT,
    "status" "TaskStatus" NOT NULL DEFAULT 'TODO',
    "last_done_at" TIMESTAMP(3),
    "next_due_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mental_load_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "mental_load_items_couple_id_category_idx" ON "mental_load_items"("couple_id", "category");

-- AddForeignKey
ALTER TABLE "mental_load_items" ADD CONSTRAINT "mental_load_items_couple_id_fkey" FOREIGN KEY ("couple_id") REFERENCES "couples"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mental_load_items" ADD CONSTRAINT "mental_load_items_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


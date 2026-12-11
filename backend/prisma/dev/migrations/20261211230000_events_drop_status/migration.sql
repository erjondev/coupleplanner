-- Dev (SQLite) : les "tâches" deviennent des événements ; le statut ne vit
-- plus que dans MentalLoadItem.
ALTER TABLE `tasks` DROP COLUMN `status`;

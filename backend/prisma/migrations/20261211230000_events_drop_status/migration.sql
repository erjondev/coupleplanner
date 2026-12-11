-- Les "tâches" deviennent des événements de calendrier : le statut
-- (TODO/IN_PROGRESS/DONE) n'a plus de sens, il ne vit plus que dans
-- MentalLoadItem (charge mentale).
ALTER TABLE `tasks` DROP COLUMN `status`;

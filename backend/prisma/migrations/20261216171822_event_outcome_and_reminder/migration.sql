-- Issue d'un événement (« Fait » / « Manqué ») + horodatage du rappel « 1 h avant ».
-- `outcome` : NONE par défaut (l'événement reste « en retard » tant qu'aucune issue
-- n'est choisie). `reminder_sent_at` : une fois le rappel envoyé, la valeur passe
-- à la date d'envoi pour ne notifier qu'une seule fois (scheduler in-process).
ALTER TABLE `tasks` ADD COLUMN `outcome` ENUM('NONE', 'DONE', 'MISSED') NOT NULL DEFAULT 'NONE';
ALTER TABLE `tasks` ADD COLUMN `reminder_sent_at` DATETIME(3) NULL;

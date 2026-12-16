import 'dotenv/config';
import app from './app';
import { startEventReminderScheduler } from './services/reminder.service';

const PORT = Number(process.env.PORT ?? 3000);
// alwaysdata (et hébergeurs similaires) imposent l'IP d'écoute via cette variable.
const HOST = process.env.IP;

if (HOST) {
  app.listen(PORT, HOST, () => {
    console.log(`🚀 API CouplePlanner démarrée sur http://${HOST}:${PORT}`);
  });
} else {
  app.listen(PORT, () => {
    console.log(`🚀 API CouplePlanner démarrée sur http://localhost:${PORT}`);
  });
}

// Rappels « 1 h avant » les événements (in-process, ne bloque pas l'arrêt).
startEventReminderScheduler();

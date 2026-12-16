import { Router } from 'express';
import {
  acceptProposal,
  createEvent,
  declineProposal,
  deleteEvent,
  listEvents,
  listProposals,
  setEventOutcome,
  updateEvent,
  voiceAnalyse,
} from '../controllers/events.controller';
import { requireAuth } from '../middleware/auth';

const router = Router();

router.use(requireAuth);

router.get('/', listEvents);
router.get('/proposals', listProposals);
router.post('/', createEvent);
router.post('/voice-analyse', voiceAnalyse);
router.post('/:id/proposal/accept', acceptProposal);
router.post('/:id/proposal/decline', declineProposal);
router.post('/:id/outcome', setEventOutcome);
router.patch('/:id', updateEvent);
router.delete('/:id', deleteEvent);

export default router;

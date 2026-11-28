import { Router } from 'express';
import {
  completeItem,
  consumeStock,
  createItem,
  deleteItem,
  getCatalog,
  getStats,
  listItems,
  updateItem,
} from '../controllers/mentalLoad.controller';
import { requireAuth } from '../middleware/auth';

const router = Router();

router.use(requireAuth);

router.get('/', listItems);
router.get('/stats', getStats);
router.get('/catalog', getCatalog);
router.post('/', createItem);
router.post('/:id/complete', completeItem);
router.post('/:id/consume', consumeStock);
router.patch('/:id', updateItem);
router.delete('/:id', deleteItem);

export default router;

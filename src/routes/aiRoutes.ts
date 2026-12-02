import { Router } from 'express';
import {
  handleCommand,
  listHistory,
  removeHistory,
  removeConversation,
  clearUserHistory,
  evaluateExam
} from '../controllers/aiController';
import { authenticate } from '../middleware/auth';

const router = Router();

router.post('/command', authenticate, handleCommand);
router.post('/evaluate', authenticate, evaluateExam);

router.get('/history', authenticate, listHistory);
router.delete('/history/:id', authenticate, removeHistory);
router.delete('/conversations/:id', authenticate, removeConversation);
router.delete('/history', authenticate, clearUserHistory);

export default router;

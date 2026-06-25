import { Router } from 'express';
import {
  getGoals,
  updateGoal,
  createCustomGoal,
  getCustomGoals,
  deleteCustomGoal,
} from '../controllers/goalController.js';
import { authenticateToken } from '../middleware/auth.js';

const router = Router();

router.use(authenticateToken);

// Daily Goals
router.get('/goals', getGoals);
router.put('/goals/:id', updateGoal);

// Custom Goals
router.get('/custom-goals', getCustomGoals);
router.post('/custom-goals', createCustomGoal);
router.delete('/custom-goals/:id', deleteCustomGoal);

export default router;

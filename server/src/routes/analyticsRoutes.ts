import { Router } from 'express';
import { getWeeklyAnalytics, getMonthlyAnalytics, getHistory } from '../controllers/analyticsController.js';
import { authenticateToken } from '../middleware/auth.js';

const router = Router();

router.use(authenticateToken);

router.get('/analytics/weekly', getWeeklyAnalytics);
router.get('/analytics/monthly', getMonthlyAnalytics);
router.get('/history', getHistory);

export default router;

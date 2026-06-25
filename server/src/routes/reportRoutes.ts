import { Router } from 'express';
import { getWeeklyReport, getMonthlyReport } from '../controllers/reportController.js';
import { authenticateToken } from '../middleware/auth.js';

const router = Router();

router.use(authenticateToken);

router.get('/reports/weekly', getWeeklyReport);
router.get('/reports/monthly', getMonthlyReport);

export default router;

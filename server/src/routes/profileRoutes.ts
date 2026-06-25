import { Router } from 'express';
import { getProfile, updateProfile, getSettings, updateSettings } from '../controllers/profileController.js';
import { authenticateToken } from '../middleware/auth.js';

const router = Router();

// Apply auth middleware to all profile routes
router.use(authenticateToken);

router.get('/profile', getProfile);
router.put('/profile', updateProfile);
router.get('/settings', getSettings);
router.put('/settings', updateSettings);

export default router;

import { Router, Response } from 'express';
import { prisma } from '../config/db.js';
import { authenticateToken, AuthenticatedRequest } from '../middleware/auth.js';
import { triggerAllMockReminders } from '../services/scheduler.js';

const router = Router();

router.use(authenticateToken);

// GET /notifications - Get user notifications
router.get('/notifications', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const notifications = await prisma.notification.findMany({
      where: { userId },
      orderBy: { sendAt: 'desc' },
      take: 50,
    });

    res.status(200).json({ notifications });
  } catch (error) {
    console.error('Fetch notifications error:', error);
    res.status(500).json({ error: 'Server error retrieving notifications' });
  }
});

// PUT /notifications/:id/read - Mark notification as read
router.put('/notifications/:id/read', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const { id } = req.params;

    const notif = await prisma.notification.findUnique({ where: { id } });
    if (!notif || notif.userId !== userId) {
      res.status(404).json({ error: 'Notification not found' });
      return;
    }

    const updated = await prisma.notification.update({
      where: { id },
      data: { isRead: true },
    });

    res.status(200).json({ notification: updated });
  } catch (error) {
    console.error('Read notification error:', error);
    res.status(500).json({ error: 'Server error updating notification' });
  }
});

// POST /notifications/trigger-demo - Trigger mock reminders for demo
router.post('/notifications/trigger-demo', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const created = await triggerAllMockReminders(userId);
    res.status(201).json({
      message: 'Demo reminders triggered successfully',
      notifications: created,
    });
  } catch (error) {
    console.error('Trigger demo notifications error:', error);
    res.status(500).json({ error: 'Server error triggering demo notifications' });
  }
});

// GET /achievements - Get unlocked badges
router.get('/achievements', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const achievements = await prisma.achievement.findMany({
      where: { userId },
      orderBy: { unlockedAt: 'desc' },
    });

    res.status(200).json({ achievements });
  } catch (error) {
    console.error('Fetch achievements error:', error);
    res.status(500).json({ error: 'Server error retrieving achievements' });
  }
});

export default router;

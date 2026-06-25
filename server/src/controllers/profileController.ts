import { Response } from 'express';
import { prisma } from '../config/db.js';
import { AuthenticatedRequest } from '../middleware/auth.js';

export const getProfile = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const profile = await prisma.profile.findUnique({
      where: { userId },
      include: {
        user: {
          select: {
            name: true,
            email: true,
          },
        },
      },
    });

    const settings = await prisma.settings.findUnique({
      where: { userId },
    });

    if (!profile) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }

    res.status(200).json({ profile, settings });
  } catch (error: any) {
    console.error('Get profile error:', error);
    res.status(500).json({ error: 'Server error retrieving profile' });
  }
};

export const updateProfile = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const { name, bio, avatar, onboarded } = req.body;

    const result = await prisma.$transaction(async (tx) => {
      // Update User name if provided
      if (name) {
        await tx.user.update({
          where: { id: userId },
          data: { name },
        });
      }

      // Update Profile
      const updatedProfile = await tx.profile.update({
        where: { userId },
        data: {
          bio: bio !== undefined ? bio : undefined,
          avatar: avatar !== undefined ? avatar : undefined,
          onboarded: onboarded !== undefined ? onboarded : undefined,
        },
      });

      return updatedProfile;
    });

    res.status(200).json({
      message: 'Profile updated successfully',
      profile: result,
    });
  } catch (error: any) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'Server error updating profile' });
  }
};

export const getSettings = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const settings = await prisma.settings.findUnique({
      where: { userId },
    });

    if (!settings) {
      res.status(404).json({ error: 'Settings not found' });
      return;
    }

    res.status(200).json({ settings });
  } catch (error: any) {
    console.error('Get settings error:', error);
    res.status(500).json({ error: 'Server error retrieving settings' });
  }
};

export const updateSettings = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const {
      morningReminder,
      hydrationReminder,
      workoutReminder,
      readingReminder,
      sleepReminder,
      weeklyReportEmail,
      monthlyReportEmail,
    } = req.body;

    const updatedSettings = await prisma.settings.update({
      where: { userId },
      data: {
        morningReminder: morningReminder !== undefined ? morningReminder : undefined,
        hydrationReminder: hydrationReminder !== undefined ? hydrationReminder : undefined,
        workoutReminder: workoutReminder !== undefined ? workoutReminder : undefined,
        readingReminder: readingReminder !== undefined ? readingReminder : undefined,
        sleepReminder: sleepReminder !== undefined ? sleepReminder : undefined,
        weeklyReportEmail: weeklyReportEmail !== undefined ? weeklyReportEmail : undefined,
        monthlyReportEmail: monthlyReportEmail !== undefined ? monthlyReportEmail : undefined,
      },
    });

    res.status(200).json({
      message: 'Settings updated successfully',
      settings: updatedSettings,
    });
  } catch (error: any) {
    console.error('Update settings error:', error);
    res.status(500).json({ error: 'Server error updating settings' });
  }
};

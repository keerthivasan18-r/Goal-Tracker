import { Response } from 'express';
import { prisma } from '../config/db.js';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { evaluateProgress } from '../services/achievementEngine.js';

export const getGoals = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const dateQuery = req.query.date as string;
    if (!dateQuery) {
      res.status(400).json({ error: 'Date query parameter is required (YYYY-MM-DD)' });
      return;
    }

    // Set time to UTC midnight to keep date matches consistent
    const targetDate = new Date(dateQuery);
    targetDate.setUTCHours(0, 0, 0, 0);

    // 1. Fetch current daily goals for this date
    let dailyGoals = await prisma.dailyGoal.findMany({
      where: {
        userId,
        date: targetDate,
      },
      include: {
        template: true,
        customGoal: true,
      },
    });

    // 2. If no daily goals are recorded for this date, automatically instantiate them from templates & custom goals!
    if (dailyGoals.length === 0) {
      // Get all static goal templates
      const templates = await prisma.goalTemplate.findMany({
        where: { isStatic: true },
      });

      // Get all user's custom goals
      const customGoals = await prisma.customGoal.findMany({
        where: { userId },
      });

      // Instantiate daily goals inside a transaction
      await prisma.$transaction(async (tx) => {
        // Create template-based daily goals
        for (const tmpl of templates) {
          await tx.dailyGoal.create({
            data: {
              userId,
              date: targetDate,
              templateId: tmpl.id,
              targetValue: tmpl.defaultTarget,
              completedValue: 0,
              unit: tmpl.unit,
            },
          });
        }

        // Create custom goal-based daily goals
        for (const custom of customGoals) {
          await tx.dailyGoal.create({
            data: {
              userId,
              date: targetDate,
              customGoalId: custom.id,
              targetValue: custom.defaultTarget,
              completedValue: 0,
              unit: custom.unit,
            },
          });
        }
      });

      // Re-fetch daily goals
      dailyGoals = await prisma.dailyGoal.findMany({
        where: {
          userId,
          date: targetDate,
        },
        include: {
          template: true,
          customGoal: true,
        },
      });

      // Initialize history record for this day
      await prisma.goalHistory.create({
        data: {
          userId,
          date: targetDate,
          completionPercentage: 0,
          xpGained: 0,
        },
      }).catch(() => {
        // Ignore duplicate history error
      });
    }

    res.status(200).json({ date: dateQuery, goals: dailyGoals });
  } catch (error: any) {
    console.error('Get goals error:', error);
    res.status(500).json({ error: 'Server error retrieving daily goals' });
  }
};

export const updateGoal = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const { id } = req.params;
    const { completedValue, targetValue, notes } = req.body;

    // Check if goal exists and belongs to user
    const dailyGoal = await prisma.dailyGoal.findUnique({
      where: { id },
    });

    if (!dailyGoal || dailyGoal.userId !== userId) {
      res.status(404).json({ error: 'Daily goal not found' });
      return;
    }

    const newTarget = targetValue !== undefined ? parseFloat(targetValue) : dailyGoal.targetValue;
    const newCompleted = completedValue !== undefined ? parseFloat(completedValue) : dailyGoal.completedValue;
    const isCompleted = newCompleted >= newTarget;

    // Update DailyGoal
    const updatedGoal = await prisma.dailyGoal.update({
      where: { id },
      data: {
        targetValue: newTarget,
        completedValue: newCompleted,
        isCompleted,
        notes: notes !== undefined ? notes : undefined,
      },
    });

    // Recalculate progress: XP, Streaks, Levels, Achievements
    const dateStr = dailyGoal.date.toISOString().split('T')[0];
    const engineResults = await evaluateProgress(userId, dateStr);

    res.status(200).json({
      message: 'Goal updated successfully',
      goal: updatedGoal,
      progress: engineResults,
    });
  } catch (error: any) {
    console.error('Update goal error:', error);
    res.status(500).json({ error: 'Server error updating goal' });
  }
};

export const createCustomGoal = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const { name, category, unit, defaultTarget, description } = req.body;

    if (!name || !category || !unit || defaultTarget === undefined) {
      res.status(400).json({ error: 'Name, category, unit, and defaultTarget are required' });
      return;
    }

    // Check if user already has a custom goal with same name
    const existing = await prisma.customGoal.findUnique({
      where: {
        userId_name: {
          userId,
          name,
        },
      },
    });

    if (existing) {
      res.status(400).json({ error: 'A custom goal with this name already exists' });
      return;
    }

    // Create CustomGoal
    const newCustomGoal = await prisma.customGoal.create({
      data: {
        userId,
        name,
        category,
        unit,
        defaultTarget: parseFloat(defaultTarget),
        description,
      },
    });

    // Automatically add this new custom goal to Today's DailyGoals checklist if it exists
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const hasTodayGoals = await prisma.dailyGoal.count({
      where: { userId, date: today },
    });

    if (hasTodayGoals > 0) {
      await prisma.dailyGoal.create({
        data: {
          userId,
          date: today,
          customGoalId: newCustomGoal.id,
          targetValue: newCustomGoal.defaultTarget,
          completedValue: 0,
          unit: newCustomGoal.unit,
        },
      });
    }

    res.status(201).json({
      message: 'Custom goal created successfully',
      customGoal: newCustomGoal,
    });
  } catch (error: any) {
    console.error('Create custom goal error:', error);
    res.status(500).json({ error: 'Server error creating custom goal' });
  }
};

export const getCustomGoals = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const customGoals = await prisma.customGoal.findMany({
      where: { userId },
    });

    res.status(200).json({ customGoals });
  } catch (error: any) {
    console.error('Get custom goals error:', error);
    res.status(500).json({ error: 'Server error retrieving custom goals' });
  }
};

export const deleteCustomGoal = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const { id } = req.params;

    const customGoal = await prisma.customGoal.findUnique({
      where: { id },
    });

    if (!customGoal || customGoal.userId !== userId) {
      res.status(404).json({ error: 'Custom goal not found' });
      return;
    }

    await prisma.customGoal.delete({
      where: { id },
    });

    res.status(200).json({ message: 'Custom goal deleted successfully' });
  } catch (error: any) {
    console.error('Delete custom goal error:', error);
    res.status(500).json({ error: 'Server error deleting custom goal' });
  }
};

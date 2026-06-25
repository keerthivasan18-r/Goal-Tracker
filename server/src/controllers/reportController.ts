import { Response } from 'express';
import path from 'path';
import fs from 'fs';
import { prisma } from '../config/db.js';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { generatePdfReport } from '../services/reportGenerator.js';

export const getWeeklyReport = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    const name = req.user?.name || 'User';
    const email = req.user?.email || '';

    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const sevenDaysAgo = new Date(today);
    sevenDaysAgo.setDate(today.getDate() - 6);

    // Formulate period label
    const period = `${sevenDaysAgo.toLocaleDateString()} - ${today.toLocaleDateString()}`;

    // 1. Fetch user profile and stats
    const profile = await prisma.profile.findUnique({ where: { userId } });

    // 2. Fetch daily goals in this period
    const dailyGoals = await prisma.dailyGoal.findMany({
      where: {
        userId,
        date: {
          gte: sevenDaysAgo,
          lte: today,
        },
      },
      include: { template: true, customGoal: true },
    });

    if (dailyGoals.length === 0) {
      res.status(404).json({ error: 'No goal tracker activity found for this week to generate a report' });
      return;
    }

    // 3. Aggregate statistics
    let totalPlanned = 0;
    let totalCompleted = 0;
    let completedGoalsCount = 0;

    const categoryTotals: { [key: string]: { planned: number; completed: number } } = {};
    const goalTotals: { [key: string]: { name: string; category: string; planned: number; completed: number; unit: string } } = {};

    dailyGoals.forEach((goal) => {
      const category = goal.template?.category || goal.customGoal?.category || 'Custom';
      const name = goal.template?.name || goal.customGoal?.name || 'Custom Goal';

      totalPlanned += goal.targetValue;
      totalCompleted += goal.completedValue;
      if (goal.isCompleted) {
        completedGoalsCount++;
      }

      // Category stats
      if (!categoryTotals[category]) {
        categoryTotals[category] = { planned: 0, completed: 0 };
      }
      categoryTotals[category].planned += goal.targetValue;
      categoryTotals[category].completed += goal.completedValue;

      // Goal stats
      const key = `${category}_${name}`;
      if (!goalTotals[key]) {
        goalTotals[key] = { name, category, planned: 0, completed: 0, unit: goal.unit };
      }
      goalTotals[key].planned += goal.targetValue;
      goalTotals[key].completed += goal.completedValue;
    });

    const averageCompletion = totalPlanned > 0 ? (totalCompleted / totalPlanned) * 100 : 0;
    const clampedAverageCompletion = Math.min(100, Math.max(0, averageCompletion));

    // Calculate category completion rates
    const categoryCompletions = Object.keys(categoryTotals).map((cat) => {
      const stats = categoryTotals[cat];
      const rate = stats.planned > 0 ? (stats.completed / stats.planned) * 100 : 0;
      return {
        category: cat,
        completionRate: Math.min(100, Math.max(0, rate)),
      };
    });

    // Find strongest category
    let strongestCategory = 'None';
    let highestRate = -1;
    categoryCompletions.forEach((cat) => {
      if (cat.completionRate > highestRate) {
        highestRate = cat.completionRate;
        strongestCategory = cat.category;
      }
    });

    // Calculate individual goals completion rate
    const goalsSummary = Object.keys(goalTotals).map((k) => {
      const g = goalTotals[k];
      const rate = g.planned > 0 ? (g.completed / g.planned) * 100 : 0;
      return {
        name: g.name,
        category: g.category,
        rate: Math.min(100, Math.max(0, rate)),
        unit: g.unit,
      };
    });

    // Formulate suggestions
    let improvementSuggestions = '';
    if (clampedAverageCompletion < 40) {
      improvementSuggestions = 'Your completion rate is below 40%. Start by focusing on just 1 or 2 essential habits (like Sleep or Water Intake). Reduce your target numbers to make them easier to hit, and establish a consistent routine before scaling up.';
    } else if (clampedAverageCompletion < 75) {
      improvementSuggestions = 'You are doing well, with a moderate completion rate! Focus on consistency. Set alarms or calendar slots for goals that are dragging, and write down short notes on what is blocking you from achieving 100%.';
    } else {
      improvementSuggestions = 'Fantastic consistency! You are completing over 75% of your planned goals. Challenge yourself next week by raising targets slightly (e.g. increase walk by 1000 steps) or introducing a new custom goal.';
    }

    // Get XP Gained this week
    const histories = await prisma.goalHistory.findMany({
      where: {
        userId,
        date: {
          gte: sevenDaysAgo,
          lte: today,
        },
      },
    });
    const xpGained = histories.reduce((sum, h) => sum + h.xpGained, 0);

    // 4. File Path Setup
    const filename = `weekly_report_${userId}_${sevenDaysAgo.getTime()}.pdf`;
    const relativePdfPath = `/reports/${filename}`;
    const absolutePdfPath = path.join(process.cwd(), 'public', 'reports', filename);

    // 5. Generate PDF
    const statsPayload = {
      name,
      email,
      level: profile?.level || 1,
      xp: profile?.xp || 0,
      period,
      averageCompletion: clampedAverageCompletion,
      xpGained,
      strongestCategory,
      completionRateByCategory: categoryCompletions,
      improvementSuggestions,
      goalsSummary,
    };

    await generatePdfReport(statsPayload, absolutePdfPath);

    // 6. Record WeeklyReport in DB
    const dbReport = await prisma.weeklyReport.create({
      data: {
        userId,
        startDate: sevenDaysAgo,
        endDate: today,
        averageCompletion: clampedAverageCompletion,
        strongestCategory,
        improvementSuggestions,
        reportPdfPath: relativePdfPath,
      },
    });

    res.status(200).json({
      report: dbReport,
      pdfUrl: relativePdfPath,
    });
  } catch (error: any) {
    console.error('Weekly report error:', error);
    res.status(500).json({ error: 'Server error generating weekly report' });
  }
};

export const getMonthlyReport = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    const name = req.user?.name || 'User';
    const email = req.user?.email || '';

    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth(); // 0-indexed

    const startOfMonth = new Date(currentYear, currentMonth, 1);
    const endOfMonth = new Date(currentYear, currentMonth + 1, 0, 23, 59, 59, 999);

    const period = `${startOfMonth.toLocaleDateString('default', { month: 'long' })} ${currentYear}`;

    // Fetch user profile and stats
    const profile = await prisma.profile.findUnique({ where: { userId } });

    // Fetch daily goals in this period
    const dailyGoals = await prisma.dailyGoal.findMany({
      where: {
        userId,
        date: {
          gte: startOfMonth,
          lte: endOfMonth,
        },
      },
      include: { template: true, customGoal: true },
    });

    if (dailyGoals.length === 0) {
      res.status(404).json({ error: 'No goal tracker activity found for this month to generate a report' });
      return;
    }

    // Aggregate statistics
    let totalPlanned = 0;
    let totalCompleted = 0;

    const categoryTotals: { [key: string]: { planned: number; completed: number } } = {};
    const goalTotals: { [key: string]: { name: string; category: string; planned: number; completed: number; unit: string } } = {};

    dailyGoals.forEach((goal) => {
      const category = goal.template?.category || goal.customGoal?.category || 'Custom';
      const name = goal.template?.name || goal.customGoal?.name || 'Custom Goal';

      totalPlanned += goal.targetValue;
      totalCompleted += goal.completedValue;

      if (!categoryTotals[category]) {
        categoryTotals[category] = { planned: 0, completed: 0 };
      }
      categoryTotals[category].planned += goal.targetValue;
      categoryTotals[category].completed += goal.completedValue;

      const key = `${category}_${name}`;
      if (!goalTotals[key]) {
        goalTotals[key] = { name, category, planned: 0, completed: 0, unit: goal.unit };
      }
      goalTotals[key].planned += goal.targetValue;
      goalTotals[key].completed += goal.completedValue;
    });

    const averageCompletion = totalPlanned > 0 ? (totalCompleted / totalPlanned) * 100 : 0;
    const clampedAverageCompletion = Math.min(100, Math.max(0, averageCompletion));

    const categoryCompletions = Object.keys(categoryTotals).map((cat) => {
      const stats = categoryTotals[cat];
      const rate = stats.planned > 0 ? (stats.completed / stats.planned) * 100 : 0;
      return {
        category: cat,
        completionRate: Math.min(100, Math.max(0, rate)),
      };
    });

    let strongestCategory = 'None';
    let highestRate = -1;
    categoryCompletions.forEach((cat) => {
      if (cat.completionRate > highestRate) {
        highestRate = cat.completionRate;
        strongestCategory = cat.category;
      }
    });

    const goalsSummary = Object.keys(goalTotals).map((k) => {
      const g = goalTotals[k];
      const rate = g.planned > 0 ? (g.completed / g.planned) * 100 : 0;
      return {
        name: g.name,
        category: g.category,
        rate: Math.min(100, Math.max(0, rate)),
        unit: g.unit,
      };
    });

    let improvementSuggestions = '';
    if (clampedAverageCompletion < 40) {
      improvementSuggestions = 'Your monthly average is below 40%. Consistency is key. Scale back the number of daily items, simplify targets, and focus on establishing baseline habits first.';
    } else if (clampedAverageCompletion < 75) {
      improvementSuggestions = 'Good monthly progress! You are completing most of your goals. Identify the categories with lower completion and design micro-incentives or place physical reminders near you.';
    } else {
      improvementSuggestions = 'Stellar month! An average completion rate of 75%+ shows fantastic self-discipline. Explore new areas of learning or fitness to continue expanding your scope.';
    }

    const histories = await prisma.goalHistory.findMany({
      where: {
        userId,
        date: {
          gte: startOfMonth,
          lte: endOfMonth,
        },
      },
    });
    const xpGained = histories.reduce((sum, h) => sum + h.xpGained, 0);

    const filename = `monthly_report_${userId}_${currentYear}_${currentMonth + 1}.pdf`;
    const relativePdfPath = `/reports/${filename}`;
    const absolutePdfPath = path.join(process.cwd(), 'public', 'reports', filename);

    const statsPayload = {
      name,
      email,
      level: profile?.level || 1,
      xp: profile?.xp || 0,
      period,
      averageCompletion: clampedAverageCompletion,
      xpGained,
      strongestCategory,
      completionRateByCategory: categoryCompletions,
      improvementSuggestions,
      goalsSummary,
    };

    await generatePdfReport(statsPayload, absolutePdfPath);

    const dbReport = await prisma.monthlyReport.create({
      data: {
        userId,
        month: currentMonth + 1,
        year: currentYear,
        averageCompletion: clampedAverageCompletion,
        strongestCategory,
        improvementSuggestions,
        reportPdfPath: relativePdfPath,
      },
    });

    res.status(200).json({
      report: dbReport,
      pdfUrl: relativePdfPath,
    });
  } catch (error: any) {
    console.error('Monthly report error:', error);
    res.status(500).json({ error: 'Server error generating monthly report' });
  }
};

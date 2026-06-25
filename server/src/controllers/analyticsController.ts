import { Response } from 'express';
import { prisma } from '../config/db.js';
import { AuthenticatedRequest } from '../middleware/auth.js';

export const getWeeklyAnalytics = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const sevenDaysAgo = new Date(today);
    sevenDaysAgo.setDate(today.getDate() - 6);

    const fourteenDaysAgo = new Date(today);
    fourteenDaysAgo.setDate(today.getDate() - 13);

    // Get history for last 14 days
    const history = await prisma.goalHistory.findMany({
      where: {
        userId,
        date: {
          gte: fourteenDaysAgo,
          lte: today,
        },
      },
      orderBy: { date: 'asc' },
    });

    // Segment into current week and previous week
    const currentWeekHistory = history.filter((h) => new Date(h.date) >= sevenDaysAgo);
    const previousWeekHistory = history.filter((h) => new Date(h.date) < sevenDaysAgo);

    const currentWeekAvg =
      currentWeekHistory.length > 0
        ? currentWeekHistory.reduce((sum, h) => sum + h.completionPercentage, 0) / currentWeekHistory.length
        : 0;

    const previousWeekAvg =
      previousWeekHistory.length > 0
        ? previousWeekHistory.reduce((sum, h) => sum + h.completionPercentage, 0) / previousWeekHistory.length
        : 0;

    // Get weekly daily goals to group by category completion
    const weeklyGoals = await prisma.dailyGoal.findMany({
      where: {
        userId,
        date: {
          gte: sevenDaysAgo,
          lte: today,
        },
      },
      include: {
        template: true,
        customGoal: true,
      },
    });

    const categoryStats: { [key: string]: { total: number; completed: number; count: number } } = {};

    weeklyGoals.forEach((goal) => {
      const category = goal.template?.category || goal.customGoal?.category || 'Custom';
      if (!categoryStats[category]) {
        categoryStats[category] = { total: 0, completed: 0, count: 0 };
      }
      categoryStats[category].count++;
      categoryStats[category].total += goal.targetValue;
      categoryStats[category].completed += goal.completedValue;
    });

    const categoryData = Object.keys(categoryStats).map((cat) => {
      const stats = categoryStats[cat];
      const rate = stats.count > 0 ? (stats.completed / stats.total) * 100 : 0;
      return {
        category: cat,
        completionRate: Math.min(100, Math.max(0, isNaN(rate) ? 0 : rate)),
        count: stats.count,
      };
    });

    // Formulate a day-by-day dataset for Recharts
    const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const chartData = [];
    for (let i = 0; i < 7; i++) {
      const date = new Date(sevenDaysAgo);
      date.setDate(sevenDaysAgo.getDate() + i);
      const dayLabel = dayLabels[date.getDay()];
      const historyRecord = currentWeekHistory.find(
        (h) => new Date(h.date).toDateString() === date.toDateString()
      );
      chartData.push({
        day: dayLabel,
        date: date.toISOString().split('T')[0],
        completion: historyRecord ? historyRecord.completionPercentage : 0,
        xp: historyRecord ? historyRecord.xpGained : 0,
      });
    }

    res.status(200).json({
      averageCompletion: currentWeekAvg,
      previousWeekAverage: previousWeekAvg,
      comparisonPercent: currentWeekAvg - previousWeekAvg,
      categoryCompletions: categoryData,
      chartData,
    });
  } catch (error: any) {
    console.error('Weekly analytics error:', error);
    res.status(500).json({ error: 'Server error retrieving weekly analytics' });
  }
};

export const getMonthlyAnalytics = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth(); // 0-indexed

    const startOfMonth = new Date(currentYear, currentMonth, 1);
    const endOfMonth = new Date(currentYear, currentMonth + 1, 0, 23, 59, 59, 999);

    const history = await prisma.goalHistory.findMany({
      where: {
        userId,
        date: {
          gte: startOfMonth,
          lte: endOfMonth,
        },
      },
      orderBy: { date: 'asc' },
    });

    const averageCompletion =
      history.length > 0
        ? history.reduce((sum, h) => sum + h.completionPercentage, 0) / history.length
        : 0;

    // Heatmap calendar data: every day in the month
    const totalDays = endOfMonth.getDate();
    const heatmapData = [];
    for (let day = 1; day <= totalDays; day++) {
      const targetDate = new Date(currentYear, currentMonth, day);
      const record = history.find((h) => new Date(h.date).getDate() === day);
      heatmapData.push({
        date: targetDate.toISOString().split('T')[0],
        day,
        value: record ? record.completionPercentage : 0,
      });
    }

    // Category distribution for Radar chart
    const monthlyGoals = await prisma.dailyGoal.findMany({
      where: {
        userId,
        date: {
          gte: startOfMonth,
          lte: endOfMonth,
        },
      },
      include: {
        template: true,
        customGoal: true,
      },
    });

    const categoryStats: { [key: string]: { total: number; completed: number } } = {};
    monthlyGoals.forEach((goal) => {
      const category = goal.template?.category || goal.customGoal?.category || 'Custom';
      if (!categoryStats[category]) {
        categoryStats[category] = { total: 0, completed: 0 };
      }
      categoryStats[category].total += goal.targetValue;
      categoryStats[category].completed += goal.completedValue;
    });

    const radarData = Object.keys(categoryStats).map((cat) => {
      const rate = (categoryStats[cat].completed / categoryStats[cat].total) * 100;
      return {
        subject: cat,
        A: Math.min(100, Math.max(0, isNaN(rate) ? 0 : rate)),
        fullMark: 100,
      };
    });

    res.status(200).json({
      month: currentMonth + 1,
      year: currentYear,
      averageCompletion,
      heatmapData,
      radarData,
    });
  } catch (error: any) {
    console.error('Monthly analytics error:', error);
    res.status(500).json({ error: 'Server error retrieving monthly analytics' });
  }
};

export const getHistory = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const { startDate, endDate, category, search, sortBy } = req.query;

    const whereClause: any = { userId };

    // Apply date range filters
    if (startDate || endDate) {
      whereClause.date = {};
      if (startDate) {
        whereClause.date.gte = new Date(startDate as string);
      }
      if (endDate) {
        whereClause.date.lte = new Date(endDate as string);
      }
    }

    // Apply category filters
    if (category) {
      whereClause.OR = [
        { template: { category: category as string } },
        { customGoal: { category: category as string } },
      ];
    }

    // Apply search filters
    if (search) {
      const searchStr = search as string;
      if (!whereClause.OR) {
        whereClause.OR = [];
      }
      whereClause.OR.push(
        { template: { name: { contains: searchStr, mode: 'insensitive' } } },
        { customGoal: { name: { contains: searchStr, mode: 'insensitive' } } },
        { notes: { contains: searchStr, mode: 'insensitive' } }
      );
    }

    let orderByClause: any = { date: 'desc' };
    if (sortBy === 'completion_asc') {
      orderByClause = { completedValue: 'asc' };
    } else if (sortBy === 'completion_desc') {
      orderByClause = { completedValue: 'desc' };
    }

    const dailyGoals = await prisma.dailyGoal.findMany({
      where: whereClause,
      include: {
        template: true,
        customGoal: true,
      },
      orderBy: orderByClause,
    });

    res.status(200).json({ history: dailyGoals });
  } catch (error: any) {
    console.error('History error:', error);
    res.status(500).json({ error: 'Server error retrieving goal history' });
  }
};

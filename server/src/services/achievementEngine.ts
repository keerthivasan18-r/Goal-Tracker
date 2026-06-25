import { prisma } from '../config/db.js';

interface AchievementDefinition {
  name: string;
  description: string;
  icon: string;
}

const BADGES: AchievementDefinition[] = [
  {
    name: 'First Step',
    description: 'Logged your very first daily goal activity.',
    icon: 'Footprints',
  },
  {
    name: 'Perfect Day',
    description: 'Achieved 100% completion rate on all planned goals for a single day.',
    icon: 'CheckCircle',
  },
  {
    name: 'Streak Starter',
    description: 'Maintained a daily goal streak of 3 consecutive days.',
    icon: 'Zap',
  },
  {
    name: 'Consistent Tracker',
    description: 'Maintained a daily goal streak of 7 consecutive days.',
    icon: 'CalendarDays',
  },
  {
    name: 'Unstoppable',
    description: 'Maintained a daily goal streak of 30 consecutive days.',
    icon: 'Flame',
  },
  {
    name: 'Goal Crusher',
    description: 'Completed 10 goals in total.',
    icon: 'Trophy',
  },
  {
    name: 'Centurion',
    description: 'Completed 100 goals in total.',
    icon: 'Crown',
  },
  {
    name: 'XP Novice',
    description: 'Earned 100 XP and reached Level 2.',
    icon: 'UserPlus',
  },
  {
    name: 'XP Expert',
    description: 'Earned 500 XP and reached Level 6.',
    icon: 'ShieldAlert',
  },
];

export const evaluateProgress = async (userId: string, dateStr: string): Promise<any> => {
  try {
    // Parse target date (YYYY-MM-DD)
    const targetDate = new Date(dateStr);
    targetDate.setUTCHours(0, 0, 0, 0);

    // 1. Fetch all daily goals for this user on this date
    const dailyGoals = await prisma.dailyGoal.findMany({
      where: {
        userId,
        date: targetDate,
      },
    });

    if (dailyGoals.length === 0) {
      return { message: 'No goals found for this date' };
    }

    // 2. Calculate average completion percentage for this date
    // Completion % = (Completed Target / Planned Target) * 100
    let totalPct = 0;
    let completedGoalsOnDay = 0;
    dailyGoals.forEach((goal) => {
      const pct = goal.targetValue > 0 ? (goal.completedValue / goal.targetValue) * 100 : 0;
      totalPct += Math.min(100, Math.max(0, pct)); // clamp 0-100
      if (goal.isCompleted || pct >= 99.9) {
        completedGoalsOnDay++;
      }
    });
    const dayAverageCompletion = totalPct / dailyGoals.length;

    // 3. Upsert GoalHistory for this day
    // We calculate standard XP gained for the day: 
    // - 10 XP per fully completed goal
    // - 25 XP bonus for a perfect day (100% completion)
    const baseXPGained = completedGoalsOnDay * 10;
    const perfectDayBonus = dayAverageCompletion >= 99.9 ? 25 : 0;
    const dayXPGained = baseXPGained + perfectDayBonus;

    await prisma.goalHistory.upsert({
      where: {
        userId_date: {
          userId,
          date: targetDate,
        },
      },
      update: {
        completionPercentage: dayAverageCompletion,
        xpGained: dayXPGained,
      },
      create: {
        userId,
        date: targetDate,
        completionPercentage: dayAverageCompletion,
        xpGained: dayXPGained,
      },
    });

    // 4. Recalculate User total XP & Level
    // We calculate total XP dynamically based on all history and completed goals to avoid double-counting
    const allHistory = await prisma.goalHistory.findMany({
      where: { userId },
    });

    const totalXP = allHistory.reduce((sum, h) => sum + h.xpGained, 0);
    const newLevel = Math.floor(totalXP / 100) + 1;

    // Fetch profile to see if level increased
    const profile = await prisma.profile.findUnique({ where: { userId } });
    const oldLevel = profile?.level || 1;

    // Update Profile
    await prisma.profile.update({
      where: { userId },
      data: {
        xp: totalXP,
        level: newLevel,
      },
    });

    // Create level-up notification if increased
    if (newLevel > oldLevel) {
      await prisma.notification.create({
        data: {
          userId,
          title: '🎉 Level Up!',
          message: `Congratulations! You reached Level ${newLevel}. Keep crushing your goals!`,
          type: 'ACHIEVEMENT',
        },
      });
    }

    // 5. Check and unlock Achievements
    const unlockedBadges: string[] = [];

    // Check "First Step"
    const totalGoalsCompletedCount = await prisma.dailyGoal.count({
      where: { userId, isCompleted: true },
    });

    if (totalGoalsCompletedCount > 0) {
      await awardBadge(userId, 'First Step', unlockedBadges);
    }

    // Check "Goal Crusher" (10+ goals)
    if (totalGoalsCompletedCount >= 10) {
      await awardBadge(userId, 'Goal Crusher', unlockedBadges);
    }

    // Check "Centurion" (100+ goals)
    if (totalGoalsCompletedCount >= 100) {
      await awardBadge(userId, 'Centurion', unlockedBadges);
    }

    // Check "Perfect Day"
    const hasPerfectDay = allHistory.some((h) => h.completionPercentage >= 99.9);
    if (hasPerfectDay) {
      await awardBadge(userId, 'Perfect Day', unlockedBadges);
    }

    // Check "XP Novice" (Level 2+)
    if (newLevel >= 2) {
      await awardBadge(userId, 'XP Novice', unlockedBadges);
    }

    // Check "XP Expert" (Level 6+)
    if (newLevel >= 6) {
      await awardBadge(userId, 'XP Expert', unlockedBadges);
    }

    // Check Streaks (consecutive days with average completion >= 50%)
    // Let's calculate the streak from allHistory
    const streakDays = calculateStreak(allHistory);
    
    if (streakDays >= 3) {
      await awardBadge(userId, 'Streak Starter', unlockedBadges);
    }
    if (streakDays >= 7) {
      await awardBadge(userId, 'Consistent Tracker', unlockedBadges);
    }
    if (streakDays >= 30) {
      await awardBadge(userId, 'Unstoppable', unlockedBadges);
    }

    return {
      date: dateStr,
      completionPercentage: dayAverageCompletion,
      xpGained: dayXPGained,
      totalXP,
      level: newLevel,
      unlockedBadges,
      streak: streakDays,
    };
  } catch (error) {
    console.error('Error evaluating achievement progress:', error);
    throw error;
  }
};

const awardBadge = async (userId: string, badgeName: string, unlockedList: string[]) => {
  const badgeDef = BADGES.find((b) => b.name === badgeName);
  if (!badgeDef) return;

  // Check if already unlocked
  const existing = await prisma.achievement.findUnique({
    where: {
      userId_badgeName: {
        userId,
        badgeName,
      },
    },
  });

  if (!existing) {
    await prisma.achievement.create({
      data: {
        userId,
        badgeName: badgeDef.name,
        badgeDescription: badgeDef.description,
        badgeIcon: badgeDef.icon,
      },
    });

    await prisma.notification.create({
      data: {
        userId,
        title: `🏆 Achievement Unlocked: ${badgeDef.name}`,
        message: badgeDef.description,
        type: 'ACHIEVEMENT',
      },
    });

    unlockedList.push(badgeName);
  }
};

const calculateStreak = (history: { date: Date; completionPercentage: number }[]): number => {
  if (history.length === 0) return 0;

  // Sort dates descending
  const sortedDates = [...history]
    .filter((h) => h.completionPercentage >= 50.0)
    .map((h) => {
      const d = new Date(h.date);
      d.setUTCHours(0, 0, 0, 0);
      return d.getTime();
    })
    .sort((a, b) => b - a); // descending

  if (sortedDates.length === 0) return 0;

  const oneDayMs = 24 * 60 * 60 * 1000;
  
  // Check if today or yesterday is the start of the streak
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const todayTime = today.getTime();
  const yesterdayTime = todayTime - oneDayMs;

  const newestTime = sortedDates[0];
  if (newestTime !== todayTime && newestTime !== yesterdayTime) {
    // Streak is broken (last completed day is older than yesterday)
    return 0;
  }

  let currentStreak = 1;
  let lastTime = newestTime;

  for (let i = 1; i < sortedDates.length; i++) {
    const diff = lastTime - sortedDates[i];
    if (diff === oneDayMs) {
      currentStreak++;
      lastTime = sortedDates[i];
    } else if (diff > oneDayMs) {
      // gap in days, streak ends
      break;
    }
    // if diff is 0 (duplicate date), ignore
  }

  return currentStreak;
};

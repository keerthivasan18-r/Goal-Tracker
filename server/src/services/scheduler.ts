import cron from 'node-cron';
import { prisma } from '../config/db.js';
import { transporter } from '../config/mail.js';
import { getWeeklyReport, getMonthlyReport } from '../controllers/reportController.js';

// Setup background jobs
export const initializeScheduler = () => {
  console.log('⏰ Initializing background scheduler jobs...');

  // 1. Morning Reminder - Runs daily at 8:00 AM (0 8 * * *)
  cron.schedule('0 8 * * *', async () => {
    try {
      console.log('⏰ Running Morning Reminder Cron...');
      const users = await prisma.user.findMany({
        where: { settings: { morningReminder: true } },
      });

      for (const user of users) {
        await prisma.notification.create({
          data: {
            userId: user.id,
            title: '☀️ Good Morning!',
            message: 'A brand new day to achieve your goals! Take a moment to plan today\'s targets.',
            type: 'REMINDER',
          },
        });
      }
    } catch (err) {
      console.error('Error in morning reminder cron:', err);
    }
  });

  // 2. Hydration Reminder - Runs daily every 4 hours between 8 AM and 8 PM (0 8-20/4 * * *)
  cron.schedule('0 8-20/4 * * *', async () => {
    try {
      console.log('⏰ Running Hydration Reminder Cron...');
      const users = await prisma.user.findMany({
        where: { settings: { hydrationReminder: true } },
      });

      for (const user of users) {
        await prisma.notification.create({
          data: {
            userId: user.id,
            title: '💧 Stay Hydrated!',
            message: 'Don\'t forget to drink a glass of water. Keep your hydration target on track!',
            type: 'REMINDER',
          },
        });
      }
    } catch (err) {
      console.error('Error in hydration reminder cron:', err);
    }
  });

  // 3. Workout & Reading Reminders - Runs daily at 5:00 PM (0 17 * * *)
  cron.schedule('0 17 * * *', async () => {
    try {
      console.log('⏰ Running Evening Activity Cron...');
      const users = await prisma.user.findMany({
        where: {
          settings: {
            OR: [{ workoutReminder: true }, { readingReminder: true }],
          },
        },
        include: { settings: true },
      });

      for (const user of users) {
        if (user.settings?.workoutReminder) {
          await prisma.notification.create({
            data: {
              userId: user.id,
              title: '🏋️‍♂️ Workout Time',
              message: 'Time for your workout session. Let\'s get active and gain some XP!',
              type: 'REMINDER',
            },
          });
        }
        if (user.settings?.readingReminder) {
          await prisma.notification.create({
            data: {
              userId: user.id,
              title: '📖 Reading Reminder',
              message: 'Set aside some quiet time to read your book today.',
              type: 'REMINDER',
            },
          });
        }
      }
    } catch (err) {
      console.error('Error in activity reminder cron:', err);
    }
  });

  // 4. Sleep Reminder - Runs daily at 10:00 PM (0 22 * * *)
  cron.schedule('0 22 * * *', async () => {
    try {
      console.log('⏰ Running Sleep Reminder Cron...');
      const users = await prisma.user.findMany({
        where: { settings: { sleepReminder: true } },
      });

      for (const user of users) {
        await prisma.notification.create({
          data: {
            userId: user.id,
            title: '🌙 Wind Down Reminder',
            message: 'Time to prepare for bed. Aim for your sleep target to recover well.',
            type: 'REMINDER',
          },
        });
      }
    } catch (err) {
      console.error('Error in sleep reminder cron:', err);
    }
  });

  // 5. Weekly Reports Scheduler - Runs every Sunday at midnight (0 0 * * 0)
  // (In practice, reports will also be triggerable via API for instant display)
  cron.schedule('0 0 * * 0', async () => {
    try {
      console.log('⏰ Running Weekly Report Cron...');
      // We log report triggers. Real implementation triggers email dispatching for users with settings.weeklyReportEmail = true
    } catch (err) {
      console.error('Error in weekly report cron:', err);
    }
  });

  console.log('⏰ Background cron jobs successfully scheduled.');
};

// Helper for testing/demoing to immediately seed some reminders
export const triggerAllMockReminders = async (userId: string) => {
  const reminders = [
    { title: '☀️ Morning Reminder (Triggered)', message: 'Start your day right and check off your goals!', type: 'REMINDER' },
    { title: '💧 Hydration Check (Triggered)', message: 'Hydration is crucial. Log your water intake now!', type: 'REMINDER' },
    { title: '🏋️‍♂️ Fitness Alert (Triggered)', message: 'Log your workout metrics to maintain your streak!', type: 'REMINDER' },
    { title: '🌙 Sleep Schedule (Triggered)', message: 'Rest and recovery. Ensure you log your sleep hours.', type: 'REMINDER' }
  ];

  const created = [];
  for (const r of reminders) {
    const notif = await prisma.notification.create({
      data: {
        userId,
        title: r.title,
        message: r.message,
        type: r.type,
      }
    });
    created.push(notif);
  }
  return created;
};

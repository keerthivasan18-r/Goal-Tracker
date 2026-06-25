import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const staticGoals = [
  {
    name: 'Sleep',
    category: 'Health',
    unit: 'hours',
    defaultTarget: 8.0,
    description: 'Daily sleep duration for recovery and health.',
  },
  {
    name: 'Workout',
    category: 'Fitness',
    unit: 'minutes',
    defaultTarget: 45.0,
    description: 'Active exercise or workout session.',
  },
  {
    name: 'Walking',
    category: 'Fitness',
    unit: 'steps',
    defaultTarget: 10000.0,
    description: 'Daily step count tracker.',
  },
  {
    name: 'Reading',
    category: 'Learning',
    unit: 'pages',
    defaultTarget: 20.0,
    description: 'Reading books, articles, or papers.',
  },
  {
    name: 'Cycling',
    category: 'Fitness',
    unit: 'km',
    defaultTarget: 10.0,
    description: 'Cycling distance.',
  },
  {
    name: 'Swimming',
    category: 'Fitness',
    unit: 'meters',
    defaultTarget: 1000.0,
    description: 'Swimming laps or distance.',
  },
  {
    name: 'Meditation',
    category: 'Mental Health',
    unit: 'minutes',
    defaultTarget: 15.0,
    description: 'Mindfulness or breathing exercises.',
  },
  {
    name: 'Learning New Skill',
    category: 'Learning',
    unit: 'minutes',
    defaultTarget: 30.0,
    description: 'Deliberate practice of a new skill.',
  },
  {
    name: 'Study',
    category: 'Learning',
    unit: 'hours',
    defaultTarget: 3.0,
    description: 'Focused academic or course study.',
  },
  {
    name: 'Water Intake',
    category: 'Health',
    unit: 'ml',
    defaultTarget: 2500.0,
    description: 'Daily water consumption.',
  },
  {
    name: 'Healthy Meals',
    category: 'Health',
    unit: 'meals',
    defaultTarget: 3.0,
    description: 'Balanced nutritional meals eaten.',
  },
  {
    name: 'Journal',
    category: 'Mental Health',
    unit: 'entries',
    defaultTarget: 1.0,
    description: 'Reflective writing about your day.',
  },
  {
    name: 'Stretching',
    category: 'Fitness',
    unit: 'minutes',
    defaultTarget: 10.0,
    description: 'Flexibility and mobility stretching.',
  },
];

async function main() {
  console.log('Seeding static goal templates...');
  for (const goal of staticGoals) {
    await prisma.goalTemplate.upsert({
      where: { name: goal.name },
      update: {
        category: goal.category,
        unit: goal.unit,
        defaultTarget: goal.defaultTarget,
        description: goal.description,
        isStatic: true,
      },
      create: {
        name: goal.name,
        category: goal.category,
        unit: goal.unit,
        defaultTarget: goal.defaultTarget,
        description: goal.description,
        isStatic: true,
      },
    });
  }
  console.log('Static goal templates successfully seeded!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

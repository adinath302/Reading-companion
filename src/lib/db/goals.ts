import { prisma } from "@/lib/db/prisma";

export interface ReadingGoal {
  id: string;
  type: "daily_pages" | "weekly_books" | "monthly_pages" | "streak";
  target: number;
  current: number;
  startDate: Date;
  endDate: Date | null;
  completed: boolean;
}

function startOfDay(d: Date): Date {
  const r = new Date(d);
  r.setHours(0, 0, 0, 0);
  return r;
}

export async function getReadingGoals(userId: string): Promise<ReadingGoal[]> {
  // Compute goals from actual data rather than a separate table
  const now = new Date();
  const todayStart = startOfDay(now);
  const weekStart = new Date(todayStart);
  weekStart.setDate(weekStart.getDate() - weekStart.getDay());
  const monthStart = new Date(todayStart.getFullYear(), now.getMonth(), 1);

  // Daily: pages read today
  const dailyProgress = await prisma.readingProgress.findMany({
    where: { userId, lastReadAt: { gte: todayStart } },
    select: { id: true },
  });

  // Weekly: books finished this week
  const weeklyBooks = await prisma.readingProgress.findMany({
    where: { userId, lastReadAt: { gte: weekStart } },
    select: {
      currentPage: true,
      book: { select: { totalPages: true } },
    },
  });
  const weeklyFinished = weeklyBooks.filter((r) => {
    if (!r.book.totalPages || !r.currentPage) return false;
    return r.currentPage >= r.book.totalPages * 0.9;
  }).length;

  // Monthly: pages this month
  const monthlyProgress = await prisma.readingProgress.findMany({
    where: { userId, lastReadAt: { gte: monthStart } },
    select: { id: true },
  });

  // Streak
  const interactions = await prisma.aIInteraction.findMany({
    where: { userId },
    select: { createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  const readingDays = new Set<string>();
  for (const i of interactions) {
    const d = startOfDay(i.createdAt).toISOString();
    readingDays.add(d);
  }
  const progressDays = await prisma.readingProgress.findMany({
    where: { userId },
    select: { lastReadAt: true },
  });
  for (const p of progressDays) {
    readingDays.add(startOfDay(p.lastReadAt).toISOString());
  }

  const sortedDays = Array.from(readingDays)
    .map((d) => new Date(d))
    .sort((a, b) => b.getTime() - a.getTime());

  let streak = 0;
  if (sortedDays.length > 0) {
    const todayMs = todayStart.getTime();
    const mostRecentMs = sortedDays[0].getTime();
    if (mostRecentMs === todayMs || mostRecentMs === todayMs - 86_400_000) {
      streak = 1;
      for (let i = 1; i < sortedDays.length; i++) {
        const diff = Math.round(
          Math.abs(sortedDays[i - 1].getTime() - sortedDays[i].getTime()) / 86_400_000,
        );
        if (diff === 1) streak++;
        else break;
      }
    }
  }

  return [
    {
      id: "daily-pages",
      type: "daily_pages",
      target: 20,
      current: dailyProgress.length,
      startDate: todayStart,
      endDate: null,
      completed: dailyProgress.length >= 20,
    },
    {
      id: "weekly-books",
      type: "weekly_books",
      target: 1,
      current: weeklyFinished,
      startDate: weekStart,
      endDate: null,
      completed: weeklyFinished >= 1,
    },
    {
      id: "monthly-pages",
      type: "monthly_pages",
      target: 300,
      current: monthlyProgress.length,
      startDate: monthStart,
      endDate: null,
      completed: monthlyProgress.length >= 300,
    },
    {
      id: "streak",
      type: "streak",
      target: 7,
      current: streak,
      startDate: todayStart,
      endDate: null,
      completed: streak >= 7,
    },
  ];
}

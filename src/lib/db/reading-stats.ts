import { prisma } from "@/lib/db/prisma";

export interface ReadingStats {
  totalPagesRead: number;
  totalBooksStarted: number;
  totalBooksFinished: number;
  currentStreak: number;
  longestStreak: number;
  todayPagesRead: number;
  thisWeekPagesRead: number;
  thisMonthPagesRead: number;
  recentActivity: { date: string; pages: number }[];
  favoriteGenre: string | null;
  averageReadingSpeed: number; // pages per day
}

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function daysBetween(a: Date, b: Date): number {
  const msPerDay = 86_400_000;
  return Math.round(
    Math.abs(startOfDay(a).getTime() - startOfDay(b).getTime()) / msPerDay,
  );
}

export async function getReadingStats(userId: string): Promise<ReadingStats> {
  // All progress records
  const progressRecords = await prisma.readingProgress.findMany({
    where: { userId },
    select: {
      currentPage: true,
      lastReadAt: true,
      book: {
        select: {
          totalPages: true,
          status: true,
        },
      },
    },
  });

  // All books started
  const booksStarted = await prisma.readingProgress.count({
    where: { userId },
  });

  // Books finished (progress >= 90% of total pages, or status = archived)
  const booksFinished = await prisma.readingProgress.findMany({
    where: { userId },
    select: {
      currentPage: true,
      book: { select: { totalPages: true } },
    },
  });
  const finishedCount = booksFinished.filter((r) => {
    if (!r.book.totalPages || !r.currentPage) return false;
    return r.currentPage >= r.book.totalPages * 0.9;
  }).length;

  // Total pages read (sum of all currentPage values)
  const totalPagesRead = progressRecords.reduce(
    (sum, r) => sum + (r.currentPage ?? 0),
    0,
  );

  // Today's pages
  const todayStart = startOfDay(new Date());
  const todayPages = await prisma.readingProgress.count({
    where: {
      userId,
      lastReadAt: { gte: todayStart },
    },
  });

  // This week
  const weekStart = new Date();
  weekStart.setDate(weekStart.getDate() - weekStart.getDay());
  weekStart.setHours(0, 0, 0, 0);
  const thisWeekPages = await prisma.readingProgress.count({
    where: {
      userId,
      lastReadAt: { gte: weekStart },
    },
  });

  // This month
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const thisMonthPages = await prisma.readingProgress.count({
    where: {
      userId,
      lastReadAt: { gte: monthStart },
    },
  });

  // Streak calculation from AIInteractions (questions asked = reading days)
  const interactions = await prisma.aIInteraction.findMany({
    where: { userId },
    select: { createdAt: true },
    orderBy: { createdAt: "asc" },
  });

  const readingDays = new Set<string>();
  for (const i of interactions) {
    readingDays.add(startOfDay(i.createdAt).toISOString());
  }

  // Also add days with progress updates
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

  let currentStreak = 0;
  let longestStreak = 0;
  let streak = 0;

  if (sortedDays.length > 0) {
    const today = startOfDay(new Date());
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    // Check if most recent reading day is today or yesterday
    const mostRecent = sortedDays[0];
    if (
      mostRecent.getTime() === today.getTime() ||
      mostRecent.getTime() === yesterday.getTime()
    ) {
      streak = 1;
      for (let i = 1; i < sortedDays.length; i++) {
        const diff = daysBetween(sortedDays[i - 1], sortedDays[i]);
        if (diff === 1) {
          streak++;
        } else {
          break;
        }
      }
      currentStreak = streak;
    }

    // Longest streak
    streak = 1;
    for (let i = 1; i < sortedDays.length; i++) {
      const diff = daysBetween(sortedDays[i - 1], sortedDays[i]);
      if (diff === 1) {
        streak++;
      } else {
        longestStreak = Math.max(longestStreak, streak);
        streak = 1;
      }
    }
    longestStreak = Math.max(longestStreak, streak);
  }

  // Recent 30 days activity
  const recentActivity: { date: string; pages: number }[] = [];
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  for (let i = 0; i < 30; i++) {
    const day = new Date();
    day.setDate(day.getDate() - i);
    day.setHours(0, 0, 0, 0);
    const nextDay = new Date(day);
    nextDay.setDate(nextDay.getDate() + 1);

    const count = await prisma.readingProgress.count({
      where: {
        userId,
        lastReadAt: { gte: day, lt: nextDay },
      },
    });

    recentActivity.push({
      date: day.toISOString().split("T")[0],
      pages: count,
    });
  }

  recentActivity.reverse();

  // Average reading speed (pages per day over last 30 days)
  const totalRecentPages = recentActivity.reduce((s, a) => s + a.pages, 0);
  const averageReadingSpeed = Math.round(totalRecentPages / 30);

  return {
    totalPagesRead,
    totalBooksStarted: booksStarted,
    totalBooksFinished: finishedCount,
    currentStreak,
    longestStreak,
    todayPagesRead: todayPages,
    thisWeekPagesRead: thisWeekPages,
    thisMonthPagesRead: thisMonthPages,
    recentActivity,
    favoriteGenre: null,
    averageReadingSpeed,
  };
}

export async function getReadingHistory(
  userId: string,
  limit = 20,
): Promise<
  {
    bookId: string;
    bookTitle: string;
    currentPage: number;
    totalPages: number | null;
    lastReadAt: Date;
  }[]
> {
  const records = await prisma.readingProgress.findMany({
    where: { userId },
    select: {
      currentPage: true,
      lastReadAt: true,
      book: {
        select: {
          id: true,
          title: true,
          totalPages: true,
        },
      },
    },
    orderBy: { lastReadAt: "desc" },
    take: limit,
  });

  return records.map((r) => ({
    bookId: r.book.id,
    bookTitle: r.book.title,
    currentPage: r.currentPage ?? 0,
    totalPages: r.book.totalPages,
    lastReadAt: r.lastReadAt,
  }));
}

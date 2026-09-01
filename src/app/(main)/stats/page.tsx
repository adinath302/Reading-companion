"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BookOpen, Flame, TrendingUp, Calendar, BarChart3 } from "lucide-react";

interface ReadingStatsData {
  totalPagesRead: number;
  totalBooksStarted: number;
  totalBooksFinished: number;
  currentStreak: number;
  longestStreak: number;
  todayPagesRead: number;
  thisWeekPagesRead: number;
  thisMonthPagesRead: number;
  recentActivity: { date: string; pages: number }[];
  averageReadingSpeed: number;
}

interface HistoryEntry {
  bookId: string;
  bookTitle: string;
  currentPage: number;
  totalPages: number | null;
  lastReadAt: string;
}

export default function ReadingStatsPage() {
  const [stats, setStats] = useState<ReadingStatsData | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const fetchedRef = useRef(false);

  const fetchStats = useCallback(async () => {
    if (fetchedRef.current) return;
    fetchedRef.current = true;
    setLoading(true);
    try {
      const res = await fetch("/api/reading-stats");
      if (res.ok) {
        const data = await res.json();
        setStats(data.stats);
        setHistory(data.history);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchStats();
  }, [fetchStats]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-zinc-500">Loading stats…</p>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-zinc-500">Failed to load stats</p>
      </div>
    );
  }

  const maxActivity = Math.max(...stats.recentActivity.map((a) => a.pages), 1);

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-2xl font-bold">Reading Stats</h1>

      {/* Summary cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-zinc-500">Pages Read</CardTitle>
            <BookOpen className="h-4 w-4 text-zinc-400" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats.totalPagesRead}</div>
            <p className="text-xs text-zinc-400 mt-1">
              {stats.todayPagesRead} today · {stats.thisWeekPagesRead} this week
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-zinc-500">Current Streak</CardTitle>
            <Flame className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats.currentStreak} days</div>
            <p className="text-xs text-zinc-400 mt-1">
              Longest: {stats.longestStreak} days
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-zinc-500">Books</CardTitle>
            <TrendingUp className="h-4 w-4 text-zinc-400" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats.totalBooksFinished}</div>
            <p className="text-xs text-zinc-400 mt-1">
              of {stats.totalBooksStarted} started
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-zinc-500">Avg. Speed</CardTitle>
            <BarChart3 className="h-4 w-4 text-zinc-400" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats.averageReadingSpeed}</div>
            <p className="text-xs text-zinc-400 mt-1">pages per day</p>
          </CardContent>
        </Card>
      </div>

      {/* Activity chart */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">Last 30 Days</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-end gap-1 h-32">
            {stats.recentActivity.map((day) => (
              <div
                key={day.date}
                className="flex-1 flex flex-col items-center gap-1"
                title={`${day.date}: ${day.pages} pages`}
              >
                <div
                  className="w-full bg-blue-500 rounded-t dark:bg-blue-400 min-h-[2px]"
                  style={{ height: `${(day.pages / maxActivity) * 100}%` }}
                />
              </div>
            ))}
          </div>
          <div className="flex justify-between mt-2 text-[10px] text-zinc-400">
            <span>30 days ago</span>
            <span>Today</span>
          </div>
        </CardContent>
      </Card>

      {/* Recent books */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Calendar className="h-4 w-4" />
            Recently Read
          </CardTitle>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="text-sm text-zinc-500">No reading history yet.</p>
          ) : (
            <div className="space-y-3">
              {history.map((entry) => {
                const progress =
                  entry.totalPages && entry.totalPages > 0
                    ? Math.round((entry.currentPage / entry.totalPages) * 100)
                    : 0;
                return (
                  <Link
                    key={entry.bookId}
                    href={`/reader/${entry.bookId}`}
                    className="flex items-center justify-between rounded-md border p-3 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{entry.bookTitle}</p>
                      <p className="text-xs text-zinc-400">
                        Page {entry.currentPage}
                        {entry.totalPages ? ` / ${entry.totalPages}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-24">
                        <div className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-800">
                          <div
                            className="h-full rounded-full bg-blue-500 dark:bg-blue-400"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      </div>
                      <span className="text-xs text-zinc-400 w-10 text-right">{progress}%</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

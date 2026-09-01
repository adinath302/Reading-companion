"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Target, Flame, BookOpen, Calendar, CheckCircle2 } from "lucide-react";

interface Goal {
  id: string;
  type: "daily_pages" | "weekly_books" | "monthly_pages" | "streak";
  target: number;
  current: number;
  completed: boolean;
}

const goalMeta: Record<string, { label: string; icon: typeof Target; unit: string; color: string }> = {
  daily_pages: { label: "Daily Pages", icon: BookOpen, unit: "pages", color: "text-blue-500" },
  weekly_books: { label: "Weekly Books", icon: BookOpen, unit: "books", color: "text-purple-500" },
  monthly_pages: { label: "Monthly Pages", icon: Calendar, unit: "pages", color: "text-green-500" },
  streak: { label: "7-Day Streak", icon: Flame, unit: "days", color: "text-orange-500" },
};

export default function GoalsPage() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const fetchedRef = useRef(false);

  const fetchGoals = useCallback(async () => {
    if (fetchedRef.current) return;
    fetchedRef.current = true;
    setLoading(true);
    try {
      const res = await fetch("/api/goals");
      if (res.ok) {
        const data = await res.json();
        setGoals(data.goals);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchGoals();
  }, [fetchGoals]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-zinc-500">Loading goals…</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-2xl font-bold">Reading Goals</h1>

      <div className="grid gap-4 sm:grid-cols-2">
        {goals.map((goal) => {
          const meta = goalMeta[goal.type];
          const Icon = meta.icon;
          const progress = Math.min((goal.current / goal.target) * 100, 100);

          return (
            <Card key={goal.id}>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <Icon className={`h-4 w-4 ${meta.color}`} />
                  {meta.label}
                </CardTitle>
                {goal.completed && (
                  <CheckCircle2 className="h-5 w-5 text-green-500" />
                )}
              </CardHeader>
              <CardContent>
                <div className="flex items-end justify-between mb-2">
                  <span className="text-3xl font-bold">
                    {goal.current}
                  </span>
                  <span className="text-sm text-zinc-400">
                    / {goal.target} {meta.unit}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-800">
                  <div
                    className={`h-full rounded-full transition-all ${
                      goal.completed ? "bg-green-500" : "bg-blue-500"
                    }`}
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <p className="mt-2 text-xs text-zinc-400">
                  {goal.completed
                    ? "Goal reached!"
                    : `${goal.target - goal.current} ${meta.unit} to go`}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

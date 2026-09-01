"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { BookOpen, MoreVertical, Trash2, Loader2, AlertCircle } from "lucide-react";

interface BookCardProps {
  id: string;
  title: string;
  author: string | null;
  sourceType: string;
  status: string;
  totalPages: number | null;
  progress: {
    currentPage: number | null;
    progressPercent: number | null;
    lastReadAt: Date | null;
  } | null;
}

export function BookCard({ book }: { book: BookCardProps }) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);

  async function handleDelete(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!confirm(`Remove "${book.title}" from your library?`)) return;

    setDeleting(true);
    try {
      await fetch(`/api/books/${book.id}`, { method: "DELETE" });
      router.refresh();
    } finally {
      setDeleting(false);
    }
  }

  const statusConfig = (() => {
    if (book.sourceType === "physical_only") {
      return { label: "Physical book", icon: BookOpen, color: "text-zinc-400" };
    }
    switch (book.status) {
      case "ready":
        return { label: "Ready", icon: BookOpen, color: "text-green-500" };
      case "processing":
        return { label: "Processing…", icon: Loader2, color: "text-blue-500", spin: true };
      case "pending":
        return { label: "Queued", icon: Loader2, color: "text-zinc-400", spin: true };
      case "failed":
        return { label: "Failed", icon: AlertCircle, color: "text-red-500" };
      case "no_text":
        return { label: "No text (scanned?)", icon: AlertCircle, color: "text-amber-500" };
      default:
        return { label: book.status, icon: BookOpen, color: "text-zinc-400" };
    }
  })();

  const StatusIcon = statusConfig.icon;

  return (
    <Link href={`/reader/${book.id}`} className="group block">
      <Card className="transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900">
        <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
          <CardTitle className="text-base font-medium leading-snug">
            {book.title}
          </CardTitle>
          <DropdownMenu>
            <DropdownMenuTrigger asChild onClick={(e) => e.preventDefault()}>
              <Button variant="ghost" size="icon" className="h-6 w-6 opacity-0 group-hover:opacity-100">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={handleDelete} disabled={deleting}>
                <Trash2 className="mr-2 h-4 w-4" />
                Remove
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </CardHeader>
        <CardContent>
          {book.author && (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              {book.author}
            </p>
          )}
          <div className={`mt-2 flex items-center gap-2 text-xs ${statusConfig.color}`}>
            <StatusIcon className={`h-3 w-3 ${statusConfig.spin ? "animate-spin" : ""}`} />
            <span>{statusConfig.label}</span>
            {book.progress?.currentPage && (
              <>
                <span>·</span>
                <span>Page {book.progress.currentPage}</span>
              </>
            )}
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

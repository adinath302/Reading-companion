import { redirect } from "next/navigation";

import { getSession } from "@/lib/auth";
import { getUserBooks } from "@/lib/books/service";
import { BookOpen } from "lucide-react";

import { BookCard } from "@/components/library/book-card";
import { AddBookDialog } from "@/components/library/add-book-dialog";
import { UploadBookDialog } from "@/components/library/upload-book-dialog";

export default async function LibraryPage() {
  const session = await getSession();
  if (!session) redirect("/sign-in");

  const rawBooks = await getUserBooks(session.user.id);

  // Flatten progress relation (Prisma returns array even for 1:1)
  const books = rawBooks.map((book) => ({
    ...book,
    progress: book.progress[0] ?? null,
  }));

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Library</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Your books and reading progress
          </p>
        </div>
        <div className="flex gap-2">
          <UploadBookDialog />
          <AddBookDialog />
        </div>
      </div>

      {books.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed p-12 text-center">
          <BookOpen className="mb-4 h-12 w-12 text-zinc-300 dark:text-zinc-600" />
          <h2 className="text-lg font-medium">No books yet</h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Upload a PDF or add a physical book to get started.
          </p>
          <div className="mt-4 flex gap-2">
            <UploadBookDialog />
            <AddBookDialog />
          </div>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {books.map((book) => (
            <BookCard key={book.id} book={book} />
          ))}
        </div>
      )}
    </div>
  );
}

import { redirect } from "next/navigation";

import { getSession } from "@/lib/auth";
import { getBook } from "@/lib/books/service";
import { prisma } from "@/lib/db/prisma";
import { ReaderClient } from "./reader-client";

export default async function ReaderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/sign-in");

  const { id } = await params;
  const book = await getBook(session.user.id, id);

  const currentPage = book.progress[0]?.currentPage ?? 1;

  // Fetch first page server-side for immediate display
  const firstPage = await prisma.page.findFirst({
    where: { bookId: id, pageNumber: currentPage },
    select: {
      id: true,
      pageNumber: true,
      text: true,
      chapter: { select: { id: true, title: true } },
    },
  });

  return (
    <ReaderClient
      book={{
        id: book.id,
        title: book.title,
        author: book.author,
        sourceType: book.sourceType,
        status: book.status,
        totalPages: book.totalPages,
        currentPage: book.progress[0]?.currentPage ?? null,
      }}
      userId={session.user.id}
      initialPage={firstPage}
    />
  );
}

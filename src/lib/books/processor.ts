import "server-only";

import { prisma } from "@/lib/db/prisma";
import { getStorage } from "@/lib/storage";
import { pdfParser } from "./pdf-parser";
import { chunkDocument } from "./chunker";

/**
 * Process a book: extract text from PDF, build page/paragraph/sentence
 * structure, chunk for RAG, and persist everything to the database.
 *
 * This is designed to run as a background job — it updates the book's
 * status as it progresses.
 */
export async function processBook(bookId: string) {
  const book = await prisma.book.findUnique({ where: { id: bookId } });
  if (!book) throw new Error(`Book ${bookId} not found`);
  if (!book.fileKey) throw new Error(`Book ${bookId} has no file key`);

  // Mark as processing
  await prisma.book.update({
    where: { id: bookId },
    data: { status: "processing" },
  });

  try {
    // 1. Download file from storage
    const storage = getStorage();
    const fileBuffer = await storage.download(book.fileKey);

    // 2. Parse the document
    const doc = await pdfParser.parse(new Uint8Array(fileBuffer), {
      fileName: book.title,
    });

    // 3. Check if scanned
    if (doc.meta.likelyScanned) {
      await prisma.book.update({
        where: { id: bookId },
        data: {
          status: "no_text",
          likelyScanned: true,
          processingError: "This PDF appears to be scanned. OCR support is coming soon.",
        },
      });
      return { success: false, reason: "scanned" };
    }

    // 4. Persist pages, paragraphs, sentences, and chapters in a transaction
    await prisma.$transaction(async (tx) => {
      // Clear any existing data (for re-processing)
      await tx.sentence.deleteMany({ where: { paragraph: { page: { bookId } } } });
      await tx.paragraph.deleteMany({ where: { page: { bookId } } });
      await tx.page.deleteMany({ where: { bookId } });
      await tx.chapter.deleteMany({ where: { bookId } });

      // Create chapters
      const chapterRecords = await Promise.all(
        doc.chapters.map((ch) =>
          tx.chapter.create({
            data: {
              bookId,
              index: ch.index,
              title: ch.title,
              startPage: ch.startPage,
              endPage: ch.endPage,
            },
          }),
        ),
      );

      // Create pages, paragraphs, sentences
      for (const page of doc.pages) {
        // Find matching chapter by checking page number range
        const matchingChapter = doc.chapters.find(
          (ch) => page.pageNumber >= ch.startPage && page.pageNumber <= ch.endPage,
        );
        const chapterRecord = matchingChapter
          ? chapterRecords.find((ch) => ch.index === matchingChapter.index)
          : null;

        const dbPage = await tx.page.create({
          data: {
            bookId,
            chapterId: chapterRecord?.id ?? null,
            pageNumber: page.pageNumber,
            sheetIndex: page.sheetIndex,
            text: page.text,
          },
        });

        for (const para of page.paragraphs) {
          const dbParagraph = await tx.paragraph.create({
            data: {
              pageId: dbPage.id,
              paragraphIndex: para.index,
              text: para.text,
            },
          });

          for (const sentence of para.sentences) {
            await tx.sentence.create({
              data: {
                paragraphId: dbParagraph.id,
                sentenceIndex: sentence.index,
                text: sentence.text,
              },
            });
          }
        }
      }
    });

    // 5. Chunk the document
    const chunks = chunkDocument(doc);

    // 6. Persist chunks
    await prisma.bookChunk.deleteMany({ where: { bookId } });

    // Pre-fetch chapter IDs for chunk assignment
    const allChapters = await prisma.chapter.findMany({
      where: { bookId },
      select: { id: true, index: true },
    });

    await Promise.all(
      chunks.map((chunk) => {
        const chapterId = chunk.chapterIndex !== null
          ? allChapters.find((ch) => ch.index === chunk.chapterIndex)?.id ?? null
          : null;

        return prisma.bookChunk.create({
          data: {
            bookId,
            chunkIndex: chunk.chunkIndex,
            content: chunk.content,
            pageNumber: chunk.pageNumber,
            endPageNumber: chunk.endPageNumber,
            approxTokens: chunk.approxTokens,
            chapterId,
          },
        });
      }),
    );

    // 7. Update book metadata
    await prisma.book.update({
      where: { id: bookId },
      data: {
        status: "ready",
        totalPages: doc.totalPages,
        pageNumberOffset: doc.meta.pageNumberOffset,
        likelyScanned: doc.meta.likelyScanned,
        processedAt: new Date(),
      },
    });

    return {
      success: true,
      pages: doc.pages.length,
      chunks: chunks.length,
      chapters: doc.chapters.length,
      warnings: doc.meta.warnings,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";

    await prisma.book.update({
      where: { id: bookId },
      data: {
        status: "failed",
        processingError: message,
      },
    });

    throw error;
  }
}

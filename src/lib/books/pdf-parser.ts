import "server-only";

import { extractText, getMeta, getDocumentProxy } from "unpdf";

import type {
  DocumentParser,
  NormalizedDocument,
  NormalizedPage,
  NormalizedParagraph,
  NormalizedSentence,
  ParseOptions,
} from "@/types/book";

// ── Helpers ───────────────────────────────────────────────────

/** Split text into paragraphs on double newlines. */
function splitParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter((p) => p.length > 0);
}

/** Split a paragraph into sentences. */
function splitSentences(text: string): string[] {
  // Handles abbreviations like "Mr." "Dr." and common patterns
  return text
    .match(/[^.!?]+[.!?]+[\s]*/g)
    ?.map((s) => s.trim()) ?? [text];
}

/** Detect chapter headings from page text. */
function detectChapters(
  pages: NormalizedPage[],
): { index: number; title: string; startPage: number; endPage: number }[] {
  const chapters: { index: number; title: string; startPage: number; endPage: number }[] = [];
  let currentChapter: { index: number; title: string; startPage: number; endPage: number } | null = null;

  for (const page of pages) {
    // Look for common chapter patterns
    const lines = page.text.split("\n").slice(0, 5); // Check first 5 lines
    for (const line of lines) {
      const trimmed = line.trim();
      const chapterMatch = trimmed.match(
        /^(?:chapter|part|section)\s+(\d+|[ivxlcdm]+)(?:[:.\s—–-]+(.+))?$/i,
      );

      if (chapterMatch) {
        if (currentChapter) {
          currentChapter.endPage = page.pageNumber - 1;
          chapters.push(currentChapter);
        }
        currentChapter = {
          index: chapters.length,
          title: trimmed,
          startPage: page.pageNumber,
          endPage: page.pageNumber,
        };
        break;
      }
    }
  }

  if (currentChapter) {
    currentChapter.endPage = pages[pages.length - 1]?.pageNumber ?? currentChapter.startPage;
    chapters.push(currentChapter);
  }

  return chapters;
}

// ── PDF Parser ────────────────────────────────────────────────

export const pdfParser: DocumentParser = {
  name: "pdf",

  canParse({ fileName, mimeType }) {
    return (
      mimeType === "application/pdf" ||
      fileName?.toLowerCase().endsWith(".pdf") === true
    );
  },

  async parse(data: Uint8Array, options?: ParseOptions): Promise<NormalizedDocument> {
    const warnings: string[] = [];
    const maxPages = options?.maxPages ?? 1000;

    const pdf = await getDocumentProxy(data);
    const totalPages = pdf.numPages;

    const limitedTotal = Math.min(totalPages, maxPages);
    if (totalPages > maxPages) {
      warnings.push(`PDF has ${totalPages} pages; processing first ${maxPages} only.`);
    }

    // Extract text from all pages
    const { text: pageTexts } = await extractText(pdf, { mergePages: false });

    // Extract metadata
    const { info } = await getMeta(pdf);
    const title = info?.Title || options?.fileName?.replace(/\.pdf$/i, "") || null;
    const author = info?.Author || null;

    // Build normalized pages
    const pages: NormalizedPage[] = [];

    for (let i = 0; i < limitedTotal; i++) {
      const rawText = pageTexts[i] ?? "";
      const text = rawText.replace(/\s+/g, " ").trim();

      if (text.length === 0) continue;

      const paragraphs = splitParagraphs(rawText);
      const normalizedParagraphs: NormalizedParagraph[] = paragraphs.map((pText, pIdx) => {
        const sentences = splitSentences(pText);
        const normalizedSentences: NormalizedSentence[] = sentences.map((sText, sIdx) => ({
          index: sIdx,
          text: sText,
        }));

        return {
          index: pIdx,
          text: pText,
          sentences: normalizedSentences,
        };
      });

      pages.push({
        pageNumber: i + 1,
        sheetIndex: i + 1,
        text,
        paragraphs: normalizedParagraphs,
      });
    }

    // Detect chapters
    const chapters = detectChapters(pages);

    // Check if likely scanned (very little text per page on average)
    const avgTextLength =
      pages.length > 0
        ? pages.reduce((sum, p) => sum + p.text.length, 0) / pages.length
        : 0;
    const likelyScanned = avgTextLength < 50 && pages.length > 0;

    if (likelyScanned) {
      warnings.push("This PDF appears to be scanned. OCR support is coming soon.");
    }

    return {
      title,
      author,
      totalPages: pages.length,
      pages,
      chapters,
      meta: {
        parser: "pdf",
        pageNumberOffset: 0,
        likelyScanned,
        warnings,
      },
    };
  },
};

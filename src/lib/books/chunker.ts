import "server-only";

import type { NormalizedDocument, BookChunkDraft } from "@/types/book";

/**
 * Approximate token count (1 token ≈ 4 chars for English).
 */
function approxTokenCount(text: string): number {
  return Math.ceil(text.length / 4);
}

/**
 * Target chunk size in tokens. Chunks should be large enough for context
 * but small enough for precise retrieval.
 */
const MAX_CHUNK_TOKENS = 800;
const CHUNK_OVERLAP_SENTENCES = 1;

/**
 * Split a normalized document into semantic chunks for vector search.
 *
 * Strategy:
 * 1. Group paragraphs until we hit the target token count
 * 2. Start a new chunk at paragraph boundaries
 * 3. Overlap by a few sentences for context continuity
 * 4. Track page and chapter provenance for citations
 */
export function chunkDocument(doc: NormalizedDocument): BookChunkDraft[] {
  const chunks: BookChunkDraft[] = [];
  let chunkIndex = 0;

  // Flatten pages into a stream of paragraphs with provenance
  interface ParagraphWithMeta {
    text: string;
    pageNumber: number;
    chapterIndex: number | null;
  }

  const allParagraphs: ParagraphWithMeta[] = [];

  for (const page of doc.pages) {
    // Find which chapter this page belongs to
    let chapterIndex: number | null = null;
    for (let i = 0; i < doc.chapters.length; i++) {
      const ch = doc.chapters[i];
      if (page.pageNumber >= ch.startPage && page.pageNumber <= ch.endPage) {
        chapterIndex = i;
        break;
      }
    }

    for (const para of page.paragraphs) {
      allParagraphs.push({
        text: para.text,
        pageNumber: page.pageNumber,
        chapterIndex,
      });
    }
  }

  // Build chunks by grouping paragraphs
  let currentChunkParagraphs: ParagraphWithMeta[] = [];
  let currentTokens = 0;

  for (const para of allParagraphs) {
    const paraTokens = approxTokenCount(para.text);

    // If adding this paragraph would exceed max, flush the current chunk
    if (currentChunkParagraphs.length > 0 && currentTokens + paraTokens > MAX_CHUNK_TOKENS) {
      chunks.push(buildChunk(currentChunkParagraphs, chunkIndex));
      chunkIndex++;

      // Overlap: keep last N sentences from the previous chunk
      if (CHUNK_OVERLAP_SENTENCES > 0 && currentChunkParagraphs.length > 0) {
        const lastPara = currentChunkParagraphs[currentChunkParagraphs.length - 1];
        const sentences = lastPara.text.match(/[^.!?]+[.!?]+[\s]*/g) ?? [lastPara.text];
        const overlapText = sentences.slice(-CHUNK_OVERLAP_SENTENCES).join(" ").trim();
        if (overlapText.length > 10) {
          currentChunkParagraphs = [
            { text: overlapText, pageNumber: lastPara.pageNumber, chapterIndex: lastPara.chapterIndex },
          ];
          currentTokens = approxTokenCount(overlapText);
          continue;
        }
      }

      currentChunkParagraphs = [];
      currentTokens = 0;
    }

    currentChunkParagraphs.push(para);
    currentTokens += paraTokens;
  }

  // Flush remaining
  if (currentChunkParagraphs.length > 0) {
    chunks.push(buildChunk(currentChunkParagraphs, chunkIndex));
  }

  return chunks;
}

function buildChunk(
  paragraphs: { text: string; pageNumber: number; chapterIndex: number | null }[],
  chunkIndex: number,
): BookChunkDraft {
  const content = paragraphs.map((p) => p.text).join("\n\n");
  const firstPage = paragraphs[0].pageNumber;
  const lastPage = paragraphs[paragraphs.length - 1].pageNumber;

  return {
    chunkIndex,
    content,
    pageNumber: firstPage,
    endPageNumber: lastPage,
    chapterIndex: paragraphs[0].chapterIndex,
    approxTokens: approxTokenCount(content),
  };
}

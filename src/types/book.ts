/**
 * The normalized document model (§17).
 *
 * Every parser — PDF today, EPUB and OCR later — produces a
 * `NormalizedDocument`. Nothing downstream (chunker, persister, retriever)
 * knows or cares which format the text came from. Adding a format means
 * adding one parser, not touching the pipeline.
 *
 *   PDF  ─┐
 *   EPUB ─┼─→ NormalizedDocument ─→ chunker ─→ embeddings ─→ database
 *   OCR  ─┘
 */

/** A sentence, the smallest addressable unit of a book. */
export interface NormalizedSentence {
  /** 0-based position within the parent paragraph. */
  index: number;
  text: string;
}

export interface NormalizedParagraph {
  /** 0-based position within the parent page. */
  index: number;
  text: string;
  sentences: NormalizedSentence[];
}

export interface NormalizedPage {
  /**
   * The page number as a *reader* would say it — "I'm on page 87" (§27).
   *
   * This is not necessarily the PDF's physical sheet index: front matter
   * often means printed page 1 is the 13th sheet. `pageNumber` is the
   * printed number when we can determine it, and `sheetIndex` always keeps
   * the raw position so the two can be reconciled.
   */
  pageNumber: number;
  /** 1-based physical position in the source file. */
  sheetIndex: number;
  /** Full page text, whitespace-normalized. */
  text: string;
  paragraphs: NormalizedParagraph[];
}

export interface NormalizedChapter {
  /** 0-based position in reading order. */
  index: number;
  title: string;
  /** Inclusive range, in `pageNumber` space. */
  startPage: number;
  endPage: number;
}

export interface NormalizedDocument {
  title: string | null;
  author: string | null;
  /** Count of pages that actually carried text. */
  totalPages: number;
  pages: NormalizedPage[];
  /** Empty when the source exposed no usable table of contents. */
  chapters: NormalizedChapter[];
  meta: {
    /** Which parser produced this document. */
    parser: "pdf" | "epub" | "ocr";
    /**
     * Offset between printed page numbers and physical sheets, i.e.
     * `pageNumber = sheetIndex - pageNumberOffset`. Zero when unknown.
     */
    pageNumberOffset: number;
    /**
     * True when the file yielded almost no extractable text, which nearly
     * always means a scanned book that needs OCR (§16). The processor
     * surfaces this to the user instead of storing an empty book.
     */
    likelyScanned: boolean;
    /** Non-fatal problems worth showing the user or logging. */
    warnings: string[];
  };
}

// ── Chunking ─────────────────────────────────────────────────

/**
 * A semantic chunk destined for the vector index. Carries full provenance so
 * every retrieved answer can cite chapter and page (§15).
 */
export interface BookChunkDraft {
  /** 0-based position in reading order across the whole book. */
  chunkIndex: number;
  content: string;
  /** Reader-facing page this chunk starts on. */
  pageNumber: number;
  /** Set when the chunk spans into later pages. */
  endPageNumber: number;
  /** Chapter index into `NormalizedDocument.chapters`, or null if unknown. */
  chapterIndex: number | null;
  /** Rough token count, used to keep prompt assembly within budget. */
  approxTokens: number;
}

// ── Parser contract ──────────────────────────────────────────

export interface ParseOptions {
  /** Filename hint, used for title fallback. */
  fileName?: string;
  /** Abort parsing beyond this many pages. Guards against runaway files. */
  maxPages?: number;
}

/** Implemented by every format parser (§17). */
export interface DocumentParser {
  readonly name: "pdf" | "epub" | "ocr";
  /** Cheap check on magic bytes / extension before committing to a parse. */
  canParse(input: { fileName?: string; mimeType?: string }): boolean;
  parse(data: Uint8Array, options?: ParseOptions): Promise<NormalizedDocument>;
}

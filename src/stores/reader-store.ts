import { create } from "zustand";

interface ReaderStore {
  bookId: string | null;
  currentPage: number | null;
  totalPages: number | null;
  bookTitle: string | null;
  bookAuthor: string | null;
  sourceType: string | null;
  status: string | null;

  setBook: (book: {
    id: string;
    title: string;
    author: string | null;
    totalPages: number | null;
    sourceType: string;
    status: string;
  }) => void;
  setCurrentPage: (page: number) => void;
  reset: () => void;
}

export const useReaderStore = create<ReaderStore>((set) => ({
  bookId: null,
  currentPage: null,
  totalPages: null,
  bookTitle: null,
  bookAuthor: null,
  sourceType: null,
  status: null,

  setBook: (book) =>
    set({
      bookId: book.id,
      bookTitle: book.title,
      bookAuthor: book.author,
      totalPages: book.totalPages,
      sourceType: book.sourceType,
      status: book.status,
    }),
  setCurrentPage: (page) => set({ currentPage: page }),
  reset: () =>
    set({
      bookId: null,
      currentPage: null,
      totalPages: null,
      bookTitle: null,
      bookAuthor: null,
      sourceType: null,
      status: null,
    }),
}));

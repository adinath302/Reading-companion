import { create } from "zustand";

import type { VoiceState } from "@/types/domain";

interface VoiceStore {
  state: VoiceState;
  transcript: string | null;
  error: string | null;
  mediaRecorder: MediaRecorder | null;
  audioChunks: Blob[];

  setState: (state: VoiceState) => void;
  setTranscript: (transcript: string | null) => void;
  setError: (error: string | null) => void;
  setMediaRecorder: (recorder: MediaRecorder | null) => void;
  addAudioChunk: (chunk: Blob) => void;
  clearAudioChunks: () => void;
  reset: () => void;
}

const initialState = {
  state: "idle" as VoiceState,
  transcript: null,
  error: null,
  mediaRecorder: null,
  audioChunks: [] as Blob[],
};

export const useVoiceStore = create<VoiceStore>((set) => ({
  ...initialState,

  setState: (state) => set({ state }),
  setTranscript: (transcript) => set({ transcript }),
  setError: (error) => set({ error }),
  setMediaRecorder: (mediaRecorder) => set({ mediaRecorder }),
  addAudioChunk: (chunk) =>
    set((s) => ({ audioChunks: [...s.audioChunks, chunk] })),
  clearAudioChunks: () => set({ audioChunks: [] }),
  reset: () =>
    set({
      ...initialState,
      mediaRecorder: null,
    }),
}));

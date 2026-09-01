import { VocabularyList } from "@/components/vocabulary/vocabulary-list";

export default function VocabularyPage() {
  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Vocabulary</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Words you&apos;ve saved while reading
        </p>
      </div>
      <div className="max-w-2xl">
        <VocabularyList />
      </div>
    </div>
  );
}

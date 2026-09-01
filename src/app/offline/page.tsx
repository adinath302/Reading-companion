export default function OfflinePage() {
  return (
    <div className="flex h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <div className="rounded-full bg-zinc-100 p-6 dark:bg-zinc-800">
        <svg className="h-12 w-12 text-zinc-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M18.364 5.636a9 9 0 010 12.728m-2.829-2.829a5 5 0 00-.707-.707m-4.243 0a5 5 0 01.707-.707M8.343 8.343a5 5 0 00-.707.707m11.314 0a5 5 0 01-.707.707M12 12h.01" />
        </svg>
      </div>
      <h1 className="text-2xl font-bold">You&apos;re offline</h1>
      <p className="text-zinc-500">
        Check your internet connection and try again.
      </p>
      <a
        href="/library"
        className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
      >
        Go to Library
      </a>
    </div>
  );
}

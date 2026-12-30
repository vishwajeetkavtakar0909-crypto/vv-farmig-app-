import React from "react";

export function ScreenSkeleton({ variant = "grid" }: { variant?: "grid" | "dashboard" | "chat" | "profile" }) {
  if (variant === "dashboard") {
    return (
      <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading">
        <div className="h-44 w-full rounded-3xl bg-stone-200 dark:bg-stone-800" />
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="h-24 rounded-2xl bg-stone-200 dark:bg-stone-800" />
          <div className="h-24 rounded-2xl bg-stone-200 dark:bg-stone-800" />
          <div className="h-24 rounded-2xl bg-stone-200 dark:bg-stone-800 hidden sm:block" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="h-28 rounded-2xl bg-stone-200 dark:bg-stone-800" />
          <div className="h-28 rounded-2xl bg-stone-200 dark:bg-stone-800" />
        </div>
      </div>
    );
  }

  if (variant === "chat") {
    return (
      <div className="flex flex-col gap-3 p-4 animate-pulse" aria-busy="true" aria-label="Loading">
        <div className="h-14 w-3/4 rounded-2xl bg-stone-200 dark:bg-stone-800" />
        <div className="h-12 w-2/3 ml-auto rounded-2xl bg-emerald-200/70 dark:bg-emerald-950/60" />
        <div className="h-20 w-4/5 rounded-2xl bg-stone-200 dark:bg-stone-800" />
      </div>
    );
  }

  if (variant === "profile") {
    return (
      <div className="space-y-4 animate-pulse max-w-3xl mx-auto" aria-busy="true" aria-label="Loading">
        <div className="h-32 rounded-3xl bg-stone-200 dark:bg-stone-800" />
        <div className="h-48 rounded-3xl bg-stone-200 dark:bg-stone-800" />
        <div className="h-40 rounded-3xl bg-stone-200 dark:bg-stone-800" />
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading">
      <div className="h-20 w-full rounded-2xl bg-stone-200 dark:bg-stone-800" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="rounded-3xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden">
            <div className="h-40 bg-stone-200 dark:bg-stone-800" />
            <div className="p-4 space-y-2.5">
              <div className="h-4 w-3/4 rounded bg-stone-200 dark:bg-stone-800" />
              <div className="h-3 w-1/2 rounded bg-stone-200 dark:bg-stone-800" />
              <div className="h-11 w-full rounded-xl bg-stone-200 dark:bg-stone-800 mt-3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

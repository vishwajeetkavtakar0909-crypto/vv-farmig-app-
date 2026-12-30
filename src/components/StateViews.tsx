import React from "react";
import { AlertCircle, Inbox, RotateCcw, WifiOff } from "lucide-react";
import { Language } from "../translations";

export function ErrorState({
  language,
  message,
  onRetry,
}: {
  language: Language;
  message?: string;
  onRetry?: () => void;
}) {
  const title =
    language === "mr"
      ? "माहिती लोड करता आली नाही"
      : language === "hi"
        ? "जानकारी लोड नहीं हो सकी"
        : "Could not load data";
  const retryText =
    language === "mr" ? "पुन्हा प्रयत्न करा" : language === "hi" ? "फिर से कोशिश करें" : "Retry";

  return (
    <div className="w-full py-10 px-4 text-center rounded-3xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/25 space-y-3">
      <div className="w-11 h-11 rounded-2xl bg-rose-100 dark:bg-rose-900/50 text-rose-600 dark:text-rose-300 flex items-center justify-center mx-auto">
        <AlertCircle size={22} />
      </div>
      <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">{title}</h3>
      {message && <p className="text-xs text-stone-600 dark:text-stone-300 max-w-sm mx-auto">{message}</p>}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[44px] px-5 py-2 rounded-2xl bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer active:scale-[0.98] transition-transform"
        >
          <RotateCcw size={15} />
          <span>{retryText}</span>
        </button>
      )}
    </div>
  );
}

export function OfflineBannerInline({
  language,
  onRetry,
}: {
  language: Language;
  onRetry?: () => void;
}) {
  const label =
    language === "mr"
      ? "इंटरनेट बंद आहे. ऑफलाइन माहिती दिसत आहे."
      : language === "hi"
        ? "इंटरनेट बंद है। ऑफ़लाइन जानकारी दिख रही है।"
        : "You are offline. Showing cached info if available.";
  const retryText =
    language === "mr" ? "पुन्हा तपासा" : language === "hi" ? "पुनः प्रयास करें" : "Retry";

  return (
    <div className="w-full p-3 rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 flex flex-wrap items-center justify-between gap-2">
      <span className="text-xs font-bold text-amber-900 dark:text-amber-200 flex items-center gap-2">
        <WifiOff size={15} className="shrink-0" />
        <span>{label}</span>
      </span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[44px] px-4 rounded-xl bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw size={14} />
          <span>{retryText}</span>
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  language,
  title,
  hint,
  onAction,
  actionLabel,
}: {
  language: Language;
  title: string;
  hint?: string;
  onAction?: () => void;
  actionLabel?: string;
}) {
  const defaultAction =
    language === "mr" ? "फिल्टर रीसेट करा" : language === "hi" ? "फ़िल्टर रीसेट करें" : "Reset Filters";

  return (
    <div className="w-full py-12 px-4 text-center rounded-3xl border border-dashed border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 space-y-3">
      <div className="w-11 h-11 rounded-2xl bg-stone-100 dark:bg-stone-800 text-stone-500 dark:text-stone-400 flex items-center justify-center mx-auto">
        <Inbox size={22} />
      </div>
      <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">{title}</h3>
      {hint && <p className="text-xs text-stone-600 dark:text-stone-400 max-w-sm mx-auto">{hint}</p>}
      {onAction && (
        <button
          type="button"
          onClick={onAction}
          className="min-h-[44px] px-5 py-2 rounded-2xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-bold cursor-pointer"
        >
          {actionLabel || defaultAction}
        </button>
      )}
    </div>
  );
}

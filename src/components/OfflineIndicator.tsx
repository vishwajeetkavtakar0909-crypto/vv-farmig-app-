import React from "react";
import { WifiOff } from "lucide-react";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { Language } from "../translations";

export function OfflineIndicator({ language }: { language: Language }) {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  const message =
    language === "mr"
      ? "तुम्ही ऑफलाइन आहात — कॅश केलेली माहिती दिसत आहे. इंटरनेट सुरू होताच डेटा अपडेट होईल."
      : language === "hi"
        ? "आप ऑफ़लाइन हैं — कैश किया गया डेटा दिख रहा है। इंटरनेट जुड़ने पर अपडेट होगा।"
        : "You are offline — showing cached content. Live updates will resume when reconnected.";

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-amber-600 text-white px-4 py-2 text-xs font-bold flex items-center justify-center gap-2 z-40 pt-safe"
    >
      <WifiOff size={14} className="shrink-0" />
      <span>{message}</span>
    </div>
  );
}

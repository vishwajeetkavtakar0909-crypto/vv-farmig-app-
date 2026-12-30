import React, { useState } from "react";
import { Flag, Ban, X, CheckCircle2 } from "lucide-react";
import { Language } from "../translations";
import { apiFetch } from "../lib/api";
import { notifyUser } from "../lib/contact";

export function ReportListingModal({
  isOpen,
  onClose,
  targetType,
  targetId,
  targetName,
  ownerId,
  language,
  onBlocked,
  onRequireAuth,
  isSignedIn,
}: {
  isOpen: boolean;
  onClose: () => void;
  targetType: "marketplace" | "machine" | "user" | "ad";
  targetId: string;
  targetName: string;
  ownerId?: string;
  language: Language;
  onBlocked?: (blockedId: string) => void;
  onRequireAuth?: (reason?: string) => void;
  isSignedIn: boolean;
}) {
  const [reason, setReason] = useState("Misleading information");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  if (!isOpen) return null;

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onClose();
      onRequireAuth?.(language === "mr" ? "तक्रार नोंदवण्यासाठी लॉग इन करा" : language === "hi" ? "रिपोर्ट करने के लिए साइन इन करें" : "Sign in to report this listing");
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch("/api/reports", {
        method: "POST",
        body: JSON.stringify({ target_type: targetType, target_id: targetId, reason, details }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setDone(true);
        notifyUser(language === "mr" ? "तक्रार नोंदवली गेली." : language === "hi" ? "रिपोर्ट दर्ज की गई।" : "Report submitted for review.");
        setTimeout(() => {
          setDone(false);
          setDetails("");
          onClose();
        }, 900);
      } else {
        notifyUser(data.message || "Could not submit report.");
      }
    } catch {
      notifyUser("Network error while submitting report.");
    } finally {
      setBusy(false);
    }
  };

  const handleBlock = async () => {
    if (!ownerId) return;
    if (!isSignedIn) {
      onClose();
      onRequireAuth?.(language === "mr" ? "वापरकर्ता ब्लॉक करण्यासाठी लॉग इन करा" : language === "hi" ? "उपयोगकर्ता को ब्लॉक करने के लिए साइन इन करें" : "Sign in to block a user");
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch("/api/blocks", {
        method: "POST",
        body: JSON.stringify({ blocked_id: ownerId }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        notifyUser(language === "mr" ? "वापरकर्ता ब्लॉक केला." : language === "hi" ? "उपयोगकर्ता को ब्लॉक किया गया।" : "User blocked.");
        onBlocked?.(ownerId);
        onClose();
      } else {
        notifyUser(data.message || "Could not block user.");
      }
    } catch {
      notifyUser("Network error while blocking user.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-md bg-white dark:bg-stone-900 rounded-t-3xl sm:rounded-3xl p-5 pb-safe border border-stone-200 dark:border-stone-800 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <Flag size={18} className="text-rose-500" />
            <span>{language === "mr" ? "जाहिरात तक्रार करा" : language === "hi" ? "लिस्टिंग की रिपोर्ट करें" : "Report listing"}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[44px] min-h-[44px] -mr-2 rounded-full flex items-center justify-center text-stone-500 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        <p className="text-xs text-stone-600 dark:text-stone-300 truncate font-semibold">{targetName}</p>

        {done ? (
          <div className="py-6 text-center space-y-2 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 size={32} className="mx-auto" />
            <p className="text-sm font-bold">
              {language === "mr" ? "धन्यवाद, तक्रार पाठवली गेली." : language === "hi" ? "धन्यवाद, रिपोर्ट भेजी गई।" : "Thank you, report submitted."}
            </p>
          </div>
        ) : (
          <form onSubmit={submitReport} className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                {language === "mr" ? "कारण निवडा" : language === "hi" ? "कारण चुनें" : "Reason"}
              </label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 rounded-xl px-3 text-xs font-semibold"
              >
                <option value="Misleading information">{language === "mr" ? "चुकीची माहिती" : language === "hi" ? "भ्रामक जानकारी" : "Misleading information"}</option>
                <option value="Scam or fraud">{language === "mr" ? "फसवणूक / संशयास्पद" : language === "hi" ? "धोखाधड़ी / संदिग्ध" : "Scam or fraud"}</option>
                <option value="Spam or duplicate">{language === "mr" ? "स्पॅम किंवा पुन्हा जाहिरात" : language === "hi" ? "स्पैम या डुप्लीकेट" : "Spam or duplicate"}</option>
                <option value="Inappropriate content">{language === "mr" ? "अयोग्य मजकूर" : language === "hi" ? "अनुचित सामग्री" : "Inappropriate content"}</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                {language === "mr" ? "अधिक तपशील (पर्यायी)" : language === "hi" ? "अतिरिक्त विवरण (वैकल्पिक)" : "Details (optional)"}
              </label>
              <textarea
                rows={2}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder={language === "mr" ? "थोडक्यात माहिती लिहा..." : language === "hi" ? "संक्षेप में लिखें..." : "Describe the issue briefly..."}
                className="w-full bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 rounded-xl p-3 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[44px] rounded-2xl bg-rose-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {busy
                ? (language === "mr" ? "पाठवत आहे..." : language === "hi" ? "भेज रहे हैं..." : "Submitting...")
                : (language === "mr" ? "तक्रार पाठवा" : language === "hi" ? "रिपोर्ट भेजें" : "Submit Report")}
            </button>

            {ownerId && (
              <button
                type="button"
                disabled={busy}
                onClick={handleBlock}
                className="w-full min-h-[44px] rounded-2xl border border-stone-300 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Ban size={15} className="text-rose-500" />
                <span>{language === "mr" ? "या वापरकर्त्याला ब्लॉक करा" : language === "hi" ? "इस उपयोगकर्ता को ब्लॉक करें" : "Block user"}</span>
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
}

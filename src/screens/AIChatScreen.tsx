import React, { useState, useRef, useEffect, useMemo } from "react";
import { Bot, Send, Image as ImageIcon, X, Lock, Mic, MicOff, Volume2, VolumeX, Trash2 } from "lucide-react";
import Markdown from "react-markdown";
import { Language, translations } from "../translations";
import { getFarmingAdvice } from "../services/geminiService";
import { compressImageFile } from "../lib/imageUtils";
import { notifyUser } from "../lib/contact";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { OfflineBannerInline } from "../components/StateViews";

import { createWelcomeMessage, type AIChatMessage } from "../lib/chatWelcome";

export { createWelcomeMessage, type AIChatMessage };

const TAP_TO_ASK: Record<Language, string[]> = {
  mr: [
    "या हंगामात कोणते पीक घ्यावे?",
    "पाने पिवळी का पडत आहेत?",
    "पाणी केव्हा द्यावे?",
    "मला कोणत्या सरकारी योजनांचा लाभ मिळेल?",
  ],
  hi: [
    "इस मौसम में कौन सी फसल लगाएं?",
    "पत्ते पीले क्यों पड़ रहे हैं?",
    "सिंचाई कब करें?",
    "मुझे कौन सी सरकारी योजनाएं मिल सकती हैं?",
  ],
  en: [
    "Which crop this season?",
    "Why are leaves turning yellow?",
    "When to irrigate?",
    "Which government schemes can I use?",
  ],
};

function getSpeechLang(language: Language): string {
  return language === "mr" ? "mr-IN" : language === "hi" ? "hi-IN" : "en-IN";
}

export default function AIChatScreen({
  language,
  currentUser,
  onRequireAuth,
  messages,
  setMessages,
}: {
  language: Language;
  currentUser?: any;
  onRequireAuth?: (reason?: string) => void;
  messages: AIChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<AIChatMessage[]>>;
}) {
  const t = translations[language];
  const isOnline = useOnlineStatus();
  const [input, setInput] = useState("");
  const [image, setImage] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speakingIdx, setSpeakingIdx] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);
  const listEndRef = useRef<HTMLDivElement>(null);

  const voiceSupported = useMemo(() => {
    if (typeof window === "undefined") return false;
    return Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  }, []);

  const ttsSupported = useMemo(() => {
    if (typeof window === "undefined") return false;
    return "speechSynthesis" in window;
  }, []);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, loading]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {}
      try {
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.cancel();
        }
      } catch {}
    };
  }, []);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 800);
      setImage(compressed);
    } catch (err: any) {
      notifyUser(err?.message || "Could not process image.");
    } finally {
      e.target.value = "";
    }
  };

  const toggleVoiceInput = () => {
    if (!voiceSupported) return;
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setIsListening(false);
      return;
    }
    try {
      const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const rec = new SpeechRec();
      rec.lang = getSpeechLang(language);
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || "";
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      rec.onerror = () => {
        setIsListening(false);
        notifyUser(
          language === "mr"
            ? "आवाज ओळखता आला नाही. मायक्रोफोन परवानगी तपासा."
            : language === "hi"
              ? "आवाज़ समझ नहीं आई। माइक्रोफोन अनुमति जांचें।"
              : "Could not hear clearly. Check microphone permission."
        );
      };
      rec.onend = () => setIsListening(false);
      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
      notifyUser(
        language === "mr"
          ? "या ब्राउझरमध्ये आवाज इनपुट उपलब्ध नाही."
          : language === "hi"
            ? "इस ब्राउज़र में वॉइस इनपुट उपलब्ध नहीं है।"
            : "Voice input is not available on this device."
      );
    }
  };

  const toggleReadAloud = (idx: number, rawText: string) => {
    if (!ttsSupported) return;
    try {
      if (speakingIdx === idx) {
        window.speechSynthesis.cancel();
        setSpeakingIdx(null);
        return;
      }
      window.speechSynthesis.cancel();
      const plain = rawText.replace(/[#*_`>]/g, "").replace(/\s+/g, " ").trim();
      const utter = new SpeechSynthesisUtterance(plain);
      utter.lang = getSpeechLang(language);
      utter.rate = 0.95;
      utter.onend = () => setSpeakingIdx(null);
      utter.onerror = () => setSpeakingIdx(null);
      setSpeakingIdx(idx);
      window.speechSynthesis.speak(utter);
    } catch {
      setSpeakingIdx(null);
    }
  };

  const sendQuestion = async (rawQuery: string, sentImage?: string) => {
    if (!currentUser) {
      onRequireAuth?.(
        language === "mr"
          ? "कृषी सहाय्यक वापरण्यासाठी लॉग इन करा"
          : language === "hi"
            ? "कृषि सहायक उपयोग करने के लिए साइन इन करें"
            : "Sign in to ask the farming assistant"
      );
      return;
    }
    const query = rawQuery.trim();
    if (!query || loading) return;

    const history = messages.slice(-10).map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, { role: "user", text: query, img: sentImage }]);
    setInput("");
    setImage(undefined);
    setLoading(true);
    try {
      const reply = await getFarmingAdvice(query, {
        imageBase64: sentImage,
        history,
        language,
      });
      setMessages((prev) => [...prev, { role: "ai", text: reply }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "ai",
          text:
            language === "mr"
              ? "सध्या संपर्क होऊ शकला नाही. पुन्हा प्रयत्न करा."
              : language === "hi"
                ? "अभी संपर्क नहीं हो सका। फिर से कोशिश करें।"
                : "Could not reach the assistant right now. Please try again.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendQuestion(input, image);
  };

  const handleClearChat = () => {
    try {
      if (ttsSupported) window.speechSynthesis.cancel();
    } catch {}
    setSpeakingIdx(null);
    setMessages([createWelcomeMessage(language)]);
  };

  return (
    <div className="max-w-3xl mx-auto h-full flex flex-col bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl overflow-hidden shadow-sm min-h-[460px]">
      <div className="px-4 py-3 border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-primary/15 dark:bg-emerald-950/60 text-primary dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Bot size={20} />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-stone-900 dark:text-stone-100 truncate">{t.aiAssistant}</h2>
            <p className="text-xs text-stone-600 dark:text-stone-400 truncate">
              {language === "mr"
                ? "पीक सल्ला, आवाज इनपुट व रोग निदान"
                : language === "hi"
                  ? "फसल सलाह, वॉइस इनपुट व रोग पहचान"
                  : "Crop advice, voice input & photo diagnosis"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {messages.length > 1 && (
            <button
              type="button"
              onClick={handleClearChat}
              aria-label="Clear chat"
              title="Clear chat"
              className="min-w-[44px] min-h-[44px] rounded-xl bg-stone-200/70 dark:bg-stone-800 text-stone-700 dark:text-stone-300 flex items-center justify-center cursor-pointer"
            >
              <Trash2 size={16} />
            </button>
          )}
          {!currentUser && (
            <button
              type="button"
              onClick={() => onRequireAuth?.()}
              className="min-h-[44px] px-3 rounded-xl bg-orange-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Lock size={14} /> {t.signInShort}
            </button>
          )}
        </div>
      </div>

      {!isOnline && (
        <div className="p-3 border-b border-stone-200 dark:border-stone-800">
          <OfflineBannerInline language={language} />
        </div>
      )}

      {/* Quick Tap-to-Ask Suggestions */}
      <div className="px-3 py-2.5 bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800 flex gap-2 overflow-x-auto">
        {TAP_TO_ASK[language].map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading || !isOnline}
            onClick={() => sendQuestion(q)}
            className="min-h-[40px] px-3.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-stone-50 dark:bg-stone-950">
        {messages.map((m, idx) => (
          <div key={idx} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                m.role === "user"
                  ? "bg-primary text-white rounded-tr-sm"
                  : "bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-800 rounded-tl-sm"
              }`}
            >
              {m.img && (
                <img
                  src={m.img}
                  alt="Uploaded crop"
                  loading="lazy"
                  className="max-h-44 rounded-xl mb-2 object-cover"
                />
              )}
              {m.role === "ai" ? (
                <div className="space-y-1.5">
                  <div className="prose prose-sm dark:prose-invert max-w-none text-xs text-stone-900 dark:text-stone-100 [&_p]:my-1 [&_li]:my-0.5 [&_strong]:text-stone-900 dark:[&_strong]:text-white">
                    <Markdown>{m.text}</Markdown>
                  </div>
                  {ttsSupported && m.text && (
                    <button
                      type="button"
                      onClick={() => toggleReadAloud(idx, m.text)}
                      className="min-h-[34px] px-2.5 rounded-lg bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      {speakingIdx === idx ? <VolumeX size={14} /> : <Volume2 size={14} />}
                      <span>
                        {speakingIdx === idx
                          ? language === "mr"
                            ? "थांबवा"
                            : language === "hi"
                              ? "रोकें"
                              : "Stop"
                          : language === "mr"
                            ? "ऐका"
                            : language === "hi"
                              ? "सुनें"
                              : "Read aloud"}
                      </span>
                    </button>
                  )}
                </div>
              ) : (
                <p className="break-words">{m.text}</p>
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="px-4 py-2.5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-xs font-semibold text-stone-600 dark:text-stone-300">
              {t.thinking}
            </div>
          </div>
        )}
        <div ref={listEndRef} />
      </div>

      {image && (
        <div className="px-3 pt-2 bg-white dark:bg-stone-900 flex items-center gap-2">
          <div className="relative">
            <img src={image} alt="Preview" className="w-14 h-14 rounded-xl object-cover border border-stone-200 dark:border-stone-700" />
            <button
              type="button"
              onClick={() => setImage(undefined)}
              aria-label="Remove image"
              className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-stone-900 text-white flex items-center justify-center cursor-pointer"
            >
              <X size={12} />
            </button>
          </div>
          <span className="text-xs text-stone-600 dark:text-stone-400">Compressed (≤800px)</span>
        </div>
      )}

      <form onSubmit={handleSend} className="p-3 bg-white dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 flex items-center gap-2">
        <input ref={fileRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          aria-label={t.uploadPhoto}
          className="min-w-[44px] min-h-[44px] rounded-2xl bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 flex items-center justify-center cursor-pointer shrink-0"
        >
          <ImageIcon size={18} />
        </button>
        {voiceSupported && (
          <button
            type="button"
            onClick={toggleVoiceInput}
            aria-label={isListening ? "Stop voice input" : "Start voice input"}
            className={`min-w-[44px] min-h-[44px] rounded-2xl flex items-center justify-center cursor-pointer shrink-0 ${
              isListening
                ? "bg-red-600 text-white"
                : "bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200"
            }`}
          >
            {isListening ? <MicOff size={18} /> : <Mic size={18} />}
          </button>
        )}
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            isListening
              ? language === "mr"
                ? "बोलत रहा..."
                : language === "hi"
                  ? "बोलिए..."
                  : "Listening..."
              : t.typeMessage
          }
          className="flex-1 min-w-0 min-h-[44px] bg-stone-100 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-2xl px-3.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
        />
        <button
          type="submit"
          disabled={loading || !input.trim() || !isOnline}
          aria-label="Send"
          className="min-w-[44px] min-h-[44px] rounded-2xl bg-primary text-white flex items-center justify-center cursor-pointer disabled:opacity-50 shrink-0"
        >
          <Send size={18} />
        </button>
      </form>
    </div>
  );
}

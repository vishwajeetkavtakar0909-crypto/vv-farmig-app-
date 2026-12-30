import React, { useState, useEffect, useRef } from "react";
import { X, MessageCircle, Send, AlertCircle } from "lucide-react";
import { io, Socket } from "socket.io-client";
import { API_BASE_URL, apiFetch, getAuthToken } from "../lib/api";
import { Language } from "../translations";

interface Thread {
  buyer_id: string;
  buyer_name: string;
  last_at: string;
  count: number;
}

export function ChatModal({
  item,
  onClose,
  currentUser,
  language = "mr",
}: {
  item: any;
  onClose: () => void;
  currentUser: any;
  language?: Language;
}) {
  const isSeller = Boolean(item?.owner_id && currentUser?.id && item.owner_id === currentUser.id);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [selectedBuyerId, setSelectedBuyerId] = useState<string>(isSeller ? "" : String(currentUser?.id || ""));
  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [chatError, setChatError] = useState<string | null>(null);
  const [loadingThreads, setLoadingThreads] = useState(isSeller);
  const socketRef = useRef<Socket | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // If seller opens their own item chat, fetch only their buyer threads
  useEffect(() => {
    if (!isSeller || !item?.id) return;
    let active = true;
    setLoadingThreads(true);
    apiFetch(`/api/chats/${encodeURIComponent(item.id)}/threads`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data.threads) ? data.threads : [];
        setThreads(list);
        if (list.length > 0) setSelectedBuyerId(list[0].buyer_id);
      })
      .catch(() => {
        if (active) setChatError("Could not load conversations.");
      })
      .finally(() => {
        if (active) setLoadingThreads(false);
      });
    return () => {
      active = false;
    };
  }, [isSeller, item?.id]);

  // Connect Socket.IO & join strictly scoped buyer/seller pair room
  useEffect(() => {
    if (!item?.id || !currentUser?.id) return;
    if (isSeller && !selectedBuyerId) return;

    setChatError(null);
    const token = getAuthToken();
    const socket = io(API_BASE_URL || undefined, {
      withCredentials: true,
      auth: token ? { token } : undefined,
      transports: ["websocket", "polling"],
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      socket.emit("join_chat", { itemId: item.id, buyerId: selectedBuyerId });
    });

    socket.on("previous_messages", (msgs: any[]) => {
      setMessages(Array.isArray(msgs) ? msgs : []);
    });

    socket.on("receive_message", (msg: any) => {
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    });

    socket.on("chat_error", (err: any) => {
      setChatError(err?.message || "Chat is unavailable.");
    });

    socket.on("connect_error", () => {
      setChatError("Unable to connect to live chat. Check your connection.");
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [item?.id, currentUser?.id, isSeller, selectedBuyerId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const sendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newMessage.trim();
    if (!text || !socketRef.current) return;
    if (isSeller && !selectedBuyerId) return;
    socketRef.current.emit("send_message", {
      itemId: item.id,
      buyerId: selectedBuyerId,
      message: text,
    });
    setNewMessage("");
  };

  return (
    <div className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-stone-900 w-full max-w-md h-[82vh] sm:h-[560px] rounded-t-3xl sm:rounded-3xl border border-stone-200 dark:border-stone-800 shadow-2xl flex flex-col overflow-hidden">
        <div className="px-4 py-3 bg-primary text-white flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold truncate">{item.name}</h3>
            <p className="text-xs text-emerald-100 truncate">
              {isSeller
                ? (language === "mr" ? "खरेदीदारांशी खासगी चॅट" : language === "hi" ? "खरीदारों से निजी चैट" : "Private buyer chats")
                : `${language === "mr" ? "विक्रेता" : language === "hi" ? "विक्रेता" : "Seller"}: ${item.seller || "Farmer"}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat"
            className="min-w-[44px] min-h-[44px] -mr-2 rounded-full flex items-center justify-center hover:bg-white/15 cursor-pointer shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        {isSeller && threads.length > 0 && (
          <div className="px-3 py-2 border-b border-stone-200 dark:border-stone-800 flex gap-2 overflow-x-auto shrink-0 bg-stone-50 dark:bg-stone-900">
            {threads.map((t) => (
              <button
                key={t.buyer_id}
                type="button"
                onClick={() => setSelectedBuyerId(t.buyer_id)}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                  selectedBuyerId === t.buyer_id
                    ? "bg-primary text-white"
                    : "bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-200 border border-stone-200 dark:border-stone-700"
                }`}
              >
                {t.buyer_name} ({t.count})
              </button>
            ))}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-stone-50 dark:bg-stone-950">
          {chatError && (
            <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0" />
              <span>{chatError}</span>
            </div>
          )}

          {isSeller && !loadingThreads && threads.length === 0 && !chatError && (
            <div className="h-full flex flex-col items-center justify-center text-stone-500 dark:text-stone-400 text-xs text-center gap-2 p-6">
              <MessageCircle size={36} className="opacity-30" />
              <p>
                {language === "mr"
                  ? "अजून कोणत्याही खरेदीदाराने संदेश पाठवलेला नाही."
                  : language === "hi"
                    ? "अभी तक किसी खरीदार ने संदेश नहीं भेजा है।"
                    : "No buyers have started a conversation for this listing yet."}
              </p>
            </div>
          )}

          {!isSeller && messages.length === 0 && !chatError && (
            <div className="h-full flex flex-col items-center justify-center text-stone-500 dark:text-stone-400 text-xs text-center gap-2 p-6">
              <MessageCircle size={36} className="opacity-30" />
              <p>
                {language === "mr"
                  ? "खासगी व सुरक्षित चर्चा सुरू करा."
                  : language === "hi"
                    ? "निजी और सुरक्षित बातचीत शुरू करें।"
                    : "Start a private, pair-only conversation with the seller."}
              </p>
            </div>
          )}

          {messages.map((msg, idx) => {
            const isMine = msg.sender_id
              ? msg.sender_id === currentUser?.id
              : msg.sender === currentUser?.name;
            return (
              <div key={msg.id || idx} className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}>
                <div
                  className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed ${
                    isMine
                      ? "bg-primary text-white rounded-tr-sm"
                      : "bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-tl-sm"
                  }`}
                >
                  {!isMine && (
                    <p className="text-xs font-extrabold text-primary dark:text-emerald-400 mb-0.5">{msg.sender}</p>
                  )}
                  <p className="break-words">{msg.message}</p>
                </div>
                <span className="text-xs text-stone-500 dark:text-stone-400 mt-1 px-1">
                  {msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}
                </span>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={sendMessage} className="p-3 pb-safe bg-white dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 flex gap-2 shrink-0">
          <input
            type="text"
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            disabled={isSeller && !selectedBuyerId}
            placeholder={language === "mr" ? "संदेश लिहा..." : language === "hi" ? "संदेश लिखें..." : "Type a message..."}
            className="flex-1 min-h-[44px] min-w-0 bg-stone-100 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-2xl px-3.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          <button
            type="submit"
            disabled={!newMessage.trim() || (isSeller && !selectedBuyerId)}
            aria-label="Send message"
            className="min-w-[44px] min-h-[44px] rounded-2xl bg-primary text-white flex items-center justify-center cursor-pointer disabled:opacity-50 shrink-0"
          >
            <Send size={18} />
          </button>
        </form>
      </div>
    </div>
  );
}

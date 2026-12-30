import { apiFetch } from "../lib/api";
import type { Language } from "../translations";

export interface ChatHistoryMessage {
  role: "user" | "ai";
  text: string;
}

export async function getFarmingAdvice(
  query: string,
  options?: {
    imageBase64?: string;
    history?: ChatHistoryMessage[];
    language?: Language;
  }
): Promise<string> {
  const language = options?.language || "mr";
  try {
    const res = await apiFetch("/api/ai/advice", {
      method: "POST",
      body: JSON.stringify({
        query,
        imageBase64: options?.imageBase64,
        language,
        history: Array.isArray(options?.history) ? options.history.slice(-10) : [],
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.text) {
      return data.text;
    }
    if (res.status === 401) {
      return language === "mr"
        ? "कृषी सहाय्यक वापरण्यासाठी कृपया पुन्हा लॉग इन करा."
        : language === "hi"
          ? "कृषि सहायक उपयोग करने के लिए कृपया फिर से साइन इन करें।"
          : "Please sign in again to use the agricultural assistant.";
    }
    return (
      data.text ||
      data.message ||
      (language === "mr"
        ? "सध्या संपर्क होऊ शकला नाही. कृपया थोड्या वेळाने पुन्हा प्रयत्न करा."
        : language === "hi"
          ? "अभी संपर्क नहीं हो सका। कृपया थोड़ी देर बाद पुनः प्रयास करें।"
          : "I'm sorry, I'm having trouble connecting right now. Please try again later.")
    );
  } catch (error) {
    console.error("Farming advice request error:", error);
    return language === "mr"
      ? "इंटरनेट कनेक्शन तपासा आणि पुन्हा प्रयत्न करा."
      : language === "hi"
        ? "इंटरनेट कनेक्शन जांचें और फिर प्रयास करें।"
        : "Please check your internet connection and try again.";
  }
}

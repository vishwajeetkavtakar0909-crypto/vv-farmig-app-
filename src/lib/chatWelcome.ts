import type { Language } from "../translations";

export interface AIChatMessage {
  role: "user" | "ai";
  text: string;
  img?: string;
}

export function createWelcomeMessage(language: Language): AIChatMessage {
  return {
    role: "ai",
    text:
      language === "mr"
        ? "नमस्कार! मी तुमचा कृषी सहाय्यक आहे. सोप्या भाषेत पीक सल्ला, रोग ओळख, पाणी नियोजन किंवा शासकीय योजनांविषयी विचारा."
        : language === "hi"
          ? "नमस्ते! मैं आपका कृषि सहायक हूँ। आसान शब्दों में फसल सलाह, रोग पहचान, सिंचाई या सरकारी योजनाओं के बारे में पूछें।"
          : "Hello! I am your VV Farming assistant. Ask in simple words about crops, yellow leaves, irrigation, or government schemes.",
  };
}

import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function getFarmingAdvice(query: string, imageBase64?: string) {
  try {
    const parts: any[] = [{ text: query }];
    
    if (imageBase64) {
      // Extract mime type and base64 data
      const match = imageBase64.match(/^data:(image\/[a-zA-Z]+);base64,(.+)$/);
      if (match) {
        parts.unshift({
          inlineData: {
            mimeType: match[1],
            data: match[2]
          }
        });
      }
    }

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: { parts },
      config: {
        systemInstruction: `You are an expert agricultural assistant for the VV Farming platform. 
        Provide practical, evidence-based advice on:
        - Crop diseases and pest identification from images
        - Crop varieties suitable for specific seasons
        - Fertilizers and organic pesticides
        - Weather-based farming tips
        - Government schemes for farmers in India
        - Current market rates and trends
        Keep responses concise, helpful, and professional. Use markdown for formatting.`,
      },
    });
    return response.text;
  } catch (error) {
    console.error("Gemini API Error:", error);
    return "I'm sorry, I'm having trouble connecting to my knowledge base right now. Please try again later.";
  }
}

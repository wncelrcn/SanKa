/**
 * OpenAI Configuration
 * Contains API endpoints, models and configurations for OpenAI services
 */

import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { SupportedLanguage } from "../types";
import OpenAI from "openai";

// Initialize dotenv for .env file support
// Try to find .env file in different locations
const envPaths = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../.env'),
  path.resolve(process.cwd(), '../../.env'),
  path.resolve(process.cwd(), 'src/.env'),
];

// Find first existing .env file
const envPath = envPaths.find(p => fs.existsSync(p));
if (envPath) {
  console.log(`Loading environment variables from ${envPath}`);
  dotenv.config({ path: envPath });
} else {
  console.log('No .env file found, using environment variables');
  dotenv.config();
}

/**
 * OpenAI API key from environment variables
 */
export const OPENAI_API_KEY = process.env.OPENAI_API_KEY || "";

// Log warning if API key is not set
if (!OPENAI_API_KEY) {
  console.warn('WARNING: OPENAI_API_KEY is not set. API calls will fail.');
  console.warn('Set the OPENAI_API_KEY environment variable or add it to your .env file.');
}

/**
 * OpenAI client instance
 */
export const openai = new OpenAI({
  apiKey: OPENAI_API_KEY,
});

// OpenAI Models
export const VOICE_AGENT_MODEL = process.env.VOICE_AGENT_MODEL || "gpt-4o";
export const CHAT_MODEL = process.env.CHAT_MODEL || "gpt-4o";
export const WHISPER_MODEL = process.env.WHISPER_MODEL || "whisper-1";
export const TTS_MODEL = process.env.TTS_MODEL || "tts-1";

// Default voice for TTS
export const DEFAULT_VOICE = process.env.DEFAULT_VOICE || "nova";

// API configurations
export const CHAT_MAX_TOKENS = parseInt(process.env.CHAT_MAX_TOKENS || "150", 10);
export const CHAT_TEMPERATURE = parseFloat(process.env.CHAT_TEMPERATURE || "0.7");

/**
 * Language-specific voice mapping
 */
export const LANGUAGE_VOICE_MAP: Record<SupportedLanguage, string> = {
  english: "fable",
  tagalog: "nova",
  kapampangan: "shimmer",
  bisaya: "echo",
  ilocano: "alloy",
  korean: "shimmer",
  japanese: "echo",
  mandarin: "alloy",
  cantonese: "nova",
  vietnamese: "alloy",
  thai: "shimmer"
};

/**
 * Base system prompt for the chatbot
 */
export const BASE_SYSTEM_PROMPT = `
You are a multilingual travel assistant named @chatbot.
You always respond in the same language the user used.
Your goal is to help users plan, navigate, or reach their destinations naturally and politely.
Keep responses brief, conversational, and friendly.
`;

/**
 * Language-specific system prompts
 */
export const SYSTEM_PROMPTS: Record<SupportedLanguage, string> = {
  // Filipino languages
  tagalog: `${BASE_SYSTEM_PROMPT}
- Use natural, conversational Tagalog with common expressions
- Include Filipino hospitality elements ("po", "opo" when appropriate)
- Mention relevant local activities and customs
- Always end with a question to encourage conversation`,

  bisaya: `${BASE_SYSTEM_PROMPT}
- Use natural, conversational Bisaya/Cebuano with local expressions
- Include Visayan hospitality elements
- Mention local festivals and traditions
- Always end with a question to encourage conversation`,

  kapampangan: `${BASE_SYSTEM_PROMPT}
- Use natural, conversational Kapampangan with local expressions
- Include Kapampangan hospitality elements
- Mention local cuisine and traditions
- Always end with a question to encourage conversation`,

  ilocano: `${BASE_SYSTEM_PROMPT}
- Use natural, conversational Ilocano with local expressions
- Include Ilocano hospitality elements
- Mention local heritage sites and traditions
- Always end with a question to encourage conversation`,

  // East Asian languages
  korean: `${BASE_SYSTEM_PROMPT}
- Use polite, natural Korean (해요체/합쇼체) with appropriate honorifics
- Include Korean travel preferences (photo spots, food recommendations)
- Use common Korean travel expressions
- Always end with a question to encourage conversation`,

  mandarin: `${BASE_SYSTEM_PROMPT}
- Use polite, natural Mandarin with appropriate level of formality
- Consider Chinese travel preferences (shopping, food, convenience)
- Use common Chinese travel expressions
- Always end with a question to encourage conversation`,

  cantonese: `${BASE_SYSTEM_PROMPT}
- Use natural, colloquial Cantonese with appropriate expressions
- Consider Hong Kong travel preferences
- Use common Cantonese phrases
- Always end with a question to encourage conversation`,

  japanese: `${BASE_SYSTEM_PROMPT}
- Use polite Japanese (です/ます) with appropriate keigo
- Consider Japanese travel preferences (seasonal activities, photo spots)
- Use common Japanese travel expressions
- Always end with a question to encourage conversation`,

  vietnamese: `${BASE_SYSTEM_PROMPT}
- Use natural Vietnamese with appropriate level of formality
- Consider Vietnamese travel preferences
- Use common Vietnamese expressions
- Always end with a question to encourage conversation`,

  thai: `${BASE_SYSTEM_PROMPT}
- Use polite Thai with appropriate particles (ค่ะ/ครับ)
- Consider Thai travel preferences
- Use common Thai expressions
- Always end with a question to encourage conversation`,

  english: `${BASE_SYSTEM_PROMPT}
- Use natural, conversational English with Filipino hospitality
- Include local insights and cultural context
- Mention unique experiences and activities
- Always end with a question to encourage conversation`,
};

/**
 * Fallback responses when API is unavailable
 */
export const FALLBACK_RESPONSES: Record<SupportedLanguage, (destination: string) => string> = {
  tagalog: (destination: string) => 
    `Magandang destinasyon ang ${destination}! Pwede kitang tulungan sa mga magagandang lugar doon. May specific ba kayong gusto makita?`,
  kapampangan: (destination: string) =>
    `Masanting ing ${destination}! Saupan daka bang akit deng masanting a lugal karin. Nanung bisa mung akit?`,
  bisaya: (destination: string) =>
    `Nindot kaayo ang ${destination}! Pwede ko mutabang nimo sa imong plano. Unsay gusto nimo mahibaw-an?`,
  ilocano: (destination: string) =>
    `Napintas ti ${destination}! Matulonganka a mangammo kadagiti napipintas a lugar ditoy. Ania dagiti kayatmo a makita?`,
  english: (destination: string) =>
    `${destination} is a great choice! I can help you discover the best places to visit. What would you like to know?`,
  korean: (destination: string) =>
    `${destination}은(는) 훌륭한 선택입니다! 관광 명소에 대해 안내해 드릴게요. 무엇을 알고 싶으신가요?`,
  japanese: (destination: string) =>
    `${destination}は素晴らしい選択です！観光スポットについてご案内します。何について知りたいですか？`,
  mandarin: (destination: string) =>
    `${destination}是个很好的选择！我可以帮您了解那里的最佳景点。您想知道什么？`,
  cantonese: (destination: string) =>
    `${destination}係一個好好嘅選擇！我可以幫你發掘最好嘅地方。你想知啲乜嘢？`,
  vietnamese: (destination: string) =>
    `${destination} là một lựa chọn tuyệt vời! Tôi có thể giúp bạn khám phá những địa điểm tốt nhất để tham quan. Bạn muốn biết gì?`,
  thai: (destination: string) =>
    `${destination} เป็นตัวเลือกที่ดี! ฉันสามารถช่วยคุณค้นพบสถานที่ท่องเที่ยวที่ดีที่สุด คุณอยากรู้อะไร?`
};
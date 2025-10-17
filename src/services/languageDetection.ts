/**
 * Language Detection Service
 * Detects language from text input using OpenAI API only
 */

import { logger } from '../utils/logger';
import { SupportedLanguage, LanguageDetectionResult } from '../types';
import { openai, LANGUAGE_VOICE_MAP } from '../config/openai';

/**
 * Extract destination from user input using AI
 * @param text - User input text
 * @returns Extracted destination or default text
 */
export async function extractDestination(text: string): Promise<string> {
  try {
    logger.info("Extracting destination with AI");
    
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: `You are a destination extraction specialist. Analyze the given text and extract any travel destinations, places, or locations mentioned.

Examples:
- "I want to visit Boracay" → "Boracay"
- "Gusto kong pumunta sa Palawan" → "Palawan"
- "마닐라에 가고 싶어요" → "Manila"
- "セブ島に行きたいです" → "Cebu"
- "我想去北京旅游" → "Beijing"
- "Tôi muốn đi du lịch Hà Nội" → "Hanoi"
- "I'd like to go to Tokyo" → "Tokyo"

If no specific destination is mentioned, respond with "your destination".
Respond with ONLY the destination name or "your destination" if none found.
Do not add any explanations or additional text.`
        },
        {
          role: "user",
          content: text
        }
      ],
      temperature: 0.1,
      max_tokens: 20
    });
    
    const destination = response.choices[0].message.content?.trim() || "your destination";
    logger.info(`AI extracted destination: ${destination}`);
    
    return destination;
  } catch (error) {
    logger.error("Error extracting destination with AI:", error);
    // Fallback to simple pattern matching
    const locationMatch = text.match(/[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*/);
    return locationMatch ? locationMatch[0] : "your destination";
  }
}

/**
 * Detect language using OpenAI API with enhanced prompts
 * @param text - Input text to analyze
 * @returns Detected language
 */
export async function detectLanguageWithOpenAI(text: string): Promise<SupportedLanguage> {
  try {
    logger.info("Detecting language with OpenAI");
    
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini", // Using faster model for language detection
      messages: [
        {
          role: "system",
          content: `You are a language detection specialist. Analyze the given text and identify the language.

Supported languages:
- english
- tagalog (Filipino)
- bisaya (Cebuano/Visayan)
- kapampangan
- ilocano
- korean
- japanese
- mandarin
- cantonese
- vietnamese
- thai

Respond with ONLY the language name in lowercase (e.g., "english", "tagalog", "korean", etc.).
Do not add any explanations or additional text.`
        },
        {
          role: "user",
          content: text
        }
      ],
      temperature: 0.1, // Low temperature for consistent results
      max_tokens: 10
    });
    
    const detectedLanguage = response.choices[0].message.content?.trim().toLowerCase();
    logger.info(`OpenAI detected language: ${detectedLanguage}`);
    
    // Map to supported language or fallback to english
    if (detectedLanguage === "filipino") return "tagalog";
    if (detectedLanguage === "cebuano" || detectedLanguage === "visayan") return "bisaya";
    if (detectedLanguage === "chinese") return "mandarin";
    
    // Check if it's one of our supported languages
    if (detectedLanguage && Object.keys(LANGUAGE_VOICE_MAP).includes(detectedLanguage as SupportedLanguage)) {
      return detectedLanguage as SupportedLanguage;
    }
    
    return "english";
  } catch (error) {
    logger.error("Error detecting language with OpenAI:", error);
    throw error;
  }
}


/**
 * Main language detection function using OpenAI only
 * @param text - Input text to analyze
 * @returns Detected language
 */
export async function detectLanguage(text: string): Promise<SupportedLanguage> {
  try {
    // Use OpenAI for language detection
    return await detectLanguageWithOpenAI(text);
  } catch (error) {
    logger.error("OpenAI language detection failed:", error);
    // Fall back to English if OpenAI fails
    logger.warn("Falling back to English due to detection failure");
    return "english";
  }
}

/**
 * Get voice for a specific language
 * @param language - Detected language
 * @returns Voice option suitable for the language
 */
export function getVoiceForLanguage(language: SupportedLanguage): string {
  return LANGUAGE_VOICE_MAP[language] || "nova";
}
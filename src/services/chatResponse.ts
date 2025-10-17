/**
 * Chat Response Service
 * Generates AI responses based on user input
 */

import { logger } from '../utils/logger';
import { 
  AIResponse, 
  SupportedLanguage, 
  ChatMessage
} from '../types';
import { 
  openai, 
  CHAT_MODEL, 
  CHAT_MAX_TOKENS, 
  CHAT_TEMPERATURE, 
  SYSTEM_PROMPTS, 
  FALLBACK_RESPONSES 
} from '../config/openai';
import { detectLanguage, extractDestination } from './languageDetection';
import { generateSpeech, speakText } from './tts';

/**
 * Generate fallback response when API fails
 * @param userText - User input
 * @param detectedLanguage - Detected language
 * @returns AI response with text and language
 */
export async function generateFallbackResponse(
  userText: string,
  detectedLanguage: SupportedLanguage
): Promise<AIResponse> {
  try {
    // Extract destination from text using AI
    const destination = await extractDestination(userText);
    
    // Get fallback text for this language (or default to English)
    const getFallbackText = FALLBACK_RESPONSES[detectedLanguage] || FALLBACK_RESPONSES.english;
    const responseText = getFallbackText(destination);
    
    // Try to generate speech if possible
    let audioUri: string | undefined;
    try {
      audioUri = await generateSpeech(responseText, detectedLanguage);
    } catch (error) {
      logger.error("Failed to generate speech for fallback response:", error);
    }
    
    return {
      text: responseText,
      language: detectedLanguage,
      audioUri
    };
  } catch (error) {
    logger.error("Error generating fallback response:", error);
    return {
      text: "I'm sorry, I couldn't understand that. How can I help you plan your trip?",
      language: "english"
    };
  }
}

/**
 * Generate AI response using OpenAI
 * @param userText - User input
 * @param autoSpeak - Whether to automatically speak the response
 * @returns AI response with text, language, and audio URI
 */
export async function generateResponse(
  userText: string,
  autoSpeak = true
): Promise<AIResponse> {
  try {
    // Detect language from user input
    const detectedLanguage = await detectLanguage(userText);
    logger.info(`Detected language: ${detectedLanguage}`);
    
    // Get system prompt for this language
    const systemPrompt = SYSTEM_PROMPTS[detectedLanguage] || SYSTEM_PROMPTS.english;
    
    // Extract destination if mentioned using AI
    const destination = await extractDestination(userText);
    if (destination !== "your destination") {
      logger.info(`Destination mentioned: ${destination}`);
    }
    
    // Create message array
    const messages: ChatMessage[] = [
      { role: "system", content: systemPrompt },
      { 
        role: "user", 
        content: `${userText}`
      }
    ];
    
    logger.info("Generating AI response...");
    
    // Get response from OpenAI
    const response = await openai.chat.completions.create({
      model: CHAT_MODEL,
      messages: messages as any,
      temperature: CHAT_TEMPERATURE,
      max_tokens: CHAT_MAX_TOKENS,
    });
    
    // Extract text from response
    const responseText = response.choices[0].message.content?.trim() || "";
    logger.info(`AI response: "${responseText.substring(0, 50)}${responseText.length > 50 ? '...' : ''}"`);
    
    // Generate speech from text
    let audioUri: string | undefined;
    try {
      audioUri = await generateSpeech(responseText, detectedLanguage);
      
      // If autoSpeak is enabled, play the audio immediately
      if (autoSpeak && audioUri) {
        // We don't await here to allow the function to return the response immediately
        // while the audio plays in the background
        speakText(responseText, detectedLanguage).catch(error => {
          logger.error("Failed to speak response:", error);
        });
      }
    } catch (error) {
      logger.error("Failed to generate speech:", error);
    }
    
    return {
      text: responseText,
      language: detectedLanguage,
      audioUri
    };
  } catch (error) {
    logger.error("Error generating AI response:", error);
    
    try {
      // Try to detect language even if main API call failed
      const detectedLanguage = await detectLanguage(userText);
      return await generateFallbackResponse(userText, detectedLanguage);
    } catch (fallbackError) {
      logger.error("Fallback detection also failed:", fallbackError);
      return {
        text: "I apologize, but I'm having trouble responding right now. How can I help you plan your trip?",
        language: "english"
      };
    }
  }
}

/**
 * Process user input (text or transcribed speech)
 * @param userInput - User input text 
 * @param autoSpeak - Whether to automatically speak the response
 * @returns AI response
 */
export async function processUserInput(
  userInput: string,
  autoSpeak = true
): Promise<AIResponse> {
  try {
    logger.info(`Processing user input: "${userInput.substring(0, 50)}${userInput.length > 50 ? '...' : ''}"`);
    
    // Generate and return AI response
    return await generateResponse(userInput, autoSpeak);
  } catch (error) {
    logger.error("Error processing user input:", error);
    throw error;
  }
}
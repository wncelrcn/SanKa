/**
 * Type definitions for the application
 */

/**
 * Voice options for text-to-speech
 */
export type VoiceOption = 
  | "nova" 
  | "shimmer" 
  | "echo" 
  | "onyx" 
  | "fable" 
  | "alloy" 
  | "ash" 
  | "sage" 
  | "coral";

/**
 * Supported languages
 */
export type SupportedLanguage = 
  | "english"
  | "tagalog"
  | "kapampangan"
  | "bisaya"
  | "ilocano"
  | "korean"
  | "japanese"
  | "mandarin"
  | "cantonese"
  | "vietnamese"
  | "thai";

/**
 * Response from AI processing
 */
export interface AIResponse {
  text: string;
  language: SupportedLanguage;
  audioUri?: string;
}

/**
 * Result of language detection
 */
export interface LanguageDetectionResult {
  language: SupportedLanguage;
  confidence: number;
}

/**
 * Result of voice processing
 */
export interface VoiceProcessingResult {
  text: string;
  detectedLanguage: SupportedLanguage;
  audioUri?: string;
}

/**
 * Configuration for the Voice Agent
 */
export interface VoiceAgentConfig {
  apiKey: string;
  model: string;
  voice: VoiceOption;
}

/**
 * Voice input options
 */
export interface VoiceInputOptions {
  continuous?: boolean;
  interimResults?: boolean;
  lang?: string;
}

/**
 * Chat message format
 */
export interface ChatMessage {
  role: "system" | "user" | "assistant" | "function";
  content: string;
  name?: string;
}

/**
 * Audio stream chunk
 */
export interface AudioChunk {
  data: Uint8Array;
  isFinal: boolean;
}
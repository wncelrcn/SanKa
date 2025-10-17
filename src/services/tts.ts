/**
 * Text-to-Speech Service
 * Converts text to speech using OpenAI's TTS API
 */

import { logger } from '../utils/logger';
import { getVoiceForLanguage } from './languageDetection';
import { openai, TTS_MODEL } from '../config/openai';
import { SupportedLanguage } from '../types';
import audioPlayer from '../utils/audioPlayer';

/**
 * Convert text to speech using OpenAI's TTS API
 * @param text - Text content to convert to speech
 * @param language - Language of the text (for voice selection)
 * @returns Data URI of the audio content
 */
export async function generateSpeech(text: string, language: SupportedLanguage): Promise<string> {
  try {
    logger.info(`Generating TTS for text in ${language}`);
    
    // Select appropriate voice for the language
    const voice = getVoiceForLanguage(language);
    logger.debug(`Using voice: ${voice}`);
    
    // Request speech from OpenAI
    const response = await openai.audio.speech.create({
      model: TTS_MODEL,
      voice: voice as any,
      input: text,
      response_format: "mp3",
    });
    
    // Convert to a format we can use
    const audioBuffer = Buffer.from(await response.arrayBuffer());
    const base64Audio = audioBuffer.toString('base64');
    const audioUrl = `data:audio/mp3;base64,${base64Audio}`;
    
    logger.info("TTS generated successfully");
    return audioUrl;
    
  } catch (error) {
    logger.error("Error generating speech:", error);
    throw error;
  }
}

/**
 * Generate speech and play it immediately
 * @param text - Text to convert to speech
 * @param language - Language of the text
 * @returns Promise that resolves when audio playback is complete
 */
export async function speakText(text: string, language: SupportedLanguage): Promise<void> {
  try {
    logger.info(`Speaking text in ${language}: "${text.substring(0, 50)}${text.length > 50 ? '...' : ''}"`);
    
    // Generate speech
    const audioUrl = await generateSpeech(text, language);
    
    // Play the audio
    await audioPlayer.play(audioUrl);
    
  } catch (error) {
    logger.error("Error in speakText:", error);
    throw error;
  }
}

/**
 * Generate speech as a stream (for real-time applications)
 * @param text - Text to convert to speech
 * @param language - Language of the text
 * @returns ReadableStream of the audio data
 */
export async function generateSpeechStream(text: string, language: SupportedLanguage): Promise<ReadableStream<Uint8Array>> {
  try {
    logger.info(`Generating TTS stream for text in ${language}`);
    
    // Select appropriate voice for the language
    const voice = getVoiceForLanguage(language);
    
    // Request streaming speech from OpenAI
    const response = await openai.audio.speech.create({
      model: TTS_MODEL,
      voice: voice as any,
      input: text,
      response_format: "mp3",
    });
    
    // Return the stream directly, handling null case
    if (!response.body) {
      throw new Error("No audio stream received from OpenAI");
    }
    return response.body;
  } catch (error) {
    logger.error("Error generating speech stream:", error);
    throw error;
  }
}

/**
 * Generate speech stream and play it immediately
 * @param text - Text to convert to speech
 * @param language - Language of the text
 * @returns Promise that resolves when audio playback is complete
 */
export async function speakTextStream(text: string, language: SupportedLanguage): Promise<void> {
  try {
    logger.info(`Streaming speech in ${language}`);
    
    // Generate speech stream
    const audioStream = await generateSpeechStream(text, language);
    
    // Play the audio stream
    await audioPlayer.playStream(audioStream);
    
  } catch (error) {
    logger.error("Error in speakTextStream:", error);
    throw error;
  }
}
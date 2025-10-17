/**
 * Main entry point for the Voice Agent application
 */

import readline from 'readline';
import { logger } from './utils/logger';
import audioPlayer from './utils/audioPlayer';
import { detectLanguage } from './services/languageDetection';
import { processUserInput } from './services/chatResponse';
import { speakText } from './services/tts';
import voiceAgent from './services/voiceAgent';
import { AIResponse, VoiceProcessingResult } from './types';

/**
 * Process text input from the user
 * @param text - User input text
 * @param autoSpeak - Whether to automatically speak the response
 * @returns AI response object
 */
export async function handleTextInput(text: string, autoSpeak = true): Promise<AIResponse> {
  try {
    logger.info(`Processing text input: "${text.substring(0, 50)}${text.length > 50 ? '...' : ''}"`);
    return await processUserInput(text, autoSpeak);
  } catch (error) {
    logger.error("Error processing text input:", error);
    throw error;
  }
}

/**
 * Start voice recording
 * @returns Promise that resolves when recording starts
 */
export async function startVoiceRecording(): Promise<void> {
  try {
    logger.info("Starting voice recording");
    await voiceAgent.startRecording();
  } catch (error) {
    logger.error("Error starting voice recording:", error);
    throw error;
  }
}

/**
 * Stop voice recording and process the result
 * @returns Voice processing result
 */
export async function stopVoiceRecording(): Promise<VoiceProcessingResult> {
  try {
    logger.info("Stopping voice recording");
    return await voiceAgent.stopRecording();
  } catch (error) {
    logger.error("Error stopping voice recording:", error);
    throw error;
  }
}

/**
 * Check if voice recording is currently active
 * @returns True if currently recording, false otherwise
 */
export function isRecording(): boolean {
  return voiceAgent.isCurrentlyRecording();
}

/**
 * Process voice recording from an audio file
 * @param audioFile - Audio file to process
 * @returns Voice processing result
 */
export async function processAudioFile(audioFile: File): Promise<VoiceProcessingResult> {
  try {
    logger.info(`Processing audio file: ${audioFile.name}`);
    // Process through Voice Agent or fall back to manual processing
    return await voiceAgent.processTextInput(""); // This is a placeholder, actual implementation would use the file
  } catch (error) {
    logger.error("Error processing audio file:", error);
    throw error;
  }
}

/**
 * Start interactive chat session in console
 * This is mainly for demo/testing purposes
 */
export async function startInteractiveChatSession(): Promise<void> {
  // Create readline interface for console input/output
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });
  
  logger.info("Starting interactive chat session");
  console.log("\n👋 Welcome to the chatbot! Type your message or 'exit' to quit.");
  console.log("🗣️ The chatbot will respond in your language and speak the response.\n");
  
  // Define prompt function that returns a Promise
  const prompt = (question: string): Promise<string> => {
    return new Promise((resolve) => {
      rl.question(question, resolve);
    });
  };
  
  try {
    let exit = false;
    
    while (!exit) {
      // Get user input
      const userInput = await prompt("\n> ");
      
      // Check for exit command
      if (userInput.toLowerCase() === 'exit' || userInput.toLowerCase() === 'quit') {
        exit = true;
        continue;
      }
      
      // Skip empty input
      if (!userInput.trim()) {
        continue;
      }
      
      try {
        console.log("\nProcessing...");
        
        // Process user input
        const response = await handleTextInput(userInput);
        
        // Display response
        console.log(`\n@chatbot [${response.language}]: ${response.text}\n`);
      } catch (error) {
        logger.error("Error in chat loop:", error);
        console.log("\n❌ Sorry, there was an error processing your request. Please try again.");
      }
    }
  } finally {
    // Clean up
    rl.close();
    logger.info("Interactive chat session ended");
  }
}

/**
 * Set up event listeners for the Voice Agent
 * @param handlers - Event handlers
 */
export function setupVoiceAgentListeners(handlers: {
  onRecording?: () => void;
  onProcessingStart?: () => void;
  onProcessingEnd?: () => void;
  onTranscription?: (text: string) => void;
  onResponse?: (result: VoiceProcessingResult) => void;
  onError?: (error: Error) => void;
}): void {
  if (handlers.onRecording) {
    voiceAgent.on('recording', handlers.onRecording);
  }
  
  if (handlers.onProcessingStart) {
    voiceAgent.on('processingStart', handlers.onProcessingStart);
  }
  
  if (handlers.onProcessingEnd) {
    voiceAgent.on('processingEnd', handlers.onProcessingEnd);
  }
  
  if (handlers.onTranscription) {
    voiceAgent.on('transcription', handlers.onTranscription);
  }
  
  if (handlers.onResponse) {
    voiceAgent.on('response', handlers.onResponse);
  }
  
  if (handlers.onError) {
    voiceAgent.on('error', handlers.onError);
  }
}

/**
 * Clean up Voice Agent resources
 */
export function cleanupVoiceAgent(): void {
  voiceAgent.cleanup();
}

/**
 * Main function
 * Entry point when script is run directly
 */
async function main(): Promise<void> {
  logger.info("Starting Voice Agent Application");
  
  if (typeof process !== 'undefined' && process.argv.includes('--interactive')) {
    await startInteractiveChatSession();
  } else {
    console.log("\n👋 Voice Agent Application started!");
    console.log("Import this module to use the Voice Agent API.");
    console.log("Run with --interactive flag to start the interactive chat session.");
  }
}

// Run main function if script is executed directly
if (typeof require !== 'undefined' && require.main === module) {
  main().catch(error => {
    logger.error("Error in main:", error);
    process.exit(1);
  });
}

// Export public API
export {
  detectLanguage,
  processUserInput,
  speakText,
  audioPlayer,
  logger,
  voiceAgent
};
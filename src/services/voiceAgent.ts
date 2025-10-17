/**
 * Voice Agent Service
 * Handles microphone input and voice detection using OpenAI Voice Agents
 */

import { logger } from '../utils/logger';
import { openai, VOICE_AGENT_MODEL, SYSTEM_PROMPTS } from '../config/openai';
import { AudioChunk, VoiceProcessingResult, SupportedLanguage } from '../types';
import { detectLanguage } from './languageDetection';
import audioPlayer from '../utils/audioPlayer';
import { generateSpeech } from './tts';
import { EventEmitter } from 'events';

/**
 * Voice Agent events
 */
export interface VoiceAgentEvents {
  recording: () => void;
  processingStart: () => void;
  processingEnd: () => void;
  transcription: (text: string) => void;
  response: (result: VoiceProcessingResult) => void;
  error: (error: Error) => void;
}

/**
 * Voice Agent service
 * Manages voice interaction with OpenAI Voice API
 */
class VoiceAgent extends EventEmitter {
  private isRecording = false;
  private audioChunks: AudioChunk[] = [];
  private mediaRecorder: any = null;
  private stream: MediaStream | null = null;
  private responseAudioUrl: string | null = null;
  
  constructor() {
    super();
  }
  
  /**
   * Start recording audio from microphone
   */
  async startRecording(): Promise<void> {
    try {
      if (this.isRecording) {
        logger.warn("Already recording");
        return;
      }
      
      // Check if we're in a browser environment
      if (typeof navigator === 'undefined' || !navigator.mediaDevices) {
        throw new Error("MediaDevices API not available in this environment");
      }
      
      logger.info("Requesting microphone access");
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      // Create media recorder
      this.mediaRecorder = new MediaRecorder(this.stream);
      this.audioChunks = [];
      
      // Set up event handlers
      this.mediaRecorder.ondataavailable = (event: any) => {
        if (event.data.size > 0) {
          // Convert Blob to Uint8Array
          event.data.arrayBuffer().then((buffer: ArrayBuffer) => {
            const chunk: AudioChunk = {
              data: new Uint8Array(buffer),
              isFinal: false
            };
            this.audioChunks.push(chunk);
          });
        }
      };
      
      // Start recording
      this.mediaRecorder.start(100); // Collect data every 100ms
      this.isRecording = true;
      this.emit('recording');
      
      logger.info("Recording started");
    } catch (error) {
      logger.error("Failed to start recording:", error);
      this.emit('error', error as Error);
      throw error;
    }
  }
  
  /**
   * Stop recording and process the audio
   */
  async stopRecording(): Promise<VoiceProcessingResult> {
    try {
      if (!this.isRecording || !this.mediaRecorder) {
        throw new Error("Not recording");
      }
      
      logger.info("Stopping recording");
      
      return new Promise((resolve, reject) => {
        // When recording stops, process the audio
        this.mediaRecorder.onstop = async () => {
          try {
            this.emit('processingStart');
            logger.info("Processing audio");
            
            // Mark the last chunk as final
            if (this.audioChunks.length > 0) {
              this.audioChunks[this.audioChunks.length - 1].isFinal = true;
            }
            
            // Process the audio
            const result = await this.processAudio();
            
            this.emit('processingEnd');
            this.emit('response', result);
            resolve(result);
          } catch (error) {
            logger.error("Error processing audio:", error);
            this.emit('error', error as Error);
            reject(error);
          } finally {
            // Clean up
            if (this.stream) {
              this.stream.getTracks().forEach(track => track.stop());
              this.stream = null;
            }
            this.mediaRecorder = null;
            this.isRecording = false;
          }
        };
        
        // Stop the recorder
        this.mediaRecorder.stop();
      });
    } catch (error) {
      logger.error("Failed to stop recording:", error);
      this.emit('error', error as Error);
      throw error;
    }
  }
  
  /**
   * Process recorded audio using OpenAI Whisper and Chat API
   * @returns Voice processing result with text and detected language
   */
  private async processAudio(): Promise<VoiceProcessingResult> {
    try {
      // Combine all audio chunks into a single blob
      const audioData = this.combineAudioChunks();
      
      // Convert to a form usable by the OpenAI API
      const audioBlob = new Blob([audioData], { type: 'audio/webm' });
      
      // Create a file from the blob
      const audioFile = new File([audioBlob], 'recording.webm', { type: 'audio/webm' });
      
      // Transcribe the audio
      logger.info("Transcribing audio");
      const transcription = await openai.audio.transcriptions.create({
        file: audioFile,
        model: "whisper-1",
      });
      
      const transcribedText = transcription.text;
      logger.info(`Transcription: "${transcribedText}"`);
      this.emit('transcription', transcribedText);
      
      // Detect language
      const detectedLanguage = await detectLanguage(transcribedText);
      logger.info(`Detected language: ${detectedLanguage}`);
      
      // Get system prompt for the detected language
      const systemPrompt = SYSTEM_PROMPTS[detectedLanguage] || SYSTEM_PROMPTS.english;
      
      // Generate AI response
      logger.info("Generating AI response");
      const chatResponse = await openai.chat.completions.create({
        model: VOICE_AGENT_MODEL,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: transcribedText }
        ],
        temperature: 0.7,
        max_tokens: 150,
      });
      
      const responseText = chatResponse.choices[0].message.content?.trim() || "";
      logger.info(`AI response: "${responseText.substring(0, 50)}${responseText.length > 50 ? '...' : ''}"`);
      
      // Generate speech from the response
      logger.info("Generating speech");
      const audioUri = await generateSpeech(responseText, detectedLanguage);
      
      // Play the response
      await audioPlayer.play(audioUri);
      
      return {
        text: transcribedText,
        detectedLanguage: detectedLanguage,
        audioUri
      };
    } catch (error) {
      logger.error("Error processing audio:", error);
      throw error;
    }
  }
  
  /**
   * Combine audio chunks into a single Uint8Array
   * @returns Combined audio data
   */
  private combineAudioChunks(): Uint8Array {
    // Calculate total length
    const totalLength = this.audioChunks.reduce((length, chunk) => {
      return length + chunk.data.length;
    }, 0);
    
    // Create a new array to hold all the data
    const result = new Uint8Array(totalLength);
    
    // Copy each chunk into the result array
    let offset = 0;
    for (const chunk of this.audioChunks) {
      result.set(chunk.data, offset);
      offset += chunk.data.length;
    }
    
    return result;
  }
  
  /**
   * Check if currently recording
   * @returns True if recording, false otherwise
   */
  isCurrentlyRecording(): boolean {
    return this.isRecording;
  }
  
  /**
   * Process text input (for non-voice environments)
   * @param text - User input text
   * @returns Voice processing result
   */
  async processTextInput(text: string): Promise<VoiceProcessingResult> {
    try {
      logger.info(`Processing text input: "${text}"`);
      
      // Detect language
      const detectedLanguage = await detectLanguage(text);
      logger.info(`Detected language: ${detectedLanguage}`);
      
      // Get system prompt for the detected language
      const systemPrompt = SYSTEM_PROMPTS[detectedLanguage] || SYSTEM_PROMPTS.english;
      
      // Generate AI response
      logger.info("Generating AI response");
      const chatResponse = await openai.chat.completions.create({
        model: VOICE_AGENT_MODEL,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: text }
        ],
        temperature: 0.7,
        max_tokens: 150,
      });
      
      const responseText = chatResponse.choices[0].message.content?.trim() || "";
      logger.info(`AI response: "${responseText.substring(0, 50)}${responseText.length > 50 ? '...' : ''}"`);
      
      // Generate speech from the response
      logger.info("Generating speech");
      const audioUri = await generateSpeech(responseText, detectedLanguage);
      
      // Play the response
      await audioPlayer.play(audioUri);
      
      return {
        text: responseText,
        detectedLanguage: detectedLanguage,
        audioUri
      };
    } catch (error) {
      logger.error("Error processing text input:", error);
      throw error;
    }
  }
  
  /**
   * Stop any ongoing operations
   */
  cleanup(): void {
    if (this.isRecording && this.mediaRecorder) {
      this.mediaRecorder.stop();
    }
    
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
    
    this.mediaRecorder = null;
    this.isRecording = false;
    this.audioChunks = [];
  }
}

// Create singleton instance
const voiceAgent = new VoiceAgent();

export default voiceAgent;

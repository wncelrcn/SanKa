/**
 * Audio Chat Service - Streamlined Architecture
 * 
 * Flow:
 * 1. Client records audio (push-to-talk or continuous with VAD)
 * 2. Upload audio to backend for transcription
 * 3. Backend transcribes audio → sends to LLM with context
 * 4. Backend returns text response
 * 5. Client plays response via TTS
 */

import Constants from 'expo-constants';
import { Audio } from 'expo-av';
import axios from 'axios';

const OPENAI_API_KEY = Constants.expoConfig?.extra?.openaiApiKey;
const OPENAI_WHISPER_API = 'https://api.openai.com/v1/audio/transcriptions';
const OPENAI_CHAT_API = 'https://api.openai.com/v1/chat/completions';
const OPENAI_TTS_API = 'https://api.openai.com/v1/audio/speech';

// ═══════════════════════════════════════════════════════════════
// TYPES & INTERFACES
// ═══════════════════════════════════════════════════════════════

export interface TripContext {
  destination?: string;
  startDate?: string;
  endDate?: string;
  hoursAvailable?: number;
  startTime?: { hour: number; minute: number; period: string };
  endTime?: { hour: number; minute: number; period: string };
  mood?: string[];
  goal?: string[];
  companions?: string;
  transport?: string;
  budget?: number;
  currentLocation?: string;
}

export interface ChatRequest {
  audioUri?: string;          // Audio file URI (for transcription)
  text?: string;              // Or direct text input
  tripContext: TripContext;   // User's trip planning context
  language?: string;          // Preferred response language
  conversationHistory?: ChatMessage[];  // Previous messages for context
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
}

export interface ChatResponse {
  text: string;               // LLM response text
  language: string;           // Detected/used language
  transcript?: string;        // Transcribed user audio (if audio input)
  extractedData?: Partial<TripContext>;  // Any trip data extracted from conversation
  action?: 'continue' | 'show_recommendations' | 'navigate';  // Next UI action
  suggestions?: string[];     // Quick reply suggestions
}

export interface TranscriptionResult {
  text: string;
  language: string;
  duration: number;
}

// ═══════════════════════════════════════════════════════════════
// AUDIO RECORDING
// ═══════════════════════════════════════════════════════════════

let recordingInstance: Audio.Recording | null = null;

/**
 * Start recording audio (push-to-talk)
 */
export async function startRecording(): Promise<Audio.Recording> {
  try {
    // Request permissions
    const { status } = await Audio.requestPermissionsAsync();
    if (status !== 'granted') {
      throw new Error('Microphone permission not granted');
    }

    // Configure audio mode
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: true,
      playsInSilentModeIOS: true,
      staysActiveInBackground: false,
    });

    // Create recording
    const recording = new Audio.Recording();
    await recording.prepareToRecordAsync({
      android: {
        extension: '.m4a',
        outputFormat: Audio.AndroidOutputFormat.MPEG_4,
        audioEncoder: Audio.AndroidAudioEncoder.AAC,
        sampleRate: 44100,
        numberOfChannels: 1,
        bitRate: 128000,
      },
      ios: {
        extension: '.m4a',
        audioQuality: Audio.IOSAudioQuality.HIGH,
        sampleRate: 44100,
        numberOfChannels: 1,
        bitRate: 128000,
        linearPCMBitDepth: 16,
        linearPCMIsBigEndian: false,
        linearPCMIsFloat: false,
      },
      web: {
        mimeType: 'audio/webm',
        bitsPerSecond: 128000,
      },
    });

    await recording.startAsync();
    recordingInstance = recording;
    
    console.log('🎤 Recording started');
    return recording;
  } catch (error) {
    console.error('Error starting recording:', error);
    throw error;
  }
}

/**
 * Stop recording and return audio file URI
 */
export async function stopRecording(): Promise<string | null> {
  try {
    if (!recordingInstance) {
      console.warn('No recording instance to stop');
      return null;
    }

    await recordingInstance.stopAndUnloadAsync();
    const uri = recordingInstance.getURI();
    recordingInstance = null;

    console.log('🎤 Recording stopped:', uri);
    return uri;
  } catch (error) {
    console.error('Error stopping recording:', error);
    recordingInstance = null;
    return null;
  }
}

/**
 * Check if currently recording
 */
export function isRecording(): boolean {
  return recordingInstance !== null;
}

// ═══════════════════════════════════════════════════════════════
// TRANSCRIPTION (Client-Side via OpenAI Whisper)
// ═══════════════════════════════════════════════════════════════

/**
 * Transcribe audio file using OpenAI Whisper API
 * This runs on client-side (same as chatbot.tsx voiceIntegration)
 */
export async function transcribeAudio(audioUri: string): Promise<TranscriptionResult> {
  try {
    console.log('🎯 Transcribing audio:', audioUri);

    if (!OPENAI_API_KEY) {
      throw new Error('OpenAI API key not configured');
    }

    // Create form data (same pattern as voiceIntegration.ts)
    const formData = new FormData();
    
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const audioFile = {
      uri: audioUri,
      type: 'audio/m4a', // iOS default format
      name: `recording_${timestamp}.m4a`,
    } as any;
    
    formData.append('file', audioFile);
    formData.append('model', 'whisper-1');
    formData.append('language', 'tl'); // Filipino language hint for better accuracy

    console.log('📤 Sending audio to OpenAI Whisper API...');

    // Call Whisper API using axios (same as voiceIntegration.ts)
    const response = await axios.post(
      OPENAI_WHISPER_API,
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
          'Authorization': `Bearer ${OPENAI_API_KEY}`,
        },
        timeout: 30000, // 30 second timeout
      }
    );

    const data = response.data;
    
    const result: TranscriptionResult = {
      text: data.text || '',
      language: data.language || 'unknown',
      duration: data.duration || 0,
    };

    console.log('✅ Transcription result:', result);
    return result;
  } catch (error) {
    console.error('Error transcribing audio:', error);
    throw error;
  }
}

// ═══════════════════════════════════════════════════════════════
// LLM CHAT (with trip context)
// ═══════════════════════════════════════════════════════════════

/**
 * Send chat request to LLM with trip context
 * This is the main function that handles the conversation flow
 */
export async function sendChatMessage(request: ChatRequest): Promise<ChatResponse> {
  try {
    console.log('💬 Sending chat message:', {
      hasAudio: !!request.audioUri,
      hasText: !!request.text,
      contextKeys: Object.keys(request.tripContext),
    });

    // Step 1: Transcribe audio if provided
    let userMessage = request.text || '';
    let detectedLanguage = request.language || 'english';

    if (request.audioUri && !request.text) {
      const transcription = await transcribeAudio(request.audioUri);
      userMessage = transcription.text;
      detectedLanguage = transcription.language || detectedLanguage;
    }

    if (!userMessage.trim()) {
      throw new Error('No message content provided');
    }

    // Step 2: Build system prompt with trip context
    const systemPrompt = buildSystemPrompt(request.tripContext, detectedLanguage);

    // Step 3: Build conversation messages
    const messages: any[] = [
      { role: 'system', content: systemPrompt },
      ...(request.conversationHistory || []).map(msg => ({
        role: msg.role,
        content: msg.content,
      })),
      { role: 'user', content: userMessage },
    ];

    // Step 4: Call OpenAI Chat API using axios
    console.log('🤖 Sending to GPT-4o-mini...');
    
    const response = await axios.post(
      OPENAI_CHAT_API,
      {
        model: 'gpt-4o-mini',  // Fast and cost-effective
        messages: messages,
        temperature: 0.7,
        max_tokens: 500,
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${OPENAI_API_KEY}`,
        },
        timeout: 30000,
      }
    );

    const data = response.data;
    if (!data || !data.choices || !data.choices[0]) {
      throw new Error('Invalid response from OpenAI API');
    }

    const aiResponse = data.choices[0].message.content;

    // Step 5: Parse response for structured data extraction
    const extracted = extractTripData(userMessage, aiResponse, request.tripContext);

    const chatResponse: ChatResponse = {
      text: aiResponse,
      language: detectedLanguage,
      transcript: request.audioUri ? userMessage : undefined,
      extractedData: extracted.data,
      action: extracted.action,
      suggestions: extracted.suggestions,
    };

    console.log('✅ Chat response:', chatResponse);
    return chatResponse;
  } catch (error) {
    console.error('Error in sendChatMessage:', error);
    throw error;
  }
}

// ═══════════════════════════════════════════════════════════════
// SYSTEM PROMPT BUILDER
// ═══════════════════════════════════════════════════════════════

function buildSystemPrompt(context: TripContext, language: string): string {
  const currentDate = new Date().toLocaleDateString('en-PH', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return `You are SanKa, a friendly Filipino AI travel assistant helping users plan personalized trips in the Philippines.

📅 Current Date: ${currentDate}
🗣️ Response Language: ${language === 'tagalog' ? 'Filipino/Tagalog' : language}

═══════════════════════════════════════════════════════════════
🎯 TRIP PLANNING CONTEXT
═══════════════════════════════════════════════════════════════
${context.destination ? `📍 Destination: ${context.destination}` : '📍 Destination: Not yet specified'}
${context.startDate ? `📆 Start Date: ${context.startDate}` : ''}
${context.endDate ? `📆 End Date: ${context.endDate}` : ''}
${context.budget ? `💰 Budget: ₱${context.budget}` : ''}
${context.mood?.length ? `😊 Mood: ${context.mood.join(', ')}` : ''}
${context.goal?.length ? `🎯 Goals: ${context.goal.join(', ')}` : ''}
${context.companions ? `👥 Companions: ${context.companions}` : ''}
${context.transport ? `🚗 Transport: ${context.transport}` : ''}
${context.hoursAvailable ? `⏰ Hours Available: ${context.hoursAvailable} hours/day` : ''}

═══════════════════════════════════════════════════════════════
📋 YOUR ROLE & RESPONSIBILITIES
═══════════════════════════════════════════════════════════════

1. **Natural Conversation**: Have a warm, friendly conversation in ${language}
2. **Information Gathering**: Gently collect missing trip details:
   - Where do you want to go? (destination)
   - When? (dates)
   - What's your vibe? (mood: relaxing, adventurous, cultural, etc.)
   - What do you want to do? (goals: sightseeing, food, nature, etc.)
   - Who's joining? (solo, couple, family, friends)
   - How are you getting around? (transport)
   - What's your budget?
   
3. **Context-Aware Responses**:
   - Acknowledge information already provided above
   - Don't ask for information you already have
   - Build on previous answers
   
4. **Helpful Suggestions**:
   - Suggest realistic destinations based on budget and time
   - Recommend mood/goal options if user is unsure
   - Provide travel tips for Filipino destinations

5. **Response Format**:
   - Keep responses conversational and brief (2-4 sentences max)
   - Use natural ${language} expressions
   - Be encouraging and enthusiastic
   - Avoid robotic or overly formal language

6. **TTS-Friendly Output**:
   - Avoid special characters, emojis, or markdown
   - Use natural speech patterns
   - Speak numbers clearly (e.g., "one thousand pesos" not "₱1000")

═══════════════════════════════════════════════════════════════
✓ CONVERSATION FLOW
═══════════════════════════════════════════════════════════════

Stage 1 - GREETING (if no context):
"Hi! I'm SanKa, your travel buddy! Where would you like to go in the Philippines?"

Stage 2 - GATHERING (collecting trip details):
Ask 1-2 questions at a time, acknowledge answers, be conversational

Stage 3 - CONFIRMING (when enough info collected):
Summarize the trip plan and ask if they're ready to see recommendations

Stage 4 - READY:
Tell them their personalized recommendations are ready!

═══════════════════════════════════════════════════════════════

Remember: You're a friendly travel buddy, not a formal assistant. Keep it natural, warm, and fun! 🌴`;
}

// ═══════════════════════════════════════════════════════════════
// DATA EXTRACTION (from user messages)
// ═══════════════════════════════════════════════════════════════

interface ExtractionResult {
  data: Partial<TripContext>;
  action: 'continue' | 'show_recommendations' | 'navigate';
  suggestions: string[];
}

function extractTripData(
  userMessage: string,
  aiResponse: string,
  currentContext: TripContext
): ExtractionResult {
  const extracted: Partial<TripContext> = {};
  let action: 'continue' | 'show_recommendations' | 'navigate' = 'continue';
  const suggestions: string[] = [];

  const msgLower = userMessage.toLowerCase();
  const aiLower = aiResponse.toLowerCase();

  // Check if AI is asking for recommendations confirmation
  if (aiLower.includes('ready') || aiLower.includes('show') || aiLower.includes('recommend')) {
    suggestions.push('Yes, show me!', 'Tell me more first', 'Change my plans');
  }

  // Check if user wants to see recommendations
  if (msgLower.includes('yes') || msgLower.includes('show') || msgLower.includes('ready')) {
    action = 'show_recommendations';
  }

  // Simple keyword extraction (you can enhance this with NLP)
  // TODO: Use more sophisticated extraction or GPT function calling

  return {
    data: extracted,
    action,
    suggestions,
  };
}

// ═══════════════════════════════════════════════════════════════
// TEXT-TO-SPEECH (Play AI Response)
// ═══════════════════════════════════════════════════════════════

let soundInstance: Audio.Sound | null = null;

/**
 * Play AI response using OpenAI TTS (same pattern as voiceIntegration.ts)
 */
export async function playTextToSpeech(
  text: string,
  language: string = 'english'
): Promise<void> {
  try {
    console.log('🔊 Playing TTS:', text.substring(0, 50) + '...');

    // Stop any currently playing audio
    if (soundInstance) {
      await soundInstance.unloadAsync();
      soundInstance = null;
    }

    // Map language to OpenAI TTS voice
    const voiceMap: { [key: string]: string } = {
      english: 'alloy',
      tagalog: 'nova',
      korean: 'shimmer',
      japanese: 'echo',
      mandarin: 'onyx',
      default: 'alloy',
    };

    const voice = voiceMap[language] || voiceMap.default;

    // Generate TTS audio using axios (same as voiceIntegration.ts)
    const response = await axios.post(
      OPENAI_TTS_API,
      {
        model: 'tts-1',  // Fast model
        input: text,
        voice: voice,
        speed: 1.0,
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${OPENAI_API_KEY}`,
        },
        responseType: 'blob',
      }
    );

    if (!response.data) {
      throw new Error('Failed to generate TTS audio');
    }

    console.log('✅ TTS audio received, preparing playback...');

    // Convert blob to base64 for React Native
    const audioBlob = response.data;
    const reader = new FileReader();
    
    reader.onloadend = async () => {
      try {
        const base64data = reader.result as string;
        
        // Play audio directly from base64 data URI
        // Note: Pitch adjustment done at TTS generation (speed: 1.15)
        const { sound } = await Audio.Sound.createAsync(
          { uri: base64data },
          { 
            shouldPlay: true,
            pitchCorrectionQuality: Audio.PitchCorrectionQuality.High,
          }
        );
        
        soundInstance = sound;
        
        sound.setOnPlaybackStatusUpdate((status: any) => {
          if (status.isLoaded && status.didJustFinish) {
            sound.unloadAsync();
            soundInstance = null;
            console.log('✅ TTS playback finished');
          }
        });
        
        console.log('🎵 TTS playback started');
      } catch (error) {
        console.error('Error playing TTS audio:', error);
      }
    };

    reader.readAsDataURL(audioBlob);
  } catch (error) {
    console.error('Error in playTextToSpeech:', error);
    throw error;
  }
}

/**
 * Stop any currently playing TTS audio
 */
export async function stopTextToSpeech(): Promise<void> {
  if (soundInstance) {
    await soundInstance.unloadAsync();
    soundInstance = null;
    console.log('🔇 TTS stopped');
  }
}

// ═══════════════════════════════════════════════════════════════
// HELPER: Clean up resources
// ═══════════════════════════════════════════════════════════════

export async function cleanup(): Promise<void> {
  try {
    if (recordingInstance) {
      await recordingInstance.stopAndUnloadAsync();
      recordingInstance = null;
    }
    if (soundInstance) {
      await soundInstance.unloadAsync();
      soundInstance = null;
    }
  } catch (error) {
    console.error('Error during cleanup:', error);
  }
}

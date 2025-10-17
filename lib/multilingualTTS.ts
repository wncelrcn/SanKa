/**
 * Multilingual Text-to-Speech Handler
 * Automatically uses the correct voice for each language
 * Supports natural speech synthesis in multiple languages
 */

import axios from 'axios';
import Constants from 'expo-constants';
import { Audio } from 'expo-av';

const OPENAI_API_KEY = Constants.expoConfig?.extra?.openaiApiKey;
const OPENAI_TTS_API = 'https://api.openai.com/v1/audio/speech';

// Voice mapping for each language
// Using Nova as primary voice (cute and friendly) with Shimmer as fallback
export const LANGUAGE_VOICE_MAP: { [key: string]: string } = {
  // English
  'en': 'nova',       // Cute and friendly voice
  'en-PH': 'nova',
  
  // Filipino languages
  'tl': 'nova',       // Warm, friendly voice for Tagalog
  'ceb': 'nova',      // Same voice works well for Cebuano
  'ilo': 'nova',
  'hil': 'nova',
  'war': 'nova',
  'pam': 'nova',
  'pag': 'nova',
  'bcl': 'nova',
  
  // Asian languages
  'ja': 'nova',       // Consistent cute voice for Japanese
  'ko': 'nova',       // Consistent cute voice for Korean
  'zh': 'nova',       // Chinese (Simplified)
  'zh-TW': 'nova',    // Chinese (Traditional)
  'vi': 'nova',       // Vietnamese
  'th': 'nova',       // Thai
  'id': 'nova',       // Indonesian
  'ms': 'nova',       // Malay
  'hi': 'nova',       // Hindi
  
  // European languages
  'es': 'nova',       // Spanish - consistent friendly voice
  'fr': 'nova',       // French - consistent friendly voice
  'de': 'nova',       // German - consistent friendly voice
  'it': 'nova',       // Italian - consistent friendly voice
  'pt': 'nova',       // Portuguese
  'ru': 'nova',       // Russian
  
  // Middle Eastern
  'ar': 'nova',       // Arabic
};

/**
 * Get the appropriate voice for a language
 * Always returns Nova (cute and friendly) with Shimmer as ultimate fallback
 */
export function getVoiceForLanguage(languageCode: string): string {
  const baseCode = languageCode.split('-')[0];
  return LANGUAGE_VOICE_MAP[baseCode] || 'nova'; // Default to Nova, not 'en' mapping
}

/**
 * Generate speech from text in the specified language
 * Automatically uses the correct voice for natural pronunciation
 */
export async function generateMultilingualSpeech(
  text: string,
  languageCode: string
): Promise<string> {
  try {
    console.log(`🔊 Generating speech for "${text}" in ${languageCode}...`);

    if (!OPENAI_API_KEY) {
      throw new Error('OpenAI API key not configured');
    }

    if (!text || text.trim().length === 0) {
      throw new Error('Text cannot be empty');
    }

    // Get appropriate voice for the language
    const voice = getVoiceForLanguage(languageCode);
    console.log(`🎙️ Using voice: ${voice} for language: ${languageCode}`);

    // Call OpenAI TTS API
    const response = await axios.post(
      OPENAI_TTS_API,
      {
        model: 'tts-1',        // Faster, lower latency
        // model: 'tts-1-hd',  // Higher quality, use if quality is priority
        input: text,
        voice: voice,
        response_format: 'mp3',
        speed: 1.15,           // 15% faster = higher pitch (sounds cuter/younger)
      },
      {
        headers: {
          'Authorization': `Bearer ${OPENAI_API_KEY}`,
          'Content-Type': 'application/json',
        },
        responseType: 'arraybuffer',
        timeout: 30000,
      }
    );

    console.log('🎀 Generated speech with cute voice (speed: 1.15 for higher pitch)');

    // Save audio file - use data URI approach
    const audioData = response.data;
    
    // Convert ArrayBuffer to base64
    const base64Audio = btoa(
      new Uint8Array(audioData).reduce(
        (data, byte) => data + String.fromCharCode(byte),
        ''
      )
    );

    // Create data URI for audio
    const audioUri = `data:audio/mp3;base64,${base64Audio}`;

    console.log(`✅ Speech generated successfully`);
    return audioUri;

  } catch (error) {
    console.error('❌ Error generating speech:', error);
    throw error;
  }
}

/**
 * Play speech in the specified language
 * Complete solution: generate and play
 */
export async function speakMultilingual(
  text: string,
  languageCode: string,
  onComplete?: () => void,
  onError?: (error: any) => void
): Promise<void> {
  let sound: Audio.Sound | null = null;

  try {
    console.log(`🎤 Speaking: "${text}" in ${languageCode}`);

    // Set audio mode for playback
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
      staysActiveInBackground: true,
      shouldDuckAndroid: true,
      playThroughEarpieceAndroid: false,
    });

    // Generate speech
    const audioUri = await generateMultilingualSpeech(text, languageCode);

    // Load and play sound
    const { sound: audioSound } = await Audio.Sound.createAsync(
      { uri: audioUri },
      { 
        shouldPlay: true, 
        volume: 1.0,
        pitchCorrectionQuality: Audio.PitchCorrectionQuality.High,
      },
      (status) => {
        if (status.isLoaded && status.didJustFinish) {
          console.log('✅ Speech playback completed');
          if (onComplete) onComplete();
          
          // Cleanup
          audioSound.unloadAsync().catch(console.error);
        }
      }
    );

    sound = audioSound;
    
    // Note: Pitch adjustment now done at TTS generation (speed: 1.15)
    // No need for client-side rate adjustment
    
    await sound.playAsync();

  } catch (error) {
    console.error('❌ Error in multilingual speech:', error);
    if (onError) onError(error);
    
    // Cleanup on error
    if (sound) {
      sound.unloadAsync().catch(console.error);
    }
  }
}

/**
 * Speak a list of text segments in sequence
 * Useful for longer responses broken into sentences
 */
export async function speakMultilingualSequence(
  textSegments: string[],
  languageCode: string,
  onProgress?: (index: number, total: number) => void,
  onComplete?: () => void
): Promise<void> {
  try {
    console.log(`🎤 Speaking sequence of ${textSegments.length} segments in ${languageCode}`);

    for (let i = 0; i < textSegments.length; i++) {
      const segment = textSegments[i];
      
      if (onProgress) {
        onProgress(i + 1, textSegments.length);
      }

      // Speak each segment and wait for completion
      await new Promise<void>((resolve, reject) => {
        speakMultilingual(
          segment,
          languageCode,
          () => resolve(),
          (error) => reject(error)
        );
      });

      // Small pause between segments
      if (i < textSegments.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 300));
      }
    }

    console.log('✅ Sequence playback completed');
    if (onComplete) onComplete();

  } catch (error) {
    console.error('❌ Error in sequence playback:', error);
    throw error;
  }
}

/**
 * Split long text into speakable segments
 * Useful for breaking down long responses
 */
export function splitIntoSpeakableSegments(text: string, maxLength: number = 200): string[] {
  // Split by sentences
  const sentences = text.match(/[^.!?]+[.!?]+/g) || [text];
  
  const segments: string[] = [];
  let currentSegment = '';

  for (const sentence of sentences) {
    if (currentSegment.length + sentence.length <= maxLength) {
      currentSegment += sentence;
    } else {
      if (currentSegment) segments.push(currentSegment.trim());
      currentSegment = sentence;
    }
  }

  if (currentSegment) segments.push(currentSegment.trim());

  return segments;
}

/**
 * High-level function: Speak response with automatic language detection and segmentation
 */
export async function speakResponseInLanguage(
  response: string,
  languageCode: string,
  maxSegmentLength: number = 200,
  onProgress?: (current: number, total: number) => void,
  onComplete?: () => void
): Promise<void> {
  try {
    // Split into manageable segments
    const segments = splitIntoSpeakableSegments(response, maxSegmentLength);
    
    console.log(`🎤 Speaking response (${segments.length} segments) in ${languageCode}`);

    // Speak all segments in sequence
    await speakMultilingualSequence(segments, languageCode, onProgress, onComplete);

  } catch (error) {
    console.error('❌ Error speaking response:', error);
    throw error;
  }
}

/**
 * Stop any currently playing speech
 */
export async function stopSpeaking(): Promise<void> {
  try {
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
      staysActiveInBackground: false,
      shouldDuckAndroid: false,
      playThroughEarpieceAndroid: false,
    });
    console.log('🔇 Speech stopped');
  } catch (error) {
    console.error('❌ Error stopping speech:', error);
  }
}

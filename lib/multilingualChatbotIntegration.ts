/**
 * Multilingual Chatbot Integration Module
 * This module shows how to integrate the multilingual voice detection
 * with your chatbot to create a Duolingo-like experience
 */

import { useEffect, useCallback, useState } from 'react';
import { useMultilingual, useVoiceLanguageDetection } from './MultilingualContext';
import { useLanguage } from './LanguageContext';
import { speakResponseInLanguage, stopSpeaking } from './multilingualTTS';
import { translateText } from './translation';

/**
 * Hook for integrating multilingual features into your chatbot
 * Use this in your chatbot.tsx or audio-chatbot.tsx
 */
export function useMultilingualChatbot() {
  const { detectAndSwitch, currentLanguage, currentLanguageName, isProcessing } = useVoiceLanguageDetection();
  const { setLanguage: setUILanguage } = useLanguage(); // Get the UI language setter
  const [isSpeaking, setIsSpeaking] = useState(false);

  /**
   * Process user's voice input:
   * 1. Detects the language
   * 2. Switches the app to that language (both multilingual AND UI contexts)
   * 3. Returns the transcribed text
   */
  const processUserVoice = useCallback(async (audioUri: string) => {
    try {
      console.log('🎤 Processing user voice input...');
      
      // This will:
      // - Transcribe the audio
      // - Detect the language
      // - Automatically switch the app to that language
      const result = await detectAndSwitch(audioUri);
      
      console.log(`✅ User spoke in ${result.languageName}: "${result.text}"`);
      
      // CRITICAL: Also update the UI language context for TranslatedText components
      console.log(`🌍 Updating UI language to: ${result.language}`);
      await setUILanguage(result.language);
      
      return {
        text: result.text,
        language: result.language,
        languageName: result.languageName,
        confidence: result.confidence,
      };
    } catch (error) {
      console.error('❌ Error processing voice:', error);
      throw error;
    }
  }, [detectAndSwitch, setUILanguage]);

  /**
   * Speak AI response in the current language
   * Automatically uses the correct voice and pronunciation
   */
  const speakResponse = useCallback(async (
    response: string,
    onProgress?: (current: number, total: number) => void
  ) => {
    try {
      setIsSpeaking(true);
      console.log(`🔊 Speaking response in ${currentLanguageName}...`);
      
      await speakResponseInLanguage(
        response,
        currentLanguage,
        200, // max segment length
        onProgress,
        () => {
          setIsSpeaking(false);
          console.log('✅ Response spoken successfully');
        }
      );
    } catch (error) {
      console.error('❌ Error speaking response:', error);
      setIsSpeaking(false);
      throw error;
    }
  }, [currentLanguage, currentLanguageName]);

  /**
   * Stop speaking immediately
   */
  const stopSpeak = useCallback(async () => {
    try {
      await stopSpeaking();
      setIsSpeaking(false);
    } catch (error) {
      console.error('❌ Error stopping speech:', error);
    }
  }, []);

  /**
   * Translate text to current language (for UI elements)
   */
  const translateToCurrentLanguage = useCallback(async (text: string) => {
    try {
      return await translateText(text, currentLanguage);
    } catch (error) {
      console.error('❌ Error translating text:', error);
      return text;
    }
  }, [currentLanguage]);

  return {
    // Voice processing
    processUserVoice,
    
    // Speech synthesis
    speakResponse,
    stopSpeak,
    isSpeaking,
    
    // Translation
    translateToCurrentLanguage,
    
    // Current language info
    currentLanguage,
    currentLanguageName,
    
    // Status
    isProcessing,
  };
}

/**
 * Example integration for chatbot.tsx
 * 
 * USAGE EXAMPLE:
 * 
 * ```tsx
 * import { useMultilingualChatbot } from '../lib/multilingualChatbotIntegration';
 * 
 * export default function ChatbotScreen() {
 *   const {
 *     processUserVoice,
 *     speakResponse,
 *     currentLanguage,
 *     currentLanguageName,
 *   } = useMultilingualChatbot();
 * 
 *   const handleRecording = async (audioUri: string) => {
 *     try {
 *       // Step 1: Process voice and detect language
 *       const { text, languageName } = await processUserVoice(audioUri);
 *       console.log(`User said: "${text}" in ${languageName}`);
 *       
 *       // Step 2: Get AI response (your existing logic)
 *       const aiResponse = await getAIResponse(text, currentLanguage);
 *       
 *       // Step 3: Speak the response in the detected language
 *       await speakResponse(aiResponse);
 *       
 *     } catch (error) {
 *       console.error('Error:', error);
 *     }
 *   };
 * 
 *   return (
 *     <View>
 *       <Text>Speaking in: {currentLanguageName}</Text>
 *       // Your chatbot UI
 *     </View>
 *   );
 * }
 * ```
 */

/**
 * Helper: Get AI response in the user's language
 * This should replace or enhance your existing getAIResponse function
 */
export async function getMultilingualAIResponse(
  userMessage: string,
  context: any,
  targetLanguage: string
): Promise<string> {
  // Your AI response logic here
  // The AI should respond in the same language as the user input
  // Example:
  // const response = await openai.chat.completions.create({
  //   messages: [
  //     {
  //       role: 'system',
  //       content: `You are a helpful travel assistant. Respond in ${getLanguageName(targetLanguage)}. Be natural and conversational.`
  //     },
  //     {
  //       role: 'user',
  //       content: userMessage
  //     }
  //   ]
  // });
  // return response.choices[0].message.content;
  
  return `Response in ${targetLanguage}`;
}

/**
 * Helper: Format UI text in current language
 * Use this for buttons, labels, etc.
 */
export const UI_TRANSLATIONS = {
  'listening': {
    'en-PH': 'Listening...',
    'tl': 'Nakikinig...',
    'ja': '聞いています...',
    'ko': '듣고 있습니다...',
    'zh': '正在听...',
    'es': 'Escuchando...',
    'fr': 'Écoute...',
  },
  'speaking': {
    'en-PH': 'Speaking...',
    'tl': 'Nagsasalita...',
    'ja': '話しています...',
    'ko': '말하고 있습니다...',
    'zh': '正在说...',
    'es': 'Hablando...',
    'fr': 'Parle...',
  },
  'tapToSpeak': {
    'en-PH': 'Tap to speak',
    'tl': 'Pindutin para magsalita',
    'ja': 'タップして話す',
    'ko': '탭하여 말하기',
    'zh': '点击说话',
    'es': 'Toca para hablar',
    'fr': 'Appuyez pour parler',
  },
  'processing': {
    'en-PH': 'Processing...',
    'tl': 'Pinoproseso...',
    'ja': '処理中...',
    'ko': '처리중...',
    'zh': '处理中...',
    'es': 'Procesando...',
    'fr': 'Traitement...',
  },
  'switchedToLanguage': {
    'en-PH': 'Switched to',
    'tl': 'Lumipat sa',
    'ja': 'に切り替えました',
    'ko': '로 전환됨',
    'zh': '切换到',
    'es': 'Cambiado a',
    'fr': 'Basculé vers',
  },
};

/**
 * Get translated UI text
 */
export function getUIText(key: keyof typeof UI_TRANSLATIONS, language: string): string {
  const translations = UI_TRANSLATIONS[key];
  return translations[language as keyof typeof translations] || translations['en-PH'] || key;
}

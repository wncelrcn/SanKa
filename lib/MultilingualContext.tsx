/**
 * Multilingual Context and Hooks
 * Manages app-wide language switching based on voice detection
 * Core feature for Duolingo-like experience
 */

import React, { createContext, useState, useEffect, useContext, useCallback } from 'react';
import { getCurrentLanguage, setCurrentLanguage } from './translation';
import { useLanguage } from './LanguageContext';
import {
  processMultilingualVoice,
  detectLanguageFromText,
  getLanguageInfo,
  getAllSupportedLanguages,
  LanguageDetectionResult,
  SUPPORTED_LANGUAGES
} from './multilingualVoiceHandler';

interface MultilingualContextType {
  currentLanguage: string;
  currentLanguageName: string;
  currentLanguageNative: string;
  currentLanguageFlag: string;
  isProcessing: boolean;
  detectionHistory: LanguageDetectionResult[];
  
  // Voice-based language detection and switching
  processVoiceInput: (audioUri: string) => Promise<LanguageDetectionResult>;
  
  // Text-based language detection and switching
  processTextInput: (text: string) => Promise<LanguageDetectionResult>;
  
  // Manual language switching
  switchLanguage: (languageCode: string) => Promise<void>;
  
  // Get all supported languages
  getSupportedLanguages: () => ReturnType<typeof getAllSupportedLanguages>;
  
  // Clear detection history
  clearHistory: () => void;
}

const MultilingualContext = createContext<MultilingualContextType | undefined>(undefined);

export const MultilingualProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentLanguage, setCurrentLanguageState] = useState<string>('en-PH');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [detectionHistory, setDetectionHistory] = useState<LanguageDetectionResult[]>([]);

  // Initialize language on mount
  useEffect(() => {
    const initLanguage = async () => {
      try {
        const storedLanguage = await getCurrentLanguage();
        setCurrentLanguageState(storedLanguage);
        console.log('🌍 Multilingual system initialized with language:', storedLanguage);
      } catch (error) {
        console.error('Error initializing multilingual system:', error);
        setCurrentLanguageState('en-PH');
      }
    };

    initLanguage();
  }, []);

  // Get current language info
  const languageInfo = getLanguageInfo(currentLanguage.split('-')[0]);
  const currentLanguageName = languageInfo.name;
  const currentLanguageNative = languageInfo.native;
  const currentLanguageFlag = languageInfo.flag;

  /**
   * Process voice input and automatically switch language
   * This is the main feature - detects language from speech and switches the entire app
   */
  const processVoiceInput = useCallback(async (audioUri: string): Promise<LanguageDetectionResult> => {
    setIsProcessing(true);
    try {
      console.log('🎤 Processing voice input for language detection...');

      const result = await processMultilingualVoice(audioUri, (languageCode, languageName) => {
        console.log(`🔄 Language switched to: ${languageName} (${languageCode})`);
        setCurrentLanguageState(languageCode);
      });

      // Add to history
      setDetectionHistory(prev => [result, ...prev.slice(0, 9)]); // Keep last 10

      console.log(`✅ Voice processed: "${result.transcribedText}" in ${result.languageName}`);
      return result;

    } catch (error) {
      console.error('❌ Error processing voice input:', error);
      throw error;
    } finally {
      setIsProcessing(false);
    }
  }, []);

  /**
   * Process text input and detect language
   * Useful for text-based interactions
   */
  const processTextInput = useCallback(async (text: string): Promise<LanguageDetectionResult> => {
    setIsProcessing(true);
    try {
      console.log('📝 Processing text input for language detection...');

      const result = await detectLanguageFromText(text);

      // Auto-switch language if detected
      if (result.languageCode && result.languageCode !== currentLanguage) {
        console.log(`🔄 Switching to detected language: ${result.languageName}`);
        await setCurrentLanguage(result.languageCode);
        setCurrentLanguageState(result.languageCode);
      }

      // Add to history
      setDetectionHistory(prev => [result, ...prev.slice(0, 9)]);

      return result;

    } catch (error) {
      console.error('❌ Error processing text input:', error);
      throw error;
    } finally {
      setIsProcessing(false);
    }
  }, [currentLanguage]);

  /**
   * Manually switch language
   */
  const switchLanguage = useCallback(async (languageCode: string) => {
    setIsProcessing(true);
    try {
      console.log(`🔄 Manually switching to: ${languageCode}`);
      await setCurrentLanguage(languageCode);
      setCurrentLanguageState(languageCode);
      console.log(`✅ Language switched to: ${languageCode}`);
    } catch (error) {
      console.error('❌ Error switching language:', error);
      throw error;
    } finally {
      setIsProcessing(false);
    }
  }, []);

  /**
   * Get all supported languages
   */
  const getSupportedLanguages = useCallback(() => {
    return getAllSupportedLanguages();
  }, []);

  /**
   * Clear detection history
   */
  const clearHistory = useCallback(() => {
    setDetectionHistory([]);
  }, []);

  const value: MultilingualContextType = {
    currentLanguage,
    currentLanguageName,
    currentLanguageNative,
    currentLanguageFlag,
    isProcessing,
    detectionHistory,
    processVoiceInput,
    processTextInput,
    switchLanguage,
    getSupportedLanguages,
    clearHistory,
  };

  return (
    <MultilingualContext.Provider value={value}>
      {children}
    </MultilingualContext.Provider>
  );
};

/**
 * Hook to use multilingual features
 */
export const useMultilingual = () => {
  const context = useContext(MultilingualContext);
  if (context === undefined) {
    throw new Error('useMultilingual must be used within a MultilingualProvider');
  }
  return context;
};

/**
 * Hook for voice-based language switching
 * Simplified interface for voice chatbot
 */
export const useVoiceLanguageDetection = () => {
  const { processVoiceInput, currentLanguage, currentLanguageName, isProcessing } = useMultilingual();

  const detectAndSwitch = useCallback(async (audioUri: string) => {
    const result = await processVoiceInput(audioUri);
    return {
      text: result.transcribedText,
      language: result.languageCode,
      languageName: result.languageName,
      confidence: result.confidence,
    };
  }, [processVoiceInput]);

  return {
    detectAndSwitch,
    currentLanguage,
    currentLanguageName,
    isProcessing,
  };
};

/**
 * Component to display current language indicator
 */
export const LanguageIndicator: React.FC<{ style?: any }> = ({ style }) => {
  const { currentLanguageFlag, currentLanguageName, currentLanguageNative } = useMultilingual();

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', ...style }}>
      <span style={{ fontSize: '24px' }}>{currentLanguageFlag}</span>
      <span style={{ fontSize: '14px', fontWeight: '600' }}>
        {currentLanguageName}
        {currentLanguageNative !== currentLanguageName && (
          <span style={{ fontSize: '12px', opacity: 0.7, marginLeft: '4px' }}>
            ({currentLanguageNative})
          </span>
        )}
      </span>
    </div>
  );
};

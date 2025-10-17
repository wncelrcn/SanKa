import React, { createContext, useState, useEffect, useContext } from 'react';
import { translateText, getCurrentLanguage, setCurrentLanguage, initTranslationCache } from './translation';

// Define the context type
interface LanguageContextType {
  language: string;
  setLanguage: (language: string) => Promise<void>;
  translate: (text: string) => Promise<string>;
  isLoading: boolean;
}

// Create the context with default values
export const LanguageContext = createContext<LanguageContextType>({
  language: 'en-PH',
  setLanguage: async () => {},
  translate: async (text: string) => text,
  isLoading: true,
});

// Provider component
export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<string>('en-PH');
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Initialize the language and translation cache
  useEffect(() => {
    const init = async () => {
      try {
        console.log('Initializing language context...');
        // Initialize translation cache
        await initTranslationCache();
        
        // Get the stored language
        const storedLanguage = await getCurrentLanguage();
        console.log('Loaded language:', storedLanguage);
        setLanguageState(storedLanguage);
      } catch (error) {
        console.error('Error initializing language context:', error);
        // Fallback to English on error
        setLanguageState('en-PH');
      } finally {
        setIsLoading(false);
        console.log('Language context initialized');
      }
    };

    // Add error handling around initialization
    init().catch(err => {
      console.error('Fatal error in language initialization:', err);
      setIsLoading(false);
      setLanguageState('en-PH'); // Fallback to English
    });
  }, []);

  // Method to update the language
  const setLanguage = async (newLanguage: string) => {
    try {
      setIsLoading(true);
      await setCurrentLanguage(newLanguage);
      setLanguageState(newLanguage);
    } catch (error) {
      console.error('Error setting language:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // Method to translate text based on current language
  const translate = async (text: string): Promise<string> => {
    if (!text) return text;
    return await translateText(text, language);
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, translate, isLoading }}>
      {children}
    </LanguageContext.Provider>
  );
};

// Custom hook to use the language context
export const useLanguage = () => {
  const context = useContext(LanguageContext);
  if (context === undefined) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};

// Utility component for translating text
export const TranslatedText: React.FC<{
  text: string;
  style?: any;
  numberOfLines?: number;
}> = ({ text, style, numberOfLines }) => {
  const { translate } = useLanguage();
  const [translatedText, setTranslatedText] = useState(text);

  useEffect(() => {
    const translateAsync = async () => {
      const result = await translate(text);
      setTranslatedText(result);
    };
    
    translateAsync();
  }, [text, translate]);

  return (
    <React.Fragment>
      {translatedText}
    </React.Fragment>
  );
};

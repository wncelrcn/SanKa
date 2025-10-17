import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Default language
const DEFAULT_LANGUAGE = 'en-PH';

// Cache for translations to minimize API calls
type TranslationCache = {
  [key: string]: {
    [text: string]: string;
  };
};

// In-memory cache
let translationCache: TranslationCache = {};

/**
 * Initialize the translation cache from AsyncStorage
 */
export const initTranslationCache = async () => {
  try {
    const cachedTranslations = await AsyncStorage.getItem('translationCache');
    if (cachedTranslations) {
      translationCache = JSON.parse(cachedTranslations);
    }
  } catch (error) {
    console.error('Failed to load translation cache:', error);
  }
};

/**
 * Save the translation cache to AsyncStorage
 */
const saveTranslationCache = async () => {
  try {
    await AsyncStorage.setItem('translationCache', JSON.stringify(translationCache));
  } catch (error) {
    console.error('Failed to save translation cache:', error);
  }
};

/**
 * Translate text to the target language using OpenAI API
 */
export const translateText = async (
  text: string,
  targetLanguage: string
): Promise<string> => {
  // Don't translate if the language is English or text is empty
  if (targetLanguage === 'en-PH' || !text) {
    return text;
  }

  // Check cache first
  if (
    translationCache[targetLanguage] &&
    translationCache[targetLanguage][text]
  ) {
    return translationCache[targetLanguage][text];
  }

  try {
    // Get API key from environment
    const openaiApiKey = Constants.expoConfig?.extra?.openaiApiKey || process.env.OPENAI_API_KEY;
    
    if (!openaiApiKey) {
      console.error('OpenAI API key not found');
      return text;
    }

    // Map the language code to full language name for clearer instructions
    const languageMap: { [key: string]: string } = {
      'tl': 'Tagalog',
      'en-PH': 'English',
      'ceb': 'Cebuano',
      'ilo': 'Ilocano',
      'hil': 'Hiligaynon',
      'war': 'Waray',
      'pam': 'Kapampangan',
      'pag': 'Pangasinan',
      'bcl': 'Bikol',
      'es': 'Spanish',
      'zh': 'Chinese (Simplified)',
      'ja': 'Japanese',
      'ko': 'Korean',
      'fr': 'French',
      'de': 'German'
    };

    const fullLanguageName = languageMap[targetLanguage] || targetLanguage;
    
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${openaiApiKey}`
      },
      body: JSON.stringify({
        model: 'gpt-3.5-turbo',
        messages: [
          {
            role: 'system',
            content: `You are a professional translator. Translate the text to ${fullLanguageName}. Preserve formatting and special characters. Only return the translated text without explanations or notes.`
          },
          {
            role: 'user',
            content: text
          }
        ],
        temperature: 0.3
      })
    });

    if (!response.ok) {
      throw new Error(`OpenAI API returned ${response.status}`);
    }

    const data = await response.json();
    const translatedText = data.choices[0].message.content.trim();

    // Update cache
    if (!translationCache[targetLanguage]) {
      translationCache[targetLanguage] = {};
    }
    translationCache[targetLanguage][text] = translatedText;
    
    // Save cache asynchronously
    saveTranslationCache();
    
    return translatedText;
  } catch (error) {
    console.error('Translation error:', error);
    return text; // Return original text on error
  }
};

/**
 * Batch translate multiple texts at once for efficiency
 */
export const batchTranslate = async (
  texts: string[],
  targetLanguage: string
): Promise<string[]> => {
  // Don't translate if the language is English
  if (targetLanguage === 'en-PH') {
    return texts;
  }

  // Filter out empty texts and texts that are already in cache
  const textsToTranslate = texts.filter(
    (text) =>
      text &&
      (!translationCache[targetLanguage] ||
        !translationCache[targetLanguage][text])
  );

  if (textsToTranslate.length === 0) {
    // All texts are in cache or empty, return from cache
    return texts.map((text) => {
      if (!text) return text;
      return translationCache[targetLanguage]?.[text] || text;
    });
  }

  try {
    // Get API key from environment
    const openaiApiKey = Constants.expoConfig?.extra?.openaiApiKey || process.env.OPENAI_API_KEY;
    
    if (!openaiApiKey) {
      console.error('OpenAI API key not found');
      return texts;
    }

    // Map the language code to full language name
    const languageMap: { [key: string]: string } = {
      'tl': 'Tagalog',
      'en-PH': 'English',
      'ceb': 'Cebuano',
      'ilo': 'Ilocano',
      'hil': 'Hiligaynon',
      'war': 'Waray',
      'pam': 'Kapampangan',
      'pag': 'Pangasinan',
      'bcl': 'Bikol',
      'es': 'Spanish',
      'zh': 'Chinese (Simplified)',
      'ja': 'Japanese',
      'ko': 'Korean',
      'fr': 'French',
      'de': 'German'
    };

    const fullLanguageName = languageMap[targetLanguage] || targetLanguage;
    
    // Create a JSON format that clearly separates each text with an ID
    const jsonToTranslate = textsToTranslate.map((text, index) => {
      return { id: index, text };
    });
    
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${openaiApiKey}`
      },
      body: JSON.stringify({
        model: 'gpt-3.5-turbo',
        messages: [
          {
            role: 'system',
            content: `You are a professional translator. Translate each text in the provided JSON array to ${fullLanguageName}. Return a JSON array with the same structure, keeping the 'id' field the same and replacing each 'text' field with its translation. Only return valid JSON without any explanations or additional text.`
          },
          {
            role: 'user',
            content: JSON.stringify(jsonToTranslate)
          }
        ],
        temperature: 0.3,
        response_format: { type: "json_object" }
      })
    });

    if (!response.ok) {
      throw new Error(`OpenAI API returned ${response.status}`);
    }

    const data = await response.json();
    let translatedJson;
    
    try {
      // Try to parse the response as JSON
      const content = data.choices[0].message.content.trim();
      translatedJson = JSON.parse(content);
    } catch (e) {
      console.error('Failed to parse translation response:', e);
      return texts;
    }

    // Make sure we have a translations array
    if (!Array.isArray(translatedJson.translations) && !Array.isArray(translatedJson)) {
      console.error('Unexpected translation response format');
      return texts;
    }

    // The response might be in different formats, handle both
    const translations = Array.isArray(translatedJson.translations) 
      ? translatedJson.translations 
      : translatedJson;

    // Update cache with new translations
    if (!translationCache[targetLanguage]) {
      translationCache[targetLanguage] = {};
    }

    translations.forEach((item: { id: number; text: string }) => {
      const originalText = textsToTranslate[item.id];
      translationCache[targetLanguage][originalText] = item.text;
    });

    // Save cache asynchronously
    saveTranslationCache();

    // Return all texts, including those from cache
    return texts.map((text) => {
      if (!text) return text;
      return translationCache[targetLanguage]?.[text] || text;
    });
  } catch (error) {
    console.error('Batch translation error:', error);
    return texts; // Return original texts on error
  }
};

/**
 * Get the current language from AsyncStorage
 */
export const getCurrentLanguage = async (): Promise<string> => {
  try {
    const language = await AsyncStorage.getItem('userLanguage');
    return language || DEFAULT_LANGUAGE;
  } catch (error) {
    console.error('Failed to get current language:', error);
    return DEFAULT_LANGUAGE;
  }
};

/**
 * Set the current language in AsyncStorage
 */
export const setCurrentLanguage = async (language: string): Promise<void> => {
  try {
    await AsyncStorage.setItem('userLanguage', language);
  } catch (error) {
    console.error('Failed to set current language:', error);
  }
};

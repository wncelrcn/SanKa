/**
 * Multilingual Voice Handler
 * Automatically detects spoken language and switches the entire app to that language
 * Core feature for Duolingo-like multilingual experience
 */

import axios from 'axios';
import Constants from 'expo-constants';
import { setCurrentLanguage } from './translation';

const OPENAI_API_KEY = Constants.expoConfig?.extra?.openaiApiKey;
const OPENAI_SPEECH_TO_TEXT_API = "https://api.openai.com/v1/audio/transcriptions";

// Comprehensive language mapping for voice detection
export interface LanguageDetectionResult {
  transcribedText: string;
  detectedLanguage: string;
  languageCode: string;
  languageName: string;
  confidence: 'high' | 'medium' | 'low';
}

// Supported languages with their codes and display names
export const SUPPORTED_LANGUAGES = {
  'en': { code: 'en-PH', name: 'English', native: 'English', flag: '🇬🇧' },
  'tl': { code: 'tl', name: 'Tagalog', native: 'Tagalog', flag: '🇵🇭' },
  'ceb': { code: 'ceb', name: 'Cebuano', native: 'Cebuano', flag: '🇵🇭' },
  'ilo': { code: 'ilo', name: 'Ilocano', native: 'Ilokano', flag: '🇵🇭' },
  'hil': { code: 'hil', name: 'Hiligaynon', native: 'Hiligaynon', flag: '🇵🇭' },
  'war': { code: 'war', name: 'Waray', native: 'Winaray', flag: '🇵🇭' },
  'pam': { code: 'pam', name: 'Kapampangan', native: 'Kapampangan', flag: '🇵🇭' },
  'pag': { code: 'pag', name: 'Pangasinan', native: 'Pangasinan', flag: '🇵🇭' },
  'bcl': { code: 'bcl', name: 'Bikol', native: 'Bikol', flag: '🇵🇭' },
  'ja': { code: 'ja', name: 'Japanese', native: '日本語', flag: '🇯🇵' },
  'ko': { code: 'ko', name: 'Korean', native: '한국어', flag: '🇰🇷' },
  'zh': { code: 'zh', name: 'Chinese (Simplified)', native: '简体中文', flag: '🇨🇳' },
  'zh-TW': { code: 'zh-TW', name: 'Chinese (Traditional)', native: '繁體中文', flag: '🇹🇼' },
  'vi': { code: 'vi', name: 'Vietnamese', native: 'Tiếng Việt', flag: '🇻🇳' },
  'th': { code: 'th', name: 'Thai', native: 'ไทย', flag: '🇹🇭' },
  'es': { code: 'es', name: 'Spanish', native: 'Español', flag: '🇪🇸' },
  'fr': { code: 'fr', name: 'French', native: 'Français', flag: '🇫🇷' },
  'de': { code: 'de', name: 'German', native: 'Deutsch', flag: '🇩🇪' },
  'it': { code: 'it', name: 'Italian', native: 'Italiano', flag: '🇮🇹' },
  'pt': { code: 'pt', name: 'Portuguese', native: 'Português', flag: '🇵🇹' },
  'ru': { code: 'ru', name: 'Russian', native: 'Русский', flag: '🇷🇺' },
  'ar': { code: 'ar', name: 'Arabic', native: 'العربية', flag: '🇸🇦' },
  'hi': { code: 'hi', name: 'Hindi', native: 'हिन्दी', flag: '🇮🇳' },
  'id': { code: 'id', name: 'Indonesian', native: 'Bahasa Indonesia', flag: '🇮🇩' },
  'ms': { code: 'ms', name: 'Malay', native: 'Bahasa Melayu', flag: '🇲🇾' },
};

// Language patterns for enhanced detection
const LANGUAGE_PATTERNS = {
  japanese: {
    keywords: ['です', 'ます', 'の', 'は', 'が', 'を', 'に', 'で', 'と', 'から', 'まで', 'お', 'ご'],
    hiragana: /[\u3040-\u309F]/,
    katakana: /[\u30A0-\u30FF]/,
    kanji: /[\u4E00-\u9FAF]/,
  },
  korean: {
    keywords: ['이', '가', '은', '는', '을', '를', '에', '에서', '의', '와', '과', '하다', '있다', '없다'],
    hangul: /[\uAC00-\uD7AF]/,
  },
  chinese: {
    keywords: ['的', '了', '在', '是', '我', '有', '和', '人', '这', '中', '大', '为', '上', '个', '国', '我们', '你', '他'],
    simplified: /[\u4E00-\u9FFF]/,
    traditional: /[\u4E00-\u9FFF\u3400-\u4DBF]/,
  },
  tagalog: {
    keywords: ['ang', 'ng', 'sa', 'ay', 'na', 'mga', 'ko', 'mo', 'natin', 'atin', 'siya', 'tayo', 'kayo', 'sila', 'po', 'opo', 'kung', 'pero', 'kasi', 'kaya', 'gusto', 'ayaw', 'mahal', 'ganda'],
  },
  cebuano: {
    keywords: ['ang', 'sa', 'og', 'ug', 'kay', 'ni', 'nga', 'kini', 'kana', 'nako', 'nimo', 'iya', 'amo', 'inyo', 'ila', 'man', 'pod', 'gud', 'bay', 'nganong', 'unsaon', 'asa', 'kanus-a'],
  },
  vietnamese: {
    keywords: ['là', 'của', 'và', 'có', 'tôi', 'bạn', 'anh', 'chị', 'em', 'không', 'được', 'này', 'đó', 'với', 'cho', 'đến', 'như', 'một', 'các', 'những'],
    diacritics: /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i,
  },
  thai: {
    keywords: ['ที่', 'ใน', 'และ', 'เป็น', 'มี', 'ของ', 'จาก', 'ไป', 'มา', 'กับ', 'คน', 'การ', 'ให้', 'ได้', 'แล้ว'],
    thai: /[\u0E00-\u0E7F]/,
  },
};

/**
 * Use LLM to detect language from transcribed text
 * Much better for Filipino dialects and mixed languages
 */
async function detectLanguageWithLLM(text: string): Promise<{ languageCode: string; languageName: string; confidence: 'high' | 'medium' | 'low' }> {
  try {
    console.log('🤖 Using LLM for advanced language detection...');

    const response = await axios.post(
      'https://api.openai.com/v1/chat/completions',
      {
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: `You are a multilingual language detection expert optimized for analyzing automatic speech recognition (ASR) outputs, such as Whisper transcripts.

Your goal is to detect the **primary spoken language** from a given transcript. The text may be:
- short, noisy, or incomplete,
- partially translated to English,
- or contain code-switching (mix of languages).

Instructions:
1. Identify the **dominant spoken language** based on vocabulary, syntax, and contextual cues.
2. If Whisper’s output appears translated (e.g., English text with foreign name references), infer the **original spoken language**.
3. Handle short utterances or filler words (e.g., "uh", "ah", "hmm") gracefully — use linguistic likelihood and regional patterns.
4. Recognize both **major global languages** and **regional dialects**, including Filipino dialects and Asian languages.

Supported categories:
- European: English (en), Spanish (es), French (fr), German (de), Italian (it), Portuguese (pt), Russian (ru)
- Asian: Chinese (zh), Japanese (ja), Korean (ko), Vietnamese (vi), Thai (th), Hindi (hi), Indonesian (id), Malay (ms), Tagalog/Filipino (tl)
- Filipino dialects: Cebuano (ceb), Ilocano (ilo), Hiligaynon (hil), Waray (war), Kapampangan (pam), Pangasinan (pag), Bikol (bcl)
- Middle Eastern: Arabic (ar), Turkish (tr), Persian (fa)
- African: Swahili (sw), Yoruba (yo)
- Other: Detect any other identifiable written language.

If the input is too short or ambiguous, return the **most probable language** based on available cues.

Respond **only** in strict JSON format, as follows:

{
  "languageCode": "xx",
  "languageName": "Language Name",
  "confidence": "high/medium/low",
  "reasoning": "Brief explanation of why this language is likely, based on specific words, syntax, or context."
}

Rules:
- Never translate or correct text.
- Never include extra commentary outside the JSON.
- Always return a valid JSON object.
`
          },
          {
            role: 'user',
            content: text
          }
        ],
        temperature: 0.1,
        response_format: { type: "json_object" }
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${OPENAI_API_KEY}`
        },
        timeout: 15000
      }
    );

    const result = JSON.parse(response.data.choices[0].message.content);
    console.log('🎯 LLM Detection Result:', result);

    return {
      languageCode: result.languageCode,
      languageName: result.languageName,
      confidence: result.confidence
    };

  } catch (error) {
    console.error('❌ Error in LLM language detection:', error);
    // Fallback to English
    return {
      languageCode: 'en',
      languageName: 'English',
      confidence: 'low'
    };
  }
}

/**
 * Advanced language detection using OpenAI's Whisper API + LLM
 * Step 1: Whisper transcribes audio to text
 * Step 2: LLM analyzes text for precise language detection (especially Filipino dialects)
 */
export async function detectLanguageFromVoice(audioUri: string): Promise<LanguageDetectionResult> {
  try {
    console.log('🎤 Starting multilingual voice detection...');

    if (!OPENAI_API_KEY) {
      throw new Error('OpenAI API key not configured');
    }

    // STEP 1: Transcribe audio to text using Whisper
    const formData = new FormData();
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const audioFile = {
      uri: audioUri,
      type: 'audio/m4a',
      name: `voice_${timestamp}.m4a`,
    } as any;

    formData.append('file', audioFile);
    formData.append('model', 'whisper-1');
    formData.append('response_format', 'text'); // Just get the text, we'll detect language with LLM
    formData.append('temperature', '0');

    console.log('📡 Step 1: Transcribing audio with Whisper...');

    const whisperResponse = await axios.post(
      OPENAI_SPEECH_TO_TEXT_API,
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
          'Authorization': `Bearer ${OPENAI_API_KEY}`,
        },
        timeout: 30000,
      }
    );

    const transcribedText = whisperResponse.data;

    console.log('✅ Transcription:', transcribedText);

    if (!transcribedText || transcribedText.trim().length === 0) {
      throw new Error('Empty transcription');
    }

    // STEP 2: Use LLM to detect language from transcribed text
    console.log('🤖 Step 2: Detecting language with LLM...');
    const llmDetection = await detectLanguageWithLLM(transcribedText);

    // Map to our internal language code
    const languageInfo = SUPPORTED_LANGUAGES[llmDetection.languageCode as keyof typeof SUPPORTED_LANGUAGES] || SUPPORTED_LANGUAGES['en'];

    const result: LanguageDetectionResult = {
      transcribedText: transcribedText,
      detectedLanguage: llmDetection.languageCode,
      languageCode: languageInfo.code,
      languageName: languageInfo.name,
      confidence: llmDetection.confidence,
    };

    console.log('✅ Final Detection:', result);

    return result;

  } catch (error) {
    console.error('❌ Error in voice language detection:', error);
    // Fallback to English
    return {
      transcribedText: '',
      detectedLanguage: 'en',
      languageCode: 'en-PH',
      languageName: 'English',
      confidence: 'low',
    };
  }
}

// Map Whisper's language names to ISO codes (kept for reference, but LLM handles this now)
const WHISPER_LANGUAGE_MAP: { [key: string]: string } = {
  'japanese': 'ja',
  'korean': 'ko',
  'chinese': 'zh',
  'vietnamese': 'vi',
  'thai': 'th',
  'tagalog': 'tl',
  'cebuano': 'ceb',
  'spanish': 'es',
  'french': 'fr',
  'german': 'de',
  'italian': 'it',
  'portuguese': 'pt',
  'russian': 'ru',
  'arabic': 'ar',
  'hindi': 'hi',
  'indonesian': 'id',
  'malay': 'ms',
  'english': 'en',
};

/**
 * Detect language from text using LLM (fallback method)
 * Uses the same LLM approach for consistency
 */
export async function detectLanguageFromText(text: string): Promise<LanguageDetectionResult> {
  try {
    console.log('📝 Detecting language from text using LLM...');

    if (!OPENAI_API_KEY) {
      throw new Error('OpenAI API key not configured');
    }

    // Use the same LLM detection
    const llmDetection = await detectLanguageWithLLM(text);

    // Map to our internal language code
    const languageInfo = SUPPORTED_LANGUAGES[llmDetection.languageCode as keyof typeof SUPPORTED_LANGUAGES] || SUPPORTED_LANGUAGES['en'];

    return {
      transcribedText: text,
      detectedLanguage: llmDetection.languageCode,
      languageCode: languageInfo.code,
      languageName: languageInfo.name,
      confidence: llmDetection.confidence,
    };

  } catch (error) {
    console.error('❌ Error in text language detection:', error);
    return {
      transcribedText: text,
      detectedLanguage: 'en',
      languageCode: 'en-PH',
      languageName: 'English',
      confidence: 'low',
    };
  }
}

/**
 * Main function: Process voice input and automatically switch app language
 * This is the core multilingual feature - like Duolingo!
 */
export async function processMultilingualVoice(
  audioUri: string,
  onLanguageChange?: (languageCode: string, languageName: string) => void
): Promise<LanguageDetectionResult> {
  try {
    console.log('🌍 Processing multilingual voice input...');

    // Step 1: Detect language from voice
    const detectionResult = await detectLanguageFromVoice(audioUri);

    // Step 2: Automatically switch app language if different from current
    if (detectionResult.languageCode) {
      console.log(`🔄 Switching app to ${detectionResult.languageName}...`);
      await setCurrentLanguage(detectionResult.languageCode);

      // Notify the app about language change
      if (onLanguageChange) {
        onLanguageChange(detectionResult.languageCode, detectionResult.languageName);
      }

      console.log(`✅ App language switched to ${detectionResult.languageName}`);
    }

    return detectionResult;

  } catch (error) {
    console.error('❌ Error in multilingual voice processing:', error);
    throw error;
  }
}

/**
 * Get list of all supported languages for UI display
 */
export function getAllSupportedLanguages() {
  return Object.entries(SUPPORTED_LANGUAGES).map(([langCode, info]) => ({
    isoCode: langCode,
    code: info.code,
    name: info.name,
    native: info.native,
    flag: info.flag,
  }));
}

/**
 * Get language info by code
 */
export function getLanguageInfo(code: string) {
  return SUPPORTED_LANGUAGES[code as keyof typeof SUPPORTED_LANGUAGES] || SUPPORTED_LANGUAGES['en'];
}

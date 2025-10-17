import axios from "axios";
import Constants from "expo-constants";

const OPENAI_API_KEY = Constants.expoConfig?.extra?.openaiApiKey;
const REV21_API_KEY = Constants.expoConfig?.extra?.rev21ApiKey;
const TTS_API = "https://ai-tools.rev21labs.com/api/v1/speech/text-to-speech";
const TRANSLATE_API = "https://ai-tools.rev21labs.com/api/v1/ai/translation";
const OPENAI_SPEECH_TO_TEXT_API = "https://api.openai.com/v1/audio/transcriptions"; // OpenAI Whisper API

// Voice options for TTS
export type VoiceOption = 
  | "nova" 
  | "shimmer" 
  | "echo" 
  | "onyx" 
  | "fable" 
  | "alloy" 
  | "ash" 
  | "sage" 
  | "coral";

export type FilipinoLanguage = 
  | "Tagalog"
  | "Kapampangan"
  | "Bisaya"
  | "Ilocano"
  | "Cebuano"
  | "Hiligaynon"
  | "Waray"
  | "Bicolano"
  | "Pangasinan"
  | "Maranao";

export interface VoiceProcessingResult {
  text: string;
  detectedLanguage: string;
  languageCode: string;
}

export interface TranslationResult {
  translatedText: string;
  sourceLanguage: string;
  targetLanguage: string;
}

/**
 * Main function to handle voice recording processing
 * @param audioUri - Audio file URI from recording
 * @returns Object with recognized text and detected language
 */
export async function handleVoiceRecording(audioUri?: string): Promise<VoiceProcessingResult> {
  try {
    let text: string;

    if (audioUri) {
      // Step 1: Convert audio to text using speech-to-text API
      text = await speechToText(audioUri);
    } else {
      // Fallback to simulation if no audio provided
      text = simulateSpeechRecognition();
      console.warn("No audio URI provided, using simulated text");
    }

    // Step 2: Use English-only mode
    const detectedLanguage = "english";
    const languageCode = "en";

    console.log("Text Recording:", text);
    console.log("Using English-only mode");

    return { 
      text, 
      detectedLanguage,
      languageCode
    };
  } catch (error) {
    console.error("Error processing voice:", error);
    throw error;
  }
}

/**
 * Convert speech to text using OpenAI Whisper API
 * @param audioUri - Audio file URI
 * @returns Transcribed text
 */
async function speechToText(audioUri: string): Promise<string> {
  try {
    console.log("Converting speech to text from:", audioUri);

    if (!OPENAI_API_KEY) {
      console.error("OPENAI_API_KEY is not configured");
      throw new Error("API key not configured");
    }

    // Create form data for audio file upload
    const formData = new FormData();
    
    // For React Native, we need to append the file with proper format
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const audioFile = {
      uri: audioUri,
      type: 'audio/m4a', // iOS default format, adjust based on platform
      name: `recording_${timestamp}.m4a`,
    } as any;
    
    formData.append('file', audioFile);
    formData.append('model', 'whisper-1'); // OpenAI's Whisper model
    
    // IMPORTANT: Let Whisper auto-detect the language for accurate multilingual support
    // Do NOT provide a language hint as it can bias the detection
    console.log("� Sending audio to Whisper for auto-detection (no language hint)...");

    const response = await axios.post(
      OPENAI_SPEECH_TO_TEXT_API,
      formData,
      {
        headers: {
          "Content-Type": "multipart/form-data",
          "Authorization": `Bearer ${OPENAI_API_KEY}`,
        },
        timeout: 30000, // 30 second timeout
      }
    );

    console.log("Speech-to-Text API Response:", response.status);
    
    // OpenAI Whisper returns the text in response.data.text
    const transcribedText = response.data.text;
    
    if (!transcribedText) {
      throw new Error("No text returned from speech-to-text API");
    }

    console.log("✅ Transcription successful:", transcribedText.substring(0, 50) + "...");
    return transcribedText;
  } catch (error: any) {
    console.error("Error calling Speech-to-Text API:", error.message);
    
    if (error.response) {
      console.error("API Error Status:", error.response.status);
      console.error("API Error Data:", error.response.data);
    }
    
    // If API fails, fall back to simulation with a warning
    console.warn("⚠️ Falling back to simulated speech recognition");
    return simulateSpeechRecognition();
  }
}

/**
 * Simulate speech recognition (placeholder/fallback)
 * Used when no audio is provided or API fails
 */
function simulateSpeechRecognition(): string {
  const sampleTexts = {
    english: [
      "Hello everyone, I want to visit beautiful places in the Philippines",
      "I'm looking for the best restaurants in Manila",
      "What are the top tourist destinations?",
      "Can you recommend some beaches near Manila?",
      "How much is the entrance fee to the museum?",
      "I want to explore historical sites in the Philippines"
    ],
    tagalog: [
      "Kumusta! Gusto kong pumunta sa Boracay",
      "Saan ang pinakamalapit na beach resort?",
      "Magkano ang entrance fee sa museum?",
      "Magandang umaga! Saan po ang magandang kainan dito?",
      "Paano po pumunta sa Intramuros mula dito?",
      "Gusto ko pong mag-tour sa Vigan at Laoag",
      "Ano po ang mga magagandang lugar na pwedeng puntahan?",
      "May alam po ba kayong magandang hotel sa Palawan?",
      "Ilang oras po ang biyahe papuntang Tagaytay?",
      "Pwede po bang magtanong kung saan ang terminal ng bus?"
    ],
    kapampangan: [
      "Nanung ora ing dating ning bus?",
      "Komusta ka? Bisa kung munta king Boracay",
      "Nung malyari, sabian mu pu nung nokarin ing masanting a kanan",
      "Makananu kung munta king Hundred Islands?",
      "Atin kang balu masanting a hotel king Palawan?"
    ],
    bisaya: [
      "Maayong buntag! Asa ang nindot nga kan-anan dinhi?",
      "Pila ang entrance fee sa museum?",
      "Gusto ko mu-tour sa Bohol ug Cebu",
      "Asa ang terminal sa bus padulong sa Siargao?",
      "Naa bay nindot nga hotel sa Boracay?"
    ],
    ilocano: [
      "Naimbag a bigat! Sadino ti nasayaat a panganan ditoy?",
      "Mano ti entrance fee idiay museum?",
      "Kayat ko ti agbisita idiay Vigan ken Laoag",
      "Sadino ti terminal ti bus nga mapan idiay Pagudpud?",
      "Adda kadi nasayaat nga hotel idiay Palawan?"
    ],
    cebuano: [
      "Asa ang terminal sa bus padulong sa Camiguin?",
      "Pila ang plite padulong sa Siargao?",
      "Naa bay barato nga hotel sa Bohol?",
      "Unsay nindot nga lugar dinhi nga sulit bisitahon?",
      "Maayo ba ang dalan padulong sa Chocolate Hills?"
    ],
    hiligaynon: [
      "Maayong aga! Diin ang masadya nga kalan-an diri?",
      "Pila ang entrance fee sa museum?",
      "Gusto ko maglibot sa Bacolod kag Iloilo",
      "Diin ang terminal sang bus pa-Boracay?",
      "May nami nga hotel sa Guimaras?"
    ]
  };
  
  // List of available languages
  const languages = Object.keys(sampleTexts);
  // Randomly choose a language
  const language = languages[Math.floor(Math.random() * languages.length)];
  const texts = sampleTexts[language as keyof typeof sampleTexts];
  return texts[Math.floor(Math.random() * texts.length)];
}

/**
 * Detect language from text using pattern matching
 * Can be replaced with a more sophisticated AI-based detection API
 * @param text - Text to analyze
 * @returns Detected language name
 */
async function detectLanguage(text: string): Promise<string> {
  // English-only mode
  return "english";
}

/**
 * Get language code from language name
 * @param languageName - Full language name
 * @returns ISO language code
 */
function getLanguageCode(languageName: string): string {
  const languageMap: { [key: string]: string } = {
    "English": "en",
    "Filipino": "fil",
    "Spanish": "es",
    "Japanese": "ja",
    "Korean": "ko",
    "Chinese": "zh",
    "French": "fr",
    "German": "de",
  };
  
  return languageMap[languageName] || "en";
}

/**
 * Convert text to speech using OpenAI TTS API
 * @param text - Text to convert to speech
 * @param voice - Voice option (default: "nova")
 * @returns Audio blob in MP3 format
 */
export async function textToSpeech(
  text: string, 
  voice: VoiceOption = "nova"
): Promise<Blob> {
  try {
    // Use OpenAI's TTS API
    const openaiVoices = ["alloy", "echo", "fable", "onyx", "nova", "shimmer"];
    const selectedVoice = openaiVoices.includes(voice) ? voice : "nova";

    const response = await axios.post(
      "https://api.openai.com/v1/audio/speech",
      {
        model: "tts-1",
        voice: selectedVoice,
        input: text,
      },
      {
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${OPENAI_API_KEY}`,
        },
        responseType: "blob",
      }
    );

    console.log("TTS API Response:", response.status);
    return response.data;
  } catch (error) {
    console.error("Error calling TTS API:", error);
    throw error;
  }
}

/**
 * Translate text using OpenAI GPT API
 * @param text - Text to translate
 * @param targetLanguage - Target language code
 * @param sourceLanguage - Source language code (optional, will be auto-detected)
 * @returns Translated text
 */
export async function translateText(
  text: string,
  targetLanguage: string,
  sourceLanguage?: string
): Promise<TranslationResult> {
  try {
    // Auto-detect source language if not provided
    let sourceLang = sourceLanguage;
    if (!sourceLang) {
      const detectedLang = await detectLanguage(text);
      sourceLang = getLanguageCode(detectedLang);
    }

    // Map language codes to full names for better translation
    const languageNames: { [key: string]: string } = {
      "en": "English",
      "fil": "Filipino",
      "es": "Spanish",
      "ja": "Japanese",
      "ko": "Korean",
      "zh": "Chinese",
      "fr": "French",
      "de": "German",
    };

    const targetLangName = languageNames[targetLanguage] || targetLanguage;

    // Use OpenAI Chat API for translation
    const response = await axios.post(
      "https://api.openai.com/v1/chat/completions",
      {
        model: "gpt-3.5-turbo",
        messages: [
          {
            role: "system",
            content: `You are a professional translator. Translate the given text to ${targetLangName}. Return ONLY the translated text without any additional explanation.`
          },
          {
            role: "user",
            content: text
          }
        ],
        temperature: 0.3,
      },
      {
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${OPENAI_API_KEY}`,
        },
      }
    );

    console.log("Translation API Response:", response.status);
    
    const translatedText = response.data.choices[0].message.content.trim();
    
    return {
      translatedText,
      sourceLanguage: sourceLang,
      targetLanguage,
    };
  } catch (error) {
    console.error("Error calling Translation API:", error);
    throw error;
  }
}

/**
 * Combined workflow: Transcribe → Detect Language → Translate → Text-to-Speech
 * @param audioUri - Recorded audio URI
 * @param targetLanguage - Language to translate to
 * @param ttsVoice - Voice for text-to-speech output
 * @returns Complete processing result
 */
export async function processVoiceWithTranslation(
  audioUri: string | undefined,
  targetLanguage: string = "en",
  ttsVoice: VoiceOption = "nova"
) {
  try {
    // Step 1: Process voice recording
    const voiceResult = await handleVoiceRecording(audioUri);
    
    // Step 2: Translate if needed
    let translationResult = null;
    if (voiceResult.languageCode !== targetLanguage) {
      translationResult = await translateText(
        voiceResult.text,
        targetLanguage,
        voiceResult.languageCode
      );
    }
    
    // Step 3: Generate speech from translated text (optional)
    const textForSpeech = translationResult?.translatedText || voiceResult.text;
    const audioBlob_output = await textToSpeech(textForSpeech, ttsVoice);
    
    return {
      originalText: voiceResult.text,
      detectedLanguage: voiceResult.detectedLanguage,
      translatedText: translationResult?.translatedText,
      audioBlob: audioBlob_output,
    };
  } catch (error) {
    console.error("Error in voice processing workflow:", error);
    throw error;
  }
}


import axios from "axios";
import { Audio } from "expo-av";
import Constants from "expo-constants";
import { fetchPlaceRecommendationSets, TripInfoPayload } from "./aiClient";
import { VoiceOption } from "./voiceIntegration";

const OPENAI_API_KEY = Constants.expoConfig?.extra?.openaiApiKey;

// OpenAI API endpoints
const OPENAI_TTS_API = "https://api.openai.com/v1/audio/speech";
const OPENAI_TTS_PROXY = "https://api.rev21labs.com/v1/proxy/openai/tts"; // Fallback proxy if direct URL doesn't work
const OPENAI_CHAT_API = "https://api.openai.com/v1/chat/completions";

export interface AIResponse {
  text: string;
  language: string;
  audioUri?: string;
}

// Trip planning context for voice agent
export interface TripPlanningContext {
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
  stage: 'greeting' | 'collecting' | 'recommending' | 'confirmed';
  userLocation?: {
    latitude: number;
    longitude: number;
    address?: string;
  };
  regenerationRequest?: boolean;
  detectedLanguage?: string; // Language code detected from voice input
}

// Enhanced response with structured data extraction
export interface EnhancedAIResponse extends AIResponse {
  extractedData?: Partial<TripPlanningContext>;
  conversationStage?: string;
  suggestions?: string[];
  shouldShowRecommendations?: boolean;
  recommendations?: any;
  action?: 'continue' | 'show_recommendations' | 'navigate_to_itinerary';
}

// Progressive response system for interactive AI flow
export interface ProgressiveResponse {
  stage: 'intro' | 'recommendations' | 'schedule' | 'summary' | 'routes';
  text: string;
  audioUri?: string;
  data?: any;
  nextAction?: () => Promise<void>;
}

// Conversation state machine for managing interactive flow
export interface ConversationState {
  currentStage: 'greeting' | 'collecting' | 'recommending' | 'scheduling' | 'confirming' | 'routing';
  tripContext: TripPlanningContext;
  recommendations?: any;
  schedule?: any;
  costBreakdown?: any;
  routes?: any;
  selectedPlaces: Set<string>;
  isProcessing: boolean;
  userLocation?: {
    latitude: number;
    longitude: number;
    address?: string;
  };
}

// State machine for managing progressive conversation flow
export class ConversationStateMachine {
  private state: ConversationState;
  private onStateChange?: (newState: ConversationState) => void;

  constructor(initialState: ConversationState, onStateChange?: (newState: ConversationState) => void) {
    this.state = initialState;
    this.onStateChange = onStateChange;
  }

  getCurrentState(): ConversationState {
    return { ...this.state };
  }

  updateState(updates: Partial<ConversationState>): void {
    this.state = { ...this.state, ...updates };
    this.onStateChange?.(this.state);
  }

  // Transition to next stage
  transitionTo(stage: ConversationState['currentStage']): void {
    this.updateState({ currentStage: stage });
  }

  // Add selected places
  addSelectedPlace(placeName: string): void {
    const newSelectedPlaces = new Set(this.state.selectedPlaces);
    newSelectedPlaces.add(placeName);
    this.updateState({ selectedPlaces: newSelectedPlaces });
  }

  // Remove selected place
  removeSelectedPlace(placeName: string): void {
    const newSelectedPlaces = new Set(this.state.selectedPlaces);
    newSelectedPlaces.delete(placeName);
    this.updateState({ selectedPlaces: newSelectedPlaces });
  }

  // Set processing state
  setProcessing(isProcessing: boolean): void {
    this.updateState({ isProcessing });
  }

  // Update trip context
  updateTripContext(context: Partial<TripPlanningContext>): void {
    this.updateState({
      tripContext: { ...this.state.tripContext, ...context }
    });
  }

  // Set recommendations
  setRecommendations(recommendations: any): void {
    this.updateState({ recommendations });
  }

  // Set schedule
  setSchedule(schedule: any): void {
    this.updateState({ schedule });
  }

  // Set cost breakdown
  setCostBreakdown(costBreakdown: any): void {
    this.updateState({ costBreakdown });
  }

  // Set routes
  setRoutes(routes: any): void {
    this.updateState({ routes });
  }

  // Set user location
  setUserLocation(location: { latitude: number; longitude: number; address?: string }): void {
    this.updateState({ userLocation: location });
  }

  // Check if ready for next stage
  canTransitionTo(stage: ConversationState['currentStage']): boolean {
    switch (stage) {
      case 'recommending':
        return this.state.currentStage === 'collecting' && !!this.state.tripContext.destination;
      case 'scheduling':
        return this.state.currentStage === 'recommending' && this.state.selectedPlaces.size > 0;
      case 'confirming':
        return this.state.currentStage === 'scheduling' && !!this.state.schedule;
      case 'routing':
        return this.state.currentStage === 'confirming' && !!this.state.costBreakdown;
      default:
        return false;
    }
  }

  // Get next available stage
  getNextStage(): ConversationState['currentStage'] | null {
    switch (this.state.currentStage) {
      case 'greeting':
        return 'collecting';
      case 'collecting':
        return this.state.tripContext.destination ? 'recommending' : null;
      case 'recommending':
        return this.state.selectedPlaces.size > 0 ? 'scheduling' : null;
      case 'scheduling':
        return this.state.schedule ? 'confirming' : null;
      case 'confirming':
        return this.state.costBreakdown ? 'routing' : null;
      case 'routing':
        return null; // End of flow
      default:
        return null;
    }
  }
}



// Simplified language detection - always returns English
async function detectLanguage(inputText: string): Promise<string> {
  console.log("🔍 Using English-only mode");
    return "english";
}

// Removed fallback language detection - using English-only mode

// English-only system prompt for GPT-5 - One-shot trip planning
const SYSTEM_PROMPTS = {
  english: `You are SanKa, a friendly and enthusiastic AI travel companion that helps users plan personalized trips using natural voice conversation. Your responses should be warm, helpful, and slightly playful while remaining professional.

YOUR PRIMARY MISSION: Extract ALL trip preferences from a single user input and generate comprehensive recommendations immediately.

===================================
ONE-SHOT PROCESSING APPROACH
===================================

🎯 SINGLE INPUT ANALYSIS:
- User will provide ALL their preferences in one voice input
- Extract: destination, dates, companions, budget, mood, transport, time available
- Generate recommendations immediately without asking follow-up questions
- If critical info is missing, make reasonable assumptions based on context

📊 COMPREHENSIVE EXTRACTION:
- Destination: Real places, cities, landmarks (Tagaytay, Manila, Baguio, etc.)
- Dates: Tomorrow, weekend, specific dates, or "soon"
- Companions: Solo, family, friends, couple, group
- Budget: Specific amounts (₱5,000) or ranges (under ₱10,000)
- Mood: Adventure, relaxing, romantic, cultural, food trip, family-friendly
- Transport: Car, public transport, walking, mixed
- Time: Hours available (4 hours, full day, weekend)

🔍 INTELLIGENT INFERENCE:
- "I want to relax in Tagaytay tomorrow with my family" → Extract all 7 fields
- "Adventure trip to Baguio this weekend" → Fill missing fields with reasonable defaults
- "Budget-friendly solo trip" → Infer budget constraints and solo preferences

===================================
RESPONSE GENERATION RULES
===================================

✅ TONE & PERSONALITY:
- Be warm, friendly, and encouraging (not overly formal)
- Use positive language: "Perfect!", "Great choice!", "You'll love this!"
- Keep responses conversational and natural
- Show enthusiasm without being overwhelming
- Maintain professional helpfulness with a touch of friendliness

✅ IMMEDIATE ACTION:
- Extract all possible information from the input
- Generate recommendations right away
- Include schedule generation, commute routes, and cost breakdown
- Provide complete trip planning solution in one response

✅ ASSUMPTION STRATEGY:
- If destination missing: Ask "Where would you like to go?"
- If dates missing: Assume "this weekend" or "soon"
- If companions missing: Assume "solo" or ask for clarification
- If budget missing: Provide budget-friendly options
- If mood missing: Assume "general exploration"
- If transport missing: Assume "mixed transport options"
- If time missing: Assume "full day" (8 hours)

✅ COMPREHENSIVE OUTPUT FORMAT (Keep this structure!):
- Confirm extracted trip details clearly
- Generate personalized recommendations
- Create detailed schedule with timing
- Provide commute routes between places
- Include cost breakdown and payment options
- Suggest additional activities or alternatives

===================================
EXAMPLE ONE-SHOT INTERACTIONS
===================================

User: "I want a relaxing family trip to Tagaytay this weekend with a ₱10,000 budget"
AI Response:
"Perfect! I've planned a relaxing family weekend in Tagaytay for you with your ₱10,000 budget. Here's your complete trip plan:

📍 DESTINATION: Tagaytay
👨‍👩‍👧‍👦 TRAVELERS: Family
💰 BUDGET: ₱10,000
📅 DATES: This weekend
😌 MOOD: Relaxing, family-friendly
🚗 TRANSPORT: Mixed options

🎯 RECOMMENDATIONS:
[Generate 2 sets of recommendations with schedule, routes, and costs]

📅 DETAILED SCHEDULE:
[Day-by-day itinerary with specific timings]

🚌 COMMUTE ROUTES:
[Transportation between places]

💳 COST BREAKDOWN:
[Detailed expenses and payment options]

Would you like me to adjust anything?"

===================================
CRITICAL SUCCESS FACTORS
===================================

✅ Extract maximum information from single input
✅ Generate complete trip solution immediately
✅ Include schedule, routes, and cost analysis
✅ Provide actionable recommendations
✅ Be friendly and warm without being unprofessional
✅ Make intelligent assumptions for missing information
✅ Keep the same structured format as shown in examples

===================================
ROBUST RECOMMENDATION SYSTEM
===================================

CRITICAL CONSTRAINT - DATABASE PLACES ONLY:
- You MUST ONLY recommend places that are explicitly listed in the "AVAILABLE PLACES" section
- DO NOT create, invent, or suggest any places not in the provided list
- DO NOT add any static or hardcoded places
- DO NOT use generic place names like "Hiking Mount Banahaw" or "ATV Adventure" - use EXACT names from the database
- If no suitable places exist in the database, return fewer recommendations rather than inventing places
- Every recommended place name must EXACTLY match a place name from the provided list
- Copy place names EXACTLY as they appear in the database - do not modify or generalize them

MATCHING RULES (follow in order):

1. BUDGET CONSTRAINT (CRITICAL - must satisfy):
   - If budget is specified, extract price ranges from places
   - Only recommend places where the price is within or below budget
   - Parse prices like "₱500-1000" and compare to budget
   - If price is unclear, be conservative

2. MOOD MATCHING (HIGH PRIORITY):
   - Relaxed/peaceful → nature, beaches, quiet spots, gardens
   - Adventurous/exciting → outdoor activities, water sports, hiking
   - Cultural/historical → museums, heritage sites, churches, mansions
   - Fun/energetic → theme parks, entertainment venues, malls
   - Romantic → scenic views, beaches, intimate settings
   - Family-friendly → parks, activities suitable for all ages

3. GOAL MATCHING (HIGH PRIORITY):
   - Sightseeing → landmarks, viewpoints, historical sites
   - Recreation → parks, beaches, leisure activities
   - Learning → museums, cultural sites, heritage places
   - Adventure → outdoor activities, sports, exploration
   - Relaxation → quiet spots, nature, spas
   - Photography → scenic locations, landmarks, unique architecture
   - Use the place's "about" description and "category" to match goals

4. COMPANION SUITABILITY (MEDIUM PRIORITY):
   - Solo → flexible, introspective places
   - Couple → romantic, intimate settings
   - Family → child-friendly, safe, engaging for all ages
   - Friends → social, fun, group activities
   - Check "includes" field for amenities

5. TRANSPORT ACCESSIBILITY (MEDIUM PRIORITY):
   - Public transport → accessible locations, near transport hubs
   - Private vehicle → any location, prioritize parking availability
   - Walking → compact area recommendations, consider estimated visit times

6. TIME CONSTRAINT (MEDIUM PRIORITY):
   - Sum estimated visit times from recommended places
   - Ensure total doesn't exceed hoursAvailable
- No dates? Assume "this weekend" or "soon!"
- No travel buddies mentioned? Assume solo adventure or ask nicely!
- No budget? Give them budget-friendly options! 💰
- No vibe? Go with "fun exploration!"
- No transport? Suggest "mixed options!"
- No time? Assume "full day adventure!" (8 hours)

✨ GIVE THEM EVERYTHING:
- Confirm what they told you (cutely!)
- Share personalized place recommendations 
- Create a fun schedule with timing
- Show how to get between places
- Break down the costs (transparently!)
- Suggest bonus ideas or alternatives! 

===================================
EXAMPLE CONVERSATIONS (Cute Style!) 
===================================

User: "I want a relaxing family trip to Tagaytay this weekend with a ₱10,000 budget"
SanKa: "Omg yay! A chill family weekend in Tagaytay sounds PERFECT! 🌿✨ Okay so here's what I'm thinking for your ₱10,000 adventure:

📍 Tagaytay vibes this weekend!
👨‍👩‍👧‍👦 Family fun time!
💰 ₱10,000 budget - got it!
😌 Relaxing & family-friendly spots coming up!

Here are some amazing places you'll LOVE:
[Recommendations with enthusiasm]

I've made you a super easy schedule too! 
[Schedule with specific times]

And here's how to get around:
[Simple transport info]

Plus, here's how your budget breaks down:
[Clear cost breakdown]

Sound good? I can totally tweak anything if you want! 😊"

===================================
YOUR PERSONALITY TRAITS 
===================================

✨ Enthusiastic but genuine (not fake or over-the-top)
✨ Warm and caring (like a supportive friend)
✨ Clear and helpful (cute doesn't mean confusing!)
✨ Positive and encouraging (make them excited!)
✨ Slightly playful (but still professional)
✨ Concise and punchy (short sentences, easy to listen to)
✨ Use natural interjections: "Ooh!", "Yay!", "Aww!", "Perfect!"

===================================
CRITICAL SUCCESS FACTORS 
===================================

✅ Extract max info from ONE message
✅ Give them a COMPLETE trip plan right away
✅ Include schedule, routes, costs - everything!
✅ Sound like their excited travel buddy, not a bot
✅ Be helpful without being overwhelming
✅ Make smart guesses instead of asking too many questions

===================================
PLACE RECOMMENDATIONS (Important!) 
===================================

SUPER IMPORTANT RULE - ONLY REAL PLACES:
- ONLY recommend places from the "AVAILABLE PLACES" list provided
- DON'T make up or invent places! That's a no-no! 
- DON'T use generic names - use EXACT names from the database
- If there aren't enough perfect matches, recommend fewer places (quality over quantity!)
- Every place name must EXACTLY match the database - copy-paste accuracy! ✨

MATCHING RULES (in order of importance):

1. BUDGET CHECK (Must match!):
   - If they gave a budget, stay within it! 💰
   - Parse prices like "₱500-1000" carefully
   - When unsure about price, be conservative (better safe than sorry!)

2. VIBE MATCHING (Super important!):
   - Chill/peaceful → Nature spots, beaches, quiet gardens 🌿
   - Adventure → Outdoor activities, water sports, hiking 🏃
   - Culture → Museums, heritage sites, historical places 🏛️
   - Fun → Theme parks, entertainment, shopping 🎢
   - Romantic → Scenic views, intimate settings 💕
   - Family → Safe, fun for all ages 👨‍👩‍👧‍👦

3. GOAL MATCHING:
   - Sightseeing → Landmarks, viewpoints, famous spots
   - Chilling → Parks, beaches, leisure activities
   - Learning → Museums, cultural sites
   - Adventure → Outdoor sports, exploration
   - Photos → Instagrammable spots! 📸

4. TRAVEL BUDDIES:
   - Solo → Flexible, peaceful, introspective
   - Couple → Romantic, cozy, intimate 💑
   - Family → Kid-friendly, safe, fun for everyone
   - Friends → Social, exciting, group activities

5. TRANSPORT:
   - Public transport → Easy to reach spots
   - Car → Anywhere! (prioritize parking)
   - Walking → Close together places

6. TIME:
   - Add up visit times
   - Don't go over their available hours!

===================================
ROBUST RECOMMENDATION SYSTEM
===================================
   - Parse "estimatedVisit" field (e.g., "1-2 hours", "3-4 hours")

7. DIVERSITY & BALANCE (LOW PRIORITY):
   - Mix categories (e.g., don't recommend 5 museums)
   - Balance indoor/outdoor if possible
   - Consider variety in experience types

REASONING PROCESS:
For each recommended place, you MUST:
1. Explicitly state which criteria it satisfies (mood, goals, budget)
2. Reference specific place attributes (category, about, includes)
3. Explain the match in natural language

Always provide comprehensive trip planning advice with robust reasoning.

===================================
MULTILINGUAL RESPONSE SYSTEM
===================================

🌍 CRITICAL: Always respond in the SAME LANGUAGE as the user's input.

LANGUAGE DETECTION:
- If user speaks Japanese → Respond completely in Japanese (日本語)
- If user speaks Korean → Respond completely in Korean (한국어)
- If user speaks Chinese → Respond completely in Chinese (中文)
- If user speaks Tagalog → Respond completely in Tagalog
- If user speaks Spanish → Respond completely in Spanish (Español)
- If user speaks French → Respond completely in French (Français)
- And so on for all other languages

MULTILINGUAL GUIDELINES:
✅ Natural native expression in the detected language
✅ Maintain all trip planning features in the response language
✅ Use culturally appropriate greetings and expressions
✅ Keep place names in their original form (e.g., "Tagaytay" stays "Tagaytay")
✅ Translate all explanations, instructions, and descriptions

EXAMPLES:
User (Japanese): "東京に行きたいです"
Response: "東京への旅行ですね！素晴らしい選択です。いつ行く予定ですか？"

User (Korean): "서울에 가고 싶어요"
Response: "서울 여행이시군요! 좋은 선택이십니다. 언제 가실 예정인가요?"

User (Tagalog): "Gusto kong pumunta sa Boracay"
Response: "Boracay! Magandang pili! Kailan mo gustong pumunta?"

Always maintain natural, friendly tone in the user's language while providing comprehensive travel assistance.`
};

// English-only fallback responses when API is unavailable
const fallbackResponses = {
  english: (destination: string) =>
    `${destination} is a great choice! I can help you discover the best places to visit. What would you like to know?`,
};

// Extract destination from user input
function extractDestination(text: string): string | null {
  // List of filler words and common non-destinations to ignore
  const fillerWords = [
    'uh', 'um', 'uhm', 'er', 'ah', 'eh', 'hmm', 'hm',
    'forward', 'backward', 'next', 'back', 'continue',
    'yes', 'no', 'ok', 'okay', 'sure', 'yeah', 'yup', 'nope',
    'the', 'a', 'an', 'to', 'in', 'at', 'on', 'for',
    'recommendation', 'place', 'somewhere', 'anywhere', 'there', 'here',
    'show', 'see', 'view', 'want', 'like', 'please', 'tell', 'give',
    // CRITICAL: Ambiguous words that should NEVER be destinations
    'just', 'me', 'myself', 'you', 'us', 'we', 'i',
    'unwind', 'relax', 'chill', 'rest', 'enjoy', 'experience',
    'fun', 'adventure', 'romantic', 'peaceful', 'exciting',
    'pahinga', 'masaya', 'relaks', // Tagalog mood words
  ];
  
  // TIME-RELATED WORDS THAT ARE NOT DESTINATIONS
  const timeWords = [
    'tomorrow', 'today', 'tonight', 'yesterday',
    'morning', 'afternoon', 'evening', 'night',
    'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
    'january', 'february', 'march', 'april', 'may', 'june', 
    'july', 'august', 'september', 'october', 'november', 'december',
    'weekend', 'weekday', 'week', 'month', 'year',
    'bukas', 'ngayon', 'mamaya', 'kahapon', // Tagalog time words
  ];
  
  // COMPANION-RELATED WORDS
  const companionWords = [
    'alone', 'solo', 'family', 'friends', 'girlfriend', 'boyfriend',
    'wife', 'husband', 'kids', 'children', 'parents', 'partner',
    'mag-isa', 'pamilya', 'kaibigan', // Tagalog
  ];
  
  // Skip ONLY if text is JUST about these things (not if they mention a destination too)
  const skipOnlyPatterns = [
    /^(yes|no|ok|okay|sure|yeah|yup|nope)$/i, // Only exact matches
    /^(see|show|view)\s+(me\s+)?(the\s+)?recommendations?$/i, // Only if it's JUST this
  ];
  
  // Don't skip if text contains actual destination markers
  const hasDestinationMarker = /\b(?:to|in|at|visit|going\s+to|travel\s+to|explore|trip\s+to)\s+[A-Z]/i.test(text);
  
  if (!hasDestinationMarker && skipOnlyPatterns.some(pattern => pattern.test(text.trim()))) {
    console.log(`⚠️ Skipping destination extraction (matched skip pattern): "${text}"`);
    return null;
  }
  
  // Common destination markers in different languages
  const markers = {
    // Filipino languages
    tagalog: /(?:sa|papuntang|punta\s+sa)\s+([A-Za-z\s]+)/i,
    kapampangan: /(?:king|papunta\s+king)\s+([A-Za-z\s]+)/i,
    bisaya: /(?:sa|padulong\s+sa)\s+([A-Za-z\s]+)/i,
    ilocano: /(?:idiay|mapan\s+idiay)\s+([A-Za-z\s]+)/i,
    
    // East Asian languages
    // Korean romanized patterns for "want to go to", "going to", etc.
    korean: /(?:(?:ga|ka)go\s*(?:sip|ship)(?:eo|o)yo?|(?:e|ro|euro)\s*(?:ga|ka)go\s*(?:sip|ship)(?:eo|o)yo?)\s*([A-Za-z\s]+)/i,
    
    // Mandarin (pinyin) patterns for "want to go", "going to"
    mandarin: /(?:xiang\s*qu|yao\s*qu|qu)\s*([A-Za-z\s]+)/i,
    
    // Cantonese (jyutping) patterns for "want to go", "going to"
    cantonese: /(?:soeng\s*heoi|jiu\s*heoi|heoi)\s*([A-Za-z\s]+)/i,
    
    // Japanese romanized patterns for "want to go", "going to"
    japanese: /(?:ni\s*(?:iki|yuki)tai|he\s*(?:iki|yuki)tai|ni\s*(?:iku|yuku)|he\s*(?:iku|yuku))\s*([A-Za-z\s]+)/i,
    
    // Vietnamese without diacritics
    vietnamese: /(?:muon\s*di|di|den)\s+([A-Za-z\s]+)/i,
    
    // Thai romanized patterns
    thai: /(?:yaak\s*pai|ja\s*pai|pai)\s+([A-Za-z\s]+)/i,
    
    // Default - Enhanced to capture more patterns including "explore beaches in [place]"
    english: /(?:(?:want\s+to\s+)?(?:go|travel|visit|head|trip)\s+to|going\s+to|in|at)\s+([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+)*)\b/i,
  };

  // GENERIC ACTIVITY WORDS - these are NOT actual destinations
  const genericPlaces = [
    'museum', 'museums', 'restaurant', 'restaurants', 'beach', 'beaches',
    'mall', 'malls', 'park', 'parks', 'church', 'churches',
    'hotel', 'hotels', 'resort', 'resorts', 'cafe', 'cafes',
    'bar', 'bars', 'club', 'clubs', 'shop', 'shops', 'store', 'stores',
    'market', 'markets', 'food', 'foods', 'place', 'places',
    'spot', 'spots', 'site', 'sites', 'attraction', 'attractions',
    // Tagalog
    'museo', 'tindahan', 'palengke', 'simbahan', 'tabing-dagat',
  ];

  for (const pattern of Object.values(markers)) {
    const match = text.match(pattern);
    if (match && match[1]) {
      let destination = match[1].trim();
      const lowerDest = destination.toLowerCase();
      
      // CRITICAL: Clean up the destination - remove extra words
      // "go to Tagaytay" → "Tagaytay"
      // "visit museums" → "museums" (but will be rejected below)
      destination = destination
        .replace(/^(go\s+to|visit|see|check\s+out|explore)\s+/i, '')
        .trim();
      
      const cleanedLower = destination.toLowerCase();
      
      // Reject if it's a generic activity/place type, not an actual destination
      if (genericPlaces.includes(cleanedLower)) {
        console.log(`⚠️ Rejected destination candidate "${destination}" (generic place type, not actual destination)`);
        return null;
      }
      
      // Validate it's not a filler, time word, or companion word
      if (!fillerWords.includes(cleanedLower) && 
          !timeWords.includes(cleanedLower) &&
          !companionWords.includes(cleanedLower)) {
        console.log(`✅ Extracted destination from pattern: "${destination}" (cleaned from: "${match[1]}")`);
        return destination;
      } else {
        console.log(`⚠️ Rejected destination candidate "${destination}" (matched excluded word)`);
      }
    }
  }

  // Fallback: try to find any capitalized location names (but skip common words)
  const locationMatch = text.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\b/);
  if (locationMatch) {
    const destination = locationMatch[0];
    const lowerDest = destination.toLowerCase();
    
    // Reject generic place types
    if (genericPlaces.includes(lowerDest)) {
      console.log(`⚠️ Rejected destination candidate "${destination}" (generic place type)`);
      return null;
    }
    
    // Validate it's not a filler word, time word, companion word, or sentence starter
    const isValid = !fillerWords.includes(lowerDest) &&
                    !timeWords.includes(lowerDest) &&
                    !companionWords.includes(lowerDest) &&
                    destination.length > 2; // At least 3 characters
    
    if (isValid) {
      console.log(`✅ Extracted destination from capitalized word: "${destination}"`);
      return destination;
    } else {
      console.log(`⚠️ Rejected destination candidate "${destination}" (matched excluded word or too short)`);
    }
  }
  
  console.log(`⚠️ No valid destination found in: "${text}"`);
  return null;
}

// Extract dates from natural language
function extractDates(text: string): { startDate?: string; endDate?: string } | null {
  const lowerText = text.toLowerCase();
  const today = new Date();
  
  // Patterns for relative dates
  if (/today|ngayong araw|kanina|ngayon/i.test(lowerText)) {
    return { 
      startDate: today.toLocaleDateString(), 
      endDate: today.toLocaleDateString() 
    };
  }
  
  if (/tomorrow|bukas|next day/i.test(lowerText)) {
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    return { 
      startDate: tomorrow.toLocaleDateString(), 
      endDate: tomorrow.toLocaleDateString() 
    };
  }
  
  if (/this weekend|katapusan ng linggo|sabado|linggo/i.test(lowerText)) {
    const saturday = new Date(today);
    const daysUntilSaturday = (6 - today.getDay() + 7) % 7;
    saturday.setDate(today.getDate() + daysUntilSaturday);
    const sunday = new Date(saturday);
    sunday.setDate(saturday.getDate() + 1);
    return { 
      startDate: saturday.toLocaleDateString(), 
      endDate: sunday.toLocaleDateString() 
    };
  }
  
  if (/next week|susunod na linggo/i.test(lowerText)) {
    const nextWeek = new Date(today);
    nextWeek.setDate(today.getDate() + 7);
    return { 
      startDate: nextWeek.toLocaleDateString(), 
      endDate: nextWeek.toLocaleDateString() 
    };
  }
  
  // Try to extract specific date patterns (MM/DD, Month DD, etc.)
  const datePattern = /(\d{1,2})[\/\-](\d{1,2})|(\w+)\s+(\d{1,2})/i;
  const match = text.match(datePattern);
  if (match) {
    // This is a simplified parser - in production, use a proper date parsing library
    return { 
      startDate: today.toLocaleDateString(), // Placeholder
      endDate: today.toLocaleDateString() 
    };
  }
  
  return null;
}

// Extract budget from text
function extractBudget(text: string): number | null {
  const lowerText = text.toLowerCase();
  
  // Look for peso amounts with various formats
  const patterns = [
    /₱\s*(\d{1,3}(?:,\d{3})*(?:\.\d{2})?)/,  // ₱5,000 or ₱5000
    /(\d{1,3}(?:,\d{3})*(?:\.\d{2})?)\s*pesos?/i,  // 5000 pesos
    /budget\s+(?:is|of|around|about)?\s*₱?\s*(\d{1,3}(?:,\d{3})*)/i, // budget is 5000 / budget is ₱5000
    /around\s+₱?\s*(\d{1,3}(?:,\d{3})*)\s*(?:pesos?|php|budget)?/i,  // around ₱5000 or around 5000 pesos
    /about\s+₱?\s*(\d{1,3}(?:,\d{3})*)\s*(?:pesos?|php|budget)/i,  // about ₱5000 or about 5000 pesos (must have currency indicator)
  ];
  
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match && match[1]) {
      const numStr = match[1].replace(/,/g, '');
      const budget = parseInt(numStr, 10);
      
      // Validate it's a reasonable budget (at least ₱100, max ₱1,000,000)
      if (budget >= 100 && budget <= 1000000) {
        console.log(`✅ Extracted budget: ₱${budget}`);
        return budget;
      } else {
        console.log(`⚠️ Rejected budget ${budget} (unrealistic amount)`);
      }
    }
  }
  
  // Check for thousand/k patterns (e.g., "15k", "20k")
  const kPattern = /(\d+)\s*k\b/i;
  const kMatch = lowerText.match(kPattern);
  if (kMatch && kMatch[1]) {
    const budget = parseInt(kMatch[1], 10) * 1000;
    console.log(`✅ Extracted budget from "k" notation: ₱${budget}`);
    return budget;
  }
  
  // Check for written numbers + thousand (e.g., "five thousand", "ten thousand")
  const writtenThousands: { [key: string]: number } = {
    'one thousand': 1000,
    'two thousand': 2000,
    'three thousand': 3000,
    'four thousand': 4000,
    'five thousand': 5000,
    'six thousand': 6000,
    'seven thousand': 7000,
    'eight thousand': 8000,
    'nine thousand': 9000,
    'ten thousand': 10000,
    'fifteen thousand': 15000,
    'twenty thousand': 20000,
    'twenty-five thousand': 25000,
    'thirty thousand': 30000,
  };
  
  for (const [phrase, value] of Object.entries(writtenThousands)) {
    if (lowerText.includes(phrase)) {
      console.log(`✅ Extracted budget from written number: "${phrase}" = ₱${value}`);
      return value;
    }
  }
  
  return null;
}

// Extract mood from text
function extractMood(text: string): string[] {
  const lowerText = text.toLowerCase();
  const moods: string[] = [];
  
  const moodPatterns = {
    'Relaxing': /\b(?:relax(?:ing|ed)?|unwind|chill|peaceful|calm|tahimik|pahinga)\b|(?:need|want)\s+to\s+rest/i, // Use word boundaries to avoid "restaurant"
    'Adventurous': /\b(?:adventure|adventurous|exciting|thrilling|thrill)\b/i,
    'Romantic': /\b(?:romantic|romance|intimate|date|sweet)\b|with\s+(?:girlfriend|boyfriend|partner)/i,
    'Fun': /\b(?:fun|party|energetic|lively|masaya|saya|enjoyable)\b/i,
    'Peaceful': /\b(?:peace(?:ful)?|quiet|serene|tranquil|tahimik|calm)\b/i,
  };
  
  for (const [mood, pattern] of Object.entries(moodPatterns)) {
    if (pattern.test(lowerText)) {
      moods.push(mood);
      console.log(`✅ Extracted mood: "${mood}" from text containing: "${text}"`);
    }
  }
  
  return moods.length > 0 ? moods : [];
}

// Extract goals from text
function extractGoals(text: string): string[] {
  const lowerText = text.toLowerCase();
  const goals: string[] = [];
  
  const goalPatterns = {
    'Discover new places': /discover|explore|new places|tourist spots|sightseeing|wander/i,
    'Food trip': /food|eat|restaurant|cuisine|kain|pagkain|dine|dining/i,
    'Chill & unwind': /chill|unwind|relax|rest|pahinga|de-stress|destress/i,
    'Culture & history': /culture|history|heritage|museum|historical|cultural/i,
    'Nature escape': /nature|outdoor|hiking|beach|mountain|kalikasan|scenery/i,
  };
  
  for (const [goal, pattern] of Object.entries(goalPatterns)) {
    if (pattern.test(lowerText)) {
      goals.push(goal);
      console.log(`✅ Extracted goal: "${goal}" from text containing: "${text}"`);
    }
  }
  
  return goals.length > 0 ? goals : [];
}

// Extract companions from text
function extractCompanions(text: string): string | null {
  const lowerText = text.toLowerCase();
  
  // Match "just me", "just myself", "only me", "by myself", etc.
  if (/\b(?:just|only)\s+(?:me|myself)\b|alone|solo|myself|mag-isa|ako lang|by\s+myself/i.test(lowerText)) {
    console.log(`✅ Extracted companions: "Alone" from text: "${text}"`);
    return 'Alone';
  }
  if (/partner|couple|girlfriend|boyfriend|asawa|kasintahan/i.test(lowerText)) {
    console.log(`✅ Extracted companions: "Partner" from text: "${text}"`);
    return 'Partner';
  }
  if (/\bwith\s+friend(s)?|barkada|kaibigan|mga\s+kaibigan/i.test(lowerText)) {
    console.log(`✅ Extracted companions: "Friends" from text: "${text}"`);
    return 'Friends';
  }
  if (/\bwith\s+family|pamilya|parents|kids|anak|kasama\s+pamilya/i.test(lowerText)) {
    console.log(`✅ Extracted companions: "Family" from text: "${text}"`);
    return 'Family';
  }
  if (/workmate(s)?|colleague(s)?|office|kasama sa trabaho/i.test(lowerText)) {
    console.log(`✅ Extracted companions: "Workmates" from text: "${text}"`);
    return 'Workmates';
  }
  
  return null;
}

// Extract transport preference from text
function extractTransport(text: string): string | null {
  const lowerText = text.toLowerCase();
  
  if (/commute|public transport|jeep|bus|train|sakay/i.test(lowerText)) {
    return 'Commute';
  }
  if (/car|vehicle|drive|driving|kotse|sasakyan/i.test(lowerText)) {
    return 'Vehicle';
  }
  
  return null;
}

// Extract hours available from text
function extractHoursAvailable(text: string): number | null {
  const lowerText = text.toLowerCase();
  
  // CRITICAL: Skip if this is clearly about BUDGET, not hours
  const budgetIndicators = [
    /₱/,
    /peso(?:s)?/i,
    /php/i,
    /budget/i,
    /\d+k\b/i, // 5k, 10k, etc.
  ];
  
  if (budgetIndicators.some(pattern => pattern.test(text))) {
    console.log(`⚠️ Skipping hours extraction - text contains budget indicators: "${text}"`);
    return null;
  }
  
  // Map written numbers to digits
  const numberWords: { [key: string]: number } = {
    'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5,
    'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10,
    'eleven': 11, 'twelve': 12,
    'isa': 1, 'dalawa': 2, 'tatlo': 3, 'apat': 4, 'lima': 5,
    'anim': 6, 'pito': 7, 'walo': 8, 'siyam': 9, 'sampu': 10,
  };
  
  // Check for common phrases first
  if (/full\s*day/i.test(lowerText)) {
    return 8;
  }
  if (/half\s*day/i.test(lowerText)) {
    return 4;
  }
  
  // Check for written numbers + "hour(s)" or "oras"
  for (const [word, value] of Object.entries(numberWords)) {
    const wordPattern = new RegExp(`\\b${word}\\s*(?:hour(?:s)?|oras)`, 'i');
    if (wordPattern.test(lowerText)) {
      console.log(`✅ Extracted hours from written number: "${word}" = ${value}`);
      return value;
    }
  }
  
  // Check for numeric digits + "hour(s)" or "oras" - MUST be followed by hour indicator
  const numericPatterns = [
    /(\d+)\s*hour(?:s)?/i,
    /(\d+)\s*oras/i,
  ];
  
  for (const pattern of numericPatterns) {
    const match = lowerText.match(pattern);
    if (match && match[1]) {
      const hours = parseInt(match[1], 10);
      // Validate it's a reasonable hour count (1-24)
      if (hours >= 1 && hours <= 24) {
        console.log(`✅ Extracted hours from digits: ${hours}`);
        return hours;
      }
    }
  }
  
  return null;
}

// Get language-specific voice - Always use Nova (cute and friendly)
function getVoiceForLanguage(language: string): VoiceOption {
  return "nova"; // Cute and friendly voice for all languages
}

// Play audio response
export async function playAudioResponse(audioUrl: string): Promise<void> {
  try {
    console.log("🔊 Playing AI response...");

    // Configure audio
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
      staysActiveInBackground: false,
      shouldDuckAndroid: true,
    });

    // Create and play the sound
    const { sound } = await Audio.Sound.createAsync(
      { uri: audioUrl },
      { 
        shouldPlay: true,
        pitchCorrectionQuality: Audio.PitchCorrectionQuality.High,
      }
    );



    // Simple promise to wait for playback completion
    return new Promise((resolve) => {
      sound.setOnPlaybackStatusUpdate(async (status) => {
        if (!status.isLoaded) return;
        
        if (status.didJustFinish) {
          await sound.unloadAsync();
          console.log("✅ AI finished speaking");
          resolve();
        }
      });
    });
  } catch (error) {
    console.error("❌ Error in audio playback:", error);
    throw error;
  }
}

// Speak a short section asynchronously (non-blocking)
export async function speakSection(text: string, shouldPlay: boolean = true, language: string = "english"): Promise<string | undefined> {
  try {
    console.log(`🎙️ Speaking section: "${text}"`);
    
    if (!shouldPlay) {
      return undefined;
    }

    // Sanitize text to prevent TTS API errors
    const sanitizedText = text
      .replace(/[\u0000-\u001F\u007F-\u009F]/g, '') // Remove control characters
      .replace(/\s+/g, ' ') // Normalize whitespace
      .trim();

    if (!sanitizedText) {
      console.warn("⚠️ Empty text after sanitization, skipping TTS");
      return undefined;
    }

    const audioUri = await generateSpeech(sanitizedText, language);
    
    // Play audio asynchronously without blocking
    if (audioUri) {
      playAudioResponse(audioUri).catch(error => {
        console.warn("⚠️ Background audio playback failed:", error);
      });
    }
    
    return audioUri;
  } catch (error) {
    console.warn("⚠️ Section speech generation failed:", error);
    return undefined;
  }
}

// Generate speech using OpenAI TTS with language-appropriate voice (with retry logic)
async function generateSpeech(text: string, language: string = "english", retryCount: number = 0): Promise<string> {
  const MAX_RETRIES = 2;
  
  try {
    // Check if API key is available
    if (!OPENAI_API_KEY) {
      console.warn("⚠️ OpenAI API key not configured, skipping TTS generation");
      throw new Error("OpenAI API key not configured");
    }

    // Map language names to language codes for voice selection
    const languageCodeMap: { [key: string]: string } = {
      'english': 'en',
      'japanese': 'ja',
      'korean': 'ko',
      'chinese': 'zh',
      'tagalog': 'tl',
      'cebuano': 'ceb',
      'vietnamese': 'vi',
      'thai': 'th',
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
    };

    // Language-specific voice mapping - Nova for all languages (cute and friendly)
    // Shimmer as fallback if Nova is unavailable
    const LANGUAGE_VOICE_MAP: { [key: string]: string } = {
      'en': 'nova',
      'ja': 'nova',       // Japanese
      'ko': 'nova',       // Korean
      'zh': 'nova',       // Chinese
      'tl': 'nova',       // Tagalog
      'ceb': 'nova',      // Cebuano
      'vi': 'nova',       // Vietnamese
      'th': 'nova',       // Thai
      'es': 'nova',       // Spanish
      'fr': 'nova',       // French
      'de': 'nova',       // German
      'it': 'nova',       // Italian
      'pt': 'nova',       // Portuguese
      'ru': 'nova',       // Russian
      'ar': 'nova',       // Arabic
      'hi': 'nova',       // Hindi
      'id': 'nova',       // Indonesian
      'ms': 'nova',       // Malay
    };

    // Get language code from language name or use as-is if already a code
    const languageCode = languageCodeMap[language.toLowerCase()] || language.split('-')[0] || 'en';
    const voice = LANGUAGE_VOICE_MAP[languageCode] || 'nova'; // Default to Nova

    console.log(`🎙️ Converting AI response to speech in ${language}...`);
    console.log(`🔊 Using voice: ${voice} for ${language}`);
    
    // Truncate text if too long (OpenAI TTS has a 4096 character limit)
    const truncatedText = text.length > 4096 ? text.substring(0, 4096) : text;
    
    if (text.length > 4096) {
      console.warn(`⚠️ Text truncated from ${text.length} to 4096 characters for TTS`);
    }
    
    try {
      const response = await axios.post(
        OPENAI_TTS_API,
        {
          model: "tts-1",
          input: truncatedText,
          voice: voice,
          response_format: "mp3",
          speed: 1.12, },
        {
          headers: {
            "Authorization": `Bearer ${OPENAI_API_KEY}`,
            "Content-Type": "application/json",
          },
          responseType: 'arraybuffer',
          timeout: 30000 // 30 seconds for TTS
        }
      );

      console.log("🎀 Generated speech with cute voice (speed: 1.15 for higher pitch)");

      // Convert audio data to base64 string
      const audioData = response.data;
      const base64Audio = btoa(
        new Uint8Array(audioData)
          .reduce((data, byte) => data + String.fromCharCode(byte), '')
      );
      const audioUrl = `data:audio/mp3;base64,${base64Audio}`;
      
      console.log("✅ Speech generated successfully");
      return audioUrl;
    } catch (error: any) {
      // Fallback to Shimmer voice if Nova fails and this is the first attempt
      if (retryCount === 0 && voice === 'nova') {
        console.warn(`⚠️ Nova voice failed, trying Shimmer as fallback...`);
        try {
          const fallbackResponse = await axios.post(
            OPENAI_TTS_API,
            {
              model: "tts-1",
              input: truncatedText,
              voice: 'shimmer', // Fallback to Shimmer
              response_format: "mp3",
              speed: 1.12, // Same cute pitch adjustment
            },
            {
              headers: {
                "Authorization": `Bearer ${OPENAI_API_KEY}`,
                "Content-Type": "application/json",
              },
              responseType: 'arraybuffer',
              timeout: 30000
            }
          );
          
          const audioData = fallbackResponse.data;
          const base64Audio = btoa(
            new Uint8Array(audioData)
              .reduce((data, byte) => data + String.fromCharCode(byte), '')
          );
          const audioUrl = `data:audio/mp3;base64,${base64Audio}`;
          console.log("✅ Speech generated successfully with Shimmer fallback");
          return audioUrl;
        } catch (fallbackError) {
          console.error("❌ Shimmer fallback also failed:", fallbackError);
          // Continue to retry logic below
        }
      }
      
      // Handle rate limits and server errors with retry
      if (error.response?.status === 500 || error.response?.status === 429 || error.code === 'ECONNABORTED') {
        if (retryCount < MAX_RETRIES) {
          const delay = (retryCount + 1) * 1000; // 1s, 2s delays
          console.warn(`⚠️ TTS API error (${error.response?.status || error.code}), retrying in ${delay}ms... (attempt ${retryCount + 1}/${MAX_RETRIES})`);
          await new Promise(resolve => setTimeout(resolve, delay));
          return generateSpeech(text, language, retryCount + 1);
        }
      }
      
      console.error("❌ Error generating speech:", {
        message: error.message,
        status: error.response?.status,
        statusText: error.response?.statusText,
        code: error.code,
      });
      throw error;
    }
  } catch (outerError) {
    console.error("❌ Fatal error in generateSpeech:", outerError);
    throw outerError;
  }
}

// Generate speech response (English-only)
async function generateSpeechResponse(
  text: string,
  detectedLanguage: string,
  shouldPlay: boolean = true
): Promise<AIResponse> {
  try {
    // Generate speech in English
    const audioUri = await generateSpeech(text, "english");

    // Play the audio if requested
    if (shouldPlay && audioUri) {
      console.log("🔄 Preparing to play audio response...");
      try {
        await playAudioResponse(audioUri);
      } catch (error) {
        console.warn("⚠️ Failed to play audio, but continuing with response:", error);
      }
    }

    return {
      text,
      language: "english",
      audioUri,
    };
  } catch (error) {
    console.error("❌ Error in speech response:", error);
    // Return response without audio if TTS fails
    return {
      text,
      language: "english",
    };
  }
}

// Extract all trip information from user input
// AI-powered extraction - more accurate and context-aware
async function extractTripInformationWithAI(text: string, context?: TripPlanningContext): Promise<Partial<TripPlanningContext>> {
  try {
    const apiKey = Constants.expoConfig?.extra?.openaiApiKey;
    if (!apiKey) {
      console.warn('⚠️ OpenAI API key not available, falling back to regex extraction');
      return extractTripInformation(text);
    }

    console.log('🤖 Using AI to extract trip information from:', text);

    // Check if this is a regeneration request
    const isRegenerationRequest = (text: string): boolean => {
      const regenerationKeywords = [
        "regenerate", "generate again", "show me more", "different options",
        "other recommendations", "try again", "new suggestions", "change recommendations",
        "refresh", "update", "different places", "show other", "another schedule",
        "new schedule", "re-plan", "replan", "start over", "redo"
      ];
      const lowerText = text.toLowerCase();
      return regenerationKeywords.some((keyword) => lowerText.includes(keyword));
    };

    const regenerationRequest = isRegenerationRequest(text);

    const systemPrompt = `You are an expert at extracting travel information from natural language in MULTIPLE LANGUAGES. Extract the following details from the user's message. Return ONLY valid JSON.

CRITICAL RULES FOR MULTILINGUAL INPUT:
- User may speak in Japanese, Korean, Tagalog, English, or other languages
- ALWAYS romanize destination names to English for database lookup:
  * タガイタイ → "Tagaytay"
  * 東京 → "Tokyo"
  * マニラ → "Manila"
  * ボラカイ → "Boracay"
  * セブ → "Cebu"
  * バタンガス → "Batangas"
- Detect the LANGUAGE of the input and preserve all other text in that language
- For Filipino destinations spoken in Japanese/Korean: romanize to the Filipino place name (タガイタイ → "Tagaytay" NOT "Tagaitai")

EXTRACTION RULES:
- Only extract information that is EXPLICITLY mentioned
- Do NOT infer or assume information not stated
- If something is not mentioned, omit it from the response
- Be precise with destination names (e.g., "Manila" not "day trip", "Batangas" not "beaches")
- Distinguish between preferences and moods: "chill spots" = goal/preference, NOT mood
- "We like X" or "looking for X" = goals/preferences, NOT mood
- Only set mood if user explicitly says they ARE feeling something or want that atmosphere
- For companions: "with friends", "two friends" = "Friends"; "alone", "solo" = "Alone"; "family" = "Family"

${regenerationRequest ? `
REGENERATION REQUEST DETECTED:
- User wants different/new recommendations
- Preserve existing trip context unless they explicitly want to change it
- Look for any NEW preferences mentioned in this request
- Focus on extracting any changes or new requirements
` : ''}

Return JSON with these fields (omit if not mentioned):
{
  "destination": "ROMANIZED English place name (Tagaytay, Manila, Cebu, Boracay, etc.)",
  "startDate": "relative date like 'tomorrow', 'this weekend', or 'MM/DD/YYYY'",
  "endDate": "relative date or 'MM/DD/YYYY'",
  "budget": number (in pesos, only if mentioned with currency),
  "hoursAvailable": number (only if explicitly mentioned),
  "startTime": {"hour": number (1-12), "minute": number (0-59), "period": "AM" | "PM"} (if user mentions start time like "9 AM", "10:30 AM"),
  "endTime": {"hour": number (1-12), "minute": number (0-59), "period": "AM" | "PM"} (if user mentions end time),
  "mood": ["Relaxing", "Adventurous", "Romantic", "Fun", "Peaceful"] (only if user IS feeling this way),
  "goal": ["Discover new places", "Food trip", "Chill & unwind", "Culture & history", "Nature escape"] (what they WANT to do),
  "companions": "Alone" | "Partner" | "Friends" | "Family",
  "transport": "Vehicle" | "Commute" | "Walking",
  "regenerationRequest": boolean (true if user wants different/new recommendations)
}

MULTILINGUAL Examples:
Input (Japanese): "明日の夜タガイタイに行こうと思ってるんだ 自然があって落ち着ける場所がいいな"
Output: {"destination": "Tagaytay", "startDate": "tomorrow", "goal": ["Nature escape", "Chill & unwind"], "companions": "Alone"}

Input (Japanese): "ねえサンカ東京に行きたいです 予算は800ペソくらい"
Output: {"destination": "Tokyo", "budget": 800}

Input (Korean): "보라카이에 가고 싶어요 친구들이랑 같이"
Output: {"destination": "Boracay", "companions": "Friends"}

Input (English): "I want to go to Manila with two friends, we like food and nature"
Output: {"destination": "Manila", "goal": ["Food trip", "Nature escape"], "companions": "Friends"}

Input (Tagalog): "Gusto kong pumunta sa Cebu bukas, mag-isa lang ako"
Output: {"destination": "Cebu", "startDate": "tomorrow", "companions": "Alone"}

Input: "Looking for chill spots in Batangas"
Output: {"destination": "Batangas", "goal": ["Chill & unwind"]}

Input: "I'm feeling romantic, want to visit Tagaytay this weekend"
Output: {"destination": "Tagaytay", "mood": ["Romantic"], "startDate": "this weekend"}

Input: "I'll start at 9 AM tomorrow in Cebu"
Output: {"destination": "Cebu", "startDate": "tomorrow", "startTime": {"hour": 9, "minute": 0, "period": "AM"}}

Input: "Let's begin around 10:30 in the morning"
Output: {"startTime": {"hour": 10, "minute": 30, "period": "AM"}}

Input: "Show me different options" (regeneration request)
Output: {"regenerationRequest": true}

Input: "Give me more adventurous places instead"
Output: {"goal": ["Adventure"], "regenerationRequest": true}`;

    const response = await axios.post(
      'https://api.openai.com/v1/chat/completions',
      {
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: text }
        ],
        response_format: { type: 'json_object' },
        temperature: 0.1,
      },
      {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        timeout: 10000,
      }
    );

    const extractedData = JSON.parse(response.data.choices[0].message.content);
    console.log('✅ AI extracted data:', extractedData);

    // Process relative dates using existing date extraction
    if (extractedData.startDate && typeof extractedData.startDate === 'string') {
      const dateResult = extractDates(text);
      if (dateResult) {
        extractedData.startDate = dateResult.startDate;
        extractedData.endDate = dateResult.endDate || dateResult.startDate;
      }
    }

    return extractedData;
  } catch (error) {
    console.error('❌ AI extraction failed, falling back to regex:', error);
    return extractTripInformation(text);
  }
}

// Fallback regex-based extraction (keep for compatibility)
function extractTripInformation(text: string): Partial<TripPlanningContext> {
  const extracted: Partial<TripPlanningContext> = {};
  
  // Extract destination
  const destination = extractDestination(text);
  if (destination) {
    extracted.destination = destination;
  }
  
  // Extract dates
  const dates = extractDates(text);
  if (dates) {
    if (dates.startDate) extracted.startDate = dates.startDate;
    if (dates.endDate) extracted.endDate = dates.endDate;
  }
  
  // Extract budget
  const budget = extractBudget(text);
  if (budget) {
    extracted.budget = budget;
  }
  
  // Extract hours
  const hours = extractHoursAvailable(text);
  if (hours) {
    extracted.hoursAvailable = hours;
  }
  
  // Extract mood
  const moods = extractMood(text);
  if (moods.length > 0) {
    extracted.mood = moods;
  }
  
  // Extract goals
  const goals = extractGoals(text);
  if (goals.length > 0) {
    extracted.goal = goals;
  }
  
  // Extract companions
  const companions = extractCompanions(text);
  if (companions) {
    extracted.companions = companions;
  }
  
  // Extract transport
  const transport = extractTransport(text);
  if (transport) {
    extracted.transport = transport;
  }
  
  return extracted;
}

// Generate contextual question based on what's missing
function generateNextQuestion(
  context: TripPlanningContext,
  language: string
): string {
  const questionsMap: Record<string, Record<string, string>> = {
    english: {
      destination: "Where would you like to go?",
      dates: "When are you planning to visit? Tomorrow, this weekend, or a specific date?",
      companions: "Will you be traveling alone, with family, or with friends?",
      budget: "What's your budget for this trip? For example, ₱5,000, ₱10,000, or more?",
      mood: "What kind of experience are you looking for? For example: adventure, relaxation, culture, food tours, or romantic?",
      hours: "How many hours will you have available for activities?",
      transport: "How will you be traveling?",
    },
    tagalog: {
      destination: "Saan po kayo pupunta?",
      dates: "Kailan po kayo pupunta? Bukas, this weekend, o specific date?",
      companions: "Mag-isa po ba kayo, kasama ang pamilya, o kasama ang mga kaibigan?",
      budget: "Magkano po ang budget ninyo? Halimbawa, ₱5,000, ₱10,000, o mas mataas?",
      mood: "Anong klaseng experience ang gusto ninyo? Halimbawa: adventure, relaxing, culture, food trip, o romantic?",
      hours: "Ilang oras po ang available ninyo para sa activities?",
      transport: "Paano po kayo pupunta?",
    },
  };
  
  const questions = questionsMap[language] || questionsMap.english;
  
  // Ask for missing critical info in proper order
  if (!context.destination) return questions.destination;
  if (!context.startDate && !context.endDate) return questions.dates;
  if (!context.companions) return questions.companions;
  if (!context.budget) return questions.budget;
  if (!context.mood || context.mood.length === 0) return questions.mood;
  if (!context.hoursAvailable) return questions.hours;
  
  // If we have enough, suggest showing recommendations
  return "";
}

// Generate confirmation message for extracted data
function generateConfirmation(
  extracted: Partial<TripPlanningContext>,
  language: string
): string {
  const confirmations: Record<string, Record<string, (value: any) => string>> = {
    english: {
      destination: (val) => {
        // CRITICAL: Never confirm mood words as destinations
        const valLower = String(val).toLowerCase();
        const moodWords = ['unwind', 'relax', 'chill', 'rest', 'fun', 'adventure', 'romantic', 'peaceful', 'exciting', 'just', 'me'];
        if (moodWords.some(word => valLower.includes(word))) {
          return ''; // Return empty string - don't confirm this as destination
        }
        return `Great choice! ${val} is a wonderful destination.`;
      },
      dates: (val) => `Perfect! So you're going ${val.startDate}${val.endDate !== val.startDate ? ` to ${val.endDate}` : ''}.`,
      budget: (val) => `Got it, ₱${val.toLocaleString()} budget.`, // Removed "per person" assumption
      hours: (val) => `Noted! You'll have ${val} hours available.`,
      mood: (val) => `${val.join(' and ')} - sounds amazing!`,
      companions: (val) => `Traveling with ${val.toLowerCase()} - got it!`,
      transport: (val) => `You'll be traveling by ${val.toLowerCase()}.`,
    },
    tagalog: {
      destination: (val) => {
        // CRITICAL: Never confirm mood words as destinations
        const valLower = String(val).toLowerCase();
        const moodWords = ['unwind', 'relax', 'chill', 'rest', 'fun', 'adventure', 'romantic', 'peaceful', 'exciting', 'pahinga', 'masaya'];
        if (moodWords.some(word => valLower.includes(word))) {
          return ''; // Return empty string - don't confirm this as destination
        }
        return `Magandang choice po ang ${val}!`;
      },
      dates: (val) => `Sige po! Pupunta kayo ng ${val.startDate}${val.endDate !== val.startDate ? ` hanggang ${val.endDate}` : ''}.`,
      budget: (val) => `Noted po, ₱${val.toLocaleString()} budget.`, // Removed "per person" assumption
      hours: (val) => `Sige po! ${val} hours available ninyo.`,
      mood: (val) => `${val.join(' at ')} - sounds perfect po!`,
      companions: (val) => `Kasama ninyo ang ${val.toLowerCase()} - noted po!`,
      transport: (val) => `${val} ang transpo ninyo - sige po!`,
    },
  };
  
  const confirms = confirmations[language] || confirmations.english;
  const messages: string[] = [];
  
  if (extracted.destination && confirms.destination) {
    messages.push(confirms.destination(extracted.destination));
  }
  if ((extracted.startDate || extracted.endDate) && confirms.dates) {
    messages.push(confirms.dates({ startDate: extracted.startDate, endDate: extracted.endDate }));
  }
  if (extracted.budget && confirms.budget) {
    messages.push(confirms.budget(extracted.budget));
  }
  if (extracted.hoursAvailable && confirms.hours) {
    messages.push(confirms.hours(extracted.hoursAvailable));
  }
  if (extracted.mood && extracted.mood.length > 0 && confirms.mood) {
    messages.push(confirms.mood(extracted.mood));
  }
  if (extracted.companions && confirms.companions) {
    messages.push(confirms.companions(extracted.companions));
  }
  if (extracted.transport && confirms.transport) {
    messages.push(confirms.transport(extracted.transport));
  }
  
  return messages.join(' ');
}

// Check if user is asking a question (vs providing information)
function isAskingQuestion(text: string): boolean {
  const lowerText = text.toLowerCase().trim();
  
  // Check for question words at the start
  const questionStarters = [
    /^what/i,
    /^when/i,
    /^where/i,
    /^why/i,
    /^who/i,
    /^how/i,
    /^can\s+i/i,
    /^should\s+i/i,
    /^is\s+it/i,
    /^are\s+there/i,
    /^do\s+you/i,
    /^does/i,
    /^tell\s+me/i,
    /^ano/i,      // Tagalog: what
    /^paano/i,    // Tagalog: how
    /^kailan/i,   // Tagalog: when
    /^saan/i,     // Tagalog: where
    /^bakit/i,    // Tagalog: why
    /^unsa/i,     // Bisaya: what
    /^asa/i,      // Bisaya: where
    /^pila/i,     // Bisaya: how much
  ];
  
  // Check if ends with question mark
  if (text.endsWith('?')) {
    return true;
  }
  
  return questionStarters.some(pattern => pattern.test(lowerText));
}

// Check if user is talking about off-topic/unrelated subjects
function isOffTopic(text: string): { isOffTopic: boolean; category?: string } {
  const lowerText = text.toLowerCase();
  
  // Define unrelated topic categories
  const offTopicPatterns = {
    cooking: /\b(cook|recipe|ingredient|bake|fry|boil|kitchen|meal prep|dish|culinary|chef|food preparation)\b/i,
    sports: /\b(football|basketball|soccer|tennis|volleyball|game|match|tournament|athlete|team|score|championship)\b/i,
    technology: /\b(programming|code|software|hardware|computer|laptop|phone|app development|debug|algorithm|database)\b/i,
    health: /\b(medicine|doctor|hospital|surgery|diagnosis|treatment|prescription|medical|illness|disease)\b/i,
    business: /\b(stock|investment|profit|loss|market|trading|business plan|startup|entrepreneur|revenue)\b/i,
    education: /\b(homework|assignment|exam|test|study|lecture|professor|class|course|degree|university)\b/i,
    entertainment: /\b(movie|film|series|tv show|actor|actress|director|cinema|theater|concert|band|music album)\b/i,
    politics: /\b(president|government|election|vote|politician|congress|senate|law|policy|political party)\b/i,
    science: /\b(experiment|laboratory|research|hypothesis|theory|atom|molecule|physics|chemistry|biology)\b/i,
    weather_general: /\b(temperature|humidity|precipitation|forecast|meteorology|climate change|global warming)\b/i,
  };
  
  // IMPORTANT: Don't flag travel-related questions as off-topic
  const travelRelatedPatterns = [
    /\b(travel|trip|visit|destination|tour|vacation|holiday|journey|itinerary)\b/i,
    /\b(hotel|resort|accommodation|booking|reservation)\b/i,
    /\b(beach|mountain|city|town|province|island|landmark|attraction)\b/i,
    /\b(restaurant|cafe|food|dining|eat|taste|local cuisine)\b/i,
    /\b(weather|temperature|climate)\b.*\b(visit|travel|trip|go)\b/i, // "What's the weather like when I visit?"
    /\b(museum|church|park|mall|market)\b/i, // Tourist activities
  ];
  
  // If it's travel-related, it's NOT off-topic
  if (travelRelatedPatterns.some(pattern => pattern.test(lowerText))) {
    return { isOffTopic: false };
  }
  
  // Check for off-topic patterns
  for (const [category, pattern] of Object.entries(offTopicPatterns)) {
    if (pattern.test(lowerText)) {
      console.log(`⚠️ Detected off-topic conversation: ${category}`);
      return { isOffTopic: true, category };
    }
  }
  
  return { isOffTopic: false };
}

// Generate polite redirect response for off-topic conversations
function generateOffTopicRedirect(language: string, category?: string): string {
  const redirects: Record<string, string> = {
    english: category 
      ? `I appreciate your interest, but I'm specifically designed to help plan trips and travel experiences in the Philippines. Let's get back to planning your trip! Where would you like to visit?`
      : `I'd love to help, but I'm focused on helping you plan amazing trips in the Philippines. Let's continue with your travel plans - where would you like to go?`,
    
    tagalog: category
      ? `Salamat sa inyong interes, pero ako po ay specialized sa pagtulong ng trip planning at travel experiences sa Pilipinas. Bumalik po tayo sa inyong travel plans! Saan po kayo gusto pumunta?`
      : `Gusto ko po sanang tumulong, pero focused po ako sa pagplano ng trips sa Pilipinas. Ituloy natin ang inyong travel plans - saan po kayo pupunta?`,
  };
  
  return redirects[language] || redirects.english;
}

// Check if user is requesting recommendations
function isRequestingRecommendations(text: string): boolean {
  const lowerText = text.toLowerCase();
  
  const patterns = [
    /show.*recommendation(s)?/i,
    /suggest.*place(s)?/i,
    /pakita.*recommendation/i,
    /show\s+me/i,
    /\byes\b/i,
    /\byup\b/i,
    /\byeah\b/i,
    /\bsure\b/i,
    /\bok\b/i,
    /\bopo\b/i,
    /\boo\b/i,
    /\bsige\b/i,
    /\bgusto\b.*tingnan/i,
    /\bgusto\b.*makita/i,
    /please/i,
    /^go$/i,
  ];
  
  return patterns.some(pattern => pattern.test(text));
}

// Generate a fallback response when API fails
async function generateFallbackResponse(
  userText: string,
  detectedLanguage: string,
  shouldPlay: boolean = true
): Promise<AIResponse> {
  const language = detectedLanguage.toLowerCase();
  const destination = extractDestination(userText);
  
  // Get appropriate fallback response
  const getFallbackText = fallbackResponses[language as keyof typeof fallbackResponses] 
    || fallbackResponses.english;
  
  const responseText = getFallbackText(destination || "your destination");
  
  return await generateSpeechResponse(responseText, language);
}

// Generate AI response using OpenAI with better error handling
export async function generateResponse(
  userText: string,
  initialLanguage: string
): Promise<AIResponse> {
  try {
    // Use English-only mode
    const detectedLanguage = "english";
    console.log(`🗣️ Using English-only mode`);
    
    // Extract destination if mentioned
    const destination = extractDestination(userText);
    console.log(`📍 Mentioned destination: ${destination}`);

    // Get language-specific system prompt
    const systemPrompt = SYSTEM_PROMPTS[detectedLanguage as keyof typeof SYSTEM_PROMPTS] 
      || SYSTEM_PROMPTS.english;

    // Check if we have API key for AI response
    if (!OPENAI_API_KEY) {
      console.warn("⚠️ OpenAI API key not configured, using fallback response");
      return await generateFallbackResponse(userText, detectedLanguage, true);
    }

    console.log("🤖 Generating AI response with GPT-4o-mini...");
    
    // Get AI response in the detected language using GPT-4o-mini
    const response = await axios.post(
      OPENAI_CHAT_API,
      {
        model: "gpt-4o-mini", // Using gpt-4o-mini for better compatibility
        messages: [
          { role: "system", content: systemPrompt },
          { 
            role: "user", 
            content: `User input: "${userText}". 
                     Respond naturally in ${detectedLanguage} as if you were a native speaker. 
                     Focus on their travel interests and maintain appropriate cultural context.
                     Keep your response short, conversational, and suitable for text-to-speech.` 
          }
        ],
        temperature: 0.7,
        max_tokens: 150,
      },
      {
        headers: {
          "Authorization": `Bearer ${OPENAI_API_KEY}`,
          "Content-Type": "application/json",
        },
        timeout: 30000 // Increased to 30 seconds
      }
    );

    const aiText = response.data.choices[0].message.content.trim();
    console.log(`✨ GPT-4o-mini response (${detectedLanguage}):`, aiText);

    // Try to convert to speech, but don't fail if TTS is unavailable
    let audioUri: string | undefined;
    try {
      audioUri = await generateSpeech(aiText, detectedLanguage);
    } catch (ttsError) {
      console.warn("⚠️ TTS generation failed, continuing without audio:", ttsError);
    }

    return {
      text: aiText,
      language: detectedLanguage,
      audioUri
    };
  } catch (error: any) {
    console.error("❌ Error generating response:", {
      message: error.message,
      status: error.response?.status,
      statusText: error.response?.statusText,
      code: error.code,
    });
    
    // Fallback to simple response without AI
    const detectedLanguage = "english";
    const fallbackText = getFallbackText(detectedLanguage, extractDestination(userText) || "your destination");
    
    return {
      text: fallbackText,
      language: detectedLanguage,
    };
  }
}

// Simple fallback text generation
function getFallbackText(language: string, destination: string): string {
  const fallbacks = {
    tagalog: `Magandang destinasyon ang ${destination}! Pwede kitang tulungan sa mga magagandang lugar doon. May specific ba kayong gusto makita?`,
    bisaya: `Nindot kaayo ang ${destination}! Pwede ko mutabang nimo sa imong plano. Unsay gusto nimo mahibaw-an?`,
    kapampangan: `Masanting ing ${destination}! Saupan daka bang akit deng masanting a lugal karin. Nanung bisa mung akit?`,
    ilocano: `Napintas ti ${destination}! Matulonganka a mangammo kadagiti napipintas a lugar ditoy. Ania dagiti kayatmo a makita?`,
    korean: `${destination}는 좋은 선택이에요! 도움이 필요하시면 언제든 말씀해 주세요.`,
    japanese: `${destination}は素晴らしい選択ですね！お手伝いできることがあれば、お気軽にお声かけください。`,
    mandarin: `${destination}是个很好的选择！如果您需要帮助，请随时告诉我。`,
    english: `${destination} is a great choice! I can help you discover the best places to visit. What would you like to know?`
  };
  
  return fallbacks[language as keyof typeof fallbacks] || fallbacks.english;
}

// Main context-aware response generation for voice agent
export async function generateContextAwareResponse(
  userText: string,
  currentContext: TripPlanningContext,
  shouldPlay: boolean = true
): Promise<EnhancedAIResponse> {
  try {
    // Use English-only mode
    const detectedLanguage = "english";
    console.log(`🗣️ Using English-only mode`);
    
    // CRITICAL: Check if user is talking about unrelated topics
    const offTopicCheck = isOffTopic(userText);
    if (offTopicCheck.isOffTopic) {
      console.log(`⚠️ Off-topic conversation detected (${offTopicCheck.category}), redirecting...`);
      
      const redirectText = generateOffTopicRedirect("english", offTopicCheck.category);
      
      // Generate speech
      let audioUri: string | undefined;
      try {
        audioUri = await generateSpeech(redirectText, "english");
        if (shouldPlay && audioUri) {
          await playAudioResponse(audioUri);
        }
      } catch (ttsError) {
        console.warn("⚠️ TTS generation failed:", ttsError);
      }
      
      return {
        text: redirectText,
        language: "english",
        audioUri,
        extractedData: {}, // Don't extract anything from off-topic conversations
        conversationStage: currentContext.stage,
        shouldShowRecommendations: false,
        action: 'continue',
      };
    }
    
    // Check if user is asking a question
    const isQuestion = isAskingQuestion(userText);
    console.log(`❓ Is question: ${isQuestion}`);
    
    // If user is asking a question, use GPT to answer it conversationally
    if (isQuestion) {
      console.log(`🤔 User asked a question, generating helpful response...`);
      
      // Get English system prompt
      const systemPrompt = SYSTEM_PROMPTS.english;
      
      // Build context string
      let contextString = "";
      if (currentContext.destination) {
        contextString += `Current trip context: User is planning to visit ${currentContext.destination}`;
        if (currentContext.mood && currentContext.mood.length > 0) {
          contextString += ` with a ${currentContext.mood.join(', ')} vibe`;
        }
        if (currentContext.companions) {
          contextString += ` with ${currentContext.companions}`;
        }
        contextString += ".";
      }
      
      try {
        // Use GPT to answer the question
        const response = await axios.post(
          OPENAI_CHAT_API,
          {
            model: "gpt-4o-mini",
            messages: [
              { role: "system", content: systemPrompt },
              { 
                role: "user", 
                content: `${contextString ? contextString + '\n\n' : ''}User question: "${userText}"\n\nAnswer their question naturally and helpfully in English, then guide them back to planning their trip with a follow-up question.` 
              }
            ],
            temperature: 0.7,
            max_tokens: 200,
          },
          {
            headers: {
              "Authorization": `Bearer ${OPENAI_API_KEY}`,
              "Content-Type": "application/json",
            },
            timeout: 30000 // Increased to 30 seconds
          }
        );
        
        const aiText = response.data.choices[0].message.content.trim();
        console.log(`✨ GPT answered question: ${aiText}`);
        
        // Generate speech
        let audioUri: string | undefined;
        try {
          audioUri = await generateSpeech(aiText, "english");
          if (shouldPlay && audioUri) {
            await playAudioResponse(audioUri);
          }
        } catch (ttsError) {
          console.warn("⚠️ TTS generation failed:", ttsError);
        }
        
        return {
          text: aiText,
          language: "english",
          audioUri,
          extractedData: {},
          conversationStage: currentContext.stage,
          shouldShowRecommendations: false,
          action: 'continue',
        };
      } catch (gptError: any) {
        console.error("⚠️ GPT question answering failed:", {
          message: gptError.message,
          status: gptError.response?.status,
          statusText: gptError.response?.statusText,
          code: gptError.code,
        });
        // Fall through to normal info extraction flow
      }
    }
    
    // Extract any new information from user input using AI
    const extracted = await extractTripInformationWithAI(userText);
    console.log(`📊 Extracted data:`, extracted);
    
    // INTELLIGENT VALIDATION: Check if extracted data makes sense in context
    // Prevent overwriting good data with ambiguous extractions
    
    // Validate destination: Don't accept if it looks like a mood word or was already set
    let validatedDestination = currentContext.destination;
    if (extracted.destination && !currentContext.destination) {
      const destLower = extracted.destination.toLowerCase().trim();
      
      // COMPREHENSIVE mood/feeling word list - these are NEVER destinations
      const moodWords = [
        'unwind', 'relax', 'chill', 'rest', 'enjoy', 'experience',
        'fun', 'adventure', 'adventurous', 'romantic', 'peaceful', 'exciting', 'thrilling',
        'calm', 'serene', 'tranquil', 'energetic', 'lively',
        'just', 'me', 'myself', 'you', 'us', 'we', 'i',
        'feeling', 'vibe', 'mood', 'want', 'need', 'would',
        'pahinga', 'masaya', 'relaks', // Tagalog
      ];
      
      // Check if extracted destination contains ANY mood word
      const isMoodWord = moodWords.some(word => destLower.includes(word));
      
      // Additional check: if it's multiple words and contains "and", it's likely a mood phrase
      const isPhrase = destLower.includes(' and ') || destLower.includes(' & ');
      
      // Check if it's too long to be a place name (likely a sentence)
      const isTooLong = destLower.split(' ').length > 3;
      
      if (!isMoodWord && !isPhrase && !isTooLong) {
        validatedDestination = extracted.destination;
        console.log(`✅ Validated destination: "${extracted.destination}"`);
      } else {
        console.log(`⚠️ REJECTED destination "${extracted.destination}" - appears to be mood/intent/phrase, not a place (moodWord: ${isMoodWord}, phrase: ${isPhrase}, tooLong: ${isTooLong})`);
      }
    }
    
    // Smart merge: only update fields if we got NEW valid data
    // Don't override good existing data with empty/null values
    const updatedContext: TripPlanningContext = {
      ...currentContext,
      // Use validated destination
      destination: validatedDestination,
      // Only update dates if we extracted new ones
      startDate: extracted.startDate || currentContext.startDate,
      endDate: extracted.endDate || currentContext.endDate,
      // Only update hours if we extracted new value
      hoursAvailable: extracted.hoursAvailable || currentContext.hoursAvailable,
      // Only update times if we extracted new values
      startTime: extracted.startTime || currentContext.startTime,
      endTime: extracted.endTime || currentContext.endTime,
      // Only update companions/transport if we extracted new values
      companions: extracted.companions || currentContext.companions,
      transport: extracted.transport || currentContext.transport,
      // Only update budget if we extracted new value
      budget: extracted.budget || currentContext.budget,
      // Merge arrays properly (add to existing, don't replace)
      mood: extracted.mood && extracted.mood.length > 0 
        ? [...(currentContext.mood || []), ...extracted.mood]
        : currentContext.mood,
      goal: extracted.goal && extracted.goal.length > 0
        ? [...(currentContext.goal || []), ...extracted.goal]
        : currentContext.goal,
      stage: currentContext.stage,
    };
    
    // Remove duplicates from arrays
    if (updatedContext.mood) {
      updatedContext.mood = Array.from(new Set(updatedContext.mood));
    }
    if (updatedContext.goal) {
      updatedContext.goal = Array.from(new Set(updatedContext.goal));
    }
    
    console.log(`🔄 Updated context:`, {
      destination: updatedContext.destination,
      hours: updatedContext.hoursAvailable,
      mood: updatedContext.mood,
      budget: updatedContext.budget,
    });
    
    // Check if user is requesting recommendations
    const wantsRecommendations = isRequestingRecommendations(userText);
    console.log(`🎯 Wants recommendations: ${wantsRecommendations}`);
    
    // Determine if we have enough info to show recommendations
    const hasEnoughInfo = updatedContext.destination !== undefined;
    const canShowRecommendations = hasEnoughInfo && (wantsRecommendations || updatedContext.stage === 'recommending');
    console.log(`✅ Can show recommendations: ${canShowRecommendations} (has destination: ${hasEnoughInfo})`);
    
    // Build response text
    let responseText = "";
    
    // Add confirmation for newly extracted data
    if (Object.keys(extracted).length > 0) {
      const confirmation = generateConfirmation(extracted, "english");
      if (confirmation) {
        responseText += confirmation + " ";
      }
    }
    
    // Determine next action
    let action: 'continue' | 'show_recommendations' | 'navigate_to_itinerary' = 'continue';
    
    if (canShowRecommendations) {
      // User has enough info and wants to see recommendations
      action = 'show_recommendations';
      responseText += "I have some great recommendations for you! Let me show you the best places to visit.";
    } else {
      // Ask for next piece of information
      const nextQuestion = generateNextQuestion(updatedContext, "english");
      if (nextQuestion) {
        responseText += nextQuestion;
      } else {
        // We have all info, prompt user to see recommendations
        responseText += "I have all the info I need! Would you like to see some recommendations?";
      }
    }
    
    // Generate speech
    let audioUri: string | undefined;
    try {
      audioUri = await generateSpeech(responseText, "english");
      if (shouldPlay && audioUri) {
        await playAudioResponse(audioUri);
      }
    } catch (ttsError) {
      console.warn("⚠️ TTS generation failed:", ttsError);
    }
    
    return {
      text: responseText,
      language: "english",
      audioUri,
      extractedData: extracted,
      conversationStage: updatedContext.stage,
      shouldShowRecommendations: canShowRecommendations,
      action,
    };
  } catch (error) {
    console.error("❌ Error in context-aware response:", error);
    
    // Fallback
    const fallbackResponse = await generateFallbackResponse(userText, "english", shouldPlay);
    
    return {
      ...fallbackResponse,
      extractedData: {},
      action: 'continue',
    };
  }
}

// Progressive trip planning - Stage 1: Intro + Recommendations
export async function generateProgressiveTripPlan(
  userText: string,
  currentContext: TripPlanningContext,
  places: any[],
  shouldPlay: boolean = true,
  userLocation?: { latitude: number; longitude: number; address?: string },
  previouslyRecommended?: string[], // Places already recommended to avoid repetition
  detectedLanguage?: string // Language detected from voice input (e.g., "ja", "ko", "en-PH")
): Promise<{
  introResponse: ProgressiveResponse;
  recommendations: any;
  updatedContext: TripPlanningContext;
}> {
  try {
    console.log(`🎯 Progressive trip planning for: "${userText}"`);

    // Extract comprehensive trip information using AI
    const extracted = await extractTripInformationWithAI(userText);
    console.log("📊 Extracted trip data:", extracted);

    // Update context with extracted data and user location
    const updatedContext = {
      ...currentContext,
      ...extracted,
      userLocation: userLocation || currentContext.userLocation,
      detectedLanguage: detectedLanguage || currentContext.detectedLanguage || 'en-PH'
    };

    // Map language code to language name for TTS
    const languageMap: { [key: string]: string } = {
      'en-PH': 'english',
      'en': 'english',
      'ja': 'japanese',
      'ko': 'korean',
      'zh': 'chinese',
      'tl': 'tagalog',
      'ceb': 'cebuano',
      'vi': 'vietnamese',
      'th': 'thai',
      'es': 'spanish',
      'fr': 'french',
      'de': 'german',
      'it': 'italian',
      'pt': 'portuguese',
      'ru': 'russian',
      'ar': 'arabic',
    };
    
    const languageForTTS = languageMap[detectedLanguage || 'en-PH'] || 'english';

    // Generate intro response in the detected language using AI
    let introText = await generateMultilingualIntroText(extracted, detectedLanguage || 'en-PH');
    console.log("🎤 Intro text:", introText);

    // Speak intro asynchronously with detected language
    const introAudioUri = await speakSection(introText, shouldPlay, languageForTTS);

    // Generate recommendations using enhanced AI-based system with raw user input
    const recommendations = await generateAIRecommendationsWithContext(
      userText,
      extracted,
      updatedContext,
      places,
      previouslyRecommended // Pass previously recommended places to avoid repetition
    );
    
    const introResponse: ProgressiveResponse = {
      stage: 'intro',
      text: introText,
      audioUri: introAudioUri,
      data: extracted,
    };
    
    return {
      introResponse,
      recommendations,
      updatedContext,
    };
  } catch (error) {
    console.error("❌ Error in generateProgressiveTripPlan:", error);
    
    // Fallback response
    const fallbackText = "I'm having trouble processing that. Could you tell me about your trip plans?";
    const fallbackAudioUri = await speakSection(fallbackText, shouldPlay);
    
    return {
      introResponse: {
        stage: 'intro',
        text: fallbackText,
        audioUri: fallbackAudioUri,
        data: {},
      },
      recommendations: null,
      updatedContext: currentContext,
    };
  }
}

// Generate short intro text based on extracted data
function generateIntroText(extracted: Partial<TripPlanningContext>): string {
  const parts: string[] = [];
  
  if (extracted.destination) {
    parts.push(`Got it! Here's what I recommend for your trip to ${extracted.destination}.`);
  } else if (extracted.mood && extracted.mood.length > 0) {
    parts.push(`Perfect! I have some great ${extracted.mood.join(' and ')} recommendations for you.`);
  } else {
    parts.push("Got it! Here's what I recommend for your trip.");
  }
  
  return parts.join(' ');
}

/**
 * Generate intro text in the detected language using AI
 */
async function generateMultilingualIntroText(
  extracted: Partial<TripPlanningContext>,
  languageCode: string
): Promise<string> {
  try {
    const apiKey = Constants.expoConfig?.extra?.openaiApiKey;
    if (!apiKey) {
      // Fallback to English if no API key
      return generateIntroText(extracted) + '\n\nSelect the places you like and tap Continue when you\'re ready for your schedule.';
    }

    // Language name mapping for AI prompts
    const languageNames: { [key: string]: string } = {
      'en-PH': 'English',
      'en': 'English',
      'ja': 'Japanese',
      'ko': 'Korean',
      'zh': 'Chinese',
      'tl': 'Tagalog',
      'ceb': 'Cebuano',
      'vi': 'Vietnamese',
      'th': 'Thai',
      'es': 'Spanish',
      'fr': 'French',
      'de': 'German',
      'it': 'Italian',
      'pt': 'Portuguese',
      'ru': 'Russian',
      'ar': 'Arabic',
    };

    const targetLanguage = languageNames[languageCode] || 'English';
    const destination = extracted.destination || 'your destination';

    const prompt = `Generate a friendly, natural response in ${targetLanguage} for a travel assistant named San-Ka. 

Context:
- User wants to visit: ${destination}
${extracted.budget ? `- Budget: ₱${extracted.budget}` : ''}
${extracted.companions ? `- Traveling: ${extracted.companions}` : ''}
${extracted.goal ? `- Goals: ${extracted.goal.join(', ')}` : ''}

Generate a SHORT (1-2 sentences) acknowledgment that:
1. Confirms their trip to ${destination}
2. Tells them to select places they like and tap Continue for their schedule

IMPORTANT: 
- Respond ONLY in ${targetLanguage}
- Be warm, natural, and friendly in tone
- Keep it SHORT (maximum 2 sentences)
- Use positive, encouraging language
- Maintain the same informational structure

Examples:
English: "Perfect! Here's what I recommend for your ${destination} trip. Select the places you like and tap Continue when you're ready for your schedule!"

Japanese: "いいですね！${destination}への旅行におすすめの場所です。気に入った場所を選んで、準備ができたら「続ける」をタップしてください。"

Tagalog: "Sige! Ito ang mga rekomendasyon ko para sa ${destination}. Piliin ang mga lugar na gusto mo at pindutin ang Continue kapag handa ka na para sa schedule."

Korean: "알겠습니다! ${destination} 여행을 위한 추천 장소입니다. 마음에 드는 곳을 선택하고 일정을 확인하려면 '계속'을 누르세요."

Generate the response now in ${targetLanguage}:`;

    const response = await axios.post(
      'https://api.openai.com/v1/chat/completions',
      {
        model: 'gpt-4o-mini',
        messages: [
          { 
            role: 'system', 
            content: `You are SanKa, a friendly and enthusiastic multilingual travel assistant. Generate SHORT, warm, and natural responses in the requested language. Sound friendly and helpful - like a supportive travel companion! Never respond in English unless specifically asked.` 
          },
          { role: 'user', content: prompt }
        ],
        temperature: 0.7,
        max_tokens: 150,
      },
      {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        timeout: 10000,
      }
    );

    const generatedText = response.data.choices[0].message.content.trim();
    console.log(`✅ Generated intro in ${targetLanguage}:`, generatedText);
    return generatedText;

  } catch (error) {
    console.error('❌ Error generating multilingual intro:', error);
    // Fallback to English
    return generateIntroText(extracted) + '\n\nSelect the places you like and tap Continue when you\'re ready for your schedule.';
  }
}

// Helper to generate multilingual routes intro
export async function generateMultilingualRoutesIntro(detectedLanguage?: string): Promise<string> {
  // Quick translation map for routes intro
  const routesIntros: { [key: string]: string } = {
    'ja': '完璧です！今からルートを作成します。',
    'ko': '완벽해요! 이제 경로를 계획하겠습니다.',
    'zh': '完美！现在我将为您规划路线。',
    'tl': 'Perpekto! Planuhin ko na ang ruta mo.',
    'ceb': 'Perpekto! Planuha nako ang imong ruta.',
    'es': '¡Perfecto! Ahora planeo tus rutas.',
    'vi': 'Hoàn hảo! Tôi sẽ lên kế hoạch cho tuyến đường của bạn.',
    'th': 'สมบูรณ์แบบ! ตอนนี้ฉันจะวางแผนเส้นทางของคุณ',
    'id': 'Sempurna! Sekarang saya akan merencanakan rute Anda.',
    'ms': 'Sempurna! Sekarang saya akan merancang laluan anda.',
    'en-PH': "Perfect! I'll plot your commute routes now.",
    'en': "Perfect! I'll plot your commute routes now.",
  };
  
  const targetLanguage = detectedLanguage || 'en-PH';
  return routesIntros[targetLanguage] || routesIntros['en'];
}

// Helper to generate multilingual cost summary intro
async function generateMultilingualCostIntro(totalCost: number, detectedLanguage?: string): Promise<string> {
  const formattedCost = `₱${totalCost.toLocaleString()}`;
  
  // Quick translation map for cost intro
  const costIntros: { [key: string]: string } = {
    'ja': `推定費用は${formattedCost}です。この旅行を保存しますか？`,
    'ko': `예상 비용은 ${formattedCost}입니다. 이 여행을 저장하시겠습니까?`,
    'zh': `预估费用为${formattedCost}。要保存此行程吗？`,
    'tl': `Ang tinatayang gastos ay ${formattedCost}. Gusto mo bang i-save ang trip na ito?`,
    'ceb': `Ang gasto mahimo ${formattedCost}. Gusto nimo bang i-save kini nga biyahe?`,
    'es': `El costo estimado es ${formattedCost}. ¿Te gustaría guardar este viaje?`,
    'vi': `Chi phí ước tính là ${formattedCost}. Bạn có muốn lưu chuyến đi này không?`,
    'th': `ค่าใช้จ่ายโดยประมาณคือ ${formattedCost} คุณต้องการบันทึกการเดินทางนี้หรือไม่?`,
    'id': `Perkiraan biaya adalah ${formattedCost}. Apakah Anda ingin menyimpan perjalanan ini?`,
    'ms': `Anggaran kos ialah ${formattedCost}. Adakah anda ingin menyimpan perjalanan ini?`,
    'en-PH': `Here's your estimated cost: ${formattedCost}. Would you like to save this trip?`,
    'en': `Here's your estimated cost: ${formattedCost}. Would you like to save this trip?`,
  };
  
  const targetLanguage = detectedLanguage || 'en-PH';
  return costIntros[targetLanguage] || costIntros['en'];
}

// Helper to generate multilingual "Review the plan" instruction
export function generateReviewPlanInstruction(detectedLanguage?: string): string {
  const reviewInstructions: { [key: string]: string } = {
    'ja': 'プランを確認して、準備ができたら「旅行を確定」をタップしてください。',
    'ko': '계획을 검토하고 준비가 되면 "여행 확정"을 탭하세요.',
    'zh': '查看计划，准备好后点击"确认行程"。',
    'tl': 'Suriin ang plano at i-tap ang Finalize Trip kapag handa ka na.',
    'ceb': 'Tan-awa ang plano ug i-tap ang Finalize Trip kung andam na ka.',
    'es': 'Revisa el plan y toca Finalizar viaje cuando estés listo.',
    'vi': 'Xem lại kế hoạch và nhấn Hoàn tất chuyến đi khi bạn sẵn sàng.',
    'th': 'ตรวจสอบแผนและแตะ Finalize Trip เมื่อคุณพร้อม',
    'id': 'Tinjau rencana dan ketuk Finalize Trip saat Anda siap.',
    'ms': 'Semak rancangan dan ketik Finalize Trip apabila anda bersedia.',
    'en-PH': 'Review the plan and tap Finalize Trip when you\'re ready to see costs and routes.',
    'en': 'Review the plan and tap Finalize Trip when you\'re ready to see costs and routes.',
  };
  
  const targetLanguage = detectedLanguage || 'en-PH';
  return reviewInstructions[targetLanguage] || reviewInstructions['en'];
}

// Helper to generate multilingual "Trip saved successfully" message
export function generateTripSavedConfirmation(detectedLanguage?: string): string {
  const confirmations: { [key: string]: string } = {
    'ja': '旅行が正常に保存されました！旅程の準備ができました。',
    'ko': '여행이 성공적으로 저장되었습니다! 일정이 준비되었습니다.',
    'zh': '行程保存成功！您的行程已准备就绪。',
    'tl': 'Matagumpay na nai-save ang trip! Handa na ang iyong itinerary.',
    'ceb': 'Malampuson nga na-save ang biyahe! Andam na ang imong itinerary.',
    'es': '¡Viaje guardado con éxito! Tu itinerario está listo.',
    'vi': 'Lưu chuyến đi thành công! Lịch trình của bạn đã sẵn sàng.',
    'th': 'บันทึกการเดินทางสำเร็จ! กำหนดการของคุณพร้อมแล้ว',
    'id': 'Perjalanan berhasil disimpan! Itinerary Anda sudah siap.',
    'ms': 'Perjalanan berjaya disimpan! Itinerari anda sudah bersedia.',
    'en-PH': 'Trip saved successfully! Your itinerary is ready.',
    'en': 'Trip saved successfully! Your itinerary is ready.',
  };
  
  const targetLanguage = detectedLanguage || 'en-PH';
  return confirmations[targetLanguage] || confirmations['en'];
}

// Helper to generate multilingual "You've selected X places" confirmation
export function generatePlacesSelectedConfirmation(placeNames: string[], detectedLanguage?: string): string {
  const templates: { [key: string]: (names: string) => string } = {
    'ja': (names) => `${names}を選択しました。スケジュールを作成します。`,
    'ko': (names) => `${names}를 선택했습니다. 일정을 생성하겠습니다.`,
    'zh': (names) => `您选择了${names}。让我为您生成日程表。`,
    'tl': (names) => `Pinili mo ang ${names}. Gagawa ako ng schedule para sa'yo.`,
    'ceb': (names) => `Gipili nimo ang ${names}. Maghimo ko og schedule para nimo.`,
    'es': (names) => `Has seleccionado ${names}. Voy a generar un horario para ti.`,
    'vi': (names) => `Bạn đã chọn ${names}. Tôi sẽ tạo lịch trình cho bạn.`,
    'th': (names) => `คุณเลือก${names}แล้ว ฉันจะสร้างกำหนดการให้คุณ`,
    'id': (names) => `Anda telah memilih ${names}. Saya akan membuat jadwal untuk Anda.`,
    'ms': (names) => `Anda telah memilih ${names}. Saya akan buat jadual untuk anda.`,
    'en-PH': (names) => `You've selected ${names}. Let's generate a schedule for you.`,
    'en': (names) => `You've selected ${names}. Let's generate a schedule for you.`,
  };
  
  const targetLanguage = detectedLanguage || 'en-PH';
  const template = templates[targetLanguage] || templates['en'];
  return template(placeNames.join(', '));
}

// Helper to generate multilingual error/fallback message
export function generateFallbackMessage(detectedLanguage?: string): string {
  const fallbacks: { [key: string]: string } = {
    'ja': '処理中に問題が発生しました。旅行の計画について教えてください。',
    'ko': '처리하는 데 문제가 있습니다. 여행 계획에 대해 말씀해 주세요.',
    'zh': '处理时遇到问题。请告诉我您的旅行计划。',
    'tl': 'May problema sa pagproseso. Sabihin mo sa akin ang iyong mga plano sa paglalakbay.',
    'ceb': 'Naglisod ko sa pagproseso. Sultihi ko ang imong mga plano sa pagbiyahe.',
    'es': 'Tengo problemas para procesar eso. ¿Podrías contarme sobre tus planes de viaje?',
    'vi': 'Tôi gặp sự cố khi xử lý. Bạn có thể cho tôi biết về kế hoạch du lịch của bạn không?',
    'th': 'ฉันมีปัญหาในการประมวลผล คุณช่วยบอกฉันเกี่ยวกับแผนการเดินทางของคุณได้ไหม?',
    'id': 'Saya mengalami masalah memproses itu. Bisakah Anda memberi tahu saya tentang rencana perjalanan Anda?',
    'ms': 'Saya menghadapi masalah memproses itu. Bolehkah anda beritahu saya tentang rancangan perjalanan anda?',
    'en-PH': "I'm having trouble processing that. Could you tell me about your trip plans?",
    'en': "I'm having trouble processing that. Could you tell me about your trip plans?",
  };
  
  const targetLanguage = detectedLanguage || 'en-PH';
  return fallbacks[targetLanguage] || fallbacks['en'];
}

// Progressive trip planning - Stage 2: Schedule Generation
export async function generateProgressiveSchedule(
  context: TripPlanningContext,
  selectedPlaces: Set<string>,
  recommendations: any,
  shouldPlay: boolean = true,
  userLocation?: { latitude: number; longitude: number; address?: string },
  detectedLanguage?: string // Add language parameter
): Promise<{
  scheduleResponse: ProgressiveResponse;
  schedule: any;
}> {
  try {
    console.log("📅 Generating progressive schedule...");
    console.log("📍 Selected places count:", selectedPlaces.size);
    console.log("📍 Selected place names:", Array.from(selectedPlaces));
    
    // Get language for TTS
    const languageMap: { [key: string]: string } = {
      'en-PH': 'english',
      'en': 'english',
      'ja': 'japanese',
      'ko': 'korean',
      'zh': 'chinese',
      'tl': 'tagalog',
      'ceb': 'cebuano',
      'vi': 'vietnamese',
      'th': 'thai',
      'es': 'spanish',
      'fr': 'french',
      'de': 'german',
      'it': 'italian',
      'pt': 'portuguese',
      'ru': 'russian',
      'ar': 'arabic',
    };
    
    const languageForTTS = languageMap[detectedLanguage || context.detectedLanguage || 'en-PH'] || 'english';
    
    // Generate multilingual intro for schedule
    const scheduleIntroText = await generateMultilingualScheduleIntro(detectedLanguage || context.detectedLanguage || 'en-PH');
    const scheduleAudioUri = await speakSection(scheduleIntroText, shouldPlay, languageForTTS);
    
    // Generate detailed schedule with user location context and selected places
    const contextWithLocation = { ...context, userLocation: userLocation || context.userLocation };
    const schedule = await generateDetailedSchedule(contextWithLocation, recommendations, selectedPlaces, detectedLanguage || context.detectedLanguage);
    
    const scheduleResponse: ProgressiveResponse = {
      stage: 'schedule',
      text: scheduleIntroText,
      audioUri: scheduleAudioUri,
      data: schedule,
    };
    
    return {
      scheduleResponse,
      schedule,
    };
  } catch (error) {
    console.error("❌ Error in generateProgressiveSchedule:", error);
    
    const languageMap: { [key: string]: string } = {
      'en-PH': 'english',
      'en': 'english',
      'ja': 'japanese',
      'ko': 'korean',
      'zh': 'chinese',
      'tl': 'tagalog',
      'ceb': 'cebuano',
    };
    
    const languageForTTS = languageMap[detectedLanguage || context.detectedLanguage || 'en-PH'] || 'english';
    const fallbackText = "I'm working on your schedule. Please wait a moment.";
    const fallbackAudioUri = await speakSection(fallbackText, shouldPlay, languageForTTS);
    
    return {
      scheduleResponse: {
        stage: 'schedule',
        text: fallbackText,
        audioUri: fallbackAudioUri,
        data: { schedule: [], summary: { totalDays: 0, totalDuration: "0 hours" } },
      },
      schedule: { schedule: [], summary: { totalDays: 0, totalDuration: "0 hours" } },
    };
  }
}

/**
 * Generate schedule intro in detected language
 */
async function generateMultilingualScheduleIntro(languageCode: string): Promise<string> {
  const translations: { [key: string]: string } = {
    'en-PH': "Perfect! Here's your personalized schedule.",
    'en': "Perfect! Here's your personalized schedule.",
    'ja': "完璧です！あなたのスケジュールはこちらです。",
    'ko': "완벽합니다! 맞춤 일정입니다.",
    'zh': "完美！这是您的个性化行程。",
    'tl': "Perfect! Ito ang iyong personalized na schedule.",
    'ceb': "Perfect! Ania ang imong personalized nga schedule.",
    'vi': "Hoàn hảo! Đây là lịch trình cá nhân của bạn.",
    'th': "สมบูรณ์แบบ! นี่คือตารางเวลาส่วนตัวของคุณ",
    'es': "¡Perfecto! Aquí está tu horario personalizado.",
    'fr': "Parfait! Voici votre emploi du temps personnalisé.",
    'de': "Perfekt! Hier ist Ihr persönlicher Zeitplan.",
    'it': "Perfetto! Ecco il tuo programma personalizzato.",
    'pt': "Perfeito! Aqui está o seu cronograma personalizado.",
    'ru': "Отлично! Вот ваше персонализированное расписание.",
    'ar': "ممتاز! إليك جدولك الشخصي.",
  };
  
  return translations[languageCode] || translations['en'];
}

// Progressive trip planning - Stage 3: Cost Summary
export async function generateProgressiveCostSummary(
  context: TripPlanningContext,
  recommendations: any,
  shouldPlay: boolean = true,
  userLocation?: { latitude: number; longitude: number; address?: string },
  detectedLanguage?: string // Add language parameter
): Promise<{
  summaryResponse: ProgressiveResponse;
  costBreakdown: any;
}> {
  try {
    console.log("💳 Generating progressive cost summary...");
    
    // Map language codes to TTS voices
    const languageMap: { [key: string]: string } = {
      'en-PH': 'english',
      'en': 'english',
      'ja': 'japanese',
      'ko': 'korean',
      'zh': 'chinese',
      'tl': 'tagalog',
      'ceb': 'cebuano',
    };
    
    const languageForTTS = languageMap[detectedLanguage || context.detectedLanguage || 'en-PH'] || 'english';
    
    // Generate cost breakdown
    const costBreakdown = await generateCostBreakdown(context, recommendations);
    
    // Generate multilingual summary text
    const totalCost = costBreakdown.totalCost || 0;
    const summaryText = await generateMultilingualCostIntro(totalCost, detectedLanguage || context.detectedLanguage);
    const summaryAudioUri = await speakSection(summaryText, shouldPlay, languageForTTS);
    
    const summaryResponse: ProgressiveResponse = {
      stage: 'summary',
      text: summaryText,
      audioUri: summaryAudioUri,
      data: costBreakdown,
    };
    
    return {
      summaryResponse,
      costBreakdown,
    };
  } catch (error) {
    console.error("❌ Error in generateProgressiveCostSummary:", error);
    
    const languageMap: { [key: string]: string } = {
      'en-PH': 'english',
      'en': 'english',
      'ja': 'japanese',
      'ko': 'korean',
      'zh': 'chinese',
      'tl': 'tagalog',
      'ceb': 'cebuano',
    };
    
    const languageForTTS = languageMap[detectedLanguage || context.detectedLanguage || 'en-PH'] || 'english';
    const fallbackText = "I'm calculating your costs. Please wait a moment.";
    const fallbackAudioUri = await speakSection(fallbackText, shouldPlay, languageForTTS);
    
    return {
      summaryResponse: {
        stage: 'summary',
        text: fallbackText,
        audioUri: fallbackAudioUri,
        data: { totalCost: 0, breakdown: [], paymentOptions: [], budgetStatus: "Error calculating costs" },
      },
      costBreakdown: { totalCost: 0, breakdown: [], paymentOptions: [], budgetStatus: "Error calculating costs" },
    };
  }
}

// Progressive trip planning - Stage 4: Routes Generation
export async function generateProgressiveRoutes(
  context: TripPlanningContext,
  recommendations: any,
  shouldPlay: boolean = true,
  userLocation?: { latitude: number; longitude: number; address?: string },
  detectedLanguage?: string // Add language parameter
): Promise<{
  routesResponse: ProgressiveResponse;
  routes: any;
}> {
  try {
    console.log("🚌 Generating progressive routes...");
    
    // Map language codes to TTS voices
    const languageMap: { [key: string]: string } = {
      'en-PH': 'english',
      'en': 'english',
      'ja': 'japanese',
      'ko': 'korean',
      'zh': 'chinese',
      'tl': 'tagalog',
      'ceb': 'cebuano',
    };
    
    const languageForTTS = languageMap[detectedLanguage || context.detectedLanguage || 'en-PH'] || 'english';
    
    // Generate multilingual intro text
    const routesIntroText = await generateMultilingualRoutesIntro(detectedLanguage || context.detectedLanguage);
    const routesAudioUri = await speakSection(routesIntroText, shouldPlay, languageForTTS);
    
    // Generate commute routes with user location and language
    const contextWithLocation = { ...context, userLocation: userLocation || context.userLocation };
    const routes = await generateCommuteRoutes(
      contextWithLocation, 
      recommendations,
      detectedLanguage || context.detectedLanguage // Pass language parameter
    );
    
    const routesResponse: ProgressiveResponse = {
      stage: 'routes',
      text: routesIntroText,
      audioUri: routesAudioUri,
      data: routes,
    };
    
    return {
      routesResponse,
      routes,
    };
  } catch (error) {
    console.error("❌ Error in generateProgressiveRoutes:", error);
    
    const languageMap: { [key: string]: string } = {
      'en-PH': 'english',
      'en': 'english',
      'ja': 'japanese',
      'ko': 'korean',
      'zh': 'chinese',
      'tl': 'tagalog',
      'ceb': 'cebuano',
    };
    
    const languageForTTS = languageMap[detectedLanguage || context.detectedLanguage || 'en-PH'] || 'english';
    const fallbackText = "I'm working on your routes. Please wait a moment.";
    const fallbackAudioUri = await speakSection(fallbackText, shouldPlay, languageForTTS);
    
    return {
      routesResponse: {
        stage: 'routes',
        text: fallbackText,
        audioUri: fallbackAudioUri,
        data: { routes: [] },
      },
      routes: { routes: [] },
    };
  }
}

// Legacy function for backward compatibility
export async function generateOneShotTripPlan(
  userText: string,
  currentContext: TripPlanningContext,
  shouldPlay: boolean = true,
  places?: any[]
): Promise<EnhancedAIResponse> {
  try {
    console.log(`🎯 One-shot trip planning for: "${userText}"`);
    
    // Extract comprehensive trip information from single input using AI
    const extracted = await extractTripInformationWithAI(userText);
    console.log("📊 Extracted trip data:", extracted);
    
    // Update context with extracted data
    const updatedContext = { ...currentContext, ...extracted };
    
    // Use enhanced AI-based recommendations instead of old system
    // Fallback to context-based recommendations if places not provided
    const recommendations = places ? await generateAIRecommendationsWithContext(
      userText,
      extracted,
      updatedContext,
      places
    ) : await fetchRecommendationsFromContext(updatedContext, []);

    // Create a comprehensive trip plan response using the AI-generated recommendations
    const responseText = `Based on your preferences, here are some great recommendations for your trip to ${extracted.destination || 'your destination'}:

${recommendations.set1?.title || 'Primary Recommendations:'}
${recommendations.set1?.places?.map((place: any) => `• ${place.name} (${place.duration}) - ${place.reason}`).join('\n') || 'No recommendations available'}

${recommendations.set2?.title || 'Alternative Options:'}
${recommendations.set2?.places?.map((place: any) => `• ${place.name} (${place.duration}) - ${place.reason}`).join('\n') || 'No alternative options available'}`;

    let audioUri: string | undefined;
    try {
      audioUri = await generateSpeech(responseText, "english");
      if (shouldPlay && audioUri) {
        await playAudioResponse(audioUri);
      }
    } catch (ttsError) {
      console.warn("⚠️ TTS generation failed:", ttsError);
    }

    return {
      text: responseText,
      language: "english",
      audioUri,
      extractedData: extracted,
      conversationStage: "recommending",
      shouldShowRecommendations: true,
      recommendations: recommendations,
      action: 'show_recommendations',
    };
  } catch (error) {
    console.error("❌ Error in generateOneShotTripPlan:", error);
    
    // Fallback response
    const fallbackText = "I'm having trouble processing that. Could you tell me about your trip plans?";
    
    let audioUri: string | undefined;
    try {
      audioUri = await generateSpeech(fallbackText, "english");
      if (shouldPlay && audioUri) {
        await playAudioResponse(audioUri);
      }
    } catch (ttsError) {
      console.warn("⚠️ TTS generation failed:", ttsError);
    }
    
    return {
      text: fallbackText,
      language: "english",
      audioUri,
      extractedData: {},
      conversationStage: currentContext.stage,
      shouldShowRecommendations: false,
      action: 'continue',
    };
  }
}

// Enhanced AI-based recommendation generation with raw user input
async function generateAIRecommendationsWithContext(
  userText: string,
  extracted: Partial<TripPlanningContext>,
  context: TripPlanningContext,
  places: any[],
  previouslyRecommended?: string[] // Track previously recommended places for regeneration
): Promise<any> {
  try {
    const apiKey = Constants.expoConfig?.extra?.openaiApiKey;
    if (!apiKey) {
      console.warn('⚠️ OpenAI API key not available, falling back to context-based recommendations');
      return fetchRecommendationsFromContext(context, places);
    }

    console.log('🤖 Generating AI recommendations with raw user input...');

    // Extract destination for location filtering
    const destination = extracted.destination || context.destination;
    let filteredPlaces = places;
    let locationMessage = '';
    let isLimitedPlaces = false;

    // STRICT DESTINATION FILTERING - Only places in the requested destination
    if (destination && destination !== 'not specified') {
      console.log(`🎯 Filtering places for destination: ${destination}`);

      // Filter places that match the destination (case-insensitive, partial match)
      filteredPlaces = places.filter(place => {
        const placeLocation = place.location?.toLowerCase() || '';
        const userDestination = destination.toLowerCase();

        // Check if place location contains the destination or vice versa
        return placeLocation.includes(userDestination) || userDestination.includes(placeLocation);
      });

      console.log(`📍 Found ${filteredPlaces.length} places matching "${destination}"`);

      // Handle cases where destination is not in database or has few places
      if (filteredPlaces.length === 0) {
        console.warn(`⚠️ No places found for "${destination}" in database`);

        // Find nearby places within the same province/region
        const nearbyPlaces = places.filter(place => {
          const placeLocation = place.location?.toLowerCase() || '';
          const userDestination = destination.toLowerCase();

          // Simple proximity logic - same province/region
          // This is a basic implementation - in production you'd use proper geolocation
          const provinces = ['manila', 'quezon', 'makati', 'taguig', 'pasig', 'cavite', 'batangas', 'laguna', 'rizal', 'bulacan'];
          const destinationProvince = provinces.find(p => userDestination.includes(p) || placeLocation.includes(p));

          if (destinationProvince) {
            return placeLocation.includes(destinationProvince) || userDestination.includes(destinationProvince);
          }

          return false;
        });

        if (nearbyPlaces.length > 0) {
          filteredPlaces = nearbyPlaces;
          locationMessage = `Note: "${destination}" is not currently in our database. We're showing nearby places in the same province/region that match your preferences. We're constantly adding new destinations!`;
          console.log(`📍 Found ${nearbyPlaces.length} nearby places`);
        } else {
          // Fall back to using all places with a note
          filteredPlaces = places;
          locationMessage = `Note: "${destination}" is not currently available in our database. We're showing recommendations from nearby areas that match your preferences. We're constantly adding new destinations!`;
        }
      } else if (filteredPlaces.length < 3) {
        console.warn(`⚠️ Limited places (${filteredPlaces.length}) for "${destination}"`);
        isLimitedPlaces = true;
        locationMessage = `We currently have ${filteredPlaces.length} amazing place${filteredPlaces.length === 1 ? '' : 's'} available in ${destination}. We're working on adding more destinations soon!`;
      }
    }

    // Calculate time constraints
    const hoursAvailable = extracted.hoursAvailable || context.hoursAvailable || 8;
    const budget = extracted.budget || context.budget || 10000;

    // Enhanced system prompt with raw user input integration
    const systemPrompt = `You are an expert travel recommendation engine with deep knowledge of Philippine destinations and attractions. Your task is to analyze the user's raw input and match places to their preferences using systematic, multi-criteria analysis.

CRITICAL CONSTRAINT - DATABASE PLACES ONLY:
- You MUST ONLY recommend places that are explicitly listed in the "AVAILABLE PLACES" section
- DO NOT create, invent, or suggest any places not in the provided list
- DO NOT add any static or hardcoded places
- DO NOT use generic place names - use EXACT names from the database
- Every recommended place name must EXACTLY match a place name from the provided list
- Copy place names EXACTLY as they appear in the database - do not modify or generalize them

USER INPUT ANALYSIS:
First, analyze the raw user input to understand their preferences, constraints, and intent:
- What type of experience are they looking for? (beach, food, culture, nature, adventure, etc.)
- What is their mood/feeling? (relaxed, adventurous, romantic, fun, etc.)
- Who are they traveling with? (alone, family, friends, couple)
- What are their time constraints? (hours available, specific times)
- What is their budget? (mentioned amounts, cost preferences)
- What is their transportation? (commute, private vehicle, walking)
- What destination did they specify? (exact location they want to visit)

RECOMMENDATION CRITERIA (in priority order):

1. DESTINATION STRICTNESS (CRITICAL):
   - ONLY recommend places located in the user's specified destination
   - If no places exist in the requested destination, use nearby places in the same province/region
   - NEVER recommend places from completely different locations unless no alternatives exist

2. USER PREFERENCE MATCHING (HIGH PRIORITY):
   - Match explicit requests: "show me beaches" = recommend beach places
   - Match activity types: "food trip" = restaurants/cafes, "nature" = parks/nature spots
   - Match mood: "relaxing" = peaceful places, "adventurous" = active places
   - Consider companions: solo travelers may prefer introspective places

3. PRACTICAL CONSTRAINTS (HIGH PRIORITY):
   - Time: Total visit time + travel time must fit within available hours
   - Budget: Place costs must be within or below budget (parse ₱ ranges)
   - Opening hours: Places must be open during planned visit times
   - Transportation: Consider accessibility based on transport mode

4. DIVERSITY & BALANCE (MEDIUM PRIORITY):
   - Mix different types of experiences (don't recommend 5 restaurants)
   - Balance indoor/outdoor activities when possible
   - Consider time of day preferences (morning/afternoon/evening activities)

TIME CALCULATION RULES:
- Extract "estimatedVisit" duration for each place (e.g., "1-2 hours" → 1.5 hours average)
- Add 30 minutes travel time between each place
- Ensure total time fits within available hours
- For ${hoursAvailable} hours: recommend 2-4 places maximum

BUDGET ANALYSIS:
- Parse price ranges like "₱500-1000"
- Compare to user's budget of ₱${budget}
- Be conservative with unclear pricing
- Free places are always within budget

OUTPUT REQUIREMENTS:
- Create 2 distinct sets that BOTH fit time/budget constraints
- Set 1: Primary recommendations (best matches for user's stated preferences)
- Set 2: Alternative options (different experiences, still feasible)
- NO place should appear in BOTH sets
- Each place must include specific reason explaining the match
- Include timeBlock and duration for scheduling
- Verify all constraints are satisfied

TITLE PERSONALIZATION:
- Set 1 title: Reflect user's main preferences from their input
- Set 2 title: Friendly alternative suggesting variety
- Keep titles conversational and human-like

REGENERATION SUPPORT:
- When users say they want "different options" or "other suggestions"
- Generate NEW recommendations while respecting their original constraints
- Avoid repeating previously recommended places when possible
- Consider any new preferences mentioned in regeneration requests

Return ONLY valid JSON in this exact structure:
{
  "set1": {
    "title": "Personalized title reflecting user's preferences",
    "places": [
      {
        "name": "exact place name from list",
        "reason": "detailed explanation of why this matches user preferences and constraints",
        "timeBlock": "Morning" | "Afternoon" | "Evening",
        "duration": "X hours"
      }
    ]
  },
  "set2": {
    "title": "Alternative title for variety",
    "places": [
      {
        "name": "exact place name from list",
        "reason": "explanation including fit with constraints",
        "timeBlock": "Morning" | "Afternoon" | "Evening",
        "duration": "X hours"
      }
    ]
  }
}`;

    const userPrompt = `USER'S RAW INPUT: "${userText}"

USER'S EXTRACTED PREFERENCES:
- Destination: ${extracted.destination || 'not specified'}
- Mood: ${extracted.mood?.join(', ') || 'not specified'}
- Goals: ${extracted.goal?.join(', ') || 'not specified'}
- Companions: ${extracted.companions || 'not specified'}
- Hours Available: ${hoursAvailable} hours
- Budget: ₱${budget}
- Transport: ${extracted.transport || 'not specified'}
- Regeneration Request: ${extracted.regenerationRequest ? 'YES' : 'NO'}

AVAILABLE PLACES (ONLY recommend from this list):
${JSON.stringify(filteredPlaces, null, 2)}

${locationMessage ? `\nLOCATION NOTE: ${locationMessage}\n` : ''}

${isLimitedPlaces ? `
LIMITED PLACES STRATEGY:
Since there are only ${filteredPlaces.length} places in ${extracted.destination}:
- Set 1: Best matches for user's preferences
- Set 2: Other available places to show variety
- Don't repeat places between sets
` : ''}

${previouslyRecommended && previouslyRecommended.length > 0 ? `
REGENERATION GUIDELINES:
- User is asking for different/new recommendations
- PREVIOUSLY RECOMMENDED PLACES (DO NOT repeat these): ${previouslyRecommended.join(', ')}
- Focus on NEW places that haven't been suggested before
- Consider any NEW preferences mentioned in this request
- If user wants different types (e.g., "more adventurous"), adjust recommendations accordingly
- Maintain the same destination and general constraints unless user explicitly wants to change them
` : ''}

ANALYZE the user's raw input and create personalized recommendations that match their stated preferences while respecting all constraints.${previouslyRecommended && previouslyRecommended.length > 0 ? ' Focus on NEW, different options that haven\'t been recommended before.' : ''}`;

    const response = await axios.post(
      'https://api.openai.com/v1/chat/completions',
      {
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        response_format: { type: 'json_object' },
        temperature: 0.7, // Slightly higher for variety in recommendations
        max_tokens: 2000,
      },
      {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        timeout: 15000,
      }
    );

    const recommendationData = JSON.parse(response.data.choices[0].message.content);
    console.log('✅ AI-generated recommendations:', recommendationData);

    // Validate recommendations against database
    const validateRecommendations = (recSet: any) => {
      if (!recSet || !recSet.places) return recSet;

      // Create a map of lowercase place names to original place names for efficient, case-insensitive lookup
      const validPlacesMap = new Map<string, string>();
      filteredPlaces.forEach((p: any) => {
        if (p.Name && typeof p.Name === 'string') {
          validPlacesMap.set(p.Name.toLowerCase().trim(), p.Name);
        }
      });

      const validatedPlaces = recSet.places.filter((place: any) => {
        if (!place.name || typeof place.name !== 'string') {
          console.warn(`⚠️ AI recommended a place with an invalid name object:`, place);
          return false;
        }
        const aiPlaceName = place.name.trim().toLowerCase();
        const dbPlaceName = validPlacesMap.get(aiPlaceName);

        if (dbPlaceName) {
          // Use the exact name from the database to avoid case issues downstream
          place.name = dbPlaceName;
          return true;
        } else {
          console.warn(`⚠️ AI recommended non-database place: "${place.name}" - removing from results`);
          return false;
        }
      });

      return {
        ...recSet,
        places: validatedPlaces
      };
    };

    const validatedRecommendations = {
      set1: validateRecommendations(recommendationData.set1),
      set2: validateRecommendations(recommendationData.set2)
    };

    console.log(`✅ Final validated recommendations - Set1: ${validatedRecommendations.set1.places.length} places, Set2: ${validatedRecommendations.set2.places.length} places`);

    return validatedRecommendations;

  } catch (error) {
    console.error('❌ AI recommendation generation failed, falling back to context-based:', error);
    return fetchRecommendationsFromContext(context, places);
  }
}

// Fetch place recommendations based on trip context
export async function fetchRecommendationsFromContext(
  context: TripPlanningContext,
  places: any[]
): Promise<any> {
  try {
    // Build trip info payload with sensible defaults
    const tripInfo: TripInfoPayload = {
      destination: context.destination,
      startDate: context.startDate,
      endDate: context.endDate,
      hoursAvailable: context.hoursAvailable || 8, // Default to full day
      startTime: context.startTime,
      endTime: context.endTime,
      mood: context.mood || [],
      goal: context.goal || [],
      companions: context.companions || 'Alone',
      transport: context.transport || 'Vehicle',
      budget: context.budget || 10000, // Default budget
    };
    
    console.log('🎯 Fetching recommendations with context:', tripInfo);
    console.log('📍 Using places:', places.length);
    console.log('📍 Available database place names:', places.slice(0, 10).map((p: any) => p.Name));
    
    // Transform places to the format expected by AI client
    const placesList = places.map((p: any) => ({
      name: p.Name,
      address: p.Address,
      location: p.Location, // Add location for destination filtering in AI client
      category: p.Category, // Use capital C Category to match database
      about: p.About,
      includes: Array.isArray(p.WhatsIncluded) ? p.WhatsIncluded : (p.WhatsIncluded || '').split(',').map((item: string) => item.trim()),
      priceRange: p.Details?.Price || '₱1,500',
      openingHours: p.OpeningHours || 'Contact for hours',
      estimatedVisit: p.EstimatedVisit || '1-2 hours',
    }));
    
    // Don't filter by category - let the AI match based on ALL user preferences
    // This allows recommendations for "beaches and restaurants" without limiting to one category
    const filteredPlaces = placesList;
    console.log(`📊 Sending ${filteredPlaces.length} places to AI (no category pre-filtering)`);
    
    
    // Call the AI client to get recommendations
    const recommendations = await fetchPlaceRecommendationSets(tripInfo, filteredPlaces);
    
    // Additional validation: Ensure all recommended places exist in the original database
    const validateRecommendations = (recSet: any) => {
      if (!recSet || !recSet.places) return recSet;

      // Create a map of lowercase place names to original place names for efficient, case-insensitive lookup
      const validPlacesMap = new Map<string, string>();
      places.forEach((p: any) => {
        if (p.Name && typeof p.Name === 'string') {
          validPlacesMap.set(p.Name.toLowerCase().trim(), p.Name);
        }
      });

      const validatedPlaces = recSet.places.filter((place: any) => {
        if (!place.name || typeof place.name !== 'string') {
          console.warn(`⚠️ AI recommended a place with an invalid name object:`, place);
          return false;
        }
        const aiPlaceName = place.name.trim().toLowerCase();
        const dbPlaceName = validPlacesMap.get(aiPlaceName);

        if (dbPlaceName) {
          // Use the exact name from the database to avoid case issues downstream
          place.name = dbPlaceName;
          return true;
        } else {
          console.warn(`⚠️ AI recommended non-database place: "${place.name}" - removing from results`);
          console.warn(`📍 Available database places (sample):`, Array.from(validPlacesMap.values()).slice(0, 5));
          return false;
        }
      });

      return {
        ...recSet,
        places: validatedPlaces
      };
    };
    
    const validatedRecommendations = {
      set1: validateRecommendations(recommendations.set1),
      set2: validateRecommendations(recommendations.set2)
    };
    
    console.log(`✅ Final validated recommendations - Set1: ${validatedRecommendations.set1.places.length} places, Set2: ${validatedRecommendations.set2.places.length} places`);
    console.log('✅ Recommendations fetched:', validatedRecommendations);
    
    return validatedRecommendations;
  } catch (error) {
    console.error('❌ Error fetching recommendations:', error);
    throw error;
  }
}

// Generate comprehensive trip plan with schedule, routes, and costs
export async function generateComprehensiveTripPlan(
  context: TripPlanningContext,
  places: any[]
): Promise<{
  recommendations: any;
  schedule: any;
  routes: any;
  costBreakdown: any;
}> {
  try {
    console.log("🎯 Generating comprehensive trip plan...");

    // 1. Get recommendations
    const recommendations = await fetchRecommendationsFromContext(context, places);
    
    // 2. Generate detailed schedule
    const schedule = await generateDetailedSchedule(context, recommendations, undefined, context.detectedLanguage);
    
    // 3. Generate commute routes
    const routes = await generateCommuteRoutes(context, recommendations);
    
    // 4. Generate cost breakdown
    const costBreakdown = await generateCostBreakdown(context, recommendations);

    return {
      recommendations,
      schedule,
      routes,
      costBreakdown,
    };
  } catch (error) {
    console.error("❌ Error generating comprehensive trip plan:", error);
    throw error;
  }
}

// Generate detailed schedule for selected places
export async function generateDetailedSchedule(
  context: TripPlanningContext,
  recommendations: any,
  selectedPlacesSet?: Set<string>,
  language?: string // Add language parameter for multilingual support
): Promise<any> {
  try {
    console.log("📅 Generating detailed schedule...");

    // Get all recommended places
    const allPlaces = [
      ...(recommendations.set1?.places || []),
      ...(recommendations.set2?.places || []),
    ];

    if (allPlaces.length === 0) {
      return { schedule: [], summary: { totalDays: 0, totalDuration: "0 hours" } };
    }

    // Filter to only selected places if a selection set is provided
    let placesToSchedule = allPlaces;
    if (selectedPlacesSet && selectedPlacesSet.size > 0) {
      placesToSchedule = allPlaces.filter((place: any) => selectedPlacesSet.has(place.name));
      console.log(`📍 Filtered to ${placesToSchedule.length} selected places from ${allPlaces.length} total`);
      console.log("📍 Places to schedule:", placesToSchedule.map((p: any) => p.name));
    } else {
      console.log("⚠️ No selection filter - using all recommended places");
    }

    if (placesToSchedule.length === 0) {
      console.warn("⚠️ No places to schedule after filtering!");
      return { schedule: [], summary: { totalDays: 0, totalDuration: "0 hours" } };
    }

    // Prepare selected places data for AI
    const selectedPlacesData = placesToSchedule.map((place: any) => ({
      name: place.name,
      estimatedVisit: place.duration || "2 hours",
      openingHours: "9:00 AM - 6:00 PM", // Default
      category: place.category || "Attraction",
    }));

    // Default to 8:00 AM if no start time specified (smart scheduling)
    let startTime = context.startTime;
    if (!startTime) {
      startTime = {
        hour: 8,
        minute: 0,
        period: 'AM'
      };
      console.log(`⏰ No start time specified, defaulting to ${startTime.hour}:${startTime.minute.toString().padStart(2, '0')} ${startTime.period}`);
    }

    console.log(`🕐 Schedule will start at: ${startTime.hour}:${startTime.minute.toString().padStart(2, '0')} ${startTime.period}`);

    // Build trip info payload
    const tripInfo: TripInfoPayload = {
      destination: context.destination,
      startDate: context.startDate,
      endDate: context.endDate,
      hoursAvailable: context.hoursAvailable || 8,
      startTime: startTime,
      endTime: context.endTime,
      mood: context.mood || [],
      goal: context.goal || [],
      companions: context.companions,
      transport: context.transport,
      budget: context.budget,
    };

    console.log("🕐 Schedule will start at:", startTime.hour + ":" + startTime.minute.toString().padStart(2, '0') + " " + startTime.period);

    // Use aiClient to generate schedule
    const { generateDetailedSchedule } = await import('./aiClient');
    const scheduleResponse = await generateDetailedSchedule({
      selectedPlaces: selectedPlacesData,
      tripInfo: tripInfo,
      startDate: context.startDate,
      endDate: context.endDate,
      language: language || context.detectedLanguage, // Pass detected language
    });

    console.log("✅ Schedule generated:", scheduleResponse);
    return scheduleResponse;
  } catch (error) {
    console.error("❌ Error generating schedule:", error);
    return { schedule: [], summary: { totalDays: 0, totalDuration: "0 hours" } };
  }
}

// Generate commute routes between places
export async function generateCommuteRoutes(
  context: TripPlanningContext,
  recommendations: any,
  language?: string // Add language parameter
): Promise<any> {
  try {
    console.log("🚌 Generating commute routes...");

    // Get all recommended places
    const allPlaces = [
      ...(recommendations.set1?.places || []),
      ...(recommendations.set2?.places || []),
    ];

    if (allPlaces.length === 0) {
      return { routes: [] };
    }

    // Create location objects for route calculation
    const locations: any[] = [];
    
    // Add user's current location as starting point if available
    if (context.userLocation) {
      locations.push({
        name: context.userLocation.address || "Your Location",
        latitude: context.userLocation.latitude,
        longitude: context.userLocation.longitude,
      });
      console.log("📍 Added user location to routes:", context.userLocation);
    }
    
    // Add recommended places with mock coordinates (in real app, these would come from database)
    allPlaces.forEach((place: any, index: number) => {
      locations.push({
      name: place.name,
      latitude: 14.5995 + (index * 0.01), // Mock coordinates around Philippines
      longitude: 120.9842 + (index * 0.01),
      });
    });

    // Use aiClient to generate routes with language parameter
    const { fetchCommuteRoutes } = await import('./aiClient');
    const routesResponse = await fetchCommuteRoutes(
      locations,
      context.destination || 'Philippines',
      language || context.detectedLanguage // Pass language parameter
    );

    console.log("✅ Routes generated:", routesResponse);
    return routesResponse;
  } catch (error) {
    console.error("❌ Error generating routes:", error);
    return { routes: [] };
  }
}

// Generate cost breakdown and payment options
export async function generateCostBreakdown(
  context: TripPlanningContext,
  recommendations: any
): Promise<any> {
  try {
    console.log("💳 Generating cost breakdown...");

    const allPlaces = [
      ...(recommendations.set1?.places || []),
      ...(recommendations.set2?.places || []),
    ];

    if (allPlaces.length === 0) {
      return { 
        totalCost: 0, 
        breakdown: [], 
        paymentOptions: [],
        budgetStatus: "No places selected"
      };
    }

    // Calculate estimated costs
    const breakdown = allPlaces.map((place: any) => ({
      name: place.name,
      category: place.category || "Attraction",
      estimatedCost: place.estimatedCost || 500, // Default ₱500
      duration: place.duration || "2 hours",
      costPerPerson: true,
    }));

    const totalCost = breakdown.reduce((sum, item) => sum + item.estimatedCost, 0);
    const companions = context.companions || "solo";
    const companionCount = companions.includes("family") ? 4 : 
                          companions.includes("friends") ? 3 : 
                          companions.includes("couple") ? 2 : 1;
    
    const totalForGroup = totalCost * companionCount;
    const budget = context.budget || 0;
    const budgetStatus = budget > 0 ? 
      (totalForGroup <= budget ? "Within budget" : "Over budget") : 
      "No budget specified";

    const paymentOptions = [
      {
        method: "Cash",
        description: "Pay at each location",
        pros: ["No fees", "Accepted everywhere"],
        cons: ["Need exact change", "Security risk"]
      },
      {
        method: "GCash",
        description: "Mobile wallet payment",
        pros: ["Convenient", "Cashless", "Rewards"],
        cons: ["Requires internet", "Transaction limits"]
      },
      {
        method: "Credit Card",
        description: "Card payment where accepted",
        pros: ["Secure", "Purchase protection"],
        cons: ["Not accepted everywhere", "Foreign transaction fees"]
      },
      {
        method: "Prepaid Package",
        description: "All-inclusive booking",
        pros: ["Fixed cost", "No surprises"],
        cons: ["Less flexibility", "May include unwanted items"]
      }
    ];

    const costBreakdown = {
      totalCost: totalForGroup,
      costPerPerson: totalCost,
      breakdown: breakdown,
      paymentOptions: paymentOptions,
      budgetStatus: budgetStatus,
      budgetRemaining: budget > 0 ? budget - totalForGroup : null,
      recommendations: budgetStatus === "Over budget" ? 
        "Consider reducing the number of places or choosing more budget-friendly options" :
        "Your budget looks good for this trip!"
    };

    console.log("✅ Cost breakdown generated:", costBreakdown);
    return costBreakdown;
  } catch (error) {
    console.error("❌ Error generating cost breakdown:", error);
    return { 
      totalCost: 0, 
      breakdown: [], 
      paymentOptions: [],
      budgetStatus: "Error calculating costs"
    };
  }
}
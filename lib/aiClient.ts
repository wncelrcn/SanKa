import Constants from 'expo-constants';

/**
 * AI Client using GPT-5 Nano with Responses API
 * 
 * Migration Notes:
 * - Migrated from Chat Completions API to Responses API
 * - Using gpt-5-nano model for fast, cost-effective recommendations
 * - Configured with minimal reasoning effort for fastest response times
 * - Low verbosity for concise outputs
 * - JSON format moved from response_format to text.format parameter
 * 
 * Response Structure:
 * - Response is nested in data.output array
 * - data.output[0] = reasoning item (type: "reasoning")
 * - data.output[1] = message item (type: "message")
 * - Text content is at: data.output[1].content[0].text
 */

export interface TripInfoPayload {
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
}

/**
 * Detect appropriate category based on trip context
 * This helps filter places to the most relevant category first
 */
export function detectCategoryFromTripContext(trip: TripInfoPayload): string | undefined {
  const { mood, goal, companions } = trip;
  
  // Mood-based category detection
  if (mood && mood.length > 0) {
    const moodStr = mood.join(' ').toLowerCase();
    
    if (moodStr.includes('adventure') || moodStr.includes('exciting') || moodStr.includes('thrilling')) {
      return 'Adventure';
    }
    if (moodStr.includes('relax') || moodStr.includes('peaceful') || moodStr.includes('calm')) {
      return 'Nature';
    }
    if (moodStr.includes('romantic') || moodStr.includes('intimate')) {
      return 'Romantic';
    }
    if (moodStr.includes('cultural') || moodStr.includes('historical')) {
      return 'Cultural';
    }
    if (moodStr.includes('family') || moodStr.includes('kids')) {
      return 'Family';
    }
  }
  
  // Goal-based category detection
  if (goal && goal.length > 0) {
    const goalStr = goal.join(' ').toLowerCase();
    
    if (goalStr.includes('sightseeing') || goalStr.includes('landmarks')) {
      return 'Tourist Attraction';
    }
    if (goalStr.includes('beach') || goalStr.includes('swimming')) {
      return 'Beach';
    }
    if (goalStr.includes('hiking') || goalStr.includes('nature')) {
      return 'Nature';
    }
    if (goalStr.includes('museum') || goalStr.includes('learning')) {
      return 'Cultural';
    }
    if (goalStr.includes('food') || goalStr.includes('dining')) {
      return 'Restaurant';
    }
    if (goalStr.includes('shopping')) {
      return 'Shopping';
    }
  }
  
  // Companion-based category detection
  if (companions) {
    const companionStr = companions.toLowerCase();
    
    if (companionStr.includes('family') || companionStr.includes('kids')) {
      return 'Family';
    }
    if (companionStr.includes('couple') || companionStr.includes('romantic')) {
      return 'Romantic';
    }
    if (companionStr.includes('friends') || companionStr.includes('group')) {
      return 'Entertainment';
    }
  }
  
  // Default to no specific category if no clear match
  return undefined;
}

export interface RecommendationInputPlace {
  name: string;
  address: string;
  location?: string; // Added for destination-based filtering
  category?: string;
  about?: string;
  includes?: string[];
  priceRange?: string;
  openingHours?: string;
  estimatedVisit?: string;
}

export interface RecommendationItem {
  name: string;
  reason?: string;
  suggestedTime?: string;
  dayNumber?: number;
  timeBlock?: string;
  duration?: string;
}

export interface RecommendationResponse {
  recommendations: RecommendationItem[];
}

export interface RecommendationSet {
  title: string;
  places: RecommendationItem[];
  schedule?: DaySchedule[];
}

export interface DaySchedule {
  day: number;
  date?: string;
  places: ScheduledPlace[];
  totalDuration: string;
  startTime?: string;
  endTime?: string;
}

export interface ScheduledPlace {
  name: string;
  suggestedTime: string;
  timeBlock: string;
  duration: string;
  reason?: string;
}

export interface RecommendationSetsResponse {
  set1: RecommendationSet;
  set2: RecommendationSet;
  locationMessage?: string; // Optional message about destination availability/limitations
}

export interface ScheduleGenerationRequest {
  selectedPlaces: Array<{
    name: string;
    estimatedVisit?: string;
    openingHours?: string;
    category?: string;
  }>;
  tripInfo: TripInfoPayload;
  startDate?: string;
  endDate?: string;
  language?: string; // Detected language for multilingual support
}

export interface ScheduleGenerationResponse {
  schedule: DaySchedule[];
  summary: {
    totalDays: number;
    totalDuration: string;
    timeDistribution: string;
  };
}

export async function fetchPlaceRecommendations(
  trip: TripInfoPayload,
  placesList: RecommendationInputPlace[]
): Promise<RecommendationResponse> {
  const apiKey = Constants.expoConfig?.extra?.openaiApiKey;
  
  if (!apiKey) {
    throw new Error('OpenAI API key missing. Check .env file for OPENAI_API_KEY.');
  }

  // Extract individual criteria for structured matching
  const destination = trip.destination || 'not specified';
  const startDate = trip.startDate || 'not specified';
  const endDate = trip.endDate || 'not specified';
  const hoursAvailable = trip.hoursAvailable || 'not specified';
  const moods = trip.mood?.length ? trip.mood.join(', ') : 'not specified';
  const goals = trip.goal?.length ? trip.goal.join(', ') : 'not specified';
  const companions = trip.companions || 'not specified';
  const transport = trip.transport || 'not specified';
  const budget = trip.budget || 'not specified';

  const systemMessage = `You are an expert travel recommendation engine with deep knowledge of Philippine destinations and attractions. Your task is to match places to user preferences using systematic, multi-criteria analysis.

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

Always return valid JSON with the exact structure requested.`;

  const userPrompt = `Based on the following trip information and available places, recommend the most suitable destinations.

TRIP CONTEXT:
- Destination: ${destination}
- Dates: ${startDate} to ${endDate}
- Hours Available: ${hoursAvailable}
- Mood: ${moods}
- Goals: ${goals}
- Companions: ${companions}
- Transport: ${transport}
- Budget: ${budget}

AVAILABLE PLACES (source of truth - ONLY recommend from this list):
${JSON.stringify(placesList, null, 2)}

CRITICAL: You MUST ONLY recommend places that are listed in the "AVAILABLE PLACES" section above. Do not create, invent, or suggest any other places.

Return ONLY valid JSON in this exact structure:
{
  "recommendations": [
    {
      "name": "exact place name from list",
      "reason": "detailed explanation mentioning matched criteria"
    }
  ]
}`;

  // Combine system and user prompts for Responses API
  const combinedPrompt = `${systemMessage}\n\n${userPrompt}`;

  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-5-nano',
        input: combinedPrompt,
        reasoning: { effort: 'minimal' },
        text: { 
          verbosity: 'low',
          format: { type: 'json_object' }
        }
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`OpenAI API error ${response.status}: ${errorText}`);
    }

    const data = await response.json();
    console.log('🤖 OpenAI response:', data);
    
    // Extract text from nested response structure
    const messageOutput = data.output?.find((item: any) => item.type === 'message');
    const textContent = messageOutput?.content?.find((item: any) => item.type === 'output_text');
    const content = textContent?.text;
    
    if (!content) {
      console.error('❌ No content in OpenAI response');
      console.error('Full response:', JSON.stringify(data, null, 2));
      throw new Error('No response from OpenAI');
    }

    console.log('📝 OpenAI content:', content);
    const parsedData = JSON.parse(content);
    console.log('📦 Parsed data:', parsedData);
    
    const recs = parsedData?.recommendations || [];
    
    // Validate that all recommended places exist in the database
    const validPlaces = placesList.map(p => p.name);
    const validatedRecs = recs.filter((rec: any) => {
      const isValid = validPlaces.includes(rec.name);
      if (!isValid) {
        console.warn(`⚠️ AI recommended non-database place: "${rec.name}" - removing from results`);
      }
      return isValid;
    });
    
    console.log(`✅ Validated ${validatedRecs.length} recommendations from ${recs.length} total`);
    return { recommendations: Array.isArray(validatedRecs) ? validatedRecs : [] };
  } catch (error: any) {
    console.error('Error fetching place recommendations:', error);
    throw new Error(`Failed to generate recommendations: ${error.message}`);
  }
}

export async function fetchPlaceRecommendationSets(
  trip: TripInfoPayload,
  placesList: RecommendationInputPlace[]
): Promise<RecommendationSetsResponse> {
  const apiKey = Constants.expoConfig?.extra?.openaiApiKey;
  
  if (!apiKey) {
    throw new Error('OpenAI API key missing. Check .env file for OPENAI_API_KEY.');
  }

  // Extract individual criteria for structured matching
  const destination = trip.destination || 'not specified';
  const startDate = trip.startDate || 'not specified';
  const endDate = trip.endDate || 'not specified';
  const hoursAvailable = trip.hoursAvailable || 'not specified';
  const moods = trip.mood?.length ? trip.mood.join(', ') : 'not specified';
  const goals = trip.goal?.length ? trip.goal.join(', ') : 'not specified';
  const companions = trip.companions || 'not specified';
  const transport = trip.transport || 'not specified';
  const budget = trip.budget || 'not specified';

  // CRITICAL: Filter places by user's selected destination
  let filteredPlaces = placesList;
  let locationMessage = '';
  let isLimitedPlaces = false;
  
  if (destination && destination !== 'not specified') {
    console.log(`🎯 Filtering places for destination: ${destination}`);
    
    // Filter places that match the destination (case-insensitive, partial match)
    filteredPlaces = placesList.filter(place => {
      const placeLocation = place.location?.toLowerCase() || '';
      const userDestination = destination.toLowerCase();
      
      // Check if place location contains the destination or vice versa
      return placeLocation.includes(userDestination) || userDestination.includes(placeLocation);
    });
    
    console.log(`📍 Found ${filteredPlaces.length} places matching "${destination}"`);
    
    // Handle cases where destination is not in database or has few places
    if (filteredPlaces.length === 0) {
      console.warn(`⚠️ No places found for "${destination}" in database`);
      
      // Fall back to using all places (AI will handle this gracefully)
      filteredPlaces = placesList;
      locationMessage = `Note: "${destination}" is not currently available in our database. We're showing recommendations from nearby areas that match your preferences. We're constantly adding new destinations!`;
    } else if (filteredPlaces.length < 5) {
      console.warn(`⚠️ Limited places (${filteredPlaces.length}) for "${destination}"`);
      isLimitedPlaces = true;
      locationMessage = `We currently have ${filteredPlaces.length} amazing place${filteredPlaces.length === 1 ? '' : 's'} available in ${destination}. We're working on adding more destinations soon!`;
    }
  }

  const systemMessage = `You are an expert travel recommendation engine with deep knowledge of Philippine destinations and attractions. Your task is to match places to user preferences using systematic, multi-criteria analysis.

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

Always return valid JSON with the exact structure requested.`;

  // Calculate number of days
  const calculateDays = () => {
    if (startDate && endDate && startDate !== 'not specified' && endDate !== 'not specified') {
      // Simple day counting - in production you'd want proper date parsing
      return 'multi-day trip';
    }
    return 'single-day trip';
  };

  const tripDuration = calculateDays();

  const userPrompt = `Based on the following trip information and available places, create 2 distinct sets of TIME-FEASIBLE recommendations.

TRIP CONTEXT:
- Destination: ${destination}
- Dates: ${startDate} to ${endDate}
- Hours Available per day: ${hoursAvailable} hours
- Mood: ${moods}
- Goals: ${goals}
- Companions: ${companions}
- Transport: ${transport}
- Budget: ${budget}

AVAILABLE PLACES (source of truth - ONLY recommend from this list):
${JSON.stringify(filteredPlaces, null, 2)}

CRITICAL: You MUST ONLY recommend places that are listed in the "AVAILABLE PLACES" section above. Do not create, invent, or suggest any other places.
${locationMessage ? `\n\nIMPORTANT NOTE: ${locationMessage}\n` : ''}
${isLimitedPlaces ? `
⚠️ LIMITED PLACES STRATEGY:
Since there are only ${filteredPlaces.length} places available in ${destination}:
- Set 1: Select the BEST matches for user's mood (${moods}) and goals (${goals})
- Set 2: Select DIFFERENT places from the same destination (places NOT in Set 1) to help user discover other options
- The alternative set should show variety - if Set 1 has cafes/restaurants, Set 2 could show parks/viewpoints/other categories
- DO NOT repeat the same places in both sets
- If there are too few places to fill both sets with different places, it's OK to have fewer recommendations
- Help users explore ALL available options in ${destination}, not just mood-matching ones
` : ''}

CRITICAL TIME CONSTRAINT RULES:
1. Calculate total available time: ${hoursAvailable} hours per day
2. For each place, extract the estimated visit duration from "estimatedVisit" field
3. Add 30 minutes transition time between each place
4. ONLY recommend places whose TOTAL TIME (visit + transitions) fits within ${hoursAvailable} hours
5. If trip is multi-day (${startDate} to ${endDate}), you can recommend more places across days
6. For short spontaneous trips (single day), keep recommendations tight (2-4 places max)

RECOMMENDATION STRATEGY:
- For ${hoursAvailable} hours available:
  * 2-4 hours: Recommend 1-2 quick places (cafes, viewpoints, short activities)
  * 4-6 hours: Recommend 2-3 moderate places (museums, parks, beaches)
  * 6-8 hours: Recommend 3-4 full places (mix of activities)
  * 8+ hours: Recommend 4-5 places (full day itinerary)
  
- Parse "openingHours" to ensure places are open during trip dates
- Check "estimatedVisit" to ensure realistic time allocation
- Consider time of day preferences:
  * Morning (8 AM - 12 PM): Museums, markets, outdoor activities, churches, hiking
  * Afternoon (12 PM - 5 PM): Beaches, parks, shopping, dining, sightseeing
  * Evening (5 PM - 9 PM): Restaurants, entertainment, sunset views, night markets

BUDGET & MOOD MATCHING:
- Stay within ₱${budget} budget constraint
- Match mood: ${moods}
- Achieve goals: ${goals}
- Suitable for: ${companions}

OUTPUT REQUIREMENTS:
- Create 2 distinct sets that BOTH fit time constraints
- Set 1: Primary recommendations (best match for preferences + time)
- Set 2: Alternative options (different vibe, still feasible)
- ⚠️ CRITICAL: No place should appear in BOTH sets - each place can only be in Set 1 OR Set 2
${isLimitedPlaces ? `- Since places are limited, Set 2 should showcase the OTHER available places in ${destination} for variety and discovery\n` : ''}- Each place MUST include timeBlock and duration for scheduling
- VERIFY total time doesn't exceed ${hoursAvailable} hours per day

TITLE PERSONALIZATION RULES:
- For set1 "title": Create a warm, conversational header that reflects the user's selected moods (${moods})
  * Examples: 
    - If moods include "relaxing, peaceful": "Here are some relaxing, peaceful experiences you might enjoy"
    - If moods include "adventurous, exciting": "Here are some adventurous, exciting places for you"
    - If moods include "romantic, intimate": "Here are some romantic, intimate spots perfect for you two"
    - If moods include "cultural, educational": "Here are some cultural, educational experiences we think you'll love"
  * Keep it natural, friendly, and aligned with their emotional preferences
  * Use "you" or "you might" to make it personal
  * Avoid robotic phrases like "Primary Recommendations"

- For set2 "title": Use a friendly, inviting alternative phrasing
  * Examples:
    - "Here are other places you might like..."
    - "You might also enjoy these spots..."
    - "Some other great options for you..."
    - "More experiences worth considering..."
  * Keep it conversational and human-like
  * Avoid static labels like "Alternative Options"

Return ONLY valid JSON in this exact structure:
{
  "set1": {
    "title": "[PERSONALIZED conversational header reflecting user's moods]",
    "places": [
      {
        "name": "exact place name from list",
        "reason": "detailed explanation including why it fits the time constraint",
        "timeBlock": "Morning" | "Afternoon" | "Evening",
        "duration": "X hours" (parse from estimatedVisit or estimate)
      }
    ]
  },
  "set2": {
    "title": "[FRIENDLY alternative phrasing, conversational]",
    "places": [
      {
        "name": "exact place name from list",
        "reason": "explanation including time feasibility",
        "timeBlock": "Morning" | "Afternoon" | "Evening",
        "duration": "X hours"
      }
    ]
  }
}`;

  // Combine system and user prompts for Responses API
  const combinedPrompt = `${systemMessage}\n\n${userPrompt}`;

  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-5-nano',
        input: combinedPrompt,
        reasoning: { effort: 'minimal' },
        text: { 
          verbosity: 'low',
          format: { type: 'json_object' }
        }
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`OpenAI API error ${response.status}: ${errorText}`);
    }

    const data = await response.json();
    console.log('🤖 OpenAI response:', data);
    
    // Extract text from nested response structure
    const messageOutput = data.output?.find((item: any) => item.type === 'message');
    const textContent = messageOutput?.content?.find((item: any) => item.type === 'output_text');
    const content = textContent?.text;
    
    if (!content) {
      console.error('❌ No content in OpenAI response');
      console.error('Full response:', JSON.stringify(data, null, 2));
      throw new Error('No response from OpenAI');
    }

    console.log('📝 OpenAI content:', content);
    const parsedData = JSON.parse(content);
    console.log('📦 Parsed data:', parsedData);
    
    const set1Data = parsedData?.set1 || { title: "Primary Recommendations", places: [] };
    const set2Data = parsedData?.set2 || { title: "Alternative Options", places: [] };

    // Validate that all recommended places exist in the filtered database
    const validPlaces = filteredPlaces.map(p => p.name);
    
    const validatePlaces = (places: any[]) => {
      return places.filter((place: any) => {
        const isValid = validPlaces.includes(place.name);
        if (!isValid) {
          console.warn(`⚠️ AI recommended non-database place: "${place.name}" - removing from results`);
        }
        return isValid;
      });
    };

    const validatedSet1Places = validatePlaces(Array.isArray(set1Data.places) ? set1Data.places : []);
    const validatedSet2Places = validatePlaces(Array.isArray(set2Data.places) ? set2Data.places : []);

    console.log(`✅ Validated Set1: ${validatedSet1Places.length} places, Set2: ${validatedSet2Places.length} places`);

    return {
      set1: {
        title: set1Data.title || "Primary Recommendations",
        places: validatedSet1Places,
        schedule: [] // Schedule will be generated dynamically based on user selections
      },
      set2: {
        title: set2Data.title || "Alternative Options",
        places: validatedSet2Places,
        schedule: [] // Schedule will be generated dynamically based on user selections
      },
      locationMessage: locationMessage || undefined // Include message if destination is unknown/limited
    };
  } catch (error: any) {
    console.error('Error fetching place recommendation sets:', error);
    throw new Error(`Failed to generate recommendation sets: ${error.message}`);
  }
}

// Helper function to calculate distance between two coordinates (Haversine formula)
function calculateDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Earth's radius in kilometers
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // Distance in kilometers
}

export interface CommuteLocation {
  name: string;
  latitude: number;
  longitude: number;
}

export interface CommuteRoute {
  from: string;
  to: string;
  transportType: string;
  duration: string;
  price: string;
  details: string;
  steps?: string[];
  distance?: string;
}

export interface CommuteRoutesResponse {
  routes: CommuteRoute[];
}

export async function fetchCommuteRoutes(
  locations: CommuteLocation[],
  destination: string = 'Bacoor City, Cavite',
  language?: string // Add language parameter
): Promise<CommuteRoutesResponse> {
  const apiKey = Constants.expoConfig?.extra?.openaiApiKey;
  
  if (!apiKey) {
    throw new Error('OpenAI API key missing. Check .env file for OPENAI_API_KEY.');
  }

  // Calculate distances and create route pairs
  const routesWithDistances: Array<{
    from: string;
    to: string;
    distance: number;
    fromCoords: { lat: number; lon: number };
    toCoords: { lat: number; lon: number };
  }> = [];
  
  for (let i = 0; i < locations.length - 1; i++) {
    const from = locations[i];
    const to = locations[i + 1];
    const distance = calculateDistance(from.latitude, from.longitude, to.latitude, to.longitude);
    routesWithDistances.push({
      from: from.name,
      to: to.name,
      distance: distance,
      fromCoords: { lat: from.latitude, lon: from.longitude },
      toCoords: { lat: to.latitude, lon: to.longitude }
    });
  }

  // Extract location context from places
  const locationContext = locations
    .map(loc => {
      // Get the location/municipality from the name or coordinates
      const parts = loc.name.split(',');
      const municipality = parts.length > 1 ? parts[parts.length - 1].trim() : destination;
      return `"${loc.name}" is in ${municipality}`;
    })
    .join('\n');

  // Determine area type and available transport modes
  const destLower = destination.toLowerCase();
  
  // Metro Manila cities (MRT/LRT available)
  const isMetroManila = destLower.includes('manila') || 
                        destLower.includes('quezon city') || destLower.includes('qc') ||
                        destLower.includes('makati') || destLower.includes('pasig') ||
                        destLower.includes('taguig') || destLower.includes('pasay') ||
                        destLower.includes('mandaluyong') || destLower.includes('marikina') ||
                        destLower.includes('caloocan') || destLower.includes('malabon') ||
                        destLower.includes('navotas') || destLower.includes('valenzuela') ||
                        destLower.includes('paranaque') || destLower.includes('las pinas') ||
                        destLower.includes('muntinlupa') || destLower.includes('san juan');
  
  // Highly urbanized cities outside NCR (has organized public transport, malls, terminals)
  const isUrbanCity = destLower.includes('cebu') || destLower.includes('davao') ||
                      destLower.includes('cagayan de oro') || destLower.includes('iloilo') ||
                      destLower.includes('bacolod') || destLower.includes('baguio') ||
                      destLower.includes('tagaytay') || destLower.includes('antipolo') ||
                      destLower.includes('dasmarinas') || destLower.includes('bacoor') ||
                      destLower.includes('general trias') || destLower.includes('imus') ||
                      destLower.includes('cavite city') || destLower.includes('laguna') ||
                      destLower.includes('bulacan') || destLower.includes('pampanga') ||
                      destLower.includes('batangas city') || destLower.includes('lipa') ||
                      destLower.includes('zamboanga') || destLower.includes('general santos');
  
  // Determine area classification
  let areaType = 'PROVINCIAL'; // Default
  let transportModes = 'Jeepney, Bus, Van, Tricycle';
  
  if (isMetroManila) {
    areaType = 'METRO MANILA';
    transportModes = 'MRT/LRT, Bus, Jeepney, Tricycle';
  } else if (isUrbanCity) {
    areaType = 'URBAN CITY';
    transportModes = 'Bus, Jeepney, Van, Tricycle, Taxi/Grab';
  }

  // Determine language for response
  const getLanguageName = (langCode: string): string => {
    const languageNames: { [key: string]: string } = {
      'ja': 'Japanese (日本語)',
      'ko': 'Korean (한국어)',
      'zh': 'Chinese (中文)',
      'tl': 'Tagalog',
      'ceb': 'Cebuano',
      'es': 'Spanish (Español)',
      'vi': 'Vietnamese (Tiếng Việt)',
      'th': 'Thai (ไทย)',
      'id': 'Indonesian (Bahasa Indonesia)',
      'ms': 'Malay (Bahasa Melayu)',
    };
    return languageNames[langCode] || 'English';
  };

  const languageInstruction = language && language !== 'en' && language !== 'en-PH' 
    ? `\n\n🌐 LANGUAGE REQUIREMENT:\n- Generate ALL text fields (details, steps) in ${getLanguageName(language)}\n- Keep technical terms (MRT, LRT, Jeepney, Bus, etc.) as-is\n- Keep currency symbols (₱) as-is\n- Translate descriptions, instructions, and action verbs\n`
    : '';

  const prompt = `Filipino Transportation Expert for ${destination}, Philippines.${languageInstruction}

═══════════════════════════════════════════════════════════════
📍 LOCATION CONTEXT
═══════════════════════════════════════════════════════════════
${locationContext}
Area Classification: ${areaType === 'METRO MANILA' ? '🏙️ METRO MANILA' : areaType === 'URBAN CITY' ? '🌆 URBAN CITY' : '🌾 PROVINCIAL'}
Available Transport: ${transportModes}

═══════════════════════════════════════════════════════════════
🗺️ ROUTES TO CREATE (with actual distances)
═══════════════════════════════════════════════════════════════
${routesWithDistances.map((r, i) => `${i + 1}. "${r.from}" → "${r.to}" — ${r.distance.toFixed(2)} km`).join('\n')}

═══════════════════════════════════════════════════════════════
⚠️ CRITICAL RULES - MUST FOLLOW
═══════════════════════════════════════════════════════════════

🚫 WALKING RULES (STRICTLY ENFORCE):
- ONLY suggest walking if distance is < 0.5 km
- Walking speed: 5 km/h average
- Calculate time: (distance in km / 5) * 60 = minutes
- If > 0.5 km → MUST use motorized transport (tricycle/jeep/bus)
- NEVER suggest "5 mins" for 29 km - that's IMPOSSIBLE

🚗 TRANSPORT MODE SELECTION (based on distance):
- 0.0 - 0.5 km: Walking (5-10 mins)
- 0.5 - 2.0 km: Tricycle (10-15 mins, ₱10-20)
- 2.0 - 5.0 km: Tricycle or Jeepney (15-30 mins, ₱13-25)
- 5.0 - 15 km: Jeepney or Bus (30-60 mins, ₱20-40)
- 15 - 30 km: Bus or Van (60-90 mins, ₱40-80)
- 30+ km: Bus or Van + transfers (2-3+ hours, ₱80-150)

⏱️ DURATION CALCULATION (REALISTIC):
- Use Philippine traffic conditions
- Add waiting time (5-15 mins for public transport)
- Format: "X mins" or "X-Y hours"
- Examples:
  ✅ "45-60 mins" for 15 km jeepney
  ✅ "1.5-2 hours" for 30 km bus
  ❌ "5 mins" for 29 km (IMPOSSIBLE)

🚍 TRANSPORT TYPE SELECTION BY AREA:

${areaType === 'METRO MANILA' ? `
🏙️ METRO MANILA (${destination}):
- 0-2 km: Walking/Tricycle
- 2-10 km: Jeepney, Bus, or MRT/LRT (prefer trains for major routes)
- 10+ km: Bus, MRT/LRT, or combination
- Train Lines Available:
  • LRT-1: Baclaran ↔ Roosevelt (along Taft Ave, Rizal Ave)
  • LRT-2: Recto ↔ Antipolo (along Marcos Highway)
  • MRT-3: North Avenue ↔ Taft (along EDSA)
  • PNR: Tutuban ↔ Alabang (limited service)
- Major Bus Routes: EDSA Carousel, Coastal Road, C5
` : areaType === 'URBAN CITY' ? `
🌆 URBAN CITY (${destination}):
- 0-2 km: Walking/Tricycle
- 2-5 km: Tricycle or Jeepney (tricycles more common than Metro Manila)
- 5-15 km: Jeepney or modern jeepney routes
- 15-30 km: Bus or UV Express vans to nearby towns
- 30+ km: Provincial buses or vans
- NO TRAINS (unless near PNR South Line: Calamba, Sta. Rosa, Biñan)
- Ride-hailing: Grab/taxi available in city centers
- Use city-specific jeepney routes (e.g., Cebu: 01K, 04L; Davao: numbered routes)
` : `
🌾 PROVINCIAL/RURAL (${destination}):
- 0-2 km: Walking/Tricycle (tricycle is PRIMARY transport)
- 2-5 km: Tricycle (can travel longer distances than in cities)
- 5-15 km: Jeepney or Multicab
- 15-30 km: Jeepney or provincial bus
- 30+ km: Provincial bus or van
- NO TRAINS
- Limited ride-hailing (Grab may not be available)
- Tricycles can do longer trips (up to 10km) at negotiated rates
- Jeepneys follow town-to-town routes (less frequent than cities)
`}

🎯 JEEPNEY/BUS SIGNBOARD RULES:
1. Analyze municipalities from LOCATION CONTEXT above
2. Use signboard that goes FROM origin TOWARD destination
3. Examples:
   - Bacoor → Dasmariñas = "DASMA" or "DASMARIÑAS" jeep
   - Dasmariñas → Bacoor = "BACOOR" or "ZAPOTE" jeep  
   - Within same city = use barangay or landmark
   - To Manila = "BACLARAN", "ALABANG", "LAWTON"
4. If no direct jeepney exists → suggest tricycle to terminal, then transfer

📝 STEPS FORMAT (MUST BE SPECIFIC, NOT GENERIC):
✅ GOOD (specific transport and action):
   - "Ride tricycle to highway"
   - "Board Dasmariñas jeep"
   - "Alight at City Hall"
   - "Take MRT-3 to Ayala"

❌ BAD (too generic or self-explanatory):
   - "Walk straight" (WHERE? which road?)
   - "Turn left to Plaza" (obvious/unnecessary)
   - "Reach destination" (redundant)
   - "Go to terminal" (which terminal?)

STEP REQUIREMENTS:
- 2-4 steps maximum
- Each step max 5 words
- Must include: WHERE to go, WHAT transport to take, WHERE to get off
- Skip obvious steps like "reach destination"

═══════════════════════════════════════════════════════════════
📋 REQUIRED JSON FORMAT
═══════════════════════════════════════════════════════════════
{
  "routes": [
    {
      "from": "exact origin name",
      "to": "exact destination name",
      "transportType": "Walking" OR "Tricycle" OR "Jeepney" OR "Bus" OR "Van" OR "MRT-3" OR "Tricycle + Jeepney",
      "duration": "realistic time based on distance",
      "price": "₱XX" OR "Free",
      "details": "concise route description (10-15 words)",
      "steps": [
        "Specific action with transport",
        "Board specific vehicle/route",
        "Alight at specific location"
      ]
    }
  ]
}

═══════════════════════════════════════════════════════════════
✓ PRE-RESPONSE VERIFICATION CHECKLIST
═══════════════════════════════════════════════════════════════
Before generating response, verify:
1. ✓ Is walking ONLY used for < 0.5 km?
2. ✓ Is duration realistic for the distance? (not "5 mins" for 29 km)
3. ✓ Does transport mode match the area type?
4. ✓ Do signboards match the direction and municipalities?
5. ✓ Are steps specific (not generic like "walk straight")?
6. ✓ Is price realistic for distance and transport type?
7. ✓ Does each step include WHERE and WHAT?

Return ONLY valid JSON with exactly ${routesWithDistances.length} route(s). NO explanations outside JSON.`;

  const systemMessage = `You are a Philippine Transportation Calculator and Route Planner.

CRITICAL CAPABILITIES:
1. PHYSICS & MATH: Calculate realistic travel times based on actual distances
   - Walking: 5 km/h → 1 km = 12 minutes
   - Tricycle: 20-30 km/h with stops
   - Jeepney/Bus: 15-25 km/h in traffic
   - Train: 30-40 km/h average with stops

2. DISTANCE LOGIC: NEVER suggest walking for long distances
   - < 0.5 km = Walking acceptable
   - ≥ 0.5 km = MUST use motorized transport
   - 29 km = CANNOT be "5 mins walking" - IMPOSSIBLE

3. TRANSPORT AVAILABILITY: Know what exists where
   - Metro Manila (NCR): MRT/LRT trains, buses, jeepneys, tricycles
   - Urban Cities (Cebu, Davao, Baguio, Cavite cities, etc.): buses, jeepneys, vans, tricycles, Grab
   - Provincial/Rural: tricycles (primary), jeepneys, buses, vans (NO trains, limited Grab)

4. SIGNBOARD ACCURACY: Use real jeepney routes
   - Analyze municipality names from location context
   - Match signboard to actual direction of travel
   - Don't use generic signboards that don't match route

5. STEP SPECIFICITY: Provide actionable steps, not generic directions
   - Include: WHAT transport, WHERE to board, WHERE to alight
   - Avoid: "walk straight", "turn left", "reach destination"

YOUR OUTPUT MUST:
- Calculate duration based on actual distance and transport speed
- Choose transport mode appropriate for distance
- Use realistic prices for distance and transport type
- Provide specific, actionable steps (not generic directions)
- Return ONLY valid JSON, nothing else`;

  // Combine system and user prompts for Responses API
  const combinedPrompt = `${systemMessage}\n\n${prompt}`;

  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-5-nano',
        input: combinedPrompt,
        reasoning: { effort: 'minimal' },
        text: { 
          verbosity: 'low',
          format: { type: 'json_object' }
        }
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ OpenAI API error:', response.status, errorText);
      throw new Error(`OpenAI API error ${response.status}: ${errorText}`);
    }

    const data = await response.json();
    console.log('🤖 OpenAI full response:', JSON.stringify(data, null, 2));
    
    // Extract text from nested response structure
    const messageOutput = data.output?.find((item: any) => item.type === 'message');
    console.log('📨 Message output:', JSON.stringify(messageOutput, null, 2));
    
    const textContent = messageOutput?.content?.find((item: any) => item.type === 'output_text');
    console.log('📄 Text content object:', JSON.stringify(textContent, null, 2));
    
    const content = textContent?.text;
    
    if (!content) {
      console.error('❌ No content in OpenAI response');
      console.error('Full response structure:', JSON.stringify(data, null, 2));
      console.error('Message output:', messageOutput);
      console.error('Text content:', textContent);
      throw new Error('No response from OpenAI - content extraction failed. Check response structure.');
    }

    console.log('📝 OpenAI raw content:', content);
    
    let parsedData;
    try {
      parsedData = JSON.parse(content);
      console.log('📦 Successfully parsed data:', JSON.stringify(parsedData, null, 2));
    } catch (parseError: any) {
      console.error('❌ JSON parse error:', parseError.message);
      console.error('Content that failed to parse:', content);
      throw new Error(`Failed to parse OpenAI response as JSON: ${parseError.message}`);
    }
    
    // Handle both "routes" (array) and "route" (single object) from OpenAI
    let routes = parsedData?.routes || [];
    if (routes.length === 0 && parsedData?.route) {
      console.log('🔄 Converting single route to array');
      routes = [parsedData.route];
    }

    console.log('📍 AI returned routes:', routes.length > 0 ? JSON.stringify(routes, null, 2) : '[]');
    console.log('📍 Expected routes:', routesWithDistances.map(r => `${r.from} → ${r.to}`));

    // Helper function to check if two location names match (flexible matching)
    const locationsMatch = (name1: string, name2: string): boolean => {
      const n1 = name1.trim().toLowerCase();
      const n2 = name2.trim().toLowerCase();
      
      // Exact match
      if (n1 === n2) return true;
      
      // Check for "current location" variations
      const currentLocationVariations = [
        'your current location',
        'current location',
        'starting point',
        'start location',
        'your location',
        'origin'
      ];
      
      const isN1Current = currentLocationVariations.some(v => n1.includes(v));
      const isN2Current = currentLocationVariations.some(v => n2.includes(v));
      
      if (isN1Current && isN2Current) return true;
      
      // Check if one contains the other (for partial matches)
      if (n1.includes(n2) || n2.includes(n1)) return true;
      
      return false;
    };

    // Validate that routes match our expected pairs (flexible matching)
    const validatedRoutes = routes.filter((route: CommuteRoute, index: number) => {
      if (index >= routesWithDistances.length) {
        console.warn('⚠️ AI returned extra routes, ignoring');
        return false;
      }
      const expected = routesWithDistances[index];
      
      const fromMatches = locationsMatch(route.from || '', expected.from);
      const toMatches = locationsMatch(route.to || '', expected.to);
      
      const isValid = fromMatches && toMatches;
      if (!isValid) {
        console.warn(`⚠️ Route mismatch - Expected: "${expected.from}" → "${expected.to}", Got: "${route.from}" → "${route.to}"`);
      } else {
        console.log(`✅ Route matched: "${route.from}" → "${route.to}"`);
      }
      return isValid;
    });

    // Add distance information to routes
    const routesWithDistanceInfo = validatedRoutes.map((route: CommuteRoute, index: number) => {
      if (index < routesWithDistances.length) {
        return {
          ...route,
          distance: `${routesWithDistances[index].distance.toFixed(2)} km`
        };
      }
      return route;
    });

    // If validation filtered out all routes but we have routes from AI, use them anyway
    if (routesWithDistanceInfo.length === 0 && routes.length > 0) {
      console.warn('⚠️ All routes filtered out by validation, using original AI routes with distance info');
      // Add distance info to original routes
      const routesWithFallbackDistance = routes.slice(0, routesWithDistances.length).map((route: CommuteRoute, index: number) => {
        if (index < routesWithDistances.length) {
          return {
            ...route,
            distance: `${routesWithDistances[index].distance.toFixed(2)} km`
          };
        }
        return route;
      });
      return { routes: routesWithFallbackDistance };
    }

    // If we still have no routes at all, log detailed error
    if (routesWithDistanceInfo.length === 0) {
      console.error('❌ NO ROUTES GENERATED!');
      console.error('AI returned routes array:', routes);
      console.error('Parsed data:', parsedData);
      console.error('Expected routes:', routesWithDistances.map(r => `${r.from} → ${r.to}`));
      
      // Return empty routes to prevent crash
      console.error('⚠️ Returning empty routes array to prevent crash');
    }

    console.log('✅ Returning validated routes:', routesWithDistanceInfo.length);
    return { routes: routesWithDistanceInfo };
  } catch (error: any) {
    console.error('Error fetching commute routes:', error);
    throw new Error(`Failed to generate commute routes: ${error.message}`);
  }
}

/**
 * Generate detailed time schedule based on user's selected places
 * This is called AFTER user selects places from recommendations
 */
export async function generateDetailedSchedule(
  request: ScheduleGenerationRequest
): Promise<ScheduleGenerationResponse> {
  const apiKey = Constants.expoConfig?.extra?.openaiApiKey;
  
  if (!apiKey) {
    throw new Error('OpenAI API key missing. Check .env file for OPENAI_API_KEY.');
  }

  const { selectedPlaces, tripInfo, startDate, endDate, language } = request;
  
  const hoursAvailable = tripInfo.hoursAvailable || 8;
  const minutesPerDay = hoursAvailable * 60;
  
  // Helper to get language name for instructions
  const getLanguageName = (langCode: string): string => {
    const languageNames: { [key: string]: string } = {
      'ja': 'Japanese (日本語)',
      'ko': 'Korean (한국어)',
      'zh': 'Chinese (中文)',
      'tl': 'Tagalog',
      'ceb': 'Cebuano',
      'es': 'Spanish (Español)',
      'vi': 'Vietnamese (Tiếng Việt)',
      'th': 'Thai (ภาษาไทย)',
      'id': 'Indonesian (Bahasa Indonesia)',
      'ms': 'Malay (Bahasa Melayu)',
      'en-PH': 'English',
      'en': 'English',
    };
    return languageNames[langCode] || 'English';
  };
  
  // Calculate if multi-day or single day
  const isMultiDay = startDate && endDate && startDate !== endDate;
  
  // Format start and end times
  const formatTime = (timeObj?: { hour: number; minute: number; period: string }) => {
    if (!timeObj) return null;
    return `${timeObj.hour}:${timeObj.minute.toString().padStart(2, '0')} ${timeObj.period}`;
  };
  
  const startTimeFormatted = formatTime(tripInfo.startTime);
  const endTimeFormatted = formatTime(tripInfo.endTime);
  
  // Calculate number of days for multi-day trips
  const calculateDays = () => {
    if (!isMultiDay) return 1;
    // Simple estimation - in production you'd want proper date parsing
    try {
      const start = new Date(startDate!);
      const end = new Date(endDate!);
      const diffTime = Math.abs(end.getTime() - start.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return diffDays + 1; // Include both start and end days
    } catch {
      return 1;
    }
  };
  
  const totalDays = calculateDays();
  
  const systemMessage = `You are an expert travel scheduler specializing in creating realistic, time-optimized itineraries for the Philippines.

Your task is to create a detailed day-by-day schedule for the places the user has selected.

${language && language !== 'en' && language !== 'en-PH' ? `
🌐 LANGUAGE INSTRUCTION:
- Generate ALL text fields (especially the "reason" field for each place) in ${getLanguageName(language)}
- The "reason" field must explain why visiting this place at this time makes sense
- Keep place names and technical terms as-is (e.g., "People's Park in the Sky")
- Examples of "reason" field in ${getLanguageName(language)}:
  * For morning viewpoint: Explain it's best visited early in ${getLanguageName(language)}
  * For lunch restaurant: Explain timing for meal in ${getLanguageName(language)}
  * For afternoon beach: Explain weather/crowd reasons in ${getLanguageName(language)}
` : ''}

SCHEDULING RULES:
1. ${isMultiDay 
    ? `For MULTI-DAY trips (${totalDays} days total):
   - Day 1 starts at the specified START TIME (${startTimeFormatted || '8:00 AM'})
   - Middle days: Full day activities (typically 8:00 AM - 6:00 PM)
   - Last day ends at the specified END TIME (${endTimeFormatted || '5:00 PM'})
   - DISTRIBUTE places EVENLY across all ${totalDays} days
   - Each day should have 2-4 places depending on visit durations
   - Balance the schedule so no single day is too packed or too empty
   - Total available time: ${hoursAvailable} hours across entire trip`
    : `For SINGLE-DAY trips:
   - Start at: ${startTimeFormatted || '8:00 AM'}
   - End by: ${endTimeFormatted || '5:00 PM'}
   - Fit all places within this ${hoursAvailable}-hour window
   - Keep schedule realistic and not too rushed`}

2. **SMART TRANSITION TIMES** - Optimize intervals based on context:
   - Same area/walking distance: 15 minutes
   - Nearby (5-10km): 20-30 minutes
   - Far apart (10-20km): 30-45 minutes
   - Very far (20km+): 45-60 minutes
   - DEFAULT: 30 minutes if distance unknown
   - DO NOT add unnecessary long gaps - keep schedule flowing smoothly

3. **CONTINUOUS FLOW** - Schedule should flow naturally:
   - Minimize idle time between places
   - If a place visit ends at 11:30 AM, next place should start around 11:45 AM or 12:00 PM
   - NO gaps longer than 1 hour unless for planned meal breaks
   - Exception: Lunch break (12:00-1:00 PM) can be a natural 30-60 min gap

4. Respect each place's opening hours and best visiting times
5. Consider estimated visit duration for each place accurately
6. Group places logically by:
   - Geographic proximity (minimize travel time)
   - Time of day suitability (morning places first, etc.)
   - Natural flow (e.g., breakfast → attraction → lunch → beach → dinner)

TIME BLOCK CATEGORIES:
- Early Morning (6 AM - 9 AM): Sunrise viewpoints, early hikes, fresh markets
- Morning (9 AM - 12 PM): Museums, churches, historical sites, nature parks
- Lunch Time (12 PM - 1:30 PM): Restaurants, cafes, food stops
- Early Afternoon (1:30 PM - 3:30 PM): Indoor attractions, shopping, lighter activities
- Late Afternoon (3:30 PM - 6 PM): Beaches, parks, outdoor recreation, sunset spots
- Evening (6 PM - 9 PM): Dinner restaurants, entertainment, night markets

REALISTIC TIMING & SMART INTERVALS:
- Parse "estimatedVisit" field accurately (e.g., "2-3 hours" → use 2.5 hours, "1.5 hours" → use 1.5 hours)
- If no estimate provided, use these category-specific defaults:
  * Museums/Churches/Historical Sites: 1-1.5 hours
  * Large Beaches/Parks: 2-3 hours
  * Restaurants (meal time): 1-1.5 hours
  * Shopping/Markets: 1.5-2 hours
  * Viewpoints/Overlooks: 30-45 minutes
  * Small attractions: 45 minutes - 1 hour

- **INTELLIGENT TRAVEL TIME** between places:
  * If places are in the same complex/building: 5-10 minutes
  * Walking distance in same area: 15 minutes
  * Short drive (5-10km): 20-30 minutes
  * Medium drive (10-20km): 30-45 minutes
  * Long drive (20km+): 45-60 minutes
  * **DEFAULT if unknown: 30 minutes**

- **OPTIMAL SCHEDULING**:
  * Back-to-back scheduling when logical (e.g., museum 9:00-10:30 AM → nearby cafe 10:45-11:45 AM)
  * Natural meal breaks: 12:00-1:00 PM for lunch, 6:00-7:00 PM for dinner
  * Avoid unnecessary gaps - if Place A ends at 2:30 PM, Place B should start around 2:45-3:00 PM
  * Only add longer breaks if realistic (driving between distant locations)

EXAMPLE OF SMART SCHEDULING:
❌ BAD (too much idle time):
- Museum: 9:00 AM - 11:00 AM
- [2 hour gap]
- Lunch: 1:00 PM - 2:00 PM

✅ GOOD (optimized flow):
- Museum: 9:00 AM - 11:00 AM
- Nearby Cafe: 11:20 AM - 12:20 PM
- Beach: 12:50 PM - 3:30 PM
- Viewpoint: 4:00 PM - 5:00 PM

CRITICAL FOR MULTI-DAY TRIPS:
- You have ${selectedPlaces.length} places to schedule across ${totalDays} day(s)
- Target: ${Math.ceil(selectedPlaces.length / totalDays)} places per day
- **MANDATORY**: EVERY SINGLE DAY (Day 1 through Day ${totalDays}) MUST have at least 1 place assigned
- **DISTRIBUTE EVENLY**: Spread places across ALL ${totalDays} days - DO NOT leave any day empty
- DO NOT pack all places into Day 1 and leave other days without activities
- EACH PLACE CAN ONLY BE SCHEDULED ONCE - do not repeat places across different days
- If you schedule a place on Day 1, it CANNOT appear on Day 2, Day 3, etc.
- Ensure each place from the list appears EXACTLY ONCE in the entire schedule
- If there are fewer places than days, still create entries for all days with at least 1 place each until places run out

${selectedPlaces.length < totalDays * 2 ? `
⚠️ WARNING: User selected only ${selectedPlaces.length} places for a ${totalDays}-day trip.
This is quite sparse (less than 2 places per day on average).
You can still create a schedule, but note in the summary that the user might want to add more places.
` : ''}

Always return valid JSON with the exact structure requested.`;

  const userPrompt = `Create a detailed schedule for the following selected places:

SELECTED PLACES (${selectedPlaces.length} total):
${JSON.stringify(selectedPlaces, null, 2)}

TRIP DETAILS:
- Start Date: ${startDate || 'Today'}
- End Date: ${endDate || startDate || 'Same day'}
- Number of Days: ${totalDays}
- Trip Type: ${isMultiDay ? `Multi-day trip (${totalDays} days)` : 'Single-day / Spontaneous trip'}
${isMultiDay 
  ? `- Day 1 starts at: ${startTimeFormatted || '8:00 AM'}
- Last day (Day ${totalDays}) ends at: ${endTimeFormatted || '5:00 PM'}
- Middle days: Full day activities (typically 8:00 AM - 6:00 PM)
- Total time available: ${hoursAvailable} hours across entire trip`
  : `- Starts at: ${startTimeFormatted || '8:00 AM'}
- Ends at: ${endTimeFormatted || '5:00 PM'}
- Total time available: ${hoursAvailable} hours`}
- Transport: ${tripInfo.transport || 'Not specified'}

CRITICAL REQUIREMENTS:
1. You MUST create a ${totalDays}-day schedule with EXACTLY ${totalDays} day objects in the "schedule" array
2. **EVERY DAY MUST HAVE PLACES**: Do NOT create any day with an empty "places" array
3. DISTRIBUTE the ${selectedPlaces.length} places across ALL ${totalDays} days as evenly as possible
4. EACH PLACE MUST APPEAR EXACTLY ONCE - NO DUPLICATES across different days
5. Target: approximately ${Math.ceil(selectedPlaces.length / totalDays)} places per day (minimum 1 place per day)
6. **SMART TIME SLOTS**: Assign specific, optimized time slots (e.g., "8:00 AM - 10:00 AM" → "10:20 AM - 12:00 PM")
   - Minimize gaps between activities (15-30 min transitions)
   - Natural flow with minimal idle time
   - Continuous schedule without unnecessary long breaks
${isMultiDay 
  ? `7. Day 1 MUST start activities at or after ${startTimeFormatted || '8:00 AM'}
8. Day ${totalDays} MUST end activities at or before ${endTimeFormatted || '5:00 PM'}
9. Each day should have a balanced, flowing mix of activities
10. **ZERO EMPTY DAYS ALLOWED**: Every day from Day 1 to Day ${totalDays} must have at least one place`
  : `7. All activities must fit between ${startTimeFormatted || '8:00 AM'} and ${endTimeFormatted || '5:00 PM'}
8. Keep the schedule realistic, flowing, and enjoyable`}
11. Use intelligent transition times (15-45 min based on distance, NOT fixed 30 min)
12. Respect opening hours and best visiting times
13. Create a logical, continuous, enjoyable flow

${selectedPlaces.length < totalDays * 2 ? `
⚠️ SPARSE SCHEDULE NOTICE:
- User selected ${selectedPlaces.length} places for ${totalDays} days (less than 2 per day)
- Distribute them as best as possible
- In the summary, mention: "Consider adding more places to maximize your ${totalDays}-day trip"
` : ''}

${isMultiDay ? `
MULTI-DAY SCHEDULING EXAMPLE (SMART INTERVALS):
If you have 6 places and 2 days:
✅ CORRECT FLOW:
Day 1 (starting ${startTimeFormatted || '8:00 AM'}):
- Place 1: 8:00 AM - 10:00 AM
- Place 2: 10:20 AM - 12:00 PM (20 min travel)
- Lunch: 12:15 PM - 1:15 PM
- Place 3: 1:30 PM - 4:00 PM (15 min travel)
End: 4:00 PM

Day 2 (full day):
- Place 4: 8:00 AM - 10:30 AM
- Place 5: 11:00 AM - 1:00 PM (30 min travel)
- Lunch: 1:15 PM - 2:00 PM
- Place 6: 2:20 PM - 4:30 PM (20 min travel)
End: 4:30 PM (before ${endTimeFormatted || '5:00 PM'})

❌ WRONG (too much idle time):
Day 1:
- Place 1: 8:00 AM - 10:00 AM
- [1 hour gap - unnecessary!]
- Place 2: 11:00 AM - 1:00 PM
- [2 hour gap - too long!]
- Place 3: 3:00 PM - 5:00 PM

❌ ALSO WRONG (uneven distribution):
- Day 1: 6 places (all places on first day)
- Day 2: [] (empty - NEVER DO THIS!)

**KEY PRINCIPLE**: Keep schedule flowing smoothly with minimal unnecessary gaps!
` : ''}

Return ONLY valid JSON in this exact structure:
{
  "schedule": [
    {
      "day": 1,
      "date": "${startDate || 'Today'}",
      "startTime": "${startTimeFormatted || '8:00 AM'}",
      "endTime": "${isMultiDay ? '6:00 PM' : (endTimeFormatted || '5:00 PM')}",
      "totalDuration": "calculated duration (e.g., '10 hours')",
      "places": [
        {
          "name": "exact place name from list",
          "suggestedTime": "${startTimeFormatted || '8:00 AM'} - 10:00 AM",
          "timeBlock": "Morning",
          "duration": "2 hours",
          "reason": "Best visited early to avoid crowds and enjoy cooler weather"
        },
        {
          "name": "next place name",
          "suggestedTime": "10:20 AM - 12:00 PM",
          "timeBlock": "Morning",
          "duration": "1.5 hours",
          "reason": "Nearby location, only 20 min travel time"
        }
      ]
    }${isMultiDay ? `,
    {
      "day": 2,
      "date": "next day",
      "startTime": "8:00 AM",
      "endTime": "${totalDays === 2 ? (endTimeFormatted || '5:00 PM') : '6:00 PM'}",
      "totalDuration": "calculated duration",
      "places": [
        {
          "name": "place for day 2",
          "suggestedTime": "8:00 AM - 10:30 AM",
          "timeBlock": "Morning",
          "duration": "2.5 hours",
          "reason": "Full day activities with smooth transitions"
        }
      ]
    }
    // ... continue for all ${totalDays} days - EVERY DAY MUST HAVE PLACES` : ''}
  ],
  "summary": {
    "totalDays": ${totalDays},
    "totalDuration": "total time across all days (e.g., '16 hours')",
    "timeDistribution": "Brief description: smooth flow with optimized intervals"
  }
}`;

  // Combine system and user prompts for Responses API
  const combinedPrompt = `${systemMessage}\n\n${userPrompt}`;

  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-5-nano',
        input: combinedPrompt,
        reasoning: { effort: 'minimal' },
        text: { 
          verbosity: 'low',
          format: { type: 'json_object' }
        }
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`OpenAI API error ${response.status}: ${errorText}`);
    }

    const data = await response.json();
    console.log('🤖 Schedule AI response:', data);
    
    // Extract text from nested response structure
    const messageOutput = data.output?.find((item: any) => item.type === 'message');
    const textContent = messageOutput?.content?.find((item: any) => item.type === 'output_text');
    const content = textContent?.text;
    
    if (!content) {
      console.error('❌ No content in OpenAI response');
      console.error('Full response:', JSON.stringify(data, null, 2));
      throw new Error('No response from OpenAI');
    }

    console.log('📝 Schedule AI content:', content);
    const parsedData = JSON.parse(content);
    console.log('📦 Parsed schedule data:', parsedData);
    
    let schedule = Array.isArray(parsedData.schedule) ? parsedData.schedule : [];
    
    // VALIDATION: Ensure all days have places for multi-day trips
    if (isMultiDay && totalDays > 1) {
      console.log('🔍 Validating multi-day schedule...');
      console.log(`Expected ${totalDays} days with places`);
      
      // Check for empty days
      const emptyDays = schedule.filter((day: DaySchedule) => !day.places || day.places.length === 0);
      
      if (emptyDays.length > 0) {
        console.warn(`⚠️ Found ${emptyDays.length} empty day(s)! Redistributing places...`);
        
        // Collect all places from non-empty days
        const allPlaces: ScheduledPlace[] = [];
        schedule.forEach((day: DaySchedule) => {
          if (day.places && Array.isArray(day.places)) {
            allPlaces.push(...day.places);
          }
        });
        
        console.log(`📍 Collected ${allPlaces.length} total places from schedule`);
        
        // Redistribute places evenly across all days
        const placesPerDay = Math.ceil(allPlaces.length / totalDays);
        const newSchedule: DaySchedule[] = [];
        
        for (let dayNum = 1; dayNum <= totalDays; dayNum++) {
          const startIdx = (dayNum - 1) * placesPerDay;
          const endIdx = Math.min(startIdx + placesPerDay, allPlaces.length);
          const dayPlaces = allPlaces.slice(startIdx, endIdx);
          
          if (dayPlaces.length > 0) {
            // Calculate date for this day
            let dayDate = startDate;
            if (dayNum > 1 && startDate) {
              try {
                const date = new Date(startDate);
                date.setDate(date.getDate() + (dayNum - 1));
                dayDate = date.toLocaleDateString();
              } catch (e) {
                dayDate = startDate;
              }
            }
            
            // Determine start and end times for this day
            let dayStartTime = '9:00 AM';
            let dayEndTime = '6:00 PM';
            
            if (dayNum === 1) {
              dayStartTime = startTimeFormatted || '9:00 AM';
            }
            if (dayNum === totalDays) {
              dayEndTime = endTimeFormatted || '5:00 PM';
            }
            
            newSchedule.push({
              day: dayNum,
              date: dayDate,
              startTime: dayStartTime,
              endTime: dayEndTime,
              places: dayPlaces,
              totalDuration: `${dayPlaces.length * 2} hours` // Rough estimate
            });
          }
        }
        
        schedule = newSchedule;
        console.log(`✅ Redistributed to ${schedule.length} days with places`);
      } else {
        console.log('✅ All days have places assigned');
      }
      
      // Final check: Remove any remaining empty days
      schedule = schedule.filter((day: DaySchedule) => day.places && day.places.length > 0);
    }
    
    return {
      schedule: schedule,
      summary: parsedData.summary || {
        totalDays: totalDays,
        totalDuration: '',
        timeDistribution: ''
      }
    };
  } catch (error: any) {
    console.error('Error generating detailed schedule:', error);
    throw new Error(`Failed to generate schedule: ${error.message}`);
  }
}



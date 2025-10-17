import { Ionicons } from "@expo/vector-icons";
import axios from "axios";
import { Audio, InterruptionModeAndroid, InterruptionModeIOS } from "expo-av";
import Constants from "expo-constants";
import * as Location from "expo-location";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import SelectableRecommendationCard from "../components/SelectableRecommendationCard";
import TranslatedText from "../components/TranslatedText";
import { fetchCommuteRoutes, generateDetailedSchedule } from "../lib/aiClient";
import {
  ConversationState,
  ConversationStateMachine,
  EnhancedAIResponse,
  fetchRecommendationsFromContext,
  generateFallbackMessage,
  generateOneShotTripPlan,
  generatePlacesSelectedConfirmation,
  generateProgressiveCostSummary,
  generateProgressiveRoutes,
  generateProgressiveSchedule,
  generateProgressiveTripPlan,
  generateTripSavedConfirmation,
  playAudioResponse,
  ProgressiveResponse,
  speakSection,
  TripPlanningContext,
} from "../lib/aiResponseHandler";
import { placeService, tripService, userService } from "../lib/database";
import { useMultilingualChatbot } from "../lib/multilingualChatbotIntegration";
import { useMultilingual } from "../lib/MultilingualContext";
import { storageService } from "../lib/storage";

const getImageList = (imageData: any): string[] => {
  if (Array.isArray(imageData)) return imageData;
  if (typeof imageData === "string") {
    return imageData
      .split(",")
      .map((img) => img.trim())
      .filter(Boolean);
  }
  return [];
};

const normalizePlaceForCard = (placeRecord: any, recommendationEntry: any) => {
  const fallbackImages = getImageList(recommendationEntry?.images);
  const imageList = placeRecord
    ? getImageList(placeRecord.Image)
    : fallbackImages;

  return {
    ...(placeRecord || {}),
    Name: placeRecord?.Name || recommendationEntry?.name || "Unknown Place",
    Address:
      placeRecord?.Address ||
      recommendationEntry?.address ||
      "Address not available",
    Image: imageList,
    Details: placeRecord?.Details || recommendationEntry?.details || {},
  };
};

const { width: SCREEN_WIDTH } = Dimensions.get("window");

// Chat message interface
interface ChatMessage {
  id: string;
  type: "user" | "ai";
  text: string;
  timestamp: Date;
}

export default function Chatbot() {
  // Multilingual Integration
  const {
    processUserVoice,
    speakResponse,
    currentLanguage,
    currentLanguageName,
  } = useMultilingualChatbot();

  const { currentLanguageFlag } = useMultilingual();

  const [userName, setUserName] = useState("Guest");
  const [userId, setUserId] = useState<string | null>(null);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [recognizedText, setRecognizedText] = useState<string>("");
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [hasPermission, setHasPermission] = useState<boolean>(false);
  const [hasRecordedOnce, setHasRecordedOnce] = useState<boolean>(false);
  const [aiResponse, setAiResponse] = useState<string>("");
  const [isPlayingResponse, setIsPlayingResponse] = useState<boolean>(false);

  // New state for conversation context
  const [tripContext, setTripContext] = useState<TripPlanningContext>({
    stage: "greeting",
  });
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [showRecommendations, setShowRecommendations] = useState(false);
  const [recommendations, setRecommendations] = useState<any>(null);
  const [isLoadingRecommendations, setIsLoadingRecommendations] =
    useState(false);
  const [availablePlaces, setAvailablePlaces] = useState<any[]>([]);
  const [selectedPlaces, setSelectedPlaces] = useState<Set<string>>(new Set());
  const [viewingPlaceDetails, setViewingPlaceDetails] = useState<any>(null);
  const detailImageList = viewingPlaceDetails
    ? getImageList(viewingPlaceDetails.Image)
    : [];
  const [previouslyRecommendedPlaces, setPreviouslyRecommendedPlaces] =
    useState<Set<string>>(new Set());

  // Progressive conversation state
  const [conversationState, setConversationState] = useState<ConversationState>(
    {
      currentStage: "greeting",
      tripContext: { stage: "greeting" },
      selectedPlaces: new Set(),
      isProcessing: false,
    }
  );
  const [stateMachine, setStateMachine] =
    useState<ConversationStateMachine | null>(null);
  const [progressiveResponses, setProgressiveResponses] = useState<
    ProgressiveResponse[]
  >([]);

  // User location state
  const [userLocation, setUserLocation] = useState<{
    latitude: number;
    longitude: number;
    address?: string;
  } | null>(null);
  const [locationPermissionGranted, setLocationPermissionGranted] =
    useState(false);

  // New state for comprehensive trip planning
  const [tripPlan, setTripPlan] = useState<any>(null);
  const [showTripPlan, setShowTripPlan] = useState(false);
  const [isGeneratingTripPlan, setIsGeneratingTripPlan] = useState(false);

  // New state for integrated trip planning flow
  const [selectedPlacesForSchedule, setSelectedPlacesForSchedule] = useState<
    Set<string>
  >(new Set());
  const [generatedSchedule, setGeneratedSchedule] = useState<any[]>([]);
  const [showSchedule, setShowSchedule] = useState(false);
  const [isGeneratingSchedule, setIsGeneratingSchedule] = useState(false);
  const [isFinalizingTrip, setIsFinalizingTrip] = useState(false);
  const [totalCost, setTotalCost] = useState<number>(0);
  const [showCostBreakdown, setShowCostBreakdown] = useState(false);
  const [costBreakdownItems, setCostBreakdownItems] = useState<
    { name: string; estimatedCost: number }[]
  >([]);
  const [commuteRoutes, setCommuteRoutes] = useState<any[]>([]);
  const [showCommuteRoutes, setShowCommuteRoutes] = useState(false);
  const [isGeneratingRoutes, setIsGeneratingRoutes] = useState(false);
  const [currentStep, setCurrentStep] = useState<
    "recommendations" | "schedule" | "cost" | "routes" | "confirm"
  >("recommendations");
  const [showTripConfirmation, setShowTripConfirmation] = useState(false);
  const [isSavingTrip, setIsSavingTrip] = useState(false);
  const [finalizedSelectedItems, setFinalizedSelectedItems] = useState<any[]>(
    []
  );
  const [savedTripId, setSavedTripId] = useState<string | null>(null);

  // Refs for scrolling
  const chatScrollRef = useRef<ScrollView>(null);

  // Animation values
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const waveAnim1 = useRef(new Animated.Value(0)).current;
  const waveAnim2 = useRef(new Animated.Value(0)).current;
  const waveAnim3 = useRef(new Animated.Value(0)).current;
  const micIconScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const initializeApp = async () => {
      await getUserData();
      await setupAudio();
      await fetchAvailablePlaces();

      // Initialize conversation state machine
      const initialState: ConversationState = {
        currentStage: "greeting",
        tripContext: { stage: "greeting" },
        selectedPlaces: new Set(),
        isProcessing: false,
        userLocation: userLocation || undefined,
      };

      const machine = new ConversationStateMachine(initialState, (newState) => {
        setConversationState(newState);
        setSelectedPlaces(new Set(newState.selectedPlaces));
        setSelectedPlacesForSchedule(new Set(newState.selectedPlaces));
        console.log("🔄 Conversation state updated:", newState.currentStage);
      });

      setStateMachine(machine);

      // Fetch user location in background (non-blocking)
      fetchUserLocation()
        .then((location) => {
          if (location && stateMachine) {
            stateMachine.setUserLocation(location);
            console.log("📍 User location updated in state machine:", location);
          }
        })
        .catch((error) => {
          console.warn("⚠️ Background location fetch failed:", error);
        });
    };

    initializeApp();

    // Cleanup on unmount
    return () => {
      cleanupAudio();
    };
  }, []);

  // Fetch available places from database
  const fetchAvailablePlaces = async () => {
    try {
      const { data, error } = await placeService.getAllPlaces();
      if (error) {
        console.error("Error fetching places:", error);
        return;
      }
      if (data) {
        setAvailablePlaces(data);
        console.log(`✅ Loaded ${data.length} places for recommendations`);
      }
    } catch (error) {
      console.error("Error fetching available places:", error);
    }
  };

  // Add a chat message
  const addChatMessage = (type: "user" | "ai", text: string) => {
    const message: ChatMessage = {
      id: Date.now().toString() + Math.random(),
      type,
      text,
      timestamp: new Date(),
    };
    setChatMessages((prev) => [...prev, message]);

    // Auto-scroll to bottom
    setTimeout(() => {
      chatScrollRef.current?.scrollToEnd({ animated: true });
    }, 100);
  };

  const addUserMessage = (text: string) => addChatMessage("user", text);
  const addAIMessage = (text: string) => addChatMessage("ai", text);

  const setupAudio = async () => {
    try {
      // Request permissions first
      await requestAudioPermission();

      console.log("Setting up audio mode...");
      // Then configure audio mode
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
        interruptionModeIOS: InterruptionModeIOS.DuckOthers,
        interruptionModeAndroid: InterruptionModeAndroid.DuckOthers,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
      });
      console.log("Audio mode set successfully");
    } catch (error) {
      console.error("Error setting up audio:", error);
      Alert.alert(
        "Audio Setup Error",
        "Failed to initialize audio. Please check your device settings.",
        [{ text: "OK" }]
      );
    }
  };

  const cleanupAudio = async () => {
    try {
      if (recording) {
        await recording.stopAndUnloadAsync();
      }
      // Reset audio mode to safe defaults
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
        staysActiveInBackground: false,
        interruptionModeIOS: InterruptionModeIOS.DoNotMix,
        interruptionModeAndroid: InterruptionModeAndroid.DoNotMix,
        shouldDuckAndroid: false,
      });
    } catch (error) {
      console.error("Error cleaning up audio:", error);
    }
  };

  const requestAudioPermission = async () => {
    try {
      const { status } = await Audio.requestPermissionsAsync();
      setHasPermission(status === "granted");

      if (status !== "granted") {
        Alert.alert(
          "Microphone Permission Required",
          "Please enable microphone access to use voice recording feature.",
          [{ text: "OK" }]
        );
      }

      // Configure audio mode for both recording and playback
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
        interruptionModeIOS: InterruptionModeIOS.DuckOthers,
        interruptionModeAndroid: InterruptionModeAndroid.DuckOthers,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
      });
    } catch (error) {
      console.error("Error requesting audio permission:", error);
    }
  };

  // Pulse animation for microphone when recording
  useEffect(() => {
    if (isRecording) {
      const pulseAnimation = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.2,
            duration: 800,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 800,
            useNativeDriver: true,
          }),
        ])
      );
      pulseAnimation.start();
      startWaveAnimations();

      return () => {
        pulseAnimation.stop();
        pulseAnim.setValue(1);
      };
    }
  }, [isRecording]);

  const startWaveAnimations = () => {
    const createWaveAnimation = (animValue: Animated.Value, delay: number) => {
      return Animated.loop(
        Animated.sequence([
          Animated.timing(animValue, {
            toValue: 1,
            duration: 1500,
            delay,
            useNativeDriver: true,
          }),
          Animated.timing(animValue, {
            toValue: 0,
            duration: 0,
            useNativeDriver: true,
          }),
        ])
      );
    };

    createWaveAnimation(waveAnim1, 0).start();
    createWaveAnimation(waveAnim2, 500).start();
    createWaveAnimation(waveAnim3, 1000).start();
  };

  const getUserData = async () => {
    try {
      const storedName = await storageService.getUserName();
      const storedId = await storageService.getUserId();
      if (storedName) {
        setUserName(storedName);
      }
      if (storedId) {
        setUserId(storedId);
      }
    } catch (error) {
      console.error("Error getting user data:", error);
    }
  };

  const handleLogout = async () => {
    try {
      await storageService.clearUserData();
      setShowProfileMenu(false);
      router.replace("/");
    } catch (error) {
      console.error("Error logging out:", error);
    }
  };

  const toggleProfileMenu = () => {
    setShowProfileMenu(!showProfileMenu);
  };

  // Fetch user location in background
  const fetchUserLocation = async (): Promise<{
    latitude: number;
    longitude: number;
    address?: string;
  } | null> => {
    try {
      console.log("📍 Requesting location permission...");
      const { status } = await Location.requestForegroundPermissionsAsync();

      if (status === "granted") {
        setLocationPermissionGranted(true);
        console.log(
          "📍 Location permission granted, fetching current location..."
        );

        const location = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });

        const coords = {
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
        };

        // Get address from coordinates
        try {
          const addressResponse = await Location.reverseGeocodeAsync(coords);
          const address = addressResponse[0];
          const addressString = [address.city, address.region, address.country]
            .filter(Boolean)
            .join(", ");

          const locationData = {
            ...coords,
            address: addressString,
          };

          setUserLocation(locationData);

          console.log("✅ User location fetched:", {
            coordinates: coords,
            address: addressString,
          });

          return locationData;
        } catch (addressError) {
          console.warn(
            "⚠️ Failed to get address, using coordinates only:",
            addressError
          );
          setUserLocation(coords);
          return coords;
        }
      } else {
        console.log("📍 Location permission denied, using default location");
        setLocationPermissionGranted(false);
        // Set default location (Bacoor City, Cavite)
        const defaultLocation = {
          latitude: 14.4594,
          longitude: 120.9366,
          address: "Bacoor City, Cavite, Philippines",
        };
        setUserLocation(defaultLocation);
        return defaultLocation;
      }
    } catch (error) {
      console.error("❌ Error fetching user location:", error);
      setLocationPermissionGranted(false);
      // Set default location on error
      const errorLocation = {
        latitude: 14.4594,
        longitude: 120.9366,
        address: "Bacoor City, Cavite, Philippines",
      };
      setUserLocation(errorLocation);
      return errorLocation;
    }
  };

  // Helper function to detect regeneration intent
  const isRegenerationRequest = (text: string): boolean => {
    const regenerationKeywords = [
      "regenerate",
      "generate again",
      "show me more",
      "different options",
      "other recommendations",
      "try again",
      "new suggestions",
      "change recommendations",
      "refresh",
      "update",
      "different places",
      "show other",
      "another schedule",
      "new schedule",
      "re-plan",
      "replan",
      "start over",
      "redo",
    ];

    const lowerText = text.toLowerCase();
    return regenerationKeywords.some((keyword) => lowerText.includes(keyword));
  };

  const handleContinueAfterSelection = async () => {
    if (!stateMachine || conversationState.selectedPlaces.size === 0) return;

    const selectedPlaceNames = Array.from(conversationState.selectedPlaces);
    const detectedLang = conversationState.tripContext.detectedLanguage;

    // Generate multilingual confirmation
    const confirmationText = generatePlacesSelectedConfirmation(
      selectedPlaceNames,
      detectedLang
    );

    // Get language for TTS
    const languageMap: { [key: string]: string } = {
      "en-PH": "english",
      en: "english",
      ja: "japanese",
      ko: "korean",
      zh: "chinese",
      tl: "tagalog",
      ceb: "cebuano",
    };
    const languageForTTS = languageMap[detectedLang || "en-PH"] || "english";

    await speakSection(confirmationText, true, languageForTTS);

    if (stateMachine.canTransitionTo("scheduling")) {
      console.log("🎯 User confirmed selections. Generating schedule...");
      setIsGeneratingSchedule(true);
      setSelectedPlacesForSchedule(new Set(conversationState.selectedPlaces));
      setShowCostBreakdown(false);
      setShowCommuteRoutes(false);
      try {
        await generateSchedule();
      } finally {
        setIsGeneratingSchedule(false);
      }
    } else {
      console.log(
        "⏳ Not ready for scheduling yet. Current stage:",
        conversationState.currentStage
      );
    }
  };

  // Progressive trip planning handler
  const handleProgressiveTripPlanning = async (
    userText: string,
    detectedLanguageCode?: string
  ) => {
    if (!stateMachine) return;

    // Use detected language or fall back to current language from hook
    const languageToUse = detectedLanguageCode || currentLanguage;

    console.log("🌐 Language detection:", {
      detectedLanguageCode,
      currentLanguage,
      languageToUse,
      userText: userText.substring(0, 50) + "...",
    });

    try {
      stateMachine.setProcessing(true);

      const currentStage = conversationState.currentStage;
      const isRegenRequest = isRegenerationRequest(userText);

      console.log(
        "🎯 Current stage:",
        currentStage,
        "| Regen request:",
        isRegenRequest,
        "| Language:",
        languageToUse
      );

      // Handle regeneration requests at different stages
      if (
        isRegenRequest &&
        currentStage === "recommending" &&
        showRecommendations
      ) {
        console.log("🔄 Regenerating recommendations...");

        // Clear current selections and recommendations
        setSelectedPlaces(new Set());
        stateMachine.updateState({ selectedPlaces: new Set() });
        setIsLoadingRecommendations(true);

        // Speak regeneration acknowledgment
        const regenAck = "Let me find some different options for you.";
        await speakSection(regenAck, true, languageToUse);
        addAIMessage(regenAck);

        // Generate new recommendations with updated context
        // The AI will consider any new preferences mentioned in userText and avoid previously recommended places
        const { introResponse, recommendations, updatedContext } =
          await generateProgressiveTripPlan(
            userText,
            conversationState.tripContext,
            availablePlaces,
            true,
            userLocation || undefined,
            Array.from(previouslyRecommendedPlaces), // Pass previously recommended places
            languageToUse // Pass detected language
          );

        // Update state machine
        stateMachine.updateTripContext(updatedContext);
        stateMachine.setRecommendations(recommendations);

        // Add new recommendations message to chat
        addAIMessage(introResponse.text);

        // Show new recommendations
        if (recommendations) {
          setRecommendations(recommendations);
          setShowRecommendations(true);
          setIsLoadingRecommendations(false);

          // Update tracking with newly recommended places
          const newlyRecommendedPlaceNames = new Set<string>();
          if (recommendations.set1?.places) {
            recommendations.set1.places.forEach((place: any) => {
              if (place.name) newlyRecommendedPlaceNames.add(place.name);
            });
          }
          if (recommendations.set2?.places) {
            recommendations.set2.places.forEach((place: any) => {
              if (place.name) newlyRecommendedPlaceNames.add(place.name);
            });
          }
          // Add new recommendations to previously recommended (for future regeneration)
          setPreviouslyRecommendedPlaces(
            (prev) => new Set([...prev, ...newlyRecommendedPlaceNames])
          );
          console.log(
            "🔄 Updated recommended places tracking:",
            Array.from(newlyRecommendedPlaceNames)
          );
        }

        stateMachine.setProcessing(false);
        return;
      }

      // Handle regeneration during schedule stage
      if (isRegenRequest && currentStage === "scheduling" && showSchedule) {
        console.log("🔄 Regenerating schedule...");

        const confirmationText = "Let me create a new schedule for you.";
        addAIMessage(confirmationText);
        await speakSection(confirmationText, true);

        // Regenerate schedule with current selections
        await generateSchedule();
        stateMachine.setProcessing(false);
        return;
      }

      // Handle regeneration request to go back to recommendations
      if (
        isRegenRequest &&
        (currentStage === "scheduling" || currentStage === "confirming")
      ) {
        console.log("🔄 Going back to regenerate recommendations...");

        // Reset to recommending stage
        stateMachine.transitionTo("recommending");
        setShowSchedule(false);
        setShowCostBreakdown(false);
        setShowCommuteRoutes(false);
        setSelectedPlaces(new Set());
        setSelectedPlacesForSchedule(new Set());
        stateMachine.updateState({ selectedPlaces: new Set() });

        // Generate fresh recommendations
        const { introResponse, recommendations, updatedContext } =
          await generateProgressiveTripPlan(
            userText,
            conversationState.tripContext,
            availablePlaces,
            true,
            userLocation || undefined,
            undefined, // previouslyRecommended
            languageToUse // Pass detected language
          );

        stateMachine.updateTripContext(updatedContext);
        stateMachine.setRecommendations(recommendations);

        addAIMessage(introResponse.text);

        if (recommendations) {
          setRecommendations(recommendations);
          setShowRecommendations(true);
          setIsLoadingRecommendations(false);
        }

        stateMachine.setProcessing(false);
        return;
      }

      // Normal flow: Stage 1: Intro + Recommendations
      console.log("🎯 Stage 1: Generating intro and recommendations...");
      const { introResponse, recommendations, updatedContext } =
        await generateProgressiveTripPlan(
          userText,
          conversationState.tripContext,
          availablePlaces,
          true,
          userLocation || undefined,
          undefined, // previouslyRecommended
          languageToUse // Pass detected language for AI responses and TTS
        );

      // Update state machine
      stateMachine.updateTripContext(updatedContext);
      stateMachine.setRecommendations(recommendations);
      stateMachine.transitionTo("recommending");

      // Add intro response to chat
      addAIMessage(introResponse.text);
      setProgressiveResponses([introResponse]);

      // Show recommendations immediately
      if (recommendations) {
        console.log("✅ Recommendations received in chatbot:", recommendations);
        setRecommendations(recommendations);
        setShowRecommendations(true);
        setIsLoadingRecommendations(false);

        // Track initially recommended places for regeneration
        const recommendedPlaceNames = new Set<string>();
        if (recommendations.set1?.places) {
          recommendations.set1.places.forEach((place: any) => {
            if (place.name) recommendedPlaceNames.add(place.name);
          });
        }
        if (recommendations.set2?.places) {
          recommendations.set2.places.forEach((place: any) => {
            if (place.name) recommendedPlaceNames.add(place.name);
          });
        }
        setPreviouslyRecommendedPlaces(recommendedPlaceNames);
        console.log(
          "📝 Initially recommended places:",
          Array.from(recommendedPlaceNames)
        );
      }

      stateMachine.setProcessing(false);
    } catch (error) {
      console.error("❌ Error in progressive trip planning:", error);
      stateMachine.setProcessing(false);

      // Fallback to simple response with detected language
      const detectedLang =
        conversationState.tripContext.detectedLanguage || languageToUse;
      const fallbackText = generateFallbackMessage(detectedLang);

      // Get language for TTS
      const languageMap: { [key: string]: string } = {
        "en-PH": "english",
        en: "english",
        ja: "japanese",
        ko: "korean",
        zh: "chinese",
        tl: "tagalog",
        ceb: "cebuano",
      };
      const languageForTTS = languageMap[detectedLang || "en-PH"] || "english";

      addAIMessage(fallbackText);
      await speakSection(fallbackText, true, languageForTTS);
    }
  };

  // Handle place selection for schedule generation
  const handlePlaceSelection = async (placeName: string) => {
    if (!stateMachine) return;

    // Toggle place selection
    if (conversationState.selectedPlaces.has(placeName)) {
      stateMachine.removeSelectedPlace(placeName);
      console.log(`🗑️ Removed ${placeName} from selection`);
    } else {
      stateMachine.addSelectedPlace(placeName);
      console.log(`✅ Added ${placeName} to selection`);

      // Speak confirmation when place is selected
      // const confirmationText = `Great choice! I've added ${placeName} to your trip.`;
      // await speakSection(confirmationText, true);
    }

    // Check if we can proceed to schedule generation
    console.log("🔍 Checking transition conditions:", {
      currentStage: conversationState.currentStage,
      selectedPlacesCount: conversationState.selectedPlaces.size,
      canTransition: stateMachine.canTransitionTo("scheduling"),
    });

    if (stateMachine.canTransitionTo("scheduling")) {
      console.log(
        "✅ Selection ready. Awaiting user confirmation to generate schedule."
      );
    } else {
      console.log(
        "⏳ Not ready for scheduling yet. Current stage:",
        conversationState.currentStage
      );
    }
  };

  // Generate schedule (Stage 2) - Generate schedule with AI, then navigate to itinerary-main.tsx with the schedule
  const generateSchedule = async () => {
    if (!stateMachine || conversationState.selectedPlaces.size === 0) return;

    try {
      stateMachine.setProcessing(true);
      stateMachine.transitionTo("scheduling");

      console.log("📅 Stage 2: Generating AI-powered schedule...");

      // Generate schedule using AI (like the old implementation)
      const { scheduleResponse, schedule } = await generateProgressiveSchedule(
        conversationState.tripContext,
        conversationState.selectedPlaces,
        conversationState.recommendations,
        false, // Don't use voice for schedule generation
        userLocation || undefined,
        conversationState.tripContext.detectedLanguage // Pass detected language for multilingual schedule
      );

      // Update state machine with generated schedule
      stateMachine.setSchedule(schedule);

      // Get detected language from context
      const detectedLang = conversationState.tripContext.detectedLanguage;

      // NOTE: Confirmation already spoken in handleContinueAfterSelection()
      // No need to speak it again here to avoid duplication

      // Prepare selected places data with schedule information for itinerary-main.tsx
      const selectedPlacesList = Array.from(
        conversationState.selectedPlaces
      ).map((placeName) => {
        const allPlaces = [
          ...(conversationState.recommendations?.set1?.places || []),
          ...(conversationState.recommendations?.set2?.places || []),
        ];
        const placeData = allPlaces.find((p) => p.name === placeName);
        const placeDetails = getPlaceDetails(placeName);

        return {
          name: placeName,
          category:
            placeData?.category || placeDetails?.Category || "Attraction",
          estimatedVisit:
            placeData?.duration || placeDetails?.EstimatedVisit || "2 hours",
          openingHours: placeDetails?.OpeningHours || "9:00 AM - 6:00 PM",
          image: placeDetails?.Image
            ? Array.isArray(placeDetails.Image)
              ? placeDetails.Image[0]
              : placeDetails.Image
            : "",
          latitude: placeDetails?.latitude || placeDetails?.Latitude || 0,
          longitude: placeDetails?.longitude || placeDetails?.Longitude || 0,
        };
      });

      console.log("🎯 Navigating to itinerary-main with schedule:", {
        places: selectedPlacesList.length,
        scheduleGenerated: !!schedule.schedule,
        scheduleDays: schedule.schedule?.length || 0,
        tripContext: conversationState.tripContext,
        detectedLanguage: detectedLang,
      });

      // Navigate to itinerary-main.tsx with all trip data AND the generated schedule
      const params = new URLSearchParams();
      if (conversationState.tripContext.destination)
        params.append("destination", conversationState.tripContext.destination);
      if (conversationState.tripContext.startDate)
        params.append("startDate", conversationState.tripContext.startDate);
      if (conversationState.tripContext.endDate)
        params.append("endDate", conversationState.tripContext.endDate);
      if (conversationState.tripContext.hoursAvailable)
        params.append(
          "hoursAvailable",
          conversationState.tripContext.hoursAvailable.toString()
        );
      if (conversationState.tripContext.startTime)
        params.append(
          "startTime",
          JSON.stringify(conversationState.tripContext.startTime)
        );
      if (conversationState.tripContext.endTime)
        params.append(
          "endTime",
          JSON.stringify(conversationState.tripContext.endTime)
        );
      if (conversationState.tripContext.mood)
        params.append("mood", conversationState.tripContext.mood.join(","));
      if (conversationState.tripContext.goal)
        params.append("goal", conversationState.tripContext.goal.join(","));
      if (conversationState.tripContext.companions)
        params.append("companions", conversationState.tripContext.companions);
      if (conversationState.tripContext.transport)
        params.append("transport", conversationState.tripContext.transport);
      if (conversationState.tripContext.budget)
        params.append(
          "budget",
          conversationState.tripContext.budget.toString()
        );
      if (detectedLang) params.append("detectedLanguage", detectedLang);

      params.append("selectedItems", JSON.stringify(selectedPlacesList));
      params.append(
        "generatedSchedule",
        JSON.stringify(schedule.schedule || [])
      ); // Pass the AI-generated schedule
      params.append("fromVoiceChat", "true"); // Flag to indicate voice chat origin

      router.push({
        pathname: "/itinerary-main",
        params: Object.fromEntries(params),
      });

      stateMachine.setProcessing(false);
    } catch (error) {
      console.error("❌ Error generating schedule and navigating:", error);
      stateMachine.setProcessing(false);

      Alert.alert(
        "Error",
        "Failed to generate your schedule. Please try again.",
        [{ text: "OK" }]
      );
    }
  };

  // Generate cost summary (Stage 3)
  const generateCostSummary = async () => {
    if (!stateMachine) return;

    try {
      stateMachine.setProcessing(true);

      console.log("💳 Stage 3: Generating cost summary...");
      const { summaryResponse, costBreakdown } =
        await generateProgressiveCostSummary(
          conversationState.tripContext,
          conversationState.recommendations,
          true,
          userLocation || undefined,
          conversationState.tripContext.detectedLanguage // Pass detected language for multilingual cost summary
        );

      // Update state machine
      stateMachine.setCostBreakdown(costBreakdown);

      // Add summary response to chat
      addAIMessage(summaryResponse.text);
      setProgressiveResponses((prev) => [...prev, summaryResponse]);

      // Show cost breakdown
      setTotalCost(costBreakdown.totalCost || 0);
      setShowCostBreakdown(true);

      stateMachine.setProcessing(false);
    } catch (error) {
      console.error("❌ Error generating cost summary:", error);
      stateMachine.setProcessing(false);
    }
  };

  // Generate routes (Stage 4) - called when user confirms trip
  const generateRoutes = async () => {
    if (!stateMachine) return;

    try {
      stateMachine.setProcessing(true);
      stateMachine.transitionTo("routing");

      console.log("🚌 Stage 4: Generating routes...");
      const { routesResponse, routes } = await generateProgressiveRoutes(
        conversationState.tripContext,
        conversationState.recommendations,
        true,
        userLocation || undefined,
        conversationState.tripContext.detectedLanguage // Pass detected language for multilingual routes
      );

      // Update state machine
      stateMachine.setRoutes(routes);

      // Add routes response to chat
      addAIMessage(routesResponse.text);
      setProgressiveResponses((prev) => [...prev, routesResponse]);

      // Show routes
      setCommuteRoutes(routes.routes || []);
      setShowCommuteRoutes(true);

      stateMachine.setProcessing(false);
    } catch (error) {
      console.error("❌ Error generating routes:", error);
      stateMachine.setProcessing(false);
    }
  };

  const handleRecordPress = async () => {
    if (!hasPermission) {
      Alert.alert(
        "Permission Required",
        "Microphone access is required to record audio. Please grant permission in settings.",
        [{ text: "OK" }]
      );
      return;
    }

    // Ensure audio mode is set correctly before recording
    try {
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
        interruptionModeIOS: InterruptionModeIOS.DuckOthers,
        interruptionModeAndroid: InterruptionModeAndroid.DuckOthers,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
      });
    } catch (error) {
      console.error("Failed to set audio mode:", error);
      Alert.alert(
        "Audio Setup Error",
        "Failed to initialize audio recording. Please try again.",
        [{ text: "OK" }]
      );
      return;
    }

    if (isRecording) {
      // Stop recording
      setIsRecording(false);
      setIsProcessing(true);

      try {
        if (recording) {
          console.log("Stopping recording...");
          await recording.stopAndUnloadAsync();
          const uri = recording.getURI();
          console.log("Recording saved to:", uri);

          if (uri) {
            // ═══════════════════════════════════════════════════════════
            // MULTILINGUAL VOICE PROCESSING
            // Automatically detects language and switches the app
            // ═══════════════════════════════════════════════════════════
            console.log("🌍 Processing voice with multilingual detection...");

            const {
              text: transcribedText,
              language: detectedLanguageCode,
              languageName,
              confidence,
            } = await processUserVoice(uri);

            console.log(
              `✨ Detected ${languageName} (${detectedLanguageCode}) with ${confidence} confidence: "${transcribedText}"`
            );

            // Update state with results
            setRecognizedText(transcribedText);
            setHasRecordedOnce(true); // Mark that we've recorded at least once

            // Add user message to chat
            addUserMessage(transcribedText);

            // Use progressive trip planning
            try {
              setIsPlayingResponse(true);
              console.log("🎯 Processing voice input with progressive flow...");
              console.log(
                "🌐 Passing detected language to handler:",
                detectedLanguageCode
              );

              if (stateMachine) {
                await handleProgressiveTripPlanning(
                  transcribedText,
                  detectedLanguageCode
                );
              } else {
                // Fallback to old method
                const response: EnhancedAIResponse =
                  await generateOneShotTripPlan(
                    transcribedText,
                    tripContext,
                    true
                  );
                setAiResponse(response.text);
                addAIMessage(response.text);
              }

              setIsPlayingResponse(false);
            } catch (error) {
              console.error("❌ Error in AI response:", error);
              setIsPlayingResponse(false);
              Alert.alert(
                "Error",
                "Failed to generate response. Please try again.",
                [{ text: "OK" }]
              );
            }
          } else {
            throw new Error("No audio URI available");
          }

          setRecording(null);
        }
        setIsProcessing(false);
      } catch (error) {
        console.error("Error processing voice recording:", error);
        setIsProcessing(false);
        setRecognizedText("Error processing voice");
        Alert.alert(
          "Error",
          "Failed to process voice recording. Please try again.",
          [{ text: "OK" }]
        );
      }
    } else {
      // Start recording - clear previous results
      setRecognizedText("");

      try {
        console.log("Starting recording...");
        const { recording: newRecording } = await Audio.Recording.createAsync(
          Audio.RecordingOptionsPresets.HIGH_QUALITY
        );

        setRecording(newRecording);
        setIsRecording(true);

        Animated.spring(micIconScale, {
          toValue: 1.1,
          useNativeDriver: true,
        }).start();

        console.log("Recording started successfully");
      } catch (error) {
        console.error("Failed to start recording:", error);
        Alert.alert(
          "Recording Failed",
          "Could not start recording. Please try again.",
          [{ text: "OK" }]
        );
      }
    }
  };

  const getWaveStyle = (animValue: Animated.Value, scale: number) => ({
    transform: [
      {
        scale: animValue.interpolate({
          inputRange: [0, 1],
          outputRange: [1, scale],
        }),
      },
    ],
    opacity: animValue.interpolate({
      inputRange: [0, 0.5, 1],
      outputRange: [0.6, 0.3, 0],
    }),
  });

  // Helper function to get image source from Supabase Storage (like SelectableRecommendationCard)
  const getImageSource = (imageData: string | string[]) => {
    if (!imageData) {
      console.warn("⚠️ No image data provided");
      return require("../assets/images/icon.png");
    }

    // Handle array of image names - take the first one
    let firstImageName: string;
    if (Array.isArray(imageData)) {
      firstImageName = imageData[0];
      console.log(
        `📸 Multiple images found, using first: "${firstImageName}" from [${imageData.join(
          ", "
        )}]`
      );
    } else {
      // Handle comma-separated string - take the first one
      firstImageName = imageData.includes(",")
        ? imageData.split(",")[0].trim()
        : imageData;
      console.log(`📸 Single image: "${firstImageName}"`);
    }

    if (!firstImageName) {
      console.warn("⚠️ No valid image name found");
      return require("../assets/images/icon.png");
    }

    const supabaseUrl =
      Constants.expoConfig?.extra?.supabaseUrl || process.env.SUPABASE_URL;

    if (!supabaseUrl) {
      console.error("❌ Supabase URL not configured");
      return require("../assets/images/icon.png");
    }

    // Construct the full URL
    const imageUrl = `${supabaseUrl}/storage/v1/object/public/places-images/${firstImageName}`;
    console.log(`🖼️ Image URL constructed:`, imageUrl);

    return { uri: imageUrl };
  };

  const buildSelectedItemsFromSchedule = () => {
    if (!generatedSchedule || generatedSchedule.length === 0) {
      return [];
    }

    const items: any[] = [];

    generatedSchedule.forEach((day: any) => {
      if (!day?.places) return;

      day.places.forEach((place: any) => {
        const placeDetails = getPlaceDetails(place.name);
        if (!placeDetails) return;

        const details = placeDetails.Details || {};
        const imageList = getImageList(placeDetails.Image);

        items.push({
          id:
            placeDetails.id ??
            placeDetails.ID ??
            placeDetails.Id ??
            placeDetails.uuid ??
            placeDetails.Name ??
            place.name,
          name: placeDetails.Name || place.name,
          price: details?.Price || "₱0",
          image: imageList[0] || "",
          images: imageList,
          details,
          suggestedTime: place.suggestedTime,
          dayNumber: day.day,
          timeBlock: place.timeBlock || place.duration || "",
          latitude:
            placeDetails.latitude ??
            placeDetails.Latitude ??
            place.latitude ??
            0,
          longitude:
            placeDetails.longitude ??
            placeDetails.Longitude ??
            place.longitude ??
            0,
        });
      });
    });

    return items;
  };

  // Toggle place selection for mix and match
  const togglePlaceSelection = (placeName: string) => {
    if (stateMachine) {
      handlePlaceSelection(placeName);
    } else {
      // Fallback to old method
      setSelectedPlaces((prev) => {
        const newSet = new Set(prev);
        if (newSet.has(placeName)) {
          newSet.delete(placeName);
        } else {
          newSet.add(placeName);
        }
        return newSet;
      });
    }
  };

  // Get full place details from available places
  const getPlaceDetails = (placeName: string) => {
    if (!placeName) return null;

    // Try exact match first (case-insensitive)
    let place = availablePlaces.find(
      (p) => p.Name?.toLowerCase().trim() === placeName?.toLowerCase().trim()
    );

    // If not found, try partial match
    if (!place) {
      place = availablePlaces.find(
        (p) =>
          p.Name?.toLowerCase().includes(placeName?.toLowerCase().trim()) ||
          placeName?.toLowerCase().includes(p.Name?.toLowerCase().trim())
      );
    }

    if (place) {
      console.log(`✅ Found place details for "${placeName}":`, {
        name: place.Name,
        hasImage: !!place.Image,
        image: place.Image,
      });
    } else {
      console.warn(
        `⚠️ Could not find place details for "${placeName}" in ${availablePlaces.length} available places`
      );
      // Log first few available place names for debugging
      if (availablePlaces.length > 0) {
        console.log(
          "Available places sample:",
          availablePlaces.slice(0, 5).map((p) => p.Name)
        );
      }
    }

    return place;
  };

  // View place details
  const handleViewPlaceDetails = (placeName: string) => {
    const place = getPlaceDetails(placeName);
    if (place) {
      setViewingPlaceDetails(place);
    }
  };

  // Close place details
  const handleClosePlaceDetails = () => {
    setViewingPlaceDetails(null);
  };

  // Toggle place selection for schedule generation
  const togglePlaceSelectionForSchedule = (placeName: string) => {
    setSelectedPlacesForSchedule((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(placeName)) {
        newSet.delete(placeName);
      } else {
        newSet.add(placeName);
      }
      return newSet;
    });
  };

  // Generate schedule from selected places
  const handleGenerateSchedule = async () => {
    if (selectedPlacesForSchedule.size === 0) {
      Alert.alert(
        "No Places Selected",
        "Please select at least one place to generate your schedule.",
        [{ text: "OK" }]
      );
      return;
    }

    setIsGeneratingSchedule(true);
    try {
      console.log("🎯 Generating schedule for selected places...");

      // Get selected places data
      const selectedPlacesData = Array.from(selectedPlacesForSchedule).map(
        (placeName) => {
          const place = availablePlaces.find((p) => p.Name === placeName);
          return {
            name: placeName,
            estimatedVisit: place?.EstimatedVisit || "2 hours",
            openingHours: place?.OpeningHours || "9:00 AM - 6:00 PM",
            category: place?.Category || "Attraction",
          };
        }
      );

      // Build trip info payload
      const tripInfoPayload = {
        destination: tripContext.destination,
        startDate: tripContext.startDate,
        endDate: tripContext.endDate,
        hoursAvailable: tripContext.hoursAvailable || 8,
        startTime: tripContext.startTime,
        endTime: tripContext.endTime,
        mood: tripContext.mood || [],
        goal: tripContext.goal || [],
        companions: tripContext.companions,
        transport: tripContext.transport,
        budget: tripContext.budget,
      };

      // Generate schedule using aiClient
      const scheduleResponse = await generateDetailedSchedule({
        selectedPlaces: selectedPlacesData,
        tripInfo: tripInfoPayload,
        startDate: tripContext.startDate,
        endDate: tripContext.endDate,
        language: tripContext.detectedLanguage, // Pass detected language for multilingual schedule
      });

      console.log("✅ Schedule generated:", scheduleResponse);
      setGeneratedSchedule(scheduleResponse.schedule || []);
      setShowSchedule(true);
      setCurrentStep("schedule");

      // Brief speech for schedule
      const scheduleText = `Perfect! Here's your personalized schedule.`;
      try {
        await playAudioResponse(await generateSpeech(scheduleText, "english"));
      } catch (ttsError) {
        console.warn("⚠️ TTS generation failed:", ttsError);
      }
    } catch (error) {
      console.error("❌ Error generating schedule:", error);
      Alert.alert("Error", "Failed to generate schedule. Please try again.", [
        { text: "OK" },
      ]);
    } finally {
      setIsGeneratingSchedule(false);
    }
  };

  // Calculate total cost from selected places
  const calculateTotalCost = (itemsOverride?: any[]) => {
    const sourceItems = itemsOverride
      ? itemsOverride
      : Array.from(selectedPlacesForSchedule)
          .map((placeName) => {
            const place = availablePlaces.find((p) => p.Name === placeName);
            if (!place) return null;
            return {
              name: place.Name,
              price: place?.Details?.Price || "",
            };
          })
          .filter(Boolean);

    const perDayTotal = sourceItems.reduce((sum: number, item: any) => {
      const priceString = item?.price || "";
      if (!priceString || /free/i.test(priceString)) return sum;

      const cleanPrice = priceString.replace(/,/g, "");
      const priceMatches = cleanPrice.match(/₱(\d+)(?:–₱(\d+))?/);
      if (priceMatches) {
        const minPrice = parseInt(priceMatches[1]);
        const maxPrice = priceMatches[2] ? parseInt(priceMatches[2]) : minPrice;
        return sum + (minPrice + maxPrice) / 2;
      }
      return sum;
    }, 0);

    // Calculate number of days
    let numberOfDays = 1;
    if (tripContext.startDate && tripContext.endDate) {
      try {
        const parseDate = (dateStr: string) => {
          let date = new Date(dateStr);
          if (isNaN(date.getTime())) {
            const parts = dateStr.split("/");
            if (parts.length === 3) {
              date = new Date(
                parseInt(parts[2]),
                parseInt(parts[0]) - 1,
                parseInt(parts[1])
              );
            }
          }
          return date;
        };
        const start = parseDate(tripContext.startDate);
        const end = parseDate(tripContext.endDate);
        if (!isNaN(start.getTime()) && !isNaN(end.getTime())) {
          const diffTime = Math.abs(end.getTime() - start.getTime());
          const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
          numberOfDays = diffDays > 0 ? diffDays : 1;
        }
      } catch (e) {
        // Silent fail, use default 1 day
      }
    }

    return perDayTotal * numberOfDays;
  };

  // Show cost breakdown
  const handleShowCostBreakdown = async (itemsOverride?: any[]) => {
    const itemsForBreakdown = itemsOverride
      ? itemsOverride.map((item: any) => ({
          name: item.name,
          price: item.price,
        }))
      : (Array.from(selectedPlacesForSchedule)
          .map((placeName) => {
            const place = availablePlaces.find((p) => p.Name === placeName);
            if (!place) return null;
            return {
              name: placeName,
              price: place?.Details?.Price || "",
            };
          })
          .filter(Boolean) as { name: string; price: string }[]);

    const breakdown = itemsForBreakdown.map((item) => {
      const priceString = item.price || "";
      if (!priceString || /free/i.test(priceString)) {
        return { name: item.name, estimatedCost: 0 };
      }

      const cleanPrice = priceString.replace(/,/g, "");
      const priceMatches = cleanPrice.match(/₱(\d+)(?:–₱(\d+))?/);
      if (priceMatches) {
        const minPrice = parseInt(priceMatches[1]);
        const maxPrice = priceMatches[2] ? parseInt(priceMatches[2]) : minPrice;
        return {
          name: item.name,
          estimatedCost: (minPrice + maxPrice) / 2,
        };
      }

      return { name: item.name, estimatedCost: 0 };
    });

    setCostBreakdownItems(breakdown);

    const total = calculateTotalCost(itemsOverride ?? itemsForBreakdown);
    setTotalCost(total);
    setShowCostBreakdown(true);
    setCurrentStep("cost");

    // Brief speech for cost breakdown
    const costText = `Here's your cost breakdown. Total: ₱${total.toLocaleString()}.`;
    try {
      await playAudioResponse(await generateSpeech(costText, "english"));
    } catch (ttsError) {
      console.warn("⚠️ TTS generation failed:", ttsError);
    }
  };

  // Generate commute routes
  const handleGenerateCommuteRoutes = async (
    itemsOverride?: any[],
    autoDisplay: boolean = true
  ) => {
    const hasManualSelection = selectedPlacesForSchedule.size > 0;
    const hasOverride = !!itemsOverride && itemsOverride.length > 0;

    if (!hasManualSelection && !hasOverride) {
      Alert.alert(
        "No Places Selected",
        "Please select places first to generate commute routes.",
        [{ text: "OK" }]
      );
      return;
    }

    setIsGeneratingRoutes(true);
    try {
      console.log("🎯 Generating commute routes...");

      // Get user's current location
      let userLocation = { latitude: 14.4594, longitude: 120.9366 }; // Default location
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === "granted") {
          const location = await Location.getCurrentPositionAsync({});
          userLocation = {
            latitude: location.coords.latitude,
            longitude: location.coords.longitude,
          };
        }
      } catch (locError) {
        console.warn("⚠️ Using default location");
      }

      // Create locations array
      const selectedForRouting = hasOverride
        ? itemsOverride!.map((item: any) => ({
            name: item.name,
            latitude: item.latitude || 0,
            longitude: item.longitude || 0,
          }))
        : Array.from(selectedPlacesForSchedule).map((placeName) => {
            const place = availablePlaces.find((p) => p.Name === placeName);
            return {
              name: placeName,
              latitude: place?.latitude || 14.4594,
              longitude: place?.longitude || 120.9366,
            };
          });

      const locations = [
        {
          name: "Your Location",
          latitude: userLocation.latitude,
          longitude: userLocation.longitude,
        },
        ...selectedForRouting,
      ];

      // Generate routes using aiClient with detected language
      const detectedLang = conversationState.tripContext.detectedLanguage;
      const routesResponse = await fetchCommuteRoutes(
        locations,
        tripContext.destination || "Your Destination",
        detectedLang // Pass detected language for multilingual routes
      );

      console.log("✅ Routes generated:", routesResponse);
      setCommuteRoutes(routesResponse.routes || []);

      // Only show routes if autoDisplay is true (manual button press)
      if (autoDisplay) {
        setShowCommuteRoutes(true);
        setCurrentStep("routes");

        // Brief speech for routes (only when showing) - use detected language
        const languageMap: { [key: string]: string } = {
          "en-PH": "english",
          en: "english",
          ja: "japanese",
          ko: "korean",
          zh: "chinese",
          tl: "tagalog",
          ceb: "cebuano",
        };
        const languageForTTS =
          languageMap[detectedLang || "en-PH"] || "english";

        // Import and use the multilingual routes intro function
        const { generateMultilingualRoutesIntro } = await import(
          "../lib/aiResponseHandler"
        );
        const routesText = await generateMultilingualRoutesIntro(detectedLang);

        try {
          await playAudioResponse(
            await generateSpeech(routesText, languageForTTS)
          );
        } catch (ttsError) {
          console.warn("⚠️ TTS generation failed:", ttsError);
        }
      }

      stateMachine?.setRoutes(routesResponse);

      return { routesResponse, locations };
    } catch (error) {
      console.error("❌ Error generating routes:", error);
      Alert.alert(
        "Error",
        "Failed to generate commute routes. Please try again.",
        [{ text: "OK" }]
      );
    } finally {
      setIsGeneratingRoutes(false);
    }
  };

  const handleFinalizeTripFlow = async () => {
    if (!stateMachine) {
      return;
    }

    if (!generatedSchedule || generatedSchedule.length === 0) {
      Alert.alert(
        "No Schedule",
        "Generate a schedule first before finalizing your trip.",
        [{ text: "OK" }]
      );
      return;
    }

    setIsFinalizingTrip(true);
    try {
      const items = buildSelectedItemsFromSchedule();
      if (!items || items.length === 0) {
        throw new Error("No items found in generated schedule.");
      }

      setFinalizedSelectedItems(items);
      setSelectedPlacesForSchedule(new Set(items.map((item) => item.name)));

      // Calculate cost breakdown internally (don't show UI)
      const breakdown = items.map((item: any) => {
        const priceString = item.price || "";
        if (!priceString || /free/i.test(priceString)) {
          return { name: item.name, estimatedCost: 0 };
        }

        const cleanPrice = priceString.replace(/,/g, "");
        const priceMatches = cleanPrice.match(/₱(\d+)(?:–₱(\d+))?/);
        if (priceMatches) {
          const minPrice = parseInt(priceMatches[1]);
          const maxPrice = priceMatches[2]
            ? parseInt(priceMatches[2])
            : minPrice;
          return {
            name: item.name,
            estimatedCost: (minPrice + maxPrice) / 2,
          };
        }

        return { name: item.name, estimatedCost: 0 };
      });

      setCostBreakdownItems(breakdown);
      const total = calculateTotalCost(items);
      setTotalCost(total);

      console.log("💰 Cost calculated:", { total, breakdown });

      // Generate and SHOW commute routes
      await handleGenerateCommuteRoutes(items, true); // Pass true to auto-display routes

      // Hide schedule, show routes
      setShowSchedule(false);
    } catch (error) {
      console.error("❌ Error during trip finalization:", error);
      Alert.alert(
        "Error",
        "We couldn't finalize your trip. Please try again or adjust your selections.",
        [{ text: "OK" }]
      );
    } finally {
      setIsFinalizingTrip(false);
    }
  };

  // Save and confirm trip
  const handleSaveAndConfirmTrip = async (options?: {
    items?: any[];
    routesData?: any;
    locations?: any[];
  }) => {
    setIsSavingTrip(true);
    try {
      console.log("🎯 Saving trip to database...");

      const items = options?.items?.length
        ? options.items
        : finalizedSelectedItems.length > 0
        ? finalizedSelectedItems
        : buildSelectedItemsFromSchedule();

      if (!items || items.length === 0) {
        throw new Error("No finalized items available to save.");
      }

      const userId = await storageService.getUserId();
      if (!userId) {
        Alert.alert("Error", "Please log in to save your trip.", [
          { text: "OK" },
        ]);
        return;
      }

      const scheduleData =
        conversationState.schedule?.schedule || generatedSchedule;
      const scheduleMetadata = conversationState.schedule?.metadata;

      const derivedDaysHours =
        scheduleMetadata?.duration ??
        (conversationState.tripContext.hoursAvailable
          ? `${conversationState.tripContext.hoursAvailable} hours`
          : scheduleData?.length
          ? `${scheduleData.length} day${scheduleData.length !== 1 ? "s" : ""}`
          : "1 day");

      // Prepare cost breakdown data
      const costBreakdown = {
        totalCost: totalCost,
        breakdownItems: costBreakdownItems,
        calculatedAt: new Date().toISOString(),
      };

      console.log("💰 Cost breakdown before saving:", {
        totalCost,
        costBreakdownItems,
        costBreakdown,
      });

      // Format schedule data to match itinerary.tsx structure
      const formattedSchedule = scheduleData
        .filter((daySchedule: any) => {
          return (
            daySchedule.places &&
            Array.isArray(daySchedule.places) &&
            daySchedule.places.length > 0
          );
        })
        .map((daySchedule: any, index: number) => ({
          day: index + 1,
          date: daySchedule.date || null,
          totalDuration: daySchedule.totalDuration,
          startTime: daySchedule.startTime || null,
          endTime: daySchedule.endTime || null,
          places: daySchedule.places.map((scheduledPlace: any) => {
            const placeDetails = getPlaceDetails(scheduledPlace.name);
            return {
              name: scheduledPlace.name,
              suggestedTime: scheduledPlace.suggestedTime,
              timeBlock: scheduledPlace.timeBlock,
              duration: scheduledPlace.duration,
              reason: scheduledPlace.reason,
              placeData: placeDetails
                ? {
                    id: placeDetails.id || placeDetails.ID || placeDetails.uuid,
                    latitude:
                      placeDetails.latitude || placeDetails.Latitude || 0,
                    longitude:
                      placeDetails.longitude || placeDetails.Longitude || 0,
                    address: placeDetails.Address || "",
                    image:
                      (placeDetails.Image && placeDetails.Image[0]) || null,
                    category: placeDetails.category || "",
                    price: placeDetails.Details?.Price || "₱0",
                  }
                : null,
            };
          }),
        }));

      console.log("📅 Formatted schedule:", formattedSchedule);

      // Prepare trip data for saving (matching itinerary.tsx structure)
      const tripData = {
        user_id: userId,
        destination:
          conversationState.tripContext.destination ||
          tripContext.destination ||
          "Bacoor, Cavite",
        days_hours: derivedDaysHours,
        selected_items: items.map((item: any) => ({
          id: item.id,
          name: item.name,
          price: item.price || "₱0",
          image: item.image || "",
          details: item.details || {},
          suggestedTime: item.suggestedTime,
          dayNumber: item.dayNumber,
          timeBlock: item.timeBlock,
          latitude: item.latitude || 0,
          longitude: item.longitude || 0,
        })),
        total_cost: totalCost,
        current_trip: true,
        trip_info: {
          destination:
            conversationState.tripContext.destination ||
            tripContext.destination,
          startDate: conversationState.tripContext.startDate,
          endDate: conversationState.tripContext.endDate,
          hoursAvailable: conversationState.tripContext.hoursAvailable,
          mood: conversationState.tripContext.mood,
          goal: conversationState.tripContext.goal,
          companions: conversationState.tripContext.companions,
          transport: conversationState.tripContext.transport,
          budget: conversationState.tripContext.budget,
          costBreakdown: costBreakdown, // Save cost breakdown in trip_info
          generatedAt: new Date().toISOString(),
        },
        schedule: formattedSchedule,
      };

      console.log(
        "✅ Trip data prepared (full structure):",
        JSON.stringify(tripData, null, 2)
      );
      console.log("💰 Total cost being saved:", tripData.total_cost);
      console.log(
        "📦 Cost breakdown in trip_info:",
        tripData.trip_info.costBreakdown
      );

      const { data, error } = await tripService.saveTrip(tripData);
      if (error || !data) {
        throw error || new Error("Trip data not returned");
      }

      const tripId = data.id;

      // Store the trip ID for navigation
      setSavedTripId(tripId);
      console.log("✅ Trip saved with ID:", tripId);

      // Save commute routes to database
      // Use commuteRoutes from state (already generated)
      const routesPayload = conversationState.routes || {
        routes: commuteRoutes,
      };

      // Include user's starting location as first item in locations array
      const startingLocation = userLocation || {
        latitude: 14.4594,
        longitude: 120.9366,
      };
      const locationsPayload = [
        {
          name: "Your Location",
          latitude: startingLocation.latitude,
          longitude: startingLocation.longitude,
        },
        ...items.map((item) => ({
          name: item.name,
          latitude: item.latitude || 0,
          longitude: item.longitude || 0,
        })),
      ];

      console.log("🚌 Routes data check:", {
        hasRoutesPayload: !!routesPayload,
        routesPayloadType: typeof routesPayload,
        hasRoutesArray: routesPayload?.routes ? true : false,
        routesCount: routesPayload?.routes?.length || 0,
        commuteRoutesCount: commuteRoutes?.length || 0,
        locationsCount: locationsPayload?.length || 0,
        routesPayload: routesPayload,
        locationsPayload: locationsPayload,
      });

      if (tripId && (routesPayload?.routes || commuteRoutes?.length > 0)) {
        const routesToSave = routesPayload?.routes
          ? routesPayload
          : { routes: commuteRoutes };
        console.log("🚌 Saving commute routes to database...");
        console.log("   Trip ID:", tripId);
        console.log("   Routes data:", JSON.stringify(routesToSave, null, 2));
        console.log("   Locations:", JSON.stringify(locationsPayload, null, 2));

        const routesSaveResult = await tripService.saveRoutes(
          tripId,
          routesToSave,
          locationsPayload
        );

        if (routesSaveResult.error) {
          console.error("❌ Failed to save routes:", routesSaveResult.error);
          console.error(
            "   Error details:",
            JSON.stringify(routesSaveResult.error, null, 2)
          );
        } else {
          console.log("✅ Commute routes saved successfully");
          console.log("   Saved data:", routesSaveResult.data);
        }
      } else {
        console.warn("⚠️ No routes data to save - reasons:");
        console.warn("   - tripId exists:", !!tripId);
        console.warn("   - routesPayload exists:", !!routesPayload);
        console.warn(
          "   - routesPayload.routes exists:",
          !!routesPayload?.routes
        );
        console.warn("   - routesPayload content:", routesPayload);
      }

      // Hide routes, show confirmation
      setShowCommuteRoutes(false);
      setShowTripConfirmation(true);
      setCurrentStep("confirm");

      // Brief speech for confirmation with detected language
      const detectedLang = conversationState.tripContext.detectedLanguage;
      const confirmText = generateTripSavedConfirmation(detectedLang);

      // Get language for TTS
      const languageMap: { [key: string]: string } = {
        "en-PH": "english",
        en: "english",
        ja: "japanese",
        ko: "korean",
        zh: "chinese",
        tl: "tagalog",
        ceb: "cebuano",
      };
      const languageForTTS = languageMap[detectedLang || "en-PH"] || "english";

      try {
        await speakSection(confirmText, true, languageForTTS);
      } catch (ttsError) {
        console.warn("⚠️ TTS generation failed:", ttsError);
      }
    } catch (error) {
      console.error("❌ Error saving trip:", error);
      Alert.alert("Error", "Failed to save trip. Please try again.", [
        { text: "OK" },
      ]);
    } finally {
      setIsSavingTrip(false);
    }
  };

  // Helper function to generate speech (React Native compatible)
  const generateSpeech = async (
    text: string,
    language: string = "english"
  ): Promise<string> => {
    try {
      // Check if API key is available
      const apiKey = Constants.expoConfig?.extra?.openaiApiKey;
      if (!apiKey) {
        console.warn(
          "⚠️ OpenAI API key not configured, skipping TTS generation"
        );
        throw new Error("OpenAI API key not configured");
      }

      console.log(`🎙️ Converting AI response to speech in English...`);

      // Use English-only voice
      const voice = "fable";
      console.log(`🔊 Using voice: ${voice} for English`);

      const response = await axios.post(
        "https://api.openai.com/v1/audio/speech",
        {
          model: "tts-1",
          input: text,
          voice: voice,
          response_format: "mp3",
        },
        {
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          responseType: "arraybuffer",
          timeout: 20000, // Increased to 20 seconds for TTS
        }
      );

      // Convert audio data to base64 string (React Native compatible)
      const audioData = response.data;
      const base64Audio = btoa(
        new Uint8Array(audioData).reduce(
          (data, byte) => data + String.fromCharCode(byte),
          ""
        )
      );
      const audioUrl = `data:audio/mp3;base64,${base64Audio}`;

      console.log("✅ Speech generated successfully");
      return audioUrl;
    } catch (error: any) {
      console.error("❌ Error generating speech:", {
        message: error.message,
        status: error.response?.status,
        statusText: error.response?.statusText,
        code: error.code,
      });
      throw error;
    }
  };

  // Handle showing recommendations
  const handleShowRecommendations = async () => {
    if (!tripContext.destination || availablePlaces.length === 0) {
      Alert.alert(
        "Not Ready",
        "I need at least a destination to show recommendations. Please tell me where you'd like to go!",
        [{ text: "OK" }]
      );
      return;
    }

    setIsLoadingRecommendations(true);
    try {
      console.log("🎯 Fetching recommendations...");

      // Filter places by destination if possible
      const filteredPlaces = availablePlaces.filter(
        (place) =>
          !tripContext.destination ||
          place.Location?.toLowerCase().includes(
            tripContext.destination.toLowerCase()
          )
      );

      const placesToUse =
        filteredPlaces.length > 0 ? filteredPlaces : availablePlaces;
      console.log(`📍 Using ${placesToUse.length} places for recommendations`);

      const recs = await fetchRecommendationsFromContext(
        tripContext,
        placesToUse
      );
      setRecommendations(recs);
      setShowRecommendations(true);
      setTripContext((prev) => ({ ...prev, stage: "recommending" }));

      console.log("✅ Recommendations loaded successfully");
    } catch (error) {
      console.error("❌ Error fetching recommendations:", error);
      Alert.alert(
        "Error",
        "Failed to fetch recommendations. Please try again.",
        [{ text: "OK" }]
      );
    } finally {
      setIsLoadingRecommendations(false);
    }
  };

  // Create itinerary from selected places (mix and match)
  const handleCreateItinerary = () => {
    if (selectedPlaces.size === 0) {
      Alert.alert(
        "No Places Selected",
        "Please select at least one place to create your itinerary.",
        [{ text: "OK" }]
      );
      return;
    }

    // Get all recommendation places from both sets
    const allRecommendedPlaces = [
      ...(recommendations.set1?.places || []),
      ...(recommendations.set2?.places || []),
    ];

    // Map selected place names to full place objects with recommendation data
    const selectedPlacesList = Array.from(selectedPlaces).map((placeName) => {
      const recPlace = allRecommendedPlaces.find(
        (p: any) => p.name?.toLowerCase() === placeName.toLowerCase()
      );
      const fullPlace = availablePlaces.find(
        (p) => p.Name?.toLowerCase() === placeName.toLowerCase()
      );

      return {
        place: fullPlace || { Name: placeName },
        reason: recPlace?.reason || "",
        timeBlock: recPlace?.timeBlock || "Morning",
        duration: recPlace?.duration || "1-2 hours",
        suggestedTime: recPlace?.suggestedTime,
        dayNumber: recPlace?.dayNumber,
      };
    });

    console.log(
      `✅ Creating itinerary with ${selectedPlacesList.length} places`
    );

    // Navigate to loading screen with trip info
    const params = new URLSearchParams();
    if (tripContext.destination)
      params.append("destination", tripContext.destination);
    if (tripContext.startDate)
      params.append("startDate", tripContext.startDate);
    if (tripContext.endDate) params.append("endDate", tripContext.endDate);
    if (tripContext.hoursAvailable)
      params.append("hoursAvailable", tripContext.hoursAvailable.toString());
    if (tripContext.startTime)
      params.append("startTime", JSON.stringify(tripContext.startTime));
    if (tripContext.endTime)
      params.append("endTime", JSON.stringify(tripContext.endTime));
    if (tripContext.mood) params.append("mood", tripContext.mood.join(","));
    if (tripContext.goal) params.append("goal", tripContext.goal.join(","));
    if (tripContext.companions)
      params.append("companions", tripContext.companions);
    if (tripContext.transport)
      params.append("transport", tripContext.transport);
    if (tripContext.budget)
      params.append("budget", tripContext.budget.toString());
    params.append("selectedItems", JSON.stringify(selectedPlacesList));

    router.push({
      pathname: "/loading",
      params: Object.fromEntries(params),
    });
  };

  // Quick select all places from a recommendation set
  const handleQuickSelectSet = (set: "set1" | "set2") => {
    if (!recommendations || !recommendations[set]) return;

    const setPlaces = recommendations[set].places || [];
    if (stateMachine) {
      setPlaces.forEach((place: any) => {
        if (place.name) {
          stateMachine.addSelectedPlace(place.name);
        }
      });
    } else {
      setSelectedPlaces((prev) => {
        const newSet = new Set(prev);
        setPlaces.forEach((place: any) => {
          if (place.name) {
            newSet.add(place.name);
          }
        });
        return newSet;
      });
      setSelectedPlacesForSchedule((prev) => {
        const newSet = new Set(prev);
        setPlaces.forEach((place: any) => {
          if (place.name) {
            newSet.add(place.name);
          }
        });
        return newSet;
      });
    }
  };

  return (
    <View style={styles.container}>
      {/* Profile Section */}
      <View style={styles.profileContainer}>
        <TouchableOpacity
          style={styles.profileInfo}
          onPress={toggleProfileMenu}
          activeOpacity={0.7}
        >
          <Ionicons name="person-circle" size={40} color="#2c3e50" />
          <Text style={styles.profileName}>{userName}</Text>
          <Ionicons
            name={showProfileMenu ? "chevron-up" : "chevron-down"}
            size={20}
            color="#64748b"
            style={styles.chevronIcon}
          />
        </TouchableOpacity>

        {/* Profile Dropdown Menu */}
        {showProfileMenu && (
          <View style={styles.profileMenu}>
            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => {
                router.push("/history");
                setShowProfileMenu(false);
              }}
              activeOpacity={0.7}
            >
              <Ionicons name="time-outline" size={20} color="#51B4EB" />
              <TranslatedText style={styles.menuItemText}>
                Trip History
              </TranslatedText>
            </TouchableOpacity>

            <View style={styles.menuDivider} />

            <TouchableOpacity
              style={styles.menuItem}
              onPress={async () => {
                if (userId) {
                  const { isPartner, error } =
                    await userService.checkPartnerStatus(userId);
                  if (!error) {
                    if (isPartner) {
                      router.push("/business-dashboard");
                    } else {
                      router.push("/business-onboarding");
                    }
                  } else {
                    console.error("Error checking partner status:", error);
                  }
                }
                setShowProfileMenu(false);
              }}
            >
              <Ionicons name="business-outline" size={20} color="#51B4EB" />
              <TranslatedText style={styles.menuItemText}>
                Partner with Us
              </TranslatedText>
            </TouchableOpacity>

            <View style={styles.menuDivider} />

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => {
                router.push("/language");
                setShowProfileMenu(false);
              }}
              activeOpacity={0.7}
            >
              <Ionicons name="language-outline" size={20} color="#51B4EB" />
              <TranslatedText style={styles.menuItemText}>
                Change Language
              </TranslatedText>
            </TouchableOpacity>

            <View style={styles.menuDivider} />

            <TouchableOpacity
              style={styles.menuItem}
              onPress={handleLogout}
              activeOpacity={0.7}
            >
              <Ionicons name="log-out-outline" size={20} color="#ef4444" />
              <TranslatedText style={styles.menuItemTextDanger}>
                Log out
              </TranslatedText>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Main Content Area */}
      <View style={styles.contentContainer}>
        {/* Trip Context Pills - Only show when we have context */}
        {(tripContext.destination ||
          tripContext.mood ||
          tripContext.companions) &&
          !showRecommendations && (
            <View style={styles.tripContextBar}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {tripContext.destination && (
                  <View style={styles.contextPill}>
                    <Ionicons name="location" size={14} color="#51B4EB" />
                    <Text style={styles.contextPillText}>
                      {tripContext.destination}
                    </Text>
                  </View>
                )}
                {tripContext.mood && tripContext.mood.length > 0 && (
                  <View style={styles.contextPill}>
                    <Ionicons name="happy" size={14} color="#51B4EB" />
                    <Text style={styles.contextPillText}>
                      {tripContext.mood.join(", ")}
                    </Text>
                  </View>
                )}
                {tripContext.companions && (
                  <View style={styles.contextPill}>
                    <Ionicons name="people" size={14} color="#51B4EB" />
                    <Text style={styles.contextPillText}>
                      {tripContext.companions}
                    </Text>
                  </View>
                )}
                {tripContext.budget && (
                  <View style={styles.contextPill}>
                    <Ionicons name="cash" size={14} color="#51B4EB" />
                    <Text style={styles.contextPillText}>
                      ₱{tripContext.budget}
                    </Text>
                  </View>
                )}
                {tripContext.hoursAvailable && (
                  <View style={styles.contextPill}>
                    <Ionicons name="time" size={14} color="#51B4EB" />
                    <Text style={styles.contextPillText}>
                      {tripContext.hoursAvailable}h
                    </Text>
                  </View>
                )}
              </ScrollView>
            </View>
          )}

        {/* Chat Interface */}
        {!showRecommendations && (
          <ScrollView
            ref={chatScrollRef}
            style={styles.chatScrollView}
            contentContainerStyle={styles.chatContent}
            showsVerticalScrollIndicator={false}
          >
            {chatMessages.length === 0 ? (
              /* Welcome State - Only show when no messages */
              <View style={styles.welcomeContainer}>
                <View style={styles.welcomeIconContainer}>
                  <Image
                    source={require("../assets/sansan/sansan-welcome.png")}
                    style={{ width: 160, height: 160 }}
                    resizeMode="contain"
                  />
                </View>
                <TranslatedText style={styles.welcomeTitle}>
                  Book a Trip with Sansan!
                </TranslatedText>
                <TranslatedText style={styles.welcomeSubtitle}>
                  Tell me where you'd like to go, and I'll help plan your
                  perfect trip!
                </TranslatedText>
              </View>
            ) : (
              /* Chat Messages */
              chatMessages.map((message) => (
                <View
                  key={message.id}
                  style={[
                    styles.messageBubbleContainer,
                    message.type === "user"
                      ? styles.userMessageContainer
                      : styles.aiMessageContainer,
                  ]}
                >
                  {message.type === "ai" && (
                    <View style={styles.aiAvatarContainer}>
                      <Image
                        source={require("../assets/sansan/profile-picture.png")}
                        style={{ width: 32, height: 32, borderRadius: 16 }}
                        resizeMode="cover"
                      />
                    </View>
                  )}
                  <View
                    style={[
                      styles.messageBubble,
                      message.type === "user"
                        ? styles.userBubble
                        : styles.aiBubble,
                    ]}
                  >
                    <Text
                      style={[
                        styles.messageText,
                        message.type === "user"
                          ? styles.userText
                          : styles.aiText,
                      ]}
                    >
                      {message.text}
                    </Text>
                  </View>
                  {message.type === "user" && (
                    <View style={styles.userAvatarContainer}>
                      <Ionicons name="person" size={16} color="white" />
                    </View>
                  )}
                </View>
              ))
            )}

            {/* Real-time transcription indicator */}
            {isRecording && (
              <View style={styles.recordingBubble}>
                <View style={styles.recordingPulse}>
                  <View style={styles.recordingDot} />
                </View>
                <Text style={styles.recordingBubbleText}>Listening...</Text>
              </View>
            )}

            {/* Processing indicator */}
            {isProcessing && !isRecording && (
              <View style={styles.processingBubble}>
                <ActivityIndicator size="small" color="#51B4EB" />
                <Text style={styles.processingBubbleText}>Thinking...</Text>
              </View>
            )}

            {/* AI is speaking indicator */}
            {isPlayingResponse && (
              <View style={styles.speakingBubble}>
                <Ionicons name="volume-high" size={16} color="#51B4EB" />
                <Text style={styles.speakingBubbleText}>Speaking...</Text>
              </View>
            )}
          </ScrollView>
        )}

        {/* Recommendations Display - Detailed with Mix & Match */}
        {showRecommendations && recommendations && !viewingPlaceDetails && (
          <View style={styles.recommendationsContainer}>
            <View style={styles.recommendationsHeader}>
              <Text style={styles.recommendationsTitle}>
                <TranslatedText id="ai_suggestions">
                  AI Suggestions
                </TranslatedText>{" "}
                
              </Text>
              <Text style={styles.recommendationsSubtitle}>
                <TranslatedText id="select_places_for_schedule">
                  Select places to build your personalized schedule
                </TranslatedText>
              </Text>
              <View style={styles.regenerateHint}>
                <Ionicons name="refresh-circle" size={16} color="#51B4EB" />
                <Text style={styles.regenerateHintText}>
                  <TranslatedText id="say_show_different_options">
                    Say "show me different options" to regenerate
                  </TranslatedText>
                </Text>
              </View>
            </View>

            {isLoadingRecommendations ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#51B4EB" />
                <Text style={styles.loadingText}>
                  Finding perfect places for you...
                </Text>
              </View>
            ) : (
              <>
                <ScrollView style={styles.recommendationsScroll}>
                  {/* Recommendation Set 1 */}
                  {recommendations.set1 && (
                    <View style={styles.recommendationSet}>
                      <View style={styles.setHeader}>
                        <Text style={styles.setTitle}>
                          {recommendations.set1.title}
                        </Text>
                        <TouchableOpacity
                          style={styles.selectAllButton}
                          onPress={() => handleQuickSelectSet("set1")}
                        >
                          <Ionicons
                            name="checkmark-circle"
                            size={18}
                            color="#51B4EB"
                          />
                          <Text style={styles.selectAllText}>Select All</Text>
                        </TouchableOpacity>
                      </View>

                      {recommendations.set1.places.map(
                        (place: any, idx: number) => {
                          const fullPlace = getPlaceDetails(place.name);
                          const cardPlace = normalizePlaceForCard(
                            fullPlace,
                            place
                          );

                          return (
                            <SelectableRecommendationCard
                              key={`${place.name}-${idx}`}
                              place={cardPlace}
                              reason={place.reason}
                              isSelected={conversationState.selectedPlaces.has(
                                place.name
                              )}
                              onToggleSelect={() =>
                                handlePlaceSelection(place.name)
                              }
                              onViewDetails={() =>
                                handleViewPlaceDetails(place.name)
                              }
                              suggestedTime={
                                place.suggestedTime || place.duration
                              }
                              timeBlock={place.timeBlock}
                              dayNumber={place.day}
                            />
                          );
                        }
                      )}
                    </View>
                  )}

                  {/* Recommendation Set 2 */}
                  {recommendations.set2 && (
                    <View style={styles.recommendationSet}>
                      <View style={styles.setHeader}>
                        <Text style={styles.setTitle}>
                          {recommendations.set2.title}
                        </Text>
                        <TouchableOpacity
                          style={styles.selectAllButton}
                          onPress={() => handleQuickSelectSet("set2")}
                        >
                          <Ionicons
                            name="checkmark-circle"
                            size={18}
                            color="#51B4EB"
                          />
                          <Text style={styles.selectAllText}>Select All</Text>
                        </TouchableOpacity>
                      </View>

                      {recommendations.set2.places.map(
                        (place: any, idx: number) => {
                          const fullPlace = getPlaceDetails(place.name);
                          const cardPlace = normalizePlaceForCard(
                            fullPlace,
                            place
                          );

                          return (
                            <SelectableRecommendationCard
                              key={`${place.name}-${idx}`}
                              place={cardPlace}
                              reason={place.reason}
                              isSelected={conversationState.selectedPlaces.has(
                                place.name
                              )}
                              onToggleSelect={() =>
                                handlePlaceSelection(place.name)
                              }
                              onViewDetails={() =>
                                handleViewPlaceDetails(place.name)
                              }
                              suggestedTime={
                                place.suggestedTime || place.duration
                              }
                              timeBlock={place.timeBlock}
                              dayNumber={place.day}
                            />
                          );
                        }
                      )}
                    </View>
                  )}

                  {/* Bottom Spacer */}
                  <View style={{ height: 100 }} />
                </ScrollView>

                {/* Floating Generate Schedule Button */}
                {conversationState.selectedPlaces.size > 0 && (
                  <View style={styles.floatingButtonContainer}>
                    <TouchableOpacity
                      style={styles.createItineraryButton}
                      onPress={handleContinueAfterSelection}
                      disabled={isGeneratingSchedule}
                    >
                      {isGeneratingSchedule ? (
                        <ActivityIndicator size="small" color="white" />
                      ) : (
                        <Ionicons
                          name="arrow-forward-circle"
                          size={20}
                          color="white"
                        />
                      )}
                      <Text style={styles.createItineraryText}>
                        {isGeneratingSchedule ? (
                          <TranslatedText id="generating_schedule">
                            Generating Schedule...
                          </TranslatedText>
                        ) : (
                          <>
                            <TranslatedText id="continue">
                              Continue
                            </TranslatedText>
                            {` (${conversationState.selectedPlaces.size} ${
                              conversationState.selectedPlaces.size === 1
                                ? "place"
                                : "places"
                            })`}
                          </>
                        )}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </>
            )}
          </View>
        )}

        {/* Schedule Display */}
        {showSchedule && generatedSchedule.length > 0 && (
          <View style={styles.scheduleContainer}>
            <View style={styles.scheduleHeader}>
              <View style={styles.scheduleHeaderContent}>
                <Text style={styles.scheduleTitle}>
                  <TranslatedText id="your_personalized_schedule">
                    Your Personalized Schedule
                  </TranslatedText>
                </Text>
              </View>
            </View>

            <ScrollView style={styles.scheduleContent}>
              {generatedSchedule.map((day: any, idx: number) => (
                <View key={idx} style={styles.dayScheduleCard}>
                  <View style={styles.dayHeader}>
                    <Text style={styles.scheduleDayTitle}>
                      <TranslatedText id="day">Day</TranslatedText> {day.day}
                    </Text>
                    <Text style={styles.scheduleDayTime}>
                      {day.startTime} - {day.endTime}
                    </Text>
                  </View>

                  {day.places.map((place: any, placeIdx: number) => {
                    const placeDetails = getPlaceDetails(place.name);
                    const placeImage = placeDetails?.Image;

                    return (
                      <View key={placeIdx} style={styles.scheduledPlaceItem}>
                        <View style={styles.scheduleLeftColumn}>
                          <View style={styles.timeSlot}>
                            <Text style={styles.timeText}>
                              {place.suggestedTime}
                            </Text>
                          </View>
                          {/* Place thumbnail image - moved below time */}
                          {placeImage && (
                            <Image
                              source={getImageSource(placeImage)}
                              style={styles.schedulePlaceImage}
                              resizeMode="cover"
                              onError={(error) => {
                                console.warn(
                                  `⚠️ Failed to load image for ${place.name}:`,
                                  error.nativeEvent.error
                                );
                              }}
                            />
                          )}
                        </View>
                        <View style={styles.schedulePlaceDetails}>
                          <Text style={styles.schedulePlaceName}>
                            {place.name}
                          </Text>
                          <Text style={styles.placeDuration}>
                            {place.duration}
                          </Text>
                          {place.reason && (
                            <Text style={styles.placeReason}>
                              {place.reason}
                            </Text>
                          )}
                        </View>
                      </View>
                    );
                  })}
                </View>
              ))}
            </ScrollView>

            <View style={styles.scheduleActions}>
              <TouchableOpacity
                style={styles.actionButton}
                onPress={handleFinalizeTripFlow}
                disabled={isFinalizingTrip}
              >
                {isFinalizingTrip ? (
                  <ActivityIndicator size="small" color="white" />
                ) : (
                  <Ionicons name="checkmark-done" size={20} color="white" />
                )}
                <Text style={styles.actionButtonText}>
                  {isFinalizingTrip ? (
                    <TranslatedText id="finalizing">
                      Finalizing...
                    </TranslatedText>
                  ) : (
                    <TranslatedText id="finalize_trip">
                      Finalize Trip
                    </TranslatedText>
                  )}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Cost Breakdown Display */}
        {showCostBreakdown && (
          <View style={styles.costContainer}>
            <View style={styles.costHeader}>
              <Text style={styles.costTitle}>Cost Breakdown</Text>
              <TouchableOpacity
                style={styles.closeCostButton}
                onPress={() => setShowCostBreakdown(false)}
              >
                <Ionicons name="close-circle" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.costContent}>
              <View style={styles.totalCostCard}>
                <Text style={styles.totalCostLabel}>Total Estimated Cost</Text>
                <Text style={styles.totalCostAmount}>
                  ₱{totalCost.toLocaleString()}
                </Text>
              </View>

              <View style={styles.costBreakdownCard}>
                <Text style={styles.costBreakdownTitle}>
                  Cost Breakdown by Place
                </Text>
                {costBreakdownItems.map((item, idx) => (
                  <View
                    key={`${item.name}-${idx}`}
                    style={styles.costBreakdownItem}
                  >
                    <Text style={styles.costBreakdownItemName}>
                      {item.name}
                    </Text>
                    <Text style={styles.costBreakdownItemAmount}>
                      {item.estimatedCost > 0
                        ? `₱${item.estimatedCost.toLocaleString()}`
                        : "Free"}
                    </Text>
                  </View>
                ))}
              </View>

              <View style={styles.paymentOptionsCard}>
                <Text style={styles.paymentOptionsTitle}>
                  <TranslatedText id="payment_options">
                    Payment Options
                  </TranslatedText>
                </Text>
                <View style={styles.costPaymentOption}>
                  <Ionicons name="card" size={20} color="#51B4EB" />
                  <Text style={styles.paymentOptionText}>
                    <TranslatedText id="cash_payment">
                      Cash Payment
                    </TranslatedText>
                  </Text>
                </View>
                <View style={styles.costPaymentOption}>
                  <Ionicons name="phone-portrait" size={20} color="#51B4EB" />
                  <Text style={styles.paymentOptionText}>
                    <TranslatedText id="gcash">GCash</TranslatedText>
                  </Text>
                </View>
                <View style={styles.costPaymentOption}>
                  <Ionicons name="card-outline" size={20} color="#51B4EB" />
                  <Text style={styles.paymentOptionText}>
                    <TranslatedText id="credit_card">
                      Credit Card
                    </TranslatedText>
                  </Text>
                </View>
              </View>
            </ScrollView>

            <View style={styles.costActions}>
              <TouchableOpacity
                style={styles.actionButton}
                onPress={() => handleGenerateCommuteRoutes()}
                disabled={isGeneratingRoutes}
              >
                {isGeneratingRoutes ? (
                  <ActivityIndicator size="small" color="white" />
                ) : (
                  <Ionicons name="car" size={20} color="white" />
                )}
                <Text style={styles.actionButtonText}>
                  {isGeneratingRoutes ? (
                    <TranslatedText id="generating_routes">
                      Generating Routes...
                    </TranslatedText>
                  ) : (
                    <TranslatedText id="view_commute_routes">
                      View Commute Routes
                    </TranslatedText>
                  )}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionButton, styles.saveButton]}
                onPress={() => handleSaveAndConfirmTrip()}
                disabled={isSavingTrip}
              >
                {isSavingTrip ? (
                  <ActivityIndicator size="small" color="white" />
                ) : (
                  <Ionicons name="checkmark-circle" size={20} color="white" />
                )}
                <Text style={styles.actionButtonText}>
                  {isSavingTrip ? (
                    <TranslatedText id="saving">Saving...</TranslatedText>
                  ) : (
                    <TranslatedText id="save_confirm_trip">
                      Save & Confirm Trip
                    </TranslatedText>
                  )}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Commute Routes Display */}
        {showCommuteRoutes && commuteRoutes.length > 0 && (
          <View style={styles.routesContainer}>
            <View style={styles.routesHeader}>
              <Text style={styles.routesTitle}>
                <TranslatedText id="commute_routes">
                  Commute Routes
                </TranslatedText>
              </Text>
              <TouchableOpacity
                style={styles.closeRoutesButton}
                onPress={() => setShowCommuteRoutes(false)}
              >
                <Ionicons name="close-circle" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.routesContent}>
              {commuteRoutes.map((route: any, idx: number) => (
                <View key={idx} style={styles.routeCard}>
                  <View style={styles.routeHeader}>
                    <Text style={styles.routeCardTitle}>
                      {route.from} → {route.to}
                    </Text>
                    <View style={styles.routeTransportBadge}>
                      <Text style={styles.routeTransportText}>
                        {route.transportType}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.routeCardDetails}>
                    <View style={styles.routeDetailItem}>
                      <Ionicons name="time" size={16} color="#51B4EB" />
                      <Text style={styles.routeDetailText}>
                        {route.duration}
                      </Text>
                    </View>
                    <View style={styles.routeDetailItem}>
                      <Ionicons name="cash" size={16} color="#51B4EB" />
                      <Text style={styles.routeDetailText}>{route.price}</Text>
                    </View>
                    {route.distance && (
                      <View style={styles.routeDetailItem}>
                        <Ionicons name="location" size={16} color="#51B4EB" />
                        <Text style={styles.routeDetailText}>
                          {route.distance}
                        </Text>
                      </View>
                    )}
                  </View>

                  <Text style={styles.routeCardDescription}>
                    {route.details}
                  </Text>

                  {route.steps && route.steps.length > 0 && (
                    <View style={styles.routeSteps}>
                      <Text style={styles.routeStepsTitle}>
                        <TranslatedText id="directions">
                          Directions:
                        </TranslatedText>
                      </Text>
                      {route.steps.map((step: string, stepIdx: number) => (
                        <Text key={stepIdx} style={styles.routeStep}>
                          {stepIdx + 1}. {step}
                        </Text>
                      ))}
                    </View>
                  )}
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Commute Routes Display */}
        {showCommuteRoutes && commuteRoutes.length > 0 && (
          <View style={styles.routesContainer}>
            <View style={styles.routesHeader}>
              <Text style={styles.routesTitle}>
                <TranslatedText id="commute_routes">
                  Commute Routes
                </TranslatedText>
              </Text>
            </View>

            <ScrollView style={styles.routesContent}>
              {commuteRoutes.map((route: any, idx: number) => (
                <View key={idx} style={styles.routeCard}>
                  <View style={styles.routeHeader}>
                    <Text style={styles.routeCardTitle}>
                      {route.from} → {route.to}
                    </Text>
                    <View style={styles.routeTransportBadge}>
                      <Text style={styles.routeTransportText}>
                        {route.transportType}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.routeCardDetails}>
                    <View style={styles.routeDetailItem}>
                      <Ionicons name="time" size={16} color="#51B4EB" />
                      <Text style={styles.routeDetailText}>
                        {route.duration}
                      </Text>
                    </View>
                    <View style={styles.routeDetailItem}>
                      <Ionicons name="cash" size={16} color="#51B4EB" />
                      <Text style={styles.routeDetailText}>{route.price}</Text>
                    </View>
                    {route.distance && (
                      <View style={styles.routeDetailItem}>
                        <Ionicons name="location" size={16} color="#51B4EB" />
                        <Text style={styles.routeDetailText}>
                          {route.distance}
                        </Text>
                      </View>
                    )}
                  </View>

                  <Text style={styles.routeCardDescription}>
                    {route.details}
                  </Text>

                  {route.steps && route.steps.length > 0 && (
                    <View style={styles.routeSteps}>
                      <Text style={styles.routeStepsTitle}>
                        <TranslatedText id="directions">
                          Directions:
                        </TranslatedText>
                      </Text>
                      {route.steps.map((step: string, stepIdx: number) => (
                        <Text key={stepIdx} style={styles.routeStep}>
                          {stepIdx + 1}. {step}
                        </Text>
                      ))}
                    </View>
                  )}
                </View>
              ))}
            </ScrollView>

            {/* Routes Actions */}
            <View style={styles.scheduleActions}>
              <TouchableOpacity
                style={[styles.actionButton, { backgroundColor: "#f59e0b" }]}
                onPress={() =>
                  handleGenerateCommuteRoutes(finalizedSelectedItems, true)
                }
                disabled={isGeneratingRoutes}
              >
                {isGeneratingRoutes ? (
                  <ActivityIndicator size="small" color="white" />
                ) : (
                  <Ionicons name="refresh" size={20} color="white" />
                )}
                <Text style={styles.actionButtonText}>
                  {isGeneratingRoutes ? (
                    <TranslatedText id="regenerating">
                      Regenerating...
                    </TranslatedText>
                  ) : (
                    <TranslatedText id="regenerate">Regenerate</TranslatedText>
                  )}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionButton, styles.saveButton]}
                onPress={() => handleSaveAndConfirmTrip()}
                disabled={isSavingTrip}
              >
                {isSavingTrip ? (
                  <ActivityIndicator size="small" color="white" />
                ) : (
                  <Ionicons name="save" size={20} color="white" />
                )}
                <Text style={styles.actionButtonText}>
                  {isSavingTrip ? (
                    <TranslatedText id="saving">Saving...</TranslatedText>
                  ) : (
                    <TranslatedText id="save_trip">Save Trip</TranslatedText>
                  )}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Trip Confirmation Display */}
        {showTripConfirmation && (
          <View style={styles.confirmationContainer}>
            <View style={styles.confirmationHeader}>
              <Text style={styles.confirmationTitle}>
                <TranslatedText id="trip_confirmed">
                  Trip Confirmed!
                </TranslatedText>{" "}
                🎉
              </Text>
            </View>

            <ScrollView style={styles.confirmationContent}>
              <View style={styles.confirmationCard}>
                <Ionicons name="checkmark-circle" size={64} color="#51B4EB" />
                <Text style={styles.confirmationMessage}>
                  <TranslatedText id="trip_saved_successfully">
                    Your trip has been saved successfully!
                  </TranslatedText>
                </Text>
                <Text style={styles.confirmationSubtext}>
                  <TranslatedText id="view_itinerary_anytime">
                    You can view your itinerary anytime from the Explore
                    section.
                  </TranslatedText>
                </Text>
              </View>

              <View style={styles.tripSummaryCard}>
                <Text style={styles.confirmationSummaryTitle}>
                  <TranslatedText id="trip_summary">
                    Trip Summary
                  </TranslatedText>
                </Text>
                <View style={styles.confirmationSummaryRow}>
                  <Text style={styles.confirmationSummaryLabel}>
                    <TranslatedText id="destination">
                      Destination:
                    </TranslatedText>
                  </Text>
                  <Text style={styles.confirmationSummaryValue}>
                    {tripContext.destination}
                  </Text>
                </View>
                <View style={styles.confirmationSummaryRow}>
                  <Text style={styles.confirmationSummaryLabel}>
                    <TranslatedText id="duration">Duration:</TranslatedText>
                  </Text>
                  <Text style={styles.confirmationSummaryValue}>
                    {generatedSchedule.length}{" "}
                    <TranslatedText id="day">day</TranslatedText>
                    {generatedSchedule.length !== 1 ? "s" : ""}
                  </Text>
                </View>
                <View style={styles.confirmationSummaryRow}>
                  <Text style={styles.confirmationSummaryLabel}>
                    <TranslatedText id="places">Places:</TranslatedText>
                  </Text>
                  <Text style={styles.confirmationSummaryValue}>
                    {selectedPlacesForSchedule.size}{" "}
                    <TranslatedText id="selected">selected</TranslatedText>
                  </Text>
                </View>
                <View style={styles.confirmationSummaryRow}>
                  <Text style={styles.confirmationSummaryLabel}>
                    <TranslatedText id="total_cost">Total Cost:</TranslatedText>
                  </Text>
                  <Text style={styles.confirmationSummaryValue}>
                    ₱{totalCost.toLocaleString()}
                  </Text>
                </View>
              </View>
            </ScrollView>

            <View style={styles.confirmationActions}>
              <TouchableOpacity
                style={styles.confirmationButton}
                onPress={() => {
                  if (savedTripId) {
                    router.push({
                      pathname: "/itinerary-detail/[id]" as any,
                      params: { id: savedTripId },
                    });
                  } else {
                    Alert.alert(
                      "Error",
                      "Trip ID not found. Please check your trip history."
                    );
                  }
                }}
              >
                <Ionicons name="document-text" size={20} color="white" />
                <Text style={styles.confirmationButtonText}>
                  <TranslatedText id="view_trip_details">
                    View Trip Details
                  </TranslatedText>
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.confirmationButton, styles.secondaryButton]}
                onPress={() => {
                  // Reset conversation state and go back to home
                  setShowTripConfirmation(false);
                  setCurrentStep("recommendations");
                  router.push("/chatbot");
                }}
              >
                <Ionicons name="home" size={20} color="#51B4EB" />
                <Text
                  style={[
                    styles.confirmationButtonText,
                    styles.secondaryButtonText,
                  ]}
                >
                  <TranslatedText id="back_to_home">
                    Back to Home
                  </TranslatedText>
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Comprehensive Trip Plan Display */}
        {showTripPlan && tripPlan && (
          <View style={styles.tripPlanContainer}>
            <View style={styles.tripPlanHeader}>
              <Text style={styles.tripPlanTitle}>Your Complete Trip Plan</Text>
              <TouchableOpacity
                style={styles.closeTripPlanButton}
                onPress={() => setShowTripPlan(false)}
              >
                <Ionicons name="close-circle" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.tripPlanContent}>
              {/* Trip Summary */}
              <View style={styles.tripSummarySection}>
                <Text style={styles.sectionTitle}>Trip Summary</Text>
                <View style={styles.summaryCard}>
                  <Text style={styles.summaryText}>
                    <Text style={styles.summaryLabel}>Destination: </Text>
                    {tripContext.destination}
                  </Text>
                  {tripContext.companions && (
                    <Text style={styles.summaryText}>
                      <Text style={styles.summaryLabel}>Travelers: </Text>
                      {tripContext.companions}
                    </Text>
                  )}
                  {tripContext.budget && (
                    <Text style={styles.summaryText}>
                      <Text style={styles.summaryLabel}>Budget: </Text>₱
                      {tripContext.budget.toLocaleString()}
                    </Text>
                  )}
                  {tripContext.hoursAvailable && (
                    <Text style={styles.summaryText}>
                      <Text style={styles.summaryLabel}>Duration: </Text>
                      {tripContext.hoursAvailable} hours
                    </Text>
                  )}
                </View>
              </View>

              {/* Recommendations */}
              {tripPlan.recommendations && (
                <View style={styles.tripPlanRecommendationsSection}>
                  <Text style={styles.sectionTitle}>Recommendations</Text>
                  {tripPlan.recommendations.set1 && (
                    <View style={styles.tripPlanRecommendationSet}>
                      <Text style={styles.tripPlanSetTitle}>
                        {tripPlan.recommendations.set1.title}
                      </Text>
                      {tripPlan.recommendations.set1.places.map(
                        (place: any, idx: number) => (
                          <View key={idx} style={styles.tripPlanPlaceItem}>
                            <Text style={styles.tripPlanPlaceName}>
                              • {place.name}
                            </Text>
                            <Text style={styles.tripPlanPlaceReason}>
                              {place.reason}
                            </Text>
                          </View>
                        )
                      )}
                    </View>
                  )}
                  {tripPlan.recommendations.set2 && (
                    <View style={styles.tripPlanRecommendationSet}>
                      <Text style={styles.tripPlanSetTitle}>
                        {tripPlan.recommendations.set2.title}
                      </Text>
                      {tripPlan.recommendations.set2.places.map(
                        (place: any, idx: number) => (
                          <View key={idx} style={styles.tripPlanPlaceItem}>
                            <Text style={styles.tripPlanPlaceName}>
                              • {place.name}
                            </Text>
                            <Text style={styles.tripPlanPlaceReason}>
                              {place.reason}
                            </Text>
                          </View>
                        )
                      )}
                    </View>
                  )}
                </View>
              )}

              {/* Schedule */}
              {tripPlan.schedule && tripPlan.schedule.schedule && (
                <View style={styles.scheduleSection}>
                  <Text style={styles.sectionTitle}>Detailed Schedule</Text>
                  {tripPlan.schedule.schedule.map((day: any, idx: number) => (
                    <View key={idx} style={styles.daySchedule}>
                      <Text style={styles.dayTitle}>Day {day.day}</Text>
                      <Text style={styles.dayTime}>
                        {day.startTime} - {day.endTime}
                      </Text>
                      {day.places.map((place: any, placeIdx: number) => (
                        <View key={placeIdx} style={styles.scheduledPlace}>
                          <Text style={styles.scheduledTime}>
                            {place.suggestedTime}
                          </Text>
                          <Text style={styles.scheduledPlaceName}>
                            {place.name}
                          </Text>
                          <Text style={styles.scheduledDuration}>
                            {place.duration}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ))}
                </View>
              )}

              {/* Routes */}
              {tripPlan.routes && tripPlan.routes.routes && (
                <View style={styles.routesSection}>
                  <Text style={styles.sectionTitle}>Commute Routes</Text>
                  {tripPlan.routes.routes.map((route: any, idx: number) => (
                    <View key={idx} style={styles.routeItem}>
                      <Text style={styles.routeTitle}>
                        {route.from} → {route.to}
                      </Text>
                      <Text style={styles.routeDetails}>
                        {route.transportType} • {route.duration} • {route.price}
                      </Text>
                      <Text style={styles.routeDescription}>
                        {route.details}
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              {/* Cost Breakdown */}
              {tripPlan.costBreakdown && (
                <View style={styles.costSection}>
                  <Text style={styles.sectionTitle}>Cost Breakdown</Text>
                  <View style={styles.costSummary}>
                    <Text style={styles.totalCost}>
                      Total Cost: ₱
                      {tripPlan.costBreakdown.totalCost?.toLocaleString()}
                    </Text>
                    <Text style={styles.budgetStatus}>
                      {tripPlan.costBreakdown.budgetStatus}
                    </Text>
                  </View>

                  {tripPlan.costBreakdown.breakdown && (
                    <View style={styles.costBreakdown}>
                      {tripPlan.costBreakdown.breakdown.map(
                        (item: any, idx: number) => (
                          <View key={idx} style={styles.costItem}>
                            <Text style={styles.costItemName}>{item.name}</Text>
                            <Text style={styles.costItemAmount}>
                              ₱{item.estimatedCost}
                            </Text>
                          </View>
                        )
                      )}
                    </View>
                  )}

                  {tripPlan.costBreakdown.paymentOptions && (
                    <View style={styles.paymentOptions}>
                      <Text style={styles.paymentTitle}>Payment Options</Text>
                      {tripPlan.costBreakdown.paymentOptions.map(
                        (option: any, idx: number) => (
                          <View key={idx} style={styles.paymentOption}>
                            <Text style={styles.paymentMethod}>
                              {option.method}
                            </Text>
                            <Text style={styles.paymentDescription}>
                              {option.description}
                            </Text>
                          </View>
                        )
                      )}
                    </View>
                  )}
                </View>
              )}
            </ScrollView>
          </View>
        )}

        {/* Place Details Modal */}
        {viewingPlaceDetails && (
          <View style={styles.detailsModalContainer}>
            <ScrollView style={styles.detailsModal}>
              {/* Close Button */}
              <TouchableOpacity
                style={styles.closeButton}
                onPress={handleClosePlaceDetails}
              >
                <Ionicons name="close-circle" size={32} color="#64748b" />
              </TouchableOpacity>

              {/* Place Images */}
              {detailImageList.length > 0 ? (
                <ScrollView
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  style={styles.detailsImageCarousel}
                >
                  {detailImageList.map((imageName, idx) => (
                    <Image
                      key={`${viewingPlaceDetails.Name}-image-${idx}`}
                      source={getImageSource(imageName)}
                      style={styles.detailsImage}
                      resizeMode="cover"
                      onError={(error) => {
                        console.error(
                          `❌ Failed to load detail image for ${viewingPlaceDetails.Name}:`,
                          error.nativeEvent.error
                        );
                      }}
                      onLoad={() => {
                        console.log(
                          `✅ Detail image loaded successfully for ${viewingPlaceDetails.Name}`
                        );
                      }}
                    />
                  ))}
                </ScrollView>
              ) : (
                <View
                  style={[styles.detailsImage, styles.detailsPlaceholderImage]}
                >
                  <Ionicons name="image-outline" size={80} color="#cbd5e1" />
                  <Text style={styles.detailsPlaceholderText}>
                    <TranslatedText id="no_image_available">
                      No Image Available
                    </TranslatedText>
                  </Text>
                </View>
              )}

              {/* Place Details Content */}
              <View style={styles.detailsContent}>
                <Text style={styles.detailsName}>
                  {viewingPlaceDetails.Name}
                </Text>

                {viewingPlaceDetails.Location && (
                  <View style={styles.detailsRow}>
                    <Ionicons name="location" size={18} color="#51B4EB" />
                    <Text style={styles.detailsLocation}>
                      {viewingPlaceDetails.Location}
                    </Text>
                  </View>
                )}

                {viewingPlaceDetails.About && (
                  <View style={styles.detailsSection}>
                    <Text style={styles.detailsSectionTitle}>
                      <TranslatedText id="about">About</TranslatedText>
                    </Text>
                    <Text style={styles.detailsText}>
                      {viewingPlaceDetails.About}
                    </Text>
                  </View>
                )}

                {viewingPlaceDetails.Category && (
                  <View style={styles.detailsSection}>
                    <Text style={styles.detailsSectionTitle}>
                      <TranslatedText id="category">Category</TranslatedText>
                    </Text>
                    <Text style={styles.detailsText}>
                      {viewingPlaceDetails.Category}
                    </Text>
                  </View>
                )}

                {viewingPlaceDetails.EstimatedVisit && (
                  <View style={styles.detailsSection}>
                    <Text style={styles.detailsSectionTitle}>
                      <TranslatedText id="estimated_visit_time">
                        Estimated Visit Time
                      </TranslatedText>
                    </Text>
                    <Text style={styles.detailsText}>
                      {viewingPlaceDetails.EstimatedVisit}
                    </Text>
                  </View>
                )}

                {viewingPlaceDetails.OpeningHours && (
                  <View style={styles.detailsSection}>
                    <Text style={styles.detailsSectionTitle}>
                      <TranslatedText id="opening_hours">
                        Opening Hours
                      </TranslatedText>
                    </Text>
                    <Text style={styles.detailsText}>
                      {viewingPlaceDetails.OpeningHours}
                    </Text>
                  </View>
                )}

                {/* Toggle Selection Button */}
                <TouchableOpacity
                  style={[
                    styles.toggleSelectionButton,
                    selectedPlaces.has(viewingPlaceDetails.Name) &&
                      styles.toggleSelectionButtonSelected,
                  ]}
                  onPress={() => {
                    togglePlaceSelection(viewingPlaceDetails.Name);
                    handleClosePlaceDetails();
                  }}
                >
                  <Ionicons
                    name={
                      selectedPlaces.has(viewingPlaceDetails.Name)
                        ? "checkmark-circle"
                        : "add-circle"
                    }
                    size={24}
                    color="white"
                  />
                  <Text style={styles.toggleSelectionText}>
                    {selectedPlaces.has(viewingPlaceDetails.Name) ? (
                      <TranslatedText id="remove_from_selection">
                        Remove from Selection
                      </TranslatedText>
                    ) : (
                      <TranslatedText id="add_to_selection">
                        Add to Selection
                      </TranslatedText>
                    )}
                  </Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        )}
      </View>

      {/* Navigation Cards - Only show when chat hasn't started */}
      {!showRecommendations && !showTripPlan && chatMessages.length === 0 && (
        <View style={styles.navigationContainer}>
          <TouchableOpacity
            style={styles.navigationCard}
            onPress={() => router.push("/dashboard")}
            activeOpacity={0.7}
          >
            <View style={styles.navigationIconContainer}>
              <Ionicons name="compass" size={28} color="#51B4EB" />
            </View>
            <TranslatedText style={styles.navigationCardText}>
              Explore Places
            </TranslatedText>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.navigationCard}
            onPress={() => router.push("/questions")}
            activeOpacity={0.7}
          >
            <View style={styles.navigationIconContainer}>
              <Ionicons name="map" size={26} color="#51B4EB" />
            </View>
            <TranslatedText style={styles.navigationCardText}>
              Manual Planning
            </TranslatedText>
          </TouchableOpacity>
        </View>
      )}

      {/* Modern Voice Button - Show in recommendations, hide in other UI components */}
      {!showSchedule &&
        !showCostBreakdown &&
        !showCommuteRoutes &&
        !showTripConfirmation &&
        !showTripPlan &&
        !viewingPlaceDetails && (
          <View style={styles.voiceButtonContainer}>
            {/* Animated Rings for Recording State */}
            {isRecording && (
              <>
                <Animated.View
                  style={[
                    styles.pulseRing,
                    styles.pulseRing1,
                    getWaveStyle(waveAnim1, 1.4),
                  ]}
                />
                <Animated.View
                  style={[
                    styles.pulseRing,
                    styles.pulseRing2,
                    getWaveStyle(waveAnim2, 1.6),
                  ]}
                />
                <Animated.View
                  style={[
                    styles.pulseRing,
                    styles.pulseRing3,
                    getWaveStyle(waveAnim3, 1.8),
                  ]}
                />
              </>
            )}

            {/* Main Voice Button */}
            <TouchableOpacity
              style={[
                styles.voiceButton,
                isRecording && styles.voiceButtonRecording,
                isProcessing && styles.voiceButtonProcessing,
              ]}
              onPress={handleRecordPress}
              activeOpacity={0.9}
              disabled={isProcessing}
            >
              {isProcessing ? (
                <ActivityIndicator size="large" color="white" />
              ) : isRecording ? (
                <Animated.View
                  style={[
                    styles.stopIconContainer,
                    { transform: [{ scale: micIconScale }] },
                  ]}
                >
                  <View style={styles.stopIcon} />
                </Animated.View>
              ) : (
                <Animated.View style={{ transform: [{ scale: micIconScale }] }}>
                  <Ionicons name="mic" size={40} color="white" />
                </Animated.View>
              )}
            </TouchableOpacity>

            {/* Status Text */}
            <View style={styles.voiceStatusContainer}>
              <Text style={styles.voiceStatusText}>
                {isRecording
                  ? "Listening..."
                  : isProcessing
                  ? "Processing..."
                  : "Tap to speak"}
              </Text>
            </View>
          </View>
        )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Enhanced and simplified styles
  container: {
    flex: 1,
    backgroundColor: "#f8f9fa",
  },
  profileContainer: {
    backgroundColor: "#f8f9fa",
    paddingTop: 60,
    paddingHorizontal: 20,
    paddingBottom: 15,
    position: "relative",
    zIndex: 1000,
  },
  profileInfo: {
    flexDirection: "row",
    alignItems: "center",
  },
  profileName: {
    fontSize: 18,
    fontWeight: "600",
    color: "#2c3e50",
    fontFamily: "Poppins-SemiBold",
    marginLeft: 12,
  },
  chevronIcon: {
    marginLeft: 4,
  },
  profileMenu: {
    position: "absolute",
    top: 110,
    left: 20,
    right: 20,
    backgroundColor: "white",
    borderRadius: 12,
    elevation: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    padding: 8,
    zIndex: 1000,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  menuItemText: {
    fontSize: 16,
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
    marginLeft: 12,
    flex: 1,
  },
  menuItemTextDanger: {
    fontSize: 16,
    color: "#ef4444",
    fontFamily: "Poppins-SemiBold",
    marginLeft: 12,
    flex: 1,
  },
  menuDivider: {
    height: 1,
    backgroundColor: "#e2e8f0",
    marginVertical: 4,
  },
  contentContainer: {
    flex: 1,
  },
  // Trip Context Pills
  tripContextBar: {
    backgroundColor: "white",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  contextPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#eff6ff",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    marginRight: 8,
  },
  contextPillText: {
    fontSize: 13,
    color: "#1e40af",
    fontFamily: "Poppins-SemiBold",
    marginLeft: 6,
  },
  // Chat Interface
  chatScrollView: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  chatContent: {
    padding: 16,
    paddingBottom: 24,
  },
  // Welcome State
  welcomeContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  welcomeIconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "#eff6ff",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 24,
  },
  welcomeTitle: {
    fontSize: 32,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    marginBottom: 12,
    textAlign: "center",
  },
  welcomeSubtitle: {
    fontSize: 16,
    color: "#64748b",
    fontFamily: "Poppins",
    textAlign: "center",
    lineHeight: 24,
    marginBottom: 32,
  },
  // Chat Messages
  messageBubbleContainer: {
    flexDirection: "row",
    marginBottom: 16,
    alignItems: "flex-end",
  },
  userMessageContainer: {
    justifyContent: "flex-end",
  },
  aiMessageContainer: {
    justifyContent: "flex-start",
  },
  aiAvatarContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#51B4EB",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 8,
  },
  userAvatarContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#94a3b8",
    justifyContent: "center",
    alignItems: "center",
    marginLeft: 8,
  },
  messageBubble: {
    maxWidth: "75%",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 20,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },
  userBubble: {
    backgroundColor: "#51B4EB",
    borderBottomRightRadius: 4,
  },
  aiBubble: {
    backgroundColor: "white",
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  messageText: {
    fontSize: 15,
    lineHeight: 22,
    fontFamily: "Poppins",
  },
  userText: {
    color: "white",
  },
  aiText: {
    color: "#1e293b",
  },
  // Real-time Status Bubbles
  recordingBubble: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-end",
    backgroundColor: "#fee2e2",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    marginBottom: 16,
  },
  recordingPulse: {
    marginRight: 8,
  },
  recordingDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#ef4444",
  },
  recordingBubbleText: {
    fontSize: 14,
    color: "#991b1b",
    fontFamily: "Poppins-SemiBold",
  },
  processingBubble: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: "#f0f9ff",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    marginBottom: 16,
  },
  processingBubbleText: {
    fontSize: 14,
    color: "#0369a1",
    fontFamily: "Poppins-SemiBold",
    marginLeft: 8,
  },
  speakingBubble: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "#eff6ff",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    marginBottom: 16,
  },
  speakingBubbleText: {
    fontSize: 14,
    color: "#1e40af",
    fontFamily: "Poppins-SemiBold",
    marginLeft: 8,
  },
  navigationContainer: {
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 12,
    justifyContent: "space-between",
  },
  navigationCard: {
    flex: 1,
    backgroundColor: "white",
    borderRadius: 16,
    padding: 20,
    alignItems: "center",
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  navigationIconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#eff6ff",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
  },
  navigationCardText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
    textAlign: "center",
  },
  // Modern Voice Button Styles
  voiceButtonContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 30,
    paddingBottom: 50,
    position: "relative",
  },
  voiceButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#51B4EB",
    justifyContent: "center",
    alignItems: "center",
    elevation: 8,
    shadowColor: "#51B4EB",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    zIndex: 10,
  },
  voiceButtonRecording: {
    backgroundColor: "#ef4444",
    shadowColor: "#ef4444",
  },
  voiceButtonProcessing: {
    backgroundColor: "#94a3b8",
    shadowColor: "#94a3b8",
  },
  pulseRing: {
    position: "absolute",
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 3,
    borderColor: "#ef4444",
    zIndex: 1,
    left: "50%",
    top: "60%",
    marginLeft: -40,
    marginTop: -40,
  },
  pulseRing1: {
    borderWidth: 2,
  },
  pulseRing2: {
    borderWidth: 1.5,
  },
  pulseRing3: {
    borderWidth: 1,
  },
  voiceStatusContainer: {
    marginTop: 16,
    alignItems: "center",
  },
  voiceStatusText: {
    fontSize: 15,
    color: "#64748b",
    fontFamily: "Poppins",
    textAlign: "center",
  },
  stopIconContainer: {
    justifyContent: "center",
    alignItems: "center",
  },
  stopIcon: {
    width: 28,
    height: 28,
    backgroundColor: "white",
    borderRadius: 6,
  },
  // New styles for voice agent
  recommendationsContainer: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  recommendationsTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
    gap: 12,
  },
  recommendationsTitle: {
    fontSize: 28,
    fontWeight: "800",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    textAlign: "center",
  },
  voiceMicButtonContainer: {
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  voiceMicButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#51B4EB",
    justifyContent: "center",
    alignItems: "center",
    elevation: 8,
    shadowColor: "#51B4EB",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    zIndex: 10,
  },
  pulseRingSmall: {
    position: "absolute",
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 3,
    borderColor: "#ef4444",
    zIndex: 1,
  },
  recommendationsScroll: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  tripInfoSection: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "white",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  tripInfoTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#64748b",
    fontFamily: "Poppins-SemiBold",
    marginBottom: 8,
  },
  tripInfoCards: {
    flexDirection: "row",
  },
  tripInfoCard: {
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    padding: 12,
    marginRight: 8,
    minWidth: 100,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  tripInfoLabel: {
    fontSize: 11,
    color: "#94a3b8",
    fontFamily: "Poppins",
    marginTop: 4,
  },
  tripInfoValue: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    marginTop: 2,
  },
  recommendationsSection: {
    backgroundColor: "white",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    padding: 16,
    maxHeight: 280,
  },
  recommendationCard: {
    backgroundColor: "#f8fafc",
    borderRadius: 16,
    padding: 16,
    marginRight: 12,
    width: 260,
    borderWidth: 2,
    borderColor: "#51B4EB",
  },
  recommendationSetTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
    marginBottom: 12,
  },
  recommendationPlaces: {
    marginBottom: 12,
  },
  recommendationPlaceItem: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  recommendationPlaceImage: {
    width: 40,
    height: 40,
    borderRadius: 8,
    marginRight: 8,
  },
  recommendationPlaceName: {
    fontSize: 13,
    color: "#475569",
    fontFamily: "Poppins",
    flex: 1,
  },
  recommendationSelectButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#51B4EB",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  recommendationSelectText: {
    color: "white",
    fontSize: 14,
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
    marginRight: 8,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 32,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 15,
    color: "#64748b",
    fontFamily: "Poppins",
    textAlign: "center",
  },
  // New Mix & Match Styles
  recommendationsHeader: {
    backgroundColor: "white",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  recommendationsSubtitle: {
    fontSize: 15,
    color: "#64748b",
    fontFamily: "Poppins",
    textAlign: "center",
    marginTop: 4,
    lineHeight: 22,
  },
  regenerateHint: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#eff6ff",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    marginTop: 12,
  },
  regenerateHintText: {
    fontSize: 13,
    color: "#1e40af",
    fontFamily: "Poppins",
    marginLeft: 6,
  },
  regenerateHintTextSmall: {
    fontSize: 11,
    color: "#1e40af",
    fontFamily: "Poppins",
    marginLeft: 4,
  },
  recommendationSet: {
    backgroundColor: "white",
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
    borderWidth: 1,
    borderColor: "#f1f5f9",
  },
  setHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  setTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    flex: 1,
    marginRight: 12,
  },
  selectAllButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#eff6ff",
  },
  selectAllText: {
    fontSize: 13,
    color: "#51B4EB",
    fontFamily: "Poppins-SemiBold",
    marginLeft: 6,
  },
  placeCard: {
    backgroundColor: "white",
    borderRadius: 16,
    marginBottom: 16,
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    overflow: "hidden",
  },
  placeImage: {
    width: "100%",
    height: 180,
    resizeMode: "cover",
  },
  placeholderImage: {
    backgroundColor: "#f1f5f9",
    justifyContent: "center",
    alignItems: "center",
  },
  placeholderText: {
    fontSize: 12,
    color: "#94a3b8",
    fontFamily: "Poppins",
    marginTop: 8,
  },
  placeContent: {
    flexDirection: "row",
    padding: 16,
  },
  checkboxContainer: {
    marginRight: 12,
    paddingTop: 4,
  },
  placeInfo: {
    flex: 1,
  },
  placeName: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    marginBottom: 8,
  },
  aiReasonContainer: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#fef3c7",
    padding: 10,
    borderRadius: 8,
    marginBottom: 10,
  },
  aiReason: {
    fontSize: 13,
    color: "#92400e",
    fontFamily: "Poppins",
    marginLeft: 6,
    flex: 1,
    lineHeight: 18,
  },
  placeTags: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginBottom: 10,
  },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#eff6ff",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    marginRight: 8,
    marginBottom: 6,
  },
  tagText: {
    fontSize: 12,
    color: "#1e40af",
    fontFamily: "Poppins",
    marginLeft: 4,
  },
  viewDetailsButton: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
  },
  viewDetailsText: {
    fontSize: 14,
    color: "#51B4EB",
    fontFamily: "Poppins-SemiBold",
    marginRight: 4,
  },
  floatingButtonContainer: {
    position: "absolute",
    bottom: 20,
    left: 20,
    right: 20,
    elevation: 12,
    shadowColor: "#51B4EB",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
  },
  createItineraryButton: {
    backgroundColor: "#51B4EB",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 18,
    paddingHorizontal: 28,
    borderRadius: 50,
    borderWidth: 0,
  },
  createItineraryText: {
    color: "white",
    fontSize: 17,
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
    marginHorizontal: 12,
    textAlign: "center",
  },
  // Details Modal Styles
  detailsModalContainer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    zIndex: 1000,
  },
  detailsModal: {
    flex: 1,
    backgroundColor: "white",
    marginTop: 50,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  closeButton: {
    position: "absolute",
    top: 16,
    right: 16,
    zIndex: 10,
  },
  detailsImageCarousel: {
    width: "100%",
    marginBottom: 20,
  },
  detailsImage: {
    width: "100%",
    height: 300,
    resizeMode: "cover",
  },
  detailsPlaceholderImage: {
    backgroundColor: "#f1f5f9",
    justifyContent: "center",
    alignItems: "center",
  },
  detailsPlaceholderText: {
    fontSize: 14,
    color: "#94a3b8",
    fontFamily: "Poppins",
    marginTop: 12,
  },
  detailsContent: {
    padding: 20,
  },
  detailsName: {
    fontSize: 28,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    marginBottom: 12,
  },
  detailsRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  detailsLocation: {
    fontSize: 16,
    color: "#64748b",
    fontFamily: "Poppins",
    marginLeft: 8,
    flex: 1,
  },
  detailsSection: {
    marginBottom: 20,
  },
  detailsSectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    marginBottom: 8,
  },
  detailsText: {
    fontSize: 15,
    color: "#475569",
    fontFamily: "Poppins",
    lineHeight: 22,
  },
  toggleSelectionButton: {
    backgroundColor: "#51B4EB",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 16,
    marginTop: 16,
  },
  toggleSelectionButtonSelected: {
    backgroundColor: "#ef4444",
  },
  toggleSelectionText: {
    color: "white",
    fontSize: 16,
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
    marginLeft: 12,
  },
  // Trip Plan Styles
  tripPlanContainer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "white",
    zIndex: 1000,
  },
  tripPlanHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingTop: 60,
    backgroundColor: "white",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  tripPlanTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
  },
  closeTripPlanButton: {
    padding: 4,
  },
  tripPlanContent: {
    flex: 1,
    padding: 20,
  },
  tripSummarySection: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    marginBottom: 12,
  },
  summaryCard: {
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  summaryText: {
    fontSize: 14,
    color: "#475569",
    fontFamily: "Poppins",
    marginBottom: 4,
  },
  summaryLabel: {
    fontWeight: "600",
    color: "#1e293b",
  },
  tripPlanRecommendationsSection: {
    marginBottom: 24,
  },
  tripPlanRecommendationSet: {
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  tripPlanSetTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
    marginBottom: 8,
  },
  tripPlanPlaceItem: {
    marginBottom: 8,
  },
  tripPlanPlaceName: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
  },
  tripPlanPlaceReason: {
    fontSize: 12,
    color: "#64748b",
    fontFamily: "Poppins",
    marginLeft: 16,
  },
  scheduleSection: {
    marginBottom: 24,
  },
  daySchedule: {
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  dayTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    marginBottom: 4,
  },
  dayTime: {
    fontSize: 12,
    color: "#64748b",
    fontFamily: "Poppins",
    marginBottom: 12,
  },
  scheduledPlace: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  scheduledTime: {
    fontSize: 12,
    color: "#51B4EB",
    fontFamily: "Poppins-SemiBold",
    width: 80,
  },
  scheduledPlaceName: {
    fontSize: 14,
    color: "#1e293b",
    fontFamily: "Poppins",
    flex: 1,
  },
  scheduledDuration: {
    fontSize: 12,
    color: "#64748b",
    fontFamily: "Poppins",
  },
  routesSection: {
    marginBottom: 24,
  },
  routeItem: {
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  routeTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
    marginBottom: 4,
  },
  routeDetails: {
    fontSize: 12,
    color: "#51B4EB",
    fontFamily: "Poppins-SemiBold",
    marginBottom: 4,
  },
  routeDescription: {
    fontSize: 12,
    color: "#64748b",
    fontFamily: "Poppins",
  },
  costSection: {
    marginBottom: 24,
  },
  costSummary: {
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  totalCost: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    marginBottom: 4,
  },
  budgetStatus: {
    fontSize: 14,
    color: "#51B4EB",
    fontFamily: "Poppins-SemiBold",
  },
  costBreakdown: {
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  costItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  costItemName: {
    fontSize: 14,
    color: "#1e293b",
    fontFamily: "Poppins",
    flex: 1,
  },
  costItemAmount: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
  },
  paymentOptions: {
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  paymentTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
    marginBottom: 8,
  },
  paymentOption: {
    marginBottom: 8,
  },
  paymentMethod: {
    fontSize: 12,
    fontWeight: "600",
    color: "#51B4EB",
    fontFamily: "Poppins-SemiBold",
  },
  paymentDescription: {
    fontSize: 12,
    color: "#64748b",
    fontFamily: "Poppins",
  },
  // Schedule Display Styles
  scheduleContainer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "white",
    zIndex: 1000,
  },
  scheduleHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingTop: 20,
    backgroundColor: "white",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  scheduleHeaderContent: {
    flex: 1,
  },
  scheduleTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
  },
  closeScheduleButton: {
    padding: 4,
  },
  scheduleContent: {
    flex: 1,
    padding: 20,
  },
  dayScheduleCard: {
    backgroundColor: "#f8fafc",
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  dayHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  scheduleDayTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
  },
  scheduleDayTime: {
    fontSize: 14,
    color: "#64748b",
    fontFamily: "Poppins-SemiBold",
  },
  scheduledPlaceItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 16,
    paddingVertical: 8,
  },
  scheduleLeftColumn: {
    alignItems: "center",
    marginRight: 12,
  },
  schedulePlaceImage: {
    width: 80,
    height: 80,
    borderRadius: 8,
    marginTop: 8,
    backgroundColor: "#e2e8f0",
  },
  timeSlot: {
    backgroundColor: "#51B4EB",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    minWidth: 80,
    alignItems: "center",
  },
  timeText: {
    fontSize: 12,
    fontWeight: "600",
    color: "white",
    fontFamily: "Poppins-SemiBold",
  },
  schedulePlaceDetails: {
    flex: 1,
  },
  schedulePlaceName: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
    marginBottom: 4,
  },
  placeDuration: {
    fontSize: 14,
    color: "#64748b",
    fontFamily: "Poppins",
    marginBottom: 4,
  },
  placeReason: {
    fontSize: 12,
    color: "#51B4EB",
    fontFamily: "Poppins",
    fontStyle: "italic",
  },
  scheduleActions: {
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: "white",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    gap: 12,
    marginBottom: 30,
  },
  actionButton: {
    flex: 1,
    backgroundColor: "#51B4EB",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 20,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  actionButtonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
    marginLeft: 8,
  },
  // Cost Breakdown Styles
  costContainer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "white",
    zIndex: 1000,
  },
  costHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingTop: 60,
    backgroundColor: "white",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  costTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
  },
  closeCostButton: {
    padding: 4,
  },
  costContent: {
    flex: 1,
    padding: 20,
  },
  totalCostCard: {
    backgroundColor: "#51B4EB",
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    alignItems: "center",
  },
  totalCostLabel: {
    fontSize: 16,
    color: "white",
    fontFamily: "Poppins-SemiBold",
    marginBottom: 8,
  },
  totalCostAmount: {
    fontSize: 32,
    fontWeight: "700",
    color: "white",
    fontFamily: "Poppins-Bold",
  },
  costBreakdownCard: {
    backgroundColor: "#f8fafc",
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  costBreakdownTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
    marginBottom: 12,
  },
  costBreakdownItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  costBreakdownItemName: {
    fontSize: 14,
    color: "#1e293b",
    fontFamily: "Poppins",
    flex: 1,
  },
  costBreakdownItemAmount: {
    fontSize: 14,
    fontWeight: "600",
    color: "#51B4EB",
    fontFamily: "Poppins-SemiBold",
  },
  paymentOptionsCard: {
    backgroundColor: "#f8fafc",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  paymentOptionsTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
    marginBottom: 12,
  },
  costPaymentOption: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
  },
  paymentOptionText: {
    fontSize: 14,
    color: "#1e293b",
    fontFamily: "Poppins",
    marginLeft: 12,
  },
  // Commute Routes Styles
  routesContainer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "white",
    zIndex: 1000,
  },
  routesHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingTop: 20,
    backgroundColor: "white",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  routesTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
  },
  closeRoutesButton: {
    padding: 4,
  },
  routesContent: {
    flex: 1,
    padding: 20,
  },
  routeCard: {
    backgroundColor: "#f8fafc",
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  routeHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  routeCardTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
    flex: 1,
  },
  routeTransportBadge: {
    backgroundColor: "#51B4EB",
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  routeTransportText: {
    fontSize: 12,
    fontWeight: "600",
    color: "white",
    fontFamily: "Poppins-SemiBold",
  },
  routeCardDetails: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginBottom: 12,
  },
  routeDetailItem: {
    flexDirection: "row",
    alignItems: "center",
    marginRight: 16,
    marginBottom: 8,
  },
  routeDetailText: {
    fontSize: 12,
    color: "#64748b",
    fontFamily: "Poppins",
    marginLeft: 4,
  },
  routeCardDescription: {
    fontSize: 14,
    color: "#1e293b",
    fontFamily: "Poppins",
    lineHeight: 20,
    marginBottom: 12,
  },
  routeSteps: {
    backgroundColor: "#eff6ff",
    borderRadius: 8,
    padding: 12,
  },
  routeStepsTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1e40af",
    fontFamily: "Poppins-SemiBold",
    marginBottom: 8,
  },
  routeStep: {
    fontSize: 12,
    color: "#1e40af",
    fontFamily: "Poppins",
    lineHeight: 18,
    marginBottom: 4,
  },
  // Cost Actions Styles
  costActions: {
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: "white",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    gap: 12,
  },
  saveButton: {
    backgroundColor: "#10b981",
  },
  // Trip Confirmation Styles
  confirmationContainer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "white",
    zIndex: 1000,
  },
  confirmationHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingTop: 20,
    backgroundColor: "white",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  confirmationTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
  },
  closeConfirmationButton: {
    padding: 4,
  },
  confirmationContent: {
    flex: 1,
    padding: 20,
  },
  confirmationCard: {
    backgroundColor: "#f0fdf4",
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "#bbf7d0",
  },
  confirmationMessage: {
    fontSize: 18,
    fontWeight: "600",
    color: "#166534",
    fontFamily: "Poppins-SemiBold",
    textAlign: "center",
    marginTop: 16,
    marginBottom: 8,
  },
  confirmationSubtext: {
    fontSize: 14,
    color: "#16a34a",
    fontFamily: "Poppins",
    textAlign: "center",
    lineHeight: 20,
  },
  tripSummaryCard: {
    backgroundColor: "#f8fafc",
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  confirmationSummaryTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    marginBottom: 16,
  },
  confirmationSummaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  confirmationSummaryLabel: {
    fontSize: 14,
    color: "#64748b",
    fontFamily: "Poppins",
  },
  confirmationSummaryValue: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
  },
  confirmationActions: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: "white",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
  },
  confirmationButton: {
    backgroundColor: "#51B4EB",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 12,
    marginBottom: 12,
  },
  confirmationButtonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
    marginLeft: 8,
  },
  secondaryButton: {
    backgroundColor: "white",
    borderWidth: 2,
    borderColor: "#51B4EB",
  },
  secondaryButtonText: {
    color: "#51B4EB",
  },
});

import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import SelectableRecommendationCard from "../components/SelectableRecommendationCard";
import TranslatedText from "../components/TranslatedText";
import { useLanguage } from "../lib/LanguageContext";
import {
  fetchPlaceRecommendationSets,
  generateDetailedSchedule,
} from "../lib/aiClient";
import { placeService } from "../lib/database";

interface TripInfo {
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

export default function ItineraryMain() {
  const params = useLocalSearchParams();
  const [tripInfo, setTripInfo] = useState<TripInfo>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [places, setPlaces] = useState<any[]>([]);
  const [loadingPlaces, setLoadingPlaces] = useState(true);
  const { language } = useLanguage();
  const [recommendationSets, setRecommendationSets] = useState<{
    set1: { title: string; places: any[]; schedule?: any[] };
    set2: { title: string; places: any[]; schedule?: any[] };
    locationMessage?: string;
  }>({
    set1: { title: "", places: [], schedule: [] },
    set2: { title: "", places: [], schedule: [] },
    locationMessage: undefined,
  });
  const [selectedItems, setSelectedItems] = useState<any[]>([]);
  const [generatedSchedule, setGeneratedSchedule] = useState<any[]>([]);
  const [isGeneratingSchedule, setIsGeneratingSchedule] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  useEffect(() => {
    fetchPlaces();
  }, []);

  const fetchPlaces = async () => {
    try {
      setLoadingPlaces(true);
      const { data, error } = await placeService.getAllPlaces();

      if (error) {
        console.error("Error fetching places:", error);
        setError("Failed to load places from database");
        return;
      }

      if (data) {
        setPlaces(data);
      }
    } catch (err) {
      console.error("Error fetching places:", err);
      setError("Failed to load places");
    } finally {
      setLoadingPlaces(false);
    }
  };

  useEffect(() => {
    // Get trip information from params or use defaults
    const destination = params.destination as string;
    const startDate = params.startDate as string;
    const endDate = params.endDate as string;
    const hoursAvailable = params.hoursAvailable
      ? Number(params.hoursAvailable)
      : undefined;
    const startTime = params.startTime
      ? JSON.parse(params.startTime as string)
      : undefined;
    const endTime = params.endTime
      ? JSON.parse(params.endTime as string)
      : undefined;
    const mood = params.mood ? (params.mood as string).split(",") : undefined;
    const goal = params.goal ? (params.goal as string).split(",") : undefined;
    const companions = params.companions as string;
    const transport = params.transport as string;
    const budget = params.budget ? Number(params.budget) : undefined;

    const info: TripInfo = {
      destination: destination || "Bacoor City, Cavite",
      startDate: startDate || "September 30",
      endDate: endDate,
      hoursAvailable: hoursAvailable || 4,
      startTime: startTime,
      endTime: endTime,
      mood: mood || ["Relaxing", "Fun"],
      goal: goal || ["Discover new places"],
      companions: companions || "Friends",
      transport: transport || "Commute",
      budget: budget || 5000,
    };

    setTripInfo(info);
  }, []); // Empty dependency array to run only once

  const fetchRecommendations = useCallback(async () => {
    if (!tripInfo) return;

    try {
      setLoading(true);
      setError(null);

      console.log("Fetching recommendations for:", {
        tripInfo,
        placesCount: places.length,
      });

      // Prepare place list with all attributes including location for filtering
      const placesList = places.map((p: any) => ({
        name: p.Name,
        address: p.Address,
        location: p.location, // CRITICAL: Include location for destination-based filtering
        category: p.category,
        about: p.About,
        includes: p.WhatsIncluded,
        priceRange: p.Details?.Price,
        openingHours: p.Details?.OpeningHours,
        estimatedVisit: p.Details?.EstimatedVisit,
      }));

      // Call the OpenAI-based recommendation function
      const result = await fetchPlaceRecommendationSets(tripInfo, placesList);

      // Map back to full place objects from database
      const byName: Record<string, any> = Object.fromEntries(
        places.map((p: any) => [p.Name, p])
      );

      console.log("Available place names:", Object.keys(byName));

      const mapPlaces = (items: any[]) =>
        Array.isArray(items)
          ? items
              .map((r: any) => {
                const place = byName[r?.name];
                if (!place) {
                  console.warn("Place not found:", r?.name);
                  return null;
                }
                return {
                  place,
                  reason: r?.reason || "",
                  suggestedTime: r?.suggestedTime,
                  timeBlock: r?.timeBlock,
                  dayNumber: r?.dayNumber,
                  duration: r?.duration,
                };
              })
              .filter(Boolean)
          : [];

      const mappedSet1 = mapPlaces(result.set1.places);
      const mappedSet2 = mapPlaces(result.set2.places);

      setRecommendationSets({
        set1: {
          title: result.set1.title,
          places: mappedSet1,
          schedule: result.set1.schedule || [],
        },
        set2: {
          title: result.set2.title,
          places: mappedSet2,
          schedule: result.set2.schedule || [],
        },
        locationMessage: result.locationMessage, // Include location warning/info message
      });
    } catch (e: any) {
      console.error("Recommendation fetch error:", e);
      setError(e?.message || "Failed to fetch recommendations");
    } finally {
      setLoading(false);
    }
  }, [tripInfo, places]);

  // Handle voice chat flow - populate selectedItems and schedule from params
  useEffect(() => {
    const fromVoiceChat = params.fromVoiceChat === "true";

    console.log("🔍 Voice chat params check:", {
      fromVoiceChat,
      hasSelectedItems: !!params.selectedItems,
      hasGeneratedSchedule: !!params.generatedSchedule,
      placesLength: places.length,
      loadingPlaces,
    });

    if (
      fromVoiceChat &&
      params.selectedItems &&
      places.length > 0 &&
      !loadingPlaces
    ) {
      try {
        const selectedItemsParam = JSON.parse(params.selectedItems as string);
        console.log("📦 Parsed selectedItems from params:", selectedItemsParam);

        // Map selected items to full place objects with recommendation structure
        const mappedItems = selectedItemsParam.map((item: any) => {
          const matchingPlace = places.find((p) => p.Name === item.name);

          if (matchingPlace) {
            console.log(`✅ Found matching place for: ${item.name}`);
          } else {
            console.log(`⚠️ No matching place found for: ${item.name}`);
          }

          return {
            place: matchingPlace || {
              Name: item.name,
              Category: item.category || "Unknown",
              Latitude: item.latitude,
              Longitude: item.longitude,
              Image: item.image,
              Details: {
                Price: "N/A",
                OpeningHours: item.openingHours || "N/A",
                EstimatedVisit: item.estimatedVisit || "2-3 hours",
              },
            },
            estimatedVisit: item.estimatedVisit || "2-3 hours",
            openingHours: item.openingHours || "N/A",
            image: item.image || null,
          };
        });

        console.log(
          "✅ Voice chat: Loaded selected items from params:",
          mappedItems
        );
        setSelectedItems(mappedItems);

        // Check if AI-generated schedule is provided
        if (params.generatedSchedule) {
          try {
            const scheduleParam = JSON.parse(
              params.generatedSchedule as string
            );
            console.log(
              "📅 Voice chat: Loaded AI-generated schedule from params:",
              scheduleParam
            );

            // IMPORTANT: Enrich the AI schedule with full place details
            // The AI schedule has places with just 'name', but UI needs full place objects
            const enrichedSchedule = scheduleParam.map((daySchedule: any) => ({
              ...daySchedule,
              places: daySchedule.places.map((schedulePlace: any) => {
                // Find the full place object from the places database
                const fullPlace = places.find(
                  (p) => p.Name === schedulePlace.name
                );

                if (!fullPlace) {
                  console.warn(
                    `⚠️ Could not find place details for: ${schedulePlace.name}`
                  );
                  // Create a minimal place object as fallback
                  const selectedItem = mappedItems.find(
                    (item: any) => item.place?.Name === schedulePlace.name
                  );
                  return {
                    ...schedulePlace,
                    place: selectedItem?.place || {
                      Name: schedulePlace.name,
                      Category: "Unknown",
                      Image: [],
                      Details: {
                        Price: "N/A",
                        OpeningHours: "N/A",
                        EstimatedVisit: schedulePlace.duration || "2-3 hours",
                      },
                    },
                  };
                }

                console.log(
                  `✅ Enriched schedule place: ${schedulePlace.name} with full details`
                );

                // Merge AI schedule time info with full place details
                return {
                  ...schedulePlace,
                  place: fullPlace,
                };
              }),
            }));

            console.log(
              "✅ Voice chat: Schedule enriched with full place details"
            );
            setGeneratedSchedule(enrichedSchedule);
          } catch (scheduleError) {
            console.error(
              "❌ Error parsing generatedSchedule from params:",
              scheduleError
            );
            // Fallback: generate schedule from selections
            generateScheduleFromSelections(mappedItems);
          }
        } else {
          // No pre-generated schedule, generate one from selections
          console.log(
            "⚠️ No pre-generated schedule, generating from selections"
          );
          generateScheduleFromSelections(mappedItems);
        }
      } catch (error) {
        console.error("❌ Error parsing selectedItems from voice chat:", error);
      }
    } else if (fromVoiceChat) {
      console.log("⏳ Voice chat: Waiting for data...", {
        hasSelectedItems: !!params.selectedItems,
        placesLength: places.length,
        loadingPlaces,
      });
    }
  }, [
    params.fromVoiceChat,
    params.selectedItems,
    params.generatedSchedule,
    places,
    loadingPlaces,
  ]);

  // Fetch recommendations only for manual flow (not from voice chat)
  useEffect(() => {
    const fromVoiceChat = params.fromVoiceChat === "true";

    if (
      !fromVoiceChat &&
      tripInfo.destination &&
      places.length > 0 &&
      !loadingPlaces
    ) {
      console.log("Manual flow: Fetching recommendations");
      fetchRecommendations();
    } else if (fromVoiceChat) {
      console.log("Voice chat flow: Skipping recommendations fetch");
    }
  }, [
    params.fromVoiceChat,
    tripInfo.destination,
    places,
    loadingPlaces,
    fetchRecommendations,
  ]); // Only depend on the destination and places loading status

  const handleNext = () => {
    // Navigate to chosen itinerary page
    if (selectedItems.length === 0) {
      alert("Please select at least one place to continue");
      return;
    }

    // Calculate per-day price
    const perDayPrice = selectedItems.reduce((sum, item) => {
      const priceString = item.place.Details?.Price || "";

      // Check if free
      if (!priceString || /free/i.test(priceString)) {
        console.log(`${item.place.Name} is free`);
        return sum;
      }

      // Remove commas and extract numbers after ₱ symbol
      const cleanPrice = priceString.replace(/,/g, "");
      const priceMatches = cleanPrice.match(/₱(\d+)(?:–₱(\d+))?/);

      if (priceMatches) {
        const minPrice = parseInt(priceMatches[1]);
        const maxPrice = priceMatches[2] ? parseInt(priceMatches[2]) : minPrice;
        // Calculate average of the range
        const averagePrice = (minPrice + maxPrice) / 2;
        console.log(
          `Price for ${item.place.Name}: ₱${minPrice}-₱${maxPrice}, average: ₱${averagePrice}`
        );
        return sum + averagePrice;
      }

      console.log(`No price found for ${item.place.Name}, treating as free`);
      return sum; // If no price match, treat as free
    }, 0);

    // Calculate number of days for total price
    const calculateDays = () => {
      if (tripInfo.startDate && tripInfo.endDate) {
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
          const start = parseDate(tripInfo.startDate);
          const end = parseDate(tripInfo.endDate);
          if (!isNaN(start.getTime()) && !isNaN(end.getTime())) {
            const diffTime = Math.abs(end.getTime() - start.getTime());
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
            return diffDays > 0 ? diffDays : 1;
          }
        } catch (e) {
          console.error("Error calculating days:", e);
        }
      }
      return 1;
    };

    const numberOfDays = calculateDays();
    const totalPrice = perDayPrice * numberOfDays;
    console.log(
      `💰 Navigation - Passing total price: ₱${perDayPrice}/day × ${numberOfDays} days = ₱${totalPrice}`
    );

    // Update selected items with schedule information from generatedSchedule
    const itemsWithSchedule = selectedItems.map((item) => {
      // Find this item in the generated schedule
      for (const daySchedule of generatedSchedule) {
        const scheduledPlace = daySchedule.places.find(
          (p: any) => p.place.Name === item.place.Name
        );
        if (scheduledPlace) {
          return {
            ...item,
            suggestedTime: scheduledPlace.suggestedTime,
            dayNumber: scheduledPlace.dayNumber,
            timeBlock: scheduledPlace.timeBlock,
          };
        }
      }
      return item;
    });

    router.push({
      pathname: "/itinerary",
      params: {
        selectedItems: JSON.stringify(itemsWithSchedule),
        tripInfo: JSON.stringify(tripInfo),
        totalPrice: totalPrice,
        generatedSchedule: JSON.stringify(generatedSchedule),
      },
    });
  };

  const handleBackToPrevious = () => {
    router.back();
  };

  // Helper function to parse duration string to minutes
  const parseDuration = (durationString: string): number => {
    if (!durationString) return 90; // Default 1.5 hours

    const hourMatch = durationString.match(/(\d+)\s*(?:hour|hr|oras)/i);
    const minMatch = durationString.match(/(\d+)\s*(?:min|minute)/i);

    let minutes = 0;
    if (hourMatch) minutes += parseInt(hourMatch[1]) * 60;
    if (minMatch) minutes += parseInt(minMatch[1]);

    return minutes || 90; // Default if no match
  };

  // Helper function to format minutes to readable duration
  const formatDuration = (minutes: number): string => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours > 0 && mins > 0) {
      return `${hours}h ${mins}m`;
    } else if (hours > 0) {
      return `${hours}h`;
    } else {
      return `${mins}m`;
    }
  };

  // Helper function to add minutes to time string
  const addMinutesToTime = (
    timeString: string,
    minutesToAdd: number
  ): string => {
    const [time, period] = timeString.split(" ");
    let [hours, minutes] = time.split(":").map(Number);

    // Convert to 24-hour format
    if (period === "PM" && hours !== 12) hours += 12;
    if (period === "AM" && hours === 12) hours = 0;

    // Add minutes
    minutes += minutesToAdd;
    hours += Math.floor(minutes / 60);
    minutes = minutes % 60;

    // Convert back to 12-hour format
    const newPeriod = hours >= 12 ? "PM" : "AM";
    const displayHours = hours > 12 ? hours - 12 : hours === 0 ? 12 : hours;

    return `${displayHours}:${minutes
      .toString()
      .padStart(2, "0")} ${newPeriod}`;
  };

  // Generate AI-powered schedule based on selected items
  const generateScheduleFromSelections = useCallback(
    async (items: any[]) => {
      if (items.length === 0) {
        setGeneratedSchedule([]);
        setScheduleError(null);
        return;
      }

      setIsGeneratingSchedule(true);
      setScheduleError(null);

      try {
        // Prepare selected places data for AI
        const selectedPlacesData = items.map((item) => ({
          name: item.place.Name,
          estimatedVisit: item.place.Details?.EstimatedVisit || item.duration,
          openingHours: item.place.Details?.OpeningHours,
          category: item.place.category,
        }));

        console.log("🤖 Generating AI schedule for:", selectedPlacesData);

        // Call AI to generate detailed schedule
        const scheduleResponse = await generateDetailedSchedule({
          selectedPlaces: selectedPlacesData,
          tripInfo: tripInfo,
          startDate: tripInfo.startDate,
          endDate: tripInfo.endDate,
          language: language, // Pass current language for multilingual schedule
        });

        console.log("✅ AI Schedule generated:", scheduleResponse);

        // Map the AI schedule back to include full place data
        const enrichedSchedule = scheduleResponse.schedule
          .filter((daySchedule) => {
            // Filter out days with no places
            return (
              daySchedule.places &&
              Array.isArray(daySchedule.places) &&
              daySchedule.places.length > 0
            );
          })
          .map((daySchedule, index) => ({
            ...daySchedule,
            day: index + 1, // Re-number days sequentially after filtering
            places: daySchedule.places
              .map((scheduledPlace) => {
                // Find the original item
                const originalItem = items.find(
                  (item) => item.place.Name === scheduledPlace.name
                );

                // Skip if place not found (shouldn't happen, but safety check)
                if (!originalItem) {
                  console.warn(
                    `⚠️ Place not found in selected items: ${scheduledPlace.name}`
                  );
                  return null;
                }

                return {
                  ...scheduledPlace,
                  place: originalItem.place,
                  reason: originalItem.reason || scheduledPlace.reason,
                };
              })
              .filter((place) => place !== null), // Remove any null entries
          }));

        console.log(
          "🧹 Filtered schedule (removed empty days):",
          enrichedSchedule
        );
        setGeneratedSchedule(enrichedSchedule);
      } catch (error: any) {
        console.error("Error generating AI schedule:", error);
        setScheduleError(error.message || "Failed to generate schedule");

        // Fallback to basic client-side scheduling
        console.log("⚠️ Falling back to basic schedule generation");
        generateBasicSchedule(items);
      } finally {
        setIsGeneratingSchedule(false);
      }
    },
    [tripInfo]
  );

  // Fallback: Basic client-side schedule generation
  const generateBasicSchedule = useCallback(
    (items: any[]) => {
      const hoursPerDay = tripInfo.hoursAvailable || 8;
      const minutesPerDay = hoursPerDay * 60;
      const transitionTime = 30;

      // Get start time from tripInfo or default
      const getStartTime = () => {
        if (tripInfo.startTime) {
          return `${tripInfo.startTime.hour}:${tripInfo.startTime.minute
            .toString()
            .padStart(2, "0")} ${tripInfo.startTime.period}`;
        }
        return "9:00 AM";
      };

      const itemsWithDuration = items.map((item) => {
        const estimatedVisit =
          item.place.Details?.EstimatedVisit || item.duration;
        const durationMinutes = parseDuration(estimatedVisit);
        return {
          ...item,
          durationMinutes: durationMinutes + transitionTime,
        };
      });

      const schedule: any[] = [];
      let currentDayItems: any[] = [];
      let currentDayMinutes = 0;
      let currentDay = 1;
      let currentTime = getStartTime();

      itemsWithDuration.forEach((item) => {
        if (
          currentDayMinutes + item.durationMinutes > minutesPerDay &&
          currentDayItems.length > 0
        ) {
          schedule.push({
            day: currentDay,
            date: tripInfo.startDate,
            places: [...currentDayItems],
            totalDuration: formatDuration(currentDayMinutes),
          });

          currentDay++;
          currentDayItems = [];
          currentDayMinutes = 0;
          // Reset to start time for new day (typically 9:00 AM for middle days)
          currentTime = currentDay === 1 ? getStartTime() : "9:00 AM";
        }

        const startTime = currentTime;
        const endTime = addMinutesToTime(
          currentTime,
          item.durationMinutes - transitionTime
        );

        currentDayItems.push({
          ...item,
          suggestedTime: `${startTime} - ${endTime}`,
          dayNumber: currentDay,
          timeBlock: startTime.includes("AM") ? "Morning" : "Afternoon",
        });

        currentDayMinutes += item.durationMinutes;
        currentTime = addMinutesToTime(endTime, transitionTime);
      });

      if (currentDayItems.length > 0) {
        schedule.push({
          day: currentDay,
          date:
            currentDay === 1
              ? tripInfo.startDate
              : tripInfo.endDate || tripInfo.startDate,
          places: currentDayItems,
          totalDuration: formatDuration(currentDayMinutes),
        });
      }

      // Filter out any empty days and re-number
      const filteredSchedule = schedule
        .filter(
          (daySchedule) => daySchedule.places && daySchedule.places.length > 0
        )
        .map((daySchedule, index) => ({
          ...daySchedule,
          day: index + 1,
        }));

      setGeneratedSchedule(filteredSchedule);
    },
    [tripInfo]
  );

  // Trigger schedule generation when items are loaded from voice chat (only if no pre-generated schedule)
  useEffect(() => {
    const fromVoiceChat = params.fromVoiceChat === "true";

    console.log("🗓️ Schedule trigger check:", {
      fromVoiceChat,
      selectedItemsLength: selectedItems.length,
      hasGeneratedSchedule: generatedSchedule && generatedSchedule.length > 0,
      generatedScheduleLength: generatedSchedule?.length || 0,
      hasPreGeneratedSchedule: !!params.generatedSchedule,
    });

    // Only generate schedule if:
    // 1. From voice chat
    // 2. Has selected items
    // 3. No schedule exists yet
    // 4. No pre-generated schedule was provided
    if (
      fromVoiceChat &&
      selectedItems.length > 0 &&
      (!generatedSchedule || generatedSchedule.length === 0) &&
      !params.generatedSchedule
    ) {
      console.log(
        "🚀 Voice chat: Triggering schedule generation with items:",
        selectedItems
      );
      generateScheduleFromSelections(selectedItems);
    } else if (
      fromVoiceChat &&
      generatedSchedule &&
      generatedSchedule.length > 0
    ) {
      console.log(
        "✅ Voice chat: Schedule already available (pre-generated or generated)"
      );
    } else if (fromVoiceChat && params.generatedSchedule) {
      console.log("✅ Voice chat: Using pre-generated schedule from AI");
    }
  }, [
    params.fromVoiceChat,
    params.generatedSchedule,
    selectedItems,
    generatedSchedule,
    generateScheduleFromSelections,
  ]);

  const toggleItemSelection = useCallback(
    (item: any) => {
      setSelectedItems((prev) => {
        const exists = prev.find(
          (selected) => selected.place.Name === item.place.Name
        );
        let newSelection;
        if (exists) {
          newSelection = prev.filter(
            (selected) => selected.place.Name !== item.place.Name
          );
        } else {
          newSelection = [...prev, item];
        }

        // Regenerate schedule based on new selection
        generateScheduleFromSelections(newSelection);
        return newSelection;
      });
    },
    [generateScheduleFromSelections]
  );

  const isItemSelected = useCallback(
    (item: any) => {
      return selectedItems.some(
        (selected) => selected.place.Name === item.place.Name
      );
    },
    [selectedItems]
  );

  // Check if trip is under-scheduled (for multi-day trips)
  const isUnderScheduled = useCallback(() => {
    if (!tripInfo.startDate || !tripInfo.endDate) return false;
    if (tripInfo.startDate === tripInfo.endDate) return false; // Single day

    try {
      const start = new Date(tripInfo.startDate);
      const end = new Date(tripInfo.endDate);
      const diffTime = Math.abs(end.getTime() - start.getTime());
      const totalDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;

      // Consider under-scheduled if less than 2 places per day
      return selectedItems.length < totalDays * 2;
    } catch {
      return false;
    }
  }, [tripInfo, selectedItems]);

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={handleBackToPrevious}
        >
          <Ionicons name="arrow-back" size={20} color="#51B4EB" />
        </TouchableOpacity>
        <TranslatedText style={styles.title}>
          Review our recommendations for your trip
        </TranslatedText>

        <View style={styles.destinationContainer}>
          <View style={styles.iconContainer}>
            <Image
              source={require("../assets/itinerary/icons/route.png")}
              style={styles.icon}
            />
          </View>
          <Text style={styles.destination}>{tripInfo.destination}</Text>
        </View>
      </View>

      <View style={styles.content}>
        <View style={styles.timeContainer}>
          <View style={styles.dateSection}>
            <Ionicons
              name={
                tripInfo.startDate &&
                tripInfo.endDate &&
                tripInfo.startDate !== tripInfo.endDate
                  ? "calendar-outline"
                  : "calendar"
              }
              size={20}
              color="#51B4EB"
              style={{ marginRight: 8 }}
            />
            <View>
              <TranslatedText style={styles.dateLabel}>
                {tripInfo.startDate &&
                tripInfo.endDate &&
                tripInfo.startDate !== tripInfo.endDate
                  ? language === "en-PH"
                    ? "Date Range"
                    : "Petsa"
                  : language === "en-PH"
                  ? "Date"
                  : "Petsa"}
              </TranslatedText>
              <Text style={styles.date}>
                {tripInfo.startDate}
                {tripInfo.endDate &&
                  tripInfo.startDate !== tripInfo.endDate && (
                    <Text style={styles.dateRange}> - {tripInfo.endDate}</Text>
                  )}
              </Text>
            </View>
          </View>
          <View style={styles.divider} />
          <View style={styles.timeSection}>
            <View>
              <TranslatedText style={styles.timeLabel}>
                {tripInfo.startDate &&
                tripInfo.endDate &&
                tripInfo.startDate !== tripInfo.endDate
                  ? "Duration"
                  : "Time"}
              </TranslatedText>
              {tripInfo.startTime && tripInfo.endTime ? (
                <TranslatedText style={styles.time}>
                  {tripInfo.startDate &&
                  tripInfo.endDate &&
                  tripInfo.startDate !== tripInfo.endDate
                    ? `${tripInfo.startTime.hour}:${tripInfo.startTime.minute
                        .toString()
                        .padStart(2, "0")} ${tripInfo.startTime.period} - ${
                        tripInfo.endTime.hour
                      }:${tripInfo.endTime.minute
                        .toString()
                        .padStart(2, "0")} ${tripInfo.endTime.period}`
                    : `${tripInfo.startTime.hour}:${tripInfo.startTime.minute
                        .toString()
                        .padStart(2, "0")} ${tripInfo.startTime.period} - ${
                        tripInfo.endTime.hour
                      }:${tripInfo.endTime.minute
                        .toString()
                        .padStart(2, "0")} ${tripInfo.endTime.period}`}
                </TranslatedText>
              ) : tripInfo.hoursAvailable ? (
                <Text style={styles.time}>
                  {tripInfo.hoursAvailable}{" "}
                  <TranslatedText style={styles.time}>hours</TranslatedText>
                </Text>
              ) : (
                <TranslatedText style={styles.time}>
                  5:00 p.m. - 12:00 a.m.
                </TranslatedText>
              )}
              {tripInfo.hoursAvailable && (
                <Text style={styles.totalHours}>
                  ({tripInfo.hoursAvailable}{" "}
                  <TranslatedText style={styles.totalHours}>
                    hrs total
                  </TranslatedText>
                  )
                </Text>
              )}
            </View>
          </View>
        </View>

        {/* Instruction Banner - Hide for voice chat flow */}
        {!loading && !error && params.fromVoiceChat !== "true" && (
          <View style={styles.instructionBanner}>
            <Ionicons
              name="information-circle-outline"
              size={20}
              color="#51B4EB"
            />
            <TranslatedText style={styles.instructionText}>
              {language === "en-PH"
                ? "Tap 'Add to Trip' on places you'd like to visit. We've organized recommendations based on your preferences."
                : "I-tap ang 'Add to Trip' sa mga lugar na gusto mong bisitahin. Inayos namin ang mga rekomendasyon batay sa iyong mga kagustuhan."}
            </TranslatedText>
          </View>
        )}

        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#3498db" />
            <TranslatedText style={styles.loadingText}>
              Generating recommendations…
            </TranslatedText>
          </View>
        ) : error ? (
          <View style={styles.errorContainer}>
            <TranslatedText style={styles.errorText}>{error}</TranslatedText>
            <TouchableOpacity
              style={styles.retryButton}
              onPress={fetchRecommendations}
            >
              <TranslatedText style={styles.retryButtonText}>
                Try Again
              </TranslatedText>
            </TouchableOpacity>
          </View>
        ) : (
          <View>
            {/* Location Message (if destination not available or limited) */}
            {recommendationSets.locationMessage && (
              <View style={styles.locationMessageContainer}>
                <Ionicons
                  name="information-circle-outline"
                  size={20}
                  color="#f59e0b"
                />
                <Text style={styles.locationMessageText}>
                  {recommendationSets.locationMessage}
                </Text>
              </View>
            )}

            {recommendationSets.set1.places.length > 0 ||
            recommendationSets.set2.places.length > 0 ? (
              <View>
                {/* Set 1 */}
                {recommendationSets.set1.places.length > 0 && (
                  <View style={styles.setContainer}>
                    <TranslatedText style={styles.setTitle}>
                      {recommendationSets.set1.title}
                    </TranslatedText>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                    >
                      {recommendationSets.set1.places.map(
                        (item: any, idx: number) => (
                          <SelectableRecommendationCard
                            key={`set1-${idx}`}
                            place={item.place}
                            reason={item.reason}
                            suggestedTime={item.suggestedTime}
                            timeBlock={item.timeBlock}
                            dayNumber={item.dayNumber}
                            isSelected={isItemSelected(item)}
                            onToggleSelect={() => toggleItemSelection(item)}
                            onViewDetails={() =>
                              router.push({
                                pathname: "/place-viewer",
                                params: {
                                  placeData: JSON.stringify(item.place),
                                },
                              })
                            }
                          />
                        )
                      )}
                    </ScrollView>
                  </View>
                )}

                {/* Set 2 */}
                {recommendationSets.set2.places.length > 0 && (
                  <View style={styles.setContainer}>
                    <TranslatedText style={styles.setTitle}>
                      {recommendationSets.set2.title}
                    </TranslatedText>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                    >
                      {recommendationSets.set2.places.map(
                        (item: any, idx: number) => (
                          <SelectableRecommendationCard
                            key={`set2-${idx}`}
                            place={item.place}
                            reason={item.reason}
                            suggestedTime={item.suggestedTime}
                            timeBlock={item.timeBlock}
                            dayNumber={item.dayNumber}
                            isSelected={isItemSelected(item)}
                            onToggleSelect={() => toggleItemSelection(item)}
                            onViewDetails={() =>
                              router.push({
                                pathname: "/place-viewer",
                                params: {
                                  placeData: JSON.stringify(item.place),
                                },
                              })
                            }
                          />
                        )
                      )}
                    </ScrollView>
                  </View>
                )}

                {/* Show personalized schedule in manual flow when there are selected items */}
                {!isGeneratingSchedule && generatedSchedule.length > 0 && (
                  <View style={styles.scheduleOverview}>
                    <View style={styles.scheduleHeader}>
                      <Ionicons name="calendar" size={24} color="#51B4EB" />
                      <TranslatedText style={styles.scheduleOverviewTitle}>
                        {language === "en-PH"
                          ? "Your Personalized Schedule"
                          : "Iyong Personal na Iskedyul"}
                      </TranslatedText>
                    </View>

                    {generatedSchedule.map(
                      (daySchedule: any, dayIndex: number) => (
                        <View
                          key={`schedule-day-${dayIndex}`}
                          style={styles.dayScheduleCard}
                        >
                          <View style={styles.dayHeader}>
                            <Text style={styles.dayNumber}>
                              Day {daySchedule.day}
                            </Text>
                            {daySchedule.date && (
                              <Text style={styles.dayDate}>
                                {daySchedule.date}
                              </Text>
                            )}
                            <View style={styles.spacer} />
                            <Text style={styles.dayDuration}>
                              {daySchedule.totalDuration}
                            </Text>
                          </View>
                          <View style={styles.dayPlacesList}>
                            {daySchedule.places.map(
                              (place: any, placeIndex: number) => {
                                // Safety check: skip if place or place.place is undefined
                                if (!place || !place.place) {
                                  console.warn(
                                    `⚠️ Skipping undefined place at day ${dayIndex}, index ${placeIndex}`
                                  );
                                  return null;
                                }

                                return (
                                  <View
                                    key={`schedule-day-${dayIndex}-place-${placeIndex}`}
                                    style={styles.timelineItem}
                                  >
                                    <View style={styles.timelineDot} />
                                    {placeIndex <
                                      daySchedule.places.length - 1 && (
                                      <View style={styles.timelineLine} />
                                    )}
                                    <View style={styles.timelineContent}>
                                      <Text style={styles.timelineTime}>
                                        {place.suggestedTime}
                                      </Text>
                                      <Text style={styles.timelinePlaceName}>
                                        {place.place.Name}
                                      </Text>
                                      {place.timeBlock && (
                                        <View style={styles.inlineTimeBlock}>
                                          <Text
                                            style={styles.inlineTimeBlockText}
                                          >
                                            {place.timeBlock}
                                          </Text>
                                        </View>
                                      )}
                                    </View>
                                  </View>
                                );
                              }
                            )}
                          </View>
                        </View>
                      )
                    )}
                  </View>
                )}
              </View>
            ) : (
              <View>
                {/* Show personalized schedule even when recommendations are hidden (voice chat flow) */}
                {!isGeneratingSchedule && generatedSchedule.length > 0 ? (
                  <View style={styles.scheduleOverview}>
                    <View style={styles.scheduleHeader}>
                      <Ionicons name="calendar" size={24} color="#51B4EB" />
                      <TranslatedText style={styles.scheduleOverviewTitle}>
                        {language === "en-PH"
                          ? "Your Personalized Schedule"
                          : "Iyong Personal na Iskedyul"}
                      </TranslatedText>
                    </View>

                    {generatedSchedule.map(
                      (daySchedule: any, dayIndex: number) => (
                        <View
                          key={`schedule-day-${dayIndex}`}
                          style={styles.dayScheduleCard}
                        >
                          <View style={styles.dayHeader}>
                            <Text style={styles.dayNumber}>
                              Day {daySchedule.day}
                            </Text>
                            {daySchedule.date && (
                              <Text style={styles.dayDate}>
                                {daySchedule.date}
                              </Text>
                            )}
                            <View style={styles.spacer} />
                            <Text style={styles.dayDuration}>
                              {daySchedule.totalDuration}
                            </Text>
                          </View>
                          <View style={styles.dayPlacesList}>
                            {daySchedule.places.map(
                              (place: any, placeIndex: number) => {
                                // Safety check: skip if place or place.place is undefined
                                if (!place || !place.place) {
                                  console.warn(
                                    `⚠️ Skipping undefined place at day ${dayIndex}, index ${placeIndex}`
                                  );
                                  return null;
                                }

                                return (
                                  <View
                                    key={`schedule-day-${dayIndex}-place-${placeIndex}`}
                                    style={styles.timelineItem}
                                  >
                                    <View style={styles.timelineDot} />
                                    {placeIndex <
                                      daySchedule.places.length - 1 && (
                                      <View style={styles.timelineLine} />
                                    )}
                                    <View style={styles.timelineContent}>
                                      <Text style={styles.timelineTime}>
                                        {place.suggestedTime}
                                      </Text>
                                      <Text style={styles.timelinePlaceName}>
                                        {place.place.Name}
                                      </Text>
                                      {place.timeBlock && (
                                        <View style={styles.inlineTimeBlock}>
                                          <Text
                                            style={styles.inlineTimeBlockText}
                                          >
                                            {place.timeBlock}
                                          </Text>
                                        </View>
                                      )}
                                    </View>
                                  </View>
                                );
                              }
                            )}
                          </View>
                        </View>
                      )
                    )}
                  </View>
                ) : (
                  <TranslatedText style={styles.emptyText}>
                    No recommendations yet.
                  </TranslatedText>
                )}
              </View>
            )}

            {/* Selected Items Summary with Schedule - Show for both voice and manual */}
            {selectedItems.length > 0 && (
              <>
                {/* Schedule Generation Loading */}
                {isGeneratingSchedule && (
                  <View style={styles.scheduleLoadingContainer}>
                    <ActivityIndicator size="large" color="#51B4EB" />
                    <TranslatedText style={styles.scheduleLoadingText}>
                      {language === "en-PH"
                        ? "Generating your personalized schedule..."
                        : "Bumubuo ng iyong personal na iskedyul..."}
                    </TranslatedText>
                  </View>
                )}

                {/* Schedule Error */}
                {scheduleError && !isGeneratingSchedule && (
                  <View style={styles.scheduleErrorContainer}>
                    <Ionicons name="alert-circle" size={24} color="#ef4444" />
                    <TranslatedText style={styles.scheduleErrorText}>
                      {scheduleError}
                    </TranslatedText>
                    <TranslatedText style={styles.scheduleErrorSubtext}>
                      {language === "en-PH"
                        ? "Using basic schedule as fallback"
                        : "Gumagamit ng basic na iskedyul"}
                    </TranslatedText>
                  </View>
                )}

                <View style={styles.selectedContainer}>
                  <View style={styles.selectedHeader}>
                    <View style={styles.selectedTitleRow}>
                      <Ionicons
                        name="checkmark-circle"
                        size={24}
                        color="#22c55e"
                      />
                      <TranslatedText style={styles.selectedTitle}>
                        {language === "en-PH"
                          ? `Your Selection`
                          : `Iyong Napili`}
                      </TranslatedText>
                      <View style={styles.countBadge}>
                        <Text style={styles.countBadgeText}>
                          {selectedItems.length}
                        </Text>
                      </View>
                    </View>

                    {/* Cost Summary */}
                    <View style={styles.summaryRow}>
                      <View style={styles.summaryItem}>
                        <Ionicons
                          name="cash-outline"
                          size={18}
                          color="#22c55e"
                        />
                        <View style={{ flex: 1 }}>
                          <TranslatedText style={styles.summaryLabel}>
                            {language === "en-PH"
                              ? "Estimated Cost"
                              : "Tinatayang Gastos"}
                          </TranslatedText>
                          <Text style={styles.summaryValue}>
                            {(() => {
                              // Calculate number of days
                              const calculateDays = () => {
                                if (tripInfo.startDate && tripInfo.endDate) {
                                  try {
                                    // Parse dates in MM/DD/YYYY format or ISO format
                                    const parseDate = (dateStr: string) => {
                                      // Try ISO format first
                                      let date = new Date(dateStr);
                                      if (isNaN(date.getTime())) {
                                        // Try MM/DD/YYYY format
                                        const parts = dateStr.split("/");
                                        if (parts.length === 3) {
                                          // Month is 0-indexed in JS Date
                                          date = new Date(
                                            parseInt(parts[2]),
                                            parseInt(parts[0]) - 1,
                                            parseInt(parts[1])
                                          );
                                        }
                                      }
                                      return date;
                                    };

                                    const start = parseDate(tripInfo.startDate);
                                    const end = parseDate(tripInfo.endDate);

                                    if (
                                      isNaN(start.getTime()) ||
                                      isNaN(end.getTime())
                                    ) {
                                      console.warn(
                                        "⚠️ Invalid dates:",
                                        tripInfo.startDate,
                                        tripInfo.endDate
                                      );
                                      return 1;
                                    }

                                    const diffTime = Math.abs(
                                      end.getTime() - start.getTime()
                                    );
                                    const diffDays =
                                      Math.ceil(
                                        diffTime / (1000 * 60 * 60 * 24)
                                      ) + 1; // +1 to include both start and end day
                                    console.log("💰 Cost Calculation:", {
                                      startDate: tripInfo.startDate,
                                      endDate: tripInfo.endDate,
                                      parsedStart: start.toDateString(),
                                      parsedEnd: end.toDateString(),
                                      diffDays,
                                    });
                                    return diffDays > 0 ? diffDays : 1;
                                  } catch (e) {
                                    console.error(
                                      "❌ Date calculation error:",
                                      e
                                    );
                                    return 1;
                                  }
                                }
                                console.log("⚠️ No dates available");
                                return 1;
                              };

                              const numberOfDays = calculateDays();
                              console.log(
                                "📊 Final numberOfDays:",
                                numberOfDays
                              );

                              const result = selectedItems.reduce(
                                (acc, item) => {
                                  const priceString =
                                    item.place.Details?.Price || "";

                                  // Check if free
                                  if (
                                    !priceString ||
                                    /free/i.test(priceString)
                                  ) {
                                    acc.freeCount++;
                                    return acc;
                                  }

                                  const cleanPrice = priceString.replace(
                                    /,/g,
                                    ""
                                  );
                                  const priceMatches =
                                    cleanPrice.match(/₱(\d+)(?:–₱(\d+))?/);
                                  if (priceMatches) {
                                    const minPrice = parseInt(priceMatches[1]);
                                    const maxPrice = priceMatches[2]
                                      ? parseInt(priceMatches[2])
                                      : minPrice;
                                    acc.total += (minPrice + maxPrice) / 2;
                                  }
                                  return acc;
                                },
                                { total: 0, freeCount: 0 }
                              );

                              // Multiply by number of days
                              const totalCost = result.total * numberOfDays;
                              const perDayCost = result.total;

                              if (result.total === 0 && result.freeCount > 0) {
                                return language === "en-PH" ? "Free" : "Libre";
                              } else if (result.freeCount > 0) {
                                return `₱${Math.round(
                                  totalCost
                                ).toLocaleString()} + ${result.freeCount} ${
                                  language === "en-PH" ? "free" : "libre"
                                }`;
                              }

                              return `₱${Math.round(
                                totalCost
                              ).toLocaleString()}`;
                            })()}
                          </Text>
                          {(() => {
                            // Calculate again for per-day display
                            const calculateDays = () => {
                              if (tripInfo.startDate && tripInfo.endDate) {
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
                                  const start = parseDate(tripInfo.startDate);
                                  const end = parseDate(tripInfo.endDate);
                                  if (
                                    isNaN(start.getTime()) ||
                                    isNaN(end.getTime())
                                  )
                                    return 1;
                                  const diffTime = Math.abs(
                                    end.getTime() - start.getTime()
                                  );
                                  const diffDays =
                                    Math.ceil(
                                      diffTime / (1000 * 60 * 60 * 24)
                                    ) + 1;
                                  return diffDays > 0 ? diffDays : 1;
                                } catch {
                                  return 1;
                                }
                              }
                              return 1;
                            };
                            const numberOfDays = calculateDays();
                            const perDayTotal = selectedItems.reduce(
                              (sum, item) => {
                                const priceString =
                                  item.place.Details?.Price || "";
                                if (!priceString || /free/i.test(priceString))
                                  return sum;
                                const cleanPrice = priceString.replace(
                                  /,/g,
                                  ""
                                );
                                const priceMatches =
                                  cleanPrice.match(/₱(\d+)(?:–₱(\d+))?/);
                                if (priceMatches) {
                                  const minPrice = parseInt(priceMatches[1]);
                                  const maxPrice = priceMatches[2]
                                    ? parseInt(priceMatches[2])
                                    : minPrice;
                                  return sum + (minPrice + maxPrice) / 2;
                                }
                                return sum;
                              },
                              0
                            );

                            if (numberOfDays > 1 && perDayTotal > 0) {
                              return (
                                <Text style={styles.perDayCost}>
                                  (₱{Math.round(perDayTotal).toLocaleString()}
                                  /day)
                                </Text>
                              );
                            }
                            return null;
                          })()}
                        </View>
                      </View>

                      <View style={styles.summaryDivider} />

                      <View style={styles.summaryItem}>
                        <Ionicons
                          name="time-outline"
                          size={18}
                          color="#51B4EB"
                        />
                        <View>
                          <TranslatedText style={styles.summaryLabel}>
                            {language === "en-PH"
                              ? "Total Time"
                              : "Kabuuang Oras"}
                          </TranslatedText>
                          <Text style={styles.summaryValue}>
                            {(() => {
                              // If we have a generated schedule, use its total duration
                              if (generatedSchedule.length > 0) {
                                const totalMinutes = generatedSchedule.reduce(
                                  (sum, day) => {
                                    // Parse duration like "2.5 hours", "9h", "1h 40m"
                                    const duration = day.totalDuration || "";
                                    let minutes = 0;

                                    // Handle "Xh Ym" format
                                    const hourMinMatch =
                                      duration.match(/(\d+)h\s*(\d+)m/);
                                    if (hourMinMatch) {
                                      minutes =
                                        parseInt(hourMinMatch[1]) * 60 +
                                        parseInt(hourMinMatch[2]);
                                    } else {
                                      // Handle "Xh" or "X hours" format
                                      const hourMatch =
                                        duration.match(/(\d+(?:\.\d+)?)\s*h/);
                                      if (hourMatch) {
                                        minutes = Math.round(
                                          parseFloat(hourMatch[1]) * 60
                                        );
                                      }
                                    }
                                    return sum + minutes;
                                  },
                                  0
                                );
                                return formatDuration(totalMinutes);
                              }

                              // Fallback to selected items calculation
                              const totalMinutes = selectedItems.reduce(
                                (sum, item) => {
                                  const visitTime =
                                    item.place.Details?.EstimatedVisit || "";
                                  const durationMinutes =
                                    parseDuration(visitTime);
                                  return sum + durationMinutes;
                                },
                                0
                              );
                              return formatDuration(totalMinutes);
                            })()}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {/* Budget Warning Banner */}
                    {(() => {
                      const calculateDays = () => {
                        if (tripInfo.startDate && tripInfo.endDate) {
                          try {
                            // Parse dates in MM/DD/YYYY format or ISO format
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

                            const start = parseDate(tripInfo.startDate);
                            const end = parseDate(tripInfo.endDate);

                            if (
                              isNaN(start.getTime()) ||
                              isNaN(end.getTime())
                            ) {
                              return 1;
                            }

                            const diffTime = Math.abs(
                              end.getTime() - start.getTime()
                            );
                            const diffDays =
                              Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1; // +1 to include both days
                            return diffDays > 0 ? diffDays : 1;
                          } catch {
                            return 1;
                          }
                        }
                        return 1;
                      };

                      const numberOfDays = calculateDays();
                      const result = selectedItems.reduce(
                        (acc, item) => {
                          const priceString = item.place.Details?.Price || "";
                          if (!priceString || /free/i.test(priceString)) {
                            return acc;
                          }
                          const cleanPrice = priceString.replace(/,/g, "");
                          const priceMatches =
                            cleanPrice.match(/₱(\d+)(?:–₱(\d+))?/);
                          if (priceMatches) {
                            const minPrice = parseInt(priceMatches[1]);
                            const maxPrice = priceMatches[2]
                              ? parseInt(priceMatches[2])
                              : minPrice;
                            acc.total += (minPrice + maxPrice) / 2;
                          }
                          return acc;
                        },
                        { total: 0 }
                      );

                      const totalCost = result.total * numberOfDays;
                      const userBudget = tripInfo.budget || 0;
                      const shortfall = totalCost - userBudget;

                      // Debug logging
                      console.log("💰 Budget Check:", {
                        totalCost,
                        userBudget,
                        shortfall,
                        budgetProvided: tripInfo.budget,
                        shouldShowWarning:
                          totalCost > userBudget && userBudget > 0,
                      });

                      // Only show warning if user has a budget AND cost exceeds it
                      if (
                        userBudget > 0 &&
                        totalCost > userBudget &&
                        shortfall > 0
                      ) {
                        return (
                          <View style={styles.budgetWarningContainer}>
                            <Ionicons
                              name="alert-circle-outline"
                              size={20}
                              color="#dc2626"
                            />
                            <Text style={styles.budgetWarningText}>
                              {language === "en-PH"
                                ? `Your estimated cost exceeds your budget by ₱${Math.round(
                                    shortfall
                                  ).toLocaleString()}. Consider adjusting your selections.`
                                : `Ang inyong tinatayang gastos ay lumampas sa inyong badyet ng ₱${Math.round(
                                    shortfall
                                  ).toLocaleString()}. Isaalang-alang ang pag-adjust ng inyong mga pagpili.`}
                            </Text>
                          </View>
                        );
                      }
                      return null;
                    })()}
                  </View>

                  {/* Selected Places List */}
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.selectedScroll}
                  >
                    {selectedItems.map((item: any, idx: number) => (
                      <View key={`selected-${idx}`} style={styles.selectedItem}>
                        <View style={styles.selectedItemContent}>
                          <Text style={styles.selectedItemNumber}>
                            {idx + 1}
                          </Text>
                          <Text
                            style={styles.selectedItemText}
                            numberOfLines={2}
                          >
                            {item.place.Name}
                          </Text>
                        </View>
                        <TouchableOpacity
                          style={styles.removeButton}
                          onPress={() => toggleItemSelection(item)}
                          hitSlop={{
                            top: 10,
                            bottom: 10,
                            left: 10,
                            right: 10,
                          }}
                        >
                          <Ionicons
                            name="close-circle"
                            size={22}
                            color="#ef4444"
                          />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </ScrollView>
                </View>
              </>
            )}

            <TouchableOpacity
              style={[
                styles.commuteButton,
                selectedItems.length === 0 && styles.commuteButtonDisabled,
              ]}
              onPress={handleNext}
              disabled={selectedItems.length === 0}
            >
              <Ionicons
                name="checkmark-circle"
                size={22}
                color={selectedItems.length === 0 ? "#94a3b8" : "white"}
              />
              <TranslatedText
                style={[
                  styles.commuteButtonText,
                  selectedItems.length === 0 &&
                    styles.commuteButtonTextDisabled,
                ]}
              >
                {params.fromVoiceChat === "true"
                  ? language === "en-PH"
                    ? "Finalize Your Trip"
                    : "Tapusin ang Iyong Biyahe"
                  : language === "en-PH"
                  ? `Continue with ${selectedItems.length} place${
                      selectedItems.length !== 1 ? "s" : ""
                    }`
                  : `Magpatuloy sa ${selectedItems.length} lugar`}
              </TranslatedText>
            </TouchableOpacity>

            {/* Hide regenerate button for voice chat flow */}
            {params.fromVoiceChat !== "true" && (
              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={fetchRecommendations}
              >
                <Ionicons name="refresh-outline" size={20} color="#475569" />
                <TranslatedText style={styles.secondaryButtonText}>
                  Regenerate Recommendations
                </TranslatedText>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  header: {
    padding: 24,
    paddingTop: 60,
    paddingBottom: 16,
    backgroundColor: "white",
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  backButton: {
    marginBottom: 16,
    backgroundColor: "#f1f5f9",
    padding: 12,
    borderRadius: 12,
    alignSelf: "flex-start",
    justifyContent: "center",
    alignItems: "center",
    width: 44,
    height: 44,
  },
  title: {
    marginTop: 8,
    fontSize: 16,
    fontWeight: "400",
    color: "#64748b",
    fontFamily: "Poppins",
    lineHeight: 22,
  },
  content: {
    padding: 24,
    paddingTop: 16,
  },
  destinationContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
    marginTop: 8,
  },
  iconContainer: {
    marginRight: 12,
    backgroundColor: "#51B4EB",
    padding: 8,
    borderRadius: 12,
  },
  icon: {
    width: 24,
    height: 24,
    tintColor: "white",
  },
  destination: {
    fontSize: 28,
    fontWeight: "800",
    color: "#1e293b",
    fontFamily: "Poppins-ExtraBold",
    letterSpacing: -0.5,
  },
  timeContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "white",
    padding: 20,
    borderRadius: 16,
    marginBottom: 20,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  dateSection: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  timeSection: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  divider: {
    width: 2,
    height: 50,
    backgroundColor: "#e2e8f0",
    borderRadius: 1,
    marginHorizontal: 16,
  },
  dateLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#64748b",
    fontFamily: "Poppins-SemiBold",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  timeLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#64748b",
    fontFamily: "Poppins-SemiBold",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  spacer: {
    flex: 1,
  },
  date: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
  },
  dateRange: {
    fontSize: 15,
    fontWeight: "700",
    color: "#51B4EB",
    fontFamily: "Poppins-Bold",
  },
  time: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
  },
  totalHours: {
    fontSize: 11,
    fontWeight: "500",
    color: "#22c55e",
    fontFamily: "Poppins-Medium",
    marginTop: 2,
  },
  description: {
    fontSize: 15,
    color: "#475569",
    lineHeight: 24,
    marginBottom: 28,
    backgroundColor: "white",
    padding: 20,
    borderRadius: 16,
    fontFamily: "Poppins",
    borderLeftWidth: 4,
    borderLeftColor: "#51B4EB",
    elevation: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
  commuteButton: {
    backgroundColor: "#51B4EB",
    paddingVertical: 18,
    paddingHorizontal: 32,
    borderRadius: 16,
    alignItems: "center",
    marginBottom: 16,
    marginTop: 8,
    elevation: 4,
    shadowColor: "#51B4EB",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    flexDirection: "row",
    justifyContent: "center",
    gap: 10,
  },
  commuteButtonDisabled: {
    backgroundColor: "#e2e8f0",
    elevation: 1,
    shadowOpacity: 0.05,
  },
  commuteButtonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
    letterSpacing: 0.5,
  },
  commuteButtonTextDisabled: {
    color: "#94a3b8",
  },
  loadingContainer: {
    alignItems: "center",
    marginVertical: 32,
    padding: 24,
  },
  loadingText: {
    marginTop: 16,
    color: "#64748b",
    fontSize: 16,
    fontFamily: "Poppins-Medium",
  },
  errorContainer: {
    backgroundColor: "#fef2f2",
    padding: 20,
    borderRadius: 16,
    marginBottom: 20,
    borderLeftWidth: 4,
    borderLeftColor: "#ef4444",
  },
  errorText: {
    color: "#dc2626",
    fontSize: 15,
    fontFamily: "Poppins",
    lineHeight: 22,
  },
  retryButton: {
    backgroundColor: "#ef4444",
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignSelf: "flex-start",
    marginTop: 12,
  },
  retryButtonText: {
    color: "white",
    fontWeight: "600",
    fontSize: 14,
    fontFamily: "Poppins-SemiBold",
  },
  recommendationItem: {
    backgroundColor: "white",
    padding: 20,
    borderRadius: 16,
    marginBottom: 16,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    borderWidth: 1,
    borderColor: "#f1f5f9",
  },
  recommendationTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1e293b",
    marginBottom: 8,
    fontFamily: "Poppins-Bold",
  },
  recommendationReason: {
    fontSize: 15,
    color: "#64748b",
    lineHeight: 22,
    fontFamily: "Poppins",
  },
  emptyText: {
    color: "#94a3b8",
    fontSize: 16,
    textAlign: "center",
    marginVertical: 40,
    fontFamily: "Poppins",
    fontStyle: "italic",
  },
  secondaryButton: {
    backgroundColor: "#f8fafc",
    paddingVertical: 16,
    paddingHorizontal: 28,
    borderRadius: 16,
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#e2e8f0",
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
  },
  secondaryButtonText: {
    color: "#475569",
    fontSize: 16,
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
  locationMessageContainer: {
    flexDirection: "row",
    backgroundColor: "#fef3c7",
    padding: 16,
    borderRadius: 16,
    marginBottom: 20,
    gap: 12,
    borderLeftWidth: 4,
    borderLeftColor: "#f59e0b",
    elevation: 2,
    shadowColor: "#f59e0b",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  locationMessageText: {
    flex: 1,
    fontSize: 13,
    color: "#92400e",
    fontFamily: "Poppins-Medium",
    lineHeight: 20,
    fontWeight: "500",
  },
  budgetWarningContainer: {
    flexDirection: "row",
    backgroundColor: "#fee2e2",
    padding: 16,
    borderRadius: 16,
    marginTop: 16,
    gap: 12,
    borderLeftWidth: 4,
    borderLeftColor: "#dc2626",
    elevation: 2,
    shadowColor: "#dc2626",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  budgetWarningText: {
    flex: 1,
    fontSize: 13,
    color: "#991b1b",
    fontFamily: "Poppins-Medium",
    lineHeight: 20,
    fontWeight: "500",
  },
  setContainer: {
    marginBottom: 32,
  },
  setTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: "#1e293b",
    marginBottom: 20,
    fontFamily: "Poppins-ExtraBold",
    marginLeft: 8,
  },
  selectedContainer: {
    marginTop: 20,
    backgroundColor: "white",
    borderRadius: 24,
    borderWidth: 3,
    borderColor: "#22c55e",
    marginBottom: 24,
    elevation: 6,
    shadowColor: "#22c55e",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    overflow: "hidden",
  },
  selectedHeader: {
    padding: 20,
    backgroundColor: "#f0fdf4",
  },
  selectedTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
    gap: 10,
  },
  selectedTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#15803d",
    fontFamily: "Poppins-ExtraBold",
    flex: 1,
  },
  countBadge: {
    backgroundColor: "#22c55e",
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    elevation: 2,
    shadowColor: "#22c55e",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  countBadgeText: {
    color: "white",
    fontSize: 16,
    fontWeight: "800",
    fontFamily: "Poppins-ExtraBold",
  },
  summaryRow: {
    flexDirection: "row",
    backgroundColor: "white",
    borderRadius: 16,
    padding: 16,
    gap: 16,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  summaryItem: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  summaryDivider: {
    width: 2,
    backgroundColor: "#e5e7eb",
    borderRadius: 1,
  },
  summaryLabel: {
    fontSize: 11,
    color: "#64748b",
    fontFamily: "Poppins-Medium",
    fontWeight: "500",
  },
  summaryValue: {
    fontSize: 16,
    color: "#1e293b",
    fontWeight: "800",
    fontFamily: "Poppins-ExtraBold",
  },
  perDayCost: {
    fontSize: 12,
    color: "#64748b",
    fontWeight: "500",
    fontFamily: "Poppins-Medium",
    marginTop: 2,
  },
  selectedScroll: {
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  selectedItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f8fafc",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    marginRight: 12,
    minWidth: 160,
    maxWidth: 200,
    borderWidth: 2,
    borderColor: "#e2e8f0",
    gap: 10,
    elevation: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
  selectedItemContent: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  selectedItemNumber: {
    backgroundColor: "#22c55e",
    color: "white",
    fontSize: 12,
    fontWeight: "800",
    fontFamily: "Poppins-ExtraBold",
    width: 24,
    height: 24,
    borderRadius: 12,
    textAlign: "center",
    lineHeight: 24,
    overflow: "hidden",
  },
  selectedItemText: {
    color: "#1e293b",
    fontSize: 13,
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
    flex: 1,
  },
  removeButton: {
    justifyContent: "center",
    alignItems: "center",
  },
  instructionBanner: {
    flexDirection: "row",
    backgroundColor: "#eff6ff",
    padding: 16,
    borderRadius: 16,
    marginBottom: 20,
    gap: 12,
    borderLeftWidth: 4,
    borderLeftColor: "#51B4EB",
    elevation: 2,
    shadowColor: "#51B4EB",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  instructionText: {
    flex: 1,
    fontSize: 13,
    color: "#1e40af",
    fontFamily: "Poppins-Medium",
    lineHeight: 20,
    fontWeight: "500",
  },
  scheduleOverview: {
    backgroundColor: "white",
    borderRadius: 20,
    padding: 20,
    marginBottom: 24,
    elevation: 4,
    shadowColor: "#51B4EB",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    borderWidth: 2,
    borderColor: "#e0f2fe",
  },
  scheduleHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 20,
    paddingBottom: 16,
    borderBottomWidth: 2,
    borderBottomColor: "#e0f2fe",
  },
  scheduleOverviewTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#1e293b",
    fontFamily: "Poppins-ExtraBold",
  },
  dayScheduleCard: {
    marginBottom: 16,
    backgroundColor: "#f8fafc",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  dayHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  dayNumber: {
    fontSize: 18,
    fontWeight: "800",
    color: "#51B4EB",
    fontFamily: "Poppins-ExtraBold",
    marginRight: 12,
  },
  dayDate: {
    fontSize: 14,
    color: "#64748b",
    fontFamily: "Poppins-Medium",
    fontWeight: "500",
  },
  dayDuration: {
    fontSize: 13,
    color: "#22c55e",
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
    backgroundColor: "#f0fdf4",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 8,
  },
  dayPlacesList: {
    gap: 4,
  },
  timelineItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    position: "relative",
    paddingLeft: 12,
  },
  timelineDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#51B4EB",
    marginRight: 12,
    marginTop: 6,
    borderWidth: 2,
    borderColor: "white",
    elevation: 2,
    shadowColor: "#51B4EB",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 2,
  },
  timelineLine: {
    position: "absolute",
    left: 17,
    top: 18,
    width: 2,
    height: 40,
    backgroundColor: "#bfdbfe",
  },
  timelineContent: {
    flex: 1,
    backgroundColor: "white",
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  timelineTime: {
    fontSize: 13,
    color: "#22c55e",
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
    marginBottom: 4,
  },
  timelinePlaceName: {
    fontSize: 14,
    color: "#1e293b",
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
  inlineTimeBlock: {
    backgroundColor: "#eff6ff",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginTop: 6,
    alignSelf: "flex-start",
  },
  inlineTimeBlockText: {
    fontSize: 10,
    color: "#51B4EB",
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  scheduleLoadingContainer: {
    backgroundColor: "#eff6ff",
    padding: 24,
    borderRadius: 20,
    marginBottom: 20,
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#bfdbfe",
  },
  scheduleLoadingText: {
    marginTop: 12,
    fontSize: 14,
    color: "#1e40af",
    fontFamily: "Poppins-Medium",
    fontWeight: "500",
  },
  scheduleErrorContainer: {
    backgroundColor: "#fef2f2",
    padding: 16,
    borderRadius: 16,
    marginBottom: 20,
    borderWidth: 2,
    borderColor: "#fecaca",
    alignItems: "center",
    gap: 8,
  },
  scheduleErrorText: {
    fontSize: 13,
    color: "#dc2626",
    fontFamily: "Poppins-SemiBold",
    fontWeight: "600",
    textAlign: "center",
  },
  scheduleErrorSubtext: {
    fontSize: 12,
    color: "#f87171",
    fontFamily: "Poppins",
    textAlign: "center",
  },
  suggestionBanner: {
    flexDirection: "row",
    backgroundColor: "#fffbeb",
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
    borderLeftWidth: 4,
    borderLeftColor: "#f59e0b",
    gap: 12,
    alignItems: "flex-start",
  },
  suggestionContent: {
    flex: 1,
  },
  suggestionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#92400e",
    fontFamily: "Poppins-Bold",
    marginBottom: 4,
  },
  suggestionText: {
    fontSize: 12,
    color: "#78350f",
    fontFamily: "Poppins",
    lineHeight: 18,
  },
});

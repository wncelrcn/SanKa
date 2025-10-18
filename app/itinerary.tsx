import {
  Text,
  View,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
} from "react-native";
import TranslatedText from "../components/TranslatedText";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useState, useEffect } from "react";
import { tripService, userService } from "../lib/database";
import { storageService } from "../lib/storage";
import Constants from "expo-constants";
import { fetchCommuteRoutes } from "../lib/aiClient";
import * as Location from "expo-location";
import { useLanguage } from "../lib/LanguageContext";

interface TripInfo {
  destination?: string;
  startDate?: string;
  endDate?: string;
  hoursAvailable?: number;
  mood?: string[];
  goal?: string[];
  companions?: string;
  transport?: string;
  budget?: number;
}

export default function Itinerary() {
  const params = useLocalSearchParams();
  const { translate, language } = useLanguage();
  const [selectedItems, setSelectedItems] = useState<any[]>([]);
  const [tripInfo, setTripInfo] = useState<TripInfo>({});
  const [totalPrice, setTotalPrice] = useState<number>(0);
  const [routesGenerated, setRoutesGenerated] = useState<boolean>(false);
  const [isGeneratingRoutes, setIsGeneratingRoutes] = useState<boolean>(false);
  const [savedTripId, setSavedTripId] = useState<string | null>(null);
  const [generatedSchedule, setGeneratedSchedule] = useState<any[]>([]);
  const [showPriceBreakdown, setShowPriceBreakdown] = useState<boolean>(false);

  // Helper function for translated alerts
  const showTranslatedAlert = async (
    title: string,
    message: string,
    buttons?: any[]
  ) => {
    const translatedTitle = await translate(title);
    const translatedMessage = await translate(message);

    let translatedButtons = buttons;
    if (buttons) {
      translatedButtons = await Promise.all(
        buttons.map(async (button) => ({
          ...button,
          text: button.text ? await translate(button.text) : button.text,
        }))
      );
    }

    Alert.alert(translatedTitle, translatedMessage, translatedButtons);
  };

  // Helper function to get image URL from Supabase Storage
  const getImageUrl = (imageName: string) => {
    if (!imageName) return "";
    const supabaseUrl =
      Constants.expoConfig?.extra?.supabaseUrl || process.env.SUPABASE_URL;
    return `${supabaseUrl}/storage/v1/object/public/places-images/${imageName}`;
  };

  useEffect(() => {
    // Parse the parameters
    if (params.selectedItems) {
      try {
        const items = JSON.parse(params.selectedItems as string);
        setSelectedItems(items);
      } catch (e) {
        console.error("Error parsing selected items:", e);
      }
    }

    if (params.tripInfo) {
      try {
        const info = JSON.parse(params.tripInfo as string);
        setTripInfo(info);
      } catch (e) {
        console.error("Error parsing trip info:", e);
      }
    }

    if (params.totalPrice) {
      setTotalPrice(Number(params.totalPrice));
    }

    if (params.generatedSchedule) {
      try {
        const schedule = JSON.parse(params.generatedSchedule as string);
        setGeneratedSchedule(schedule);
      } catch (e) {
        console.error("Error parsing generated schedule:", e);
      }
    }
  }, [
    params.selectedItems,
    params.tripInfo,
    params.totalPrice,
    params.generatedSchedule,
  ]);

  // Separate useEffect to calculate total price after tripInfo and selectedItems are set
  useEffect(() => {
    console.log("🔄 Price calculation useEffect triggered");
    console.log("   - params.totalPrice:", params.totalPrice);
    console.log("   - selectedItems.length:", selectedItems.length);
    console.log("   - tripInfo:", tripInfo);

    if (params.totalPrice) {
      // If totalPrice is explicitly provided, use it
      console.log("✅ Using provided totalPrice:", params.totalPrice);
      return;
    }

    if (selectedItems.length === 0) {
      console.log("⚠️ No selected items, skipping calculation");
      return;
    }

    // Calculate per-day total from selected items
    const perDayTotal = selectedItems.reduce((sum: number, item: any) => {
      const priceString = item.place.Details?.Price || "";

      // Check if free
      if (!priceString || /free/i.test(priceString)) {
        return sum;
      }

      // Remove commas and extract numbers after ₱ symbol
      const cleanPrice = priceString.replace(/,/g, "");
      const priceMatches = cleanPrice.match(/₱(\d+)(?:–₱(\d+))?/);

      if (priceMatches) {
        const minPrice = parseInt(priceMatches[1]);
        const maxPrice = priceMatches[2] ? parseInt(priceMatches[2]) : minPrice;
        const averagePrice = (minPrice + maxPrice) / 2;
        console.log(`   💵 ${item.place.Name}: ₱${averagePrice}`);
        return sum + averagePrice;
      }

      return sum;
    }, 0);

    console.log(`📊 Per-day total: ₱${perDayTotal}`);

    // Calculate number of days from tripInfo
    let numberOfDays = 1;
    console.log("🗓️ Checking dates:", {
      hasStartDate: !!tripInfo.startDate,
      hasEndDate: !!tripInfo.endDate,
      startDate: tripInfo.startDate,
      endDate: tripInfo.endDate,
    });

    if (tripInfo.startDate && tripInfo.endDate) {
      try {
        const parseDate = (dateStr: string) => {
          console.log("   Parsing date:", dateStr);
          let date = new Date(dateStr);
          if (isNaN(date.getTime())) {
            console.log("   Invalid ISO date, trying MM/DD/YYYY parsing");
            const parts = dateStr.split("/");
            if (parts.length === 3) {
              date = new Date(
                parseInt(parts[2]),
                parseInt(parts[0]) - 1,
                parseInt(parts[1])
              );
              console.log("   Parsed as:", date.toDateString());
            }
          } else {
            console.log("   Parsed as ISO:", date.toDateString());
          }
          return date;
        };

        const start = parseDate(tripInfo.startDate);
        const end = parseDate(tripInfo.endDate);

        console.log("   Start valid?", !isNaN(start.getTime()));
        console.log("   End valid?", !isNaN(end.getTime()));

        if (!isNaN(start.getTime()) && !isNaN(end.getTime())) {
          const diffTime = Math.abs(end.getTime() - start.getTime());
          const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
          numberOfDays = diffDays > 0 ? diffDays : 1;
          console.log(
            "📅 Finalize Trip - Number of days:",
            numberOfDays,
            "Start:",
            tripInfo.startDate,
            "End:",
            tripInfo.endDate
          );
        } else {
          console.warn("⚠️ Invalid dates after parsing");
        }
      } catch (e) {
        console.error("❌ Error calculating days:", e);
      }
    } else {
      console.warn("⚠️ Missing startDate or endDate in tripInfo");
    }

    const calculatedTotal = perDayTotal * numberOfDays;
    console.log(
      `💰 Finalize Trip - Total Price: ₱${perDayTotal}/day × ${numberOfDays} days = ₱${calculatedTotal}`
    );
    setTotalPrice(calculatedTotal);
  }, [selectedItems, tripInfo, params.totalPrice]);

  const handleBackToPrevious = () => {
    router.back();
  };

  // Helper function to get date for a place from schedule
  const getPlaceDate = (placeName: string): string | null => {
    for (const daySchedule of generatedSchedule) {
      const place = daySchedule.places?.find(
        (p: any) => p.place?.Name === placeName || p.name === placeName
      );
      if (place) {
        return daySchedule.date || null;
      }
    }
    return null;
  };

  const generateAndSaveRoutes = async () => {
    if (!savedTripId) {
      await showTranslatedAlert(
        "Error",
        "Please save your trip first before generating routes."
      );
      return false;
    }

    setIsGeneratingRoutes(true);
    try {
      // Get user's current location first
      let userLocation = { latitude: 14.4594, longitude: 120.9366 }; // Default location (Bacoor)

      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === "granted") {
          const location = await Location.getCurrentPositionAsync({});
          userLocation = {
            latitude: location.coords.latitude,
            longitude: location.coords.longitude,
          };
          console.log("✅ Got user's current location:", userLocation);
        } else {
          console.warn(
            "⚠️ Location permission not granted, using default location"
          );
        }
      } catch (locError) {
        console.error("Error getting user location:", locError);
        console.warn("⚠️ Using default location");
      }

      // Create locations array starting with user's current location
      const locations = [
        {
          latitude: userLocation.latitude,
          longitude: userLocation.longitude,
          name: "Your Current Location",
        },
        ...selectedItems.map((item) => ({
          latitude: item.place.latitude || 0,
          longitude: item.place.longitude || 0,
          name: item.place.Name,
        })),
      ];

      console.log("Generating routes for locations:", locations);

      // Check if any locations have valid coordinates
      const hasValidCoords = locations.some(
        (loc) => loc.latitude !== 0 && loc.longitude !== 0
      );
      if (!hasValidCoords) {
        await showTranslatedAlert(
          "Missing Location Data",
          "The selected places don't have coordinate information. Please contact support to add coordinates for these locations."
        );
        return false;
      }

      // Call AI to generate routes
      console.log(
        "Calling fetchCommuteRoutes with destination:",
        tripInfo.destination || "Bacoor, Cavite"
      );
      const routeData = await fetchCommuteRoutes(
        locations,
        tripInfo.destination || "Bacoor, Cavite"
      );

      console.log("Route data received:", JSON.stringify(routeData, null, 2));

      if (!routeData || !routeData.routes || routeData.routes.length === 0) {
        console.error("Invalid route data:", routeData);
        await showTranslatedAlert(
          "Error",
          "Failed to generate routes. The AI returned no valid routes. Please try again."
        );
        return false;
      }

      console.log("Routes generated successfully:", routeData);

      // Save routes to database
      const { error } = await tripService.saveRoutes(
        savedTripId,
        routeData,
        locations
      );

      if (error) {
        console.error("Error saving routes:", error);
        await showTranslatedAlert(
          "Error",
          "Failed to save routes. Please try again."
        );
        return false;
      }

      console.log("Routes saved successfully for trip:", savedTripId);
      setRoutesGenerated(true);
      return true;
    } catch (error: any) {
      console.error("Error generating routes:", error);
      console.error("Error details:", {
        message: error?.message,
        stack: error?.stack,
        response: error?.response,
      });
      await showTranslatedAlert(
        "Error",
        `Failed to generate routes: ${
          error?.message || "Unknown error"
        }. Please check your internet connection and API keys.`
      );
      return false;
    } finally {
      setIsGeneratingRoutes(false);
    }
  };

  const handleGenerateRoutes = async () => {
    const success = await generateAndSaveRoutes();
    if (success) {
      await showTranslatedAlert(
        "Success",
        "Routes generated! Please view them before confirming your itinerary.",
        [{ text: "OK" }]
      );
    }
  };

  const handleViewCommuteRoutes = () => {
    if (!savedTripId) {
      showTranslatedAlert(
        "Error",
        "Please save your trip first before viewing routes."
      );
      return;
    }

    router.push({
      pathname: "/commute-route",
      params: {
        tripId: savedTripId,
        destination: tripInfo.destination || "Metro Manila",
      },
    });
  };

  const saveItineraryToDatabase = async () => {
    try {
      // Get user_id and current trip ID from storage service
      let userId = await storageService.getUserId();
      const currentTripId = await storageService.getCurrentTripId();

      // If no userId in storage, get the first user from database (fallback)
      if (!userId) {
        console.log("No userId in storage, fetching from database...");
        const userName = await storageService.getUserName();

        if (userName) {
          // Try to get or create user
          const { data: user, error } = await userService.createUser(userName);
          if (user && user.id) {
            userId = user.id;
            await storageService.setUserId(user.id);
          }
        }
      }

      if (!userId) {
        console.error("No user_id found");
        await showTranslatedAlert(
          "Error",
          "User session not found. Please restart the app from the welcome screen."
        );
        return false;
      }

      // Format schedule properly for database storage
      // Filter out days with no places
      const formattedSchedule = generatedSchedule
        .filter((daySchedule) => {
          // Only include days that have places
          return (
            daySchedule.places &&
            Array.isArray(daySchedule.places) &&
            daySchedule.places.length > 0
          );
        })
        .map((daySchedule, index) => ({
          day: index + 1, // Re-number days sequentially after filtering
          date: daySchedule.date || null,
          totalDuration: daySchedule.totalDuration,
          startTime: daySchedule.startTime || null,
          endTime: daySchedule.endTime || null,
          places: daySchedule.places.map((scheduledPlace: any) => ({
            name: scheduledPlace.name || scheduledPlace.place?.Name,
            suggestedTime: scheduledPlace.suggestedTime,
            timeBlock: scheduledPlace.timeBlock,
            duration: scheduledPlace.duration,
            reason: scheduledPlace.reason,
            // Include location data for commute route generation
            placeData: scheduledPlace.place
              ? {
                  id: scheduledPlace.place.id,
                  latitude: scheduledPlace.place.latitude,
                  longitude: scheduledPlace.place.longitude,
                  address: scheduledPlace.place.Address,
                  image: scheduledPlace.place.Image?.[0] || null,
                  category: scheduledPlace.place.category,
                  price: scheduledPlace.place.Details?.Price || "₱0",
                }
              : null,
          })),
        }));

      console.log("Original schedule days:", generatedSchedule.length);
      console.log("Filtered schedule days:", formattedSchedule.length);
      console.log(
        "Formatted schedule:",
        JSON.stringify(formattedSchedule, null, 2)
      );

      // Prepare data for database
      const tripData = {
        ...(currentTripId && { id: currentTripId }), // Include trip ID if it exists
        user_id: userId,
        destination: tripInfo.destination || "Bacoor, Cavite", // Use actual destination from trip info
        days_hours: tripInfo.hoursAvailable
          ? `${tripInfo.hoursAvailable} hours`
          : "1 day",
        selected_items: selectedItems.map((item) => ({
          id: item.place.id,
          name: item.place.Name,
          price: item.place.Details?.Price || "₱0",
          image: item.place.Image?.[0] || "",
          details: item.place.Details || {},
          suggestedTime: item.suggestedTime,
          dayNumber: item.dayNumber,
          timeBlock: item.timeBlock,
          latitude: item.place.latitude,
          longitude: item.place.longitude,
        })),
        total_cost: totalPrice,
        current_trip: true,
        trip_info: {
          destination: tripInfo.destination,
          startDate: tripInfo.startDate,
          endDate: tripInfo.endDate,
          hoursAvailable: tripInfo.hoursAvailable,
          mood: tripInfo.mood,
          goal: tripInfo.goal,
          companions: tripInfo.companions,
          transport: tripInfo.transport,
          budget: tripInfo.budget,
        },
        schedule: formattedSchedule, // Save the properly formatted schedule
      };

      console.log("Saving trip data:", tripData);

      const { data, error } = await tripService.saveTrip(tripData);

      if (error) {
        console.error("Error saving trip:", error);
        await showTranslatedAlert(
          "Error",
          "Failed to save your trip. Please try again."
        );
        return false;
      }

      console.log("Trip saved successfully:", data);

      // Store the trip ID for route generation
      if (data && data.id) {
        setSavedTripId(data.id);
      }

      await showTranslatedAlert("Success", "Your trip has been saved!");
      return true;
    } catch (error) {
      console.error("Unexpected error:", error);
      await showTranslatedAlert(
        "Error",
        "An unexpected error occurred. Please try again."
      );
      return false;
    }
  };

  const handleConfirmItinerary = async () => {
    // Check if routes have been generated and viewed for commute trips
    if (tripInfo.transport === "Commute" && !routesGenerated) {
      await showTranslatedAlert(
        "Routes Not Generated",
        "Please generate and view your commute routes before confirming the itinerary.",
        [{ text: "OK" }]
      );
      return;
    }

    // Save to database first if not already saved
    if (!savedTripId) {
      const saveSuccess = await saveItineraryToDatabase();
      if (!saveSuccess) {
        return; // Don't proceed if save failed
      }
    }

    // Navigate to success page
    router.push("/rate-success");
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={handleBackToPrevious}
        >
          <Ionicons name="arrow-back" size={20} color="#51B4EB" />
        </TouchableOpacity>
        <TranslatedText style={styles.title}>Finalize your Trip</TranslatedText>

        <View style={styles.destinationContainer}>
          <View style={styles.iconContainer}>
            <Image
              source={require("../assets/itinerary/icons/route.png")}
              style={styles.icon}
            />
          </View>
          <TranslatedText style={styles.destination}>
            {tripInfo.destination || ""}
          </TranslatedText>
        </View>
      </View>

      <View style={styles.content}>
        {selectedItems.map((item, index) => (
          <View key={index} style={styles.itemCard}>
            <View style={styles.itemImageContainer}>
              {item.place.Image && item.place.Image[0] && (
                <Image
                  source={{ uri: getImageUrl(item.place.Image[0]) }}
                  style={styles.itemImage}
                />
              )}
              <View style={styles.heartContainer}>
                <Ionicons name="heart" size={16} color="#ff6b6b" />
              </View>
            </View>
            <View style={styles.itemDetails}>
              <Text style={styles.itemName}>{item.place.Name}</Text>

              {/* Time Schedule Info */}
              {item.suggestedTime && (
                <View style={styles.scheduleInfo}>
                  {item.dayNumber && (
                    <View style={styles.dayIndicator}>
                      <Ionicons name="calendar" size={12} color="#51B4EB" />
                      <Text style={styles.dayText}>
                        {(() => {
                          const placeDate = getPlaceDate(item.place.Name);
                          if (placeDate) {
                            return `${placeDate} (Day ${item.dayNumber})`;
                          }
                          return `Day ${item.dayNumber}`;
                        })()}
                      </Text>
                    </View>
                  )}
                  <View style={styles.timeIndicator}>
                    <Ionicons name="time" size={12} color="#22c55e" />
                    <Text style={styles.timeText}>{item.suggestedTime}</Text>
                  </View>
                </View>
              )}

              <View style={styles.ratingContainer}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <Ionicons key={star} name="star" size={12} color="#FFD700" />
                ))}
              </View>
              <TranslatedText style={styles.itemPrice}>
                {item.place.Details?.Price || "₱1,500"}
              </TranslatedText>
            </View>
          </View>
        ))}

        <View style={styles.totalContainer}>
          <View>
            <TranslatedText style={styles.totalText}>Total:</TranslatedText>
            {(() => {
              // Calculate per-day cost and number of days for breakdown display
              const perDayTotal = selectedItems.reduce(
                (sum: number, item: any) => {
                  const priceString = item.place.Details?.Price || "";
                  if (!priceString || /free/i.test(priceString)) return sum;
                  const cleanPrice = priceString.replace(/,/g, "");
                  const priceMatches = cleanPrice.match(/₱(\d+)(?:–₱(\d+))?/);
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

              let numberOfDays = 1;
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
                    const diffDays =
                      Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
                    numberOfDays = diffDays > 0 ? diffDays : 1;
                  }
                } catch (e) {
                  // Silent fail, use default 1 day
                }
              }

              if (numberOfDays > 1 && perDayTotal > 0) {
                return (
                  <Text style={styles.totalBreakdown}>
                    ₱{Math.round(perDayTotal).toLocaleString()}/day ×{" "}
                    {numberOfDays} {numberOfDays === 1 ? "day" : "days"}
                  </Text>
                );
              }
              return null;
            })()}
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={styles.totalPrice}>
              ₱ {totalPrice.toLocaleString()}
            </Text>
            <TouchableOpacity
              onPress={() => setShowPriceBreakdown(!showPriceBreakdown)}
              style={styles.breakdownToggle}
            >
              <Text style={styles.breakdownToggleText}>
                {showPriceBreakdown ? "Hide" : "Show"} breakdown
              </Text>
              <Ionicons
                name={showPriceBreakdown ? "chevron-up" : "chevron-down"}
                size={16}
                color="#51B4EB"
              />
            </TouchableOpacity>
          </View>
        </View>

        {/* Price Breakdown Section */}
        {showPriceBreakdown && (
          <View style={styles.priceBreakdownContainer}>
            <View style={styles.priceBreakdownHeader}>
              <Ionicons name="receipt-outline" size={20} color="#51B4EB" />
              <TranslatedText style={styles.priceBreakdownTitle}>
                Price Breakdown
              </TranslatedText>
            </View>

            {selectedItems.map((item: any, index: number) => {
              const priceString = item.place.Details?.Price || "";
              let displayPrice = "Free";
              let numericPrice = 0;

              if (priceString && !/free/i.test(priceString)) {
                const cleanPrice = priceString.replace(/,/g, "");
                const priceMatches = cleanPrice.match(/₱(\d+)(?:–₱(\d+))?/);
                if (priceMatches) {
                  const minPrice = parseInt(priceMatches[1]);
                  const maxPrice = priceMatches[2]
                    ? parseInt(priceMatches[2])
                    : minPrice;
                  numericPrice = (minPrice + maxPrice) / 2;

                  if (priceMatches[2]) {
                    displayPrice = `₱${minPrice.toLocaleString()}-${maxPrice.toLocaleString()}`;
                  } else {
                    displayPrice = `₱${minPrice.toLocaleString()}`;
                  }
                }
              }

              return (
                <View key={index} style={styles.priceBreakdownItem}>
                  <View style={styles.priceBreakdownItemLeft}>
                    <Text style={styles.priceBreakdownNumber}>
                      {index + 1}.
                    </Text>
                    <Text style={styles.priceBreakdownName} numberOfLines={1}>
                      {item.place.Name}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.priceBreakdownPrice,
                      numericPrice === 0 && styles.priceBreakdownFree,
                    ]}
                  >
                    {displayPrice}
                  </Text>
                </View>
              );
            })}

            <View style={styles.priceBreakdownDivider} />

            <View style={styles.priceBreakdownItem}>
              <TranslatedText style={styles.priceBreakdownSubtotalLabel}>
                Subtotal
              </TranslatedText>
              <Text style={styles.priceBreakdownSubtotal}>
                ₱
                {(() => {
                  const subtotal = selectedItems.reduce(
                    (sum: number, item: any) => {
                      const priceString = item.place.Details?.Price || "";
                      if (!priceString || /free/i.test(priceString)) return sum;
                      const cleanPrice = priceString.replace(/,/g, "");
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
                  return Math.round(subtotal).toLocaleString();
                })()}
              </Text>
            </View>

            {(() => {
              // Calculate number of days
              let numberOfDays = 1;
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
                    const diffDays =
                      Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
                    numberOfDays = diffDays > 0 ? diffDays : 1;
                  }
                } catch {
                  // Use default
                }
              }

              if (numberOfDays > 1) {
                return (
                  <View style={styles.priceBreakdownItem}>
                    <Text style={styles.priceBreakdownLabel}>
                      × {numberOfDays} days
                    </Text>
                    <Text style={styles.priceBreakdownValue}>
                      ₱{Math.round(totalPrice / numberOfDays).toLocaleString()}
                      /day
                    </Text>
                  </View>
                );
              }
              return null;
            })()}

            <View style={styles.priceBreakdownTotalRow}>
              <TranslatedText style={styles.priceBreakdownTotalLabel}>
                Total
              </TranslatedText>
              <Text style={styles.priceBreakdownTotalValue}>
                ₱{totalPrice.toLocaleString()}
              </Text>
            </View>
          </View>
        )}

        {/* Budget Warning Banner */}
        {(() => {
          const userBudget = tripInfo.budget || 0;
          const shortfall = totalPrice - userBudget;

          console.log("💰 Finalize Trip - Budget Check:", {
            totalPrice,
            userBudget,
            shortfall,
            budgetProvided: tripInfo.budget,
            shouldShowWarning: totalPrice > userBudget && userBudget > 0,
          });

          if (userBudget > 0 && totalPrice > userBudget && shortfall > 0) {
            return (
              <View style={styles.budgetWarningContainer}>
                <Ionicons
                  name="alert-circle-outline"
                  size={20}
                  color="#dc2626"
                />
                <TranslatedText style={styles.budgetWarningText}>
                  {language === "en-PH"
                    ? `Your estimated cost exceeds your budget by ₱${Math.round(
                        shortfall
                      ).toLocaleString()}. Consider adjusting your selections.`
                    : `Ang inyong tinatayang gastos ay lumampas sa inyong badyet ng ₱${Math.round(
                        shortfall
                      ).toLocaleString()}. Isaalang-alang ang pag-adjust ng inyong mga pagpili.`}
                </TranslatedText>
              </View>
            );
          }
          return null;
        })()}

        {tripInfo.transport === "Commute" && (
          <>
            {!savedTripId ? (
              <TouchableOpacity
                style={styles.saveButton}
                onPress={saveItineraryToDatabase}
              >
                <TranslatedText style={styles.saveButtonText}>
                  Save Trip First
                </TranslatedText>
              </TouchableOpacity>
            ) : !routesGenerated ? (
              <TouchableOpacity
                style={[
                  styles.generateButton,
                  isGeneratingRoutes && styles.buttonDisabled,
                ]}
                onPress={handleGenerateRoutes}
                disabled={isGeneratingRoutes}
              >
                <TranslatedText style={styles.generateButtonText}>
                  {isGeneratingRoutes
                    ? "Generating Routes..."
                    : "Generate Commute Routes"}
                </TranslatedText>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.commuteButton}
                onPress={handleViewCommuteRoutes}
              >
                <TranslatedText style={styles.commuteButtonText}>
                  View Commute Routes
                </TranslatedText>
              </TouchableOpacity>
            )}
          </>
        )}

        {(tripInfo.transport !== "Commute" || routesGenerated) && (
          <TouchableOpacity
            style={styles.confirmButton}
            onPress={handleConfirmItinerary}
          >
            <TranslatedText style={styles.confirmButtonText}>
              Confirm Itinerary
            </TranslatedText>
          </TouchableOpacity>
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
  content: {
    padding: 24,
    paddingTop: 16,
  },
  itemCard: {
    flexDirection: "row",
    backgroundColor: "white",
    borderRadius: 16,
    marginBottom: 16,
    padding: 16,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  itemImageContainer: {
    position: "relative",
    marginRight: 16,
  },
  itemImage: {
    width: 80,
    height: 80,
    borderRadius: 12,
  },
  heartContainer: {
    position: "absolute",
    top: 8,
    right: 8,
    backgroundColor: "white",
    borderRadius: 12,
    padding: 4,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  itemDetails: {
    flex: 1,
    justifyContent: "space-between",
  },
  itemName: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1e293b",
    marginBottom: 4,
    fontFamily: "Poppins-Bold",
  },
  ratingContainer: {
    flexDirection: "row",
    marginBottom: 4,
  },
  itemPrice: {
    fontSize: 18,
    fontWeight: "700",
    color: "#51B4EB",
    marginBottom: 8,
    fontFamily: "Poppins-Bold",
  },
  totalContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "white",
    padding: 20,
    borderRadius: 16,
    marginBottom: 24,
    marginTop: 8,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  totalText: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
  },
  totalBreakdown: {
    fontSize: 12,
    color: "#64748b",
    marginTop: 4,
    fontFamily: "Poppins",
  },
  totalPrice: {
    fontSize: 24,
    fontWeight: "800",
    color: "#51B4EB",
    fontFamily: "Poppins-ExtraBold",
  },
  saveButton: {
    backgroundColor: "#10b981",
    paddingVertical: 18,
    paddingHorizontal: 32,
    borderRadius: 16,
    alignItems: "center",
    marginBottom: 16,
    elevation: 3,
    shadowColor: "#10b981",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  saveButtonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
    letterSpacing: 0.5,
  },
  generateButton: {
    backgroundColor: "#f59e0b",
    paddingVertical: 18,
    paddingHorizontal: 32,
    borderRadius: 16,
    alignItems: "center",
    marginBottom: 16,
    elevation: 3,
    shadowColor: "#f59e0b",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  generateButtonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
    letterSpacing: 0.5,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  commuteButton: {
    backgroundColor: "#f8fafc",
    paddingVertical: 18,
    paddingHorizontal: 32,
    borderRadius: 16,
    alignItems: "center",
    marginBottom: 16,
    borderWidth: 2,
    borderColor: "#51B4EB",
  },
  confirmButton: {
    backgroundColor: "#51B4EB",
    paddingVertical: 18,
    paddingHorizontal: 32,
    borderRadius: 16,
    alignItems: "center",
    elevation: 3,
    shadowColor: "#3b82f6",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
    letterSpacing: 0.5,
  },
  commuteButtonText: {
    color: "#51B4EB",
    fontSize: 16,
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
    letterSpacing: 0.5,
  },
  confirmButtonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
    letterSpacing: 0.5,
  },
  scheduleInfo: {
    flexDirection: "column",
    gap: 6,
    marginBottom: 6,
  },
  dayIndicator: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#eff6ff",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 4,
    alignSelf: "flex-start",
  },
  dayText: {
    fontSize: 10,
    color: "#51B4EB",
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
    flexShrink: 1,
  },
  timeIndicator: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f0fdf4",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 4,
  },
  timeText: {
    fontSize: 11,
    color: "#22c55e",
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
  budgetWarningContainer: {
    backgroundColor: "#fef2f2",
    borderLeftWidth: 4,
    borderLeftColor: "#dc2626",
    borderRadius: 12,
    padding: 16,
    marginBottom: 24,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    elevation: 2,
    shadowColor: "#dc2626",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  budgetWarningText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    color: "#991b1b",
    fontFamily: "Poppins",
  },
  breakdownToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 6,
  },
  breakdownToggleText: {
    fontSize: 12,
    color: "#51B4EB",
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
  priceBreakdownContainer: {
    backgroundColor: "white",
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  priceBreakdownHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  priceBreakdownTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
  },
  priceBreakdownItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
  },
  priceBreakdownItemLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: 8,
    marginRight: 12,
  },
  priceBreakdownNumber: {
    fontSize: 14,
    fontWeight: "600",
    color: "#64748b",
    fontFamily: "Poppins-SemiBold",
    minWidth: 20,
  },
  priceBreakdownName: {
    fontSize: 14,
    color: "#334155",
    fontFamily: "Poppins",
    flex: 1,
  },
  priceBreakdownPrice: {
    fontSize: 14,
    fontWeight: "600",
    color: "#51B4EB",
    fontFamily: "Poppins-SemiBold",
  },
  priceBreakdownFree: {
    color: "#22c55e",
  },
  priceBreakdownDivider: {
    height: 1,
    backgroundColor: "#e2e8f0",
    marginVertical: 12,
  },
  priceBreakdownSubtotalLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#64748b",
    fontFamily: "Poppins-SemiBold",
  },
  priceBreakdownSubtotal: {
    fontSize: 16,
    fontWeight: "700",
    color: "#334155",
    fontFamily: "Poppins-Bold",
  },
  priceBreakdownLabel: {
    fontSize: 13,
    color: "#64748b",
    fontFamily: "Poppins",
  },
  priceBreakdownValue: {
    fontSize: 13,
    fontWeight: "600",
    color: "#64748b",
    fontFamily: "Poppins-SemiBold",
  },
  priceBreakdownTotalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 16,
    marginTop: 8,
    borderTopWidth: 2,
    borderTopColor: "#51B4EB",
  },
  priceBreakdownTotalLabel: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
  },
  priceBreakdownTotalValue: {
    fontSize: 20,
    fontWeight: "800",
    color: "#51B4EB",
    fontFamily: "Poppins-ExtraBold",
  },
});

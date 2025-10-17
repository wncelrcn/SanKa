import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { WebView } from "react-native-webview";
import TranslatedText from "../components/TranslatedText";
import { CommuteLocation, fetchCommuteRoutes } from "../lib/aiClient";
import { tripService } from "../lib/database";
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

interface Location {
  name: string;
  type: "start" | "destination";
  coordinates?: {
    latitude: number;
    longitude: number;
  };
}

interface CommuteRoute {
  from: string;
  to: string;
  transportType: string;
  duration: string;
  price: string;
  details: string;
  steps?: string[];
  distance?: string;
  scheduledDeparture?: string; // NEW: From schedule
  scheduledArrival?: string; // NEW: From schedule
  suggestedDepartureTime?: string; // NEW: Calculated based on duration
}

export default function CommuteRoute() {
  const params = useLocalSearchParams();
  const [selectedItems, setSelectedItems] = useState<any[]>([]);
  const [tripInfo, setTripInfo] = useState<TripInfo>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [commuteRoutes, setCommuteRoutes] = useState<CommuteRoute[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [schedule, setSchedule] = useState<any[]>([]); // NEW: Store schedule data
  const [showMap, setShowMap] = useState(true);
  const [userLocation, setUserLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [tripId, setTripId] = useState<string | null>(null);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const { language } = useLanguage();

  const defaultStartLocation = { latitude: 14.4594, longitude: 120.9366 };

  const { width, height } = Dimensions.get("window");

  // Get user's actual current location
  useEffect(() => {
    (async () => {
      try {
        let { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") {
          console.warn(
            "Location permission not granted, using default location"
          );
          setUserLocation(defaultStartLocation);
          return;
        }

        let location = await Location.getCurrentPositionAsync({});
        const coords = {
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
        };
        console.log("✅ Got user location:", coords);
        setUserLocation(coords);
      } catch (error) {
        console.error("Error getting location:", error);
        setUserLocation(defaultStartLocation);
      }
    })();
  }, []);

  useEffect(() => {
    // Parse the parameters
    if (params.tripId) {
      setTripId(params.tripId as string);
    }

    if (params.destination) {
      setTripInfo({ destination: params.destination as string });
    }

    // Parse schedule parameter (from trip detail page)
    if (params.schedule) {
      try {
        const parsedSchedule = JSON.parse(params.schedule as string);
        console.log("📅 Schedule received from params:", parsedSchedule);
        setSchedule(parsedSchedule);
      } catch (e) {
        console.error("Error parsing schedule from params:", e);
      }
    }

    // Legacy support for old parameters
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
  }, [
    params.tripId,
    params.destination,
    params.schedule,
    params.selectedItems,
    params.tripInfo,
  ]);

  // Load saved routes from database when tripId is available
  useEffect(() => {
    if (tripId) {
      loadSavedRoutes();
    }
  }, [tripId]);

  const loadSavedRoutes = async () => {
    if (!tripId) return;

    try {
      setLoading(true);
      setError(null);

      console.log("Loading saved routes for trip:", tripId);

      // Use schedule from state if already loaded from params, otherwise fetch from DB
      let scheduleData: any[] = schedule.length > 0 ? schedule : [];

      if (scheduleData.length === 0) {
        // Fetch trip data to get schedule only if not already in state
        const { data: tripData, error: tripError } =
          await tripService.getTripById(tripId);

        if (tripError) {
          console.error("Error loading trip data:", tripError);
        } else if (tripData) {
          // Parse and store schedule
          let parsedSchedule = tripData.schedule;
          if (parsedSchedule && typeof parsedSchedule === "string") {
            try {
              parsedSchedule = JSON.parse(parsedSchedule);
            } catch (e) {
              console.error("Error parsing schedule:", e);
            }
          }
          if (Array.isArray(parsedSchedule)) {
            console.log("✅ Schedule loaded from DB:", parsedSchedule);
            scheduleData = parsedSchedule;
            setSchedule(parsedSchedule);
          }
        }
      } else {
        console.log("✅ Using schedule from params:", scheduleData);
      }

      const { data, error: fetchError } = await tripService.getRoutes(tripId);

      if (fetchError) {
        console.error("❌ Error loading routes:", fetchError);
        setError(
          "No routes found for this trip. You can generate routes using the button below."
        );
        return;
      }

      if (!data) {
        console.warn("⚠️ No route data exists for this trip");
        setError(
          "No routes have been generated for this trip yet. Click 'Generate Routes' to create them."
        );
        return;
      }

      if (data && data.route_data && data.locations) {
        console.log("✅ Routes loaded successfully:", data);

        // Handle both cases: route_data might be {routes: [...]} or just [...]
        const routes = Array.isArray(data.route_data)
          ? data.route_data
          : data.route_data.routes || [];

        console.log("   Routes count:", routes.length);

        if (routes.length === 0) {
          console.warn("⚠️ Routes array is empty");
          setError(
            "No routes available. Click 'Generate Routes' to create them."
          );

          // Still set locations if available
          if (data.locations && data.locations.length > 0) {
            const locs: Location[] = data.locations.map(
              (loc: any, index: number) => ({
                name: loc.name,
                type: index === 0 ? "start" : "destination",
                coordinates: {
                  latitude: loc.latitude,
                  longitude: loc.longitude,
                },
              })
            );
            setLocations(locs);
          }
          return;
        }

        // Enhance routes with schedule times using the scheduleData we just fetched
        const enhancedRoutes = enhanceRoutesWithScheduleData(
          routes,
          scheduleData
        );
        console.log("✅ Enhanced routes with schedule times:", enhancedRoutes);

        setCommuteRoutes(enhancedRoutes);

        // Convert saved locations to Location format
        const locs: Location[] = data.locations.map(
          (loc: any, index: number) => ({
            name: loc.name,
            type: index === 0 ? "start" : "destination",
            coordinates: {
              latitude: loc.latitude,
              longitude: loc.longitude,
            },
          })
        );
        setLocations(locs);
      } else {
        console.error("❌ Invalid route data structure:", data);
        setError(
          "Invalid route data. Please generate routes using the button below."
        );
      }
    } catch (e: any) {
      console.error("Error loading saved routes:", e);
      setError(e?.message || "Failed to load saved routes");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedItems.length > 0 && userLocation) {
      // Create locations array with starting point and destinations
      const locs: Location[] = [
        {
          name: "Your Location",
          type: "start",
          coordinates: userLocation, // Use actual user location
        },
        ...selectedItems.map((item, index) => {
          // Get coordinates from database first, then fall back to default location
          const placeName = item.place.Name;
          let coords;

          // Check if database has latitude and longitude
          if (item.place.latitude && item.place.longitude) {
            coords = {
              latitude: Number(item.place.latitude),
              longitude: Number(item.place.longitude),
            };
            console.log(`✅ Using DB coords for ${placeName}:`, coords);
          } else {
            // Fallback to default location with a warning
            coords = defaultStartLocation;
            console.warn(
              `⚠️ No coordinates in DB for ${placeName}, using default location`
            );
          }

          return {
            name: placeName,
            type: "destination" as const,
            coordinates: coords,
          };
        }),
      ];
      setLocations(locs);
      generateCommuteRoutes();
    }
  }, [selectedItems.length, userLocation]); // Depend on userLocation too

  // Helper function to parse duration string (e.g., "30 minutes", "1 hour") to minutes
  const parseDurationToMinutes = (durationStr: string): number => {
    const hourMatch = durationStr.match(/(\d+)\s*hour/i);
    const minuteMatch = durationStr.match(/(\d+)\s*min/i);

    let totalMinutes = 0;
    if (hourMatch) totalMinutes += parseInt(hourMatch[1]) * 60;
    if (minuteMatch) totalMinutes += parseInt(minuteMatch[1]);

    return totalMinutes || 30; // Default to 30 minutes if parse fails
  };

  // Helper function to calculate departure time
  const calculateDepartureTime = (
    arrivalTime: string,
    travelDuration: string
  ): string => {
    try {
      // Parse arrival time (e.g., "9:00 AM" from "9:00 AM - 11:00 AM")
      const timeMatch = arrivalTime.match(/(\d+):(\d+)\s*(AM|PM)/i);
      if (!timeMatch) return "";

      let hours = parseInt(timeMatch[1]);
      const minutes = parseInt(timeMatch[2]);
      const period = timeMatch[3].toUpperCase();

      // Convert to 24-hour format
      if (period === "PM" && hours !== 12) hours += 12;
      if (period === "AM" && hours === 12) hours = 0;

      // Calculate departure
      const travelMinutes = parseDurationToMinutes(travelDuration);
      let departureMinutes = hours * 60 + minutes - travelMinutes;

      // Handle negative times (previous day)
      if (departureMinutes < 0) departureMinutes += 24 * 60;

      // Convert back to 12-hour format
      let depHours = Math.floor(departureMinutes / 60);
      const depMins = departureMinutes % 60;
      const depPeriod = depHours >= 12 ? "PM" : "AM";

      if (depHours > 12) depHours -= 12;
      if (depHours === 0) depHours = 12;

      return `${depHours}:${depMins.toString().padStart(2, "0")} ${depPeriod}`;
    } catch (e) {
      console.error("Error calculating departure time:", e);
      return "";
    }
  };

  // Enhance routes with schedule information
  const enhanceRoutesWithScheduleData = (
    routes: CommuteRoute[],
    scheduleData: any[]
  ): CommuteRoute[] => {
    if (!scheduleData || scheduleData.length === 0) {
      console.log("⚠️ No schedule data available for enhancement");
      return routes;
    }

    console.log("🔄 Enhancing routes with schedule data:", scheduleData);

    // Flatten all places from schedule with their times
    const scheduledPlaces: Array<{ name: string; time: string; day: number }> =
      [];
    scheduleData.forEach((day) => {
      day.places?.forEach((place: any) => {
        scheduledPlaces.push({
          name: place.name,
          time: place.suggestedTime || "",
          day: day.day,
        });
      });
    });

    console.log("📍 Scheduled places:", scheduledPlaces);

    // Match routes with schedule times
    return routes.map((route, index) => {
      // Find departure place (from) and arrival place (to) in schedule
      const toPlace = scheduledPlaces.find(
        (p) =>
          p.name.toLowerCase().includes(route.to.toLowerCase()) ||
          route.to.toLowerCase().includes(p.name.toLowerCase())
      );

      if (toPlace && toPlace.time) {
        const suggestedDeparture = calculateDepartureTime(
          toPlace.time,
          route.duration
        );

        console.log(
          `✅ Matched route ${route.from} → ${route.to} with time ${toPlace.time}, leave by: ${suggestedDeparture}`
        );

        return {
          ...route,
          scheduledArrival: toPlace.time,
          suggestedDepartureTime: suggestedDeparture,
        };
      }

      console.log(
        `⚠️ No schedule match for route: ${route.from} → ${route.to}`
      );
      return route;
    });
  };

  // Wrapper function that uses state schedule
  const enhanceRoutesWithSchedule = (
    routes: CommuteRoute[]
  ): CommuteRoute[] => {
    return enhanceRoutesWithScheduleData(routes, schedule);
  };

  const generateCommuteRoutes = useCallback(async () => {
    if (selectedItems.length === 0) return;

    try {
      setLoading(true);
      setError(null);

      // Prepare locations with coordinates for the AI
      const commuteLocations: CommuteLocation[] = locations.map((loc) => ({
        name: loc.name,
        latitude: loc.coordinates?.latitude || 14.4594,
        longitude: loc.coordinates?.longitude || 120.9376,
      }));

      const result = await fetchCommuteRoutes(
        commuteLocations,
        tripInfo.destination || "Your Destination"
      );

      // Enhance routes with schedule times
      const enhancedRoutes = enhanceRoutesWithSchedule(result.routes);
      setCommuteRoutes(enhancedRoutes);
    } catch (e: any) {
      console.error("Error generating commute routes:", e);
      setError(e?.message || "Failed to generate commute routes");
    } finally {
      setLoading(false);
    }
  }, [selectedItems.length, locations, tripInfo.destination, schedule]);

  const handleBackToPrevious = () => {
    router.back();
  };

  const handleRegenerateRoutes = async () => {
    if (!tripId || locations.length === 0) {
      setError("Cannot regenerate routes without trip ID or locations.");
      return;
    }

    setIsRegenerating(true);
    try {
      setError(null);

      // Prepare locations with coordinates for the AI
      const commuteLocations: CommuteLocation[] = locations.map((loc) => ({
        name: loc.name,
        latitude: loc.coordinates?.latitude || 14.4594,
        longitude: loc.coordinates?.longitude || 120.9376,
      }));

      console.log("Regenerating routes for locations:", commuteLocations);

      const result = await fetchCommuteRoutes(
        commuteLocations,
        tripInfo.destination || "Your Destination"
      );

      if (!result.routes || result.routes.length === 0) {
        setError("Failed to generate routes. Please try again.");
        return;
      }

      // Enhance routes with schedule times
      const enhancedRoutes = enhanceRoutesWithSchedule(result.routes);

      // Save the new routes to database
      const { error: saveError } = await tripService.saveRoutes(
        tripId,
        result,
        commuteLocations
      );

      if (saveError) {
        console.error("Error saving regenerated routes:", saveError);
        setError("Failed to save routes. Please try again.");
        return;
      }

      console.log("Routes regenerated and saved successfully");
      setCommuteRoutes(enhancedRoutes);
    } catch (e: any) {
      console.error("Error regenerating routes:", e);
      setError(e?.message || "Failed to regenerate routes");
    } finally {
      setIsRegenerating(false);
    }
  };

  // Generate HTML content for embedded map using OpenStreetMap
  const generateGoogleMapHTML = () => {
    const locationsJson = JSON.stringify(
      locations.map((loc) => ({
        name: loc.name,
        type: loc.type,
        coordinates: loc.coordinates, // Use the coordinates already in the location object
      }))
    );

    const routesJson = JSON.stringify(commuteRoutes);

    // Calculate map center from all locations
    const avgLat =
      locations.reduce(
        (sum, loc) => sum + (loc.coordinates?.latitude || 0),
        0
      ) / locations.length;
    const avgLon =
      locations.reduce(
        (sum, loc) => sum + (loc.coordinates?.longitude || 0),
        0
      ) / locations.length;

    return `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Route Map - ${tripInfo.destination || "Your Trip"}</title>
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
        <style>
            body { 
                margin: 0; 
                padding: 0; 
                font-family: 'Arial', sans-serif;
            }
            #map { 
                height: 100vh; 
                width: 100%; 
            }
            .custom-popup {
                font-family: 'Arial', sans-serif;
                max-width: 200px;
                padding: 8px;
            }
            .location-title {
                font-weight: bold;
                color: #1e293b;
                margin-bottom: 4px;
                font-size: 14px;
            }
            .location-type {
                color: #64748b;
                font-size: 12px;
                margin-bottom: 8px;
            }
            .route-info {
                background: #f8fafc;
                padding: 6px;
                border-radius: 4px;
                border-left: 3px solid #51B4EB;
                margin-top: 4px;
            }
            .transport-type {
                color: #51B4EB;
                font-weight: bold;
                font-size: 13px;
            }
            .route-price {
                color: #059669;
                font-weight: bold;
                font-size: 12px;
            }
        </style>
    </head>
    <body>
        <div id="map"></div>
        <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
        <script>
            console.log('Map script starting...');
            
            const locations = ${locationsJson};
            const routes = ${routesJson};
            
            try {
                // Initialize map centered on average location of all points
                const map = L.map('map').setView([${avgLat}, ${avgLon}], 13);
                console.log('Map initialized at:', [${avgLat}, ${avgLon}]);
                
                // Add OpenStreetMap tiles
                L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                    attribution: '© OpenStreetMap contributors',
                    maxZoom: 19
                }).addTo(map);
                console.log('Tiles added');
                
                const bounds = L.latLngBounds();
                
                // Add markers for each location (simplified - no route paths)
                locations.forEach((location, index) => {
                    console.log('Adding marker for:', location.name);
                    
                    const position = [location.coordinates.latitude, location.coordinates.longitude];
                    
                    // Create simple numbered markers
                    const iconHtml = location.type === 'start' ? 
                        '<div style="background: #51B4EB; color: white; width: 35px; height: 35px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 18px; border: 3px solid white; box-shadow: 0 3px 6px rgba(0,0,0,0.4); font-weight: bold;">🏠</div>' :
                        \`<div style="background: #22c55e; color: white; width: 35px; height: 35px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 16px; border: 3px solid white; box-shadow: 0 3px 6px rgba(0,0,0,0.4); font-weight: bold;">\${index}</div>\`;
                    
                    const customIcon = L.divIcon({
                        html: iconHtml,
                        className: 'custom-marker',
                        iconSize: [35, 35],
                        iconAnchor: [17, 17]
                    });
                    
                    const marker = L.marker(position, { icon: customIcon }).addTo(map);
                    
                    // Simple popup content - just location info
                    const popupContent = \`
                        <div class="custom-popup">
                            <div class="location-title">
                                \${location.type === 'start' ? '🏠 START' : \`Destination \${index}\`}
                            </div>
                            <div style="font-weight: bold; color: #1e293b; margin: 8px 0;">
                                \${location.name}
                            </div>
                            <div class="location-type">
                                \${location.type === 'start' ? 'Your Starting Point' : \`Stop #\${index} on your itinerary\`}
                            </div>
                        </div>
                    \`;
                    
                    marker.bindPopup(popupContent);
                    bounds.extend(position);
                });
                
                console.log('All markers added');
                
                // Fit map to show all markers
                if (locations.length > 0) {
                    map.fitBounds(bounds, { padding: [30, 30] });
                    console.log('Map bounds fitted');
                }
                
                console.log('Map setup complete');
                
            } catch (error) {
                console.error('Error setting up map:', error);
                document.getElementById('map').innerHTML = \`
                    <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; background: #f8fafc; color: #64748b; text-align: center; padding: 20px;">
                        <div style="font-size: 48px; margin-bottom: 16px;">🗺️</div>
                        <div style="font-size: 18px; font-weight: bold; margin-bottom: 8px;">Interactive Map</div>
                        <div style="font-size: 14px; line-height: 1.5;">
                            Your Trip Route<br>
                            \${locations.length} locations • \${routes.length} routes
                        </div>
                    </div>
                \`;
            }
        </script>
    </body>
    </html>`;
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
        <TranslatedText style={styles.title}>Commute Routes</TranslatedText>
        <TranslatedText style={styles.subtitle}>
          Travel between your destinations
        </TranslatedText>
      </View>

      <View style={styles.content}>
        {/* Regenerate Button */}
        {tripId && !loading && !isRegenerating && (
          <TouchableOpacity
            style={styles.regenerateButton}
            onPress={handleRegenerateRoutes}
          >
            <Ionicons name="refresh" size={16} color="white" />
            <TranslatedText style={styles.regenerateButtonText}>
              Regenerate Routes
            </TranslatedText>
          </TouchableOpacity>
        )}

        {/* Toggle between Map and List View */}
        <View style={styles.toggleContainer}>
          <TouchableOpacity
            style={[styles.toggleButton, showMap && styles.activeToggle]}
            onPress={() => setShowMap(true)}
          >
            <Ionicons
              name="map"
              size={16}
              color={showMap ? "white" : "#51B4EB"}
            />
            <TranslatedText
              style={[styles.toggleText, showMap && styles.activeToggleText]}
            >
              Map View
            </TranslatedText>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleButton, !showMap && styles.activeToggle]}
            onPress={() => setShowMap(false)}
          >
            <Ionicons
              name="list"
              size={16}
              color={!showMap ? "white" : "#51B4EB"}
            />
            <TranslatedText
              style={[styles.toggleText, !showMap && styles.activeToggleText]}
            >
              List View
            </TranslatedText>
          </TouchableOpacity>
        </View>

        {showMap ? (
          /* Embedded Google Maps via WebView */
          <View style={styles.mapContainer}>
            <WebView
              style={styles.map}
              source={{ html: generateGoogleMapHTML() }}
              javaScriptEnabled={true}
              domStorageEnabled={true}
              startInLoadingState={true}
              renderLoading={() => (
                <View style={styles.mapLoading}>
                  <ActivityIndicator size="large" color="#51B4EB" />
                  <TranslatedText style={styles.mapLoadingText}>
                    Loading Map...
                  </TranslatedText>
                </View>
              )}
            />

            {/* Map Controls Overlay */}
            <View style={styles.mapControls}>
              <View style={styles.mapLegend}>
                <View style={styles.legendItem}>
                  <View
                    style={[
                      styles.legendMarker,
                      { backgroundColor: "#51B4EB" },
                    ]}
                  >
                    <Text style={styles.legendEmoji}>🏠</Text>
                  </View>
                  <TranslatedText style={styles.legendText}>
                    Start Point
                  </TranslatedText>
                </View>
                <View style={styles.legendItem}>
                  <View
                    style={[
                      styles.legendMarker,
                      { backgroundColor: "#22c55e" },
                    ]}
                  >
                    <Text style={styles.legendEmoji}>1</Text>
                  </View>
                  <TranslatedText style={styles.legendText}>
                    Destinations
                  </TranslatedText>
                </View>
                <View style={styles.legendItem}></View>
                <View style={styles.legendItem}></View>
              </View>
            </View>
          </View>
        ) : (
          /* Timeline List View */
          <View style={styles.locationsContainer}>
            {locations.map((location, index) => (
              <View key={index} style={styles.locationItem}>
                <View style={styles.locationIconContainer}>
                  <Ionicons
                    name={location.type === "start" ? "location" : "flag"}
                    size={16}
                    color={location.type === "start" ? "#51B4EB" : "#22c55e"}
                  />
                </View>
                <TranslatedText style={styles.locationText}>
                  {location.name}
                </TranslatedText>
                {index < locations.length - 1 && (
                  <View style={styles.connectionLine} />
                )}
              </View>
            ))}
          </View>
        )}

        {!userLocation ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#51B4EB" />
            <TranslatedText style={styles.loadingText}>
              Getting your location...
            </TranslatedText>
          </View>
        ) : loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#51B4EB" />
            <TranslatedText style={styles.loadingText}>
              Generating commute routes...
            </TranslatedText>
          </View>
        ) : error ? (
          <View style={styles.errorContainer}>
            <Ionicons
              name="information-circle-outline"
              size={48}
              color="#64748b"
            />
            <TranslatedText style={styles.errorText}>{error}</TranslatedText>
            {tripId && locations.length > 0 ? (
              <TouchableOpacity
                style={[
                  styles.retryButton,
                  isRegenerating && styles.buttonDisabled,
                ]}
                onPress={handleRegenerateRoutes}
                disabled={isRegenerating}
              >
                <Ionicons name="refresh" size={20} color="white" />
                <TranslatedText style={styles.retryButtonText}>
                  {isRegenerating ? "Generating..." : "Generate Routes"}
                </TranslatedText>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.retryButton}
                onPress={() => router.back()}
              >
                <TranslatedText style={styles.retryButtonText}>
                  Go Back
                </TranslatedText>
              </TouchableOpacity>
            )}
          </View>
        ) : commuteRoutes && commuteRoutes.length > 0 ? (
          <View style={styles.routesContainer}>
            {commuteRoutes.map((route, index) => (
              <View key={index} style={styles.routeCard}>
                <View style={styles.routeHeader}>
                  <View style={styles.routePoints}>
                    <TranslatedText style={styles.routeFrom}>
                      {route.from}
                    </TranslatedText>
                    <Ionicons name="arrow-forward" size={14} color="#64748b" />
                    <TranslatedText style={styles.routeTo}>
                      {route.to}
                    </TranslatedText>
                  </View>
                  <View style={styles.routeInfo}>
                    <Text style={styles.routeDuration}>{route.duration}</Text>
                    {route.price && (
                      <Text style={styles.routePrice}>{route.price}</Text>
                    )}
                    {route.distance && (
                      <Text style={styles.routeDistance}>{route.distance}</Text>
                    )}
                  </View>
                </View>

                <View style={styles.transportInfo}>
                  <View style={styles.transportIcon}>
                    <Ionicons
                      name={
                        route.transportType.toLowerCase().includes("jeepney")
                          ? "bus"
                          : route.transportType.toLowerCase().includes("walk")
                          ? "walk"
                          : "car"
                      }
                      size={18}
                      color="#51B4EB"
                    />
                  </View>
                  <View style={styles.transportDetails}>
                    <TranslatedText style={styles.transportType}>
                      {route.transportType}
                    </TranslatedText>
                    <TranslatedText style={styles.routeDetails}>
                      {route.details}
                    </TranslatedText>
                  </View>
                </View>

                {/* Schedule Times Section - NEW */}
                {(route.scheduledArrival || route.suggestedDepartureTime) && (
                  <View style={styles.scheduleTimesContainer}>
                    <View style={styles.scheduleTimesRow}>
                      {route.suggestedDepartureTime && (
                        <View style={styles.scheduleTimeItem}>
                          <Ionicons
                            name="time"
                            size={16}
                            color="#22c55e"
                            style={styles.scheduleIcon}
                          />
                          <View>
                            <TranslatedText style={styles.scheduleLabel}>
                              Leave by
                            </TranslatedText>
                            <Text style={styles.scheduleTime}>
                              {route.suggestedDepartureTime}
                            </Text>
                          </View>
                        </View>
                      )}

                      {route.scheduledArrival && (
                        <View style={styles.scheduleTimeItem}>
                          <Ionicons
                            name="flag"
                            size={16}
                            color="#51B4EB"
                            style={styles.scheduleIcon}
                          />
                          <View>
                            <TranslatedText style={styles.scheduleLabel}>
                              Arrive by
                            </TranslatedText>
                            <Text style={styles.scheduleTime}>
                              {route.scheduledArrival}
                            </Text>
                          </View>
                        </View>
                      )}
                    </View>
                    <View style={styles.divider} />
                  </View>
                )}

                {route.steps && route.steps.length > 0 && (
                  <View style={styles.stepsContainer}>
                    <TranslatedText style={styles.stepsTitle}>
                      Quick Steps:
                    </TranslatedText>
                    {route.steps.slice(0, 3).map((step, stepIndex) => (
                      <View key={stepIndex} style={styles.stepItem}>
                        <View style={styles.stepNumber}>
                          <Text style={styles.stepNumberText}>
                            {stepIndex + 1}
                          </Text>
                        </View>
                        <TranslatedText style={styles.stepText}>
                          {step}
                        </TranslatedText>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            ))}

            {commuteRoutes.length === 0 && !loading && (
              <View style={styles.emptyContainer}>
                <Ionicons name="map-outline" size={48} color="#94a3b8" />
                <TranslatedText style={styles.emptyText}>
                  No routes available yet. Try generating routes.
                </TranslatedText>
                <TouchableOpacity
                  style={styles.generateButton}
                  onPress={generateCommuteRoutes}
                >
                  <TranslatedText style={styles.generateButtonText}>
                    Generate Routes
                  </TranslatedText>
                </TouchableOpacity>
              </View>
            )}
          </View>
        ) : (
          <View style={styles.errorContainer}>
            <TranslatedText style={styles.errorText}>
              No routes available
            </TranslatedText>
            <TouchableOpacity
              style={styles.retryButton}
              onPress={loadSavedRoutes}
            >
              <TranslatedText style={styles.retryButtonText}>
                Reload Routes
              </TranslatedText>
            </TouchableOpacity>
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
    paddingBottom: 20,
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
    fontSize: 28,
    fontWeight: "800",
    color: "#1e293b",
    fontFamily: "Poppins-ExtraBold",
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 16,
    color: "#64748b",
    fontFamily: "Poppins",
  },
  content: {
    padding: 24,
    paddingTop: 16,
  },
  regenerateButton: {
    backgroundColor: "#f59e0b",
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
    elevation: 2,
    shadowColor: "#f59e0b",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  regenerateButtonText: {
    color: "white",
    fontSize: 14,
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
    marginLeft: 8,
  },
  locationsContainer: {
    backgroundColor: "white",
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  locationItem: {
    flexDirection: "row",
    alignItems: "center",
    position: "relative",
    paddingVertical: 8,
  },
  locationIconContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#f1f5f9",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  locationText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
    flex: 1,
    flexWrap: "wrap",
  },
  connectionLine: {
    position: "absolute",
    left: 15,
    top: 40,
    width: 2,
    height: 20,
    backgroundColor: "#e2e8f0",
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
    backgroundColor: "#f8fafc",
    padding: 32,
    borderRadius: 16,
    marginBottom: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#e2e8f0",
  },
  errorText: {
    color: "#64748b",
    fontSize: 15,
    fontFamily: "Poppins",
    lineHeight: 22,
    textAlign: "center",
    marginTop: 16,
    marginBottom: 8,
  },
  retryButton: {
    backgroundColor: "#51B4EB",
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignSelf: "center",
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  retryButtonText: {
    color: "white",
    fontWeight: "600",
    fontSize: 14,
    fontFamily: "Poppins-SemiBold",
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  routesContainer: {
    gap: 16,
  },
  routeCard: {
    backgroundColor: "white",
    borderRadius: 16,
    padding: 20,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    marginBottom: 16,
  },
  routeHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
  },
  routePoints: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginRight: 12,
    flexWrap: "wrap",
  },
  routeFrom: {
    fontSize: 13,
    fontWeight: "600",
    color: "#51B4EB",
    fontFamily: "Poppins-SemiBold",
    marginRight: 6,
    flexShrink: 1,
  },
  routeTo: {
    fontSize: 13,
    fontWeight: "600",
    color: "#22c55e",
    fontFamily: "Poppins-SemiBold",
    marginLeft: 6,
    flexShrink: 1,
  },
  routeDuration: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    backgroundColor: "#f1f5f9",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  routeInfo: {
    alignItems: "flex-end",
    gap: 4,
  },
  routePrice: {
    fontSize: 12,
    fontWeight: "600",
    color: "#059669",
    fontFamily: "Poppins-SemiBold",
    backgroundColor: "#ecfdf5",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  routeDistance: {
    fontSize: 11,
    fontWeight: "600",
    color: "#6366f1",
    fontFamily: "Poppins-SemiBold",
    backgroundColor: "#eef2ff",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  transportInfo: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  transportIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#eff6ff",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  transportDetails: {
    flex: 1,
  },
  transportType: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    marginBottom: 2,
  },
  routeDetails: {
    fontSize: 13,
    color: "#64748b",
    fontFamily: "Poppins",
    lineHeight: 18,
  },
  stepsContainer: {
    borderTopWidth: 1,
    borderTopColor: "#f1f5f9",
    paddingTop: 16,
  },
  stepsTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    marginBottom: 8,
  },
  stepItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 6,
  },
  stepNumber: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#51B4EB",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 10,
    marginTop: 1,
  },
  stepNumberText: {
    color: "white",
    fontSize: 11,
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
  },
  stepText: {
    fontSize: 13,
    color: "#475569",
    fontFamily: "Poppins",
    lineHeight: 18,
    flex: 1,
    flexWrap: "wrap",
  },
  emptyContainer: {
    alignItems: "center",
    padding: 32,
    marginTop: 20,
  },
  emptyText: {
    color: "#94a3b8",
    fontSize: 16,
    textAlign: "center",
    marginVertical: 16,
    fontFamily: "Poppins",
  },
  generateButton: {
    backgroundColor: "#51B4EB",
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
    marginTop: 8,
  },
  generateButtonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
  },
  // New Map-related styles
  toggleContainer: {
    flexDirection: "row",
    backgroundColor: "#f1f5f9",
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
  },
  toggleButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    gap: 6,
  },
  activeToggle: {
    backgroundColor: "#51B4EB",
  },
  toggleText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#51B4EB",
    fontFamily: "Poppins-SemiBold",
  },
  activeToggleText: {
    color: "white",
  },
  mapContainer: {
    height: 300,
    borderRadius: 16,
    overflow: "hidden",
    marginBottom: 20,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  map: {
    flex: 1,
  },
  markerContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  startMarker: {
    backgroundColor: "#51B4EB",
  },
  destinationMarker: {
    backgroundColor: "#22c55e",
  },
  mapLegend: {
    position: "absolute",
    top: 10,
    right: 10,
    backgroundColor: "white",
    borderRadius: 8,
    padding: 8,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
  },
  legendMarker: {
    width: 16,
    height: 16,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 6,
  },
  legendText: {
    fontSize: 11,
    color: "#64748b",
    fontFamily: "Poppins",
  },
  routeLine: {
    width: 16,
    height: 2,
    backgroundColor: "#51B4EB",
    marginRight: 6,
  },
  // Route visualization styles
  routeVisualization: {
    flex: 1,
    padding: 16,
  },
  routeStep: {
    marginBottom: 8,
  },
  markerRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  locationInfo: {
    flex: 1,
    marginLeft: 12,
  },
  locationName: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
  },
  locationType: {
    fontSize: 12,
    color: "#64748b",
    fontFamily: "Poppins",
  },
  routeConnection: {
    alignItems: "center",
    paddingVertical: 8,
    marginLeft: 16,
  },
  routeDirection: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  routeStepText: {
    fontSize: 12,
    color: "#51B4EB",
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
  // WebView Map styles
  webMap: {
    flex: 1,
  },
  mapLoading: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f8fafc",
  },
  mapLoadingText: {
    marginTop: 12,
    fontSize: 14,
    color: "#64748b",
    fontFamily: "Poppins",
  },
  mapControls: {
    position: "absolute",
    top: 10,
    right: 10,
  },
  legendEmoji: {
    fontSize: 10,
  },
  // Schedule Times Styles - NEW
  divider: {
    height: 1,
    backgroundColor: "#e5e7eb",
    marginVertical: 8,
  },
  scheduleTimesContainer: {
    marginTop: 12,
  },
  scheduleTimesRow: {
    flexDirection: "row",
    gap: 16,
    paddingVertical: 8,
  },
  scheduleTimeItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  scheduleIcon: {
    marginRight: 2,
  },
  scheduleLabel: {
    fontSize: 11,
    color: "#94a3b8",
    fontFamily: "Poppins",
  },
  scheduleTime: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
  },
});

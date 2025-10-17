import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import TranslatedText from "../components/TranslatedText";
import { placeService, tripService } from "../lib/database";
import { useLanguage } from "../lib/LanguageContext";
import { storageService } from "../lib/storage";

interface Trip {
  id: string;
  destination: string;
  days_hours: string;
  selected_items: any[];
  total_cost?: number;
  created_at: string;
  rating?: number;
  trip_info?: any;
}

export default function History() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { language } = useLanguage();

  useEffect(() => {
    loadTripHistory();
  }, []);

  const loadTripHistory = async () => {
    try {
      const userId = await storageService.getUserId();
      if (!userId) {
        console.error("No user ID found");
        return;
      }

      // Get completed trips (current_trip = false)
      const { data, error } = await tripService.getCompletedTripsByUser(userId);

      if (error) {
        console.error("Error loading trip history:", error);
        return;
      }

      if (data) {
        setTrips(data);
      }
    } catch (error) {
      console.error("Error loading trip history:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadTripHistory();
  };

  // Helper function to get image URL from Supabase Storage
  const getImageUrl = (imageName: string) => {
    if (!imageName) return "";
    const supabaseUrl =
      Constants.expoConfig?.extra?.supabaseUrl || process.env.SUPABASE_URL;
    return `${supabaseUrl}/storage/v1/object/public/places-images/${imageName}`;
  };

  const handleViewPlace = async (placeId: string) => {
    try {
      // Fetch the full place data from the database
      const { data: place, error } = await placeService.getPlaceById(placeId);

      if (error || !place) {
        console.error("Error fetching place:", error);
        return;
      }

      router.push({
        pathname: "/place-viewer",
        params: { placeData: JSON.stringify(place) },
      });
    } catch (error) {
      console.error("Error viewing place:", error);
    }
  };

  const handleRateTrip = (trip: Trip) => {
    router.push({
      pathname: "/rate",
      params: {
        tripId: trip.id,
        fromHistory: "true",
        currentRating: trip.rating?.toString() || "0",
        location: trip.destination,
        duration: trip.days_hours,
      },
    });
  };

  const handleViewTripDetails = (tripId: string) => {
    router.push({
      pathname: "/itinerary-detail/[id]",
      params: { id: tripId },
    });
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const renderRatingStars = (rating?: number) => {
    if (!rating || rating === 0) {
      return (
        <View style={styles.noRatingContainer}>
          <Ionicons name="star-outline" size={16} color="#94a3b8" />
          <TranslatedText style={styles.noRatingText}>
            Not yet rated
          </TranslatedText>
        </View>
      );
    }

    return (
      <View style={styles.ratingContainer}>
        {[1, 2, 3, 4, 5].map((star) => (
          <Ionicons
            key={star}
            name={star <= rating ? "star" : "star-outline"}
            size={16}
            color={star <= rating ? "#fbbf24" : "#cbd5e1"}
          />
        ))}
        <Text style={styles.ratingText}>{rating.toFixed(1)}</Text>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.mainContainer}>
        {/* Back Button */}
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.push("/chatbot")}
          activeOpacity={0.7}
        >
          <Ionicons name="arrow-back" size={24} color="#51B4EB" />
        </TouchableOpacity>

        {/* Loading State - Full Screen */}
        <View style={styles.loadingState}>
          <ActivityIndicator size="large" color="#51B4EB" />
          <TranslatedText style={styles.loadingStateText}>
            Loading your trip history...
          </TranslatedText>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.mainContainer}>
      {/* Back Button */}
      <TouchableOpacity
        style={styles.backButton}
        onPress={() => router.push("/chatbot")}
        activeOpacity={0.7}
      >
        <Ionicons name="arrow-back" size={24} color="#51B4EB" />
      </TouchableOpacity>
      <ScrollView
        style={styles.scrollView}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <View style={styles.headerContainer}>
          <Image
            source={require("../assets/sansan/sansan-history.png")}
            style={{ width: 120, height: 120, marginBottom: 8 }}
            resizeMode="contain"
          />
          <TranslatedText style={styles.title}>Trip History</TranslatedText>
          <TranslatedText style={styles.subtitle}>
            {language === "en-PH"
              ? `${trips.length} completed ${
                  trips.length === 1 ? "trip" : "trips"
                }`
              : `${trips.length} ${
                  trips.length === 1
                    ? "nakompletong biyahe"
                    : "mga nakompletong biyahe"
                }`}
          </TranslatedText>
        </View>

        {trips.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="time-outline" size={64} color="#cbd5e1" />
            <TranslatedText style={styles.emptyText}>
              No trip history yet
            </TranslatedText>
            <TranslatedText style={styles.emptySubtext}>
              Start exploring to build your travel memories!
            </TranslatedText>
          </View>
        ) : (
          trips.map((trip, index) => {
            const isLastItem = index === trips.length - 1;

            return (
              <View
                key={trip.id}
                style={[styles.tripCard, isLastItem && styles.lastTripCard]}
              >
                {/* Trip Header */}
                <View style={styles.tripHeader}>
                  <View style={styles.tripHeaderLeft}>
                    <View style={styles.destinationRow}>
                      <Ionicons name="location" size={20} color="#51B4EB" />
                      <Text style={styles.destination} numberOfLines={1}>
                        {trip.destination}
                      </Text>
                    </View>
                    <Text style={styles.tripDate}>
                      {formatDate(trip.created_at)}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.detailsButton}
                    onPress={() => handleViewTripDetails(trip.id)}
                  >
                    <Ionicons
                      name="chevron-forward"
                      size={20}
                      color="#64748b"
                    />
                  </TouchableOpacity>
                </View>

                {/* Rating */}
                <View style={styles.ratingSection}>
                  {renderRatingStars(trip.rating)}
                </View>

                {/* Places Grid */}
                <View style={styles.placesSection}>
                  <TranslatedText style={styles.sectionTitle}>
                    Places Visited
                  </TranslatedText>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.placesScroll}
                  >
                    {trip.selected_items?.map((item, index) => (
                      <TouchableOpacity
                        key={index}
                        style={styles.placeCard}
                        onPress={() => handleViewPlace(item.id)}
                      >
                        {item.image ? (
                          <Image
                            source={{ uri: getImageUrl(item.image) }}
                            style={styles.placeImage}
                          />
                        ) : (
                          <View style={styles.placeholderImage}>
                            <Ionicons
                              name="image-outline"
                              size={24}
                              color="#cbd5e1"
                            />
                          </View>
                        )}
                        <View style={styles.placeInfo}>
                          <Text style={styles.placeName} numberOfLines={2}>
                            {item.name}
                          </Text>
                          <Text style={styles.placePrice}>{item.price}</Text>
                        </View>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>

                {/* Trip Info */}
                <View style={styles.tripInfoSection}>
                  <View style={styles.infoItem}>
                    <Ionicons name="time-outline" size={16} color="#64748b" />
                    <Text style={styles.infoText}>{trip.days_hours}</Text>
                  </View>
                  <View style={styles.infoItem}>
                    <Ionicons name="cash-outline" size={16} color="#64748b" />
                    <Text style={styles.infoText}>
                      ₱{(trip.total_cost || 0).toLocaleString()}
                    </Text>
                  </View>
                  <View style={styles.infoItem}>
                    <Ionicons
                      name="location-outline"
                      size={16}
                      color="#64748b"
                    />
                    <Text style={styles.infoText}>
                      {trip.selected_items?.length || 0}{" "}
                      {language === "en-PH" ? "places" : "lugar"}
                    </Text>
                  </View>
                </View>

                {/* Rate Trip Button */}
                <TouchableOpacity
                  style={[
                    styles.rateButton,
                    trip.rating && trip.rating > 0
                      ? styles.rateButtonRated
                      : null,
                  ]}
                  onPress={() => handleRateTrip(trip)}
                >
                  <Ionicons
                    name={
                      trip.rating && trip.rating > 0 ? "star" : "star-outline"
                    }
                    size={18}
                    color={trip.rating && trip.rating > 0 ? "#fbbf24" : "white"}
                  />
                  <TranslatedText
                    style={[
                      styles.rateButtonText,
                      trip.rating && trip.rating > 0
                        ? styles.rateButtonTextRated
                        : null,
                    ]}
                  >
                    {trip.rating && trip.rating > 0
                      ? language === "en-PH"
                        ? "Update Rating"
                        : "I-update ang Rating"
                      : language === "en-PH"
                      ? "Rate This Trip"
                      : "I-rate ang Biyahe"}
                  </TranslatedText>
                </TouchableOpacity>
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  mainContainer: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  scrollView: {
    flex: 1,
    paddingTop: 80,
  },
  headerContainer: {
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 30,
    backgroundColor: "#f8fafc",
  },
  headerIcon: {
    width: 25,
    height: 25,
    marginTop: 8,
    marginBottom: 8,
    tintColor: "#51B4EB",
  },
  title: {
    fontSize: 36,
    fontWeight: "700",
    color: "black",
    fontFamily: "Poppins-Bold",
    textAlign: "center",
  },
  subtitle: {
    fontSize: 16,
    color: "#64748b",
    fontFamily: "Poppins",
    textAlign: "center",
    marginTop: 4,
  },
  tripCard: {
    marginHorizontal: 20,
    marginVertical: 10,
    backgroundColor: "white",
    borderRadius: 15,
    padding: 15,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  tripHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 15,
  },
  routeIcon: {
    width: 30,
    height: 30,
    marginRight: 10,
    tintColor: "#4dabf7",
  },
  tripTitle: {
    fontSize: 22,
    fontWeight: "600",
    color: "black",
    fontFamily: "Poppins-SemiBold",
  },
  tripDuration: {
    fontSize: 16,
    color: "#6c757d",
    fontFamily: "Poppins",
  },
  imagesContainer: {
    flexDirection: "row",
    marginBottom: 15,
  },
  tripImage: {
    width: 200,
    height: 150,
    borderRadius: 10,
    marginRight: 10,
  },
  buttonContainer: {
    flexDirection: "row",
    marginTop: 5,
  },
  rateButton: {
    backgroundColor: "#4dabf7",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 20,
    width: "100%",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  rateButtonText: {
    color: "white",
    fontSize: 14,
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
  viewButton: {
    backgroundColor: "white",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 20,
    width: "48%",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: "#4dabf7",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
    marginRight: 10,
  },
  viewButtonText: {
    color: "#4dabf7",
    fontSize: 14,
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
  lastTripCard: {
    marginBottom: 20,
  },
  loadingState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  loadingStateText: {
    marginTop: 16,
    fontSize: 16,
    color: "#64748b",
    fontFamily: "Poppins",
    textAlign: "center",
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 40,
    marginTop: 100,
  },
  emptyText: {
    fontSize: 20,
    fontWeight: "600",
    color: "#6c757d",
    marginBottom: 10,
    fontFamily: "Poppins-SemiBold",
  },
  emptySubtext: {
    fontSize: 16,
    color: "#adb5bd",
    textAlign: "center",
    fontFamily: "Poppins",
  },
  placeDetails: {
    marginVertical: 10,
  },
  placeCategory: {
    fontSize: 14,
    color: "#4dabf7",
    fontWeight: "600",
    marginBottom: 5,
    fontFamily: "Poppins-SemiBold",
  },
  placeAddress: {
    fontSize: 14,
    color: "#6c757d",
    marginBottom: 5,
    fontFamily: "Poppins",
  },
  placePriceRange: {
    fontSize: 14,
    color: "#28a745",
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
  tripHeaderLeft: {
    flex: 1,
  },
  destinationRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
  },
  destination: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    marginLeft: 8,
    flex: 1,
  },
  tripDate: {
    fontSize: 14,
    color: "#64748b",
    fontFamily: "Poppins",
    marginLeft: 28,
  },
  detailsButton: {
    padding: 4,
  },
  ratingSection: {
    marginBottom: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  ratingContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  ratingText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    marginLeft: 8,
  },
  noRatingContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  noRatingText: {
    fontSize: 14,
    color: "#94a3b8",
    fontFamily: "Poppins",
    marginLeft: 8,
    fontStyle: "italic",
  },
  placesSection: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#64748b",
    fontFamily: "Poppins-Bold",
    marginBottom: 12,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  placesScroll: {
    marginHorizontal: -4,
  },
  placeCard: {
    width: 140,
    marginHorizontal: 4,
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    overflow: "hidden",
  },
  placeImage: {
    width: "100%",
    height: 100,
    backgroundColor: "#e2e8f0",
  },
  placeholderImage: {
    width: "100%",
    height: 100,
    backgroundColor: "#e2e8f0",
    justifyContent: "center",
    alignItems: "center",
  },
  placeInfo: {
    padding: 8,
  },
  placeName: {
    fontSize: 12,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins",
    marginBottom: 4,
    height: 32,
  },
  placePrice: {
    fontSize: 12,
    fontWeight: "700",
    color: "#51B4EB",
    fontFamily: "Poppins-Bold",
  },
  tripInfoSection: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
  },
  infoItem: {
    flexDirection: "row",
    alignItems: "center",
  },
  infoText: {
    fontSize: 14,
    color: "#64748b",
    fontFamily: "Poppins",
    marginLeft: 6,
  },
  rateButtonRated: {
    backgroundColor: "#f8fafc",
    borderWidth: 2,
    borderColor: "#fbbf24",
  },
  rateButtonTextRated: {
    color: "#1e293b",
  },
  backButton: {
    position: "absolute",
    top: 60,
    left: 20,
    zIndex: 1001,
    backgroundColor: "white",
    padding: 12,
    borderRadius: 12,
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    width: 48,
    height: 48,
    justifyContent: "center",
    alignItems: "center",
  },
});

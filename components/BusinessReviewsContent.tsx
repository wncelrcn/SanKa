import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Dimensions,
} from "react-native";
import { useState, useEffect, useCallback } from "react";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../lib/supabase";
import { storageService } from "../lib/storage";
import TranslatedText from "../components/TranslatedText";
import Constants from "expo-constants";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

export default function BusinessReviewsContent() {
  const [places, setPlaces] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [placeImages, setPlaceImages] = useState<{ [key: string]: string }>({});
  const [recentReviews, setRecentReviews] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState({
    totalReviews: 0,
    averageRating: 0,
    positiveReviews: 0,
    responseRate: 0,
  });

  // Initial load
  useEffect(() => {
    fetchPlaces();
    fetchRecentReviews();
    fetchAnalytics();
  }, []);

  const fetchPlaces = async () => {
    try {
      const userId = await storageService.getUserId();
      if (!userId) {
        console.error("User not found");
        return;
      }

      const { data, error } = await supabase
        .from("places")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });

      if (error) throw error;
      setPlaces(data || []);

      // Fetch images for each place from places_images table
      if (data && data.length > 0) {
        const placeIds = data.map((place) => place.id);
        const { data: images, error: imagesError } = await supabase
          .from("places_images")
          .select("*")
          .in("place_id", placeIds)
          .eq("is_primary", true);

        if (imagesError) {
          console.error("Error fetching images:", imagesError);
        } else if (images) {
          // Create a map of place_id to image filename
          const imageMap: { [key: string]: string } = {};
          images.forEach((img) => {
            imageMap[img.place_id] = img.filename;
          });
          setPlaceImages(imageMap);
        }
      }
    } catch (error) {
      console.error("Error fetching places:", error);
      setPlaces([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchRecentReviews = async () => {
    try {
      const userId = await storageService.getUserId();
      if (!userId) return;

      // Mock recent reviews data - replace with actual Supabase query when reviews table is available
      const mockReviews = [
        {
          id: 1,
          reviewer_name: "Maria Santos",
          rating: 5,
          comment:
            "Amazing place! The view was spectacular and the service was excellent. Highly recommended for families!",
          date: "2025-10-08",
          place_name: "Mountain View Lodge",
        },
        {
          id: 2,
          reviewer_name: "John Cruz",
          rating: 4,
          comment:
            "Great location and clean facilities. The staff was very friendly and helpful throughout our stay.",
          date: "2024-10-13",
          place_name: "Mountain View Lodge",
        },
        {
          id: 3,
          reviewer_name: "Lisa Garcia",
          rating: 5,
          comment:
            "Perfect getaway spot! Beautiful scenery and peaceful atmosphere. Will definitely come back.",
          date: "2024-10-17",
          place_name: "Mountain View Lodge",
        },
      ];

      setRecentReviews(mockReviews);
    } catch (error) {
      console.error("Error fetching recent reviews:", error);
    }
  };

  const fetchAnalytics = async () => {
    try {
      const userId = await storageService.getUserId();
      if (!userId) return;

      // Mock analytics data - replace with actual calculations from reviews table
      const mockAnalytics = {
        totalReviews: 47,
        averageRating: 4.6,
        positiveReviews: 89, // percentage
        responseRate: 78, // percentage
      };

      setAnalytics(mockAnalytics);
    } catch (error) {
      console.error("Error fetching analytics:", error);
    }
  };

  const getImageSource = (placeId: string) => {
    const filename = placeImages[placeId];
    if (!filename) {
      return require("../assets/images/icon.png");
    }

    const supabaseUrl =
      Constants.expoConfig?.extra?.supabaseUrl || process.env.SUPABASE_URL;
    const imageUrl = `${supabaseUrl}/storage/v1/object/public/places-images/${filename}`;
    return { uri: imageUrl };
  };

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <Ionicons name="star-outline" size={64} color="#94a3b8" />
      <TranslatedText style={styles.emptyStateTitle}>
        No Reviews Yet
      </TranslatedText>
      <TranslatedText style={styles.emptyStateText}>
        Reviews from your customers will appear here.
      </TranslatedText>
    </View>
  );

  const renderPlaceCard = (place: any) => (
    <TouchableOpacity
      key={place.id}
      style={styles.placeCard}
      onPress={() =>
        router.push({
          pathname: "/business-reviews-viewer",
          params: {
            placeId: place.id,
            placeName: place.name,
            placeLocation: place.location,
            placeImage: placeImages[place.id] || "",
          },
        })
      }
    >
      <Image source={getImageSource(place.id)} style={styles.placeImage} />
      <View style={styles.placeContent}>
        <Text style={styles.placeName}>{place.name}</Text>
        <TranslatedText style={styles.placeLocation}>
          {place.location}
        </TranslatedText>
        <View style={styles.ratingContainer}>
          <View style={styles.starsRow}>
            {[1, 2, 3, 4, 5].map((star) => (
              <Ionicons
                key={star}
                name={star <= 4 ? "star" : "star-outline"}
                size={20}
                color="#FFD700"
              />
            ))}
          </View>
          <Text style={styles.ratingText}>4.0</Text>
        </View>
      </View>
    </TouchableOpacity>
  );

  if (loading) {
    return (
      <View style={styles.centered}>
        <TranslatedText>Loading...</TranslatedText>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>
            <TranslatedText>Reviews</TranslatedText>
          </Text>
          <Text style={styles.subtitle}>
            <TranslatedText>
              Manage your business locations and reviews
            </TranslatedText>
          </Text>
        </View>

        {/* Analytics Section */}
        <View style={styles.analyticsContainer}>
          <Text style={styles.sectionTitle}>
            <TranslatedText>Review Analytics</TranslatedText>
          </Text>
          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <View style={styles.statIconContainer}>
                <Ionicons name="star" size={24} color="#FFD700" />
              </View>
              <Text style={styles.statValue}>
                {analytics.averageRating.toFixed(1)}
              </Text>
              <TranslatedText style={styles.statLabel}>
                Average Rating
              </TranslatedText>
            </View>

            <View style={styles.statCard}>
              <View style={styles.statIconContainer}>
                <Ionicons name="chatbubble" size={24} color="#51B4EB" />
              </View>
              <Text style={styles.statValue}>{analytics.totalReviews}</Text>
              <TranslatedText style={styles.statLabel}>
                Total Reviews
              </TranslatedText>
            </View>

            <View style={styles.statCard}>
              <View style={styles.statIconContainer}>
                <Ionicons name="thumbs-up" size={24} color="#10b981" />
              </View>
              <Text style={styles.statValue}>{analytics.positiveReviews}%</Text>
              <TranslatedText style={styles.statLabel}>Positive</TranslatedText>
            </View>
          </View>
        </View>

        {/* Recent Reviews Section */}
        <View style={styles.recentReviewsContainer}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              <TranslatedText>Recent Reviews</TranslatedText>
            </Text>
            <TouchableOpacity style={styles.viewAllButton}>
              <Text style={styles.viewAllText}>View All</Text>
              <Ionicons name="chevron-forward" size={16} color="#51B4EB" />
            </TouchableOpacity>
          </View>

          {recentReviews.slice(0, 3).map((review) => (
            <View key={review.id} style={styles.reviewCard}>
              <View style={styles.reviewHeader}>
                <View style={styles.reviewerInfo}>
                  <TranslatedText style={styles.reviewerName}>
                    {review.reviewer_name}
                  </TranslatedText>
                  <Text style={styles.placeName2}>{review.place_name}</Text>
                </View>
                <View style={styles.reviewRating}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Ionicons
                      key={star}
                      name={star <= review.rating ? "star" : "star-outline"}
                      size={16}
                      color="#FFD700"
                    />
                  ))}
                </View>
              </View>
              <TranslatedText style={styles.reviewComment} numberOfLines={2}>
                {review.comment}
              </TranslatedText>
              <Text style={styles.reviewDate}>{review.date}</Text>
            </View>
          ))}
        </View>

        {/* Your Places Section */}
        <View style={styles.placesSection}>
          <Text style={styles.sectionTitle}>
            <TranslatedText>Your Places</TranslatedText>
          </Text>
          {places.length === 0
            ? renderEmptyState()
            : places.map(renderPlaceCard)}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8f9fa",
  },
  scrollContent: {
    flexGrow: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingVertical: 20,
  },
  title: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 16,
    color: "#64748b",
    fontFamily: "Outfit-Regular",
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 80,
  },
  emptyStateTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#374151",
    marginTop: 16,
    marginBottom: 8,
    fontFamily: "Outfit-Bold",
  },
  emptyStateText: {
    fontSize: 16,
    color: "#6b7280",
    textAlign: "center",
    lineHeight: 24,
    fontFamily: "Outfit-Regular",
  },
  placeCard: {
    backgroundColor: "#fff",
    marginBottom: 16,
    borderRadius: 12,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
    flexDirection: "row",
    alignItems: "center",
  },
  placeImage: {
    width: 80,
    height: 80,
    borderRadius: 8,
    marginRight: 16,
  },
  placeContent: {
    flex: 1,
  },
  placeName: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#1e293b",
    fontFamily: "Outfit-Bold",
    marginBottom: 4,
  },
  placeLocation: {
    fontSize: 14,
    color: "#64748b",
    fontFamily: "Outfit-Regular",
    marginBottom: 8,
  },
  ratingContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  starsRow: {
    flexDirection: "row",
    marginRight: 8,
  },
  ratingText: {
    fontSize: 14,
    color: "#64748b",
    fontFamily: "Outfit-Regular",
  },

  // Analytics styles
  analyticsContainer: {
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#1e293b",
    fontFamily: "Outfit-Bold",
    marginBottom: 16,
  },
  statsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  statIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#f8fafc",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 8,
  },
  statValue: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#1e293b",
    fontFamily: "Outfit-Bold",
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    color: "#64748b",
    fontFamily: "Outfit-Regular",
    textAlign: "center",
  },

  // Recent Reviews styles
  recentReviewsContainer: {
    paddingHorizontal: 20,
    marginBottom: 10,
    marginTop: 20,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  viewAllButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f1f9ff",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  viewAllText: {
    fontSize: 14,
    color: "#51B4EB",
    fontFamily: "Outfit-Medium",
    marginRight: 4,
  },
  reviewCard: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  reviewHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  reviewerInfo: {
    flex: 1,
  },
  reviewerName: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#1e293b",
    fontFamily: "Outfit-Bold",
    marginBottom: 2,
  },
  placeName2: {
    fontSize: 12,
    color: "#94a3b8",
    fontFamily: "Outfit-Regular",
  },
  reviewRating: {
    flexDirection: "row",
  },
  reviewComment: {
    fontSize: 14,
    color: "#64748b",
    fontFamily: "Outfit-Regular",
    lineHeight: 20,
    marginBottom: 8,
  },
  reviewDate: {
    fontSize: 12,
    color: "#94a3b8",
    fontFamily: "Outfit-Regular",
  },
  placesSection: {
    paddingHorizontal: 20,
    marginBottom: 40,
    marginTop: 20,
  },
});

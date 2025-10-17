import React, { useState, useEffect } from "react";
import {
  Text,
  View,
  StyleSheet,
  Image,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Alert,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { tripService } from "../lib/database";
import Constants from "expo-constants";
import TranslatedText from "../components/TranslatedText";
import { useLanguage } from "../lib/LanguageContext";

interface PlaceItem {
  id: string;
  name: string;
  image: string;
  price: string;
}

export default function RateScreen() {
  const params = useLocalSearchParams();
  const {
    location,
    place,
    address,
    duration,
    tripId,
    fromHistory,
    currentRating,
  } = params;

  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [placeImages, setPlaceImages] = useState<string[]>([]);
  const [tripData, setTripData] = useState<any>(null);
  const [comment, setComment] = useState("");
  const { language } = useLanguage();

  // Store ratings for each place
  const [ratings, setRatings] = useState<Record<string, number>>({});

  useEffect(() => {
    if (tripId && fromHistory === "true") {
      fetchTripData();
    }

    // Initialize rating if coming from history
    if (currentRating && parseInt(currentRating as string) > 0) {
      setRatings({ trip: parseInt(currentRating as string) });
    }
  }, [tripId, fromHistory, currentRating]);

  const fetchTripData = async () => {
    try {
      const { data, error } = await tripService.getTripById(tripId as string);

      if (error || !data) {
        console.error("Error fetching trip data:", error);
        return;
      }

      setTripData(data);

      // Extract place images from selected_items
      const images =
        data.selected_items
          ?.map((item: PlaceItem) => item.image)
          .filter(Boolean) || [];
      setPlaceImages(images);
    } catch (error) {
      console.error("Error fetching trip data:", error);
    }
  };

  // Helper function to get image URL from Supabase Storage
  const getImageUrl = (imageName: string) => {
    if (!imageName) return "";
    const supabaseUrl =
      Constants.expoConfig?.extra?.supabaseUrl || process.env.SUPABASE_URL;
    return `${supabaseUrl}/storage/v1/object/public/places-images/${imageName}`;
  };

  const handleGoBack = () => {
    router.back();
  };

  const handleRating = (selectedRating: number) => {
    setRatings({ trip: selectedRating });
  };

  // Get current rating for the trip
  const getCurrentRating = (): number => {
    return ratings.trip || parseInt(currentRating as string) || 0;
  };

  const handleSubmitReview = async () => {
    // If rating a trip from history
    if (fromHistory === "true" && tripId) {
      const rating = ratings.trip || parseInt(currentRating as string) || 0;

      if (rating === 0) {
        Alert.alert(
          language === "en-PH" ? "No Rating" : "Walang Rating",
          language === "en-PH"
            ? "Please select a rating before submitting."
            : "Mangyaring pumili ng rating bago isumite."
        );
        return;
      }

      try {
        const { error } = await tripService.updateTripRating(
          tripId as string,
          rating
        );

        if (error) {
          console.error("Error updating trip rating:", error);
          Alert.alert(
            "Error",
            language === "en-PH"
              ? "Failed to update trip rating. Please try again."
              : "Hindi ma-update ang rating ng biyahe. Pakisubukan muli."
          );
          return;
        }

        Alert.alert(
          language === "en-PH" ? "Success" : "Tagumpay",
          language === "en-PH"
            ? "Trip rating updated successfully!"
            : "Matagumpay na na-update ang rating ng biyahe!",
          [{ text: "OK", onPress: () => router.push("/history") }]
        );
      } catch (error) {
        console.error("Error updating trip rating:", error);
        Alert.alert(
          "Error",
          language === "en-PH"
            ? "An unexpected error occurred."
            : "May naganap na hindi inaasahang error."
        );
      }
    } else {
      // Regular flow - navigate to success screen
      router.push("/rate-success");
    }
  };

  const navigateToNextImage = () => {
    if (currentImageIndex < placeImages.length - 1) {
      setCurrentImageIndex(currentImageIndex + 1);
    }
  };

  const navigateToPreviousImage = () => {
    if (currentImageIndex > 0) {
      setCurrentImageIndex(currentImageIndex - 1);
    }
  };

  return (
    <View style={styles.container}>
      {/* Back Button */}
      <TouchableOpacity style={styles.backButton} onPress={handleGoBack}>
        <Ionicons name="arrow-back" size={24} color="#51B4EB" />
      </TouchableOpacity>

      <ScrollView style={styles.scrollView}>
        {/* Header */}
        <View style={styles.headerContainer}>
          <Image
            source={require("../assets/history/icons/route.png")}
            style={styles.headerIcon}
          />
          <TranslatedText style={styles.title}>
            Rate the Adventure
          </TranslatedText>
          <TranslatedText style={styles.subtitle}>
            Share your experience and help others discover amazing places
          </TranslatedText>
        </View>

        {/* Trip Info Card */}
        <View style={styles.tripInfoCard}>
          <View style={styles.tripHeader}>
            <View style={styles.destinationRow}>
              <Ionicons name="location" size={20} color="#51B4EB" />
              <Text style={styles.destination}>
                {location || "Cabuyao, Laguna Trip"}
              </Text>
            </View>
            <View style={styles.durationRow}>
              <Ionicons name="time-outline" size={16} color="#64748b" />
              <Text style={styles.duration}>{duration || "2 Day Trip"}</Text>
            </View>
          </View>
        </View>

        {/* Trip Images Slideshow */}
        <View style={styles.imageSection}>
          <View style={styles.imageContainer}>
            {placeImages.length > 0 ? (
              <Image
                source={{ uri: getImageUrl(placeImages[currentImageIndex]) }}
                style={styles.tripImage}
                resizeMode="cover"
              />
            ) : (
              <View style={styles.placeholderImageContainer}>
                <Ionicons name="image-outline" size={48} color="#cbd5e1" />
                <TranslatedText style={styles.placeholderText}>
                  No images available
                </TranslatedText>
              </View>
            )}

            {/* Navigation arrows */}
            {placeImages.length > 1 && currentImageIndex > 0 && (
              <TouchableOpacity
                style={styles.arrowButtonLeft}
                onPress={navigateToPreviousImage}
              >
                <Ionicons name="chevron-back" size={24} color="#51B4EB" />
              </TouchableOpacity>
            )}

            {placeImages.length > 1 &&
              currentImageIndex < placeImages.length - 1 && (
                <TouchableOpacity
                  style={styles.arrowButtonRight}
                  onPress={navigateToNextImage}
                >
                  <Ionicons name="chevron-forward" size={24} color="#51B4EB" />
                </TouchableOpacity>
              )}
          </View>

          {/* Image Counter */}
          {placeImages.length > 1 && (
            <View style={styles.imageCounter}>
              <Text style={styles.imageCounterText}>
                {currentImageIndex + 1} / {placeImages.length}
              </Text>
            </View>
          )}

          {/* Trip Summary */}
          {tripData && (
            <View style={styles.tripSummary}>
              <View style={styles.summaryRow}>
                <Ionicons name="location-outline" size={16} color="#64748b" />
                <Text style={styles.summaryText}>
                  {tripData.selected_items?.length || 0} places visited
                </Text>
              </View>
            </View>
          )}
        </View>

        {/* Rating Section */}
        <View style={styles.ratingCard}>
          <TranslatedText style={styles.ratingQuestion}>
            How was your experience?
          </TranslatedText>
          <View style={styles.starsContainer}>
            {[1, 2, 3, 4, 5].map((star) => (
              <TouchableOpacity
                key={star}
                onPress={() => handleRating(star)}
                style={styles.starButton}
              >
                <Ionicons
                  name={star <= getCurrentRating() ? "star" : "star-outline"}
                  size={32}
                  color={star <= getCurrentRating() ? "#fbbf24" : "#cbd5e1"}
                />
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Add Photos Section */}
        <View style={styles.addMediaCard}>
          <View style={styles.mediaRow}>
            <Ionicons name="camera-outline" size={24} color="#51B4EB" />
            <TranslatedText style={styles.addMediaText}>
              Add Photos and Videos
            </TranslatedText>
          </View>
        </View>

        {/* Comment Section */}
        <View style={styles.commentCard}>
          <TranslatedText style={styles.commentLabel}>
            Share your experience
          </TranslatedText>
          <TextInput
            style={styles.commentInput}
            placeholder={
              language === "en-PH"
                ? "Tell others about your adventure..."
                : "Sabihin sa iba ang tungkol sa iyong pakikipagsapalaran..."
            }
            placeholderTextColor="#94a3b8"
            multiline={true}
            numberOfLines={4}
            value={comment}
            onChangeText={setComment}
          />
        </View>

        {/* Submit Button */}
        <TouchableOpacity
          style={styles.submitButton}
          onPress={handleSubmitReview}
        >
          <TranslatedText style={styles.submitButtonText}>
            Submit Review
          </TranslatedText>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  scrollView: {
    flex: 1,
    paddingTop: 80,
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
  tripInfoCard: {
    marginHorizontal: 20,
    marginBottom: 20,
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
    flexDirection: "column",
  },
  destinationRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  destination: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    marginLeft: 8,
    flex: 1,
  },
  durationRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  duration: {
    fontSize: 14,
    color: "#64748b",
    fontFamily: "Poppins",
    marginLeft: 6,
  },
  imageSection: {
    marginHorizontal: 20,
    marginBottom: 20,
  },
  imageContainer: {
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  arrowButtonLeft: {
    position: "absolute",
    left: 12,
    top: "50%",
    transform: [{ translateY: -20 }],
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255, 255, 255, 0.95)",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 5,
    zIndex: 10,
  },
  arrowButtonRight: {
    position: "absolute",
    right: 12,
    top: "50%",
    transform: [{ translateY: -20 }],
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255, 255, 255, 0.95)",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 5,
    zIndex: 10,
  },
  tripImage: {
    width: "100%",
    height: 250,
    borderRadius: 15,
  },
  imageCounter: {
    alignItems: "center",
    marginBottom: 16,
  },
  imageCounterText: {
    fontSize: 14,
    color: "#64748b",
    fontFamily: "Poppins",
  },
  tripSummary: {
    backgroundColor: "white",
    borderRadius: 12,
    padding: 12,
    alignItems: "center",
  },
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  summaryText: {
    fontSize: 14,
    color: "#64748b",
    fontFamily: "Poppins",
    marginLeft: 6,
  },
  ratingCard: {
    marginHorizontal: 20,
    marginBottom: 20,
    backgroundColor: "white",
    borderRadius: 15,
    padding: 20,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  ratingQuestion: {
    fontSize: 18,
    fontWeight: "600",
    color: "#1e293b",
    marginBottom: 20,
    fontFamily: "Poppins-SemiBold",
    textAlign: "center",
  },
  starsContainer: {
    flexDirection: "row",
    justifyContent: "center",
  },
  starButton: {
    padding: 8,
    marginHorizontal: 4,
  },
  addMediaCard: {
    marginHorizontal: 20,
    marginBottom: 20,
    backgroundColor: "white",
    borderRadius: 15,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  mediaRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  addMediaText: {
    fontSize: 16,
    color: "#1e293b",
    fontFamily: "Poppins-Medium",
    marginLeft: 12,
  },
  commentCard: {
    marginHorizontal: 20,
    marginBottom: 20,
    backgroundColor: "white",
    borderRadius: 15,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  commentLabel: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1e293b",
    marginBottom: 12,
    fontFamily: "Poppins-SemiBold",
  },
  commentInput: {
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 12,
    padding: 16,
    height: 120,
    textAlignVertical: "top",
    fontFamily: "Poppins",
    fontSize: 16,
    color: "#1e293b",
  },
  submitButton: {
    backgroundColor: "#51B4EB",
    marginHorizontal: 20,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: "center",
    marginBottom: 40,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  submitButtonText: {
    color: "white",
    fontSize: 18,
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
  placeholderImageContainer: {
    width: "100%",
    height: 250,
    backgroundColor: "#f1f5f9",
    borderRadius: 15,
    justifyContent: "center",
    alignItems: "center",
  },
  placeholderText: {
    fontSize: 16,
    color: "#94a3b8",
    fontFamily: "Poppins",
    marginTop: 8,
  },
});

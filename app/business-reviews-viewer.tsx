import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Dimensions,
  TextInput,
} from "react-native";
import { useState, useEffect } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../lib/supabase";
import Constants from "expo-constants";
import TranslatedText from "@/components/TranslatedText";
const { width: SCREEN_WIDTH } = Dimensions.get("window");

export default function BusinessReviewsViewer() {
  const params = useLocalSearchParams();

  // Extract place info from params
  const placeInfo = {
    id: params.placeId as string,
    name: params.placeName as string,
    imageFilename: params.placeImage as string,
    location: params.placeLocation as string,
  };

  const getImageSource = () => {
    if (!placeInfo.imageFilename) {
      return require("../assets/images/icon.png");
    }

    const supabaseUrl =
      Constants.expoConfig?.extra?.supabaseUrl || process.env.SUPABASE_URL;
    const imageUrl = `${supabaseUrl}/storage/v1/object/public/places-images/${placeInfo.imageFilename}`;
    return { uri: imageUrl };
  };

  const reviewImages = [
    require("../assets/review/1.jpg"),
    require("../assets/review/2.jpg"),
    require("../assets/review/4.jpg"),
    require("../assets/review/5.jpg"),
    require("../assets/review/6.jpg"),
  ];

  // Utility function to get N unique random images
  const getRandomImages = (count: number | undefined) => {
    const shuffled = [...reviewImages].sort(() => 0.5 - Math.random());
    return shuffled.slice(0, count);
  };

  // Static reviews content
  const reviews = [
    {
      id: "static1",
      reviewer_name: "Juan P.",
      location: "Sta. Rosa, Laguna",
      rating: 4.0,
      content:
        "Had a really relaxing time here! The scenery is beautiful and the atmosphere is peaceful. Perfect for a weekend stroll or just to unwind by the water. A few spots can get crowded, but overall a great place to visit with friends or family.",
      images: getRandomImages(2),
    },
    {
      id: "static2",
      reviewer_name: "John D.",
      location: "Bacoor, Cavite",
      rating: 4.0,
      content:
        "Loved the open spaces and the fresh air! The place is well-maintained and ideal for outdoor activities. Lots of good food options nearby too. Definitely worth coming back, especially during sunrise or sunset.",
      images: getRandomImages(3),
    },
  ];

  return (
    <ScrollView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Ionicons name="chevron-back" size={32} color="#000" />
        </TouchableOpacity>
      </View>

      {/* Place Image with Overlay Title */}
      <View>
        <Image source={getImageSource()} style={styles.placeImage} />
        <Text style={styles.placeName}>{placeInfo.name}</Text>
      </View>

      {/* Reviews List */}
      {reviews.map((review, index) => (
        <View key={review.id}>
          {/* Reviewer Info */}
          <View style={styles.reviewerSection}>
            <View style={styles.reviewerInfo}>
              <Ionicons name="person-circle" size={48} color="#e2e8f0" />
              <View>
                <TranslatedText style={styles.reviewerName}>
                  {review.reviewer_name}
                </TranslatedText>
                <TranslatedText style={styles.location}>
                  {review.location}
                </TranslatedText>
              </View>
            </View>

            {/* Rating */}
            <View style={styles.ratingContainer}>
              <View style={styles.starsRow}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <Ionicons
                    key={star}
                    name={star <= review.rating ? "star" : "star-outline"}
                    size={24}
                    color="#FFD700"
                  />
                ))}
              </View>
              <Text style={styles.ratingText}>{review.rating.toFixed(1)}</Text>
            </View>
          </View>

          {/* Review Content */}
          <TranslatedText style={styles.reviewText}>
            {review.content}
          </TranslatedText>

          {/* Image Grid */}
          <View style={styles.imageGrid}>
            {review.images.map((image: any, imageIndex: number) => (
              <Image
                key={imageIndex}
                source={image}
                style={styles.gridImage}
                resizeMode="cover"
              />
            ))}
          </View>

          {/* Reply Section */}
          <View style={styles.replySection}>
            <TextInput
              style={styles.replyInput}
              placeholder="Reply"
              placeholderTextColor="#94a3b8"
            />
            <TouchableOpacity style={styles.sendButton}>
              <Ionicons name="send" size={24} color="#51B4EB" />
            </TouchableOpacity>
          </View>

          {/* Add divider if not last review */}
          {index < reviews.length - 1 && <View style={styles.reviewDivider} />}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "white",
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  header: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 1,
    paddingTop: 60,
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "white",
    borderRadius: 20,
  },
  placeImage: {
    width: SCREEN_WIDTH,
    height: 300,
    resizeMode: "cover",
  },
  placeName: {
    position: "absolute",
    left: 20,
    bottom: 20,
    right: 20,
    fontSize: 32,
    fontWeight: "600",
    color: "white",
    fontFamily: "Poppins-SemiBold",
    textShadowColor: "rgba(0, 0, 0, 0.75)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  reviewerSection: {
    paddingHorizontal: 20,
    paddingVertical: 20,
    backgroundColor: "white",
  },
  reviewerInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 16,
  },
  reviewerName: {
    fontSize: 18,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
  },
  location: {
    fontSize: 14,
    color: "#64748b",
    fontFamily: "Poppins",
  },
  ratingContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  starsRow: {
    flexDirection: "row",
    gap: 4,
  },
  ratingText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
  },
  reviewText: {
    fontSize: 16,
    color: "#1e293b",
    fontFamily: "Poppins",
    lineHeight: 24,
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  imageGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    padding: 20,
    gap: 8,
  },
  gridImage: {
    width: (SCREEN_WIDTH - 56) / 3,
    height: (SCREEN_WIDTH - 56) / 3,
    borderRadius: 8,
  },
  replySection: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    backgroundColor: "white",
  },
  replyInput: {
    flex: 1,
    height: 40,
    backgroundColor: "#f8f9fa",
    borderRadius: 20,
    paddingHorizontal: 16,
    fontFamily: "Poppins",
    fontSize: 14,
    color: "#1e293b",
  },
  sendButton: {
    width: 40,
    height: 40,
    justifyContent: "center",
    alignItems: "center",
  },
  reviewDivider: {
    height: 8,
    backgroundColor: "#f8f9fa",
    marginVertical: 16,
  },
});

import React, { useState } from "react";
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import TranslatedText from "./TranslatedText";

interface RecommendationCardProps {
  title: string;
  location: string;
  rating: number;
  images: string[];
  onPress?: () => void;
}

const { width } = Dimensions.get("window");

export default function RecommendationCard({
  title,
  location,
  rating,
  images,
  onPress,
}: RecommendationCardProps) {
  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  const handleImagePress = () => {
    if (images.length > 1) {
      setCurrentImageIndex((prevIndex) =>
        prevIndex === images.length - 1 ? 0 : prevIndex + 1
      );
    }
  };

  const getImageSource = (imageName: string) => {
    if (!imageName) {
      return require("../assets/images/icon.png");
    }

    // Get Supabase URL from environment
    const supabaseUrl =
      Constants.expoConfig?.extra?.supabaseUrl || process.env.SUPABASE_URL;

    // Construct the public URL for the image from Supabase Storage
    const imageUrl = `${supabaseUrl}/storage/v1/object/public/places-images/${imageName}`;

    return { uri: imageUrl };
  };

  const renderStars = (rating: number) => {
    const stars = [];
    const fullStars = Math.floor(rating);
    const hasHalfStar = rating % 1 !== 0;

    for (let i = 0; i < fullStars; i++) {
      stars.push(<Ionicons key={i} name="star" size={12} color="#FFD700" />);
    }

    if (hasHalfStar) {
      stars.push(
        <Ionicons key="half" name="star-half" size={12} color="#FFD700" />
      );
    }

    const emptyStars = 5 - Math.ceil(rating);
    for (let i = 0; i < emptyStars; i++) {
      stars.push(
        <Ionicons
          key={`empty-${i}`}
          name="star-outline"
          size={12}
          color="#DDD"
        />
      );
    }

    return stars;
  };

  return (
    <TouchableOpacity style={styles.card} onPress={onPress}>
      <TouchableOpacity onPress={handleImagePress} activeOpacity={0.8}>
        <Image
          source={getImageSource(images[currentImageIndex])}
          style={styles.image}
          resizeMode="cover"
        />
        {images.length > 1 && (
          <View style={styles.imageIndicator}>
            <Text style={styles.indicatorText}>
              {currentImageIndex + 1}/{images.length}
            </Text>
          </View>
        )}
      </TouchableOpacity>
      <View style={styles.content}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <TranslatedText style={styles.location} numberOfLines={1}>
          {location}
        </TranslatedText>
        <View style={styles.ratingContainer}>
          <TranslatedText style={styles.ratingText}>
            {rating.toFixed(1)}
          </TranslatedText>
          <View style={styles.stars}>{renderStars(rating)}</View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "white",
    borderRadius: 12,
    marginRight: 16,
    width: 160,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  image: {
    width: "100%",
    height: 120,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
  },
  content: {
    padding: 12,
  },
  title: {
    fontSize: 14,
    fontWeight: "600",
    color: "#2c3e50",
    fontFamily: "Poppins-SemiBold",
    marginBottom: 4,
  },
  location: {
    fontSize: 12,
    color: "#7f8c8d",
    fontFamily: "Poppins",
    marginBottom: 8,
  },
  ratingContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  ratingText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#2c3e50",
    fontFamily: "Poppins-SemiBold",
    marginRight: 6,
  },
  stars: {
    flexDirection: "row",
  },
  imageIndicator: {
    position: "absolute",
    top: 8,
    right: 8,
    backgroundColor: "rgba(0,0,0,0.6)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  indicatorText: {
    color: "white",
    fontSize: 10,
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
});

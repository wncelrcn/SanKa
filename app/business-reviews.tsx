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
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from "../lib/supabase";
import { storageService } from "../lib/storage";
import TranslatedText from "../components/TranslatedText";
import BusinessLayout from "../components/BusinessLayout";
import Constants from "expo-constants";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

export default function BusinessReviews() {
  const [places, setPlaces] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [userName, setUserName] = useState("John Doe");
  const [placeImages, setPlaceImages] = useState<{ [key: string]: string }>({});

  // Initial load
  useEffect(() => {
    getUserName();
  }, []);

  // Refresh data when screen comes into focus
  useFocusEffect(
    useCallback(() => {
      console.log('Reviews in focus - refreshing data');
      fetchPlaces();
    }, [])
  );

  const getUserName = async () => {
    try {
      const storedName = await storageService.getUserName();
      if (storedName) {
        setUserName(storedName);
      }
    } catch (error) {
      console.error("Error getting user name:", error);
    }
  };

  const fetchPlaces = async () => {
    try {
      const userId = await storageService.getUserId();
      if (!userId) {
        console.error("User not found");
        return;
      }

      const { data, error } = await supabase
        .from('places')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setPlaces(data || []);

      // Fetch images for each place from places_images table
      if (data && data.length > 0) {
        const placeIds = data.map(place => place.id);
        const { data: images, error: imagesError } = await supabase
          .from('places_images')
          .select('*')
          .in('place_id', placeIds)
          .eq('is_primary', true);

        if (imagesError) {
          console.error('Error fetching images:', imagesError);
        } else if (images) {
          // Create a map of place_id to image filename
          const imageMap: { [key: string]: string } = {};
          images.forEach(img => {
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

  if (loading) {
    return (
      <BusinessLayout activeTab="Reviews" userName={userName}>
        <View style={styles.centered}>
          <TranslatedText>Loading...</TranslatedText>
        </View>
      </BusinessLayout>
    );
  }

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <Ionicons name="star-outline" size={64} color="#94a3b8" />
      <Text style={styles.emptyStateTitle}>No Reviews Yet</Text>
      <Text style={styles.emptyStateText}>
        Reviews from your customers will appear here.
      </Text>
    </View>
  );

  const getImageSource = (placeId: string) => {
    const filename = placeImages[placeId];
    if (!filename) {
      return require("../assets/images/icon.png");
    }

    const supabaseUrl = Constants.expoConfig?.extra?.supabaseUrl || process.env.SUPABASE_URL;
    const imageUrl = `${supabaseUrl}/storage/v1/object/public/places-images/${filename}`;
    return { uri: imageUrl };
  };

  const renderPlaceCard = (place: any) => (
    <TouchableOpacity 
      key={place.id}
      style={styles.placeCard}
      onPress={() => router.push({
        pathname: "/business-reviews-viewer",
        params: { 
          placeId: place.id,
          placeName: place.name,
          placeLocation: place.location,
          placeImage: placeImages[place.id] || ''
        }
      })}
    >
      <Image
        source={getImageSource(place.id)}
        style={styles.placeImage}
      />
      <View style={styles.placeContent}>
        <Text style={styles.placeName}>{place.name}</Text>
        <Text style={styles.placeLocation}>{place.location}</Text>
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

  return (
    <ScrollView 
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <BusinessLayout activeTab="Reviews" userName={userName}>
        <View style={styles.header}>
          <Text style={styles.title}>Place Reviews</Text>
        </View>

        {loading ? (
          <View style={styles.centered}>
            <TranslatedText>Loading...</TranslatedText>
          </View>
        ) : places.length === 0 ? (
          renderEmptyState()
        ) : (
          <View style={styles.placesContainer}>
            {places.map(renderPlaceCard)}
          </View>
        )}
      </BusinessLayout>
    </ScrollView>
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
    paddingVertical: 24,
  },
  title: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 40,
  },
  emptyStateTitle: {
    fontSize: 20,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
    marginTop: 16,
    marginBottom: 8,
  },
  emptyStateText: {
    fontSize: 16,
    color: "#64748b",
    fontFamily: "Poppins",
    textAlign: "center",
    marginBottom: 24,
  },
  placesContainer: {
    padding: 20,
    gap: 16,
  },
  placeCard: {
    backgroundColor: "white",
    borderRadius: 16,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  placeImage: {
    width: "100%",
    height: 200,
    resizeMode: "cover",
  },
  placeContent: {
    padding: 16,
  },
  placeName: {
    fontSize: 20,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
    marginBottom: 4,
  },
  placeLocation: {
    fontSize: 16,
    color: "#64748b",
    fontFamily: "Poppins",
    marginBottom: 8,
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
});

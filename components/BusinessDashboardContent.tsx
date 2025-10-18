import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  ScrollView,
  Image,
} from "react-native";
import { useState, useEffect, useCallback } from "react";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { supabase } from "../lib/supabase";
import { storageService } from "../lib/storage";
import TranslatedText from "../components/TranslatedText";
import Constants from "expo-constants";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

export default function BusinessDashboardContent() {
  const [businessData, setBusinessData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [placeImages, setPlaceImages] = useState<{ [key: string]: string }>({});

  // Initial load
  useEffect(() => {
    fetchBusinessData();
  }, []);

  const fetchBusinessData = async () => {
    try {
      setLoading(true);

      // Get the current user's ID
      const userId = await storageService.getUserId();
      if (!userId) {
        console.error("User not found");
        setBusinessData([]);
        setLoading(false);
        return;
      }

      console.log("Fetching business data for user:", userId);

      const { data, error } = await supabase
        .from("places")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });

      if (error) {
        console.error("Error fetching business data:", error);
        return;
      }

      console.log("Fetched business data:", data);
      setBusinessData(data || []);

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
      console.error("Error in fetchBusinessData:", error);
    } finally {
      setLoading(false);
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
      <Ionicons name="business-outline" size={64} color="#94a3b8" />
      <TranslatedText style={styles.emptyStateTitle}>
        No Places Added Yet
      </TranslatedText>
      <TranslatedText style={styles.emptyStateText}>
        Start managing your business by adding your first place.
      </TranslatedText>
      <TouchableOpacity
        style={styles.addButton}
        onPress={() => router.push("/business-onboarding")}
      >
        <TranslatedText style={styles.addButtonText}>Add Place</TranslatedText>
      </TouchableOpacity>
    </View>
  );

  const renderPlaceCard = (place: any) => (
    <TouchableOpacity
      key={place.id}
      style={styles.placeCard}
      onPress={() =>
        router.push({
          pathname: "/business-place-viewer",
          params: { id: place.id },
        })
      }
    >
      <Image source={getImageSource(place.id)} style={styles.placeImage} />
      <View style={styles.placeContent}>
        <Text style={styles.placeName}>{place.name}</Text>
        <TranslatedText style={styles.placeLocation}>
          {place.location}
        </TranslatedText>
      </View>
    </TouchableOpacity>
  );

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <TranslatedText style={styles.title}>
          Manage your Business
        </TranslatedText>
      </View>

      {loading ? (
        <View style={styles.centered}>
          <TranslatedText>Loading...</TranslatedText>
        </View>
      ) : businessData?.length === 0 ? (
        renderEmptyState()
      ) : (
        <View style={styles.placesContainer}>
          {businessData?.map(renderPlaceCard)}
          <TouchableOpacity
            style={styles.addMoreCard}
            onPress={() => router.push("/business-onboarding")}
          >
            <TranslatedText style={styles.addMoreText}>Add More</TranslatedText>
          </TouchableOpacity>
        </View>
      )}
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
  subtitle: {
    fontSize: 16,
    color: "#64748b",
    fontFamily: "Poppins",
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
  addButton: {
    backgroundColor: "#51B4EB",
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  addButtonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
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
  },
  addMoreCard: {
    backgroundColor: "#51B4EB",
    borderRadius: 16,
    padding: 16,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  addMoreText: {
    color: "white",
    fontSize: 16,
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
});

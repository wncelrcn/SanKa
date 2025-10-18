import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Dimensions,
  FlatList,
  Image,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import RecommendationCard from "../components/RecommendationCard";
import TranslatedText from "../components/TranslatedText";
import { placeService, tripService } from "../lib/database";
import { useLanguage } from "../lib/LanguageContext";
import { storageService } from "../lib/storage";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

// Header slideshow data
const HEADER_SLIDES = [
  {
    id: 1,
    image: require("../assets/images/header1.png"),
    title: "Restaurant Discounts",
    description: "Up to 30% off at top restaurants",
    url: "https://www.tourism.gov.ph/restaurant-promos",
  },
  {
    id: 2,
    image: require("../assets/images/header2.png"),
    title: "Dining Deals",
    description: "Special offers on local cuisine",
    url: "https://www.tourism.gov.ph/dining-deals",
  },
  {
    id: 3,
    image: require("../assets/images/header3.png"),
    title: "Hotel Discounts",
    description: "Save big on your stay",
    url: "https://www.tourism.gov.ph/hotel-promos",
  },
  {
    id: 4,
    image: require("../assets/images/header4.png"),
    title: "Café Specials",
    description: "Fresh deals daily",
    url: "https://www.tourism.gov.ph/cafe-promos",
  },
  {
    id: 5,
    image: require("../assets/images/header5.png"),
    title: "Coffee Deals",
    description: "Brew-tiful savings",
    url: "https://www.tourism.gov.ph/coffee-deals",
  },
];

// Category icons mapping
const CATEGORY_ICONS = {
  "Tours & Activities": "walk-outline",
  "Beaches & Islands": "boat-outline",
  "Cafes & Coffee Shops": "cafe-outline",
  "Historical & Cultural Sites": "library-outline",
  "Nature & Parks": "leaf-outline",
  "Restaurants & Dining": "restaurant-outline",
  "Shopping & Markets": "bag-outline",
  "Theme & Adventure Parks": "bicycle-outline",
  "Resorts & Stays": "bed-outline",
};

// Category descriptions
const CATEGORY_DESCRIPTIONS = {
  "Tours & Activities": "Adventure awaits with exciting tours and activities",
  "Beaches & Islands": "Discover pristine beaches and tropical islands",
  "Cafes & Coffee Shops": "Perfect spots for coffee lovers and casual dining",
  "Historical & Cultural Sites": "Immerse yourself in rich history and culture",
  "Nature & Parks": "Connect with nature in beautiful parks and gardens",
  "Restaurants & Dining": "Savor delicious local and international cuisine",
  "Shopping & Markets": "Find unique treasures and local products",
  "Theme & Adventure Parks": "Fun-filled entertainment for all ages",
  "Resorts & Stays": "Relax and unwind in beautiful accommodations",
};

export default function Dashboard() {
  const [recentTrips, setRecentTrips] = useState<any[]>([]);
  const [places, setPlaces] = useState<any[]>([]);
  const [groupedPlaces, setGroupedPlaces] = useState<{ [key: string]: any[] }>(
    {}
  );
  const [loading, setLoading] = useState(true);
  const [currentSlide, setCurrentSlide] = useState(0);
  const flatListRef = useRef<FlatList>(null);
  const scrollX = useRef(new Animated.Value(0)).current;
  const { language } = useLanguage();

  useEffect(() => {
    fetchRecentTrips();
    fetchPlaces();
  }, []);

  // Auto-scroll slideshow
  useEffect(() => {
    const interval = setInterval(() => {
      const nextSlide = (currentSlide + 1) % HEADER_SLIDES.length;
      flatListRef.current?.scrollToIndex({
        index: nextSlide,
        animated: true,
      });
      setCurrentSlide(nextSlide);
    }, 4000); // Change slide every 4 seconds

    return () => clearInterval(interval);
  }, [currentSlide]);

  const fetchRecentTrips = async () => {
    try {
      // Get the logged-in user's ID
      const userId = await storageService.getUserId();

      if (!userId) {
        console.log("No user logged in, skipping recent trips fetch");
        setLoading(false);
        return;
      }

      // Fetch all upcoming trips (current_trip = true)
      const { data, error } = await tripService.getRecentTripsByUser(
        userId,
        10
      );

      if (error) {
        console.error("Error fetching recent trips:", error);
        return;
      }

      setRecentTrips(data || []);
    } catch (error) {
      console.error("Unexpected error fetching trips:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchPlaces = async () => {
    try {
      const { data, error } = await placeService.getAllPlaces();

      if (error) {
        console.error("Error fetching places:", error);
        return;
      }

      // Display all available business places
      setPlaces(data || []);

      // Group places by category
      const grouped = (data || []).reduce(
        (acc: { [key: string]: any[] }, place: any) => {
          const category = place.category || "Other";
          if (!acc[category]) {
            acc[category] = [];
          }
          acc[category].push(place);
          return acc;
        },
        {}
      );

      setGroupedPlaces(grouped);
    } catch (error) {
      console.error("Unexpected error fetching places:", error);
    }
  };

  // Function to get image URL from Supabase Storage
  const getImageForPlace = (imageName: string) => {
    if (!imageName) {
      return require("../assets/images/icon.png");
    }

    // Get Supabase URL from environment
    const Constants = require("expo-constants").default;
    const supabaseUrl =
      Constants.expoConfig?.extra?.supabaseUrl || process.env.SUPABASE_URL;

    // Construct the public URL for the image from Supabase Storage
    const imageUrl = `${supabaseUrl}/storage/v1/object/public/places-images/${imageName}`;

    return { uri: imageUrl };
  };

  const handleRecentTripPress = (trip: any) => {
    router.push({
      pathname: "/itinerary-detail/[id]" as any,
      params: { id: trip.id, tripData: JSON.stringify(trip) },
    });
  };
  const handleRevealResults = async (url: string) => {
    const supported = await Linking.canOpenURL(url);
    if (supported) {
      await Linking.openURL(url);
    }
  };

  const onViewableItemsChanged = useRef(({ viewableItems }: any) => {
    if (viewableItems.length > 0) {
      setCurrentSlide(viewableItems[0].index || 0);
    }
  }).current;

  const viewabilityConfig = useRef({
    itemVisiblePercentThreshold: 50,
  }).current;

  const handleCardPress = (place: any) => {
    router.push({
      pathname: "/place-viewer",
      params: { placeData: JSON.stringify(place) },
    });
  };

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
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Explore Section */}
        <View style={styles.exploreSection}>
          <View style={styles.exploreHeader}>
            <Image
              source={require("../assets/sansan/sansan-explore.png")}
              style={{ width: 120, height: 120, marginBottom: 8 }}
              resizeMode="contain"
            />
            <TranslatedText style={styles.exploreTitle}>Explore</TranslatedText>
          </View>
          <TranslatedText style={styles.exploreSubtitle}>
            Every Journey, A Local Story.
          </TranslatedText>

          {/* Header Slideshow */}
          <View style={styles.slideshowContainer}>
            <FlatList
              ref={flatListRef}
              data={HEADER_SLIDES}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onScroll={Animated.event(
                [{ nativeEvent: { contentOffset: { x: scrollX } } }],
                { useNativeDriver: false }
              )}
              onViewableItemsChanged={onViewableItemsChanged}
              viewabilityConfig={viewabilityConfig}
              keyExtractor={(item) => item.id.toString()}
              renderItem={({ item }) => (
                <View style={styles.slideItem}>
                  <Image
                    source={item.image}
                    style={styles.slideImage}
                    resizeMode="cover"
                  />
                  <View style={styles.slideOverlay}>
                    <View style={styles.slideTextContainer}>
                      <TranslatedText style={styles.slideTitle}>
                        {item.title}
                      </TranslatedText>
                      <TranslatedText style={styles.slideDescription}>
                        {item.description}
                      </TranslatedText>
                    </View>
                    <TouchableOpacity
                      style={styles.slideButton}
                      onPress={() => handleRevealResults(item.url)}
                    >
                      <TranslatedText style={styles.slideButtonText}>
                        Learn More
                      </TranslatedText>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            />

            {/* Pagination Dots */}
            <View style={styles.dotsContainer}>
              {HEADER_SLIDES.map((_, index) => (
                <View
                  key={index}
                  style={[
                    styles.dot,
                    index === currentSlide && styles.activeDot,
                  ]}
                />
              ))}
            </View>
          </View>
        </View>

        {/* Recent Trips Section - Only show if there are trips */}
        {!loading && recentTrips.length > 0 && (
          <View style={styles.recentTripsSection}>
            <View style={styles.sectionHeader}>
              <Ionicons name="time-outline" size={20} color="#51B4EB" />
              <TranslatedText style={styles.sectionTitle}>
                Your Upcoming Trips
              </TranslatedText>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.recentTripsContainer}
            >
              {recentTrips.map((trip, index) => (
                <TouchableOpacity
                  key={trip.id}
                  style={[
                    styles.recentTripCard,
                    index === 0 && styles.mostRecentCard,
                  ]}
                  onPress={() => handleRecentTripPress(trip)}
                >
                  <View style={styles.recentTripImageContainer}>
                    {trip.selected_items && trip.selected_items.length > 0 && (
                      <Image
                        source={getImageForPlace(trip.selected_items[0].image)}
                        style={styles.recentTripImage}
                      />
                    )}
                    <View style={styles.recentTripOverlay}>
                      <View style={styles.recentTripInfo}>
                        <Text style={styles.recentTripDestination}>
                          {trip.destination}
                        </Text>
                        <TranslatedText style={styles.recentTripDuration}>
                          {trip.days_hours}
                        </TranslatedText>
                        <Text style={styles.recentTripCost}>
                          ₱{trip.total_cost?.toLocaleString()}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.viewButton}
                        onPress={() => handleRecentTripPress(trip)}
                      >
                        <TranslatedText style={styles.viewButtonText}>
                          View
                        </TranslatedText>
                      </TouchableOpacity>
                    </View>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Category Sections */}
        {Object.entries(groupedPlaces).map(([category, categoryPlaces]) => (
          <View key={category} style={styles.categorySection}>
            <View style={styles.categoryHeader}>
              <View style={styles.categoryTitleContainer}>
                <Ionicons
                  name={
                    (CATEGORY_ICONS[category as keyof typeof CATEGORY_ICONS] ||
                      "location-outline") as any
                  }
                  size={24}
                  color="#51B4EB"
                />
                <View style={styles.categoryTextContainer}>
                  <TranslatedText style={styles.categoryTitle}>
                    {category}
                  </TranslatedText>
                  <TranslatedText style={styles.categoryDescription}>
                    {CATEGORY_DESCRIPTIONS[
                      category as keyof typeof CATEGORY_DESCRIPTIONS
                    ] || "Discover amazing places"}
                  </TranslatedText>
                </View>
              </View>
              <Text style={styles.categoryCount}>
                {categoryPlaces.length} places
              </Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.cardsContainer}
            >
              {categoryPlaces.map((place, index) => (
                <RecommendationCard
                  key={`${category}-${index}`}
                  title={place.Name}
                  location={place.Address}
                  rating={4.0}
                  images={place.Image}
                  onPress={() => handleCardPress(place)}
                />
              ))}
            </ScrollView>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  mainContainer: {
    flex: 1,
    backgroundColor: "#f8f9fa",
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
  container: {
    flex: 1,
    backgroundColor: "#f8f9fa",
  },
  scrollContent: {
    paddingBottom: 20,
    paddingTop: 80,
  },
  exploreSection: {
    paddingHorizontal: 20,
    marginBottom: 30,
  },
  exploreTitle: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#2c3e50",
    fontFamily: "Poppins-Bold",
    textAlign: "center",
  },
  exploreSubtitle: {
    fontSize: 16,
    color: "#7f8c8d",
    fontFamily: "Poppins",
    textAlign: "center",
    marginBottom: 20,
  },
  exploreHeader: {
    alignItems: "center",
    marginBottom: 15,
  },
  mapIcon: {
    marginBottom: 5,
  },
  slideshowContainer: {
    position: "relative",
    borderRadius: 16,
    overflow: "hidden",
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    height: 200,
  },
  slideItem: {
    width: SCREEN_WIDTH - 40,
    height: 200,
    position: "relative",
  },
  slideImage: {
    width: "100%",
    height: "100%",
  },
  slideOverlay: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(0,0,0,0.65)",
    padding: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  slideTextContainer: {
    flex: 1,
    marginRight: 12,
  },
  slideTitle: {
    color: "white",
    fontSize: 15,
    fontFamily: "Poppins-Bold",
    fontWeight: "700",
    marginBottom: 2,
  },
  slideDescription: {
    color: "rgba(255,255,255,0.9)",
    fontSize: 12,
    fontFamily: "Poppins",
  },
  slideButton: {
    backgroundColor: "#51B4EB",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  slideButtonText: {
    color: "white",
    fontSize: 13,
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
  dotsContainer: {
    position: "absolute",
    bottom: 8,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.4)",
    marginHorizontal: 4,
  },
  activeDot: {
    width: 20,
    backgroundColor: "#51B4EB",
  },
  categorySection: {
    paddingHorizontal: 20,
    marginBottom: 32,
  },
  categoryHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
  },
  categoryTitleContainer: {
    flexDirection: "row",
    alignItems: "flex-start",
    flex: 1,
  },
  categoryTextContainer: {
    marginLeft: 12,
    flex: 1,
  },
  categoryTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#2c3e50",
    fontFamily: "Poppins-Bold",
    marginBottom: 4,
  },
  categoryDescription: {
    fontSize: 14,
    color: "#7f8c8d",
    fontFamily: "Poppins",
    lineHeight: 18,
  },
  categoryCount: {
    fontSize: 12,
    color: "#51B4EB",
    fontFamily: "Poppins-SemiBold",
    fontWeight: "600",
    backgroundColor: "#E8F4FD",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    marginLeft: 8,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#2c3e50",
    fontFamily: "Poppins-SemiBold",
    marginLeft: 8,
  },
  cardsContainer: {
    paddingLeft: 0,
  },
  recentTripsSection: {
    paddingHorizontal: 20,
    marginBottom: 24,
  },
  recentTripsContainer: {
    paddingLeft: 0,
  },
  recentTripCard: {
    marginRight: 16,
    borderRadius: 16,
    overflow: "hidden",
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    borderWidth: 3,
    borderColor: "transparent",
  },
  mostRecentCard: {
    borderColor: "#FFD700", // Gold border for most recent (1st place)
    shadowColor: "#FFD700",
    shadowOpacity: 0.3,
  },
  recentTripImageContainer: {
    width: SCREEN_WIDTH - 48,
    height: 180,
    position: "relative",
  },
  recentTripImage: {
    width: "100%",
    height: "100%",
    resizeMode: "cover",
  },
  recentTripOverlay: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(0,0,0,0.7)",
    padding: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  recentTripInfo: {
    flex: 1,
  },
  recentTripDestination: {
    color: "white",
    fontSize: 18,
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
    marginBottom: 4,
  },
  recentTripDuration: {
    color: "rgba(255,255,255,0.8)",
    fontSize: 14,
    fontFamily: "Poppins",
    marginBottom: 2,
  },
  recentTripCost: {
    color: "#51B4EB",
    fontSize: 16,
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
  viewButton: {
    backgroundColor: "#51B4EB",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginLeft: 12,
  },
  viewButtonText: {
    color: "white",
    fontSize: 14,
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
});

import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  Dimensions,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import BookingCard from "../components/BookingCard";
import { storageService } from "../lib/storage";
import { supabase } from "../lib/supabase";
import TranslatedText from "@/components/TranslatedText";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

const DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

interface Place {
  id: string;
  name: string;
  image_url: string;
  location?: string;
}

const EXAMPLE_BOOKINGS = [
  {
    customerName: "John Doe",
    dateRange: "October 4-7",
    pax: 2,
    phone: "09123454542",
    checkIn: "11:00 am",
    checkOut: "11:30 am",
    duration: 3,
    payment: 5000,
  },
  {
    customerName: "Jane Smith",
    dateRange: "October 4-5",
    pax: 4,
    phone: "09187654321",
    checkIn: "9:00 am",
    checkOut: "10:00 am",
    duration: 1,
    payment: 2500,
  },
  {
    customerName: "Mike Johnson",
    dateRange: "October 4-8",
    pax: 3,
    phone: "09234567890",
    checkIn: "2:00 pm",
    checkOut: "3:00 pm",
    duration: 4,
    payment: 7500,
  },
  {
    customerName: "Sarah Wilson",
    dateRange: "October 4-6",
    pax: 5,
    phone: "09345678901",
    checkIn: "1:00 pm",
    checkOut: "2:00 pm",
    duration: 2,
    payment: 4000,
  },
  {
    customerName: "David Brown",
    dateRange: "October 4-9",
    pax: 2,
    phone: "09456789012",
    checkIn: "10:00 am",
    checkOut: "11:00 am",
    duration: 5,
    payment: 8500,
  },
  {
    customerName: "Emily Davis",
    dateRange: "October 4-5",
    pax: 6,
    phone: "09567890123",
    checkIn: "3:00 pm",
    checkOut: "4:00 pm",
    duration: 1,
    payment: 3000,
  },
  {
    customerName: "Michael Lee",
    dateRange: "October 4-7",
    pax: 4,
    phone: "09678901234",
    checkIn: "12:00 pm",
    checkOut: "1:00 pm",
    duration: 3,
    payment: 6000,
  },
  {
    customerName: "Lisa Anderson",
    dateRange: "October 4-6",
    pax: 3,
    phone: "09789012345",
    checkIn: "4:00 pm",
    checkOut: "5:00 pm",
    duration: 2,
    payment: 4500,
  },
  {
    customerName: "James Taylor",
    dateRange: "October 4-8",
    pax: 2,
    phone: "09890123456",
    checkIn: "8:00 am",
    checkOut: "9:00 am",
    duration: 4,
    payment: 7000,
  },
  {
    customerName: "Emma White",
    dateRange: "October 4-5",
    pax: 5,
    phone: "09901234567",
    checkIn: "5:00 pm",
    checkOut: "6:00 pm",
    duration: 1,
    payment: 2800,
  },
];

export default function BusinessBookingDate() {
  const [places, setPlaces] = useState<Place[]>([]);
  const [currentPlaceIndex, setCurrentPlaceIndex] = useState(0);
  const [currentBookingPage, setCurrentBookingPage] = useState(0);
  const [placesLoading, setPlacesLoading] = useState(true);
  const [placeImages, setPlaceImages] = useState<{ [key: string]: string }>({});
  const { date } = useLocalSearchParams();

  // Dynamic date handling with fallback to current date
  let selectedDate = date ? new Date(date as string) : new Date();

  // Ensure the date is valid
  if (isNaN(selectedDate.getTime())) {
    selectedDate = new Date();
  }

  const dayName = DAYS[selectedDate.getDay()];
  const monthName = MONTHS[selectedDate.getMonth()];
  const dayNumber = selectedDate.getDate();

  // Calculate displayed bookings based on current page
  const bookingsPerPage = 3;
  const totalPages = Math.ceil(EXAMPLE_BOOKINGS.length / bookingsPerPage);
  const startIndex = currentBookingPage * bookingsPerPage;
  const displayedBookings = EXAMPLE_BOOKINGS.slice(
    startIndex,
    startIndex + bookingsPerPage
  );

  const navigateBookings = (direction: "prev" | "next") => {
    setCurrentBookingPage((prevPage) => {
      if (direction === "prev") {
        return prevPage === 0 ? totalPages - 1 : prevPage - 1;
      } else {
        return prevPage === totalPages - 1 ? 0 : prevPage + 1;
      }
    });
  };

  useEffect(() => {
    fetchPlaces();
  }, []);

  const fetchPlaces = async () => {
    try {
      setPlacesLoading(true);
      const userId = await storageService.getUserId();
      if (!userId) {
        console.log("No user ID found");
        setPlacesLoading(false);
        return;
      }

      console.log("Fetching places for user:", userId);
      const { data, error } = await supabase
        .from("places")
        .select("id, name, image_url, location")
        .eq("user_id", userId);

      if (error) throw error;

      console.log("Fetched places:", data);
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
          console.log("Place images map:", imageMap);
          setPlaceImages(imageMap);
        }
      }
    } catch (error) {
      console.error("Error fetching places:", error);
    } finally {
      setPlacesLoading(false);
    }
  };

  const navigatePlace = (direction: "prev" | "next") => {
    if (places.length === 0) return;

    setCurrentPlaceIndex((prevIndex) => {
      if (direction === "prev") {
        return prevIndex === 0 ? places.length - 1 : prevIndex - 1;
      } else {
        return prevIndex === places.length - 1 ? 0 : prevIndex + 1;
      }
    });
  };

  const currentPlace = places[currentPlaceIndex] || {
    id: "fallback",
    name: "",
    image_url: "", // Use string instead of require() for consistency
  };

  const getImageSource = () => {
    console.log("Current Place:", currentPlace);
    console.log("Places array:", places);
    console.log("Current place index:", currentPlaceIndex);

    if (!currentPlace.id) {
      console.log("Using fallback image - no place ID");
      return require("../assets/images/icon.png");
    }

    const filename = placeImages[currentPlace.id];
    if (!filename) {
      console.log(
        "Using fallback image - no filename found for place ID:",
        currentPlace.id
      );
      return require("../assets/images/icon.png");
    }

    console.log("Using image filename:", filename);

    const supabaseUrl =
      Constants.expoConfig?.extra?.supabaseUrl || process.env.SUPABASE_URL;
    const imageUrl = `${supabaseUrl}/storage/v1/object/public/places-images/${filename}`;
    console.log("Constructed image URL:", imageUrl);
    return { uri: imageUrl };
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" size={24} color="#2c3e50" />
        </TouchableOpacity>
      </View>

      <View style={styles.dateHeader}>
        <View style={styles.dateDisplay}>
          <Text style={styles.monthDay}>
            {monthName} {dayNumber}, {selectedDate.getFullYear()}
          </Text>
          <TranslatedText style={styles.dayName}>{dayName}</TranslatedText>
        </View>
      </View>

      <View style={styles.placeContainer}>
        <Image
          source={getImageSource()}
          style={styles.placeImage}
          resizeMode="cover"
        />
        <View style={styles.placeOverlay}>
          <Text style={styles.placeName}>{currentPlace.name}</Text>
        </View>
      </View>

      <View style={styles.bookingsContainer}>
        {displayedBookings.map((booking, index) => (
          <BookingCard key={index} {...booking} />
        ))}
      </View>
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
    paddingTop: 60,
    paddingBottom: 20,
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: "center",
  },
  dateHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  dateDisplay: {
    alignItems: "center",
  },
  monthDay: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    textAlign: "center",
  },
  dayName: {
    fontSize: 20,
    color: "#64748b",
    fontFamily: "Poppins",
    textAlign: "center",
  },
  placeContainer: {
    width: "100%",
    height: 200,
    marginBottom: 20,
  },
  placeImage: {
    width: "100%",
    height: "100%",
  },
  placeOverlay: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(0,0,0,0.4)",
    padding: 16,
  },
  placeName: {
    color: "white",
    fontSize: 24,
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  emptyState: {
    alignItems: "center",
    padding: 40,
  },
  emptyStateTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#2c3e50",
    fontFamily: "Poppins-SemiBold",
    marginTop: 16,
    marginBottom: 8,
  },
  emptyStateText: {
    fontSize: 14,
    color: "#64748b",
    fontFamily: "Poppins",
    textAlign: "center",
    lineHeight: 20,
  },
  bookingsContainer: {
    paddingHorizontal: 20,
    gap: 16,
  },
});

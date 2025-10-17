import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
} from "react-native";
import { router } from "expo-router";
import { useState, useEffect } from "react";
import * as Location from "expo-location";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";

export default function LocationScreen() {
  const [location, setLocation] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);
  const [hasPermission, setHasPermission] = useState(false);
  const [userName, setUserName] = useState("");

  useEffect(() => {
    getUserName();
    requestLocationPermission();
  }, []);

  const getUserName = async () => {
    try {
      const storedName = await AsyncStorage.getItem("userName");
      if (storedName) {
        setUserName(storedName);
      }
    } catch (error) {
      console.error("Error getting user name:", error);
    }
  };

  const requestLocationPermission = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();

      if (status !== "granted") {
        setHasPermission(false);
        setIsLoading(false);
        Alert.alert(
          "Permission Denied",
          "We need location access to provide you with personalized recommendations.",
          [
            {
              text: "Try Again",
              onPress: () => requestLocationPermission(),
            },
            {
              text: "Skip",
              onPress: () => router.push("/language"),
              style: "cancel",
            },
          ]
        );
        return;
      }

      setHasPermission(true);
      await getCurrentLocation();
    } catch (error) {
      console.error("Error requesting location permission:", error);
      setIsLoading(false);
    }
  };

  const getCurrentLocation = async () => {
    try {
      setIsLoading(true);
      const locationData = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const address = await Location.reverseGeocodeAsync({
        latitude: locationData.coords.latitude,
        longitude: locationData.coords.longitude,
      });

      if (address[0]) {
        const locationString = `${
          address[0].city || address[0].subregion || address[0].region
        }${address[0].region ? ", " + address[0].region : ""}`;

        setLocation(locationString);

        // Store location for later use
        await AsyncStorage.setItem("userLocation", locationString);
        await AsyncStorage.setItem(
          "userCoordinates",
          JSON.stringify({
            latitude: locationData.coords.latitude,
            longitude: locationData.coords.longitude,
          })
        );
      }
    } catch (error) {
      console.error("Error getting location:", error);
      Alert.alert(
        "Location Error",
        "Unable to get your current location. Please try again.",
        [
          {
            text: "Retry",
            onPress: () => getCurrentLocation(),
          },
          {
            text: "Skip",
            onPress: () => router.push("/language"),
            style: "cancel",
          },
        ]
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleContinue = () => {
    router.replace("/language");
  };

  const handleSkip = () => {
    router.replace("/language");
  };

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header Section */}
        <View style={styles.headerSection}>
          <View style={styles.iconContainer}>
            <Ionicons name="location" size={60} color="#51B4EB" />
          </View>
          <Text style={styles.greeting}>
            {userName ? `Hi ${userName.split(" ")[0]}!` : "Hello!"}
          </Text>
          <Text style={styles.subtitle}>
            Let's find out where you are.{"\n"}This helps us give you better
            recommendations.
          </Text>
        </View>

        {/* Location Display Section */}
        <View style={styles.locationSection}>
          <Text style={styles.sectionTitle}>📍 Your Current Location</Text>

          {isLoading ? (
            <View style={styles.loadingCard}>
              <ActivityIndicator size="large" color="#51B4EB" />
              <Text style={styles.loadingText}>Getting your location...</Text>
            </View>
          ) : hasPermission && location ? (
            <>
              <View style={styles.locationCard}>
                <Ionicons name="checkmark-circle" size={24} color="#10b981" />
                <Text style={styles.locationText}>{location}</Text>
              </View>
              <TouchableOpacity
                style={styles.refreshButton}
                onPress={getCurrentLocation}
              >
                <Ionicons name="refresh" size={16} color="#51B4EB" />
                <Text style={styles.refreshText}>Refresh Location</Text>
              </TouchableOpacity>
            </>
          ) : (
            <View style={styles.errorCard}>
              <Ionicons name="alert-circle" size={24} color="#ef4444" />
              <Text style={styles.errorText}>Location access not granted</Text>
              <TouchableOpacity
                style={styles.retryButton}
                onPress={requestLocationPermission}
              >
                <Text style={styles.retryButtonText}>Enable Location</Text>
              </TouchableOpacity>
            </View>
          )}

          <Text style={styles.helperText}>
            We'll use this to suggest nearby places and activities
          </Text>
        </View>

        {/* Spacer */}
        <View style={styles.spacer} />
      </ScrollView>

      {/* Bottom Buttons */}
      <View style={styles.buttonContainer}>
        <TouchableOpacity
          style={[
            styles.continueButton,
            !location && styles.continueButtonDisabled,
          ]}
          onPress={handleContinue}
          disabled={!location && !isLoading}
        >
          <Text style={styles.continueButtonText}>
            {location ? "Continue" : "Loading..."}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.skipButton} onPress={handleSkip}>
          <Text style={styles.skipButtonText}>Skip for now</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  scrollContent: {
    flexGrow: 1,
    padding: 24,
    paddingTop: 80,
  },
  headerSection: {
    alignItems: "center",
    marginBottom: 60,
  },
  iconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "#e0f2fe",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 24,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  greeting: {
    fontSize: 32,
    fontWeight: "800",
    color: "#1e293b",
    textAlign: "center",
    marginBottom: 16,
    fontFamily: "Poppins-ExtraBold",
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 16,
    color: "#64748b",
    textAlign: "center",
    lineHeight: 24,
    fontFamily: "Poppins",
    paddingHorizontal: 20,
  },
  locationSection: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1e293b",
    marginBottom: 20,
    fontFamily: "Poppins-Bold",
  },
  loadingCard: {
    backgroundColor: "white",
    padding: 32,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#e2e8f0",
    alignItems: "center",
    justifyContent: "center",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    marginBottom: 16,
  },
  loadingText: {
    fontSize: 16,
    color: "#64748b",
    marginTop: 16,
    fontFamily: "Poppins",
  },
  locationCard: {
    backgroundColor: "white",
    padding: 20,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#10b981",
    flexDirection: "row",
    alignItems: "center",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    marginBottom: 16,
  },
  locationText: {
    fontSize: 18,
    color: "#1e293b",
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
    marginLeft: 12,
    flex: 1,
  },
  errorCard: {
    backgroundColor: "white",
    padding: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#ef4444",
    alignItems: "center",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    marginBottom: 16,
  },
  errorText: {
    fontSize: 16,
    color: "#ef4444",
    marginTop: 12,
    marginBottom: 16,
    fontFamily: "Poppins-SemiBold",
    textAlign: "center",
  },
  retryButton: {
    backgroundColor: "#51B4EB",
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  retryButtonText: {
    color: "white",
    fontSize: 14,
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
  refreshButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: "#e0f2fe",
    borderRadius: 8,
    marginBottom: 16,
  },
  refreshText: {
    color: "#51B4EB",
    fontSize: 14,
    fontWeight: "600",
    marginLeft: 8,
    fontFamily: "Poppins-SemiBold",
  },
  helperText: {
    fontSize: 13,
    color: "#94a3b8",
    textAlign: "center",
    fontFamily: "Poppins",
  },
  spacer: {
    flex: 1,
  },
  buttonContainer: {
    padding: 24,
    paddingBottom: 40,
  },
  continueButton: {
    backgroundColor: "#51B4EB",
    paddingVertical: 18,
    borderRadius: 12,
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    marginBottom: 12,
  },
  continueButtonDisabled: {
    backgroundColor: "#cbd5e1",
    elevation: 1,
    shadowOpacity: 0.1,
  },
  continueButtonText: {
    color: "white",
    fontSize: 18,
    fontWeight: "600",
    textAlign: "center",
    fontFamily: "Poppins-SemiBold",
  },
  skipButton: {
    paddingVertical: 12,
  },
  skipButtonText: {
    color: "#64748b",
    fontSize: 16,
    fontWeight: "500",
    textAlign: "center",
    fontFamily: "Poppins",
  },
});

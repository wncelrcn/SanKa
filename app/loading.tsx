import { Text, View, StyleSheet, ActivityIndicator } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { tripService } from "../lib/database";
import { storageService } from "../lib/storage";
import TranslatedText from "../components/TranslatedText";
import { useLanguage } from "../lib/LanguageContext";

export default function Loading() {
  const params = useLocalSearchParams();
  const { language } = useLanguage();
  
  useEffect(() => {
    initializeTrip();
  }, []);

  const initializeTrip = async () => {
    try {
      // Get user ID from storage
      const userId = await storageService.getUserId();
      
      if (userId) {
        // Create a new trip for the user
        const { data: trip, error } = await tripService.createTrip(userId, true);
        
        if (!error && trip) {
          // Save trip ID to storage
          await storageService.setCurrentTripId(trip.id);
        }
        
        // Mark onboarding as complete
        await storageService.setOnboardingComplete(true);
      }
      
      // Capture params in a variable to prevent dependency issues
      const currentParams = {...params};
      
      // Simulate loading time then navigate to itinerary-main with params
      setTimeout(() => {
        router.push({
          pathname: "/itinerary-main",
          params: currentParams
        });
      }, 3000);
    } catch (error) {
      console.error("Error initializing trip:", error);
      // Still navigate even if there's an error
      const currentParams = {...params};
      router.push({
        pathname: "/itinerary-main",
        params: currentParams
      });
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <ActivityIndicator size="large" color="#3498db" style={styles.spinner} />
        <TranslatedText style={styles.title}>Creating Your Perfect Itinerary</TranslatedText>
        <TranslatedText style={styles.subtitle}>
          Our AI is analyzing your preferences and finding the best local experiences...
        </TranslatedText>
        
        <View style={styles.progressContainer}>
          <View style={styles.progressBar}>
            <View style={styles.progressFill} />
          </View>
          <TranslatedText style={styles.progressText}>Almost ready!</TranslatedText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  content: {
    alignItems: 'center',
    maxWidth: 300,
  },
  spinner: {
    marginBottom: 32,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 16,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: '#7f8c8d',
    marginBottom: 48,
    textAlign: 'center',
    lineHeight: 22,
  },
  progressContainer: {
    width: '100%',
    alignItems: 'center',
  },
  progressBar: {
    width: '100%',
    height: 4,
    backgroundColor: '#ecf0f1',
    borderRadius: 2,
    marginBottom: 12,
    overflow: 'hidden',
  },
  progressFill: {
    width: '75%',
    height: '100%',
    backgroundColor: '#3498db',
    borderRadius: 2,
  },
  progressText: {
    fontSize: 14,
    color: '#95a5a6',
  },
});
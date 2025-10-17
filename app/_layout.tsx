import { Stack } from "expo-router";
import {
  useFonts,
  Poppins_400Regular,
  Poppins_600SemiBold,
  Poppins_700Bold,
} from "@expo-google-fonts/poppins";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState } from "react";
import { LanguageProvider } from "../lib/LanguageContext";
import { MultilingualProvider } from "../lib/MultilingualContext";
import { View, Text } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

// Keep the splash screen visible while we fetch resources
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [isReady, setIsReady] = useState(false);
  const [loaded, error] = useFonts({
    Poppins: Poppins_400Regular,
    "Poppins-SemiBold": Poppins_600SemiBold,
    "Poppins-Bold": Poppins_700Bold,
  });

  // Clear corrupted navigation state on startup (only once)
  useEffect(() => {
    const clearCorruptedState = async () => {
      try {
        // Clear potentially corrupted navigation state
        await AsyncStorage.removeItem("EXPO_ROUTER_NAVIGATION_STATE");
        console.log("Navigation state reset");
      } catch (e) {
        console.error("Failed to reset navigation state", e);
      } finally {
        setIsReady(true);
      }
    };
    
    clearCorruptedState();
  }, []);

  useEffect(() => {
    if ((loaded || error) && isReady) {
      SplashScreen.hideAsync();
    }
  }, [loaded, error, isReady]);

  if (!loaded || !isReady) {
    return null;
  }

  return (
    <MultilingualProvider>
      <LanguageProvider>
        <Stack
          initialRouteName="index"
          screenOptions={{
            headerShown: false,
            animation: "slide_from_right",
          }}
        >
          <Stack.Screen name="index" options={{ title: "Welcome" }} />
          <Stack.Screen name="welcome" options={{ title: "Name" }} />
          <Stack.Screen name="location" options={{ title: "Location" }} />
          <Stack.Screen name="language" options={{ title: "Language" }} />
          <Stack.Screen name="questions" options={{ title: "Questions" }} />
          <Stack.Screen name="loading" options={{ title: "Loading" }} />
          <Stack.Screen name="dashboard" options={{ title: "Dashboard" }} />
          <Stack.Screen name="history" options={{ title: "History" }} />
          <Stack.Screen name="itinerary" options={{ title: "Itinerary" }} />
          <Stack.Screen name="place-viewer" options={{ title: "Place Viewer" }} />
        </Stack>
      </LanguageProvider>
    </MultilingualProvider>
  );
}

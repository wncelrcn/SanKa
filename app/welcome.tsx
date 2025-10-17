import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
} from "react-native";
import { router } from "expo-router";
import { useState, useEffect } from "react";
import { userService } from "../lib/database";
import { storageService } from "../lib/storage";

export default function WelcomeScreen() {
  const [userName, setUserName] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoginMode, setIsLoginMode] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    checkExistingUser();
  }, []);

  const checkExistingUser = async () => {
    try {
      const userId = await storageService.getUserId();
      const isOnboardingComplete = await storageService.isOnboardingComplete();
      
      if (userId && isOnboardingComplete) {
        // User already exists and completed onboarding, skip to dashboard
        // router.replace("/dashboard");
        router.replace("/chatbot");
      }
    } catch (error) {
      console.error("Error checking stored user:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogin = async () => {
    if (userName.trim().length === 0 || isSaving) {
      return;
    }

    setIsSaving(true);
    setErrorMessage("");
    try {
      // Try to find existing user by name
      const { data: user, error } = await userService.getUserByName(userName.trim());
      
      if (error || !user) {
        setErrorMessage("Username not found. Please check your name or create a new account.");
        return;
      }

      // Store user data locally
      await storageService.setUserId(user.id);
      await storageService.setUserName(user.name);
      await storageService.setOnboardingComplete(true);
      
      // Navigate to dashboard
      // router.replace("/dashboard");
      router.replace("/chatbot");
    } catch (error) {
      console.error("Error logging in:", error);
      setErrorMessage("An error occurred. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleContinue = async () => {
    if (userName.trim().length === 0 || isSaving) {
      return;
    }

    if (isLoginMode) {
      handleLogin();
      return;
    }

    setIsSaving(true);
    setErrorMessage("");
    try {
      // Check if username already exists
      const { data: existingUser } = await userService.getUserByName(userName.trim());
      
      if (existingUser) {
        setErrorMessage("This username is already taken. Please choose a different name or login.");
        return;
      }

      // Create user in database
      const { data: user, error } = await userService.createUser(userName.trim());
      
      if (error || !user) {
        console.error("Error creating user:", error);
        setErrorMessage("Failed to create user. Please try again.");
        return;
      }

      // Store user data locally
      await storageService.setUserId(user.id);
      await storageService.setUserName(user.name);
      
      // Navigate to the location screen
      router.replace("/location");
    } catch (error) {
      console.error("Error saving user:", error);
      setErrorMessage("An error occurred. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header Section */}
        <View style={styles.headerSection}>
          <Image
            source={require("../assets/logo/logo-sanka.png")}
            style={styles.emoji}
            resizeMode="contain"
          />
          
          <Text style={styles.subtitle}>
            Let's get to know you better.{"\n"}We're excited to help you
            explore!
          </Text>
        </View>

        {/* Input Section */}
        <View style={styles.inputSection}>
          <Text style={styles.sectionTitle}>
            {isLoginMode ? "Enter your username" : "What should we call you?"}
          </Text>
          <TextInput
            style={styles.textInput}
            placeholder="Enter your name"
            placeholderTextColor="#94a3b8"
            value={userName}
            onChangeText={(text) => {
              setUserName(text);
              setErrorMessage(""); // Clear error when user types
            }}
            autoFocus={false}
            autoCapitalize="words"
            returnKeyType="done"
            onSubmitEditing={handleContinue}
          />
          {errorMessage ? (
            <Text style={styles.errorText}>{errorMessage}</Text>
          ) : null}
        </View>

        {/* Spacer to push button to bottom */}
        <View style={styles.spacer} />

        {/* Continue Button */}
        <TouchableOpacity
          style={[
            styles.continueButton,
            (userName.trim().length === 0 || isSaving) && styles.continueButtonDisabled,
          ]}
          onPress={handleContinue}
          disabled={userName.trim().length === 0 || isSaving}
        >
          <Text style={styles.continueButtonText}>
            {isSaving 
              ? (isLoginMode ? "Logging in..." : "Creating your profile...") 
              : (isLoginMode 
                ? "Login" 
                : `Let's Get Started ${userName.trim() ? userName.trim().split(" ")[0] + "!" : ""}`
              )
            }
          </Text>
        </TouchableOpacity>

        {/* Already have account link */}
        <TouchableOpacity 
          style={styles.switchModeButton}
          onPress={() => {
            setIsLoginMode(!isLoginMode);
            setErrorMessage("");
            setUserName("");
          }}
        >
          <Text style={styles.switchModeText}>
            {isLoginMode ? "Don't have an account? Sign up" : "Already have an account? Login"}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: "#f8fafc",
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    fontSize: 16,
    color: "#64748b",
    fontFamily: "Poppins",
  },
  scrollContent: {
    flexGrow: 1,
    padding: 24,
    paddingTop: 80,
  },
  headerSection: {
    alignItems: "center",
    marginBottom: 60,
    marginTop: "40%",
    width: '100%',
  },
  emoji: {
    width: 120,
    height: 60,
    marginBottom: 24,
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
  inputSection: {
    marginBottom: 32,
    width: '100%',
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1e293b",
    marginBottom: 20,
    fontFamily: "Poppins-Bold",
  },
  textInput: {
    backgroundColor: "white",
    padding: 18,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#e2e8f0",
    fontSize: 18,
    marginBottom: 12,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    fontFamily: "Poppins",
    color: "#1e293b",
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
  continueButton: {
    backgroundColor: "#51B4EB",
    paddingVertical: 18,
    borderRadius: 12,
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    marginBottom: 10,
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
  errorText: {
    color: "#ef4444",
    fontSize: 14,
    marginTop: 8,
    fontFamily: "Poppins",
    textAlign: "center",
  },
  switchModeButton: {
    paddingVertical: 12,
    alignItems: "center",
    marginBottom: 30,
  },
  switchModeText: {
    color: "#51B4EB",
    fontSize: 14,
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
    textDecorationLine: "underline",
  },
});

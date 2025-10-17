import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import TranslatedText from "../components/TranslatedText";
import { useLanguage } from "../lib/LanguageContext";
import { storageService } from "../lib/storage";

interface Language {
  code: string;
  name: string;
  nativeName: string;
  flag: string;
}

// Philippine Languages/Dialects (Prioritized)
const philippineLanguages: Language[] = [
  { code: "tl", name: "Tagalog", nativeName: "Tagalog", flag: "🇵🇭" },
  { code: "en-PH", name: "English", nativeName: "English", flag: "🇺🇸" },
  { code: "ceb", name: "Cebuano", nativeName: "Bisaya", flag: "🇵🇭" },
  { code: "ilo", name: "Ilocano", nativeName: "Ilokano", flag: "🇵🇭" },
  { code: "hil", name: "Hiligaynon", nativeName: "Hiligaynon", flag: "🇵🇭" },
  { code: "war", name: "Waray", nativeName: "Winaray", flag: "🇵🇭" },
  { code: "pam", name: "Kapampangan", nativeName: "Kapampangan", flag: "🇵🇭" },
  { code: "pag", name: "Pangasinan", nativeName: "Pangasinan", flag: "🇵🇭" },
  { code: "bcl", name: "Bikol", nativeName: "Bikol", flag: "🇵🇭" },
];

// Major International Languages
const internationalLanguages: Language[] = [
  { code: "es", name: "Spanish", nativeName: "Español", flag: "🇪🇸" },
  { code: "zh", name: "Chinese", nativeName: "中文", flag: "🇨🇳" },
  { code: "ja", name: "Japanese", nativeName: "日本語", flag: "🇯🇵" },
  { code: "ko", name: "Korean", nativeName: "한국어", flag: "🇰🇷" },
  { code: "fr", name: "French", nativeName: "Français", flag: "🇫🇷" },
  { code: "de", name: "German", nativeName: "Deutsch", flag: "🇩🇪" },
];

export default function LanguageScreen() {
  const [selectedLanguage, setSelectedLanguage] = useState<string>("");
  const [userName, setUserName] = useState("");
  const [isTranslating, setIsTranslating] = useState(false);
  const { language, setLanguage, isLoading } = useLanguage();

  useEffect(() => {
    getUserName();
    checkExistingLanguage();
  }, []);

  useEffect(() => {
    // Update the selected language when the context language changes
    if (language) {
      setSelectedLanguage(language);
    }
  }, [language]);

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

  const checkExistingLanguage = async () => {
    try {
      const storedLanguage = await AsyncStorage.getItem("userLanguage");
      if (storedLanguage) {
        setSelectedLanguage(storedLanguage);
      } else {
        // Default to English
        setSelectedLanguage("en-PH");
      }
    } catch (error) {
      console.error("Error checking stored language:", error);
    }
  };

  const handleLanguageSelect = async (languageCode: string) => {
    if (languageCode === selectedLanguage) return;

    setIsTranslating(true);
    setSelectedLanguage(languageCode);

    try {
      // Update the language in the context
      await setLanguage(languageCode);
      await AsyncStorage.setItem("userLanguage", languageCode);
    } catch (error) {
      console.error("Error saving language:", error);
    } finally {
      setIsTranslating(false);
    }
  };

  const handleContinue = () => {
    // Return to chatbot
    router.push("/chatbot");
  };

  const handleSkip = () => {
    // Go back to chatbot
    router.push("/chatbot");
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
            <Image
              source={require("../assets/sansan/sansan-translate.png")}
              style={{ width: 120, height: 120 }}
              resizeMode="contain"
            />
          </View>
          <TranslatedText style={styles.greeting}>
            {userName
              ? `Almost there, ${userName.split(" ")[0]}!`
              : "Choose Your Language"}
          </TranslatedText>
          <TranslatedText style={styles.subtitle}>
            Select your preferred language. We'll use this throughout the app.
          </TranslatedText>
        </View>

        {/* Philippine Languages Section */}
        <View style={styles.section}>
          <TranslatedText style={styles.sectionTitle}>
            🇵🇭 Philippine Languages
          </TranslatedText>
          <View style={styles.languageGrid}>
            {philippineLanguages.map((language) => (
              <TouchableOpacity
                key={language.code}
                style={[
                  styles.languageCard,
                  selectedLanguage === language.code &&
                    styles.selectedLanguageCard,
                ]}
                onPress={() => handleLanguageSelect(language.code)}
              >
                <Text style={styles.languageFlag}>{language.flag}</Text>
                <Text
                  style={[
                    styles.languageName,
                    selectedLanguage === language.code &&
                      styles.selectedLanguageName,
                  ]}
                >
                  {language.name}
                </Text>
                <Text
                  style={[
                    styles.languageNative,
                    selectedLanguage === language.code &&
                      styles.selectedLanguageNative,
                  ]}
                >
                  {language.nativeName}
                </Text>
                {selectedLanguage === language.code && (
                  <View style={styles.checkmark}>
                    <Ionicons
                      name="checkmark-circle"
                      size={24}
                      color="#51B4EB"
                    />
                  </View>
                )}
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* International Languages Section */}
        <View style={styles.section}>
          <TranslatedText style={styles.sectionTitle}>
            🌍 Other Languages
          </TranslatedText>
          <View style={styles.languageGrid}>
            {internationalLanguages.map((language) => (
              <TouchableOpacity
                key={language.code}
                style={[
                  styles.languageCard,
                  selectedLanguage === language.code &&
                    styles.selectedLanguageCard,
                ]}
                onPress={() => handleLanguageSelect(language.code)}
              >
                <Text style={styles.languageFlag}>{language.flag}</Text>
                <Text
                  style={[
                    styles.languageName,
                    selectedLanguage === language.code &&
                      styles.selectedLanguageName,
                  ]}
                >
                  {language.name}
                </Text>
                <Text
                  style={[
                    styles.languageNative,
                    selectedLanguage === language.code &&
                      styles.selectedLanguageNative,
                  ]}
                >
                  {language.nativeName}
                </Text>
                {selectedLanguage === language.code && (
                  <View style={styles.checkmark}>
                    <Ionicons
                      name="checkmark-circle"
                      size={24}
                      color="#51B4EB"
                    />
                  </View>
                )}
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Info Note */}
        <View style={styles.infoBox}>
          <Ionicons name="information-circle" size={20} color="#64748b" />
          <TranslatedText style={styles.infoText}>
            You can change your language preference anytime in settings
          </TranslatedText>
        </View>
      </ScrollView>

      {/* Bottom Buttons */}
      <View style={styles.buttonContainer}>
        {isTranslating || isLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#51B4EB" />
            <TranslatedText style={styles.loadingText}>
              Applying language settings...
            </TranslatedText>
          </View>
        ) : (
          <>
            <TouchableOpacity
              style={[
                styles.continueButton,
                !selectedLanguage && styles.continueButtonDisabled,
              ]}
              onPress={handleContinue}
              disabled={!selectedLanguage}
            >
              <TranslatedText style={styles.continueButtonText}>
                Continue to Dashboard
              </TranslatedText>
            </TouchableOpacity>

            <TouchableOpacity style={styles.skipButton} onPress={handleSkip}>
              <TranslatedText style={styles.skipButtonText}>
                Skip for now
              </TranslatedText>
            </TouchableOpacity>
          </>
        )}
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
    marginBottom: 40,
  },
  iconContainer: {
    width: 140,
    height: 140,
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
    fontSize: 28,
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
  section: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1e293b",
    marginBottom: 20,
    fontFamily: "Poppins-Bold",
  },
  languageGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 12,
  },
  languageCard: {
    backgroundColor: "white",
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#e2e8f0",
    padding: 16,
    width: "48%",
    alignItems: "center",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    marginBottom: 8,
    minHeight: 120,
    justifyContent: "center",
    position: "relative",
  },
  selectedLanguageCard: {
    borderColor: "#51B4EB",
    backgroundColor: "#e0f2fe",
    elevation: 4,
    shadowOpacity: 0.2,
  },
  languageFlag: {
    fontSize: 32,
    marginBottom: 8,
  },
  languageName: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1e293b",
    textAlign: "center",
    fontFamily: "Poppins-SemiBold",
    marginBottom: 4,
  },
  selectedLanguageName: {
    color: "#51B4EB",
    fontWeight: "700",
  },
  languageNative: {
    fontSize: 13,
    color: "#64748b",
    textAlign: "center",
    fontFamily: "Poppins",
  },
  selectedLanguageNative: {
    color: "#0284c7",
    fontWeight: "500",
  },
  checkmark: {
    position: "absolute",
    top: 8,
    right: 8,
  },
  infoBox: {
    backgroundColor: "#f1f5f9",
    padding: 16,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
    marginBottom: 20,
  },
  infoText: {
    fontSize: 13,
    color: "#64748b",
    marginLeft: 12,
    flex: 1,
    fontFamily: "Poppins",
    lineHeight: 20,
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
  loadingContainer: {
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: "#51B4EB",
    textAlign: "center",
    fontFamily: "Poppins",
  },
});

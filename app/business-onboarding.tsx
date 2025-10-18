import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  Dimensions,
  Platform,
  Image,
} from "react-native";
import { useState, useRef } from "react";
import { router } from "expo-router";
import { randomUUID } from "expo-crypto";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { decode } from "base64-arraybuffer";
import { supabase } from "../lib/supabase";
import { storageService } from "../lib/storage";
import TranslatedText from "../components/TranslatedText";
import MapView, { Marker, PROVIDER_GOOGLE } from "react-native-maps";
import * as Location from "expo-location";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

const PAGES = [
  {
    title: "Basic Information",
    subtitle: "Tell us about your business",
    fields: [
      "name",
      "category",
      "businessRegistration",
      "taxId",
      "operatingLicense",
    ],
  },
  {
    title: "Location Details",
    subtitle: "Where can customers find you?",
    fields: ["address", "location"],
  },
  {
    title: "Business Profile",
    subtitle: "Help customers know more about you",
    fields: ["about", "whats_include", "price_range"],
  },
];

export default function BusinessOnboarding() {
  const [currentPage, setCurrentPage] = useState(0);
  const [selectedPlan, setSelectedPlan] = useState<"basic" | "pro" | null>(
    null
  );
  const [formData, setFormData] = useState({
    name: "",
    category: "",
    address: "",
    location: "",
    latitude: null as number | null,
    longitude: null as number | null,
    about: "",
    whats_include: "",
    price_range: "",
    businessRegistration: null as string | null,
    taxId: null as string | null,
    operatingLicense: null as string | null,
  });
  const [loading, setLoading] = useState(false);
  const [locationPermission, setLocationPermission] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [uploadedImageFilename, setUploadedImageFilename] = useState<
    string | null
  >(null);
  const mapRef = useRef<MapView>(null);

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert(
        "Permission needed",
        "Please grant camera roll permissions to upload an image."
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [16, 9],
      quality: 0.8,
      base64: true,
    });

    if (!result.canceled) {
      setSelectedImage(result.assets[0].uri);
      // Store the base64 data for upload
      if (result.assets[0].base64) {
        try {
          // Get the user ID from storage service
          const userId = await storageService.getUserId();

          if (!userId) {
            console.error("Authentication error: No user ID found");
            Alert.alert("Error", "Please make sure you are logged in.");
            return;
          }

          const timestamp = new Date().getTime();
          const filename = `${timestamp}-${randomUUID()}.jpg`;

          // Upload the image to root of bucket (uniform with default places)
          const {
            data: { session },
            error: sessionError,
          } = await supabase.auth.getSession();
          if (sessionError) {
            throw new Error("Failed to get session");
          }

          const { data, error } = await supabase.storage
            .from("places-images")
            .upload(filename, decode(result.assets[0].base64), {
              contentType: "image/jpeg",
              upsert: false,
              duplex: "half",
            });

          if (error) {
            console.error("Storage error details:", error);
            throw error;
          }

          console.log("Upload successful. Filename:", filename);
          setUploadedImageFilename(filename);
          Alert.alert("Success", "Image uploaded successfully!");
        } catch (error) {
          console.error("Error uploading image:", error);
          Alert.alert(
            "Upload Failed",
            "There was an error uploading your image. Please try again. If the problem persists, contact support."
          );
          return;
        }
      }
    }
  };

  // Initial region (Philippines)
  const [mapRegion, setMapRegion] = useState({
    latitude: 14.5995,
    longitude: 120.9842,
    latitudeDelta: 0.1,
    longitudeDelta: 0.1,
  });

  // Request location permission and get current location
  const requestLocationPermission = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      setLocationPermission(status === "granted");

      if (status === "granted") {
        const location = await Location.getCurrentPositionAsync({});
        const newRegion = {
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
          latitudeDelta: 0.01,
          longitudeDelta: 0.01,
        };
        setMapRegion(newRegion);
        setFormData((prev) => ({
          ...prev,
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
        }));
        mapRef.current?.animateToRegion(newRegion);
      }
    } catch (error) {
      console.error("Error getting location:", error);
    }
  };

  // Handle map press to update marker position
  const handleMapPress = (event: any) => {
    const { latitude, longitude } = event.nativeEvent.coordinate;
    setFormData((prev) => ({
      ...prev,
      latitude,
      longitude,
    }));
  };

  const updateFormData = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async () => {
    setLoading(true);
    try {
      const userId = await storageService.getUserId();
      if (!userId) {
        Alert.alert("Error", "User not found");
        return;
      }

      // Ensure coordinates are selected
      if (!formData.latitude || !formData.longitude) {
        Alert.alert(
          "Error",
          "Please select your business location on the map."
        );
        return;
      }

      // Format whats_include as comma-separated string
      const formattedWhatsInclude = formData.whats_include
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
        .join(",");

      // First update user as partner
      const { error: userError } = await supabase
        .from("users")
        .update({ partner: true })
        .eq("id", userId);

      if (userError) throw userError;

      // Generate a new UUID for the place
      const placeId = randomUUID();

      // Create new place entry (without image_url - we'll use places_images table)
      const { error: placeError } = await supabase.from("places").insert({
        id: placeId,
        user_id: userId, // Reference to the user
        name: formData.name,
        category: formData.category,
        address: formData.address,
        latitude: formData.latitude,
        longitude: formData.longitude,
        about: formData.about,
        whats_included: formattedWhatsInclude,
        price_range: formData.price_range,
        location: formData.location,
        created_at: new Date().toISOString(),
      });

      if (placeError) {
        // Revert user partner status if place creation fails
        await supabase
          .from("users")
          .update({ partner: false })
          .eq("id", userId);

        throw placeError;
      }

      // If image was uploaded, add it to places_images table (uniform with default places)
      if (uploadedImageFilename) {
        const { error: imageError } = await supabase
          .from("places_images")
          .insert({
            place_id: placeId,
            path: uploadedImageFilename,
            filename: uploadedImageFilename,
            is_primary: true,
            display_order: 0,
            created_at: new Date().toISOString(),
          });

        if (imageError) {
          console.error("Error inserting image metadata:", imageError);
          // Don't fail the whole process if image insertion fails
        }
      }

      // Show success page
      setCurrentPage(4);
    } catch (error) {
      console.error("Error submitting business details:", error);
      Alert.alert(
        "Error",
        error instanceof Error
          ? error.message
          : "Failed to submit business details. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const validateCurrentPage = () => {
    if (currentPage >= 3) return true;

    const page = PAGES[currentPage];
    if (!page || !page.fields) return false;

    return page.fields.every((field) => {
      const value = formData[field as keyof typeof formData];
      return typeof value === "string" && value.trim().length > 0;
    });
  };

  const handleNext = () => {
    if (!validateCurrentPage()) {
      Alert.alert("Error", "Please fill in all fields");
      return;
    }

    if (currentPage === 2) {
      // Move to Payment Options page
      setCurrentPage((prev) => prev + 1);
      return;
    }
    setCurrentPage((prev) => prev + 1);
  };

  const renderPageIndicator = () => (
    <View style={styles.pageIndicator}>
      {[...PAGES, { title: "Payment Options" }, { title: "Success" }].map(
        (_, index) => (
          <View
            key={index}
            style={[
              styles.dot,
              index === currentPage && styles.activeDot,
              index < currentPage && styles.completedDot,
            ]}
          />
        )
      )}
    </View>
  );

  const renderInputField = (
    field: string,
    placeholder: string,
    helper?: string
  ) => (
    <View style={styles.inputGroup} key={field}>
      <TranslatedText style={styles.label}>{placeholder}</TranslatedText>
      {helper && <Text style={styles.helperText}>{helper}</Text>}
      <TextInput
        style={[
          styles.input,
          field === "about" && styles.textArea,
          field === "whats_include" && styles.textArea,
        ]}
        value={formData[field as keyof typeof formData]?.toString()}
        onChangeText={(value) => updateFormData(field, value)}
        placeholder={placeholder}
        placeholderTextColor="#94a3b8"
        multiline={field === "about" || field === "whats_include"}
        numberOfLines={field === "about" || field === "whats_include" ? 4 : 1}
      />
      {field === "address" && formData.latitude && formData.longitude && (
        <Text style={styles.coordsText}>
          Coordinates: {formData.latitude}, {formData.longitude}
        </Text>
      )}
    </View>
  );

  const renderImageUpload = () => (
    <View style={styles.inputGroup}>
      <TranslatedText style={styles.label}>Business Image</TranslatedText>
      <TranslatedText style={styles.helperText}>
        Upload a high-quality image of your business (16:9 aspect ratio
        recommended)
      </TranslatedText>
      <TouchableOpacity style={styles.imageUploadButton} onPress={pickImage}>
        {selectedImage ? (
          <Image
            source={{ uri: selectedImage }}
            style={styles.selectedImage}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.uploadPlaceholder}>
            <Ionicons name="cloud-upload-outline" size={32} color="#94a3b8" />
            <TranslatedText style={styles.uploadText}>
              Tap to upload image
            </TranslatedText>
          </View>
        )}
      </TouchableOpacity>
    </View>
  );

  const pickDocument = async (field: string) => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert(
        "Permission needed",
        "Please grant document access permissions to upload files."
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images", "videos"],
      allowsEditing: false,
      quality: 1,
    });

    if (!result.canceled) {
      updateFormData(field, result.assets[0].uri);
    }
  };

  const renderDocumentUpload = (
    field: string,
    label: string,
    helper: string
  ) => (
    <View style={styles.inputGroup} key={field}>
      <TranslatedText style={styles.label}>{label}</TranslatedText>
      <TranslatedText style={styles.helperText}>{helper}</TranslatedText>
      <TouchableOpacity
        style={styles.documentUploadButton}
        onPress={() => pickDocument(field)}
      >
        <View style={styles.uploadPlaceholder}>
          <Ionicons
            name={
              formData[field as keyof typeof formData]
                ? "document"
                : "document-outline"
            }
            size={32}
            color={
              formData[field as keyof typeof formData] ? "#51B4EB" : "#94a3b8"
            }
          />
          <TranslatedText
            style={[
              styles.uploadText,
              formData[field as keyof typeof formData]
                ? styles.uploadTextSuccess
                : null,
            ]}
          >
            {formData[field as keyof typeof formData]
              ? "Document uploaded"
              : "Tap to upload document"}
          </TranslatedText>
        </View>
      </TouchableOpacity>
    </View>
  );

  const renderPaymentOptionsPage = () => (
    <ScrollView
      style={styles.content}
      contentContainerStyle={styles.pricingContainer}
    >
      <TranslatedText style={styles.pricingTitle}>
        Choose your Plan
      </TranslatedText>
      <TranslatedText style={styles.pricingSubtitle}>
        Choose a plan that fits your business goals and scale.
      </TranslatedText>

      <View style={styles.plansGrid}>
        {/* Basic Plan */}
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => setSelectedPlan("basic")}
          style={[
            styles.planCard,
            selectedPlan === "basic" && styles.planCardSelected,
          ]}
        >
          <View style={styles.planSelectRow}>
            <View style={styles.planSelectLeft}>
              <TranslatedText style={styles.planTitle}>Basic</TranslatedText>
              <TranslatedText style={styles.planFor}>
                For Business Owners
              </TranslatedText>
            </View>
            <Ionicons
              name={
                selectedPlan === "basic"
                  ? "radio-button-on"
                  : "radio-button-off"
              }
              size={22}
              color={selectedPlan === "basic" ? "#51B4EB" : "#94a3b8"}
            />
          </View>
          <TranslatedText style={styles.planPrice}>₱300</TranslatedText>
          <TranslatedText style={styles.planMeta}>One-time fee</TranslatedText>
          <View style={styles.planDivider} />
          <View style={styles.planFeatures}>
            <View style={styles.featureItem}>
              <Ionicons name="checkmark-circle" size={18} color="#22c55e" />
              <TranslatedText style={styles.featureText}>
                Basic listing only for SanKa
              </TranslatedText>
            </View>
            <View style={styles.featureItem}>
              <Ionicons name="trending-up" size={18} color="#64748b" />
              <TranslatedText style={styles.featureText}>
                For you to grow your business
              </TranslatedText>
            </View>
            <View style={[styles.featureItem, styles.featureWarning]}>
              <Ionicons name="alert-circle" size={18} color="#ef4444" />
              <TranslatedText
                style={[styles.featureText, styles.featureWarningText]}
              >
                Business Analytics Dashboard not available
              </TranslatedText>
            </View>
          </View>
        </TouchableOpacity>

        {/* Pro Plan */}
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => setSelectedPlan("pro")}
          style={[
            styles.planCard,
            styles.planCardEmphasis,
            selectedPlan === "pro" && styles.planCardSelected,
          ]}
        >
          <View style={styles.planSelectRow}>
            <View style={styles.badge}>
              <TranslatedText style={styles.badgeText}>
                Most Popular
              </TranslatedText>
            </View>
            <View style={styles.planSelectLeft}>
              <TranslatedText style={styles.planTitle}>Pro</TranslatedText>
              <TranslatedText style={styles.planFor}>
                For Business Owners
              </TranslatedText>
            </View>
            <Ionicons
              name={
                selectedPlan === "pro" ? "radio-button-on" : "radio-button-off"
              }
              size={22}
              color={selectedPlan === "pro" ? "#51B4EB" : "#94a3b8"}
            />
          </View>
          <TranslatedText style={styles.planPrice}>₱399</TranslatedText>
          <TranslatedText style={styles.planMeta}>per month</TranslatedText>
          <View style={styles.planDivider} />
          <View style={styles.planFeatures}>
            <View style={styles.featureItem}>
              <Ionicons name="star" size={18} color="#f59e0b" />
              <TranslatedText style={styles.featureText}>
                Featured business placement on Explore Page
              </TranslatedText>
            </View>
            <View style={styles.featureItem}>
              <Ionicons name="analytics" size={18} color="#51B4EB" />
              <TranslatedText style={styles.featureText}>
                Access our AI-powered Business Analytics Dashboard
              </TranslatedText>
            </View>
          </View>
        </TouchableOpacity>

        {/* Commission Plan */}
        <View style={[styles.planCard, styles.planCardNote]}>
          <View style={styles.planHeader}>
            <TranslatedText style={styles.planTitle}>Commission</TranslatedText>
            <TranslatedText style={styles.planFor}>
              For Business Owners
            </TranslatedText>
          </View>
          <TranslatedText style={styles.planPrice}>5% cut</TranslatedText>
          <TranslatedText style={styles.planMeta}>
            after ₱10,000 worth of bookings
          </TranslatedText>
          <View style={styles.planDivider} />
          <View style={styles.planFeatures}>
            <View style={styles.featureItem}>
              <Ionicons name="options" size={18} color="#64748b" />
              <TranslatedText style={styles.featureText}>
                Flexible
              </TranslatedText>
            </View>
            <View style={styles.featureItem}>
              <Ionicons name="speedometer" size={18} color="#22c55e" />
              <TranslatedText style={styles.featureText}>
                Performance-based
              </TranslatedText>
            </View>
          </View>
        </View>
      </View>

      <TranslatedText style={styles.pricingNote}>
        You can change plans anytime in your Business Dashboard.
      </TranslatedText>

      <TouchableOpacity
        style={[
          styles.submitButton,
          (!selectedPlan || loading) && styles.submitButtonDisabled,
          { marginTop: 8 },
        ]}
        onPress={handleSubmit}
        disabled={!selectedPlan || loading}
      >
        <TranslatedText style={styles.submitButtonText}>
          Confirm Plan & Submit
        </TranslatedText>
      </TouchableOpacity>
    </ScrollView>
  );

  const renderSuccessPage = () => (
    <View style={styles.successContainer}>
      <Image
        source={require("../assets/sansan/sansan-business.png")}
        style={styles.successIcon}
        resizeMode="contain"
      />
      <TranslatedText style={styles.successTitle}>
        You are now a SanKa Partner!
      </TranslatedText>
      <TranslatedText style={styles.successText}>
        You're now part of our growing community. Let's start reaching more
        customers together!
      </TranslatedText>
      <TouchableOpacity
        style={styles.submitButton}
        onPress={() => router.replace("/business-dashboard")}
      >
        <TranslatedText style={styles.submitButtonText}>
          Go to Business Dashboard
        </TranslatedText>
      </TouchableOpacity>
    </View>
  );

  const renderPage = () => {
    if (currentPage === 4) {
      return renderSuccessPage();
    }
    if (currentPage === 3) {
      return renderPaymentOptionsPage();
    }

    const page = PAGES[currentPage];
    return (
      <ScrollView style={styles.content}>
        <TranslatedText style={styles.subtitle}>{page.subtitle}</TranslatedText>

        <View style={styles.form}>
          {currentPage === 0 && (
            <>
              {renderInputField("name", "Business Name")}
              {renderInputField("category", "Business Category")}
              {renderDocumentUpload(
                "businessRegistration",
                "Business Registration Certificate",
                "Upload a clear photo or scan of your business registration certificate"
              )}
              {renderDocumentUpload(
                "taxId",
                "Tax ID Document",
                "Upload a clear photo or scan of your tax identification document"
              )}
              {renderDocumentUpload(
                "operatingLicense",
                "Operating License",
                "Upload a clear photo or scan of your business operating license"
              )}
            </>
          )}

          {currentPage === 1 && (
            <>
              {renderInputField("address", "Street Address")}
              {renderInputField("location", "Location/Area")}

              <View style={styles.mapContainer}>
                <TranslatedText style={styles.label}>
                  Select Location on Map
                </TranslatedText>
                <TouchableOpacity
                  style={styles.getCurrentLocation}
                  onPress={requestLocationPermission}
                >
                  <Ionicons name="locate" size={20} color="white" />
                  <TranslatedText style={styles.getCurrentLocationText}>
                    Use Current Location
                  </TranslatedText>
                </TouchableOpacity>
                <MapView
                  ref={mapRef}
                  style={styles.map}
                  provider={PROVIDER_GOOGLE}
                  initialRegion={mapRegion}
                  onPress={handleMapPress}
                >
                  {formData.latitude && formData.longitude && (
                    <Marker
                      coordinate={{
                        latitude: formData.latitude,
                        longitude: formData.longitude,
                      }}
                    />
                  )}
                </MapView>
                {formData.latitude && formData.longitude && (
                  <Text style={styles.coordsText}>
                    Selected coordinates: {formData.latitude.toFixed(6)},{" "}
                    {formData.longitude.toFixed(6)}
                  </Text>
                )}
              </View>
            </>
          )}

          {currentPage === 2 && (
            <>
              {renderImageUpload()}
              {renderInputField("about", "About Your Business")}
              {renderInputField(
                "whats_include",
                "What's Included",
                "List items separated by commas (e.g., WiFi, Parking, Breakfast)"
              )}
              {renderInputField(
                "price_range",
                "Price Range",
                "e.g., ₱1,000 - ₱2,000"
              )}
            </>
          )}
        </View>
      </ScrollView>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        {currentPage < 4 && (
          <TouchableOpacity
            onPress={() =>
              currentPage > 0
                ? setCurrentPage((prev) => prev - 1)
                : router.back()
            }
            style={styles.backButton}
          >
            <Ionicons name="arrow-back" size={24} color="#2c3e50" />
          </TouchableOpacity>
        )}
        <TranslatedText style={styles.title}>
          {currentPage === 4
            ? "Success"
            : currentPage === 3
            ? "Payment Options"
            : PAGES[currentPage].title}
        </TranslatedText>
      </View>

      {renderPageIndicator()}
      {renderPage()}

      {currentPage < 4 && currentPage !== 3 && (
        <View style={styles.footer}>
          <TouchableOpacity
            style={[
              styles.submitButton,
              loading && styles.submitButtonDisabled,
            ]}
            onPress={handleNext}
            disabled={loading || !validateCurrentPage()}
          >
            <TranslatedText style={styles.submitButtonText}>
              {loading
                ? "Submitting..."
                : currentPage === 2
                ? "Continue to Payment Options"
                : "Continue"}
            </TranslatedText>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  imageUploadButton: {
    width: "100%",
    height: 200,
    backgroundColor: "white",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    overflow: "hidden",
  },
  documentUploadButton: {
    width: "100%",
    height: 100,
    backgroundColor: "white",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    overflow: "hidden",
  },
  uploadTextSuccess: {
    color: "#51B4EB",
  },
  selectedImage: {
    width: "100%",
    height: "100%",
  },
  uploadPlaceholder: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  uploadText: {
    fontSize: 14,
    color: "#94a3b8",
    fontFamily: "Poppins",
  },
  mapContainer: {
    marginTop: 16,
    gap: 8,
  },
  map: {
    width: "100%",
    height: 300,
    borderRadius: 12,
  },
  getCurrentLocation: {
    position: "absolute",
    top: 40,
    right: 10,
    backgroundColor: "#51B4EB",
    padding: 8,
    borderRadius: 8,
    zIndex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  getCurrentLocationText: {
    color: "white",
    fontSize: 12,
    fontFamily: "Poppins",
  },
  container: {
    flex: 1,
    backgroundColor: "#f8f9fa",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: 60,
    paddingHorizontal: 20,
    paddingBottom: 20,
    backgroundColor: "white",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  backButton: {
    padding: 8,
    marginRight: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: "600",
    color: "#2c3e50",
    fontFamily: "Poppins-SemiBold",
  },
  pageIndicator: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 20,
    backgroundColor: "white",
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#e2e8f0",
  },
  activeDot: {
    width: 24,
    backgroundColor: "#51B4EB",
  },
  completedDot: {
    backgroundColor: "#51B4EB",
  },
  content: {
    flex: 1,
    padding: 20,
  },
  subtitle: {
    fontSize: 16,
    color: "#64748b",
    marginBottom: 24,
    fontFamily: "Poppins",
    textAlign: "center",
  },
  form: {
    gap: 20,
  },
  inputGroup: {
    gap: 8,
  },
  label: {
    fontSize: 14,
    color: "#475569",
    fontFamily: "Poppins-SemiBold",
  },
  helperText: {
    fontSize: 12,
    color: "#64748b",
    fontFamily: "Poppins",
    fontStyle: "italic",
  },
  input: {
    backgroundColor: "white",
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: "#1e293b",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    fontFamily: "Poppins",
  },
  textArea: {
    minHeight: 120,
    textAlignVertical: "top",
  },
  coordsText: {
    fontSize: 12,
    color: "#64748b",
    fontFamily: "Poppins",
    marginTop: 4,
  },
  footer: {
    padding: 20,
    backgroundColor: "white",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
  },
  submitButton: {
    backgroundColor: "#51B4EB",
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
  },
  submitButtonDisabled: {
    opacity: 0.5,
  },
  submitButtonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
  successContainer: {
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    marginTop: 50,
  },
  successIcon: {
    width: 300,
    height: 300,
  },
  successTitle: {
    fontSize: 24,
    fontWeight: "600",
    color: "#2c3e50",
    fontFamily: "Poppins-SemiBold",
    marginTop: 20,
    marginBottom: 12,
    textAlign: "center",
  },
  successText: {
    fontSize: 16,
    color: "#64748b",
    fontFamily: "Poppins",
    textAlign: "center",
    marginBottom: 32,
  },
  // Pricing page styles
  pricingContainer: {
    padding: 20,
    gap: 16,
  },
  pricingTitle: {
    fontSize: 20,
    fontFamily: "Poppins-SemiBold",
    color: "#0f172a",
    textAlign: "center",
  },
  pricingSubtitle: {
    fontSize: 14,
    fontFamily: "Poppins",
    color: "#64748b",
    textAlign: "center",
    marginBottom: 8,
  },
  plansGrid: {
    gap: 16,
  },
  planCard: {
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 16,
    padding: 16,
  },
  planCardEmphasis: {
    borderColor: "#51B4EB",
    shadowColor: "#51B4EB",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 4,
  },
  planCardSelected: {
    borderColor: "#51B4EB",
    borderWidth: 2,
    backgroundColor: "#f0f9ff",
  },
  planSelectRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  planSelectLeft: {
    flexDirection: "column",
    gap: 2,
    flexShrink: 1,
  },
  planHeader: {
    marginBottom: 8,
  },
  badge: {
    alignSelf: "flex-start",
    backgroundColor: "#e0f2fe",
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 10,
    marginBottom: 8,
  },
  planCardNote: {
    opacity: 0.9,
    backgroundColor: "#f8fafc",
    borderStyle: "dashed",
  },
  badgeText: {
    color: "#0369a1",
    fontSize: 12,
    fontFamily: "Poppins-SemiBold",
  },
  planTitle: {
    fontSize: 18,
    color: "#0f172a",
    fontFamily: "Poppins-SemiBold",
  },
  planFor: {
    fontSize: 12,
    color: "#64748b",
    fontFamily: "Poppins",
  },
  planPrice: {
    fontSize: 28,
    color: "#0f172a",
    fontFamily: "Poppins-SemiBold",
    marginTop: 8,
  },
  planMeta: {
    fontSize: 12,
    color: "#64748b",
    fontFamily: "Poppins",
  },
  planDivider: {
    height: 1,
    backgroundColor: "#e2e8f0",
    marginVertical: 12,
  },
  planFeatures: {
    gap: 10,
  },
  featureItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  featureText: {
    fontSize: 14,
    color: "#0f172a",
    fontFamily: "Poppins",
  },
  featureWarning: {
    backgroundColor: "#fef2f2",
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  featureWarningText: {
    color: "#b91c1c",
  },
  pricingNote: {
    fontSize: 12,
    color: "#64748b",
    fontFamily: "Poppins",
    textAlign: "center",
    marginTop: 4,
  },
});

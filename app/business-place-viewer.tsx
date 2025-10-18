import {
  Text,
  View,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Dimensions,
  TextInput,
  Alert,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useState, useEffect } from "react";
import Constants from "expo-constants";
import * as ImagePicker from "expo-image-picker";
import { decode } from "base64-arraybuffer";
import { randomUUID } from "expo-crypto";
import TranslatedText from "../components/TranslatedText";
import { supabase } from "../lib/supabase";
import { storageService } from "../lib/storage";

const { width } = Dimensions.get("window");

export default function BusinessPlaceViewer() {
  const { id } = useLocalSearchParams();
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [place, setPlace] = useState<any>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageFilename, setImageFilename] = useState<string | null>(null);

  const handleImagePick = async () => {
    try {
      const { status } =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          "Permission needed",
          "Please grant camera roll permissions to upload an image."
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.8,
        base64: true,
      });

      if (!result.canceled && result.assets[0].base64) {
        setUploadingImage(true);
        try {
          const userId = await storageService.getUserId();
          if (!userId) {
            Alert.alert("Error", "Please make sure you are logged in.");
            return;
          }

          // Delete old image if it exists
          if (imageFilename) {
            await supabase.storage
              .from("places-images")
              .remove([imageFilename]);

            // Delete from places_images table
            await supabase.from("places_images").delete().eq("place_id", id);
          }

          // Upload new image (uniform with default places - no user folder)
          const timestamp = new Date().getTime();
          const filename = `${timestamp}-${randomUUID()}.jpg`;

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

          // Insert into places_images table (uniform approach)
          const { error: imageInsertError } = await supabase
            .from("places_images")
            .insert({
              place_id: id,
              path: filename,
              filename: filename,
              is_primary: true,
              display_order: 0,
              created_at: new Date().toISOString(),
            });

          if (imageInsertError) {
            console.error("Image metadata insert error:", imageInsertError);
            throw imageInsertError;
          }

          setImageFilename(filename);
          Alert.alert("Success", "Image updated successfully!");
        } catch (error) {
          console.error("Error uploading image:", error);
          Alert.alert(
            "Upload Failed",
            "There was an error uploading your image. Please try again."
          );
        } finally {
          setUploadingImage(false);
        }
      }
    } catch (error) {
      console.error("Error picking image:", error);
      Alert.alert("Error", "Failed to pick image. Please try again.");
      setUploadingImage(false);
    }
  };
  const [formData, setFormData] = useState({
    name: "",
    category: "",
    address: "",
    location: "",
    about: "",
    price_range: "",
    whats_included: "",
  });

  useEffect(() => {
    fetchPlaceData();
  }, [id]);

  const fetchPlaceData = async () => {
    try {
      const userId = await storageService.getUserId();
      if (!userId) {
        router.back();
        return;
      }

      const { data, error } = await supabase
        .from("places")
        .select("*")
        .eq("id", id)
        .eq("user_id", userId)
        .single();

      if (error) throw error;
      if (!data) {
        Alert.alert(
          "Error",
          "Place not found or you don't have permission to edit it."
        );
        router.back();
        return;
      }

      setPlace(data);
      setFormData({
        name: data.name || "",
        category: data.category || "",
        address: data.address || "",
        location: data.location || "",
        about: data.about || "",
        price_range: data.price_range || "",
        whats_included: data.whats_included || "",
      });

      // Fetch image from places_images table (uniform approach)
      const { data: imageData, error: imageError } = await supabase
        .from("places_images")
        .select("filename")
        .eq("place_id", id)
        .eq("is_primary", true)
        .single();

      if (!imageError && imageData) {
        setImageFilename(imageData.filename);
      }
    } catch (error) {
      console.error("Error fetching place:", error);
      Alert.alert("Error", "Failed to load place details");
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    console.log("handleSave function called");
    setSaving(true);
    try {
      // Validate required fields
      if (!formData.name || !formData.address || !formData.location) {
        Alert.alert("Error", "Name, address, and location are required");
        return;
      }

      // Format whats_included as comma-separated string
      const whatsIncluded = formData.whats_included
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
        .join(", ");

      const userId = await storageService.getUserId();
      if (!userId) {
        Alert.alert("Error", "User not found");
        return;
      }

      // Log the values being sent
      console.log("Updating place with data:", {
        id,
        userId,
        formData,
        whatsIncluded,
      });

      // First verify the place exists and user owns it
      const { data: existingPlace } = await supabase
        .from("places")
        .select("*")
        .eq("id", id)
        .eq("user_id", userId)
        .single();

      if (!existingPlace) {
        throw new Error(
          "Place not found or you do not have permission to edit it"
        );
      }

      // Then perform the update (no longer updating image_url)
      const { error: updateError } = await supabase
        .from("places")
        .update({
          name: formData.name,
          category: formData.category,
          address: formData.address,
          location: formData.location,
          about: formData.about,
          price_range: formData.price_range,
          whats_included: whatsIncluded,
        })
        .eq("id", id);

      if (updateError) {
        console.error("Update error:", updateError);
        throw updateError;
      }

      // Verify the update by fetching the updated data
      const { data: updatedPlace, error: fetchError } = await supabase
        .from("places")
        .select("*")
        .eq("id", id)
        .single();

      if (fetchError) {
        console.error("Fetch error:", fetchError);
        throw fetchError;
      }

      console.log("Updated place:", updatedPlace);

      if (updatedPlace.name !== formData.name) {
        throw new Error("Update verification failed");
      }

      Alert.alert("Success", "Place updated successfully", [
        { text: "OK", onPress: () => router.back() },
      ]);
    } catch (error) {
      console.error("Error updating place:", error);
      Alert.alert("Error", "Failed to update place");
    } finally {
      setSaving(false);
    }
  };

  const renderEditableField = (
    label: string,
    field: keyof typeof formData,
    multiline: boolean = false,
    placeholder: string = ""
  ) => (
    <View style={styles.fieldContainer}>
      <TranslatedText style={styles.fieldLabel}>{label}</TranslatedText>
      <TextInput
        style={[styles.input, multiline && styles.multilineInput]}
        value={formData[field]}
        onChangeText={(value) =>
          setFormData((prev) => ({ ...prev, [field]: value }))
        }
        placeholder={placeholder}
        placeholderTextColor="#94a3b8"
        multiline={multiline}
        numberOfLines={multiline ? 4 : 1}
      />
    </View>
  );

  if (loading) {
    return (
      <View style={[styles.container, styles.centered]}>
        <TranslatedText>Loading...</TranslatedText>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" size={24} color="white" />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.backButton, styles.saveButton]}
          onPress={() => {
            console.log("Header save button pressed");
            handleSave();
          }}
          disabled={saving}
        >
          <Ionicons name="save-outline" size={24} color="white" />
        </TouchableOpacity>
      </View>

      <View style={styles.imageContainer}>
        <Image
          source={
            imageFilename
              ? {
                  uri: `${
                    Constants.expoConfig?.extra?.supabaseUrl ||
                    process.env.SUPABASE_URL
                  }/storage/v1/object/public/places-images/${imageFilename}`,
                }
              : require("../assets/images/icon.png")
          }
          style={styles.placeImage}
          resizeMode="cover"
        />
        <TouchableOpacity
          style={[
            styles.editImageButton,
            uploadingImage && styles.editImageButtonDisabled,
          ]}
          onPress={handleImagePick}
          disabled={uploadingImage}
        >
          <Ionicons
            name={uploadingImage ? "hourglass" : "camera"}
            size={24}
            color="white"
          />
        </TouchableOpacity>
      </View>

      <View style={styles.content}>
        {/* Basic Info */}
        {renderEditableField("Name", "name", false, "Enter place name")}
        {renderEditableField(
          "Category",
          "category",
          false,
          "e.g., Restaurant, Hotel"
        )}
        {renderEditableField(
          "Location",
          "location",
          false,
          "e.g., Tagaytay City"
        )}
        {renderEditableField("Address", "address", false, "Full address")}

        {/* About */}
        {renderEditableField("About", "about", true, "Describe your place")}

        {/* Details */}
        <TranslatedText style={styles.sectionTitle}>Details</TranslatedText>
        {renderEditableField(
          "Price Range",
          "price_range",
          false,
          "e.g., ₱500 per person"
        )}

        {/* What's Included */}
        {renderEditableField(
          "What's Included",
          "whats_included",
          true,
          "Enter items separated by commas (e.g., WiFi, Parking, Breakfast)"
        )}
      </View>

      <View style={styles.bottomContainer}>
        <TouchableOpacity
          style={[styles.saveButtonBottom, saving && styles.saveButtonDisabled]}
          onPress={() => {
            console.log("Save button pressed");
            handleSave();
          }}
          disabled={saving}
        >
          <TranslatedText style={styles.saveButtonText}>
            {saving ? "Saving..." : "Save Changes"}
          </TranslatedText>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8f9fa",
  },
  centered: {
    justifyContent: "center",
    alignItems: "center",
  },
  header: {
    position: "absolute",
    top: 40,
    left: 20,
    right: 20,
    zIndex: 1,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  backButton: {
    backgroundColor: "rgba(0,0,0,0.5)",
    padding: 10,
    borderRadius: 25,
    width: 50,
    height: 50,
    justifyContent: "center",
    alignItems: "center",
  },
  saveButton: {
    backgroundColor: "#51B4EB",
  },
  imageContainer: {
    height: 300,
    backgroundColor: "#ecf0f1",
    position: "relative",
  },
  placeImage: {
    width: "100%",
    height: "100%",
  },
  editImageButton: {
    position: "absolute",
    bottom: 20,
    right: 20,
    backgroundColor: "rgba(0,0,0,0.5)",
    padding: 12,
    borderRadius: 25,
  },
  editImageButtonDisabled: {
    opacity: 0.5,
  },
  content: {
    padding: 20,
  },
  fieldContainer: {
    marginBottom: 20,
  },
  fieldLabel: {
    fontSize: 16,
    fontWeight: "600",
    color: "#2c3e50",
    marginBottom: 8,
    fontFamily: "Poppins-SemiBold",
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
  multilineInput: {
    minHeight: 120,
    textAlignVertical: "top",
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#2c3e50",
    marginBottom: 16,
    marginTop: 8,
    fontFamily: "Poppins-Bold",
  },
  bottomContainer: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    backgroundColor: "#f8f9fa",
  },
  saveButtonBottom: {
    backgroundColor: "#51B4EB",
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
    width: "100%",
  },
  saveButtonDisabled: {
    opacity: 0.5,
  },
  saveButtonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
});

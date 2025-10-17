import React, { useState } from "react";
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import TranslatedText from "./TranslatedText";

interface SelectableRecommendationCardProps {
  place: any;
  reason?: string;
  isSelected: boolean;
  onToggleSelect: () => void;
  onViewDetails: () => void;
  suggestedTime?: string;
  timeBlock?: string;
  dayNumber?: number;
}

const { width } = Dimensions.get("window");

export default function SelectableRecommendationCard({
  place,
  reason,
  isSelected,
  onToggleSelect,
  onViewDetails,
  suggestedTime,
  timeBlock,
  dayNumber,
}: SelectableRecommendationCardProps) {
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [imageError, setImageError] = useState(false);

  const handleImagePress = () => {
    if (place?.Image && place.Image.length > 1) {
      setCurrentImageIndex((prevIndex) =>
        prevIndex === place.Image.length - 1 ? 0 : prevIndex + 1
      );
    }
  };

  const getImageSource = (imageName: string) => {
    if (!imageName) {
      return require("../assets/images/icon.png");
    }

    // Get Supabase URL from environment
    const supabaseUrl =
      Constants.expoConfig?.extra?.supabaseUrl || process.env.SUPABASE_URL;

    // Construct the public URL for the image from Supabase Storage
    const imageUrl = `${supabaseUrl}/storage/v1/object/public/places-images/${imageName}`;

    return { uri: imageUrl };
  };

  return (
    <View style={[styles.card, isSelected && styles.selectedCard]}>
      {/* Selected Badge */}
      {isSelected && (
        <View style={styles.selectedBadge}>
          <Ionicons name="checkmark-circle" size={24} color="#22c55e" />
          <TranslatedText style={styles.selectedBadgeText}>
            Selected
          </TranslatedText>
        </View>
      )}

      {/* Image Section */}
      <TouchableOpacity onPress={handleImagePress} activeOpacity={0.8}>
        <Image
          source={getImageSource(place?.Image?.[currentImageIndex] || "")}
          style={styles.image}
          resizeMode="cover"
          onError={(error) => {
            setImageError(true);
          }}
        />
        {imageError && (
          <View style={styles.errorOverlay}>
            <TranslatedText style={styles.errorText}>
              Image not found
            </TranslatedText>
            <Text style={styles.errorTextSmall}>
              {place?.Image?.[currentImageIndex]}
            </Text>
          </View>
        )}
        {place?.Image?.length > 1 && (
          <View style={styles.imageIndicator}>
            <Text style={styles.indicatorText}>
              {currentImageIndex + 1}/{place.Image.length}
            </Text>
          </View>
        )}
      </TouchableOpacity>

      {/* Content Section */}
      <View style={styles.content}>
        <Text style={styles.title} numberOfLines={2}>
          {place?.Name}
        </Text>
        <View style={styles.addressRow}>
          <Ionicons name="location-outline" size={14} color="#64748b" />
          <TranslatedText style={styles.address} numberOfLines={2}>
            {place?.Address}
          </TranslatedText>
        </View>

        {/* Suggested Time */}
        {suggestedTime && (
          <View style={styles.timeScheduleContainer}>
            <View style={styles.timeScheduleHeader}>
              <Ionicons name="calendar-outline" size={16} color="#51B4EB" />
              <TranslatedText style={styles.timeScheduleLabel}>
                Suggested Time
              </TranslatedText>
            </View>
            <View style={styles.timeScheduleDetails}>
              {dayNumber && (
                <View style={styles.dayBadge}>
                  <Text style={styles.dayBadgeText}>Day {dayNumber}</Text>
                </View>
              )}
              <View style={styles.timeInfo}>
                <Ionicons name="time" size={14} color="#22c55e" />
                <Text style={styles.suggestedTime}>{suggestedTime}</Text>
              </View>
              {timeBlock && (
                <View
                  style={[
                    styles.timeBlockBadge,
                    timeBlock === "Morning" && styles.morningBadge,
                    timeBlock === "Afternoon" && styles.afternoonBadge,
                    timeBlock === "Evening" && styles.eveningBadge,
                  ]}
                >
                  <Text style={styles.timeBlockText}>{timeBlock}</Text>
                </View>
              )}
            </View>
          </View>
        )}

        {/* Details Grid */}
        <View style={styles.detailsGrid}>
          {place?.Details?.OpeningHours && (
            <View style={styles.detailItem}>
              <Ionicons name="time-outline" size={16} color="#51B4EB" />
              <TranslatedText style={styles.detailText} numberOfLines={2}>
                {place?.Details?.OpeningHours}
              </TranslatedText>
            </View>
          )}
          {place?.Details?.Price && (
            <View style={styles.detailItem}>
              <Ionicons name="cash-outline" size={16} color="#22c55e" />
              <TranslatedText style={styles.detailText} numberOfLines={2}>
                {place?.Details?.Price}
              </TranslatedText>
            </View>
          )}
          {place?.Details?.EstimatedVisit && (
            <View style={styles.detailItem}>
              <Ionicons name="hourglass-outline" size={16} color="#f59e0b" />
              <TranslatedText style={styles.detailText} numberOfLines={2}>
                {place?.Details?.EstimatedVisit}
              </TranslatedText>
            </View>
          )}
        </View>

        {/* Reason */}
        {reason && (
          <View style={styles.reasonContainer}>
            <View style={styles.reasonHeader}>
              <Ionicons name="bulb-outline" size={16} color="#51B4EB" />
              <TranslatedText style={styles.reasonLabel}>
                Why this place?
              </TranslatedText>
            </View>
            <TranslatedText style={styles.reasonText}>{reason}</TranslatedText>
          </View>
        )}

        {/* Action Buttons */}
        <View style={styles.actionButtons}>
          <TouchableOpacity
            style={[
              styles.selectButton,
              isSelected && styles.selectButtonSelected,
            ]}
            onPress={onToggleSelect}
            activeOpacity={0.7}
          >
            <Ionicons
              name={isSelected ? "checkmark-circle" : "add-circle-outline"}
              size={20}
              color={isSelected ? "white" : "#51B4EB"}
            />
            <TranslatedText
              style={[
                styles.selectButtonText,
                isSelected && styles.selectButtonTextSelected,
              ]}
            >
              {isSelected ? "Selected" : "Add to Trip"}
            </TranslatedText>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.detailsButton}
            onPress={onViewDetails}
            activeOpacity={0.7}
          >
            <TranslatedText style={styles.detailsButtonText}>
              Details
            </TranslatedText>
            <Ionicons name="chevron-forward" size={16} color="#64748b" />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "white",
    borderRadius: 24,
    marginHorizontal: 12,
    marginVertical: 8,
    width: width * 0.8,
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    borderWidth: 2,
    borderColor: "#f1f5f9",
    position: "relative",
    overflow: "hidden",
  },
  selectedCard: {
    borderColor: "#22c55e",
    backgroundColor: "#fafffe",
    borderWidth: 3,
    elevation: 8,
    shadowColor: "#22c55e",
    shadowOpacity: 0.2,
    transform: [{ scale: 1.02 }],
  },
  selectedBadge: {
    position: "absolute",
    top: 12,
    right: 12,
    zIndex: 10,
    backgroundColor: "white",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    elevation: 4,
    shadowColor: "#22c55e",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    borderWidth: 2,
    borderColor: "#22c55e",
  },
  selectedBadgeText: {
    color: "#15803d",
    fontSize: 12,
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
    marginLeft: 4,
  },
  image: {
    width: "100%",
    height: 200,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
  },
  imageIndicator: {
    position: "absolute",
    top: 12,
    left: 12,
    backgroundColor: "rgba(0,0,0,0.75)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  indicatorText: {
    color: "white",
    fontSize: 11,
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
    letterSpacing: 0.5,
  },
  content: {
    padding: 20,
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
    color: "#1e293b",
    fontFamily: "Poppins-ExtraBold",
    marginBottom: 8,
    lineHeight: 26,
  },
  addressRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 16,
    gap: 6,
  },
  address: {
    fontSize: 13,
    color: "#64748b",
    fontFamily: "Poppins",
    lineHeight: 18,
    flex: 1,
  },
  detailsGrid: {
    marginBottom: 16,
    gap: 8,
  },
  detailItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f8fafc",
    padding: 12,
    borderRadius: 12,
    gap: 10,
  },
  detailText: {
    fontSize: 13,
    color: "#475569",
    fontFamily: "Poppins-Medium",
    fontWeight: "500",
    flex: 1,
  },
  reasonContainer: {
    backgroundColor: "#eff6ff",
    padding: 14,
    borderRadius: 14,
    marginBottom: 16,
    borderLeftWidth: 3,
    borderLeftColor: "#51B4EB",
  },
  reasonHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 6,
    gap: 6,
  },
  reasonLabel: {
    fontSize: 12,
    color: "#51B4EB",
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
  },
  reasonText: {
    fontSize: 13,
    color: "#1e3a8a",
    fontFamily: "Poppins",
    lineHeight: 20,
  },
  actionButtons: {
    flexDirection: "row",
    gap: 10,
  },
  selectButton: {
    flex: 1,
    backgroundColor: "#eff6ff",
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 2,
    borderColor: "#51B4EB",
  },
  selectButtonSelected: {
    backgroundColor: "#22c55e",
    borderColor: "#22c55e",
  },
  selectButtonText: {
    color: "#51B4EB",
    fontSize: 14,
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
    letterSpacing: 0.3,
  },
  selectButtonTextSelected: {
    color: "white",
  },
  detailsButton: {
    backgroundColor: "#f8fafc",
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 2,
    borderColor: "#e2e8f0",
  },
  detailsButtonText: {
    color: "#64748b",
    fontSize: 14,
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
    letterSpacing: 0.3,
  },
  errorOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    alignItems: "center",
  },
  errorText: {
    color: "white",
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 4,
  },
  errorTextSmall: {
    color: "#ff6b6b",
    fontSize: 10,
  },
  timeScheduleContainer: {
    backgroundColor: "#f0f9ff",
    padding: 12,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#bfdbfe",
  },
  timeScheduleHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 8,
  },
  timeScheduleLabel: {
    fontSize: 11,
    color: "#51B4EB",
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  timeScheduleDetails: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  dayBadge: {
    backgroundColor: "#51B4EB",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  dayBadgeText: {
    color: "white",
    fontSize: 11,
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
  },
  timeInfo: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "white",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  suggestedTime: {
    fontSize: 12,
    color: "#1e293b",
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
  timeBlockBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  morningBadge: {
    backgroundColor: "#fef3c7",
  },
  afternoonBadge: {
    backgroundColor: "#fed7aa",
  },
  eveningBadge: {
    backgroundColor: "#ddd6fe",
  },
  timeBlockText: {
    fontSize: 11,
    color: "#78350f",
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
});

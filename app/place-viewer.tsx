import { Text, View, StyleSheet, TouchableOpacity, ScrollView, Image, Dimensions } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from '@expo/vector-icons';
import { useState } from "react";
import Constants from "expo-constants";
import TranslatedText from "../components/TranslatedText";
import { useLanguage } from "../lib/LanguageContext";

const { width } = Dimensions.get('window');

export default function PlaceViewer() {
  const { placeData } = useLocalSearchParams();
  const place = placeData ? JSON.parse(placeData as string) : null;
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const { language } = useLanguage();

  const handleBack = () => {
    router.back();
  };

  const handleImagePress = () => {
    if (place?.Image && place.Image.length > 1) {
      setCurrentImageIndex((prevIndex) => 
        prevIndex === place.Image.length - 1 ? 0 : prevIndex + 1
      );
    }
  };

  const getImageSource = (imageName: string) => {
    if (!imageName) {
      return require('../assets/images/icon.png');
    }

    // Get Supabase URL from environment
    const supabaseUrl = Constants.expoConfig?.extra?.supabaseUrl || process.env.SUPABASE_URL;
    
    // Construct the public URL for the image from Supabase Storage
    const imageUrl = `${supabaseUrl}/storage/v1/object/public/places-images/${imageName}`;
    
    return { uri: imageUrl };
  };

  if (!place) {
    return (
      <View style={styles.container}>
        <TranslatedText>Place not found</TranslatedText>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={handleBack}>
          <Ionicons name="arrow-back" size={24} color="white" />
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.imageContainer} onPress={handleImagePress} activeOpacity={0.8}>
        <Image 
          source={getImageSource(place.Image[currentImageIndex])} 
          style={styles.placeImage} 
          resizeMode="cover"
        />
        {place.Image.length > 1 && (
          <View style={styles.imageIndicator}>
            <Text style={styles.indicatorText}>
              {currentImageIndex + 1}/{place.Image.length}
            </Text>
          </View>
        )}
      </TouchableOpacity>

      <View style={styles.content}>
        <View style={styles.titleSection}>
          <Text style={styles.placeName}>{place.Name}</Text>
          <TranslatedText style={styles.placeCategory}>{place.Address}</TranslatedText>
          <View style={styles.ratingContainer}>
            <TranslatedText style={styles.rating}>★ 4.0</TranslatedText>
            <TranslatedText style={styles.reviewCount}>(Static Rating)</TranslatedText>
          </View>
        </View>

        {place.About && (
          <View style={styles.section}>
            <TranslatedText style={styles.sectionTitle}>About</TranslatedText>
            <TranslatedText style={styles.description}>
              {place.About}
            </TranslatedText>
          </View>
        )}

        <View style={styles.section}>
          <TranslatedText style={styles.sectionTitle}>Details</TranslatedText>
          <View style={styles.detailsList}>
            {place.Details?.OpeningHours && (
              <View style={styles.detailItem}>
                <TranslatedText style={styles.detailLabel}>Opening Hours:</TranslatedText>
                <TranslatedText style={styles.detailValue}>{place.Details.OpeningHours}</TranslatedText>
              </View>
            )}
            {place.Details?.EstimatedVisit && (
              <View style={styles.detailItem}>
                <TranslatedText style={styles.detailLabel}>Estimated Visit:</TranslatedText>
                <TranslatedText style={styles.detailValue}>{place.Details.EstimatedVisit}</TranslatedText>
              </View>
            )}
            {place.Details?.Price && (
              <View style={styles.detailItem}>
                <TranslatedText style={styles.detailLabel}>Price Range:</TranslatedText>
                <TranslatedText style={styles.detailValue}>{place.Details.Price}</TranslatedText>
              </View>
            )}
          </View>
        </View>

        {place.WhatsIncluded && Array.isArray(place.WhatsIncluded) && place.WhatsIncluded.length > 0 && (
          <View style={styles.section}>
            <TranslatedText style={styles.sectionTitle}>What's Included</TranslatedText>
            <View style={styles.includedList}>
              {place.WhatsIncluded.map((item: string, index: number) => (
                <TranslatedText key={index} style={styles.includedItem}>{"• " + item}</TranslatedText>
              ))}
            </View>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  header: {
    position: 'absolute',
    top: 40,
    left: 20,
    zIndex: 1,
  },
  backButton: {
    backgroundColor: 'rgba(0,0,0,0.5)',
    padding: 10,
    borderRadius: 25,
    width: 50,
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
  imageContainer: {
    height: 300,
    backgroundColor: '#ecf0f1',
    position: 'relative',
  },
  placeImage: {
    width: '100%',
    height: '100%',
  },
  imageIndicator: {
    position: 'absolute',
    top: 16,
    right: 16,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 15,
  },
  indicatorText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '600',
    fontFamily: 'Poppins-SemiBold',
  },
  placeholderImage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#bdc3c7',
  },
  placeholderText: {
    color: 'white',
    fontSize: 18,
    fontWeight: '600',
  },
  content: {
    padding: 20,
  },
  titleSection: {
    marginBottom: 24,
  },
  placeName: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 8,
  },
  placeCategory: {
    fontSize: 16,
    color: '#7f8c8d',
    marginBottom: 8,
  },
  ratingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rating: {
    fontSize: 16,
    color: '#f39c12',
    marginRight: 8,
    fontWeight: '600',
  },
  reviewCount: {
    fontSize: 14,
    color: '#95a5a6',
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 12,
  },
  description: {
    fontSize: 16,
    color: '#34495e',
    lineHeight: 24,
  },
  detailsList: {
    gap: 12,
  },
  detailItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#ecf0f1',
  },
  detailLabel: {
    fontSize: 16,
    color: '#7f8c8d',
    fontWeight: '500',
  },
  detailValue: {
    fontSize: 16,
    color: '#2c3e50',
    fontWeight: '600',
  },
  recommendation: {
    fontSize: 16,
    color: '#34495e',
    lineHeight: 24,
  },
  tips: {
    fontSize: 16,
    color: '#34495e',
    lineHeight: 24,
  },
  includedList: {
    gap: 8,
  },
  includedItem: {
    fontSize: 16,
    color: '#34495e',
    lineHeight: 24,
    fontFamily: 'Poppins',
  },
});
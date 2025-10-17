import React, { useEffect, useState } from "react";
import { Text, View, StyleSheet, Image, TouchableOpacity, Alert, ActivityIndicator } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system';
import { tripService } from "../lib/database";
import TranslatedText from "../components/TranslatedText";
import { useLanguage } from "../lib/LanguageContext";

export default function RateSuccessScreen() {
  const params = useLocalSearchParams();
  const [itineraryData, setItineraryData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const { language } = useLanguage();

  // Fetch the most recent trip from Supabase
  useEffect(() => {
    const fetchLatestTrip = async () => {
      try {
        const { data, error } = await tripService.getRecentTrips(1);

        if (error) {
          console.error('Error fetching trip:', error);
          return;
        }

        if (data && data.length > 0) {
          setItineraryData(data[0]);
        }
      } catch (error) {
        console.error('Unexpected error:', error);
      }
    };

    fetchLatestTrip();
  }, []);

  const handleYayPress = () => {
    // Navigate back to the dashboard/home screen
    router.replace("/dashboard");
  };

  // Function to generate the HTML content for the PDF
  const generateHtml = () => {
    if (!itineraryData) return '';

    // Get selected items from itinerary
    const selectedItems = itineraryData.selected_items || [];
    const tripInfo = itineraryData.trip_info || {};
    const schedule = itineraryData.schedule || [];
    const destination = tripInfo.destination || (language === 'en-PH' ? 'Your Destination' : 'Ang Iyong Destinasyon');
    const totalCost = itineraryData.total_cost || 0;
    
    // Calculate number of days for multi-day breakdown
    let numberOfDays = 1;
    let perDayTotal = totalCost;
    if (tripInfo.startDate && tripInfo.endDate) {
      try {
        const parseDate = (dateStr: string) => {
          let date = new Date(dateStr);
          if (isNaN(date.getTime())) {
            const parts = dateStr.split('/');
            if (parts.length === 3) {
              date = new Date(parseInt(parts[2]), parseInt(parts[0]) - 1, parseInt(parts[1]));
            }
          }
          return date;
        };
        const start = parseDate(tripInfo.startDate);
        const end = parseDate(tripInfo.endDate);
        if (!isNaN(start.getTime()) && !isNaN(end.getTime())) {
          const diffTime = Math.abs(end.getTime() - start.getTime());
          const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
          numberOfDays = diffDays > 0 ? diffDays : 1;
          perDayTotal = totalCost / numberOfDays;
        }
      } catch (e) {
        // Use default values
      }
    }
    
    // Translate key terms based on language
    const translations = {
      yourTravelItinerary: language === 'en-PH' ? 'Your Travel Itinerary' : 'Ang Iyong Travel Itinerary',
      generatedOn: language === 'en-PH' ? 'Generated on' : 'Nilikha noong',
      date: language === 'en-PH' ? 'Date' : 'Petsa',
      duration: language === 'en-PH' ? 'Duration' : 'Tagal',
      companions: language === 'en-PH' ? 'Companions' : 'Kasama',
      transport: language === 'en-PH' ? 'Transport' : 'Transportasyon',
      budget: language === 'en-PH' ? 'Budget' : 'Badyet',
      mood: language === 'en-PH' ? 'Mood' : 'Mood',
      goal: language === 'en-PH' ? 'Goal' : 'Layunin',
      hours: language === 'en-PH' ? 'hours' : 'oras',
      selectedPlaces: language === 'en-PH' ? 'Selected Places' : 'Mga Napiling Lugar',
      scheduleTitle: language === 'en-PH' ? 'Daily Schedule' : 'Araw-araw na Iskedyul',
      day: language === 'en-PH' ? 'Day' : 'Araw',
      days: language === 'en-PH' ? 'days' : 'mga araw',
      total: language === 'en-PH' ? 'Total' : 'Kabuuang Halaga',
      thankYouMessage: language === 'en-PH' ? 'Thank you for using San-Ka! We hope you have a wonderful trip.' : 'Salamat sa paggamit ng San-Ka! Sana ay magkaroon ka ng kahanga-hangang biyahe.',
      perDay: language === 'en-PH' ? 'day' : 'araw',
    };

    let placesHtml = '';
    
    // Generate HTML for each selected place
    selectedItems.forEach((item: any, index: number) => {
      placesHtml += `
        <div style="display: flex; margin-bottom: 15px; padding: 15px; border-radius: 10px; background-color: #f8f9fa; page-break-inside: avoid;">
          <div style="margin-right: 15px; flex-shrink: 0;">
            <div style="width: 100px; height: 100px; background-color: #e9ecef; border-radius: 8px; display: flex; align-items: center; justify-content: center; text-align: center;">
              <span style="color: #adb5bd; font-size: 11px;">No Image</span>
            </div>
          </div>
          <div style="flex: 1;">
            <h3 style="margin: 0; margin-bottom: 8px; font-size: 16px; color: #1e293b;">${item.name}</h3>
            ${item.suggestedTime ? `
              <div style="margin-bottom: 5px; font-size: 12px; color: #22c55e;">
                🕐 ${item.suggestedTime}
              </div>
            ` : ''}
            <div style="margin-bottom: 5px; color: #fbbf24;">
              ${'★'.repeat(5)}
            </div>
            <p style="margin: 0; color: #51B4EB; font-weight: bold; font-size: 15px;">${item.price || '₱0'}</p>
          </div>
        </div>
      `;
    });

    // Generate schedule HTML if available
    let scheduleHtml = '';
    if (schedule && Array.isArray(schedule) && schedule.length > 0) {
      scheduleHtml = `
        <h2 style="color: #1e293b; margin-top: 25px; margin-bottom: 15px; font-size: 20px; border-bottom: 2px solid #e2e8f0; padding-bottom: 8px;">${translations.scheduleTitle}</h2>
      `;
      
      for (const day of schedule) {
        scheduleHtml += `
          <div style="margin-bottom: 20px; padding: 15px; background-color: #eff6ff; border-radius: 10px; page-break-inside: avoid;">
            <h3 style="color: #51B4EB; margin: 0 0 10px 0; font-size: 18px;">
              ${translations.day} ${day.day}${day.date ? ` - ${day.date}` : ''}
            </h3>
            ${day.startTime && day.endTime ? `
              <p style="margin: 5px 0; font-size: 13px; color: #64748b;">
                ${day.startTime} - ${day.endTime} (${day.totalDuration || ''})
              </p>
            ` : ''}
            ${day.places && day.places.length > 0 ? day.places.map((place: any) => `
              <div style="margin: 10px 0; padding: 10px; background-color: white; border-radius: 8px;">
                <div style="font-weight: bold; color: #1e293b; margin-bottom: 3px;">${place.name}</div>
                ${place.suggestedTime ? `<div style="font-size: 12px; color: #22c55e; margin-bottom: 3px;">⏰ ${place.suggestedTime}</div>` : ''}
                ${place.duration ? `<div style="font-size: 12px; color: #94a3b8;">Duration: ${place.duration}</div>` : ''}
                ${place.reason ? `<div style="font-size: 12px; color: #64748b; margin-top: 5px; font-style: italic;">${place.reason}</div>` : ''}
              </div>
            `).join('') : ''}
          </div>
        `;
      }
    }

    // Create the HTML template for the PDF (matching itinerary-detail style)
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Travel Itinerary - ${destination}</title>
        <style>
          @page {
            margin: 20px;
          }
          body {
            font-family: 'Helvetica', 'Arial', sans-serif;
            margin: 0;
            padding: 15px;
            color: #333;
            font-size: 14px;
          }
          .header {
            text-align: center;
            margin-bottom: 25px;
            padding-bottom: 15px;
            border-bottom: 3px solid #51B4EB;
          }
          h1 {
            color: #51B4EB;
            margin: 0;
            margin-bottom: 8px;
            font-size: 26px;
          }
          .destination {
            font-size: 24px;
            font-weight: bold;
            color: #1e293b;
            margin-bottom: 5px;
          }
          .generated-date {
            font-size: 12px;
            color: #94a3b8;
          }
          .trip-info {
            background-color: #f1f5f9;
            border-radius: 10px;
            padding: 15px;
            margin-bottom: 20px;
            page-break-inside: avoid;
          }
          .info-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 10px;
          }
          .info-item {
            margin-bottom: 8px;
          }
          .info-label {
            font-weight: bold;
            color: #51B4EB;
            margin-right: 5px;
          }
          .info-value {
            color: #1e293b;
          }
          h2 {
            color: #1e293b;
            margin-top: 25px;
            margin-bottom: 15px;
            font-size: 20px;
            border-bottom: 2px solid #e2e8f0;
            padding-bottom: 8px;
          }
          .places-container {
            margin-bottom: 20px;
          }
          .total-section {
            background-color: #51B4EB;
            color: white;
            border-radius: 10px;
            padding: 20px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin: 20px 0;
            page-break-inside: avoid;
          }
          .total-label {
            font-size: 20px;
            font-weight: bold;
          }
          .total-breakdown {
            font-size: 13px;
            margin-top: 5px;
            opacity: 0.9;
          }
          .total-amount {
            font-size: 28px;
            font-weight: bold;
          }
          .footer {
            margin-top: 30px;
            padding-top: 20px;
            border-top: 2px solid #e2e8f0;
            text-align: center;
            font-size: 13px;
            color: #64748b;
          }
          .san-ka-logo {
            color: #51B4EB;
            font-weight: bold;
            font-size: 16px;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>${translations.yourTravelItinerary}</h1>
          <div class="destination">${destination}</div>
          <p class="generated-date">${translations.generatedOn} ${new Date().toLocaleDateString()}</p>
        </div>
        
        <div class="trip-info">
          <div class="info-grid">
            ${tripInfo.startDate && tripInfo.endDate ? `
              <div class="info-item">
                <span class="info-label">${translations.date}:</span>
                <span class="info-value">${tripInfo.startDate} to ${tripInfo.endDate}</span>
              </div>
            ` : ''}
            ${tripInfo.hoursAvailable ? `
              <div class="info-item">
                <span class="info-label">${translations.duration}:</span>
                <span class="info-value">${tripInfo.hoursAvailable} ${translations.hours}</span>
              </div>
            ` : ''}
            ${tripInfo.companions ? `
              <div class="info-item">
                <span class="info-label">${translations.companions}:</span>
                <span class="info-value">${tripInfo.companions}</span>
              </div>
            ` : ''}
            ${tripInfo.transport ? `
              <div class="info-item">
                <span class="info-label">${translations.transport}:</span>
                <span class="info-value">${tripInfo.transport}</span>
              </div>
            ` : ''}
            ${tripInfo.mood && tripInfo.mood.length > 0 ? `
              <div class="info-item">
                <span class="info-label">${translations.mood}:</span>
                <span class="info-value">${Array.isArray(tripInfo.mood) ? tripInfo.mood.join(', ') : tripInfo.mood}</span>
              </div>
            ` : ''}
            ${tripInfo.goal && tripInfo.goal.length > 0 ? `
              <div class="info-item">
                <span class="info-label">${translations.goal}:</span>
                <span class="info-value">${Array.isArray(tripInfo.goal) ? tripInfo.goal.join(', ') : tripInfo.goal}</span>
              </div>
            ` : ''}
            ${tripInfo.budget ? `
              <div class="info-item">
                <span class="info-label">${translations.budget}:</span>
                <span class="info-value">₱${tripInfo.budget.toLocaleString()}</span>
              </div>
            ` : ''}
          </div>
        </div>
        
        <h2>${translations.selectedPlaces}</h2>
        <div class="places-container">
          ${placesHtml}
        </div>
        
        ${scheduleHtml}
        
        <div class="total-section">
          <div>
            <div class="total-label">${translations.total}:</div>
            ${numberOfDays > 1 ? `<div class="total-breakdown">₱${Math.round(perDayTotal).toLocaleString()}/${translations.perDay} × ${numberOfDays} ${numberOfDays === 1 ? translations.day : translations.days}</div>` : ''}
          </div>
          <div class="total-amount">₱${totalCost.toLocaleString()}</div>
        </div>
        
        <div class="footer">
          <p class="san-ka-logo">SAN-KA</p>
          <p>${translations.thankYouMessage}</p>
        </div>
      </body>
      </html>
    `;
  };

  const handleDownloadPDF = async () => {
    try {
      setLoading(true);
      
      if (!itineraryData) {
        Alert.alert('Error', language === 'en-PH' ? 'No itinerary data available to generate PDF' : 'Walang available na data ng itinerary para gumawa ng PDF');
        setLoading(false);
        return;
      }
      
      // Generate the HTML content
      const html = generateHtml();
      
      // Create the PDF file
      const { uri } = await Print.printToFileAsync({ html });
      
      // Check if sharing is available
      const isSharingAvailable = await Sharing.isAvailableAsync();
      
      if (isSharingAvailable) {
        // Share the PDF file
        await Sharing.shareAsync(uri, {
          mimeType: 'application/pdf',
          dialogTitle: language === 'en-PH' ? 'Download your itinerary' : 'I-download ang iyong itinerary',
          UTI: 'com.adobe.pdf'
        });
      } else {
        // If sharing is not available, inform the user
        Alert.alert('Error', language === 'en-PH' ? 'Sharing is not available on this device. Please try again on a different device.' : 'Hindi available ang sharing feature sa device na ito. Pakisubukan ulit sa ibang device.');
      }
    } catch (error) {
      console.error('Error generating PDF:', error);
      Alert.alert('Error', language === 'en-PH' ? 'Failed to generate PDF. Please try again.' : 'Hindi nagawang mag-generate ng PDF. Pakisubukan ulit.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        {/* Paper Plane Icon */}
        <Image
          source={require("../assets/images/plane-icon.png")}
          style={styles.planeIcon}
        />

        {/* Title */}
        <TranslatedText style={styles.title}>Woo hoo!</TranslatedText>

        {/* Messages */}
        <TranslatedText style={styles.subtitle}>Get ready for your trip.</TranslatedText>
        <TranslatedText style={styles.message}>
          Your booking was successfully saved.
        </TranslatedText>

        {/* YAY Button */}
        <TouchableOpacity style={styles.yayButton} onPress={handleYayPress}>
          <TranslatedText style={styles.yayButtonText}>YAY!</TranslatedText>
        </TouchableOpacity>

        {/* Download PDF Button */}
        <TouchableOpacity style={styles.downloadButton} onPress={handleDownloadPDF} disabled={loading || !itineraryData}>
          {loading ? (
            <ActivityIndicator color="#348EDB" size="small" />
          ) : (
          <TranslatedText style={styles.downloadButtonText}>Download PDF</TranslatedText>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#74c0fc",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  card: {
    backgroundColor: "white",
    borderRadius: 30,
    padding: 40,
    width: "100%",
    maxWidth: 400,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 5,
  },
  successIcon: {
    width: 240,
    height: 240,
    marginBottom: 10,
    tintColor: "#4dabf7",
  },
  title: {
    fontSize: 40,
    fontWeight: "700",
    color: "#000",
    marginBottom: 20,
    fontFamily: "Poppins-Bold",
    textAlign: "center",
  },
  yayButton: {
    backgroundColor: "#348EDB",
    paddingVertical: 15,
    paddingHorizontal: 85,
    borderRadius: 30,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    marginBottom: 15,
  },
  yayButtonText: {
    color: "white",
    fontSize: 18,
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
  planeIcon: {
    width: 240,
    height: 240,
    marginBottom: 10,
    tintColor: "#348EDB",
  },
  subtitle: {
    fontSize: 18,
    color: "#495057",
    textAlign: "center",
    marginBottom: 8,
    fontFamily: "Poppins",
    lineHeight: 24,
  },
  message: {
    fontSize: 16,
    color: "#495057",
    textAlign: "center",
    marginBottom: 40,
    fontFamily: "Poppins",
    lineHeight: 22,
  },
  downloadButton: {
    backgroundColor: "white",
    borderWidth: 2,
    borderColor: "#348EDB",
    paddingVertical: 15,
    paddingHorizontal: 40,
    borderRadius: 30,
    marginTop: 5,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  downloadButtonText: {
    color: "black",
    fontSize: 16,
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
});

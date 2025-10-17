import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import * as Print from "expo-print";
import { router, useLocalSearchParams } from "expo-router";
import * as Sharing from "expo-sharing";
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import TranslatedText from "../../components/TranslatedText";
import { tripService } from "../../lib/database";
import { useLanguage } from "../../lib/LanguageContext";

export default function ItineraryDetail() {
  const params = useLocalSearchParams();
  const { translate, language } = useLanguage();
  const [tripData, setTripData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [commuteRoutes, setCommuteRoutes] = useState<any[]>([]);
  const [routesLoading, setRoutesLoading] = useState(false);

  // Helper function for translated alerts
  const showTranslatedAlert = async (
    title: string,
    message: string,
    buttons?: any[]
  ) => {
    const translatedTitle = await translate(title);
    const translatedMessage = await translate(message);

    let translatedButtons = buttons;
    if (buttons) {
      translatedButtons = await Promise.all(
        buttons.map(async (button) => ({
          ...button,
          text: button.text ? await translate(button.text) : button.text,
        }))
      );
    }

    Alert.alert(translatedTitle, translatedMessage, translatedButtons);
  };

  const fetchTripData = useCallback(async () => {
    if (!params.id) return;

    try {
      const { data, error } = await tripService.getTripById(
        params.id as string
      );

      if (error) {
        console.error("Error fetching trip data:", error);
        return;
      }

      // Parse schedule if it's a JSON string
      if (data && data.schedule && typeof data.schedule === "string") {
        try {
          data.schedule = JSON.parse(data.schedule);
          console.log("Parsed schedule from string:", data.schedule);
        } catch (e) {
          console.error("Error parsing schedule:", e);
        }
      }

      setTripData(data);

      // Fetch commute routes separately
      fetchCommuteRoutes(params.id as string);
    } catch (error) {
      console.error("Unexpected error:", error);
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  const fetchCommuteRoutes = useCallback(async (tripId: string) => {
    try {
      setRoutesLoading(true);
      console.log("🚌 Fetching commute routes for trip:", tripId);

      const { data, error } = await tripService.getRoutes(tripId);

      if (error) {
        console.error("❌ Error fetching routes:", error);
        return;
      }

      if (!data) {
        console.warn("⚠️ No route data found for trip:", tripId);
        return;
      }

      console.log("📦 Raw route data from database:", data);

      if (data && data.route_data) {
        console.log("✅ Routes fetched successfully");
        console.log("   Route data type:", typeof data.route_data);
        console.log("   Route data:", JSON.stringify(data.route_data, null, 2));

        // Handle both cases: route_data might be {routes: [...]} or just [...]
        const routes = Array.isArray(data.route_data)
          ? data.route_data
          : data.route_data.routes || [];

        console.log("   Parsed routes count:", routes.length);
        console.log("   Parsed routes:", routes);

        setCommuteRoutes(routes);
        console.log("   ✅ Routes set to state");
      } else {
        console.warn("⚠️ Route data structure unexpected:", data);
      }
    } catch (error) {
      console.error("❌ Unexpected error fetching routes:", error);
    } finally {
      setRoutesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (params.tripData) {
      try {
        const data = JSON.parse(params.tripData as string);

        // Parse schedule if it's a JSON string
        if (data && data.schedule && typeof data.schedule === "string") {
          try {
            data.schedule = JSON.parse(data.schedule);
            console.log("Parsed schedule from string (params):", data.schedule);
          } catch (e) {
            console.error("Error parsing schedule from params:", e);
          }
        }

        console.log("Trip data loaded:", data);
        console.log("Schedule data:", data.schedule);
        console.log("Schedule is array?", Array.isArray(data.schedule));

        setTripData(data);
        setLoading(false);
      } catch (e) {
        console.error("Error parsing trip data:", e);
        fetchTripData();
      }
    } else if (params.id) {
      fetchTripData();
    }
  }, [params.tripData, params.id, fetchTripData]);

  // Function to get image URL from Supabase Storage
  const getImageForPlace = (imageName: string) => {
    if (!imageName) {
      return require("../../assets/images/icon.png");
    }

    // Get Supabase URL from environment
    const supabaseUrl =
      Constants.expoConfig?.extra?.supabaseUrl || process.env.SUPABASE_URL;

    // Construct the public URL for the image from Supabase Storage
    const imageUrl = `${supabaseUrl}/storage/v1/object/public/places-images/${imageName}`;

    return { uri: imageUrl };
  };

  const handleBackToDashboard = () => {
    router.back();
  };

  const handleViewCommute = () => {
    // Navigate to commute route page with trip data
    console.log("🚌 Navigating to commute-route with tripId:", tripData.id);
    router.push({
      pathname: "/commute-route",
      params: {
        destination: tripData.destination,
        tripId: tripData.id,
        // Pass schedule if available for time enhancement
        schedule: tripData.schedule
          ? JSON.stringify(tripData.schedule)
          : undefined,
      },
    });
  };

  // Helper function to get image URL
  const getImageUrl = (imageName: string): string => {
    if (!imageName) return "";

    const supabaseUrl =
      Constants.expoConfig?.extra?.supabaseUrl || process.env.SUPABASE_URL;
    return `${supabaseUrl}/storage/v1/object/public/places-images/${imageName}`;
  };

  // Generate HTML for PDF with embedded images
  const generatePDFHtml = async () => {
    if (!tripData) return "";

    const selectedItems = tripData.selected_items || [];
    const tripInfo = tripData.trip_info || {};
    const schedule = tripData.schedule || [];
    const destination = tripData.destination || "Your Destination";
    const totalCost = tripData.total_cost || 0;

    // Translations
    const translations = {
      yourTravelItinerary:
        language === "en-PH"
          ? "Your Travel Itinerary"
          : "Ang Iyong Travel Itinerary",
      generatedOn: language === "en-PH" ? "Generated on" : "Nilikha noong",
      date: language === "en-PH" ? "Date" : "Petsa",
      duration: language === "en-PH" ? "Duration" : "Tagal",
      companions: language === "en-PH" ? "Companions" : "Kasama",
      transport: language === "en-PH" ? "Transport" : "Transportasyon",
      budget: language === "en-PH" ? "Budget" : "Badyet",
      mood: language === "en-PH" ? "Mood" : "Mood",
      goal: language === "en-PH" ? "Goal" : "Layunin",
      hours: language === "en-PH" ? "hours" : "oras",
      days: language === "en-PH" ? "days" : "araw",
      selectedPlaces:
        language === "en-PH" ? "Selected Places" : "Mga Napiling Lugar",
      schedule:
        language === "en-PH" ? "Daily Schedule" : "Araw-araw na Iskedyul",
      day: language === "en-PH" ? "Day" : "Araw",
      total: language === "en-PH" ? "Total" : "Kabuuang Halaga",
      thankYouMessage:
        language === "en-PH"
          ? "Thank you for using San-Ka! We hope you have a wonderful trip."
          : "Salamat sa paggamit ng San-Ka! Sana ay magkaroon ka ng kahanga-hangang biyahe.",
    };

    // Generate HTML for places with images
    let placesHtml = "";
    for (const item of selectedItems) {
      const imageUrl = item.image ? getImageUrl(item.image) : "";

      placesHtml += `
        <div style="display: flex; margin-bottom: 15px; padding: 15px; border-radius: 10px; background-color: #f8f9fa; page-break-inside: avoid;">
          <div style="margin-right: 15px; flex-shrink: 0;">
            ${
              imageUrl
                ? `
              <img src="${imageUrl}" style="width: 100px; height: 100px; border-radius: 8px; object-fit: cover;" crossorigin="anonymous" />
            `
                : `
              <div style="width: 100px; height: 100px; background-color: #e9ecef; border-radius: 8px; display: flex; align-items: center; justify-content: center; text-align: center;">
                <span style="color: #adb5bd; font-size: 11px;">No Image</span>
              </div>
            `
            }
          </div>
          <div style="flex: 1;">
            <h3 style="margin: 0; margin-bottom: 8px; font-size: 16px; color: #1e293b;">${
              item.name
            }</h3>
            ${
              item.suggestedTime
                ? `
              <div style="margin-bottom: 5px; font-size: 12px; color: #22c55e;">
                🕐 ${item.suggestedTime}
              </div>
            `
                : ""
            }
            <div style="margin-bottom: 5px; color: #fbbf24;">
              ${"★".repeat(5)}
            </div>
            <p style="margin: 0; color: #51B4EB; font-weight: bold; font-size: 15px;">${
              item.price || "₱0"
            }</p>
          </div>
        </div>
      `;
    }

    // Generate schedule HTML if available
    let scheduleHtml = "";
    if (schedule && Array.isArray(schedule) && schedule.length > 0) {
      scheduleHtml = `
        <h2 style="color: #1e293b; margin-top: 30px; margin-bottom: 15px; font-size: 20px;">${translations.schedule}</h2>
      `;

      for (const day of schedule) {
        scheduleHtml += `
          <div style="margin-bottom: 20px; padding: 15px; background-color: #eff6ff; border-radius: 10px; page-break-inside: avoid;">
            <h3 style="color: #51B4EB; margin: 0 0 10px 0; font-size: 18px;">
              ${translations.day} ${day.day}${day.date ? ` - ${day.date}` : ""}
            </h3>
            ${
              day.startTime && day.endTime
                ? `
              <p style="margin: 5px 0; font-size: 13px; color: #64748b;">
                ${day.startTime} - ${day.endTime} (${day.totalDuration || ""})
              </p>
            `
                : ""
            }
            ${
              day.places && day.places.length > 0
                ? day.places
                    .map(
                      (place: any) => `
              <div style="margin: 10px 0; padding: 10px; background-color: white; border-radius: 8px;">
                <div style="font-weight: bold; color: #1e293b; margin-bottom: 3px;">${
                  place.name
                }</div>
                ${
                  place.suggestedTime
                    ? `<div style="font-size: 12px; color: #22c55e; margin-bottom: 3px;">⏰ ${place.suggestedTime}</div>`
                    : ""
                }
                ${
                  place.duration
                    ? `<div style="font-size: 12px; color: #94a3b8;">Duration: ${place.duration}</div>`
                    : ""
                }
                ${
                  place.reason
                    ? `<div style="font-size: 12px; color: #64748b; margin-top: 5px; font-style: italic;">${place.reason}</div>`
                    : ""
                }
              </div>
            `
                    )
                    .join("")
                : ""
            }
          </div>
        `;
      }
    }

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
            align-items: flex-start;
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
          .total-amount {
            font-size: 28px;
            font-weight: bold;
          }
          .total-breakdown {
            font-size: 12px;
            margin-top: 5px;
            opacity: 0.9;
          }
          .budget-warning {
            background-color: #fef2f2;
            border-left: 4px solid #dc2626;
            border-radius: 8px;
            padding: 15px;
            margin: 20px 0;
            page-break-inside: avoid;
          }
          .budget-warning-text {
            font-size: 13px;
            color: #991b1b;
            line-height: 1.6;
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
          <p class="generated-date">${
            translations.generatedOn
          } ${new Date().toLocaleDateString()}</p>
        </div>
        
        <div class="trip-info">
          <div class="info-grid">
            ${
              tripInfo.startDate && tripInfo.endDate
                ? `
              <div class="info-item">
                <span class="info-label">${translations.date}:</span>
                <span class="info-value">${tripInfo.startDate} to ${tripInfo.endDate}</span>
              </div>
            `
                : ""
            }
            ${
              tripInfo.hoursAvailable
                ? `
              <div class="info-item">
                <span class="info-label">${translations.duration}:</span>
                <span class="info-value">${tripInfo.hoursAvailable} ${translations.hours}</span>
              </div>
            `
                : ""
            }
            ${
              tripInfo.companions
                ? `
              <div class="info-item">
                <span class="info-label">${translations.companions}:</span>
                <span class="info-value">${tripInfo.companions}</span>
              </div>
            `
                : ""
            }
            ${
              tripInfo.transport
                ? `
              <div class="info-item">
                <span class="info-label">${translations.transport}:</span>
                <span class="info-value">${tripInfo.transport}</span>
              </div>
            `
                : ""
            }
            ${
              tripInfo.mood && tripInfo.mood.length > 0
                ? `
              <div class="info-item">
                <span class="info-label">${translations.mood}:</span>
                <span class="info-value">${
                  Array.isArray(tripInfo.mood)
                    ? tripInfo.mood.join(", ")
                    : tripInfo.mood
                }</span>
              </div>
            `
                : ""
            }
            ${
              tripInfo.goal && tripInfo.goal.length > 0
                ? `
              <div class="info-item">
                <span class="info-label">${translations.goal}:</span>
                <span class="info-value">${
                  Array.isArray(tripInfo.goal)
                    ? tripInfo.goal.join(", ")
                    : tripInfo.goal
                }</span>
              </div>
            `
                : ""
            }
            ${
              tripInfo.budget
                ? `
              <div class="info-item">
                <span class="info-label">${translations.budget}:</span>
                <span class="info-value">₱${tripInfo.budget.toLocaleString()}</span>
              </div>
            `
                : ""
            }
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
            ${(() => {
              // Calculate per-day breakdown
              let numberOfDays = 1;
              if (tripInfo.startDate && tripInfo.endDate) {
                try {
                  const parseDate = (dateStr: string) => {
                    let date = new Date(dateStr);
                    if (isNaN(date.getTime())) {
                      const parts = dateStr.split("/");
                      if (parts.length === 3) {
                        date = new Date(
                          parseInt(parts[2]),
                          parseInt(parts[0]) - 1,
                          parseInt(parts[1])
                        );
                      }
                    }
                    return date;
                  };
                  const start = parseDate(tripInfo.startDate);
                  const end = parseDate(tripInfo.endDate);
                  if (!isNaN(start.getTime()) && !isNaN(end.getTime())) {
                    const diffTime = Math.abs(end.getTime() - start.getTime());
                    const diffDays =
                      Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
                    numberOfDays = diffDays > 0 ? diffDays : 1;
                  }
                } catch (e) {}
              }
              const perDayTotal = totalCost / numberOfDays;
              if (numberOfDays > 1 && perDayTotal > 0) {
                return `<div class="total-breakdown">₱${Math.round(
                  perDayTotal
                ).toLocaleString()}/${
                  translations.days === "mga araw" ? "araw" : "day"
                } × ${numberOfDays} ${
                  numberOfDays === 1
                    ? translations.days === "mga araw"
                      ? "araw"
                      : "day"
                    : translations.days
                }</div>`;
              }
              return "";
            })()}
          </div>
          <div class="total-amount">₱${totalCost.toLocaleString()}</div>
        </div>
        
        ${(() => {
          // Budget warning section
          const userBudget = tripInfo.budget || 0;
          const shortfall = totalCost - userBudget;
          if (userBudget > 0 && totalCost > userBudget && shortfall > 0) {
            const warningMessage =
              language === "en-PH"
                ? `⚠️ Budget Alert: Your estimated cost exceeds your budget by ₱${Math.round(
                    shortfall
                  ).toLocaleString()}. Consider adjusting your selections.`
                : `⚠️ Babala sa Badyet: Ang inyong tinatayang gastos ay lumampas sa inyong badyet ng ₱${Math.round(
                    shortfall
                  ).toLocaleString()}. Isaalang-alang ang pag-adjust ng inyong mga pagpili.`;
            return `
              <div class="budget-warning">
                <div class="budget-warning-text">${warningMessage}</div>
              </div>
            `;
          }
          return "";
        })()}
        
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
      setPdfLoading(true);

      if (!tripData) {
        await showTranslatedAlert(
          "Error",
          language === "en-PH"
            ? "No trip data available to generate PDF"
            : "Walang available na trip data para gumawa ng PDF"
        );
        setPdfLoading(false);
        return;
      }

      // Generate the HTML content with embedded images
      const html = await generatePDFHtml();

      // Create the PDF file
      const { uri } = await Print.printToFileAsync({
        html,
        base64: false,
      });

      console.log("PDF generated at:", uri);

      // Check if sharing is available
      const isSharingAvailable = await Sharing.isAvailableAsync();

      if (isSharingAvailable) {
        // Share the PDF file
        await Sharing.shareAsync(uri, {
          mimeType: "application/pdf",
          dialogTitle:
            language === "en-PH"
              ? "Download your itinerary"
              : "I-download ang iyong itinerary",
          UTI: "com.adobe.pdf",
        });
      } else {
        await showTranslatedAlert(
          "Error",
          language === "en-PH"
            ? "Sharing is not available on this device."
            : "Hindi available ang sharing feature sa device na ito."
        );
      }
    } catch (error) {
      console.error("Error generating PDF:", error);
      await showTranslatedAlert(
        "Error",
        language === "en-PH"
          ? "Failed to generate PDF. Please try again."
          : "Hindi nagawang mag-generate ng PDF. Pakisubukan ulit."
      );
    } finally {
      setPdfLoading(false);
    }
  };

  const handleMarkAsDone = () => {
    showTranslatedAlert(
      "Mark Trip as Done",
      "Are you sure you want to mark this trip as completed? It will be moved to your trip history.",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Mark as Done",
          style: "destructive",
          onPress: async () => {
            try {
              const { error } = await tripService.markTripAsDone(tripData.id);

              if (error) {
                await showTranslatedAlert(
                  "Error",
                  "Failed to mark trip as done. Please try again."
                );
                return;
              }

              await showTranslatedAlert(
                "Success!",
                "Trip marked as completed and moved to history.",
                [
                  {
                    text: "OK",
                    onPress: () => router.push("/dashboard"),
                  },
                ]
              );
            } catch (error) {
              console.error("Error marking trip as done:", error);
              await showTranslatedAlert(
                "Error",
                "An unexpected error occurred."
              );
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <TranslatedText style={styles.loadingText}>Loading...</TranslatedText>
      </View>
    );
  }

  if (!tripData) {
    return (
      <View style={styles.errorContainer}>
        <TranslatedText style={styles.errorText}>Trip not found</TranslatedText>
        <TouchableOpacity
          style={styles.backButton}
          onPress={handleBackToDashboard}
        >
          <TranslatedText style={styles.backButtonText}>
            Back to Dashboard
          </TranslatedText>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButtonHeader}
          onPress={handleBackToDashboard}
        >
          <Ionicons name="arrow-back" size={20} color="#51B4EB" />
        </TouchableOpacity>
        <TranslatedText style={styles.title}>Your Saved Trip</TranslatedText>

        <View style={styles.destinationContainer}>
          <View style={styles.iconContainer}>
            <Image
              source={require("../../assets/itinerary/icons/route.png")}
              style={styles.icon}
            />
          </View>
          <TranslatedText style={styles.destination}>
            {tripData.destination}
          </TranslatedText>
        </View>
      </View>

      <View style={styles.content}>
        {/* Schedule Section */}
        {tripData.schedule &&
        Array.isArray(tripData.schedule) &&
        tripData.schedule.length > 0 ? (
          <View style={styles.scheduleSection}>
            <View style={styles.scheduleSectionHeader}>
              <Ionicons name="calendar" size={24} color="#51B4EB" />
              <TranslatedText style={styles.sectionTitle}>
                Your Schedule
              </TranslatedText>
            </View>

            {tripData.schedule.map((daySchedule: any, dayIndex: number) => (
              <View key={dayIndex} style={styles.dayScheduleCard}>
                <View style={styles.dayHeader}>
                  <Text style={styles.dayNumber}>Day {daySchedule.day}</Text>
                  {daySchedule.date && (
                    <Text style={styles.dayDate}>{daySchedule.date}</Text>
                  )}
                  <View style={styles.spacer} />
                  <Text style={styles.dayDuration}>
                    {daySchedule.totalDuration}
                  </Text>
                </View>

                <View style={styles.dayPlacesList}>
                  {daySchedule.places &&
                    Array.isArray(daySchedule.places) &&
                    daySchedule.places.map((place: any, placeIndex: number) => (
                      <View key={placeIndex} style={styles.timelineItem}>
                        <View style={styles.timelineDot} />
                        {placeIndex < daySchedule.places.length - 1 && (
                          <View style={styles.timelineLine} />
                        )}
                        <View style={styles.timelineContent}>
                          <Text style={styles.timelineTime}>
                            {place.suggestedTime}
                          </Text>
                          <Text style={styles.timelinePlaceName}>
                            {place.name}
                          </Text>
                          {place.timeBlock && (
                            <View style={styles.inlineTimeBlock}>
                              <Text style={styles.inlineTimeBlockText}>
                                {place.timeBlock}
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>
                    ))}
                </View>
              </View>
            ))}
          </View>
        ) : tripData.selected_items &&
          tripData.selected_items.some((item: any) => item.suggestedTime) ? (
          <View style={styles.scheduleInfoNote}>
            <Ionicons
              name="information-circle-outline"
              size={20}
              color="#64748b"
            />
            <TranslatedText style={styles.scheduleInfoText}>
              Schedule information is available for individual places below
            </TranslatedText>
          </View>
        ) : null}

        <TranslatedText style={styles.sectionTitle}>
          Places in Your Itinerary
        </TranslatedText>
        {tripData.selected_items &&
          tripData.selected_items.map((item: any, index: number) => (
            <View key={index} style={styles.itemCard}>
              <View style={styles.itemImageContainer}>
                <Image
                  source={getImageForPlace(item.image)}
                  style={styles.itemImage}
                />
                <View style={styles.heartContainer}>
                  <Ionicons name="heart" size={16} color="#ff6b6b" />
                </View>
              </View>
              <View style={styles.itemDetails}>
                <Text style={styles.itemName}>{item.name}</Text>
                <View style={styles.ratingContainer}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Ionicons
                      key={star}
                      name="star"
                      size={12}
                      color="#FFD700"
                    />
                  ))}
                </View>
                <Text style={styles.itemPrice}>{item.price}</Text>
              </View>
            </View>
          ))}
        <View style={styles.totalContainer}>
          <View>
            <TranslatedText style={styles.totalText}>
              Total Cost:
            </TranslatedText>
            {(() => {
              // Calculate per-day cost and number of days for breakdown display
              const tripInfo = tripData.trip_info || {};
              let numberOfDays = 1;
              if (tripInfo.startDate && tripInfo.endDate) {
                try {
                  const parseDate = (dateStr: string) => {
                    let date = new Date(dateStr);
                    if (isNaN(date.getTime())) {
                      const parts = dateStr.split("/");
                      if (parts.length === 3) {
                        date = new Date(
                          parseInt(parts[2]),
                          parseInt(parts[0]) - 1,
                          parseInt(parts[1])
                        );
                      }
                    }
                    return date;
                  };
                  const start = parseDate(tripInfo.startDate);
                  const end = parseDate(tripInfo.endDate);
                  if (!isNaN(start.getTime()) && !isNaN(end.getTime())) {
                    const diffTime = Math.abs(end.getTime() - start.getTime());
                    const diffDays =
                      Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
                    numberOfDays = diffDays > 0 ? diffDays : 1;
                  }
                } catch (e) {
                  // Silent fail, use default 1 day
                }
              }

              const perDayTotal = (tripData.total_cost || 0) / numberOfDays;

              if (numberOfDays > 1 && perDayTotal > 0) {
                return (
                  <Text style={styles.totalBreakdown}>
                    ₱{Math.round(perDayTotal).toLocaleString()}/day ×{" "}
                    {numberOfDays} {numberOfDays === 1 ? "day" : "days"}
                  </Text>
                );
              }
              return null;
            })()}
          </View>
          <Text style={styles.totalPrice}>
            ₱ {tripData.total_cost?.toLocaleString()}
          </Text>
        </View>

        {/* Budget Warning Banner */}
        {(() => {
          const tripInfo = tripData.trip_info || {};
          const userBudget = tripInfo.budget || 0;
          const totalCost = tripData.total_cost || 0;
          const shortfall = totalCost - userBudget;

          if (userBudget > 0 && totalCost > userBudget && shortfall > 0) {
            return (
              <View style={styles.budgetWarningContainer}>
                <Ionicons
                  name="alert-circle-outline"
                  size={20}
                  color="#dc2626"
                />
                <TranslatedText style={styles.budgetWarningText}>
                  {language === "en-PH"
                    ? `Your estimated cost exceeds your budget by ₱${Math.round(
                        shortfall
                      ).toLocaleString()}. Consider adjusting your selections.`
                    : `Ang inyong tinatayang gastos ay lumampas sa inyong badyet ng ₱${Math.round(
                        shortfall
                      ).toLocaleString()}. Isaalang-alang ang pag-adjust ng inyong mga pagpili.`}
                </TranslatedText>
              </View>
            );
          }
          return null;
        })()}

        {/* Action Buttons */}
        <View style={styles.actionsContainer}>
          <TranslatedText style={styles.sectionTitle}>Actions</TranslatedText>

          {/* View Commute Button - Always show, let commute-route handle loading */}
          <TouchableOpacity
            style={styles.actionButton}
            onPress={handleViewCommute}
          >
            <View style={styles.actionButtonContent}>
              <Ionicons name="bus-outline" size={24} color="#51B4EB" />
              <TranslatedText style={styles.actionButtonText}>
                View Commute Routes
              </TranslatedText>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#94a3b8" />
          </TouchableOpacity>

          {/* Download PDF Button */}
          <TouchableOpacity
            style={[
              styles.actionButton,
              pdfLoading && styles.actionButtonDisabled,
            ]}
            onPress={handleDownloadPDF}
            disabled={pdfLoading}
          >
            <View style={styles.actionButtonContent}>
              <Ionicons
                name={pdfLoading ? "hourglass-outline" : "download-outline"}
                size={24}
                color={pdfLoading ? "#94a3b8" : "#51B4EB"}
              />
              <TranslatedText
                style={[
                  styles.actionButtonText,
                  pdfLoading && styles.actionButtonTextDisabled,
                ]}
              >
                {pdfLoading ? "Generating PDF..." : "Download PDF"}
              </TranslatedText>
            </View>
            {!pdfLoading && (
              <Ionicons name="chevron-forward" size={20} color="#94a3b8" />
            )}
          </TouchableOpacity>

          {/* Mark as Done Button - Only show if trip is still current */}
          {tripData.current_trip && (
            <TouchableOpacity
              style={[styles.actionButton, styles.markAsDoneButton]}
              onPress={handleMarkAsDone}
            >
              <View style={styles.actionButtonContent}>
                <Ionicons
                  name="checkmark-circle-outline"
                  size={24}
                  color="#10b981"
                />
                <TranslatedText
                  style={[styles.actionButtonText, styles.markAsDoneText]}
                >
                  Mark Trip as Done
                </TranslatedText>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#10b981" />
            </TouchableOpacity>
          )}

          {/* Trip Completed Badge - Show if trip is done */}
          {!tripData.current_trip && (
            <View style={styles.completedBadge}>
              <Ionicons name="checkmark-circle" size={24} color="#10b981" />
              <TranslatedText style={styles.completedText}>
                Trip Completed
              </TranslatedText>
            </View>
          )}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f8fafc",
  },
  loadingText: {
    fontSize: 16,
    color: "#64748b",
    fontFamily: "Poppins",
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f8fafc",
    padding: 20,
  },
  errorText: {
    fontSize: 18,
    color: "#64748b",
    fontFamily: "Poppins",
    marginBottom: 20,
  },
  backButton: {
    backgroundColor: "#51B4EB",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
  },
  backButtonText: {
    color: "white",
    fontSize: 16,
    fontFamily: "Poppins-SemiBold",
  },
  header: {
    padding: 24,
    paddingTop: 60,
    paddingBottom: 16,
    backgroundColor: "white",
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  backButtonHeader: {
    marginBottom: 16,
    backgroundColor: "#f1f5f9",
    padding: 12,
    borderRadius: 12,
    alignSelf: "flex-start",
    justifyContent: "center",
    alignItems: "center",
    width: 44,
    height: 44,
  },
  title: {
    marginTop: 8,
    fontSize: 16,
    fontWeight: "400",
    color: "#64748b",
    fontFamily: "Poppins",
    lineHeight: 22,
  },
  destinationContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
    marginTop: 8,
  },
  iconContainer: {
    marginRight: 12,
    backgroundColor: "#51B4EB",
    padding: 8,
    borderRadius: 12,
  },
  icon: {
    width: 24,
    height: 24,
    tintColor: "white",
  },
  destination: {
    fontSize: 28,
    fontWeight: "800",
    color: "#1e293b",
    fontFamily: "Poppins-ExtraBold",
    letterSpacing: -0.5,
  },
  tripInfoContainer: {
    marginTop: 12,
  },
  tripInfoText: {
    fontSize: 14,
    color: "#64748b",
    fontFamily: "Poppins",
    marginBottom: 4,
  },
  content: {
    padding: 24,
    paddingTop: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    marginBottom: 16,
  },
  itemCard: {
    flexDirection: "row",
    backgroundColor: "white",
    borderRadius: 16,
    marginBottom: 16,
    padding: 16,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  itemImageContainer: {
    position: "relative",
    marginRight: 16,
  },
  itemImage: {
    width: 80,
    height: 80,
    borderRadius: 12,
  },
  heartContainer: {
    position: "absolute",
    top: 8,
    right: 8,
    backgroundColor: "white",
    borderRadius: 12,
    padding: 4,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  itemDetails: {
    flex: 1,
    justifyContent: "space-between",
  },
  itemName: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1e293b",
    marginBottom: 4,
    fontFamily: "Poppins-Bold",
  },
  ratingContainer: {
    flexDirection: "row",
    marginBottom: 4,
  },
  itemPrice: {
    fontSize: 18,
    fontWeight: "700",
    color: "#51B4EB",
    marginBottom: 8,
    fontFamily: "Poppins-Bold",
  },
  totalContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "white",
    padding: 20,
    borderRadius: 16,
    marginBottom: 24,
    marginTop: 8,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  totalText: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
  },
  totalBreakdown: {
    fontSize: 12,
    color: "#64748b",
    marginTop: 4,
    fontFamily: "Poppins",
  },
  totalPrice: {
    fontSize: 24,
    fontWeight: "800",
    color: "#51B4EB",
    fontFamily: "Poppins-ExtraBold",
  },
  budgetWarningContainer: {
    backgroundColor: "#fef2f2",
    borderLeftWidth: 4,
    borderLeftColor: "#dc2626",
    borderRadius: 12,
    padding: 16,
    marginBottom: 24,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    elevation: 2,
    shadowColor: "#dc2626",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  budgetWarningText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    color: "#991b1b",
    fontFamily: "Poppins",
  },
  tripDetailsContainer: {
    backgroundColor: "white",
    padding: 20,
    borderRadius: 16,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  tripDetail: {
    fontSize: 16,
    color: "#64748b",
    fontFamily: "Poppins",
    marginBottom: 8,
  },
  actionsContainer: {
    marginTop: 24,
    backgroundColor: "white",
    padding: 20,
    borderRadius: 16,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#f8fafc",
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  actionButtonContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  actionButtonText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
  },
  markAsDoneButton: {
    backgroundColor: "#f0fdf4",
    borderColor: "#86efac",
  },
  markAsDoneText: {
    color: "#10b981",
  },
  completedBadge: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f0fdf4",
    padding: 16,
    borderRadius: 12,
    gap: 8,
  },
  completedText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#10b981",
    fontFamily: "Poppins-Bold",
  },
  // Schedule Section Styles
  scheduleSection: {
    backgroundColor: "white",
    borderRadius: 20,
    padding: 20,
    marginBottom: 24,
    elevation: 4,
    shadowColor: "#51B4EB",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    borderWidth: 2,
    borderColor: "#e0f2fe",
  },
  scheduleSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 20,
    paddingBottom: 16,
    borderBottomWidth: 2,
    borderBottomColor: "#e0f2fe",
  },
  dayScheduleCard: {
    marginBottom: 16,
    backgroundColor: "#f8fafc",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  dayHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  dayNumber: {
    fontSize: 18,
    fontWeight: "800",
    color: "#51B4EB",
    fontFamily: "Poppins-ExtraBold",
    marginRight: 12,
  },
  dayDate: {
    fontSize: 14,
    color: "#64748b",
    fontFamily: "Poppins-Medium",
    fontWeight: "500",
  },
  spacer: {
    flex: 1,
  },
  dayDuration: {
    fontSize: 13,
    color: "#22c55e",
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
    backgroundColor: "#f0fdf4",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 8,
  },
  dayPlacesList: {
    gap: 4,
  },
  timelineItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    position: "relative",
    paddingLeft: 12,
  },
  timelineDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#51B4EB",
    marginRight: 12,
    marginTop: 6,
    borderWidth: 2,
    borderColor: "white",
    elevation: 2,
    shadowColor: "#51B4EB",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 2,
  },
  timelineLine: {
    position: "absolute",
    left: 17,
    top: 18,
    width: 2,
    height: 40,
    backgroundColor: "#bfdbfe",
  },
  timelineContent: {
    flex: 1,
    backgroundColor: "white",
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  timelineTime: {
    fontSize: 13,
    color: "#22c55e",
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
    marginBottom: 4,
  },
  timelinePlaceName: {
    fontSize: 14,
    color: "#1e293b",
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
  inlineTimeBlock: {
    backgroundColor: "#eff6ff",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginTop: 6,
    alignSelf: "flex-start",
  },
  inlineTimeBlockText: {
    fontSize: 10,
    color: "#51B4EB",
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  scheduleInfoNote: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f8fafc",
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
    gap: 12,
    borderLeftWidth: 4,
    borderLeftColor: "#64748b",
  },
  scheduleInfoText: {
    flex: 1,
    fontSize: 13,
    color: "#64748b",
    fontFamily: "Poppins",
    lineHeight: 18,
  },
  actionButtonDisabled: {
    opacity: 0.5,
  },
  actionButtonTextDisabled: {
    color: "#94a3b8",
  },
  // Route Section Styles
  routesSection: {
    backgroundColor: "white",
    borderRadius: 20,
    padding: 20,
    marginBottom: 24,
    elevation: 4,
    shadowColor: "#51B4EB",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    borderWidth: 2,
    borderColor: "#e0f2fe",
  },
  routesSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 20,
    paddingBottom: 16,
    borderBottomWidth: 2,
    borderBottomColor: "#e0f2fe",
  },
  routesLoadingContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    gap: 12,
  },
  routesLoadingText: {
    fontSize: 14,
    color: "#64748b",
    fontFamily: "Poppins",
  },
  routesContainer: {
    gap: 16,
  },
  routeCard: {
    backgroundColor: "#f8fafc",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginBottom: 12,
  },
  routeHeader: {
    marginBottom: 12,
  },
  routeLocations: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
  },
  locationText: {
    fontSize: 14,
    color: "#1e293b",
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
    flex: 1,
  },
  routeDetails: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 8,
  },
  routeDetailItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "white",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  routeDetailText: {
    fontSize: 13,
    color: "#1e293b",
    fontWeight: "500",
    fontFamily: "Poppins-Medium",
  },
  routeDetailsText: {
    fontSize: 13,
    color: "#64748b",
    fontFamily: "Poppins",
    lineHeight: 18,
    marginTop: 8,
  },
  routeTimingInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#f0fdf4",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    marginTop: 8,
    borderLeftWidth: 3,
    borderLeftColor: "#22c55e",
  },
  routeTimingText: {
    fontSize: 12,
    color: "#166534",
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
    flex: 1,
  },
});

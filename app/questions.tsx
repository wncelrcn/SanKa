import {
  View,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Text,
} from "react-native";
import Slider from "@react-native-community/slider";
import { Calendar } from "react-native-calendars";
import { router } from "expo-router";
import { useState, useEffect, useRef } from "react";
import * as Location from "expo-location";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { placeService } from "../lib/database";
import TranslatedText from "../components/TranslatedText";
import { useLanguage } from "../lib/LanguageContext";

interface AnswerData {
  startLocation?: string;
  destination?: string;
  timing?: string;
  customDate?: string;
  startDate?: Date;
  endDate?: Date;
  hoursAvailable?: number;
  startTime?: { hour: number; minute: number; period: string };
  endTime?: { hour: number; minute: number; period: string };
  timeAvailable?: string;
  customTime?: string;
  mood?: string[];
  customMood?: string;
  goal?: string[];
  customGoal?: string;
  companions?: string;
  transport?: string;
  budget?: number;
}

const moods = [
  { emoji: "😌", label: "Relaxing" },
  { emoji: "🌋", label: "Adventurous" },
  { emoji: "❤️", label: "Romantic" },
  { emoji: "🎉", label: "Fun" },
  { emoji: "🌿", label: "Peaceful" },
];

const goals = [
  { emoji: "🌍", label: "Discover new places" },
  { emoji: "🍜", label: "Food trip" },
  { emoji: "🛋️", label: "Chill & unwind" },
  { emoji: "🏛️", label: "Culture & history" },
  { emoji: "🌲", label: "Nature escape" },
];

const companions = [
  { emoji: "✨", label: "Alone" },
  { emoji: "💑", label: "Partner" },
  { emoji: "👯", label: "Friends" },
  { emoji: "👨‍👩‍👧‍👦", label: "Family" },
  { emoji: "👔", label: "Workmates" },
];

const transportOptions = [
  { emoji: "🚍", label: "Commute" },
  { emoji: "🚗", label: "Vehicle" },
];

export default function Questions() {
  const [currentScreen, setCurrentScreen] = useState(0);
  const [answers, setAnswers] = useState<AnswerData>({});
  const [currentLocation, setCurrentLocation] = useState("Getting location...");
  const [customDestination, setCustomDestination] = useState("");

  const [showTimePicker, setShowTimePicker] = useState(false);
  const [locationSuggestions, setLocationSuggestions] = useState<string[]>([]);
  const [allLocations, setAllLocations] = useState<string[]>([]);
  const [searchResults, setSearchResults] = useState<string[]>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [selectedDates, setSelectedDates] = useState<{ [key: string]: any }>(
    {}
  );
  const [markedDates, setMarkedDates] = useState<{ [key: string]: any }>({});
  const [userName, setUserName] = useState("");
  const { language } = useLanguage();

  // Time picker states
  const [startHour, setStartHour] = useState(9);
  const [startMinute, setStartMinute] = useState(0);
  const [startPeriod, setStartPeriod] = useState("AM");
  const [endHour, setEndHour] = useState(5);
  const [endMinute, setEndMinute] = useState(0);
  const [endPeriod, setEndPeriod] = useState("PM");
  const [timeError, setTimeError] = useState("");
  const [editingTime, setEditingTime] = useState<"start" | "end" | null>(null);
  const [selectedPreset, setSelectedPreset] = useState<string>("");

  // Scroll refs for wheel pickers
  const hourScrollRef = useRef<ScrollView>(null);
  const minuteScrollRef = useRef<ScrollView>(null);
  const periodScrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    getCurrentLocation();
    getUserName();
    fetchLocationSuggestions();
  }, []);

  const fetchLocationSuggestions = async () => {
    try {
      const { data, error } = await placeService.getUniqueLocations();

      if (error) {
        console.error("Error fetching location suggestions:", error);
        return;
      }

      if (data && data.length > 0) {
        // Store all locations for search functionality
        setAllLocations(data);

        // Show 4 random suggestions initially
        const shuffled = [...data].sort(() => 0.5 - Math.random());
        setLocationSuggestions(shuffled.slice(0, 4));
      }
    } catch (error) {
      console.error("Error fetching location suggestions:", error);
    }
  };

  // Search functionality
  const handleDestinationSearch = (searchText: string) => {
    setCustomDestination(searchText);

    if (searchText.trim() === "") {
      // Show random suggestions when search is empty
      const shuffled = [...allLocations].sort(() => 0.5 - Math.random());
      setLocationSuggestions(shuffled.slice(0, 4));
      setShowSearchResults(false);
      return;
    }

    // Filter locations based on search text
    const filtered = allLocations.filter((location) =>
      location.toLowerCase().includes(searchText.toLowerCase())
    );

    // Show top 6 search results
    setSearchResults(filtered.slice(0, 6));
    setShowSearchResults(true);
  };

  const getUserName = async () => {
    try {
      const storedName = await AsyncStorage.getItem("userName");
      if (storedName) {
        setUserName(storedName);
      }
    } catch (error) {
      console.error("Error getting user name:", error);
    }
  };

  const getCurrentLocation = async () => {
    try {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setCurrentLocation("Location permission denied");
        return;
      }

      let location = await Location.getCurrentPositionAsync({});
      let address = await Location.reverseGeocodeAsync({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      });

      if (address[0]) {
        const locationString = `${
          address[0].city || address[0].subregion || address[0].region
        }${address[0].region ? ", " + address[0].region : ""}`;
        setCurrentLocation(locationString);
        setAnswers((prev) => ({ ...prev, startLocation: locationString }));
      }
    } catch (error) {
      setCurrentLocation("Unable to get location");
    }
  };

  const handleNext = () => {
    if (currentScreen < 4) {
      setCurrentScreen(currentScreen + 1);
    } else {
      // Pass trip information to the next screen
      const params = new URLSearchParams();
      if (answers.destination)
        params.append("destination", answers.destination);
      if (answers.startDate)
        params.append("startDate", answers.startDate.toLocaleDateString());
      if (answers.endDate)
        params.append("endDate", answers.endDate.toLocaleDateString());
      if (answers.hoursAvailable)
        params.append("hoursAvailable", answers.hoursAvailable.toString());
      if (answers.startTime)
        params.append("startTime", JSON.stringify(answers.startTime));
      if (answers.endTime)
        params.append("endTime", JSON.stringify(answers.endTime));
      if (answers.mood) params.append("mood", answers.mood.join(","));
      if (answers.customMood) params.append("customMood", answers.customMood);
      if (answers.goal) params.append("goal", answers.goal.join(","));
      if (answers.customGoal) params.append("customGoal", answers.customGoal);
      if (answers.companions) params.append("companions", answers.companions);
      if (answers.transport) params.append("transport", answers.transport);
      if (answers.budget) params.append("budget", answers.budget.toString());

      router.push({
        pathname: "/loading",
        params: Object.fromEntries(params),
      });
    }
  };

  const handleBack = () => {
    if (currentScreen > 0) {
      setCurrentScreen(currentScreen - 1);
    } else {
      router.push("/chatbot");
    }
  };

  const updateAnswer = (key: keyof AnswerData, value: any) => {
    setAnswers((prev) => ({ ...prev, [key]: value }));
  };

  const toggleArrayAnswer = (key: keyof AnswerData, value: string) => {
    const currentArray = (answers[key] as string[]) || [];
    const newArray = currentArray.includes(value)
      ? currentArray.filter((item) => item !== value)
      : [...currentArray, value];
    setAnswers((prev) => ({ ...prev, [key]: newArray }));
  };

  const calculateDayDifference = (start: Date, end: Date) => {
    const timeDiff = end.getTime() - start.getTime();
    return Math.ceil(timeDiff / (1000 * 3600 * 24));
  };

  const onDayPress = (day: any) => {
    const dateString = day.dateString;
    const selectedDatesArray = Object.keys(selectedDates);

    if (selectedDatesArray.length === 0) {
      // First date selection
      const newSelectedDates = {
        [dateString]: {
          selected: true,
          startingDay: true,
          endingDay: true,
          color: "#3498db",
        },
      };
      setSelectedDates(newSelectedDates);
      setMarkedDates(newSelectedDates);
      updateAnswer("startDate", new Date(dateString));
      updateAnswer("endDate", new Date(dateString));
      setShowTimePicker(true); // Single day selected - show time picker
    } else if (selectedDatesArray.length === 1) {
      const firstDate = selectedDatesArray[0];
      const start = new Date(
        Math.min(new Date(firstDate).getTime(), new Date(dateString).getTime())
      );
      const end = new Date(
        Math.max(new Date(firstDate).getTime(), new Date(dateString).getTime())
      );

      // Create range
      const range: { [key: string]: any } = {};
      const currentDate = new Date(start);

      while (currentDate <= end) {
        const current = currentDate.toISOString().split("T")[0];
        const isStart = current === start.toISOString().split("T")[0];
        const isEnd = current === end.toISOString().split("T")[0];

        range[current] = {
          selected: true,
          startingDay: isStart,
          endingDay: isEnd,
          color: "#3498db",
        };

        currentDate.setDate(currentDate.getDate() + 1);
      }

      setSelectedDates(range);
      setMarkedDates(range);
      updateAnswer("startDate", start);
      updateAnswer("endDate", end);

      const dayDiff = calculateDayDifference(start, end);

      // Always show time picker to get specific start and end times
      setShowTimePicker(true);

      // For multi-day trips, calculate hours based on full days plus specific times
      // This will be recalculated when times are selected
    } else {
      // Reset selection
      const newSelectedDates = {
        [dateString]: {
          selected: true,
          startingDay: true,
          endingDay: true,
          color: "#3498db",
        },
      };
      setSelectedDates(newSelectedDates);
      setMarkedDates(newSelectedDates);
      updateAnswer("startDate", new Date(dateString));
      updateAnswer("endDate", new Date(dateString));
      setShowTimePicker(true); // Single day selected - show time picker
    }
  };

  const handleDateSelection = (type: "start" | "end", date: Date) => {
    if (type === "start") {
      updateAnswer("startDate", date);
    } else {
      updateAnswer("endDate", date);
    }

    // Show time picker for same-day trips
    if (answers.startDate && answers.endDate) {
      const dayDiff = calculateDayDifference(
        answers.startDate,
        answers.endDate
      );
      setShowTimePicker(dayDiff < 1);
    }
  };

  // Validate time selection (can't go back in time)
  const validateTime = () => {
    // Convert to 24-hour format for comparison
    const startHour24 =
      startPeriod === "AM"
        ? startHour === 12
          ? 0
          : startHour
        : startHour === 12
        ? 12
        : startHour + 12;
    const endHour24 =
      endPeriod === "AM"
        ? endHour === 12
          ? 0
          : endHour
        : endHour === 12
        ? 12
        : endHour + 12;

    const startTotalMinutes = startHour24 * 60 + startMinute;
    const endTotalMinutes = endHour24 * 60 + endMinute;

    // For multi-day trips, we need to check if dates are available
    if (answers.startDate && answers.endDate) {
      const dayDiff = calculateDayDifference(
        answers.startDate,
        answers.endDate
      );

      if (dayDiff === 0) {
        // Single day trip - end time must be after start time
        if (endTotalMinutes <= startTotalMinutes) {
          setTimeError("End time must be after start time");
          return false;
        }

        setTimeError("");

        // Calculate hours for single day
        const totalMinutes = endTotalMinutes - startTotalMinutes;
        const hoursAvailable = Math.round((totalMinutes / 60) * 10) / 10;

        updateAnswer("hoursAvailable", hoursAvailable);
      } else {
        // Multi-day trip - calculate total hours from start date+time to end date+time
        setTimeError("");

        // Create date objects with times
        const startDateTime = new Date(answers.startDate);
        startDateTime.setHours(startHour24, startMinute, 0, 0);

        const endDateTime = new Date(answers.endDate);
        endDateTime.setHours(endHour24, endMinute, 0, 0);

        // Calculate total hours between start and end
        const totalMilliseconds =
          endDateTime.getTime() - startDateTime.getTime();

        if (totalMilliseconds <= 0) {
          setTimeError("End date/time must be after start date/time");
          return false;
        }

        const totalHours =
          Math.round((totalMilliseconds / (1000 * 60 * 60)) * 10) / 10;

        updateAnswer("hoursAvailable", totalHours);
      }
    } else {
      // No dates selected yet, just validate times for single day scenario
      if (endTotalMinutes <= startTotalMinutes) {
        setTimeError("End time must be after start time");
        return false;
      }

      setTimeError("");

      const totalMinutes = endTotalMinutes - startTotalMinutes;
      const hoursAvailable = Math.round((totalMinutes / 60) * 10) / 10;

      updateAnswer("hoursAvailable", hoursAvailable);
    }

    updateAnswer("startTime", {
      hour: startHour,
      minute: startMinute,
      period: startPeriod,
    });
    updateAnswer("endTime", {
      hour: endHour,
      minute: endMinute,
      period: endPeriod,
    });

    return true;
  };

  // Update hours when time changes
  useEffect(() => {
    if (showTimePicker) {
      validateTime();
    }
  }, [
    startHour,
    startMinute,
    startPeriod,
    endHour,
    endMinute,
    endPeriod,
    showTimePicker,
  ]);

  // Check if current time matches any preset
  useEffect(() => {
    if (showTimePicker) {
      const presets = ["morning", "afternoon", "evening", "fullday"];
      for (const preset of presets) {
        if (isPresetActive(preset)) {
          setSelectedPreset(preset);
          return;
        }
      }
      setSelectedPreset("");
    }
  }, [
    startHour,
    startMinute,
    startPeriod,
    endHour,
    endMinute,
    endPeriod,
    showTimePicker,
  ]);

  // Quick preset time ranges
  const applyTimePreset = (preset: string) => {
    setEditingTime(null);
    setSelectedPreset(preset);
    switch (preset) {
      case "morning":
        setStartHour(8);
        setStartMinute(0);
        setStartPeriod("AM");
        setEndHour(12);
        setEndMinute(0);
        setEndPeriod("PM");
        break;
      case "afternoon":
        setStartHour(1);
        setStartMinute(0);
        setStartPeriod("PM");
        setEndHour(6);
        setEndMinute(0);
        setEndPeriod("PM");
        break;
      case "evening":
        setStartHour(5);
        setStartMinute(0);
        setStartPeriod("PM");
        setEndHour(10);
        setEndMinute(0);
        setEndPeriod("PM");
        break;
      case "fullday":
        setStartHour(8);
        setStartMinute(0);
        setStartPeriod("AM");
        setEndHour(8);
        setEndMinute(0);
        setEndPeriod("PM");
        break;
    }
  };

  // Determine if a preset is currently active
  const isPresetActive = (preset: string) => {
    switch (preset) {
      case "morning":
        return (
          startHour === 8 &&
          startMinute === 0 &&
          startPeriod === "AM" &&
          endHour === 12 &&
          endMinute === 0 &&
          endPeriod === "PM"
        );
      case "afternoon":
        return (
          startHour === 1 &&
          startMinute === 0 &&
          startPeriod === "PM" &&
          endHour === 6 &&
          endMinute === 0 &&
          endPeriod === "PM"
        );
      case "evening":
        return (
          startHour === 5 &&
          startMinute === 0 &&
          startPeriod === "PM" &&
          endHour === 10 &&
          endMinute === 0 &&
          endPeriod === "PM"
        );
      case "fullday":
        return (
          startHour === 8 &&
          startMinute === 0 &&
          startPeriod === "AM" &&
          endHour === 8 &&
          endMinute === 0 &&
          endPeriod === "PM"
        );
      default:
        return false;
    }
  };

  const formatTime = (hour: number, minute: number, period: string) => {
    return `${hour}:${minute.toString().padStart(2, "0")} ${period}`;
  };

  // Wheel picker scroll handlers
  const ITEM_HEIGHT = 44;

  const handleHourScroll = (event: any) => {
    const offsetY = event.nativeEvent.contentOffset.y;
    const index = Math.round(offsetY / ITEM_HEIGHT);
    const selectedHour = index + 1; // Hours are 1-12

    if (selectedHour >= 1 && selectedHour <= 12) {
      if (editingTime === "start") {
        setStartHour(selectedHour);
      } else {
        setEndHour(selectedHour);
      }
    }
  };

  const handleMinuteScroll = (event: any) => {
    const offsetY = event.nativeEvent.contentOffset.y;
    const index = Math.round(offsetY / ITEM_HEIGHT);
    const selectedMinute = index; // Minutes are 0-59

    if (selectedMinute >= 0 && selectedMinute <= 59) {
      if (editingTime === "start") {
        setStartMinute(selectedMinute);
      } else {
        setEndMinute(selectedMinute);
      }
    }
  };

  const handlePeriodScroll = (event: any) => {
    const offsetY = event.nativeEvent.contentOffset.y;
    const index = Math.round(offsetY / ITEM_HEIGHT);
    const periods = ["AM", "PM"];

    if (index >= 0 && index < periods.length) {
      if (editingTime === "start") {
        setStartPeriod(periods[index]);
      } else {
        setEndPeriod(periods[index]);
      }
    }
  };

  // Scroll to selected values when picker opens
  useEffect(() => {
    if (editingTime && hourScrollRef.current) {
      const currentHour = editingTime === "start" ? startHour : endHour;
      const currentMinute = editingTime === "start" ? startMinute : endMinute;
      const currentPeriod = editingTime === "start" ? startPeriod : endPeriod;

      // Scroll to selected positions
      setTimeout(() => {
        hourScrollRef.current?.scrollTo({
          y: (currentHour - 1) * ITEM_HEIGHT,
          animated: true,
        });
        minuteScrollRef.current?.scrollTo({
          y: currentMinute * ITEM_HEIGHT,
          animated: true,
        });
        periodScrollRef.current?.scrollTo({
          y: (currentPeriod === "PM" ? 1 : 0) * ITEM_HEIGHT,
          animated: true,
        });
      }, 100);
    }
  }, [editingTime]);

  const renderScreen1 = () => (
    <ScrollView style={styles.screenContainer}>
      <View style={styles.header}>
        <TranslatedText style={styles.greeting}>
          Saan ka papunta?
        </TranslatedText>
      </View>

      <View style={styles.section}>
        <TranslatedText style={styles.sectionTitle}>
          📍 Current Location
        </TranslatedText>
        <View style={styles.currentLocationCard}>
          <TranslatedText style={styles.currentLocationText}>
            {currentLocation}
          </TranslatedText>
        </View>
      </View>

      <View style={styles.section}>
        <TranslatedText style={styles.sectionTitle}>
          📍 Where do you want to go?
        </TranslatedText>

        {/* Enhanced Search Input */}
        <View style={styles.searchContainer}>
          <Ionicons
            name="search"
            size={20}
            color="#64748b"
            style={styles.searchIcon}
          />
          <TextInput
            style={styles.searchInput}
            placeholder="Search destinations..."
            placeholderTextColor="#94a3b8"
            value={customDestination}
            onChangeText={handleDestinationSearch}
            onEndEditing={() => updateAnswer("destination", customDestination)}
            autoCapitalize="words"
            autoCorrect={false}
          />
          {customDestination.length > 0 && (
            <TouchableOpacity
              style={styles.clearButton}
              onPress={() => {
                setCustomDestination("");
                setShowSearchResults(false);
                // Show random suggestions when cleared
                const shuffled = [...allLocations].sort(
                  () => 0.5 - Math.random()
                );
                setLocationSuggestions(shuffled.slice(0, 4));
              }}
            >
              <Ionicons name="close-circle" size={20} color="#64748b" />
            </TouchableOpacity>
          )}
        </View>

        {/* Search Results or Random Suggestions */}
        <TranslatedText style={styles.suggestionTitle}>
          {showSearchResults ? "Search Results" : "Popular Destinations"}
        </TranslatedText>

        <View style={styles.suggestionsGrid}>
          {(showSearchResults ? searchResults : locationSuggestions).map(
            (location: string, index: number) => (
              <TouchableOpacity
                key={`${location}-${index}`}
                style={[
                  styles.suggestionCard,
                  answers.destination === location &&
                    styles.selectedSuggestionCard,
                ]}
                onPress={() => {
                  updateAnswer("destination", location);
                  setCustomDestination(location);
                  setShowSearchResults(false);
                }}
              >
                <View style={styles.suggestionContent}>
                  <Ionicons name="location" size={16} color="#51B4EB" />
                  <TranslatedText
                    style={[
                      styles.suggestionText,
                      answers.destination === location &&
                        styles.selectedSuggestionText,
                    ]}
                  >
                    {location}
                  </TranslatedText>
                </View>
                {answers.destination === location && (
                  <Ionicons name="checkmark-circle" size={20} color="#51B4EB" />
                )}
              </TouchableOpacity>
            )
          )}
        </View>

        {/* Show more results option for search */}
        {showSearchResults && searchResults.length >= 6 && (
          <TouchableOpacity
            style={styles.showMoreButton}
            onPress={() => {
              // Show all filtered results
              setLocationSuggestions(searchResults);
              setShowSearchResults(false);
            }}
          >
            <Text style={styles.showMoreText}>
              Show{" "}
              {allLocations
                .filter((loc) =>
                  loc.toLowerCase().includes(customDestination.toLowerCase())
                )
                .length.toString()}{" "}
              more results
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </ScrollView>
  );

  const renderScreen2 = () => (
    <ScrollView style={styles.screenContainer}>
      <View style={styles.section}>
        <TranslatedText style={styles.sectionTitle}>
          ⏰ When are you planning to go?
        </TranslatedText>
        <TranslatedText style={styles.subtitle}>
          Select date range on the calendar
        </TranslatedText>

        <View style={styles.calendarContainer}>
          <Calendar
            onDayPress={onDayPress}
            markedDates={markedDates}
            markingType={"period"}
            theme={{
              backgroundColor: "#ffffff",
              calendarBackground: "#ffffff",
              textSectionTitleColor: "#2c3e50",
              selectedDayBackgroundColor: "#3498db",
              selectedDayTextColor: "#ffffff",
              todayTextColor: "#3498db",
              dayTextColor: "#2c3e50",
              textDisabledColor: "#bdc3c7",
              dotColor: "#3498db",
              selectedDotColor: "#ffffff",
              arrowColor: "#3498db",
              disabledArrowColor: "#bdc3c7",
              monthTextColor: "#2c3e50",
              indicatorColor: "#3498db",
              textDayFontWeight: "500",
              textMonthFontWeight: "bold",
              textDayHeaderFontWeight: "600",
              textDayFontSize: 16,
              textMonthFontSize: 18,
              textDayHeaderFontSize: 14,
            }}
            minDate={new Date().toISOString().split("T")[0]}
          />
        </View>

        {answers.startDate && answers.endDate && (
          <View style={styles.selectedDatesContainer}>
            <Text style={styles.selectedDatesText}>
              Selected: {answers.startDate.toLocaleDateString()}
              {answers.startDate.toDateString() !==
              answers.endDate.toDateString()
                ? ` - ${answers.endDate.toLocaleDateString()}`
                : ""}
            </Text>
          </View>
        )}

        {showTimePicker && (
          <View style={styles.timePickerContainer}>
            <TranslatedText style={styles.sectionTitle}>
              🕐 Select Time Duration
            </TranslatedText>
            <TranslatedText style={styles.subtitle}>
              {answers.startDate &&
              answers.endDate &&
              calculateDayDifference(answers.startDate, answers.endDate) > 0
                ? "Start time on first day, end time on last day"
                : "Choose a preset or customize your time"}
            </TranslatedText>

            {/* Quick Presets */}
            <View style={styles.presetsContainer}>
              <TouchableOpacity
                style={[
                  styles.presetButton,
                  isPresetActive("morning") && styles.selectedPresetButton,
                ]}
                onPress={() => applyTimePreset("morning")}
              >
                <Text
                  style={[
                    styles.presetEmoji,
                    isPresetActive("morning") && styles.selectedPresetEmoji,
                  ]}
                >
                  🌅
                </Text>
                <TranslatedText
                  style={[
                    styles.presetLabel,
                    isPresetActive("morning") && styles.selectedPresetLabel,
                  ]}
                >
                  Morning
                </TranslatedText>
                <TranslatedText
                  style={[
                    styles.presetTime,
                    isPresetActive("morning") && styles.selectedPresetTime,
                  ]}
                >
                  8AM - 12PM
                </TranslatedText>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.presetButton,
                  isPresetActive("afternoon") && styles.selectedPresetButton,
                ]}
                onPress={() => applyTimePreset("afternoon")}
              >
                <Text
                  style={[
                    styles.presetEmoji,
                    isPresetActive("afternoon") && styles.selectedPresetEmoji,
                  ]}
                >
                  ☀️
                </Text>
                <TranslatedText
                  style={[
                    styles.presetLabel,
                    isPresetActive("afternoon") && styles.selectedPresetLabel,
                  ]}
                >
                  Afternoon
                </TranslatedText>
                <TranslatedText
                  style={[
                    styles.presetTime,
                    isPresetActive("afternoon") && styles.selectedPresetTime,
                  ]}
                >
                  1PM - 6PM
                </TranslatedText>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.presetButton,
                  isPresetActive("evening") && styles.selectedPresetButton,
                ]}
                onPress={() => applyTimePreset("evening")}
              >
                <Text
                  style={[
                    styles.presetEmoji,
                    isPresetActive("evening") && styles.selectedPresetEmoji,
                  ]}
                >
                  🌆
                </Text>
                <TranslatedText
                  style={[
                    styles.presetLabel,
                    isPresetActive("evening") && styles.selectedPresetLabel,
                  ]}
                >
                  Evening
                </TranslatedText>
                <TranslatedText
                  style={[
                    styles.presetTime,
                    isPresetActive("evening") && styles.selectedPresetTime,
                  ]}
                >
                  5PM - 10PM
                </TranslatedText>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.presetButton,
                  isPresetActive("fullday") && styles.selectedPresetButton,
                ]}
                onPress={() => applyTimePreset("fullday")}
              >
                <Text
                  style={[
                    styles.presetEmoji,
                    isPresetActive("fullday") && styles.selectedPresetEmoji,
                  ]}
                >
                  🌤️
                </Text>
                <TranslatedText
                  style={[
                    styles.presetLabel,
                    isPresetActive("fullday") && styles.selectedPresetLabel,
                  ]}
                >
                  Full Day
                </TranslatedText>
                <TranslatedText
                  style={[
                    styles.presetTime,
                    isPresetActive("fullday") && styles.selectedPresetTime,
                  ]}
                >
                  8AM - 8PM
                </TranslatedText>
              </TouchableOpacity>
            </View>

            {/* Custom Time Cards */}
            <Text style={styles.customTimeTitle}>Or customize your time:</Text>

            <View style={styles.timeCardsRow}>
              {/* Start Time Card */}
              <TouchableOpacity
                style={[
                  styles.timeCard,
                  editingTime === "start" && styles.timeCardActive,
                ]}
                onPress={() =>
                  setEditingTime(editingTime === "start" ? null : "start")
                }
              >
                <Text style={styles.timeCardLabel}>
                  Start Time
                  {answers.startDate &&
                    answers.endDate &&
                    calculateDayDifference(answers.startDate, answers.endDate) >
                      0 &&
                    ` (${answers.startDate.toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })})`}
                </Text>
                <TranslatedText style={styles.timeCardValue}>
                  {formatTime(startHour, startMinute, startPeriod)}
                </TranslatedText>
              </TouchableOpacity>

              <View style={styles.timeArrow}>
                <Text style={styles.timeArrowText}>→</Text>
              </View>

              {/* End Time Card */}
              <TouchableOpacity
                style={[
                  styles.timeCard,
                  editingTime === "end" && styles.timeCardActive,
                ]}
                onPress={() =>
                  setEditingTime(editingTime === "end" ? null : "end")
                }
              >
                <Text style={styles.timeCardLabel}>
                  End Time
                  {answers.startDate &&
                    answers.endDate &&
                    calculateDayDifference(answers.startDate, answers.endDate) >
                      0 &&
                    ` (${answers.endDate.toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })})`}
                </Text>
                <TranslatedText style={styles.timeCardValue}>
                  {formatTime(endHour, endMinute, endPeriod)}
                </TranslatedText>
              </TouchableOpacity>
            </View>

            {/* Time Picker Controls - Wheel Style */}
            {editingTime && (
              <View style={styles.timeWheelContainer}>
                <View style={styles.wheelPickerWrapper}>
                  <View style={styles.wheelPickerRow}>
                    {/* Hour Wheel */}
                    <ScrollView
                      ref={hourScrollRef}
                      style={styles.wheelColumn}
                      contentContainerStyle={styles.wheelColumnContent}
                      showsVerticalScrollIndicator={false}
                      snapToInterval={ITEM_HEIGHT}
                      decelerationRate="fast"
                      nestedScrollEnabled={true}
                      onMomentumScrollEnd={handleHourScroll}
                      onScrollEndDrag={handleHourScroll}
                    >
                      <View style={styles.wheelSpacer} />
                      {Array.from({ length: 12 }, (_, i) => i + 1).map(
                        (hour) => (
                          <View key={`hour-${hour}`} style={styles.wheelItem}>
                            <Text
                              style={[
                                styles.wheelText,
                                (editingTime === "start"
                                  ? startHour
                                  : endHour) === hour &&
                                  styles.wheelTextSelected,
                              ]}
                            >
                              {hour.toString().padStart(2, "0")}
                            </Text>
                          </View>
                        )
                      )}
                      <View style={styles.wheelSpacer} />
                    </ScrollView>

                    <Text style={styles.wheelSeparator}>:</Text>

                    {/* Minute Wheel */}
                    <ScrollView
                      ref={minuteScrollRef}
                      style={styles.wheelColumn}
                      contentContainerStyle={styles.wheelColumnContent}
                      showsVerticalScrollIndicator={false}
                      snapToInterval={ITEM_HEIGHT}
                      decelerationRate="fast"
                      nestedScrollEnabled={true}
                      onMomentumScrollEnd={handleMinuteScroll}
                      onScrollEndDrag={handleMinuteScroll}
                    >
                      <View style={styles.wheelSpacer} />
                      {Array.from({ length: 60 }, (_, i) => i).map((minute) => (
                        <View key={`minute-${minute}`} style={styles.wheelItem}>
                          <Text
                            style={[
                              styles.wheelText,
                              (editingTime === "start"
                                ? startMinute
                                : endMinute) === minute &&
                                styles.wheelTextSelected,
                            ]}
                          >
                            {minute.toString().padStart(2, "0")}
                          </Text>
                        </View>
                      ))}
                      <View style={styles.wheelSpacer} />
                    </ScrollView>

                    {/* AM/PM Wheel */}
                    <ScrollView
                      ref={periodScrollRef}
                      style={styles.wheelColumnPeriod}
                      contentContainerStyle={styles.wheelColumnContent}
                      showsVerticalScrollIndicator={false}
                      snapToInterval={ITEM_HEIGHT}
                      decelerationRate="fast"
                      nestedScrollEnabled={true}
                      onMomentumScrollEnd={handlePeriodScroll}
                      onScrollEndDrag={handlePeriodScroll}
                    >
                      <View style={styles.wheelSpacer} />
                      {["AM", "PM"].map((period) => (
                        <View key={period} style={styles.wheelItem}>
                          <Text
                            style={[
                              styles.wheelText,
                              (editingTime === "start"
                                ? startPeriod
                                : endPeriod) === period &&
                                styles.wheelTextSelected,
                            ]}
                          >
                            {period}
                          </Text>
                        </View>
                      ))}
                      <View style={styles.wheelSpacer} />
                    </ScrollView>
                  </View>

                  {/* Selection Highlight Overlay */}
                  <View
                    style={styles.wheelSelectionOverlay}
                    pointerEvents="none"
                  >
                    <View style={styles.wheelSelectionBarTop} />
                    <View style={styles.wheelSelectionHighlight} />
                    <View style={styles.wheelSelectionBarBottom} />
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.confirmButton}
                  onPress={() => setEditingTime(null)}
                >
                  <TranslatedText style={styles.confirmButtonText}>
                    Confirm
                  </TranslatedText>
                </TouchableOpacity>

                <TranslatedText style={styles.wheelBottomHint}>
                  Scroll to select your desired time
                </TranslatedText>
              </View>
            )}

            {/* Error Message */}
            {timeError ? (
              <View style={styles.errorContainer}>
                <Ionicons name="alert-circle" size={20} color="#ef4444" />
                <TranslatedText style={styles.errorText}>
                  {timeError}
                </TranslatedText>
              </View>
            ) : null}

            {/* Duration Display */}
            {answers.hoursAvailable && !timeError ? (
              <View style={styles.durationDisplay}>
                <Ionicons name="time-outline" size={24} color="#51B4EB" />
                <TranslatedText style={styles.durationText}>
                  {answers.startDate &&
                  answers.endDate &&
                  calculateDayDifference(answers.startDate, answers.endDate) > 0
                    ? `${
                        calculateDayDifference(
                          answers.startDate,
                          answers.endDate
                        ) + 1
                      } day${
                        calculateDayDifference(
                          answers.startDate,
                          answers.endDate
                        ) +
                          1 !==
                        1
                          ? "s"
                          : ""
                      } trip (${answers.hoursAvailable} hours total)`
                    : `${answers.hoursAvailable} hour${
                        answers.hoursAvailable !== 1 ? "s" : ""
                      } trip`}
                </TranslatedText>
              </View>
            ) : null}
          </View>
        )}
      </View>
    </ScrollView>
  );

  const renderScreen3 = () => (
    <ScrollView style={styles.screenContainer}>
      <View style={styles.section}>
        <TranslatedText style={styles.sectionTitle}>
          💭 How do you want this trip to feel?
        </TranslatedText>
        <TranslatedText style={styles.subtitle}>
          Select all that apply
        </TranslatedText>
        <View style={styles.gridContainer}>
          {moods.map((mood) => (
            <TouchableOpacity
              key={mood.label}
              style={[
                styles.gridCard,
                (answers.mood || []).includes(mood.label) &&
                  styles.selectedGridCard,
              ]}
              onPress={() => toggleArrayAnswer("mood", mood.label)}
              activeOpacity={0.7}
            >
              <Text style={styles.gridCardEmoji}>{mood.emoji}</Text>
              <TranslatedText
                style={[
                  styles.gridCardText,
                  (answers.mood || []).includes(mood.label) &&
                    styles.selectedGridCardText,
                ]}
              >
                {mood.label}
              </TranslatedText>
              {(answers.mood || []).includes(mood.label) && (
                <View style={styles.selectionBadge}>
                  <Ionicons name="checkmark-circle" size={24} color="#51B4EB" />
                </View>
              )}
            </TouchableOpacity>
          ))}
        </View>

        <TextInput
          style={styles.customTextInput}
          placeholder="Specify other mood (optional)"
          placeholderTextColor="#6c757d"
          value={answers.customMood}
          onChangeText={(text) => updateAnswer("customMood", text)}
        />
      </View>

      <View style={styles.section}>
        <TranslatedText style={styles.sectionTitle}>
          🎯 What's your main goal today?
        </TranslatedText>
        <TranslatedText style={styles.subtitle}>
          Select all that apply
        </TranslatedText>
        <View style={styles.gridContainer}>
          {goals.map((goal) => (
            <TouchableOpacity
              key={goal.label}
              style={[
                styles.gridCard,
                (answers.goal || []).includes(goal.label) &&
                  styles.selectedGridCard,
              ]}
              onPress={() => toggleArrayAnswer("goal", goal.label)}
              activeOpacity={0.7}
            >
              <Text style={styles.gridCardEmoji}>{goal.emoji}</Text>
              <TranslatedText
                style={[
                  styles.gridCardText,
                  (answers.goal || []).includes(goal.label) &&
                    styles.selectedGridCardText,
                ]}
              >
                {goal.label}
              </TranslatedText>
              {(answers.goal || []).includes(goal.label) && (
                <View style={styles.selectionBadge}>
                  <Ionicons name="checkmark-circle" size={24} color="#51B4EB" />
                </View>
              )}
            </TouchableOpacity>
          ))}
        </View>

        <TextInput
          style={styles.customTextInput}
          placeholder="Specify other goal (optional)"
          placeholderTextColor="#6c757d"
          value={answers.customGoal}
          onChangeText={(text) => updateAnswer("customGoal", text)}
        />
      </View>
    </ScrollView>
  );

  const renderScreen4 = () => (
    <ScrollView style={styles.screenContainer}>
      <View style={styles.section}>
        <TranslatedText style={styles.sectionTitle}>
          👥 Who are you traveling with?
        </TranslatedText>
        <View style={styles.gridContainer}>
          {companions.map((companion) => (
            <TouchableOpacity
              key={companion.label}
              style={[
                styles.gridCard,
                answers.companions === companion.label &&
                  styles.selectedGridCard,
              ]}
              onPress={() => updateAnswer("companions", companion.label)}
              activeOpacity={0.7}
            >
              <Text style={styles.gridCardEmoji}>{companion.emoji}</Text>
              <TranslatedText
                style={[
                  styles.gridCardText,
                  answers.companions === companion.label &&
                    styles.selectedGridCardText,
                ]}
              >
                {companion.label}
              </TranslatedText>
              {answers.companions === companion.label && (
                <View style={styles.selectionBadge}>
                  <Ionicons name="checkmark-circle" size={24} color="#51B4EB" />
                </View>
              )}
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <TranslatedText style={styles.sectionTitle}>
          🚗 How will you travel?
        </TranslatedText>
        <View style={styles.transportContainer}>
          {transportOptions.map((transport) => (
            <TouchableOpacity
              key={transport.label}
              style={[
                styles.fullWidthOption,
                answers.transport === transport.label &&
                  styles.selectedFullWidthOption,
              ]}
              onPress={() => updateAnswer("transport", transport.label)}
              activeOpacity={0.7}
            >
              <Text style={styles.fullWidthOptionEmoji}>{transport.emoji}</Text>
              <TranslatedText
                style={[
                  styles.fullWidthOptionText,
                  answers.transport === transport.label &&
                    styles.selectedFullWidthOptionText,
                ]}
              >
                {transport.label}
              </TranslatedText>
              {answers.transport === transport.label && (
                <View style={styles.transportSelectionBadge}>
                  <Ionicons name="checkmark-circle" size={20} color="#51B4EB" />
                </View>
              )}
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </ScrollView>
  );

  const renderScreen5 = () => {
    // Calculate dynamic max value for slider
    const currentBudget = answers.budget || 0;
    const sliderMax = Math.max(
      100000,
      Math.ceil(currentBudget / 10000) * 10000
    );

    // Quick budget presets
    const budgetPresets = [
      { label: "Budget", value: 5000, emoji: "💵" },
      { label: "Moderate", value: 20000, emoji: "💰" },
      { label: "Premium", value: 50000, emoji: "💎" },
      { label: "Luxury", value: 100000, emoji: "✨" },
    ];

    return (
      <ScrollView style={styles.screenContainer}>
        <View style={styles.section}>
          <TranslatedText style={styles.sectionTitle}>
            💰 Budget range (per person)?
          </TranslatedText>
          <TranslatedText style={styles.subtitle}>
            Set your budget or choose a preset
          </TranslatedText>

          <View style={styles.budgetContainer}>
            {/* Editable Budget Display */}
            <View style={styles.budgetValueContainer}>
              <Text style={styles.budgetCurrency}>₱</Text>
              <TextInput
                style={styles.budgetValueInput}
                keyboardType="numeric"
                value={answers.budget ? answers.budget.toLocaleString() : "0"}
                onChangeText={(text) => {
                  const numericValue = text.replace(/[^0-9]/g, "");
                  if (numericValue === "") {
                    updateAnswer("budget", 0);
                  } else {
                    const value = parseInt(numericValue, 10);
                    updateAnswer("budget", value);
                  }
                }}
                placeholder="0"
                placeholderTextColor="#94a3b8"
                textAlign="center"
              />
            </View>
            <TranslatedText style={styles.budgetHint}>
              Tap to edit or use slider below
            </TranslatedText>

            <Slider
              style={styles.slider}
              minimumValue={0}
              maximumValue={sliderMax}
              step={1000}
              value={answers.budget || 0}
              onValueChange={(value: number) =>
                updateAnswer("budget", Math.round(value))
              }
              minimumTrackTintColor="#51B4EB"
              maximumTrackTintColor="#e2e8f0"
              thumbTintColor="#51B4EB"
            />
            <View style={styles.labelContainer}>
              <Text style={styles.labelText}>₱0</Text>
              <Text style={styles.labelText}>
                ₱{(sliderMax / 1000).toFixed(0)}K{sliderMax > 100000 ? "+" : ""}
              </Text>
            </View>
          </View>

          {/* Quick Presets */}
          <View style={styles.section}>
            <TranslatedText style={styles.presetSectionTitle}>
              Quick Presets
            </TranslatedText>
            <View style={styles.budgetPresetsGrid}>
              {budgetPresets.map((preset) => (
                <TouchableOpacity
                  key={preset.value}
                  style={[
                    styles.budgetPresetCard,
                    answers.budget === preset.value &&
                      styles.selectedBudgetPreset,
                  ]}
                  onPress={() => updateAnswer("budget", preset.value)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.budgetPresetEmoji}>{preset.emoji}</Text>
                  <TranslatedText
                    style={[
                      styles.budgetPresetLabel,
                      answers.budget === preset.value &&
                        styles.selectedBudgetPresetLabel,
                    ]}
                  >
                    {preset.label}
                  </TranslatedText>
                  <Text
                    style={[
                      styles.budgetPresetValue,
                      answers.budget === preset.value &&
                        styles.selectedBudgetPresetValue,
                    ]}
                  >
                    ₱{preset.value.toLocaleString()}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      </ScrollView>
    );
  };

  const getScreenTitle = () => {
    switch (currentScreen) {
      case 0:
        return "Starting Context";
      case 1:
        return "Timing & Duration";
      case 2:
        return "Mood & Intent";
      case 3:
        return "Transportation";
      case 4:
        return "Budget";
      default:
        return "Questions";
    }
  };

  const renderCurrentScreen = () => {
    switch (currentScreen) {
      case 0:
        return renderScreen1();
      case 1:
        return renderScreen2();
      case 2:
        return renderScreen3();
      case 3:
        return renderScreen4();
      case 4:
        return renderScreen5();
      default:
        return renderScreen1();
    }
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity style={styles.topBackButton} onPress={handleBack}>
        <Ionicons name="arrow-back" size={20} color="#51B4EB" />
      </TouchableOpacity>

      <View style={styles.progressContainer}>
        <TranslatedText style={styles.screenTitle}>
          {getScreenTitle()}
        </TranslatedText>
        <Text style={styles.progressText}>Screen {currentScreen + 1} of 5</Text>
        <View style={styles.progressBar}>
          <View
            style={[
              styles.progressFill,
              { width: `${((currentScreen + 1) / 5) * 100}%` },
            ]}
          />
        </View>
      </View>

      <View style={styles.content}>{renderCurrentScreen()}</View>

      <TouchableOpacity style={styles.elevatedNextButton} onPress={handleNext}>
        <TranslatedText style={styles.elevatedNextText}>
          {currentScreen === 4 ? "Complete" : "Next"}
        </TranslatedText>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  topBackButton: {
    position: "absolute",
    top: 60,
    left: 24,
    zIndex: 10,
    backgroundColor: "#f1f5f9",
    padding: 12,
    borderRadius: 12,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    justifyContent: "center",
    alignItems: "center",
    width: 44,
    height: 44,
  },
  progressContainer: {
    backgroundColor: "white",
    paddingHorizontal: 24,
    paddingTop: 60,
    paddingBottom: 24,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  screenTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: "#1e293b",
    textAlign: "center",
    marginBottom: 8,
    fontFamily: "Poppins-ExtraBold",
    letterSpacing: -0.5,
  },
  progressText: {
    fontSize: 15,
    color: "#64748b",
    textAlign: "center",
    marginBottom: 16,
    fontFamily: "Poppins",
  },
  progressBar: {
    width: "100%",
    height: 8,
    backgroundColor: "#e2e8f0",
    borderRadius: 6,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: "#51B4EB",
    borderRadius: 6,
  },
  content: {
    flex: 1,
  },
  screenContainer: {
    flex: 1,
    padding: 24,
  },
  header: {
    marginBottom: 32,
  },
  greeting: {
    fontSize: 32,
    fontWeight: "800",
    color: "#1e293b",
    textAlign: "center",
    fontFamily: "Poppins-ExtraBold",
    letterSpacing: -0.5,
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
  subtitle: {
    fontSize: 15,
    color: "#64748b",
    marginBottom: 16,
    fontFamily: "Poppins",
  },
  // Common card style to reduce duplication
  cardBase: {
    backgroundColor: "white",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#ecf0f1",
    elevation: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 1,
  },
  currentLocationCard: {
    backgroundColor: "white",
    padding: 16,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#3498db",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  currentLocationText: {
    fontSize: 16,
    color: "#3498db",
    fontWeight: "600",
    textAlign: "center",
  },
  // Enhanced Search Input
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "white",
    borderRadius: 16,
    borderWidth: 2,
    borderColor: "#e2e8f0",
    paddingHorizontal: 16,
    marginBottom: 20,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  // Custom Input Fields
  customTextInput: {
    backgroundColor: "white",
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#ecf0f1",
    fontSize: 16,
    marginBottom: 16,
    elevation: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 1,
    fontFamily: "Poppins",
  },
  searchIcon: {
    marginRight: 12,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 16,
    fontSize: 16,
    color: "#1e293b",
    fontFamily: "Poppins",
  },
  clearButton: {
    padding: 4,
    marginLeft: 8,
  },

  // Improved Suggestions
  suggestionTitle: {
    fontSize: 16,
    color: "#1e293b",
    marginBottom: 16,
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
  suggestionsGrid: {
    gap: 12,
  },
  suggestionCard: {
    backgroundColor: "white",
    borderRadius: 16,
    borderWidth: 2,
    borderColor: "#e2e8f0",
    padding: 16,
    marginBottom: 8,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  selectedSuggestionCard: {
    borderColor: "#51B4EB",
    backgroundColor: "#e0f2fe",
  },
  suggestionContent: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  suggestionText: {
    fontSize: 15,
    color: "#1e293b",
    fontWeight: "500",
    fontFamily: "Poppins",
    marginLeft: 10,
    flex: 1,
  },
  selectedSuggestionText: {
    color: "#51B4EB",
    fontWeight: "600",
  },

  // Show More Button
  showMoreButton: {
    marginTop: 12,
    paddingVertical: 12,
    paddingHorizontal: 20,
    backgroundColor: "#f1f5f9",
    borderRadius: 12,
    alignItems: "center",
  },
  showMoreText: {
    fontSize: 14,
    color: "#51B4EB",
    fontWeight: "500",
    fontFamily: "Poppins",
  },
  dateRangeContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  dateButton: {
    backgroundColor: "white",
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#ecf0f1",
    flex: 0.48,
    elevation: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 1,
  },
  dateButtonLabel: {
    fontSize: 12,
    color: "#7f8c8d",
    marginBottom: 4,
  },
  dateButtonValue: {
    fontSize: 16,
    color: "#2c3e50",
    fontWeight: "500",
  },
  calendarContainer: {
    backgroundColor: "white",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#ecf0f1",
    marginBottom: 16,
    elevation: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 1,
    overflow: "hidden",
  },
  selectedDatesContainer: {
    backgroundColor: "#e3f2fd",
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#3498db",
  },
  selectedDatesText: {
    fontSize: 14,
    color: "#3498db",
    fontWeight: "600",
    textAlign: "center",
  },
  hoursSliderContainer: {
    backgroundColor: "white",
    padding: 20,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#ecf0f1",
    elevation: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 1,
  },
  hoursValue: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#3498db",
    textAlign: "center",
    marginBottom: 16,
  },
  // Consolidated slider styles
  slider: {
    width: "100%",
    height: 40,
    marginBottom: 12,
  },
  // Consolidated label container styles
  labelContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  labelText: {
    fontSize: 12,
    color: "#7f8c8d",
  },
  // Consolidated button container styles
  buttonContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-start",
  },
  // Consolidated compact button styles (merged mood and goal)
  compactButton: {
    backgroundColor: "white",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#ecf0f1",
    flexDirection: "row",
    alignItems: "center",
    marginRight: 8,
    elevation: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 1,
  },
  selectedCompactButton: {
    borderColor: "#3498db",
    backgroundColor: "#e3f2fd",
  },
  compactButtonEmoji: {
    fontSize: 16,
    marginRight: 6,
  },
  compactButtonText: {
    fontSize: 14,
    color: "#2c3e50",
    fontWeight: "500",
  },
  selectedCompactButtonText: {
    color: "#3498db",
    fontWeight: "600",
  },
  rectangularSection: {
    backgroundColor: "white",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#ecf0f1",
    marginBottom: 16,
    elevation: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 1,
  },
  rectangularSectionHeader: {
    backgroundColor: "#f8f9fa",
    padding: 12,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#ecf0f1",
  },
  rectangularSectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#2c3e50",
    textAlign: "center",
  },
  rectangularSectionContent: {
    padding: 16,
  },
  rectangularOption: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    marginBottom: 8,
    backgroundColor: "#f8f9fa",
  },
  selectedRectangularOption: {
    backgroundColor: "#e3f2fd",
    borderColor: "#3498db",
    borderWidth: 1,
  },
  rectangularOptionEmoji: {
    fontSize: 20,
    marginRight: 12,
  },
  rectangularOptionText: {
    fontSize: 16,
    color: "#2c3e50",
    fontWeight: "500",
  },
  selectedRectangularOptionText: {
    color: "#3498db",
    fontWeight: "600",
  },
  budgetContainer: {
    backgroundColor: "white",
    padding: 24,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: "#e2e8f0",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    marginBottom: 8,
  },
  budgetValueContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 8,
  },
  budgetCurrency: {
    fontSize: 36,
    fontWeight: "700",
    color: "#51B4EB",
    fontFamily: "Poppins-Bold",
    marginRight: 4,
  },
  budgetValueInput: {
    fontSize: 48,
    fontWeight: "800",
    color: "#51B4EB",
    fontFamily: "Poppins-ExtraBold",
    minWidth: 150,
    textAlign: "center",
    padding: 0,
  },
  budgetHint: {
    fontSize: 13,
    color: "#94a3b8",
    textAlign: "center",
    marginBottom: 20,
    fontFamily: "Poppins",
  },
  presetSectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#64748b",
    marginBottom: 12,
    fontFamily: "Poppins-SemiBold",
  },
  budgetPresetsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 12,
  },
  budgetPresetCard: {
    backgroundColor: "white",
    borderRadius: 16,
    padding: 16,
    width: "48%",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#e2e8f0",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
  },
  selectedBudgetPreset: {
    borderColor: "#51B4EB",
    backgroundColor: "#e0f2fe",
    elevation: 4,
    shadowOpacity: 0.15,
  },
  budgetPresetEmoji: {
    fontSize: 32,
    marginBottom: 8,
  },
  budgetPresetLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1e293b",
    marginBottom: 4,
    fontFamily: "Poppins-SemiBold",
  },
  selectedBudgetPresetLabel: {
    color: "#51B4EB",
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
  },
  budgetPresetValue: {
    fontSize: 16,
    fontWeight: "700",
    color: "#64748b",
    fontFamily: "Poppins-Bold",
  },
  selectedBudgetPresetValue: {
    color: "#51B4EB",
  },
  elevatedNextButton: {
    backgroundColor: "#51B4EB",
    marginHorizontal: 20,
    marginBottom: 40,
    paddingVertical: 18,
    borderRadius: 12,
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  elevatedNextText: {
    color: "white",
    fontSize: 18,
    fontWeight: "600",
    textAlign: "center",
  },
  compactCompanionContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  compactCompanionOption: {
    backgroundColor: "white",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#ecf0f1",
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
    minWidth: "30%",
    elevation: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 1,
  },
  selectedCompactCompanionOption: {
    borderColor: "#3498db",
    backgroundColor: "#e3f2fd",
  },
  compactCompanionEmoji: {
    fontSize: 16,
    marginRight: 6,
  },
  compactCompanionText: {
    fontSize: 13,
    color: "#2c3e50",
    fontWeight: "500",
  },
  selectedCompactCompanionText: {
    color: "#3498db",
    fontWeight: "600",
  },
  transportContainer: {
    marginBottom: 16,
  },
  fullWidthOption: {
    backgroundColor: "white",
    paddingHorizontal: 20,
    paddingVertical: 20,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: "#e2e8f0",
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
    width: "100%",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    position: "relative",
  },
  selectedFullWidthOption: {
    borderColor: "#51B4EB",
    backgroundColor: "#e0f2fe",
    elevation: 4,
    shadowOpacity: 0.15,
  },
  fullWidthOptionEmoji: {
    fontSize: 32,
    marginRight: 16,
  },
  fullWidthOptionText: {
    fontSize: 16,
    color: "#1e293b",
    fontWeight: "600",
    flex: 1,
    fontFamily: "Poppins-SemiBold",
  },
  selectedFullWidthOptionText: {
    color: "#51B4EB",
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
  },
  timePickerContainer: {
    backgroundColor: "white",
    borderRadius: 16,
    padding: 20,
    marginTop: 20,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  presetsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginBottom: 24,
    gap: 12,
  },
  presetButton: {
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    padding: 16,
    width: "48%",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#e2e8f0",
    elevation: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
  presetEmoji: {
    fontSize: 28,
    marginBottom: 8,
  },
  presetLabel: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1e293b",
    marginBottom: 4,
    fontFamily: "Poppins-Bold",
  },
  presetTime: {
    fontSize: 12,
    color: "#64748b",
    fontFamily: "Poppins",
  },
  selectedPresetButton: {
    borderColor: "#51B4EB",
    backgroundColor: "#e0f2fe",
    elevation: 4,
    shadowOpacity: 0.15,
  },
  selectedPresetEmoji: {
    fontSize: 32,
  },
  selectedPresetLabel: {
    color: "#51B4EB",
    fontWeight: "800",
  },
  selectedPresetTime: {
    color: "#0284c7",
    fontWeight: "600",
  },
  customTimeTitle: {
    fontSize: 14,
    color: "#64748b",
    marginBottom: 12,
    textAlign: "center",
    fontFamily: "Poppins",
  },
  timeCardsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  timeCard: {
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    padding: 16,
    flex: 1,
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#e2e8f0",
    elevation: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
  timeCardActive: {
    borderColor: "#51B4EB",
    backgroundColor: "#e0f2fe",
  },
  timeCardLabel: {
    fontSize: 12,
    color: "#64748b",
    marginBottom: 8,
    fontFamily: "Poppins",
  },
  timeCardValue: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
  },
  timeArrow: {
    marginHorizontal: 12,
  },
  timeArrowText: {
    fontSize: 24,
    color: "#51B4EB",
  },
  timeWheelContainer: {
    backgroundColor: "#FFF9C4",
    borderRadius: 20,
    padding: 24,
    marginTop: 16,
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  wheelPickerWrapper: {
    position: "relative",
    marginBottom: 16,
  },
  wheelPickerRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    height: 200,
  },
  wheelColumn: {
    flex: 1,
    maxWidth: 70,
    height: 200,
  },
  wheelColumnPeriod: {
    flex: 1,
    maxWidth: 70,
    height: 200,
  },
  wheelColumnContent: {
    paddingVertical: 0,
  },
  wheelSpacer: {
    height: 88,
  },
  wheelItem: {
    height: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  wheelText: {
    fontSize: 18,
    color: "#c8c8c8",
    fontWeight: "400",
    fontFamily: "Poppins",
  },
  wheelTextSelected: {
    fontSize: 24,
    color: "#2c3e50",
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
  },
  wheelSeparator: {
    fontSize: 28,
    color: "#2c3e50",
    fontWeight: "700",
    marginHorizontal: 10,
    fontFamily: "Poppins-Bold",
    marginTop: 18,
  },
  wheelSelectionOverlay: {
    position: "absolute",
    top: 90,
    left: 0,
    right: 0,
    height: 40,
    justifyContent: "space-between",
    pointerEvents: "none",
  },
  wheelSelectionBarTop: {
    width: "100%",
    height: 1,
    backgroundColor: "#d4d4d4",
  },
  wheelSelectionBarBottom: {
    width: "100%",
    height: 1,
    backgroundColor: "#d4d4d4",
  },
  wheelSelectionHighlight: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 44,
    backgroundColor: "rgba(255, 255, 255, 0.1)",
  },
  confirmButton: {
    alignSelf: "flex-end",
    backgroundColor: "transparent",
    borderWidth: 2,
    borderColor: "#2c3e50",
    borderRadius: 25,
    paddingVertical: 8,
    paddingHorizontal: 24,
    marginBottom: 8,
  },
  confirmButtonText: {
    color: "#2c3e50",
    fontSize: 16,
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
  },
  wheelBottomHint: {
    fontSize: 13,
    color: "#9e9e9e",
    textAlign: "center",
    fontFamily: "Poppins",
    marginTop: 4,
  },
  errorContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fee2e2",
    borderRadius: 8,
    padding: 12,
    marginTop: 12,
    gap: 8,
  },
  errorText: {
    color: "#ef4444",
    fontSize: 14,
    fontWeight: "600",
  },
  durationDisplay: {
    backgroundColor: "#e0f2fe",
    borderRadius: 12,
    padding: 16,
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  durationText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#51B4EB",
    fontFamily: "Poppins-Bold",
  },
  // Grid layout for mood and goals
  gridContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 12,
  },
  gridCard: {
    backgroundColor: "white",
    borderRadius: 16,
    padding: 20,
    width: "48%",
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#e2e8f0",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    position: "relative",
  },
  selectedGridCard: {
    borderColor: "#51B4EB",
    backgroundColor: "#e0f2fe",
    elevation: 4,
    shadowOpacity: 0.15,
  },
  gridCardEmoji: {
    fontSize: 48,
    marginBottom: 12,
  },
  gridCardText: {
    fontSize: 14,
    color: "#1e293b",
    fontWeight: "600",
    textAlign: "center",
    fontFamily: "Poppins-SemiBold",
  },
  selectedGridCardText: {
    color: "#51B4EB",
    fontWeight: "700",
    fontFamily: "Poppins-Bold",
  },
  selectionBadge: {
    position: "absolute",
    top: 8,
    right: 8,
    backgroundColor: "white",
    borderRadius: 12,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  transportSelectionBadge: {
    position: "absolute",
    top: 12,
    right: 12,
    backgroundColor: "white",
    borderRadius: 10,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
});

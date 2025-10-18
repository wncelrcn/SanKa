import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Dimensions,
} from "react-native";
import { useState, useEffect, useCallback } from "react";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../lib/supabase";
import { storageService } from "../lib/storage";
import TranslatedText from "../components/TranslatedText";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

const DAYS_OF_WEEK = ["S", "M", "T", "W", "Th", "F", "S"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export default function BusinessBookingsContent() {
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [bookingsByDate, setBookingsByDate] = useState<{
    [key: string]: number;
  }>({});

  useEffect(() => {
    fetchBookings();
  }, [selectedDate]);

  const fetchBookings = async () => {
    try {
      const userId = await storageService.getUserId();
      if (!userId) return;

      // Get the first and last day of the selected month
      const firstDay = new Date(
        selectedDate.getFullYear(),
        selectedDate.getMonth(),
        1
      );
      const lastDay = new Date(
        selectedDate.getFullYear(),
        selectedDate.getMonth() + 1,
        0
      );
    } catch (error) {
      console.error("Error fetching bookings:", error);
      setBookings([]);
      setBookingsByDate({});
    } finally {
      setLoading(false);
    }
  };

  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    const days = [];
    const firstDayOfWeek = firstDay.getDay();

    // Add empty days for padding
    for (let i = 0; i < firstDayOfWeek; i++) {
      days.push(null);
    }

    // Add all days of the month
    for (let i = 1; i <= lastDay.getDate(); i++) {
      days.push(i);
    }

    return days;
  };

  const handleDateSelect = (day: number) => {
    if (!day) return;
    const newDate = new Date(
      selectedDate.getFullYear(),
      selectedDate.getMonth(),
      day
    );
    // Use timezone-safe date formatting
    const year = newDate.getFullYear();
    const month = String(newDate.getMonth() + 1).padStart(2, "0");
    const dayStr = String(newDate.getDate()).padStart(2, "0");
    const formattedDate = `${year}-${month}-${dayStr}`;
    router.push({
      pathname: "/business-booking-date",
      params: { date: formattedDate },
    });
  };

  const changeMonth = (increment: number) => {
    const newDate = new Date(selectedDate);
    newDate.setMonth(newDate.getMonth() + increment);
    setSelectedDate(newDate);
  };

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <Ionicons name="calendar-outline" size={64} color="#94a3b8" />
      <TranslatedText style={styles.emptyStateTitle}>
        No Bookings Yet
      </TranslatedText>
      <TranslatedText style={styles.emptyStateText}>
        Your bookings will appear here once customers start making reservations.
      </TranslatedText>
    </View>
  );

  const renderCalendar = () => {
    const days = getDaysInMonth(selectedDate);
    const today = new Date();
    const isCurrentMonth =
      selectedDate.getMonth() === today.getMonth() &&
      selectedDate.getFullYear() === today.getFullYear();

    return (
      <View style={styles.calendar}>
        {/* Month Header */}
        <View style={styles.monthHeader}>
          <TouchableOpacity
            onPress={() => changeMonth(-1)}
            style={styles.monthButton}
          >
            <Ionicons name="chevron-back" size={24} color="#51B4EB" />
          </TouchableOpacity>

          <Text style={styles.monthTitle}>
            {MONTHS[selectedDate.getMonth()]} {selectedDate.getFullYear()}
          </Text>

          <TouchableOpacity
            onPress={() => changeMonth(1)}
            style={styles.monthButton}
          >
            <Ionicons name="chevron-forward" size={24} color="#51B4EB" />
          </TouchableOpacity>
        </View>

        {/* Days of Week Header */}
        <View style={styles.daysHeader}>
          {DAYS_OF_WEEK.map((day, index) => (
            <Text key={index} style={styles.dayHeaderText}>
              {day}
            </Text>
          ))}
        </View>

        {/* Calendar Grid */}
        <View style={styles.calendarGrid}>
          {days.map((day, index) => {
            if (!day) {
              return <View key={index} style={styles.emptyDay} />;
            }

            const isToday = isCurrentMonth && day === today.getDate();
            const dateKey = `${selectedDate.getFullYear()}-${String(
              selectedDate.getMonth() + 1
            ).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
            const hasBookings = bookingsByDate[dateKey] > 0;

            return (
              <TouchableOpacity
                key={index}
                style={[
                  styles.dayButton,
                  isToday && styles.todayButton,
                  hasBookings && styles.dayWithBookings,
                ]}
                onPress={() => handleDateSelect(day)}
              >
                <Text
                  style={[
                    styles.dayText,
                    isToday && styles.todayText,
                    hasBookings && styles.dayWithBookingsText,
                  ]}
                >
                  {day}
                </Text>
                {hasBookings && (
                  <View style={styles.bookingIndicator}>
                    <Text style={styles.bookingCount}>
                      {bookingsByDate[dateKey]}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    );
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <TranslatedText style={styles.title}>Bookings</TranslatedText>
        <TranslatedText style={styles.subtitle}>
          Track, view, and manage bookings
        </TranslatedText>
      </View>

      {/* Analytics Section */}
      <View style={styles.statsContainer}>
        <View style={styles.statCard}>
          <View style={styles.iconContainer}>
            <Ionicons name="calendar" size={24} color="#51B4EB" />
          </View>
          <View style={styles.statContent}>
            <Text style={styles.statNumber}>3</Text>
            <TranslatedText style={styles.statLabel}>
              Total Bookings
            </TranslatedText>
          </View>
        </View>
        <View style={styles.statCard}>
          <View style={styles.iconContainer}>
            <Ionicons name="cash" size={24} color="#10b981" />
          </View>
          <View style={styles.statContent}>
            <Text style={[styles.statNumber, { color: "#10b981" }]}>
              15,000
            </Text>
            <TranslatedText style={styles.statLabel}>
              Total Revenue
            </TranslatedText>
          </View>
        </View>
        <View style={styles.statCard}>
          <View style={styles.iconContainer}>
            <Ionicons name="time" size={24} color="#8b5cf6" />
          </View>
          <View style={styles.statContent}>
            <Text style={[styles.statNumber, { color: "#8b5cf6" }]}>2.7</Text>
            <TranslatedText style={styles.statLabel}>
              Avg Duration
            </TranslatedText>
          </View>
        </View>
      </View>

      {loading ? (
        <View style={styles.centered}>
          <TranslatedText>Loading...</TranslatedText>
        </View>
      ) : (
        <View style={styles.section}>{renderCalendar()}</View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8f9fa",
  },
  scrollContent: {
    flexGrow: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingVertical: 24,
  },
  title: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
  },
  statsContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    marginHorizontal: 20,
    marginBottom: 20,
  },
  statCard: {
    flex: 1,
    backgroundColor: "white",
    borderRadius: 20,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
    gap: 12,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#f8fafc",
    justifyContent: "center",
    alignItems: "center",
  },
  statContent: {
    alignItems: "center",
  },
  statNumber: {
    fontSize: 24,
    fontWeight: "700",
    color: "#51B4EB",
    fontFamily: "Poppins-Bold",
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 13,
    color: "#64748b",
    fontFamily: "Poppins-Medium",
    textAlign: "center",
  },
  section: {
    flex: 1,
    backgroundColor: "white",
    borderRadius: 16,
    margin: 20,
    padding: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  emptyState: {
    alignItems: "center",
    padding: 40,
  },
  emptyStateTitle: {
    fontSize: 20,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
    marginTop: 16,
    marginBottom: 8,
  },
  emptyStateText: {
    fontSize: 16,
    color: "#64748b",
    fontFamily: "Poppins",
    textAlign: "center",
  },
  calendar: {
    gap: 16,
  },
  monthHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  monthButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: "#f8fafc",
  },
  monthTitle: {
    fontSize: 20,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
  },
  subtitle: {
    fontSize: 16,
    color: "#64748b",
    fontFamily: "Poppins",
  },
  daysHeader: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  dayHeaderText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#64748b",
    fontFamily: "Poppins-SemiBold",
    textAlign: "center",
    width: SCREEN_WIDTH / 9,
  },
  calendarGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  emptyDay: {
    width: SCREEN_WIDTH / 9,
    height: 48,
  },
  dayButton: {
    width: SCREEN_WIDTH / 9,
    height: 48,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
  },
  todayButton: {
    backgroundColor: "#51B4EB",
  },
  dayWithBookings: {
    backgroundColor: "#fef3c7",
    borderWidth: 1,
    borderColor: "#f59e0b",
  },
  dayText: {
    fontSize: 16,
    fontWeight: "500",
    color: "#1e293b",
    fontFamily: "Poppins-Medium",
  },
  todayText: {
    color: "white",
    fontWeight: "600",
  },
  dayWithBookingsText: {
    color: "#92400e",
    fontWeight: "600",
  },
  bookingIndicator: {
    position: "absolute",
    top: 2,
    right: 2,
    backgroundColor: "#f59e0b",
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  bookingCount: {
    fontSize: 10,
    fontWeight: "600",
    color: "white",
    fontFamily: "Poppins-SemiBold",
  },
});

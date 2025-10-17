import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Dimensions,
} from "react-native";
import { useState, useEffect, useCallback } from "react";
import { router, useNavigation } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from "../lib/supabase";
import { storageService } from "../lib/storage";
import TranslatedText from "../components/TranslatedText";
import BusinessLayout from "../components/BusinessLayout";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

const DAYS_OF_WEEK = ['S', 'M', 'T', 'W', 'Th', 'F', 'S'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export default function BusinessBookings() {
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [userName, setUserName] = useState("John Doe");
  const [bookingsByDate, setBookingsByDate] = useState<{[key: string]: number}>({});

  useEffect(() => {
    getUserName();
  }, []);

  useFocusEffect(
    useCallback(() => {
      console.log('Calendar in focus - refreshing data');
      fetchBookings();
    }, [selectedDate])
  );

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

  const fetchBookings = async () => {
    try {
      const userId = await storageService.getUserId();
      if (!userId) return;

      // Get the first and last day of the selected month
      const firstDay = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
      const lastDay = new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 0);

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
    const newDate = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), day);
    // Use timezone-safe date formatting
    const year = newDate.getFullYear();
    const month = String(newDate.getMonth() + 1).padStart(2, '0');
    const dayStr = String(newDate.getDate()).padStart(2, '0');
    const formattedDate = `${year}-${month}-${dayStr}`;
    router.push({
      pathname: "/business-booking-date",
      params: { date: formattedDate }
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
      <Text style={styles.emptyStateTitle}>No Bookings Yet</Text>
      <Text style={styles.emptyStateText}>
        Your bookings will appear here once customers start making reservations.
      </Text>
    </View>
  );

  const handleDatePress = (date: string) => {
    router.push({
      pathname: "/business-booking-date",
      params: { date }
    });
  };

  if (loading) {
    return (
      <BusinessLayout activeTab="Bookings" userName={userName}>
        <View style={styles.centered}>
          <TranslatedText>Loading...</TranslatedText>
        </View>
      </BusinessLayout>
    );
  }

  const renderCalendar = () => {
    const days = getDaysInMonth(selectedDate);
    const currentDate = new Date();
    const isCurrentMonth = 
      currentDate.getMonth() === selectedDate.getMonth() && 
      currentDate.getFullYear() === selectedDate.getFullYear();

    return (
      <View style={styles.calendarContainer}>
        {/* Month Navigation */}
        <View style={styles.monthHeader}>
          <TouchableOpacity onPress={() => changeMonth(-1)}>
            <Ionicons name="chevron-back" size={24} color="#2c3e50" />
          </TouchableOpacity>
          <Text style={styles.monthTitle}>
            {MONTHS[selectedDate.getMonth()]} {selectedDate.getFullYear()}
          </Text>
          <TouchableOpacity onPress={() => changeMonth(1)}>
            <Ionicons name="chevron-forward" size={24} color="#2c3e50" />
          </TouchableOpacity>
        </View>

        {/* Days of Week */}
        <View style={styles.weekDaysContainer}>
          {DAYS_OF_WEEK.map((day, index) => (
            <Text key={index} style={styles.weekDayText}>{day}</Text>
          ))}
        </View>

        {/* Calendar Grid */}
        <View style={styles.daysContainer}>
          {days.map((day, index) => {
            if (day === null) {
              return <View key={`empty-${index}`} style={styles.emptyDay} />;
            }

            const date = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), day);
            const dateString = date.toISOString().split('T')[0];
            const hasBookings = bookingsByDate[dateString] > 0;
            const isToday = isCurrentMonth && currentDate.getDate() === day;

            return (
              <TouchableOpacity
                key={`day-${day}`}
                style={[
                  styles.dayButton,
                  hasBookings && styles.dayWithBookings,
                  isToday && styles.todayButton
                ]}
                onPress={() => handleDateSelect(day)}
              >
                <Text style={[
                  styles.dayText,
                  hasBookings && styles.dayWithBookingsText,
                  isToday && styles.todayText
                ]}>
                  {day}
                </Text>
                {hasBookings && (
                  <Text style={styles.bookingCount}>
                    {bookingsByDate[dateString]} bookings
                  </Text>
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
      <BusinessLayout activeTab="Bookings" userName={userName}>
        <View style={styles.header}>
          <Text style={styles.title}>Bookings</Text>
        </View>

        {/* Analytics Section */}
        <View style={styles.statsContainer}>
          <View style={styles.statCard}>
            <View style={styles.iconContainer}>
              <Ionicons name="calendar" size={24} color="#51B4EB" />
            </View>
            <View style={styles.statContent}>
              <Text style={styles.statNumber}>3</Text>
              <Text style={styles.statLabel}>Total Bookings</Text>
            </View>
          </View>
          <View style={styles.statCard}>
            <View style={styles.iconContainer}>
              <Ionicons name="cash" size={24} color="#10b981" />
            </View>
            <View style={styles.statContent}>
              <Text style={[styles.statNumber, { color: '#10b981' }]}>15,000</Text>
              <Text style={styles.statLabel}>Total Revenue</Text>
            </View>
          </View>
          <View style={styles.statCard}>
            <View style={styles.iconContainer}>
              <Ionicons name="time" size={24} color="#8b5cf6" />
            </View>
            <View style={styles.statContent}>
              <Text style={[styles.statNumber, { color: '#8b5cf6' }]}>2.7</Text>
              <Text style={styles.statLabel}>Avg Duration</Text>
            </View>
          </View>
        </View>

        {loading ? (
          <View style={styles.centered}>
            <TranslatedText>Loading...</TranslatedText>
          </View>
        ) : (
          <View style={styles.section}>
            {renderCalendar()}
          </View>
        )}
      </BusinessLayout>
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
    backgroundColor: '#f8fafc',
    justifyContent: 'center',
    alignItems: 'center',
  },
  statContent: {
    alignItems: 'center',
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
    fontSize: 18,
    fontWeight: "600",
    color: "#2c3e50",
    fontFamily: "Poppins-SemiBold",
    marginTop: 16,
    marginBottom: 8,
  },
  emptyStateText: {
    fontSize: 14,
    color: "#64748b",
    fontFamily: "Poppins",
    textAlign: "center",
    lineHeight: 20,
  },
  calendarContainer: {
    width: '100%',
  },
  monthHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    paddingHorizontal: 10,
  },
  monthTitle: {
    fontSize: 20,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
  },
  weekDaysContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 10,
  },
  weekDayText: {
    width: 40,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: "600",
    color: "#64748b",
    fontFamily: "Poppins-SemiBold",
  },
  daysContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
  },
  dayButton: {
    width: '14.28%',
    aspectRatio: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 5,
  },
  dayText: {
    fontSize: 16,
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
  },
  emptyDay: {
    width: '14.28%',
    aspectRatio: 1,
  },
  dayWithBookings: {
    backgroundColor: '#EBF5FF',
    borderRadius: 100,
  },
  dayWithBookingsText: {
    color: '#51B4EB',
  },
  bookingCount: {
    fontSize: 10,
    color: '#51B4EB',
    fontFamily: "Poppins",
    marginTop: 2,
  },
  todayButton: {
    backgroundColor: '#51B4EB',
    borderRadius: 100,
  },
  todayText: {
    color: 'white',
  },
});

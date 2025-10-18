import { View, Text, StyleSheet, Image } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import TranslatedText from "./TranslatedText";

interface BookingCardProps {
  customerName: string;
  pax: number;
  phone: string;
  checkIn: string;
  checkOut: string;
  duration: number;
  payment: number;
}

export default function BookingCard({
  customerName = "John Doe",
  pax = 2,
  phone = "09123454542",
  checkIn = "11:00 am",
  checkOut = "11:30 am",
  duration = 3,
  payment = 5000,
}: BookingCardProps) {
  return (
    <View style={styles.bookingCard}>
      <View style={styles.userInfo}>
        <Ionicons name="person-circle" size={48} color="#e2e8f0" />
        <View style={styles.userDetails}>
          <TranslatedText style={styles.userName}>
            {customerName}
          </TranslatedText>
          <View style={styles.bookingTags}>
            <View style={styles.tag}>
              <Text style={styles.tagText}>{pax} pax</Text>
            </View>
            <View style={styles.tag}>
              <TranslatedText style={styles.tagText}>{phone}</TranslatedText>
            </View>
          </View>
        </View>
        <View style={styles.statusContainer}>
          <Ionicons name="checkmark-circle" size={16} color="#10b981" />
          <TranslatedText style={styles.statusText}>Confirmed</TranslatedText>
        </View>
      </View>

      <View style={styles.bookingDetails}>
        <View style={styles.timeContainer}>
          <View style={styles.timeBlock}>
            <Text style={styles.timeValue}>{checkIn}</Text>
            <View style={styles.timeLabel}>
              <Ionicons name="arrow-up" size={12} color="#64748b" />
              <TranslatedText style={styles.timeLabelText}>
                Check in
              </TranslatedText>
            </View>
          </View>

          <View style={styles.timeBlock}>
            <Text style={styles.timeValue}>{checkOut}</Text>
            <View style={styles.timeLabel}>
              <Ionicons name="arrow-down" size={12} color="#64748b" />
              <TranslatedText style={styles.timeLabelText}>
                Check out
              </TranslatedText>
            </View>
          </View>
        </View>

        <View style={styles.infoContainer}>
          <View style={styles.infoBlock}>
            <Text style={styles.infoValue}>{duration} days</Text>
            <View style={styles.infoLabel}>
              <Ionicons name="home-outline" size={12} color="#64748b" />
              <TranslatedText style={styles.infoLabelText}>
                Duration of Stay
              </TranslatedText>
            </View>
          </View>

          <View style={styles.infoBlock}>
            <Text style={styles.infoValue}>₱ {payment.toLocaleString()}</Text>
            <View style={styles.infoLabel}>
              <Ionicons name="card-outline" size={12} color="#64748b" />
              <TranslatedText style={styles.infoLabelText}>
                Payment
              </TranslatedText>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bookingCard: {
    backgroundColor: "white",
    borderRadius: 16,
    padding: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    gap: 20,
  },
  userInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  userAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#E8F0FE",
  },
  userDetails: {
    flex: 1,
  },
  userName: {
    fontSize: 18,
    fontWeight: "600",
    color: "#000000",
    fontFamily: "Poppins-SemiBold",
    marginBottom: 8,
  },
  bookingTags: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  tag: {
    backgroundColor: "#51B4EB",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  tagText: {
    fontSize: 12,
    color: "#ffffff",
    fontFamily: "Poppins",
  },
  statusContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#ECFDF3",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusText: {
    fontSize: 12,
    color: "#059669",
    fontFamily: "Poppins-SemiBold",
  },
  bookingDetails: {
    gap: 24,
  },
  timeContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingBottom: 24,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  timeBlock: {
    alignItems: "flex-start",
    gap: 4,
  },
  timeValue: {
    fontSize: 24,
    fontWeight: "600",
    color: "#000000",
    fontFamily: "Poppins-SemiBold",
  },
  timeLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  timeLabelText: {
    fontSize: 12,
    color: "#64748B",
    fontFamily: "Poppins",
  },
  infoContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  infoBlock: {
    alignItems: "flex-start",
    gap: 4,
  },
  infoValue: {
    fontSize: 24,
    fontWeight: "600",
    color: "#000000",
    fontFamily: "Poppins-SemiBold",
  },
  infoLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  infoLabelText: {
    fontSize: 12,
    color: "#64748B",
    fontFamily: "Poppins",
  },
});

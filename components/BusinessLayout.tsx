import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Dimensions,
  ScrollView,
} from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { ReactNode, useState } from "react";
import TranslatedText from "./TranslatedText";
import { storageService } from "../lib/storage";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

type Tab = {
  name: string;
  route: string;
  icon: keyof typeof Ionicons.glyphMap;
};

const TABS: Tab[] = [
  { name: "Business", route: "/business-dashboard", icon: "business-outline" },
  { name: "Bookings", route: "/business-bookings", icon: "calendar-outline" },
  {
    name: "Analytics",
    route: "/business-analytics",
    icon: "analytics-outline",
  },
  { name: "Reviews", route: "/business-reviews", icon: "star-outline" },
];

interface BusinessLayoutProps {
  children: ReactNode;
  activeTab: string;
  userName?: string;
  onTabChange?: (tabName: string, route: string) => void;
}

export default function BusinessLayout({
  children,
  activeTab,
  userName = "John Doe",
  onTabChange,
}: BusinessLayoutProps) {
  const [showMenu, setShowMenu] = useState(false);

  const handleNavigate = (route: string) => {
    setShowMenu(false);
    router.push(route as any);
  };

  const handleTabPress = (tab: Tab) => {
    if (onTabChange) {
      onTabChange(tab.name, tab.route);
    } else {
      // Fallback to router navigation if no onTabChange provided
      router.replace(tab.route as any);
    }
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity
            onPress={() => setShowMenu(!showMenu)}
            style={styles.menuButton}
          >
            <Ionicons name="menu" size={28} color="#2c3e50" />
          </TouchableOpacity>
          <Image
            source={require("../assets/business/logo.png")}
            style={styles.logo}
            resizeMode="contain"
          />
        </View>
      </View>

      {/* Menu Dropdown */}
      {showMenu && (
        <View style={styles.menuDropdown}>
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => handleNavigate("/language")}
          >
            <Ionicons name="language-outline" size={20} color="#51B4EB" />
            <TranslatedText style={styles.menuItemText}>
              Change Language
            </TranslatedText>
          </TouchableOpacity>

          <View style={styles.menuDivider} />

          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => handleNavigate("/chatbot")}
          >
            <Ionicons name="home-outline" size={20} color="#51B4EB" />
            <TranslatedText style={styles.menuItemText}>
              Back to Home
            </TranslatedText>
          </TouchableOpacity>

          <View style={styles.menuDivider} />

          <TouchableOpacity
            style={styles.menuItem}
            onPress={async () => {
              try {
                await storageService.clearUserData();
                router.replace("/");
              } catch (error) {
                console.error("Error logging out:", error);
              }
            }}
          >
            <Ionicons name="log-out-outline" size={20} color="#ef4444" />
            <TranslatedText style={styles.menuItemTextDanger}>
              Log Out
            </TranslatedText>
          </TouchableOpacity>
        </View>
      )}

      {/* Profile Section */}
      <View style={styles.profileSection}>
        <View style={styles.profileImageContainer}>
          <Ionicons name="person-circle" size={80} color="#e2e8f0" />
        </View>
        <Text style={styles.profileName}>{userName}</Text>
      </View>

      {/* Navigation Tabs */}
      <View style={styles.tabsWrapper}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.tabsContainer}
          contentContainerStyle={styles.tabsContent}
        >
          {TABS.map((tab) => (
            <TouchableOpacity
              key={tab.route}
              style={[styles.tab, activeTab === tab.name && styles.activeTab]}
              onPress={() => handleTabPress(tab)}
            >
              <TranslatedText
                style={[
                  styles.tabText,
                  activeTab === tab.name && styles.activeTabText,
                ]}
              >
                {tab.name}
              </TranslatedText>
              {activeTab === tab.name && (
                <View style={styles.activeTabBorder} />
              )}
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <View style={styles.contentContainer}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  menuDropdown: {
    position: "absolute",
    top: 110,
    left: 20,
    right: 20,
    backgroundColor: "white",
    borderRadius: 12,
    elevation: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    padding: 8,
    zIndex: 1000,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  menuItemText: {
    fontSize: 16,
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
    marginLeft: 12,
    flex: 1,
  },
  menuItemTextDanger: {
    fontSize: 16,
    color: "#ef4444",
    fontFamily: "Poppins-SemiBold",
    marginLeft: 12,
    flex: 1,
  },
  menuDivider: {
    height: 1,
    backgroundColor: "#e2e8f0",
    marginVertical: 4,
  },
  container: {
    height: "100%",
    backgroundColor: "#f8f9fa",
  },
  header: {
    backgroundColor: "white",
    paddingTop: 60,
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
  },
  menuButton: {
    padding: 8,
    position: "absolute",
    left: 0,
    zIndex: 1,
  },
  logo: {
    height: 32,
    width: 240,
    alignSelf: "center",
    flex: 1,
  },
  profileSection: {
    alignItems: "center",
    paddingVertical: 24,
    backgroundColor: "white",
  },
  profileImageContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "#f8f9fa",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
  },
  profileName: {
    fontSize: 24,
    fontWeight: "600",
    color: "#2c3e50",
    fontFamily: "Poppins-SemiBold",
  },
  tabsWrapper: {
    backgroundColor: "white",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    height: 32,
  },
  tabsContainer: {
    backgroundColor: "white",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    paddingVertical: 0,
    height: 32,
  },
  tabsContent: {
    paddingHorizontal: 20,
    paddingVertical: 0,
    gap: 32,
    // Center tabs when there aren't enough to fill the width
    flexGrow: 1,
    minWidth: "100%",
    justifyContent: "center",
    alignItems: "center",
  },
  tab: {
    paddingVertical: 0,
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
    height: 32,
  },
  activeTab: {
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
    height: 32,
  },
  tabText: {
    fontSize: 16,
    color: "#94a3b8",
    fontFamily: "Poppins-SemiBold",
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  activeTabText: {
    color: "#51B4EB",
  },
  activeTabBorder: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: "#51B4EB",
  },
  contentContainer: {
    flex: 1,
    backgroundColor: "#f8f9fa",
  },
});

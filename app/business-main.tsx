import React, { useState, useEffect } from "react";
import { View, Text } from "react-native";
import BusinessLayout from "../components/BusinessLayout";
import { storageService } from "../lib/storage";

// Import the content components
import BusinessDashboardContent from "../components/BusinessDashboardContent";
import BusinessBookingsContent from "../components/BusinessBookingsContent";
import BusinessAnalyticsContent from "../components/BusinessAnalyticsContent";
import BusinessReviewsContent from "../components/BusinessReviewsContent";

export default function BusinessMain() {
  const [activeTab, setActiveTab] = useState("Business");
  const [userName, setUserName] = useState("John Doe");

  useEffect(() => {
    getUserName();
  }, []);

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

  const handleTabChange = (tabName: string, route: string) => {
    setActiveTab(tabName);
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case "Business":
        return <BusinessDashboardContent />;
      case "Bookings":
        return <BusinessBookingsContent />;
      case "Analytics":
        return <BusinessAnalyticsContent />;
      case "Reviews":
        return <BusinessReviewsContent />;
      default:
        return <BusinessDashboardContent />;
    }
  };

  return (
    <BusinessLayout 
      activeTab={activeTab} 
      userName={userName}
      onTabChange={handleTabChange}
    >
      {renderTabContent()}
    </BusinessLayout>
  );
}
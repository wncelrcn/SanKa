import { useEffect } from "react";
import { router } from "expo-router";

export default function BusinessDashboard() {
  useEffect(() => {
    // Redirect to the new business-main component for instant tab switching
    router.replace("/business-main");
  }, []);

  return null; // This component will redirect immediately
}

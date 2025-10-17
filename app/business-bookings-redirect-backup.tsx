import { useEffect } from "react";
import { router } from "expo-router";

export default function BusinessBookings() {
  useEffect(() => {
    router.replace("/business-main");
  }, []);
  return null;
}

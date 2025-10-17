import { Text, View, StyleSheet, TouchableOpacity, Image } from "react-native";
import { router } from "expo-router";

export default function LandingPage() {
  const handleGetStarted = () => {
    router.replace("/welcome");
  };

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        {/* Logo */}
        <Image
          source={require("../assets/images/sanka-logo.png")}
          style={styles.logo}
          resizeMode="contain"
        />

        {/* App Name */}
        <Text style={styles.appName}>SanKa</Text>

        {/* Tagline */}
        <Text style={styles.tagline}>Discover Local. Plan Effortlessly.</Text>
      </View>

      {/* Get Started Button */}
      <TouchableOpacity style={styles.button} onPress={handleGetStarted}>
        <Text style={styles.buttonText}>Get Started</Text>
      </TouchableOpacity>

      {/* Terms and Conditions */}
      <View style={styles.termsContainer}>
        <Text style={styles.termsText}>
          By continuing, you agree to SanKa's{"\n"}
          <Text style={styles.linkText}>Terms of Service</Text> and{" "}
          <Text style={styles.linkText}>Privacy Policy</Text>.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f5f5f5",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 28,
    paddingVertical: 60,
  },
  content: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    width: "100%",
  },
  logo: {
    width: 300,
    height: 300,
    marginBottom: 20,
  },
  appName: {
    fontSize: 48,
    fontWeight: "700",
    color: "#2c3e50",
    marginBottom: 20,
    fontFamily: "Poppins-Bold",
    letterSpacing: -1,
  },
  tagline: {
    fontSize: 18,
    color: "#666666",
    textAlign: "center",
    fontFamily: "Poppins",
    fontWeight: "400",
    lineHeight: 24,
  },
  button: {
    backgroundColor: "#51B4EB",
    paddingHorizontal: 60,
    paddingVertical: 18,
    borderRadius: 25,
    width: "90%",
    maxWidth: 300,
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  buttonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "600",
    textAlign: "center",
    fontFamily: "Poppins-SemiBold",
  },
  termsContainer: {
    marginTop: 20,
    paddingHorizontal: 20,
  },
  termsText: {
    fontSize: 12,
    color: "#999999",
    textAlign: "center",
    fontFamily: "Poppins",
    lineHeight: 18,
  },
  linkText: {
    color: "#51B4EB",
    textDecorationLine: "underline",
    fontFamily: "Poppins",
  },
});

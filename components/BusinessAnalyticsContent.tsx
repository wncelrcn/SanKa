import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  ScrollView,
} from "react-native";
import { useState, useEffect } from "react";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../lib/supabase";
import { storageService } from "../lib/storage";
import TranslatedText from "../components/TranslatedText";
import { LineChart, BarChart, PieChart } from "react-native-chart-kit";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

// Chart configuration
const chartConfig = {
  backgroundColor: "#ffffff",
  backgroundGradientFrom: "#ffffff",
  backgroundGradientTo: "#ffffff",
  decimalPlaces: 0,
  color: (opacity = 1) => `rgba(81, 180, 235, ${opacity})`,
  labelColor: (opacity = 1) => `rgba(100, 116, 139, ${opacity})`,
  style: {
    borderRadius: 16,
  },
  propsForDots: {
    r: "6",
    strokeWidth: "2",
    stroke: "#ffffff",
  },
};

export default function BusinessAnalyticsContent() {
  const [loading, setLoading] = useState(false);
  const [timeFilter, setTimeFilter] = useState("Today");
  const [trendFilter, setTrendFilter] = useState("Last 7 Days");
  const [viewFilter, setViewFilter] = useState("Weekly");
  const [metricFilter, setMetricFilter] = useState("Revenue");
  const [demographicsFilter, setDemographicsFilter] = useState("Demographics");

  // Static data for the demo
  const analyticsData = {
    totalBookings: 26,
    revenue: 15000,
    profit: 5000,
    occupancyRate: 85,
    bookingGrowth: 20,
    revenueGrowth: 20,
    customerSatisfaction: 4.8,
    satisfactionGrowth: 15,
  };

  // Chart data
  const trendData = [
    { x: "Sun", y: 120 },
    { x: "Mon", y: 180 },
    { x: "Tue", y: 150 },
    { x: "Wed", y: 230 },
    { x: "Thu", y: 300 },
    { x: "Fri", y: 280 },
    { x: "Sat", y: 270 },
  ];

  const secondaryTrendData = [
    { x: "Sun", y: 100 },
    { x: "Mon", y: 120 },
    { x: "Tue", y: 140 },
    { x: "Wed", y: 90 },
    { x: "Thu", y: 160 },
    { x: "Fri", y: 140 },
    { x: "Sat", y: 120 },
  ];

  const demographicsData = [
    { x: "35+", y: 20 },
    { x: "25-34", y: 30 },
    { x: "18-24", y: 50 },
  ];

  const revenueBreakdownData = [
    {
      name: "Accommodation",
      population: 67,
      color: "#60a5fa",
      legendFontColor: "#1e293b",
      legendFontSize: 12,
    },
    {
      name: "Food & Beverage",
      population: 27,
      color: "#fb923c",
      legendFontColor: "#1e293b",
      legendFontSize: 12,
    },
    {
      name: "Activities",
      population: 32,
      color: "#ec4899",
      legendFontColor: "#1e293b",
      legendFontSize: 12,
    },
  ];

  const performanceComparisonData = [
    { x: "Mon", y: 45 },
    { x: "Tue", y: 52 },
    { x: "Wed", y: 48 },
    { x: "Thu", y: 65 },
    { x: "Today", y: 70 },
  ];

  useEffect(() => {
    // Load analytics data when component mounts
    setLoading(false);
  }, []);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-PH", {
      style: "currency",
      currency: "PHP",
      minimumFractionDigits: 0,
    }).format(amount);
  };

  const renderMetricCard = (
    title: string,
    value: string | number,
    growth?: number,
    icon?: string,
    color?: string
  ) => (
    <View style={styles.metricCard}>
      <View style={styles.metricHeader}>
        <View
          style={[styles.metricIcon, { backgroundColor: color || "#f0f9ff" }]}
        >
          <Ionicons
            name={(icon as any) || "analytics-outline"}
            size={24}
            color={color || "#51B4EB"}
          />
        </View>
        {growth !== undefined && (
          <View
            style={[
              styles.growthBadge,
              { backgroundColor: growth >= 0 ? "#dcfce7" : "#fee2e2" },
            ]}
          >
            <Ionicons
              name={growth >= 0 ? "trending-up" : "trending-down"}
              size={12}
              color={growth >= 0 ? "#16a34a" : "#dc2626"}
            />
            <Text
              style={[
                styles.growthText,
                { color: growth >= 0 ? "#16a34a" : "#dc2626" },
              ]}
            >
              {Math.abs(growth)}%
            </Text>
          </View>
        )}
      </View>
      <Text style={styles.metricValue}>{value}</Text>
      <TranslatedText style={styles.metricTitle}>{title}</TranslatedText>
    </View>
  );

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <TranslatedText style={styles.title}>Analytics</TranslatedText>
        <TranslatedText style={styles.subtitle}>
          Track your business performance
        </TranslatedText>
      </View>

      {/* Filter Section */}
      <View style={styles.filterContainer}>
        <TouchableOpacity style={styles.filterButton}>
          <TranslatedText style={styles.filterButtonText}>
            {timeFilter}
          </TranslatedText>
          <Ionicons name="chevron-down" size={16} color="#51B4EB" />
        </TouchableOpacity>
      </View>

      {/* Key Metrics Grid */}
      <View style={styles.metricsGrid}>
        {renderMetricCard(
          "Total Bookings",
          analyticsData.totalBookings,
          analyticsData.bookingGrowth,
          "calendar-outline",
          "#51B4EB"
        )}
        {renderMetricCard(
          "Revenue",
          formatCurrency(analyticsData.revenue),
          analyticsData.revenueGrowth,
          "cash-outline",
          "#10b981"
        )}
        {renderMetricCard(
          "Profit",
          formatCurrency(analyticsData.profit),
          undefined,
          "trending-up-outline",
          "#8b5cf6"
        )}
        {renderMetricCard(
          "Occupancy Rate",
          `${analyticsData.occupancyRate}%`,
          undefined,
          "home-outline",
          "#f59e0b"
        )}
      </View>

      {/* Trend Section */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <TranslatedText style={styles.sectionTitle}>
            Performance Trends
          </TranslatedText>
          <TouchableOpacity style={styles.filterButtonSmall}>
            <TranslatedText style={styles.filterButtonTextSmall}>
              {trendFilter}
            </TranslatedText>
            <Ionicons name="chevron-down" size={12} color="#51B4EB" />
          </TouchableOpacity>
        </View>

        {/* Trend Chart */}
        <View style={styles.chartContainer}>
          <LineChart
            data={{
              labels: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
              datasets: [
                {
                  data: [120, 180, 150, 230, 300, 280, 270],
                  color: (opacity = 1) => `rgba(81, 180, 235, ${opacity})`,
                  strokeWidth: 3,
                },
                {
                  data: [100, 120, 140, 90, 160, 140, 120],
                  color: (opacity = 1) => `rgba(226, 232, 240, ${opacity})`,
                  strokeWidth: 3,
                },
              ],
              legend: [metricFilter],
            }}
            width={SCREEN_WIDTH * 0.85}
            height={200}
            chartConfig={chartConfig}
            bezier
            style={{
              borderRadius: 16,
            }}
            withDots={false}
            withShadow={false}
            withInnerLines={false}
            withOuterLines={true}
            withVerticalLines={false}
            withHorizontalLines={true}
            withVerticalLabels={true}
            withHorizontalLabels={true}
          />
        </View>
      </View>

      {/* Revenue Breakdown Section */}
      <View style={styles.section}>
        <TranslatedText style={styles.sectionTitle}>
          Revenue Breakdown
        </TranslatedText>

        <View style={styles.pieChartContainer}>
          <View style={styles.pieChartWrapper}>
            <PieChart
              data={revenueBreakdownData}
              width={SCREEN_WIDTH * 0.45}
              height={180}
              chartConfig={{
                ...chartConfig,
                color: (opacity = 1) => `rgba(255, 255, 255, ${opacity})`,
              }}
              accessor={"population"}
              backgroundColor={"transparent"}
              paddingLeft={"15"}
              hasLegend={false}
              center={[10, 10]}
            />
          </View>

          <View style={styles.pieLabels}>
            <View style={styles.pieLabelItem}>
              <View
                style={[styles.pieLabelColor, { backgroundColor: "#60a5fa" }]}
              />
              <TranslatedText style={styles.pieLabelText}>
                Accommodation 67%
              </TranslatedText>
            </View>
            <View style={styles.pieLabelItem}>
              <View
                style={[styles.pieLabelColor, { backgroundColor: "#fb923c" }]}
              />
              <TranslatedText style={styles.pieLabelText}>
                Food & Beverage 27%
              </TranslatedText>
            </View>
            <View style={styles.pieLabelItem}>
              <View
                style={[styles.pieLabelColor, { backgroundColor: "#ec4899" }]}
              />
              <TranslatedText style={styles.pieLabelText}>
                Activities 32%
              </TranslatedText>
            </View>
          </View>
        </View>
      </View>

      {/* Performance Comparison */}
      <View style={styles.section}>
        <TranslatedText style={styles.sectionTitle}>
          Performance Comparison
        </TranslatedText>

        <View style={styles.barChartContainer}>
          <BarChart
            data={{
              labels: ["Mon", "Tue", "Wed", "Thu", "Today"],
              datasets: [
                {
                  data: [45, 52, 48, 65, 70],
                },
              ],
            }}
            width={SCREEN_WIDTH * 0.8}
            height={200}
            chartConfig={{
              ...chartConfig,
              color: (opacity = 1) => `rgba(96, 165, 250, ${opacity})`,
              barPercentage: 0.7,
            }}
            style={{
              borderRadius: 16,
              marginVertical: 8,
            }}
            showValuesOnTopOfBars={true}
            fromZero={true}
            withInnerLines={false}
            yAxisLabel=""
            yAxisSuffix="%"
          />
        </View>
      </View>

      {/* Insights Section */}
      <View style={styles.section}>
        <TranslatedText style={styles.sectionTitle}>
          Customer Insights
        </TranslatedText>

        <View style={styles.insightsGrid}>
          <View style={styles.insightColumn}>
            <View style={styles.insightCard}>
              <TranslatedText style={styles.insightTitle}>
                Peak Hours
              </TranslatedText>
              <TranslatedText style={styles.insightValue}>
                2PM - 6PM
              </TranslatedText>
              <TranslatedText style={styles.insightDescription}>
                Most bookings occur during afternoon
              </TranslatedText>
            </View>

            <View style={styles.insightCard}>
              <TranslatedText style={styles.insightTitle}>
                Top Age Group
              </TranslatedText>
              <TranslatedText style={styles.insightValue}>25-34</TranslatedText>
              <TranslatedText style={styles.insightDescription}>
                Primary demographic segment
              </TranslatedText>
            </View>
          </View>

          <View style={styles.insightColumn}>
            <View style={styles.insightCard}>
              <TranslatedText style={styles.insightTitle}>
                Avg. Stay
              </TranslatedText>
              <TranslatedText style={styles.insightValue}>
                2.5 Days
              </TranslatedText>
              <TranslatedText style={styles.insightDescription}>
                Typical duration per booking
              </TranslatedText>
            </View>

            <View style={styles.insightCard}>
              <TranslatedText style={styles.insightTitle}>
                Return Rate
              </TranslatedText>
              <TranslatedText style={styles.insightValue}>35%</TranslatedText>
              <TranslatedText style={styles.insightDescription}>
                Customers who book again
              </TranslatedText>
            </View>
          </View>
        </View>
      </View>

      {/* AI Insights Section */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <TranslatedText style={styles.sectionTitle}>
            AI Business Insights
          </TranslatedText>
          <View style={styles.aiBadge}>
            <Ionicons name="sparkles" size={14} color="#64748b" />
            <TranslatedText style={styles.aiBadgeText}>
              AI Powered
            </TranslatedText>
          </View>
        </View>

        <View style={styles.aiInsightsContainer}>
          <View style={styles.aiInsightCard}>
            <View style={styles.aiInsightHeader}>
              <View
                style={[styles.aiInsightIcon, { backgroundColor: "#dcfce7" }]}
              >
                <Ionicons name="trending-up" size={20} color="#10b981" />
              </View>
              <View style={styles.aiInsightTitleContainer}>
                <TranslatedText style={styles.aiInsightTitle}>
                  Revenue Opportunity
                </TranslatedText>
                <View style={styles.aiInsightBadge}>
                  <TranslatedText style={styles.aiInsightBadgeText}>
                    +15-20%
                  </TranslatedText>
                </View>
              </View>
            </View>
            <TranslatedText style={styles.aiInsightText}>
              Your peak booking hours (2PM-6PM) suggest implementing dynamic
              pricing could increase revenue by 15-20%. Consider offering early
              bird discounts for morning bookings.
            </TranslatedText>
            <View style={styles.aiInsightFooter}>
              <View style={styles.aiInsightTag}>
                <Ionicons name="time-outline" size={12} color="#6b7280" />
                <TranslatedText style={styles.aiInsightTagText}>
                  Peak Hours Analysis
                </TranslatedText>
              </View>
            </View>
          </View>

          <View style={styles.aiInsightCard}>
            <View style={styles.aiInsightHeader}>
              <View
                style={[styles.aiInsightIcon, { backgroundColor: "#dbeafe" }]}
              >
                <Ionicons name="people" size={20} color="#51B4EB" />
              </View>
              <View style={styles.aiInsightTitleContainer}>
                <TranslatedText style={styles.aiInsightTitle}>
                  Customer Retention
                </TranslatedText>
                <View
                  style={[
                    styles.aiInsightBadge,
                    { backgroundColor: "#dbeafe" },
                  ]}
                >
                  <TranslatedText
                    style={[styles.aiInsightBadgeText, { color: "#51B4EB" }]}
                  >
                    35% → 45%
                  </TranslatedText>
                </View>
              </View>
            </View>
            <TranslatedText style={styles.aiInsightText}>
              With a 35% return rate, focus on loyalty programs targeting your
              primary demographic (25-34 age group) to boost repeat bookings to
              45%.
            </TranslatedText>
            <View style={styles.aiInsightFooter}>
              <View style={styles.aiInsightTag}>
                <Ionicons name="heart-outline" size={12} color="#6b7280" />
                <TranslatedText style={styles.aiInsightTagText}>
                  Loyalty Strategy
                </TranslatedText>
              </View>
            </View>
          </View>

          <View style={styles.aiInsightCard}>
            <View style={styles.aiInsightHeader}>
              <View
                style={[styles.aiInsightIcon, { backgroundColor: "#fef3c7" }]}
              >
                <Ionicons name="calendar" size={20} color="#f59e0b" />
              </View>
              <View style={styles.aiInsightTitleContainer}>
                <TranslatedText style={styles.aiInsightTitle}>
                  Seasonal Strategy
                </TranslatedText>
                <View
                  style={[
                    styles.aiInsightBadge,
                    { backgroundColor: "#fef3c7" },
                  ]}
                >
                  <TranslatedText
                    style={[styles.aiInsightBadgeText, { color: "#d97706" }]}
                  >
                    85% Capacity
                  </TranslatedText>
                </View>
              </View>
            </View>
            <TranslatedText style={styles.aiInsightText}>
              Your 85% occupancy rate indicates high demand. Consider expanding
              services during peak seasons or offering package deals to maximize
              revenue per guest.
            </TranslatedText>
            <View style={styles.aiInsightFooter}>
              <View style={styles.aiInsightTag}>
                <Ionicons name="bar-chart-outline" size={12} color="#6b7280" />
                <TranslatedText style={styles.aiInsightTagText}>
                  Demand Analysis
                </TranslatedText>
              </View>
            </View>
          </View>

          <View style={styles.aiInsightCard}>
            <View style={styles.aiInsightHeader}>
              <View
                style={[styles.aiInsightIcon, { backgroundColor: "#fce7f3" }]}
              >
                <Ionicons name="restaurant" size={20} color="#ec4899" />
              </View>
              <View style={styles.aiInsightTitleContainer}>
                <TranslatedText style={styles.aiInsightTitle}>
                  Service Expansion
                </TranslatedText>
                <View
                  style={[
                    styles.aiInsightBadge,
                    { backgroundColor: "#fce7f3" },
                  ]}
                >
                  <TranslatedText
                    style={[styles.aiInsightBadgeText, { color: "#ec4899" }]}
                  >
                    Growth Area
                  </TranslatedText>
                </View>
              </View>
            </View>
            <TranslatedText style={styles.aiInsightText}>
              Food & Beverage represents only 27% of revenue. Partnering with
              local restaurants or adding dining services could significantly
              boost your profit margins.
            </TranslatedText>
            <View style={styles.aiInsightFooter}>
              <View style={styles.aiInsightTag}>
                <Ionicons name="restaurant-outline" size={12} color="#6b7280" />
                <TranslatedText style={styles.aiInsightTagText}>
                  Revenue Diversification
                </TranslatedText>
              </View>
            </View>
          </View>
        </View>
      </View>

      {loading && (
        <View style={styles.centered}>
          <TranslatedText>Loading analytics...</TranslatedText>
        </View>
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
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 16,
    color: "#64748b",
    fontFamily: "Poppins",
  },
  filterContainer: {
    paddingHorizontal: 20,
    marginBottom: 20,
    alignItems: "center",
  },
  filterButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "white",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    alignSelf: "flex-start",
  },
  filterButtonText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
    marginRight: 8,
  },
  filterButtonSmall: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f8fafc",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  filterButtonTextSmall: {
    fontSize: 12,
    fontWeight: "600",
    color: "#51B4EB",
    fontFamily: "Poppins-SemiBold",
    marginRight: 4,
  },
  metricsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 20,
    gap: 12,
    justifyContent: "center",
    marginBottom: 20,
  },
  metricCard: {
    backgroundColor: "white",
    borderRadius: 16,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    width: (SCREEN_WIDTH - 64) / 2,
    minHeight: 120,
  },
  metricHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  metricIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
  },
  growthBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    gap: 2,
  },
  growthText: {
    fontSize: 10,
    fontWeight: "600",
    fontFamily: "Poppins-SemiBold",
  },
  metricValue: {
    fontSize: 24,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    marginBottom: 4,
  },
  metricTitle: {
    fontSize: 14,
    color: "#64748b",
    fontFamily: "Poppins-Medium",
  },
  section: {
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
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
  },
  chartPlaceholder: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#e2e8f0",
    borderStyle: "dashed",
  },
  chartPlaceholderText: {
    fontSize: 16,
    fontWeight: "500",
    color: "#64748b",
    fontFamily: "Poppins-Medium",
    marginTop: 12,
  },
  chartPlaceholderSubtext: {
    fontSize: 14,
    color: "#94a3b8",
    fontFamily: "Poppins",
    marginTop: 4,
  },
  insightsGrid: {
    flexDirection: "row",
    gap: 16,
    marginTop: 16,
  },
  insightColumn: {
    flex: 1,
    gap: 12,
  },
  insightCard: {
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    padding: 16,
  },
  insightTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#64748b",
    fontFamily: "Poppins-SemiBold",
    marginBottom: 8,
  },
  insightValue: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    marginBottom: 4,
  },
  insightDescription: {
    fontSize: 12,
    color: "#94a3b8",
    fontFamily: "Poppins",
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  chartContainer: {
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 10,
  },
  pieChartContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginVertical: 10,
  },
  pieChartWrapper: {
    flex: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  pieLabels: {
    flex: 1,
    paddingLeft: 20,
    justifyContent: "center",
    gap: 12,
  },
  pieLabelItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 8,
  },
  pieLabelColor: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  pieLabelText: {
    fontSize: 14,
    color: "#64748b",
    fontFamily: "Poppins-Medium",
  },
  barChartContainer: {
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 10,
  },

  // AI Insights styles
  aiBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f8fafc",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    gap: 6,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  aiBadgeText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748b",
    fontFamily: "Poppins-SemiBold",
  },
  aiInsightsContainer: {
    gap: 16,
  },
  aiInsightCard: {
    backgroundColor: "#fefefe",
    borderRadius: 16,
    padding: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: "#f1f5f9",
  },
  aiInsightHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
    gap: 16,
  },
  aiInsightIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  aiInsightTitleContainer: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  aiInsightTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    flex: 1,
  },
  aiInsightBadge: {
    backgroundColor: "#dcfce7",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 1,
    elevation: 1,
  },
  aiInsightBadgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#10b981",
    fontFamily: "Poppins-Bold",
  },
  aiInsightText: {
    fontSize: 15,
    color: "#475569",
    fontFamily: "Poppins",
    lineHeight: 24,
    marginBottom: 16,
  },
  aiInsightFooter: {
    borderTopWidth: 1,
    borderTopColor: "#f1f5f9",
    paddingTop: 12,
  },
  aiInsightTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  aiInsightTagText: {
    fontSize: 12,
    color: "#6b7280",
    fontFamily: "Poppins-Medium",
    fontStyle: "italic",
  },
});

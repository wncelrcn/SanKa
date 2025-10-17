import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  ScrollView,
  Image,
} from "react-native";
import { useState, useEffect } from "react";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../lib/supabase";
import { storageService } from "../lib/storage";
import TranslatedText from "../components/TranslatedText";
import BusinessLayout from "../components/BusinessLayout";
import {
  LineChart,
  BarChart,
  PieChart,
  ContributionGraph,
  StackedBarChart
} from "react-native-chart-kit";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

// Chart configuration
const chartConfig = {
  backgroundColor: '#ffffff',
  backgroundGradientFrom: '#ffffff',
  backgroundGradientTo: '#ffffff',
  decimalPlaces: 0,
  color: (opacity = 1) => `rgba(81, 180, 235, ${opacity})`,
  labelColor: (opacity = 1) => `rgba(100, 116, 139, ${opacity})`,
  style: {
    borderRadius: 16,
  },
  propsForDots: {
    r: '6',
    strokeWidth: '2',
    stroke: '#ffffff',
  },
};

export default function BusinessAnalytics() {
  const [loading, setLoading] = useState(false);
  const [userName, setUserName] = useState("John Doe");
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
    { x: "Accommodation", y: 67, color: "#60a5fa" },
    { x: "Food & Beverage", y: 27, color: "#fb923c" },
    { x: "Activities", y: 32, color: "#ec4899" },
  ];

  const performanceComparisonData = [
    { x: "Mon", y: 45 },
    { x: "Tue", y: 52 },
    { x: "Wed", y: 48 },
    { x: "Thu", y: 65 },
    { x: "Today", y: 70 },
  ];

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

  return (
    <ScrollView 
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
    <BusinessLayout activeTab="Analytics" userName={userName}>
        {/* Sort By and Export Section */}
        <View style={styles.filterContainer}>
          <View style={styles.sortByContainer}>
            <Text style={styles.sortByText}>Sort By:</Text>
            <TouchableOpacity style={styles.dropdownButton}>
              <Text style={styles.dropdownButtonText}>{timeFilter}</Text>
              <Ionicons name="chevron-down" size={16} color="#51B4EB" />
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={styles.exportButton}>
            <Ionicons name="arrow-up" size={16} color="white" />
            <Text style={styles.exportButtonText}>Export PDF</Text>
          </TouchableOpacity>
        </View>

        {/* KPI Cards */}
        <View style={styles.kpiContainer}>
          <View style={styles.kpiRow}>
            {/* Total Bookings */}
            <View style={styles.kpiCard}>
              <Text style={styles.kpiTitle}>Total Bookings</Text>
              <Text style={styles.kpiValue}>{analyticsData.totalBookings}</Text>
              <View style={styles.kpiTrend}>
                <Ionicons name="arrow-up" size={16} color="#10b981" />
                <Text style={styles.kpiTrendText}>+{analyticsData.bookingGrowth}% vs yesterday</Text>
              </View>
            </View>

            {/* Revenue */}
            <View style={styles.kpiCard}>
              <Text style={styles.kpiTitle}>Revenue</Text>
              <Text style={styles.kpiValue}>₱{analyticsData.revenue.toLocaleString()}</Text>
              <Text style={styles.kpiProfit}>Profit: ₱ {analyticsData.profit.toLocaleString()}</Text>
            </View>
          </View>

          <View style={styles.kpiRow}>
            {/* Occupancy Rate */}
            <View style={styles.kpiCard}>
              <Text style={styles.kpiTitle}>Occupancy Rate</Text>
              <Text style={styles.kpiValue}>{analyticsData.occupancyRate}%</Text>
              <View style={styles.kpiTrend}>
                <Ionicons name="arrow-up" size={16} color="#10b981" />
                <Text style={styles.kpiTrendText}>+{analyticsData.revenueGrowth}% vs yesterday</Text>
              </View>
            </View>

            {/* Customer Satisfaction */}
            <View style={styles.kpiCard}>
              <Text style={styles.kpiTitle}>Customer Rating</Text>
              <Text style={styles.kpiValue}>{analyticsData.customerSatisfaction}</Text>
              <View style={styles.kpiTrend}>
                <Ionicons name="arrow-up" size={16} color="#10b981" />
                <Text style={styles.kpiTrendText}>+{analyticsData.satisfactionGrowth}% vs last month</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Trends Section */}
        <View style={styles.trendsContainer}>
          <View style={styles.sectionHeaderColumn}>
            <Text style={styles.sectionTitle}>Trends</Text>
            <View style={styles.filterButtonsSmall}>
              <TouchableOpacity style={styles.filterButtonSmall}>
                <Text style={styles.filterButtonTextSmall}>{trendFilter}</Text>
                <Ionicons name="chevron-down" size={12} color="#51B4EB" />
              </TouchableOpacity>
              
              <TouchableOpacity style={styles.filterButtonSmall}>
                <Text style={styles.filterButtonTextSmall}>{viewFilter}</Text>
                <Ionicons name="chevron-down" size={12} color="#51B4EB" />
              </TouchableOpacity>
              
              <TouchableOpacity style={styles.filterButtonSmall}>
                <Text style={styles.filterButtonTextSmall}>{metricFilter}</Text>
                <Ionicons name="chevron-down" size={12} color="#51B4EB" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Trend Chart */}
          <View style={styles.chartContainer}>
            <LineChart
              data={{
                labels: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
                datasets: [
                  {
                    data: [120, 180, 150, 230, 300, 280, 270],
                    color: (opacity = 1) => `rgba(81, 180, 235, ${opacity})`,
                    strokeWidth: 3
                  },
                  {
                    data: [100, 120, 140, 90, 160, 140, 120],
                    color: (opacity = 1) => `rgba(226, 232, 240, ${opacity})`,
                    strokeWidth: 3
                  }
                ],
                legend: [metricFilter]
              }}
              width={SCREEN_WIDTH * 0.8}
              height={180}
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

        {/* Customer Insights Section */}
        <View style={styles.insightsContainer}>
          <View style={styles.insightCard}>
            <View style={styles.insightHeaderColumn}>
              <Text style={styles.insightTitle}>Customer Insights</Text>
              <TouchableOpacity style={styles.filterButtonSmall}>
                <Text style={styles.filterButtonTextSmall}>{demographicsFilter}</Text>
                <Ionicons name="chevron-down" size={12} color="#51B4EB" />
              </TouchableOpacity>
            </View>
            
            {/* Demographics Chart */}
            <View style={styles.demographicsContainer}>
              <BarChart
                data={{
                  labels: ['35+', '25-34', '18-24'],
                  datasets: [
                    {
                      data: [20, 30, 50]
                    }
                  ]
                }}
              width={SCREEN_WIDTH * 0.3}
              height={120}
                chartConfig={{
                  ...chartConfig,
                  color: (opacity = 1) => {
                    return `rgba(96, 165, 250, ${opacity})`;
                  },
                  barPercentage: 0.7,
                }}
                style={{
                  borderRadius: 16,
                  paddingRight: 0,
                  paddingVertical: 0,
                  marginVertical: 0,
                }}
                showValuesOnTopOfBars={true}
                fromZero={true}
                withInnerLines={false}
                yAxisLabel="%"
                yAxisSuffix="%"
              />
            </View>
          </View>

          {/* Revenue Breakdown */}
          <View style={styles.insightCard}>
            <Text style={styles.insightTitle}>
              Revenue{"\n"}Breakdown
            </Text>

            
            {/* Revenue Breakdown Pie Chart */}
            <View style={styles.pieChartContainer}>
              <PieChart
                data={[
                  {
                    name: 'Accommodation',
                    population: 67,
                    color: '#60a5fa',
                    legendFontColor: '#1e293b',
                    legendFontSize: 12,
                  },
                  {
                    name: 'Food & Beverage',
                    population: 27,
                    color: '#fb923c',
                    legendFontColor: '#1e293b',
                    legendFontSize: 12,
                  },
                  {
                    name: 'Activities',
                    population: 32,
                    color: '#ec4899',
                    legendFontColor: '#1e293b',
                    legendFontSize: 12,
                  },
                ]}
                width={SCREEN_WIDTH * 0.70}
                height={140}
                chartConfig={{
                  ...chartConfig,
                  color: (opacity = 1) => `rgba(255, 255, 255, ${opacity})`,
                }}
                accessor={"population"}
                backgroundColor={"transparent"}
                paddingLeft={0}
                hasLegend={false}
                center={[SCREEN_WIDTH / 6, 10]}
              />
              
              <View style={styles.pieLabels}>
                <View style={styles.pieLabelRow}>
                  <View style={styles.pieLabelItem}>
                    <View style={[styles.pieLabelColor, { backgroundColor: '#60a5fa' }]} />
                    <Text style={styles.pieLabelText}>67%</Text>
                  </View>
                  
                  <View style={styles.pieLabelItem}>
                    <View style={[styles.pieLabelColor, { backgroundColor: '#fb923c' }]} />
                    <Text style={styles.pieLabelText}>27%</Text>
                  </View>
                  
                  <View style={styles.pieLabelItem}>
                    <View style={[styles.pieLabelColor, { backgroundColor: '#ec4899' }]} />
                    <Text style={styles.pieLabelText}>32%</Text>
                  </View>
                </View>
              </View>
            </View>
          </View>
        </View>

        {/* Performance Comparison */}
        <View style={styles.comparisonContainer}>
          <Text style={styles.insightTitle}>Performance Comparison</Text>
          
          <View style={styles.barComparisonContainer}>
            <BarChart
              data={{
                labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Today'],
                datasets: [
                  {
                    data: [45, 52, 48, 65, 70],
                  }
                ]
              }}
              width={SCREEN_WIDTH * 0.8}
              height={200}
              chartConfig={{
                ...chartConfig,
                color: (opacity = 1) => {
                  return `rgba(96, 165, 250, ${opacity})`;
                },
                barPercentage: 0.7,
              }}
              style={{
                borderRadius: 16,
                marginVertical: 8,
                paddingRight: 0,
              }}
              showValuesOnTopOfBars={true}
              fromZero={true}
              withInnerLines={false}
              yAxisLabel="%"
              yAxisSuffix="%"
            />
          </View>
        </View>

        {/* Tips & Insights */}
        <View style={styles.tipsContainer}>
          <Text style={styles.insightTitle}>Tips & Insights</Text>
          
          <View style={styles.tipCard}>
            <Text style={styles.tipText}>What if, you try creating a promo at 2-4pm?</Text>
            <View style={styles.tipFooter}>
              <Ionicons name="bulb-outline" size={20} color="#51B4EB" />
              <Text style={styles.tipSource}>Insights Generated by AI</Text>
          </View>
        </View>
      </View>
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
  filterContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  sortByContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  sortByText: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    marginRight: 12,
  },
  dropdownButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "white",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  dropdownButtonText: {
    fontSize: 16,
    color: "#51B4EB",
    fontFamily: "Poppins-SemiBold",
    marginRight: 8,
  },
  exportButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#51B4EB",
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  exportButtonText: {
    fontSize: 16,
    color: "white",
    fontFamily: "Poppins-SemiBold",
    marginLeft: 8,
  },
  kpiContainer: {
    paddingHorizontal: 20,
    marginBottom: 24,
  },
  kpiRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  kpiCard: {
    width: (SCREEN_WIDTH - 52) / 2,
    backgroundColor: "white",
    borderRadius: 16,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  kpiTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
    marginBottom: 8,
  },
  kpiValue: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#1e293b",
    fontFamily: "Poppins-Bold",
    marginBottom: 8,
  },
  kpiTrend: {
    flexDirection: "row",
    alignItems: "center",
  },
  kpiTrendText: {
    fontSize: 14,
    color: "#10b981",
    fontFamily: "Poppins",
    marginLeft: 4,
  },
  kpiProfit: {
    fontSize: 14,
    color: "#10b981",
    fontFamily: "Poppins",
  },
  trendsContainer: {
    backgroundColor: "white",
    borderRadius: 16,
    marginHorizontal: 20,
    marginBottom: 24,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  sectionHeaderColumn: {
    flexDirection: "column",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "500",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
    marginTop: 10,
    marginBottom: 5,
  },
  filterButtons: {
    flexDirection: "row",
    gap: 8,
  },
  filterButtonsSmall: {
    flexDirection: "row",
    gap: 6,
    marginTop: 3,
    marginBottom: 3,
  },
  filterButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "white",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  filterButtonSmall: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "white",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginTop: 3,
    marginBottom: 3,
  },
  filterButtonText: {
    fontSize: 14,
    color: "#1e293b",
    fontFamily: "Poppins",
    marginRight: 4,
  },
  filterButtonTextSmall: {
    fontSize: 11,
    color: "#1e293b",
    fontFamily: "Poppins",
    marginRight: 2,
  },
  chartContainer: {
    width: "100%",
    aspectRatio: 1.5,
    justifyContent: "center",
    alignItems: "center",
  },
  insightsContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    marginBottom: 24,
    gap: 16,
    flexWrap: "wrap",
  },
  insightCard: {
    flex: 1,
    backgroundColor: "white",
    borderRadius: 16,
    padding: 6,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    alignItems: "center",
    aspectRatio: 0.7,
  },
  insightHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  insightHeaderColumn: {
    flexDirection: "column",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 10,
  },
  insightTitle: {
    fontSize: 12,
    fontWeight: "500",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
    marginTop: 10,
    marginBottom: 5,
    textAlign: "center",
  },
  demographicsContainer: {
    width: "90%",
    aspectRatio: 1.5,
    justifyContent: "flex-end",
    alignItems: "center",
    marginTop: 25,
  },
  pieChartContainer: {
    width: "90%",
    aspectRatio: 1,
    justifyContent: "flex-end",
    alignItems: "center",
    marginTop: 15,
  },
  pieLabels: {
    width: '100%',
    alignItems: 'center', 
    marginTop: 10,
  },
  pieLabelRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 10,
  },
  pieLabelItem: {
    flexDirection: "row",
    alignItems: "center",
  },
  pieLabelColor: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 3,
  },
  pieLabelText: {
    fontSize: 11,
    color: "#1e293b",
    fontFamily: "Poppins",
  },
  comparisonContainer: {
    backgroundColor: "white",
    borderRadius: 16,
    marginHorizontal: 20,
    marginBottom: 24,
    paddingHorizontal: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    alignItems: "center",
    width: "90%",
    height: 250,
  },
  barComparisonContainer: {
    width: "100%",
    aspectRatio: 1.5,
    justifyContent: "center",
    alignItems: "center",
  },
  tipsContainer: {
    backgroundColor: "white",
    borderRadius: 16,
    marginHorizontal: 20,
    marginBottom: 32,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    alignItems: "center",
    justifyContent: "center",
    width: "90%",
  },
  tipCard: {
    padding: 16,
  },
  tipText: {
    fontSize: 24,
    fontWeight: "600",
    color: "#1e293b",
    fontFamily: "Poppins-SemiBold",
    marginBottom: 24,
  },
  tipFooter: {
    flexDirection: "row",
    alignItems: "center",
  },
  tipSource: {
    fontSize: 14,
    color: "#51B4EB",
    fontFamily: "Poppins",
    marginLeft: 8,
  },
});

// screens/bhw/QRManagement.tsx

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Modal,
  RefreshControl,
  ActivityIndicator,
  FlatList,
  StatusBar,
  TextInput as RNTextInput,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import QRCode from "react-native-qrcode-svg";
import QRScanner from "../../components/qr/QRScanner";
import QRCodePrintModal from "../../components/qr/QRCodePrintModal";
import householdApi from "../../api/households";
import { OfflineData } from "../../services/OfflineData";

// ============================================
// DESIGN TOKENS
// ============================================
// Same field-logbook language as the BHW dashboard and household screens.
// Here a QR code is a tag you stick on a house: rows show a tag tile that is
// solid when a code exists and dashed when it does not.

const C = {
  ink: "#0E3B33",
  inkSoft: "#1B5246",
  mint: "#D3E9DE",
  paper: "#F2F5F2",
  surface: "#FFFFFF",
  marigold: "#F4B63F",
  marigoldInk: "#4A3300",
  text: "#14211D",
  muted: "#62736C",
  line: "#E1E8E3",
};

type QRFilter = "all" | "ready" | "missing";

const COVERAGE_SEGMENTS = 20;

// ============================================
// TYPES
// ============================================

interface Household {
  id: number;
  household_number: string;
  household_tracking_number: string;
  address?: {
    street: string;
    barangay_zone?: {
      name: string;
    };
  };
  residents?: Array<{
    id: number;
    full_name: string;
    pivot?: {
      is_primary: boolean | number;
    };
  }>;
  address_string?: string;
  zone_name?: string;
  members_count?: number;
  qr_code?: string;
  has_geotag?: boolean;
}

// ============================================
// HELPERS
// ============================================

const getInitials = (name: string): string => {
  if (!name) return "??";
  const parts = name.trim().split(" ").filter(Boolean);
  if (parts.length === 0) return "??";
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const getHeadOfFamily = (household: Household): string => {
  if (!household.residents || household.residents.length === 0) {
    return "No head set";
  }
  const head = household.residents.find((r) => {
    const isPrimary = r.pivot?.is_primary;
    return isPrimary === true || isPrimary === 1;
  });
  return head?.full_name ?? household.residents[0]?.full_name ?? "No head set";
};

// ============================================
// MAIN COMPONENT
// ============================================

const QRManagement: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const [households, setHouseholds] = useState<Household[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedHousehold, setSelectedHousehold] = useState<Household | null>(
    null,
  );
  const [qrModalVisible, setQrModalVisible] = useState(false);
  const [scanModalVisible, setScanModalVisible] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [selectedPrintHousehold, setSelectedPrintHousehold] =
    useState<any>(null);
  const [qrRef, setQrRef] = useState<any>(null);
  const [qrFilter, setQrFilter] = useState<QRFilter>("all");

  // --------------------------------------------
  // FETCH
  // --------------------------------------------
  const fetchHouseholds = useCallback(async () => {
    setLoading(true);
    try {
      const response = await OfflineData.getHouseholds();

      let householdsData: any[] = [];
      if (response && response.data) {
        if (Array.isArray(response.data)) {
          householdsData = response.data;
        } else if (response.data.data && Array.isArray(response.data.data)) {
          householdsData = response.data.data;
        }
      } else if (Array.isArray(response)) {
        householdsData = response;
      }

      const formattedHouseholds: Household[] = householdsData.map((h: any) => ({
        id: h.id,
        household_number: h.household_number || "N/A",
        household_tracking_number: h.household_tracking_number || "N/A",
        address: h.address || undefined,
        address_string: h.address?.street || "No address",
        zone_name:
          h.address?.barangay_zone?.name ||
          h.address?.barangayZone?.name ||
          "N/A",
        residents: h.residents || [],
        members_count: h.residents?.length || 0,
        qr_code: h.qr_code,
        has_geotag: !!(h.geotag || h.qr_code),
      }));

      setHouseholds(formattedHouseholds);
    } catch (error: any) {
      console.error("Error fetching households:", error);
      setHouseholds([]);
      Alert.alert("Error", "Failed to load households");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHouseholds();
  }, [fetchHouseholds]);

  useFocusEffect(
    useCallback(() => {
      fetchHouseholds();
    }, [fetchHouseholds]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchHouseholds();
    setRefreshing(false);
  };

  // --------------------------------------------
  // FILTER
  // --------------------------------------------
  const filteredHouseholds = useMemo(() => {
    if (!Array.isArray(households)) return [];
    const query = searchQuery.trim().toLowerCase();
    const base = households.filter((h) =>
      qrFilter === "all"
        ? true
        : qrFilter === "ready"
          ? !!h.qr_code
          : !h.qr_code,
    );
    if (!query) return base;

    return base.filter((h) => {
      const number = (h.household_number || "").toLowerCase();
      const tracking = (h.household_tracking_number || "").toLowerCase();
      const street = (h.address_string || "").toLowerCase();
      const zone = (h.zone_name || "").toLowerCase();
      const head = getHeadOfFamily(h).toLowerCase();

      return (
        number.includes(query) ||
        tracking.includes(query) ||
        street.includes(query) ||
        zone.includes(query) ||
        head.includes(query)
      );
    });
  }, [households, searchQuery, qrFilter]);

  // --------------------------------------------
  // HANDLERS
  // --------------------------------------------
  const handleViewQR = (household: Household) => {
    setSelectedHousehold(household);
    setQrModalVisible(true);
  };

  const handlePrintQR = (household: Household) => {
    // ✅ Attach the household data we already have to avoid a refetch
    setSelectedPrintHousehold({
      id: household.id,
      household_number: household.household_number,
      household_tracking_number: household.household_tracking_number,
      address: household.address,
      residents: household.residents,
    });
    setShowPrintModal(true);
  };

  const handlePrintFromModal = () => {
    setQrModalVisible(false);
    if (selectedHousehold) {
      handlePrintQR(selectedHousehold);
    }
  };

  const handleScanQR = () => {
    setScanModalVisible(true);
  };

  const handleBarCodeScanned = (data: string) => {
    setScanModalVisible(false);
    try {
      const parsed = JSON.parse(data);
      const householdId = parsed.household_id || parsed.id;

      if (householdId) {
      } else {
        Alert.alert("QR Code Scanned", "Invalid QR code format");
      }
    } catch {
      Alert.alert("QR Code Scanned", `Data: ${data}`);
    }
  };

  // --------------------------------------------
  // DERIVED
  // --------------------------------------------
  const readyCount = households.filter((h) => h.qr_code).length;
  const missingCount = households.length - readyCount;
  const coveragePct =
    households.length > 0
      ? Math.round((readyCount / households.length) * 100)
      : 0;
  const filledSegments = Math.round((coveragePct / 100) * COVERAGE_SEGMENTS);

  const filterOptions: { key: QRFilter; label: string; count: number }[] = [
    { key: "all", label: "All", count: households.length },
    { key: "ready", label: "Has QR", count: readyCount },
    { key: "missing", label: "No QR yet", count: missingCount },
  ];

  // --------------------------------------------
  // RENDER: LIST ITEM
  // --------------------------------------------
  const renderListItem = ({ item }: { item: Household }) => {
    const head = getHeadOfFamily(item);
    const hasQR = !!item.qr_code;

    return (
      <TouchableOpacity
        style={styles.listItem}
        onPress={() => handleViewQR(item)}
        onLongPress={() => handlePrintQR(item)}
        activeOpacity={0.85}
      >
        {/* Tag tile: solid when a QR exists, dashed when it does not */}
        <View
          style={[
            styles.tagTile,
            hasQR ? styles.tagTileReady : styles.tagTileMissing,
          ]}
        >
          <Ionicons
            name={hasQR ? "qr-code" : "qr-code-outline"}
            size={26}
            color={hasQR ? C.mint : C.muted}
          />
        </View>

        <View style={styles.listItemInfo}>
          <View style={styles.listItemHeader}>
            <Text style={styles.listItemTitle} numberOfLines={1}>
              {item.household_number}
            </Text>
            <View style={styles.membersBadge}>
              <Ionicons name="people-outline" size={12} color={C.inkSoft} />
              <Text style={styles.membersBadgeText}>
                {item.members_count || 0}
              </Text>
            </View>
          </View>

          <Text style={styles.listItemHead} numberOfLines={1}>
            {head}
          </Text>

          <Text style={styles.listItemMetaText} numberOfLines={1}>
            {item.address_string}
            {item.zone_name && item.zone_name !== "N/A"
              ? `, ${item.zone_name}`
              : ""}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.printButton}
          onPress={() => handlePrintQR(item)}
          activeOpacity={0.7}
          accessibilityLabel={`Print QR code for ${item.household_number}`}
        >
          <Ionicons name="print-outline" size={19} color={C.ink} />
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  const renderSeparator = () => <View style={styles.separator} />;

  // --------------------------------------------
  // RENDER: EMPTY
  // --------------------------------------------
  const renderEmpty = () => {
    const filtering = !!searchQuery || qrFilter !== "all";
    return (
      <View style={styles.emptyContainer}>
        <View style={styles.emptyTile}>
          <Ionicons name="qr-code-outline" size={30} color={C.inkSoft} />
        </View>
        <Text style={styles.emptyText}>
          {filtering ? "No households match" : "No households yet"}
        </Text>
        <Text style={styles.emptySubtext}>
          {filtering
            ? "Try a different search or switch the filter."
            : "Add a household first. Its QR code is generated from the household record."}
        </Text>
        {filtering ? (
          <TouchableOpacity
            style={styles.clearFiltersButton}
            onPress={() => {
              setSearchQuery("");
              setQrFilter("all");
            }}
          >
            <Text style={styles.clearFiltersText}>Clear search and filter</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  };

  // --------------------------------------------
  // RENDER: LIST HEADER (coverage)
  // --------------------------------------------
  const renderHeader = () => (
    <View>
      <View style={styles.coveragePanel}>
        <View style={styles.coverageTop}>
          <Text style={styles.coverageNumber}>{readyCount}</Text>
          <Text style={styles.coverageOf}>
            of {households.length} households have a QR code
          </Text>
        </View>
        <View
          style={styles.tally}
          accessible
          accessibilityLabel={`${coveragePct} percent of households have a QR code`}
        >
          {Array.from({ length: COVERAGE_SEGMENTS }).map((_, i) => {
            const filled = i < filledSegments;
            const isEdge = filled && i === filledSegments - 1;
            return (
              <View
                key={i}
                style={[
                  styles.tallySegment,
                  filled && styles.tallySegmentFilled,
                  isEdge && styles.tallySegmentEdge,
                ]}
              />
            );
          })}
        </View>
      </View>

      <View style={styles.resultCountContainer}>
        <Text style={styles.resultCount}>
          {filteredHouseholds.length} household
          {filteredHouseholds.length !== 1 ? "s" : ""}
        </Text>
        <Text style={styles.resultHint}>Tap to view. Hold to print.</Text>
      </View>
    </View>
  );

  // --------------------------------------------
  // RENDER: LOADING
  // --------------------------------------------
  if (loading && households.length === 0) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor={C.ink} />
        <View
          style={[
            styles.header,
            styles.headerLoading,
            { paddingTop: insets.top + 10 },
          ]}
        >
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.headerButton}
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.headerTitleCentered}>QR codes</Text>
          <View style={styles.headerButton} />
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={C.ink} />
          <Text style={styles.loadingText}>Loading households</Text>
        </View>
      </View>
    );
  }

  // --------------------------------------------
  // RENDER: MAIN
  // --------------------------------------------
  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={C.ink} />

      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <Text style={styles.headerTitle}>QR codes</Text>
        <Text style={styles.headerSub}>
          Print a tag for each house, then scan it to find the record.
        </Text>
      </View>

      {/* Search (overlaps header) */}
      <View style={styles.searchPanel}>
        <Ionicons name="search-outline" size={19} color={C.muted} />
        <RNTextInput
          style={styles.searchInput}
          placeholder="Search by number, head, street or zone"
          placeholderTextColor="#8A9A93"
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity
            onPress={() => setSearchQuery("")}
            style={styles.searchClear}
            accessibilityLabel="Clear search"
          >
            <Ionicons name="close-circle" size={19} color={C.muted} />
          </TouchableOpacity>
        )}
      </View>

      {/* Filter chips */}
      <View style={styles.filterRow}>
        {filterOptions.map((option) => {
          const selected = qrFilter === option.key;
          return (
            <TouchableOpacity
              key={option.key}
              onPress={() => setQrFilter(option.key)}
              style={[styles.filterChip, selected && styles.filterChipActive]}
              accessibilityRole="button"
              accessibilityState={{ selected }}
            >
              <Text
                style={[
                  styles.filterChipText,
                  selected && styles.filterChipTextActive,
                ]}
              >
                {option.label}
              </Text>
              <View
                style={[
                  styles.filterCount,
                  selected && styles.filterCountActive,
                ]}
              >
                <Text
                  style={[
                    styles.filterCountText,
                    selected && styles.filterCountTextActive,
                  ]}
                >
                  {option.count}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* List */}
      <FlatList
        data={filteredHouseholds}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderListItem}
        ItemSeparatorComponent={renderSeparator}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: insets.bottom + 110 },
          filteredHouseholds.length === 0 && styles.listContentEmpty,
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={C.ink}
            colors={[C.ink]}
          />
        }
        initialNumToRender={15}
        maxToRenderPerBatch={15}
        windowSize={10}
        removeClippedSubviews
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      />

      {/* Scan button */}
      <View
        style={[styles.fabWrap, { bottom: insets.bottom + 20 }]}
        pointerEvents="box-none"
      >
        <TouchableOpacity
          style={styles.fab}
          onPress={handleScanQR}
          activeOpacity={0.88}
          accessibilityLabel="Scan a household QR code"
        >
          <Ionicons name="scan" size={22} color={C.marigoldInk} />
          <Text style={styles.fabText}>Scan QR code</Text>
        </TouchableOpacity>
      </View>

      {/* QR Viewer Modal */}
      <Modal
        visible={qrModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setQrModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.qrModalContent}>
            <View style={styles.qrModalHeader}>
              <Text style={styles.qrModalTitle}>Household QR code</Text>
              <TouchableOpacity
                onPress={() => setQrModalVisible(false)}
                style={styles.modalClose}
                accessibilityLabel="Close"
              >
                <Ionicons name="close" size={20} color={C.ink} />
              </TouchableOpacity>
            </View>

            {selectedHousehold && (
              <>
                <View style={styles.qrCodeContainer}>
                  <View style={styles.qrFrame}>
                    <QRCode
                      value={JSON.stringify({
                        household_id: selectedHousehold.id,
                        household_number: selectedHousehold.household_number,
                        tracking_number:
                          selectedHousehold.household_tracking_number,
                      })}
                      size={210}
                      color={C.ink}
                      backgroundColor="#fff"
                      getRef={(ref) => setQrRef(ref)}
                    />
                  </View>
                  <View style={styles.qrPlate}>
                    <Text style={styles.qrPlateText} numberOfLines={1}>
                      {selectedHousehold.household_number}
                    </Text>
                  </View>
                </View>

                <View style={styles.qrDetails}>
                  <View style={[styles.qrDetailRow, styles.qrDetailRowBorder]}>
                    <Text style={styles.qrDetailLabel}>Tracking number</Text>
                    <Text style={styles.qrDetailValue} numberOfLines={1}>
                      {selectedHousehold.household_tracking_number}
                    </Text>
                  </View>
                  <View style={[styles.qrDetailRow, styles.qrDetailRowBorder]}>
                    <Text style={styles.qrDetailLabel}>Head of family</Text>
                    <Text style={styles.qrDetailValue} numberOfLines={1}>
                      {getHeadOfFamily(selectedHousehold)}
                    </Text>
                  </View>
                  <View style={styles.qrDetailRow}>
                    <Text style={styles.qrDetailLabel}>Members</Text>
                    <Text style={styles.qrDetailValue}>
                      {selectedHousehold.members_count || 0}
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.primaryButton}
                  onPress={handlePrintFromModal}
                  activeOpacity={0.88}
                >
                  <Ionicons name="print-outline" size={20} color={C.marigold} />
                  <Text style={styles.primaryButtonText}>Print QR code</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* QR Scanner */}
      <QRScanner
        visible={scanModalVisible}
        onClose={() => setScanModalVisible(false)}
        onScan={handleBarCodeScanned}
      />

      {/* Print Modal */}
      <QRCodePrintModal
        visible={showPrintModal}
        onClose={() => {
          setShowPrintModal(false);
          setSelectedPrintHousehold(null);
        }}
        householdData={selectedPrintHousehold}
        onPrintSuccess={() => {
          console.log("✅ QR Code printed successfully");
        }}
      />
    </View>
  );
};

// ============================================
// STYLES
// ============================================

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.paper },
  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadingText: { marginTop: 12, fontSize: 15, color: C.muted },

  // Header
  header: {
    backgroundColor: C.ink,
    paddingHorizontal: 20,
    paddingBottom: 56,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  headerLoading: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingBottom: 14,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: -0.6,
  },
  headerTitleCentered: {
    flex: 1,
    fontSize: 18,
    fontWeight: "700",
    color: "#FFFFFF",
    textAlign: "center",
  },
  headerSub: { fontSize: 13, color: C.mint, marginTop: 4, lineHeight: 18 },

  // Search + filters
  searchPanel: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginTop: -28,
    paddingHorizontal: 14,
    height: 52,
    backgroundColor: C.surface,
    borderRadius: 16,
    gap: 10,
    elevation: 4,
    shadowColor: C.ink,
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
  },
  searchInput: { flex: 1, fontSize: 14, color: C.text, paddingVertical: 0 },
  searchClear: { padding: 2 },
  filterRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 4,
  },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 7,
    paddingLeft: 14,
    paddingRight: 8,
    borderRadius: 999,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
  },
  filterChipActive: { backgroundColor: C.ink, borderColor: C.ink },
  filterChipText: { fontSize: 13, fontWeight: "600", color: C.text },
  filterChipTextActive: { color: "#FFFFFF" },
  filterCount: {
    minWidth: 22,
    paddingHorizontal: 6,
    height: 20,
    borderRadius: 10,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  filterCountActive: { backgroundColor: C.marigold },
  filterCountText: { fontSize: 12, fontWeight: "800", color: C.inkSoft },
  filterCountTextActive: { color: C.marigoldInk },

  // Coverage
  listContent: { paddingHorizontal: 16 },
  listContentEmpty: { flexGrow: 1 },
  coveragePanel: {
    marginTop: 12,
    padding: 16,
    backgroundColor: C.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.line,
  },
  coverageTop: {
    flexDirection: "row",
    alignItems: "baseline",
    marginBottom: 12,
  },
  coverageNumber: {
    fontSize: 32,
    fontWeight: "800",
    color: C.ink,
    letterSpacing: -1,
  },
  coverageOf: { flex: 1, fontSize: 14, color: C.muted, marginLeft: 8 },
  tally: { flexDirection: "row", gap: 3, height: 14 },
  tallySegment: { flex: 1, borderRadius: 3, backgroundColor: C.mint },
  tallySegmentFilled: { backgroundColor: C.ink },
  tallySegmentEdge: { backgroundColor: C.marigold },
  resultCountContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 16,
    paddingBottom: 10,
  },
  resultCount: { fontSize: 15, fontWeight: "700", color: C.text },
  resultHint: { fontSize: 12, color: C.muted },

  // Rows
  listItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    backgroundColor: C.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.line,
  },
  tagTile: {
    width: 56,
    height: 56,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  tagTileReady: { backgroundColor: C.ink },
  tagTileMissing: {
    backgroundColor: C.paper,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: C.muted,
  },
  listItemInfo: { flex: 1 },
  listItemHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  listItemTitle: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: "800",
    color: C.text,
  },
  membersBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 999,
    backgroundColor: C.mint,
  },
  membersBadgeText: { fontSize: 12, fontWeight: "700", color: C.inkSoft },
  listItemHead: { fontSize: 14, color: C.text, marginTop: 3 },
  listItemMetaText: { fontSize: 12, color: C.muted, marginTop: 2 },
  printButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  separator: { height: 10 },

  // Empty
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 56,
    paddingHorizontal: 32,
  },
  emptyTile: {
    width: 72,
    height: 72,
    borderRadius: 20,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: C.inkSoft,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: { fontSize: 17, fontWeight: "700", color: C.text, marginTop: 16 },
  emptySubtext: {
    fontSize: 14,
    color: C.muted,
    marginTop: 4,
    textAlign: "center",
    lineHeight: 20,
  },
  clearFiltersButton: {
    marginTop: 18,
    paddingHorizontal: 20,
    paddingVertical: 11,
    backgroundColor: C.ink,
    borderRadius: 14,
  },
  clearFiltersText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },

  // Scan button
  fabWrap: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  fab: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 15,
    paddingHorizontal: 26,
    borderRadius: 999,
    backgroundColor: C.marigold,
    elevation: 6,
    shadowColor: C.ink,
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
  },
  fabText: { fontSize: 16, fontWeight: "800", color: C.marigoldInk },

  // QR modal
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(14,59,51,0.55)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  qrModalContent: {
    backgroundColor: C.surface,
    borderRadius: 28,
    padding: 22,
    width: "100%",
    maxWidth: 400,
  },
  qrModalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  qrModalTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: C.text,
    letterSpacing: -0.3,
  },
  modalClose: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  qrCodeContainer: {
    alignItems: "center",
    paddingTop: 20,
    paddingBottom: 16,
    backgroundColor: C.mint,
    borderRadius: 20,
    marginBottom: 14,
  },
  qrFrame: {
    padding: 14,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 2.5,
    borderColor: C.ink,
  },
  qrPlate: {
    marginTop: 14,
    paddingVertical: 6,
    paddingHorizontal: 18,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: C.ink,
    backgroundColor: "#FFFFFF",
    maxWidth: "85%",
  },
  qrPlateText: { fontSize: 16, fontWeight: "800", color: C.ink },
  qrDetails: { marginBottom: 18 },
  qrDetailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 11,
  },
  qrDetailRowBorder: { borderBottomWidth: 1, borderBottomColor: C.line },
  qrDetailLabel: { fontSize: 13, color: C.muted },
  qrDetailValue: {
    fontSize: 14,
    color: C.text,
    fontWeight: "600",
    flex: 1,
    textAlign: "right",
    marginLeft: 16,
  },
  primaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: C.ink,
    paddingVertical: 15,
    borderRadius: 16,
  },
  primaryButtonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
});

export default QRManagement;

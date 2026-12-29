// src/screens/bhw/GeoTagging.tsx

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Platform,
  ActivityIndicator,
  StatusBar,
  KeyboardAvoidingView,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Map as MapLibreMap,
  Camera,
  ViewAnnotation,
  UserLocation,
  type MapRef,
  type CameraRef,
} from "@maplibre/maplibre-react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import householdApi from "../../api/households";
import DataCacheService from "../../services/DataCacheService";
import { useOffline } from "../../context/OfflineContext";
import { OfflineData } from "../../services/OfflineData";
import { OfflineActions, shouldQueue } from "../../services/OfflineActions";
import { isOnline } from "../../services/network";

// ============================================
// DESIGN TOKENS (shared with BHWDashboard)
// ============================================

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

interface GeoTaggingProps {
  navigation: any;
  route?: {
    params?: {
      householdId?: number;
      householdNumber?: string;
    };
  };
}

const OSM_STYLE = {
  version: 8 as const,
  sources: {
    osm: {
      type: "raster" as const,
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "© OpenStreetMap contributors",
    },
  },
  layers: [
    {
      id: "osm-layer",
      type: "raster" as const,
      source: "osm",
    },
  ],
};

const DEFAULT_CENTER: [number, number] = [124.5022, 8.4198];

const GeoTagging: React.FC<GeoTaggingProps> = ({ navigation, route }) => {
  const insets = useSafeAreaInsets();
  const mapRef = useRef<MapRef>(null);
  const cameraRef = useRef<CameraRef>(null);

  const [loadingLocation, setLoadingLocation] = useState(false);
  const [loadingHousehold, setLoadingHousehold] = useState(false);
  const [saving, setSaving] = useState(false);
  const { addToQueue } = useOffline();

  const [userLngLat, setUserLngLat] = useState<[number, number] | null>(null);
  const [selectedLocation, setSelectedLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);

  const [householdId, setHouseholdId] = useState<number | null>(
    route?.params?.householdId ?? null,
  );
  const [householdNumber, setHouseholdNumber] = useState(
    route?.params?.householdNumber ?? "",
  );
  const [householdInfo, setHouseholdInfo] = useState<any>(null);
  const [existingGeotag, setExistingGeotag] = useState<any>(null);

  // --------------------------------------------
  // MOUNT
  // --------------------------------------------
  useEffect(() => {
    (async () => {
      await requestLocationPermission();
      await getCurrentLocation();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (householdId) {
      loadHouseholdById(householdId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [householdId]);

  // --------------------------------------------
  // LOCATION
  // --------------------------------------------
  const requestLocationPermission = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          "Permission Denied",
          "Location permission is required for geotagging",
        );
        return false;
      }
      return true;
    } catch (error) {
      console.error("Error requesting location permission:", error);
      return false;
    }
  };

  const getCurrentLocation = async () => {
    setLoadingLocation(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Permission Denied", "Location permission is required");
        return;
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      const lngLat: [number, number] = [
        location.coords.longitude,
        location.coords.latitude,
      ];

      setUserLngLat(lngLat);
      setSelectedLocation({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      });

      cameraRef.current?.setStop({
        centerCoordinate: lngLat,
        zoomLevel: 16,
      });
    } catch (error) {
      console.error("Error getting location:", error);
      Alert.alert("Error", "Failed to get current location");
    } finally {
      setLoadingLocation(false);
    }
  };

  // --------------------------------------------
  // HOUSEHOLD
  // --------------------------------------------
  const loadHouseholdById = async (id: number) => {
    setLoadingHousehold(true);
    try {
      const household = await OfflineData.getHouseholdDetail(id);
      setHouseholdInfo(household);
      setHouseholdNumber(household?.household_number ?? "");

      if ((household as any)?.geotag) {
        const g = (household as any).geotag;
        setExistingGeotag(g);
        const lat = parseFloat(g.latitude);
        const lng = parseFloat(g.longitude);
        setSelectedLocation({ latitude: lat, longitude: lng });
        cameraRef.current?.setStop({
          centerCoordinate: [lng, lat],
          zoomLevel: 17,
        });
      }
    } catch (error: any) {
      console.error("Load household error:", error);
      Alert.alert(
        "Error",
        error.response?.data?.message || "Failed to load household",
      );
    } finally {
      setLoadingHousehold(false);
    }
  };

  // --------------------------------------------
  // SEARCH HOUSEHOLD — cache-first + offline fallback
  // --------------------------------------------
  const applyHousehold = useCallback((household: any, query: string) => {
    setHouseholdId(household.id);
    setHouseholdInfo(household);
    setHouseholdNumber(household.household_number ?? query);

    if (household?.geotag) {
      const g = household.geotag;
      setExistingGeotag(g);
      const lat = parseFloat(g.latitude);
      const lng = parseFloat(g.longitude);
      setSelectedLocation({ latitude: lat, longitude: lng });
      cameraRef.current?.setStop({
        centerCoordinate: [lng, lat],
        zoomLevel: 17,
      });
    } else {
      setExistingGeotag(null);
    }
  }, []);

  const findCachedHousehold = useCallback(
    async (query: string): Promise<any | null> => {
      const cached = await DataCacheService.read<any[]>("households");
      if (!cached || !Array.isArray(cached)) return null;

      const q = query.toLowerCase();
      const match = cached.find(
        (h) =>
          String(h.household_number ?? "").toLowerCase() === q ||
          String(h.household_tracking_number ?? "").toLowerCase() === q,
      );
      return match ?? null;
    },
    [],
  );

  const handleSearchHousehold = useCallback(async () => {
    const query = householdNumber.trim();
    if (!query) {
      Alert.alert("Error", "Please enter a household number");
      return;
    }

    setLoadingHousehold(true);
    try {
      // Offline: skip the API entirely and fall through to the cached list
      const household = isOnline()
        ? await householdApi.getHouseholdByNumber(query)
        : null;

      if (!household || !household.id) {
        // ✅ Offline fallback: search the cached household list
        const cached = await findCachedHousehold(query);
        if (cached) {
          applyHousehold(cached, query);
          return;
        }

        Alert.alert(
          "Not Found",
          `No household found for "${query}".\n\n` +
            `Make sure you entered the exact household number (e.g., BB-001).`,
        );
        return;
      }

      applyHousehold(household, query);
    } catch (error: any) {
      console.error("Search household error:", error);

      // ✅ Offline fallback when the network fails
      const cached = await findCachedHousehold(query);
      if (cached) {
        applyHousehold(cached, query);
        return;
      }

      Alert.alert(
        "Search Failed",
        error.response?.data?.message ||
          "Could not reach the server. Please try again.",
      );
    } finally {
      setLoadingHousehold(false);
    }
  }, [householdNumber, findCachedHousehold, applyHousehold]);

  const handleClearHousehold = () => {
    setHouseholdId(null);
    setHouseholdInfo(null);
    setHouseholdNumber("");
    setExistingGeotag(null);
  };

  const handleSearchTextChange = (text: string) => {
    setHouseholdNumber(text);
    // Editing the text after a household is loaded starts a new search
    if (householdInfo && text.trim() !== householdInfo.household_number) {
      setHouseholdId(null);
      setHouseholdInfo(null);
      setExistingGeotag(null);
    }
  };

  // --------------------------------------------
  // MAP INTERACTIONS
  // --------------------------------------------
  const handleMapPress = (event: any) => {
    const [longitude, latitude] = event.nativeEvent.lngLat;
    setSelectedLocation({ latitude, longitude });
  };

  const handleMarkerDragEnd = (event: any) => {
    const [longitude, latitude] = event.nativeEvent.lngLat;
    setSelectedLocation({ latitude, longitude });
  };

  const handleCenterMap = () => {
    if (userLngLat) {
      cameraRef.current?.flyTo({
        center: userLngLat,
        zoom: 16,
        duration: 500,
      });
    } else if (selectedLocation) {
      cameraRef.current?.flyTo({
        center: [selectedLocation.longitude, selectedLocation.latitude],
        zoom: 16,
        duration: 500,
      });
    }
  };

  // --------------------------------------------
  // SAVE
  // --------------------------------------------
  const handleSaveLocation = async () => {
    if (!selectedLocation) {
      Alert.alert("Error", "Please select a location on the map");
      return;
    }
    if (!householdId) {
      Alert.alert("Error", "Please search for a household first");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        household_id: householdId,
        latitude: Number(selectedLocation.latitude.toFixed(8)),
        longitude: Number(selectedLocation.longitude.toFixed(8)),
        captured_at: new Date().toISOString(),
      };

      if (shouldQueue(householdId)) {
        await OfflineActions.geotag(addToQueue, payload);
        setExistingGeotag({ ...payload });
        Alert.alert(
          "Saved offline",
          "Location will be uploaded when you are back online.",
          [{ text: "OK" }],
          { cancelable: false },
        );
        return;
      }

      const response = await householdApi.geotagHousehold(payload);
      const savedGeotag =
        response?.data?.data ?? response?.data ?? response ?? null;
      setExistingGeotag(savedGeotag);

      // ✅ Update the cached household record with the new geotag
      const cached = await DataCacheService.read<any[]>("households");
      if (cached && Array.isArray(cached)) {
        const updated = cached.map((h) =>
          h.id === householdId ? { ...h, geotag: savedGeotag } : h,
        );
        DataCacheService.write("households", updated).catch(() => {});
      }

      Alert.alert(
        "Success",
        "Household geotagged successfully",
        [{ text: "OK" }],
        { cancelable: false },
      );
    } catch (error: any) {
      console.error("Save geotag error:", error);
      const errors = error.response?.data?.errors;
      let msg = error.response?.data?.message || "Failed to save location";
      if (errors) {
        msg += "\n\n" + Object.values(errors).flat().join("\n");
      }
      Alert.alert("Error", msg);
    } finally {
      setSaving(false);
    }
  };

  // --------------------------------------------
  // HELPERS
  // --------------------------------------------
  const getZoneName = () => {
    if (!householdInfo?.address) return null;
    return (
      householdInfo.address.barangay_zone?.name ??
      householdInfo.address.barangayZone?.name ??
      null
    );
  };

  const getStreet = () => {
    return householdInfo?.address?.street ?? null;
  };

  const hasLocation = !!selectedLocation;
  const canSave = hasLocation && !!householdId && !saving;

  // --------------------------------------------
  // RENDER
  // --------------------------------------------
  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <StatusBar barStyle="light-content" backgroundColor={C.ink} />

      {/* ---------- Header ---------- */}
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <View style={styles.headerTop}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.headerButton}
            activeOpacity={0.7}
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </TouchableOpacity>

          <View style={styles.headerText}>
            <Text style={styles.headerEyebrow}>Pin the exact house</Text>
            <Text style={styles.headerTitle} numberOfLines={1}>
              Geo-tag household
            </Text>
          </View>

          <TouchableOpacity
            onPress={handleCenterMap}
            style={styles.headerButton}
            activeOpacity={0.7}
            accessibilityLabel="Center map on my location"
          >
            <Ionicons name="locate" size={22} color={C.marigold} />
          </TouchableOpacity>
        </View>

        <View style={styles.searchRow}>
          <View style={styles.searchInputWrapper}>
            <Ionicons
              name="search-outline"
              size={18}
              color={C.muted}
              style={styles.searchIcon}
            />
            <TextInput
              placeholder="Search household number (e.g. BB-001)"
              placeholderTextColor={C.muted}
              value={householdNumber}
              onChangeText={handleSearchTextChange}
              style={styles.searchInput}
              autoCapitalize="characters"
              autoCorrect={false}
              onSubmitEditing={handleSearchHousehold}
              returnKeyType="search"
            />
            {householdNumber.length > 0 && (
              <TouchableOpacity
                onPress={handleClearHousehold}
                style={styles.searchClear}
                accessibilityLabel="Clear search"
              >
                <Ionicons name="close-circle" size={18} color={C.muted} />
              </TouchableOpacity>
            )}
          </View>
          <TouchableOpacity
            style={[
              styles.searchButton,
              (loadingHousehold || !householdNumber.trim()) &&
                styles.searchButtonDisabled,
            ]}
            onPress={handleSearchHousehold}
            disabled={loadingHousehold || !householdNumber.trim()}
            activeOpacity={0.85}
            accessibilityLabel="Search household"
          >
            {loadingHousehold ? (
              <ActivityIndicator size="small" color={C.ink} />
            ) : (
              <Ionicons name="arrow-forward" size={20} color={C.ink} />
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* ---------- Map panel (overlaps header) ---------- */}
      <View style={styles.mapPanel}>
        <MapLibreMap
          ref={mapRef}
          style={styles.map}
          mapStyle={OSM_STYLE}
          onPress={handleMapPress}
          attribution={false}
        >
          <Camera
            ref={cameraRef}
            initialViewState={{ center: DEFAULT_CENTER, zoom: 15 }}
          />

          <UserLocation animated accuracy />

          {selectedLocation && (
            <ViewAnnotation
              id="selected-household"
              lngLat={[selectedLocation.longitude, selectedLocation.latitude]}
              draggable
              onDragEnd={handleMarkerDragEnd}
              anchor="bottom"
            >
              <View style={styles.pinWrapper}>
                <View style={styles.pinBubble}>
                  <Ionicons name="home" size={14} color={C.ink} />
                </View>
                <View style={styles.pinTail} />
                <View style={styles.pinShadow} />
              </View>
            </ViewAnnotation>
          )}
        </MapLibreMap>

        {hasLocation && (
          <View style={styles.coordBadge} pointerEvents="none">
            <Ionicons name="pin-outline" size={13} color={C.mint} />
            <Text style={styles.coordBadgeText}>
              {selectedLocation!.latitude.toFixed(5)},{" "}
              {selectedLocation!.longitude.toFixed(5)}
            </Text>
          </View>
        )}

        {loadingLocation && !hasLocation && (
          <View style={styles.mapLoadingOverlay}>
            <ActivityIndicator size="large" color={C.ink} />
            <Text style={styles.mapLoadingText}>Finding your location…</Text>
          </View>
        )}
      </View>

      {/* ---------- Household + save ---------- */}
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 14 }]}>
        {householdInfo ? (
          <View style={styles.householdCard}>
            <View style={styles.householdTop}>
              <View style={styles.householdIcon}>
                <Ionicons name="home-outline" size={22} color={C.ink} />
              </View>
              <View style={styles.householdTextWrap}>
                <Text style={styles.householdNumber}>
                  {householdInfo.household_number}
                </Text>
                <Text style={styles.householdSub} numberOfLines={1}>
                  {[getStreet(), getZoneName()].filter(Boolean).join(" • ") ||
                    "No address"}
                </Text>
              </View>
              <TouchableOpacity
                onPress={handleClearHousehold}
                style={styles.householdClear}
                activeOpacity={0.7}
                accessibilityLabel="Clear household"
              >
                <Ionicons name="close" size={18} color={C.muted} />
              </TouchableOpacity>
            </View>

            {existingGeotag && (
              <View style={styles.geotagBadge}>
                <Ionicons
                  name="checkmark-circle"
                  size={14}
                  color={C.marigoldInk}
                />
                <Text style={styles.geotagBadgeText}>
                  Already geotagged — saving will update
                </Text>
              </View>
            )}
          </View>
        ) : (
          <View style={styles.emptyHousehold}>
            <Ionicons name="home-outline" size={20} color={C.muted} />
            <Text style={styles.emptyHouseholdText}>
              Search a household number above to start
            </Text>
          </View>
        )}

        {/* Save button */}
        <TouchableOpacity
          style={[styles.saveButton, !canSave && styles.saveButtonDisabled]}
          onPress={handleSaveLocation}
          disabled={!canSave}
          activeOpacity={0.88}
        >
          {saving ? (
            <ActivityIndicator size="small" color={C.mint} />
          ) : (
            <>
              <View
                style={[styles.saveIcon, !canSave && styles.saveIconDisabled]}
              >
                <Ionicons
                  name={existingGeotag ? "refresh" : "location"}
                  size={20}
                  color={canSave ? C.ink : C.muted}
                />
              </View>
              <View style={styles.saveTextWrap}>
                <Text
                  style={[
                    styles.saveTitle,
                    !canSave && styles.saveTitleDisabled,
                  ]}
                >
                  {existingGeotag ? "Update geotag" : "Save geotag"}
                </Text>
                <Text
                  style={[styles.saveSub, !canSave && styles.saveSubDisabled]}
                >
                  {!householdId
                    ? "Find a household first"
                    : !hasLocation
                      ? "Tap the map to place a pin"
                      : "Tap the map or drag the pin to adjust"}
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={canSave ? C.mint : C.muted}
              />
            </>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
};

// ============================================
// STYLES
// ============================================

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.paper },

  // Header
  header: {
    backgroundColor: C.ink,
    paddingHorizontal: 16,
    paddingBottom: 52,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  headerTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  headerText: { flex: 1, paddingHorizontal: 12 },
  headerEyebrow: { fontSize: 13, color: C.mint },
  headerTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: -0.3,
    marginTop: 1,
  },
  coordBadge: {
    position: "absolute",
    top: 12,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: "rgba(14,59,51,0.88)",
  },
  coordBadgeText: {
    fontSize: 12,
    color: C.mint,
    fontWeight: "500",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },

  // Map panel
  mapPanel: {
    flex: 1,
    marginHorizontal: 16,
    marginTop: -32,
    borderRadius: 22,
    overflow: "hidden",
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
    elevation: 4,
    shadowColor: C.ink,
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  map: { flex: 1 },
  mapLoadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(242,245,242,0.88)",
  },
  mapLoadingText: {
    marginTop: 12,
    fontSize: 15,
    color: C.muted,
  },

  // Pin
  pinWrapper: { alignItems: "center" },
  pinBubble: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: C.marigold,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 3,
    borderColor: C.ink,
    elevation: 4,
    shadowColor: C.ink,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  pinTail: {
    width: 0,
    height: 0,
    marginTop: -2,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 8,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: C.ink,
  },
  pinShadow: {
    width: 14,
    height: 4,
    borderRadius: 7,
    backgroundColor: "rgba(14,59,51,0.25)",
    marginTop: 2,
  },

  // Bottom section
  bottom: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  householdCard: {
    backgroundColor: C.surface,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: C.line,
  },
  householdTop: { flexDirection: "row", alignItems: "center" },
  householdIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },
  householdTextWrap: { flex: 1 },
  householdNumber: {
    fontSize: 16,
    fontWeight: "700",
    color: C.text,
  },
  householdSub: { fontSize: 13, color: C.muted, marginTop: 2 },
  householdClear: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: C.paper,
    alignItems: "center",
    justifyContent: "center",
  },
  geotagBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    backgroundColor: C.marigold,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginTop: 12,
  },
  geotagBadgeText: {
    fontSize: 12,
    color: C.marigoldInk,
    fontWeight: "600",
  },

  // Search (in header)
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 16,
  },
  searchInputWrapper: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.surface,
    borderRadius: 16,
    paddingHorizontal: 14,
  },
  searchIcon: { marginRight: 8 },
  searchInput: {
    flex: 1,
    height: 48,
    fontSize: 15,
    color: C.text,
  },
  searchClear: { padding: 4 },
  searchButton: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: C.marigold,
    justifyContent: "center",
    alignItems: "center",
  },
  searchButtonDisabled: { backgroundColor: C.mint },

  emptyHousehold: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 14,
    borderRadius: 18,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
  },
  emptyHouseholdText: { fontSize: 14, color: C.muted, flex: 1 },

  // Save button
  saveButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.ink,
    borderRadius: 18,
    padding: 16,
    marginTop: 12,
    minHeight: 80,
  },
  saveButtonDisabled: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
  },
  saveIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  saveIconDisabled: { backgroundColor: C.paper },
  saveTextWrap: { flex: 1, marginLeft: 14 },
  saveTitle: { fontSize: 16, fontWeight: "700", color: "#FFFFFF" },
  saveTitleDisabled: { color: C.muted },
  saveSub: { fontSize: 13, color: C.mint, marginTop: 2 },
  saveSubDisabled: { color: C.muted },
});

export default GeoTagging;

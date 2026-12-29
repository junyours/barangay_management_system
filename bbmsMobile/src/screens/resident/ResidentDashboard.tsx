// src/screens/resident/ResidentDashboard.tsx

import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
  StatusBar,
  ActivityIndicator,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../context/AuthContext";
import residentApi from "../../api/residents";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import NotificationBell from "../../components/common/NotificationBell";

/* ------------------------------------------------------------------ */
/* Design tokens                                                        */
/*  Ink navy + cool paper, with a stamp-red / mango / green signal set  */
/* ------------------------------------------------------------------ */
const C = {
  ink: "#0F2A3D",
  inkSoft: "#1C4260",
  paper: "#E9EEF0",
  pass: "#F7F9F8",
  line: "#C9D3D8",
  text: "#12222E",
  muted: "#5E7280",
  stamp: "#C8372D",
  mango: "#F2B33D",
  green: "#1F7A5A",
};

const SERIF = Platform.select({
  ios: "Georgia",
  android: "serif",
  default: "serif",
}) as string;

const peso = (n: number) =>
  "₱" +
  n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

type Stats = {
  pendingCertificates: number;
  totalPenalties: number;
  notifications: number;
  pendingClearances: number;
  totalCertificates: number;
};

const EMPTY_STATS: Stats = {
  pendingCertificates: 0,
  totalPenalties: 0,
  notifications: 0,
  pendingClearances: 0,
  totalCertificates: 0,
};

const ResidentDashboard: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user, logout } = useAuth();
  const insets = useSafeAreaInsets();

  const [resident, setResident] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [stats, setStats] = useState<Stats>(EMPTY_STATS);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      try {
        const profileRes = await residentApi.getProfile();
        if (profileRes && profileRes.id) {
          setResident(profileRes);
        }
      } catch (profileError: any) {
        console.error("Profile fetch error:", profileError);
        if (user?.resident) {
          setResident(user.resident);
        }
      }

      try {
        const s = await residentApi.getStats();
        setStats({
          pendingCertificates: s.pendingCertificates || 0,
          totalPenalties: s.totalPenalties || 0,
          notifications: s.notifications || 0,
          pendingClearances: s.pendingClearances || 0,
          totalCertificates: s.totalCertificates || 0,
        });
      } catch (statsError: any) {
        console.error("Stats fetch error:", statsError);
        setStats(EMPTY_STATS);
      }
    } catch (error) {
      console.error("Error fetching dashboard data:", error);
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchData();
    setRefreshing(false);
  };

  const handleLogout = () => {
    Alert.alert("Log out", "Are you sure you want to log out?", [
      { text: "Cancel", style: "cancel" },
      { text: "Log out", style: "destructive", onPress: async () => logout() },
    ]);
  };

  const source = resident || user?.resident;
  const firstName: string = source?.first_name || "Resident";
  const lastName: string = source?.last_name || "";
  const initials =
    (firstName.charAt(0) + (lastName.charAt(0) || "")).toUpperCase() || "R";

  const hasPenalty = stats.totalPenalties > 0;
  const totalPending = stats.pendingCertificates + stats.pendingClearances;

  const secondaryActions = [
    {
      id: "status",
      title: "Track requests",
      icon: "time-outline",
      onPress: () => navigation.navigate("RequestStatus"),
    },
    {
      id: "compliance",
      title: "Compliance",
      icon: "checkbox-outline",
      onPress: () => navigation.navigate("Compliance"),
    },
    {
      id: "payment",
      title: "Pay fees",
      icon: "wallet-outline",
      onPress: () => navigation.navigate("Payment"),
    },
  ];

  const timeline: { id: string; icon: any; color: string; title: string; note: string }[] = [];
  if (stats.pendingCertificates > 0) {
    timeline.push({
      id: "pc",
      icon: "hourglass-outline",
      color: C.mango,
      title: `${stats.pendingCertificates} certificate request${stats.pendingCertificates > 1 ? "s" : ""} waiting`,
      note: "Waiting for approval",
    });
  }
  if (stats.pendingClearances > 0) {
    timeline.push({
      id: "cl",
      icon: "document-text-outline",
      color: C.inkSoft,
      title: `${stats.pendingClearances} clearance${stats.pendingClearances > 1 ? "s" : ""} in process`,
      note: "Being processed",
    });
  }
  if (stats.totalCertificates > 0) {
    timeline.push({
      id: "tc",
      icon: "checkmark-done-outline",
      color: C.green,
      title: `${stats.totalCertificates} certificate${stats.totalCertificates > 1 ? "s" : ""} issued to you`,
      note: "Ready in Request status",
    });
  }

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: C.ink }]}>
        <StatusBar barStyle="light-content" backgroundColor={C.ink} />
        <ActivityIndicator size="large" color={C.mango} />
        <Text style={styles.loadingText}>Opening your dashboard</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={C.ink} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={C.mango}
            colors={[C.ink]}
            progressViewOffset={insets.top}
          />
        }
      >
        {/* ---------- Ink header with resident pass ---------- */}
        <View style={[styles.hero, { paddingTop: insets.top + 12 }]}>
          <View style={styles.topBar}>
            <Text style={styles.greeting}>Good to see you, {firstName}</Text>
            <View style={styles.topActions}>
              <NotificationBell color="#fff" size={22} />
              <TouchableOpacity
                onPress={() => navigation.navigate("Profile")}
                style={styles.iconButton}
                accessibilityLabel="Open profile and settings"
              >
                <Ionicons name="settings-outline" size={22} color="#fff" />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleLogout}
                style={styles.iconButton}
                accessibilityLabel="Log out"
              >
                <Ionicons name="log-out-outline" size={22} color="#FF9C94" />
              </TouchableOpacity>
            </View>
          </View>

          {/* The pass */}
          <View style={styles.pass}>
            <View style={styles.passMain}>
              <View style={styles.monogram}>
                <Text style={styles.monogramText}>{initials}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.passKind}>Barangay resident</Text>
                <Text style={styles.passName} numberOfLines={2}>
                  {`${firstName} ${lastName}`.trim()}
                </Text>
              </View>
            </View>

            {/* perforation */}
            <View style={styles.perforation}>
              <View style={[styles.notch, styles.notchLeft]} />
              <View style={styles.dashes} />
              <View style={[styles.notch, styles.notchRight]} />
            </View>

            <View style={styles.passStub}>
              <Tally value={stats.pendingCertificates} label="Requests pending" />
              <View style={styles.stubDivider} />
              <Tally value={stats.pendingClearances} label="Clearances pending" />
              <View style={styles.stubDivider} />
              <Tally value={stats.totalCertificates} label="Certificates issued" />
            </View>
          </View>
        </View>

        {/* ---------- Penalties ledger ---------- */}
        <TouchableOpacity
          activeOpacity={0.85}
          style={styles.ledger}
          onPress={() => navigation.navigate("Payment")}
          accessibilityRole="button"
          accessibilityLabel={`Penalties ${peso(stats.totalPenalties)}. Open payments`}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.ledgerLabel}>Penalties on record</Text>
            <Text style={[styles.ledgerAmount, { color: hasPenalty ? C.stamp : C.green }]}>
              {peso(stats.totalPenalties)}
            </Text>
            <Text style={styles.ledgerHint}>
              {hasPenalty ? "Tap to settle at Payments" : "Nothing owed"}
            </Text>
          </View>
          <View
            style={[
              styles.stamp,
              { borderColor: hasPenalty ? C.stamp : C.green },
            ]}
          >
            <Text
              style={[
                styles.stampText,
                { color: hasPenalty ? C.stamp : C.green },
              ]}
            >
              {hasPenalty ? "Unsettled" : "Cleared"}
            </Text>
          </View>
        </TouchableOpacity>

        {/* ---------- Services ---------- */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>What do you need today?</Text>

          <TouchableOpacity
            activeOpacity={0.9}
            style={styles.primaryAction}
            onPress={() => navigation.navigate("RequestCertificate")}
            accessibilityRole="button"
          >
            <View style={styles.primaryIcon}>
              <Ionicons name="document-text" size={26} color={C.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.primaryTitle}>Request a certificate</Text>
              <Text style={styles.primarySub}>
                Residency, clearance and more
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={22} color={C.ink} />
          </TouchableOpacity>

          <View style={styles.secondaryRow}>
            {secondaryActions.map((a) => (
              <TouchableOpacity
                key={a.id}
                activeOpacity={0.8}
                style={styles.secondaryItem}
                onPress={a.onPress}
                accessibilityRole="button"
              >
                <Ionicons name={a.icon} size={24} color={C.ink} />
                <Text style={styles.secondaryTitle}>{a.title}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* ---------- Status timeline ---------- */}
        <View style={[styles.section, { paddingBottom: insets.bottom + 32 }]}>
          <Text style={styles.sectionTitle}>
            {totalPending > 0 ? "Where things stand" : "Your record"}
          </Text>

          {timeline.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="leaf-outline" size={22} color={C.green} />
              <View style={{ flex: 1 }}>
                <Text style={styles.emptyTitle}>Nothing pending</Text>
                <Text style={styles.emptyNote}>
                  Start a request whenever you need a document.
                </Text>
              </View>
            </View>
          ) : (
            <View>
              {timeline.map((t, i) => (
                <View key={t.id} style={styles.tlRow}>
                  <View style={styles.tlRail}>
                    <View style={[styles.tlDot, { backgroundColor: t.color }]}>
                      <Ionicons name={t.icon} size={13} color="#fff" />
                    </View>
                    {i < timeline.length - 1 && <View style={styles.tlLine} />}
                  </View>
                  <View style={styles.tlBody}>
                    <Text style={styles.tlTitle}>{t.title}</Text>
                    <Text style={styles.tlNote}>{t.note}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
};

const Tally: React.FC<{ value: number; label: string }> = ({ value, label }) => (
  <View style={styles.tally}>
    <Text style={styles.tallyValue}>{value}</Text>
    <Text style={styles.tallyLabel}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.paper },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadingText: { marginTop: 14, fontSize: 15, color: "#B9C8D2" },

  /* hero */
  hero: {
    backgroundColor: C.ink,
    paddingHorizontal: 16,
    paddingBottom: 28,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  greeting: { flex: 1, fontSize: 15, color: "#B9C8D2", paddingRight: 8 },
  topActions: { flexDirection: "row", alignItems: "center", gap: 4 },
  iconButton: { padding: 6 },

  /* pass */
  pass: {
    backgroundColor: C.pass,
    borderRadius: 18,
    overflow: "hidden",
  },
  passMain: {
    flexDirection: "row",
    alignItems: "center",
    padding: 18,
    gap: 14,
  },
  monogram: {
    width: 56,
    height: 56,
    borderRadius: 10,
    backgroundColor: C.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  monogramText: {
    fontFamily: SERIF,
    fontSize: 22,
    fontWeight: "700",
    color: C.mango,
  },
  passKind: { fontSize: 12, color: C.muted, marginBottom: 2 },
  passName: {
    fontFamily: SERIF,
    fontSize: 24,
    lineHeight: 29,
    fontWeight: "700",
    color: C.text,
  },
  perforation: {
    height: 16,
    justifyContent: "center",
  },
  dashes: {
    marginHorizontal: 14,
    borderTopWidth: 1.5,
    borderStyle: "dashed",
    borderColor: C.line,
  },
  notch: {
    position: "absolute",
    top: 0,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: C.ink,
  },
  notchLeft: { left: -8 },
  notchRight: { right: -8 },
  passStub: {
    flexDirection: "row",
    paddingVertical: 14,
    paddingHorizontal: 8,
  },
  stubDivider: { width: 1, backgroundColor: C.line, marginVertical: 4 },
  tally: { flex: 1, alignItems: "center", paddingHorizontal: 4 },
  tallyValue: {
    fontFamily: SERIF,
    fontSize: 26,
    fontWeight: "700",
    color: C.text,
  },
  tallyLabel: {
    fontSize: 11,
    color: C.muted,
    textAlign: "center",
    marginTop: 2,
  },

  /* ledger */
  ledger: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginTop: 18,
    paddingVertical: 16,
    paddingLeft: 18,
    paddingRight: 14,
    backgroundColor: C.pass,
    borderRadius: 14,
    borderLeftWidth: 5,
    borderLeftColor: C.mango,
  },
  ledgerLabel: { fontSize: 12, color: C.muted },
  ledgerAmount: {
    fontFamily: SERIF,
    fontSize: 30,
    fontWeight: "700",
    marginTop: 2,
  },
  ledgerHint: { fontSize: 12, color: C.muted, marginTop: 2 },
  stamp: {
    borderWidth: 2,
    borderRadius: 6,
    paddingVertical: 5,
    paddingHorizontal: 10,
    transform: [{ rotate: "-8deg" }],
  },
  stampText: { fontSize: 14, fontWeight: "800", letterSpacing: 0.5 },

  /* sections */
  section: { paddingHorizontal: 16, paddingTop: 26 },
  sectionTitle: {
    fontFamily: SERIF,
    fontSize: 20,
    fontWeight: "700",
    color: C.text,
    marginBottom: 14,
  },

  /* actions */
  primaryAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: C.mango,
    borderRadius: 16,
    padding: 16,
  },
  primaryIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: "rgba(15,42,61,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  primaryTitle: { fontSize: 17, fontWeight: "700", color: C.ink },
  primarySub: { fontSize: 13, color: C.ink, opacity: 0.75, marginTop: 1 },
  secondaryRow: { flexDirection: "row", gap: 10, marginTop: 10 },
  secondaryItem: {
    flex: 1,
    minHeight: 84,
    justifyContent: "space-between",
    padding: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: C.line,
  },
  secondaryTitle: { fontSize: 13, fontWeight: "600", color: C.text },

  /* timeline */
  tlRow: { flexDirection: "row" },
  tlRail: { width: 28, alignItems: "center" },
  tlDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  tlLine: { flex: 1, width: 2, backgroundColor: C.line, marginVertical: 2 },
  tlBody: { flex: 1, paddingLeft: 12, paddingBottom: 20 },
  tlTitle: { fontSize: 15, fontWeight: "600", color: C.text },
  tlNote: { fontSize: 13, color: C.muted, marginTop: 2 },
  emptyBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: C.line,
  },
  emptyTitle: { fontSize: 15, fontWeight: "600", color: C.text },
  emptyNote: { fontSize: 13, color: C.muted, marginTop: 2 },
});

export default ResidentDashboard;
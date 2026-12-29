// src/screens/bhw/RecordDetail.tsx

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Share,
  StatusBar,
  Platform,
  Linking,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import api from "../../api/client";
import { OfflineData } from "../../services/OfflineData";

// ============================================
// DESIGN TOKENS (same as BHWDashboard)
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
  danger: "#C0392B",
  dangerSoft: "#FBE9E5",
  info: "#3F6C9C",
  infoSoft: "#E4EDF6",
};

const SERIF = Platform.select({
  ios: "Georgia",
  android: "serif",
  default: "serif",
}) as string;

interface RecordDetailProps {
  navigation: any;
  route: {
    params: {
      recordId: number;
    };
  };
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
const isPresent = (v: any) => v !== null && v !== undefined && v !== "";

const capitalize = (s: string) =>
  s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

const formatDate = (iso?: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-PH", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
};

const formatShortDate = (iso?: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

const relativeDay = (iso?: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  const now = new Date();
  const startOf = (x: Date) =>
    new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(d)) / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;
  if (days < 365) return `${Math.floor(days / 30)} mo ago`;
  return `${Math.floor(days / 365)} yr ago`;
};

const getInitials = (name: string) => {
  if (!name) return "R";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

/* ------------------------------------------------------------------ */
/* Small building blocks                                               */
/* ------------------------------------------------------------------ */
const Section: React.FC<{
  title: string;
  icon?: any;
  children: React.ReactNode;
  action?: React.ReactNode;
}> = ({ title, icon, children, action }) => (
  <View style={styles.section}>
    <View style={styles.sectionHeader}>
      <View style={styles.sectionTitleRow}>
        {icon && (
          <View style={styles.sectionIcon}>
            <Ionicons name={icon} size={16} color={C.ink} />
          </View>
        )}
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {action}
    </View>
    {children}
  </View>
);

const DetailRow: React.FC<{
  label: string;
  value?: string | null;
  last?: boolean;
}> = ({ label, value, last }) => (
  <View style={[styles.detailRow, last && { borderBottomWidth: 0 }]}>
    <Text style={styles.detailLabel}>{label}</Text>
    <Text
      style={[
        styles.detailValue,
        !isPresent(value) && styles.detailValueMissing,
      ]}
      numberOfLines={2}
    >
      {isPresent(value) ? value : "Not recorded"}
    </Text>
  </View>
);

const VitalCell: React.FC<{
  icon: any;
  label: string;
  value: string;
  tone?: "default" | "warn" | "danger" | "good";
}> = ({ icon, label, value, tone = "default" }) => {
  const bg = {
    default: C.surface,
    warn: "#FDF5E1",
    danger: C.dangerSoft,
    good: "#E3F3EB",
  }[tone];
  const fg = {
    default: C.ink,
    warn: C.marigoldInk,
    danger: C.danger,
    good: C.inkSoft,
  }[tone];
  return (
    <View style={[styles.vitalCell, { backgroundColor: bg }]}>
      <Ionicons name={icon} size={18} color={fg} />
      <Text style={[styles.vitalValue, { color: fg }]} numberOfLines={1}>
        {value}
      </Text>
      <Text style={[styles.vitalLabel, { color: fg, opacity: 0.75 }]}>
        {label}
      </Text>
    </View>
  );
};

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */
const RecordDetail: React.FC<RecordDetailProps> = ({ navigation, route }) => {
  const { recordId } = route.params;
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [record, setRecord] = useState<any>(null);

  const fetchRecord = useCallback(async () => {
    setLoading(true);
    try {
      const data = await OfflineData.getHealthRecord(recordId);
      if (!data) throw new Error("Record not available");
      setRecord(data);
    } catch (error: any) {
      console.error("Error fetching record:", error);
      Alert.alert(
        "Couldn't load record",
        "Check your connection and try again.",
      );
    } finally {
      setLoading(false);
    }
  }, [recordId]);

  useEffect(() => {
    fetchRecord();
  }, [fetchRecord]);

  /* ---------------------------------------------------------------- */
  /* Derived                                                           */
  /* ---------------------------------------------------------------- */
  const name = record?.resident_name || "Unknown resident";
  const initial = getInitials(name);

  const pregnant = !!record?.pregnancy_status;
  const breastfeeding = !!record?.breastfeeding;
  const nutrition: string | null = record?.nutrition_status || null;
  const nutritionNormal = nutrition?.toLowerCase() === "normal";
  const hasHealth = pregnant || breastfeeding || !!nutrition;

  const vitals = useMemo(() => {
    if (!record) return [];
    const v: { icon: any; label: string; value: string; tone?: any }[] = [];
    if (isPresent(record.blood_pressure))
      v.push({
        icon: "pulse-outline",
        label: "Blood pressure",
        value: String(record.blood_pressure),
      });
    if (isPresent(record.weight))
      v.push({
        icon: "fitness-outline",
        label: "Weight",
        value: `${record.weight} kg`,
      });
    if (isPresent(record.height))
      v.push({
        icon: "resize-outline",
        label: "Height",
        value: `${record.height} cm`,
      });
    if (isPresent(record.heart_rate))
      v.push({
        icon: "heart-outline",
        label: "Heart rate",
        value: `${record.heart_rate} bpm`,
      });
    if (isPresent(record.temperature))
      v.push({
        icon: "thermometer-outline",
        label: "Temperature",
        value: `${record.temperature}°C`,
      });
    if (isPresent(record.bmi))
      v.push({
        icon: "stats-chart-outline",
        label: "BMI",
        value: String(record.bmi),
      });
    return v;
  }, [record]);

  const checkups: any[] = Array.isArray(record?.checkups)
    ? record.checkups
    : [];

  const householdMembers: any[] = Array.isArray(record?.household_members)
    ? record.household_members
    : Array.isArray(record?.household?.residents)
      ? record.household.residents
      : [];

  const handleShare = async () => {
    if (!record) return;
    try {
      const lines = [
        "RESIDENT RECORD",
        "════════════════════════════════════════",
        `Name: ${name}`,
        `Household: ${record.household_number || "N/A"}`,
        `Zone: ${record.zone || "N/A"}`,
        `Gender: ${capitalize(record.gender) || "N/A"}`,
        `Age: ${isPresent(record.age) ? record.age : "N/A"}`,
        record.birth_date
          ? `Birth date: ${formatDate(record.birth_date)}`
          : null,
        "",
        "HEALTH",
        "────────────────────────────────────────",
        record.pregnancy_status
          ? `Pregnancy: ${record.pregnancy_status}`
          : null,
        record.breastfeeding ? "Breastfeeding: Yes" : null,
        record.nutrition_status
          ? `Nutrition: ${record.nutrition_status}`
          : null,
        isPresent(record.blood_pressure)
          ? `BP: ${record.blood_pressure}`
          : null,
        isPresent(record.weight) ? `Weight: ${record.weight} kg` : null,
        isPresent(record.last_checkup)
          ? `Last checkup: ${formatShortDate(record.last_checkup)}`
          : null,
      ]
        .filter((x) => x !== null)
        .join("\n");

      await Share.share({
        message: lines,
        title: `Record - ${name}`,
      });
    } catch (error) {
      console.error("Share error:", error);
    }
  };

  const handleCall = () => {
    const phone = record?.phone_number;
    if (!phone) return;
    Linking.openURL(`tel:${phone}`).catch(() =>
      Alert.alert("Error", "Could not open dialer"),
    );
  };

  /* ---------------------------------------------------------------- */
  /* Loading                                                           */
  /* ---------------------------------------------------------------- */
  if (loading) {
    return (
      <View style={[styles.centerScreen, { paddingTop: insets.top }]}>
        <StatusBar barStyle="dark-content" backgroundColor={C.paper} />
        <ActivityIndicator size="large" color={C.ink} />
        <Text style={styles.centerText}>Loading record</Text>
      </View>
    );
  }

  /* ---------------------------------------------------------------- */
  /* Not found                                                         */
  /* ---------------------------------------------------------------- */
  if (!record) {
    return (
      <View style={[styles.centerScreen, { paddingTop: insets.top }]}>
        <StatusBar barStyle="dark-content" backgroundColor={C.paper} />
        <View style={styles.emptyIcon}>
          <Ionicons name="document-text-outline" size={30} color={C.inkSoft} />
        </View>
        <Text style={styles.emptyTitle}>Record not found</Text>
        <Text style={styles.emptySub}>
          It may have been removed, or it didn't load.
        </Text>
        <View style={styles.emptyActions}>
          <TouchableOpacity
            activeOpacity={0.88}
            style={styles.emptyPrimary}
            onPress={fetchRecord}
          >
            <Text style={styles.emptyPrimaryText}>Try again</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.85}
            style={styles.emptySecondary}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.emptySecondaryText}>Go back</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  /* ---------------------------------------------------------------- */
  /* Header pill details                                               */
  /* ---------------------------------------------------------------- */
  const headerPills: { icon: any; text: string }[] = [];
  if (record.household_number)
    headerPills.push({
      icon: "home-outline",
      text: `Household ${record.household_number}`,
    });
  if (record.zone)
    headerPills.push({ icon: "location-outline", text: record.zone });

  const primaryDetails: { label: string; value: string | null }[] = [
    { label: "Gender", value: capitalize(record.gender) || null },
    { label: "Birth date", value: formatDate(record.birth_date) },
    { label: "Civil status", value: record.civil_status || null },
    { label: "Citizenship", value: record.citizenship || null },
    { label: "Contact", value: record.phone_number || null },
    { label: "Occupation", value: record.occupation || null },
  ];

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={C.ink} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* ---------- Header ---------- */}
        <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
          <View style={styles.headerTop}>
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.roundButton}
              accessibilityLabel="Go back"
            >
              <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
            </TouchableOpacity>
            <Text style={styles.headerLabel}>Health record</Text>
            <TouchableOpacity
              onPress={handleShare}
              style={styles.roundButton}
              accessibilityLabel="Share record"
            >
              <Ionicons name="share-outline" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <View style={styles.identity}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initial}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name} numberOfLines={2}>
                {name}
              </Text>
              <View style={styles.pillRow}>
                {headerPills.map((p, i) => (
                  <View key={i} style={styles.pill}>
                    <Ionicons name={p.icon} size={12} color={C.mint} />
                    <Text style={styles.pillText} numberOfLines={1}>
                      {p.text}
                    </Text>
                  </View>
                ))}
                {headerPills.length === 0 && (
                  <View style={styles.pill}>
                    <Ionicons name="home-outline" size={12} color={C.mint} />
                    <Text style={styles.pillText}>No household</Text>
                  </View>
                )}
              </View>
            </View>
          </View>
        </View>

        {/* ---------- Age panel ---------- */}
        <View style={styles.panel}>
          <Text style={styles.panelLabel}>Age</Text>
          <View style={styles.ageRow}>
            <Text style={styles.ageNumber}>
              {isPresent(record.age) ? record.age : "N/A"}
            </Text>
            {isPresent(record.age) && (
              <Text style={styles.ageUnit}>years old</Text>
            )}
          </View>

          <View style={styles.details}>
            {primaryDetails.map((d, i) => (
              <View
                key={d.label}
                style={[
                  styles.detailRow,
                  i === primaryDetails.length - 1 && { borderBottomWidth: 0 },
                ]}
              >
                <Text style={styles.detailLabel}>{d.label}</Text>
                <Text
                  style={[
                    styles.detailValue,
                    !isPresent(d.value) && styles.detailValueMissing,
                  ]}
                  numberOfLines={1}
                >
                  {isPresent(d.value) ? d.value : "N/A"}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* ---------- Quick actions ---------- */}
        <View style={styles.actionRow}>
          <TouchableOpacity
            activeOpacity={0.85}
            style={styles.quickAction}
            onPress={handleShare}
          >
            <Ionicons name="share-outline" size={18} color={C.ink} />
            <Text style={styles.quickActionText}>Share</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.85}
            style={[
              styles.quickAction,
              !record.phone_number && styles.quickActionDisabled,
            ]}
            onPress={handleCall}
            disabled={!record.phone_number}
          >
            <Ionicons name="call-outline" size={18} color={C.ink} />
            <Text style={styles.quickActionText}>Call</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.85}
            style={styles.quickAction}
            onPress={fetchRecord}
          >
            <Ionicons name="refresh-outline" size={18} color={C.ink} />
            <Text style={styles.quickActionText}>Refresh</Text>
          </TouchableOpacity>
        </View>

        {/* ---------- Vitals ---------- */}
        {vitals.length > 0 && (
          <Section title="Vitals" icon="pulse-outline">
            <View style={styles.vitalsGrid}>
              {vitals.map((v, i) => (
                <VitalCell
                  key={i}
                  icon={v.icon}
                  label={v.label}
                  value={v.value}
                  tone={v.tone}
                />
              ))}
            </View>
          </Section>
        )}

        {/* ---------- Health status ---------- */}
        <Section title="Health status" icon="medkit-outline">
          {!hasHealth ? (
            <View style={styles.emptyCard}>
              <Ionicons name="medkit-outline" size={30} color={C.muted} />
              <Text style={styles.emptyCardTitle}>Nothing flagged</Text>
              <Text style={styles.emptyCardSub}>
                No pregnancy, breastfeeding or nutrition status on this record.
              </Text>
            </View>
          ) : (
            <>
              {pregnant && (
                <View style={[styles.tile, styles.tileGold]}>
                  <View style={[styles.tileIcon, styles.tileIconGold]}>
                    <Ionicons name="heart" size={22} color={C.marigoldInk} />
                  </View>
                  <View style={styles.tileText}>
                    <Text style={[styles.tileTitle, { color: C.marigoldInk }]}>
                      Pregnancy
                    </Text>
                    <Text style={[styles.tileSub, { color: C.marigoldInk }]}>
                      {capitalize(String(record.pregnancy_status))}
                    </Text>
                  </View>
                </View>
              )}

              {breastfeeding && (
                <View style={[styles.tile, styles.tileInk]}>
                  <View style={[styles.tileIcon, styles.tileIconMint]}>
                    <Ionicons name="water-outline" size={22} color={C.ink} />
                  </View>
                  <View style={styles.tileText}>
                    <Text style={[styles.tileTitle, { color: "#FFFFFF" }]}>
                      Breastfeeding
                    </Text>
                    <Text style={[styles.tileSub, { color: C.mint }]}>
                      Currently breastfeeding
                    </Text>
                  </View>
                </View>
              )}

              {nutrition && (
                <View
                  style={[
                    styles.tile,
                    nutritionNormal ? styles.tileMint : styles.tileGold,
                  ]}
                >
                  <View
                    style={[
                      styles.tileIcon,
                      nutritionNormal
                        ? styles.tileIconInk
                        : styles.tileIconGold,
                    ]}
                  >
                    <Ionicons
                      name={
                        nutritionNormal
                          ? "checkmark-circle-outline"
                          : "alert-circle-outline"
                      }
                      size={22}
                      color={nutritionNormal ? C.mint : C.marigoldInk}
                    />
                  </View>
                  <View style={styles.tileText}>
                    <Text
                      style={[
                        styles.tileTitle,
                        { color: nutritionNormal ? C.ink : C.marigoldInk },
                      ]}
                    >
                      Nutrition
                    </Text>
                    <Text
                      style={[
                        styles.tileSub,
                        { color: nutritionNormal ? C.inkSoft : C.marigoldInk },
                      ]}
                    >
                      {capitalize(nutrition)}
                    </Text>
                  </View>
                </View>
              )}
            </>
          )}
        </Section>

        {/* ---------- Last checkup ---------- */}
        {isPresent(record.last_checkup) && (
          <Section title="Last checkup" icon="calendar-outline">
            <View style={styles.checkupCard}>
              <View style={styles.checkupIcon}>
                <Ionicons name="time-outline" size={22} color={C.ink} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.checkupDate}>
                  {formatDate(record.last_checkup)}
                </Text>
                <Text style={styles.checkupRelative}>
                  {relativeDay(record.last_checkup) || ""}
                </Text>
              </View>
            </View>
          </Section>
        )}

        {/* ---------- Checkup history ---------- */}
        {checkups.length > 0 && (
          <Section
            title="Checkup history"
            icon="list-outline"
            action={
              <Text style={styles.sectionAction}>
                {checkups.length} {checkups.length === 1 ? "entry" : "entries"}
              </Text>
            }
          >
            {checkups
              .slice()
              .sort((a, b) => {
                const da = new Date(a.checkup_date || a.date || 0).getTime();
                const db = new Date(b.checkup_date || b.date || 0).getTime();
                return db - da;
              })
              .slice(0, 5)
              .map((c: any, i: number) => {
                const date = c.checkup_date || c.date;
                const type = c.checkup_type || c.type || "Checkup";
                const notes = c.notes || c.assessment || c.diagnosis || null;
                return (
                  <View
                    key={c.id ?? i}
                    style={[
                      styles.checkupRow,
                      i === Math.min(checkups.length, 5) - 1 && {
                        borderBottomWidth: 0,
                      },
                    ]}
                  >
                    <View style={styles.checkupRowDot} />
                    <View style={{ flex: 1 }}>
                      <View style={styles.checkupRowTop}>
                        <Text style={styles.checkupRowType}>
                          {capitalize(type)}
                        </Text>
                        <Text style={styles.checkupRowDate}>
                          {formatShortDate(date) || ""}
                        </Text>
                      </View>
                      {!!notes && (
                        <Text style={styles.checkupRowNotes} numberOfLines={2}>
                          {notes}
                        </Text>
                      )}
                    </View>
                  </View>
                );
              })}
          </Section>
        )}

        {/* ---------- Household members ---------- */}
        {householdMembers.length > 0 && (
          <Section
            title="Household members"
            icon="people-outline"
            action={
              <Text style={styles.sectionAction}>
                {householdMembers.length}
              </Text>
            }
          >
            {householdMembers.slice(0, 8).map((m: any, i: number) => {
              const mName =
                m.full_name ||
                `${m.first_name || ""} ${m.last_name || ""}`.trim() ||
                "Unnamed";
              const isSelf = m.id === record.resident_id || m.id === recordId;
              const rel =
                m.pivot?.relationship_to_household ||
                m.relationship_to_household ||
                null;
              return (
                <View
                  key={m.id ?? i}
                  style={[
                    styles.memberRow,
                    i === Math.min(householdMembers.length, 8) - 1 && {
                      borderBottomWidth: 0,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.memberAvatar,
                      isSelf && styles.memberAvatarSelf,
                    ]}
                  >
                    <Text
                      style={[
                        styles.memberAvatarText,
                        isSelf && styles.memberAvatarTextSelf,
                      ]}
                    >
                      {getInitials(mName)}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.memberName} numberOfLines={1}>
                      {mName}
                      {isSelf ? " · this resident" : ""}
                    </Text>
                    {!!rel && (
                      <Text style={styles.memberRel} numberOfLines={1}>
                        {rel}
                      </Text>
                    )}
                  </View>
                  {m.pivot?.is_primary && (
                    <View style={styles.headTag}>
                      <Text style={styles.headTagText}>HEAD</Text>
                    </View>
                  )}
                </View>
              );
            })}
          </Section>
        )}

        {/* ---------- Footer actions ---------- */}
        <View
          style={[styles.footerActions, { paddingBottom: insets.bottom + 12 }]}
        >
          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={() => navigation.goBack()}
            activeOpacity={0.85}
          >
            <Ionicons name="arrow-back" size={18} color={C.ink} />
            <Text style={styles.secondaryButtonText}>Back to records</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
};

/* ------------------------------------------------------------------ */
/* Styles                                                              */
/* ------------------------------------------------------------------ */
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.paper },
  scrollContent: { paddingBottom: 32 },

  /* Center states */
  centerScreen: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: C.paper,
    paddingHorizontal: 32,
  },
  centerText: { marginTop: 12, fontSize: 15, color: C.muted },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: C.text,
    marginTop: 16,
    letterSpacing: -0.3,
  },
  emptySub: {
    fontSize: 14,
    color: C.muted,
    textAlign: "center",
    marginTop: 4,
  },
  emptyActions: { flexDirection: "row", gap: 10, marginTop: 20 },
  emptyPrimary: {
    height: 48,
    paddingHorizontal: 22,
    borderRadius: 14,
    backgroundColor: C.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyPrimaryText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  emptySecondary: {
    height: 48,
    paddingHorizontal: 22,
    borderRadius: 14,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
    alignItems: "center",
    justifyContent: "center",
  },
  emptySecondaryText: { color: C.ink, fontSize: 15, fontWeight: "700" },

  /* Header */
  header: {
    backgroundColor: C.ink,
    paddingHorizontal: 20,
    paddingBottom: 72,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  headerTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerLabel: { fontSize: 14, fontWeight: "600", color: C.mint },
  roundButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  identity: { flexDirection: "row", alignItems: "center", marginTop: 22 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },
  avatarText: { fontSize: 23, fontWeight: "800", color: C.ink },
  name: {
    fontSize: 24,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: -0.6,
  },
  pillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 8,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  pillText: { fontSize: 12, color: C.mint, fontWeight: "500" },

  /* Age panel */
  panel: {
    marginHorizontal: 16,
    marginTop: -44,
    backgroundColor: C.surface,
    borderRadius: 22,
    padding: 20,
    elevation: 4,
    shadowColor: C.ink,
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  panelLabel: { fontSize: 14, color: C.muted, fontWeight: "500" },
  ageRow: {
    flexDirection: "row",
    alignItems: "baseline",
    marginTop: 4,
    marginBottom: 14,
  },
  ageNumber: {
    fontSize: 46,
    fontWeight: "800",
    color: C.ink,
    letterSpacing: -1.5,
  },
  ageUnit: { fontSize: 18, color: C.muted, marginLeft: 8, fontWeight: "500" },
  details: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 4 },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.line,
  },
  detailLabel: { fontSize: 14, color: C.muted },
  detailValue: {
    fontSize: 15,
    fontWeight: "600",
    color: C.text,
    flex: 1,
    textAlign: "right",
    marginLeft: 16,
  },
  detailValueMissing: {
    color: C.muted,
    fontWeight: "400",
    fontStyle: "italic",
  },

  /* Quick actions */
  actionRow: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 16,
    marginTop: 20,
  },
  quickAction: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 46,
    borderRadius: 14,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
  },
  quickActionDisabled: { opacity: 0.45 },
  quickActionText: { fontSize: 13, fontWeight: "600", color: C.ink },

  /* Sections */
  section: { paddingHorizontal: 16, paddingTop: 26 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  sectionIcon: {
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionTitle: {
    fontFamily: SERIF,
    fontSize: 18,
    fontWeight: "700",
    color: C.text,
    letterSpacing: -0.3,
  },
  sectionAction: { fontSize: 13, color: C.muted, fontWeight: "600" },

  /* Vitals */
  vitalsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  vitalCell: {
    flexGrow: 1,
    flexBasis: "30%",
    minWidth: 96,
    borderRadius: 16,
    padding: 14,
    alignItems: "flex-start",
    gap: 4,
  },
  vitalValue: { fontSize: 18, fontWeight: "800", letterSpacing: -0.3 },
  vitalLabel: { fontSize: 11, fontWeight: "600" },

  /* Tiles */
  tile: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
  },
  tileGold: { backgroundColor: C.marigold },
  tileMint: { backgroundColor: C.mint },
  tileInk: { backgroundColor: C.ink },
  tileIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  tileIconGold: { backgroundColor: "rgba(74,51,0,0.12)" },
  tileIconMint: { backgroundColor: C.mint },
  tileIconInk: { backgroundColor: C.ink },
  tileText: { flex: 1, marginLeft: 14 },
  tileTitle: { fontSize: 16, fontWeight: "700" },
  tileSub: { fontSize: 13, marginTop: 2, opacity: 0.85 },

  emptyCard: {
    alignItems: "center",
    paddingVertical: 28,
    paddingHorizontal: 24,
    backgroundColor: C.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.line,
  },
  emptyCardTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: C.text,
    marginTop: 10,
  },
  emptyCardSub: {
    fontSize: 13,
    color: C.muted,
    marginTop: 4,
    textAlign: "center",
  },

  /* Last checkup */
  checkupCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.line,
    padding: 16,
  },
  checkupIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },
  checkupDate: { fontSize: 16, fontWeight: "700", color: C.text },
  checkupRelative: { fontSize: 13, color: C.muted, marginTop: 2 },

  /* Checkup history */
  checkupRow: {
    flexDirection: "row",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.line,
    gap: 12,
  },
  checkupRowDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 6,
    backgroundColor: C.ink,
  },
  checkupRowTop: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 8,
  },
  checkupRowType: { fontSize: 14, fontWeight: "600", color: C.text, flex: 1 },
  checkupRowDate: { fontSize: 12, color: C.muted },
  checkupRowNotes: {
    fontSize: 13,
    color: C.muted,
    marginTop: 3,
    lineHeight: 18,
  },

  /* Household members */
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: C.line,
    gap: 12,
  },
  memberAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  memberAvatarSelf: { backgroundColor: C.marigold },
  memberAvatarText: { fontSize: 13, fontWeight: "800", color: C.ink },
  memberAvatarTextSelf: { color: C.marigoldInk },
  memberName: { fontSize: 14, fontWeight: "600", color: C.text },
  memberRel: { fontSize: 12, color: C.muted, marginTop: 2 },
  headTag: {
    backgroundColor: C.marigold,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  headTagText: { fontSize: 10, fontWeight: "800", color: C.marigoldInk },

  /* Footer */
  footerActions: {
    paddingHorizontal: 16,
    paddingTop: 26,
    marginTop: 8,
  },
  secondaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 50,
    borderRadius: 14,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
  },
  secondaryButtonText: { fontSize: 15, fontWeight: "700", color: C.ink },
});

export default RecordDetail;

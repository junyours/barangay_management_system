// src/screens/shared/StaffProfileScreen.tsx
//
// Shared profile screen for BHW and Zone Leader.
// Both are staff accounts: an `account` + a linked `resident` record.
// The primary role name is passed in so the header reflects the correct
// label, but the layout is identical for both.

import React, { useState, useCallback, useEffect } from "react";
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    RefreshControl,
    Alert,
    ActivityIndicator,
    Share,
    Modal,
    TextInput,
    KeyboardAvoidingView,
    StatusBar,
    Switch,
    Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useAuth } from "../../context/AuthContext";
import residentApi from "../../api/residents";
import BiometricService from "../../services/BiometricService";

/* ------------------------------------------------------------------ */
/* Design tokens (shared with BHWDashboard + ZoneLeaderDashboard)       */
/* ------------------------------------------------------------------ */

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
    danger: "#D64545",
};

const CIVIL_STATUSES = ["Single", "Married", "Widow", "Legally Separated"];

const MONTHS = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const formatDate = (iso?: string | null) => {
    if (!iso) return "N/A";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "N/A";
    return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
};

const formatCurrency = (amount: number | string | null | undefined): string => {
    if (amount === null || amount === undefined || amount === "") return "Not provided";
    const num = typeof amount === "string" ? parseFloat(amount) : amount;
    if (isNaN(num)) return "Not provided";
    return "₱" + num.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
};

/* ------------------------------------------------------------------ */
/* Props                                                               */
/* ------------------------------------------------------------------ */

interface StaffProfileScreenProps {
    navigation: any;
    /** "Barangay Health Worker" | "Zone Leader" */
    roleLabel: string;
    /** Short description shown under the avatar */
    roleSubtitle?: string;
}

/* ------------------------------------------------------------------ */
/* Small building blocks                                               */
/* ------------------------------------------------------------------ */

const Row: React.FC<{ label: string; value?: string | null; last?: boolean }> = ({
    label,
    value,
    last,
}) => (
    <View style={[styles.row, last && { borderBottomWidth: 0 }]}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowValue} numberOfLines={2}>
            {value || "N/A"}
        </Text>
    </View>
);

const Section: React.FC<{
    id: string;
    title: string;
    icon: any;
    open: boolean;
    onToggle: (id: string) => void;
    children: React.ReactNode;
}> = ({ id, title, icon, open, onToggle, children }) => (
    <View style={styles.section}>
        <TouchableOpacity
            style={styles.sectionHead}
            onPress={() => onToggle(id)}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            accessibilityLabel={title}
        >
            <View style={styles.sectionIcon}>
                <Ionicons name={icon} size={19} color={C.ink} />
            </View>
            <Text style={styles.sectionTitle}>{title}</Text>
            <Ionicons
                name={open ? "chevron-up" : "chevron-down"}
                size={20}
                color={C.muted}
            />
        </TouchableOpacity>
        {open && <View style={styles.sectionBody}>{children}</View>}
    </View>
);

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */

const StaffProfileScreen: React.FC<StaffProfileScreenProps> = ({
    navigation,
    roleLabel,
    roleSubtitle,
}) => {
    const { user, logout, isBiometricEnabled, setBiometricEnabled } = useAuth();
    const insets = useSafeAreaInsets();

    const [profile, setProfile] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [expandedSection, setExpandedSection] = useState<string | null>(
        "personal",
    );

    // Edit sheet state
    const [showEditModal, setShowEditModal] = useState(false);
    const [saving, setSaving] = useState(false);
    const [editForm, setEditForm] = useState({
        phone_number: "",
        occupation: "",
        education_attainment: "",
        civil_status: "Single",
        place_of_birth: "",
    });

    // Biometric state
    const [biometricAvailable, setBiometricAvailable] = useState(false);
    const [biometricLabel, setBiometricLabel] = useState("Biometric unlock");
    const [togglingBiometric, setTogglingBiometric] = useState(false);

    /* ------------------------------------------------------------ */
    /* Mount: detect biometric capability                             */
    /* ------------------------------------------------------------ */
    useEffect(() => {
        (async () => {
            const available = await BiometricService.isAvailable();
            const label = await BiometricService.getLabel();
            setBiometricAvailable(available);
            setBiometricLabel(label);
        })();
    }, []);

    /* ------------------------------------------------------------ */
    /* Fetch profile                                                  */
    /* ------------------------------------------------------------ */
    const fetchProfile = useCallback(async () => {
        try {
            const response = await residentApi.getProfile();

            let profileData: any = null;
            if (response && response.data) {
                profileData = response.data;
            } else if (response) {
                profileData = response;
            }

            if (profileData) {
                setProfile(profileData);
                setEditForm({
                    phone_number: profileData.phone_number || "",
                    occupation: profileData.occupation || "",
                    education_attainment: profileData.education_attainment || "",
                    civil_status: profileData.civil_status || "Single",
                    place_of_birth: profileData.place_of_birth || "",
                });
            }
        } catch (error: any) {
            // A BHW/ZoneLeader without a linked resident gets a 404 here.
            // Fall back to whatever the auth payload already has on `user.resident`.
            if (user?.resident) {
                setProfile(user.resident);
                setEditForm({
                    phone_number: user.resident.phone_number || "",
                    occupation: user.resident.occupation || "",
                    education_attainment: user.resident.education_attainment || "",
                    civil_status: user.resident.civil_status || "Single",
                    place_of_birth: user.resident.place_of_birth || "",
                });
            } else {
                console.error("Error fetching staff profile:", error);
            }
        } finally {
            setLoading(false);
        }
    }, [user?.resident]);

    useFocusEffect(
        useCallback(() => {
            fetchProfile();
        }, [fetchProfile]),
    );

    const onRefresh = async () => {
        setRefreshing(true);
        await fetchProfile();
        setRefreshing(false);
    };

    const toggleSection = (section: string) => {
        setExpandedSection((current) => (current === section ? null : section));
    };

    /* ------------------------------------------------------------ */
    /* Save edits                                                     */
    /* ------------------------------------------------------------ */
    const handleSaveProfile = async () => {
        setSaving(true);
        try {
            await residentApi.updateProfile({
                phone_number: editForm.phone_number,
                occupation: editForm.occupation,
                education_attainment: editForm.education_attainment,
                civil_status: editForm.civil_status,
                place_of_birth: editForm.place_of_birth,
            });

            Alert.alert("Saved", "Your details were updated.");
            setShowEditModal(false);
            await fetchProfile();
        } catch (error: any) {
            console.error("Update staff profile error:", error);
            Alert.alert(
                "Error",
                error.response?.data?.message || "Failed to update your details",
            );
        } finally {
            setSaving(false);
        }
    };

    /* ------------------------------------------------------------ */
    /* Biometric toggle                                               */
    /* ------------------------------------------------------------ */
    const handleToggleBiometric = async () => {
        setTogglingBiometric(true);
        try {
            await setBiometricEnabled(!isBiometricEnabled);
            Alert.alert(
                "Saved",
                !isBiometricEnabled
                    ? `${biometricLabel} unlock is now on.`
                    : `${biometricLabel} unlock is now off.`,
            );
        } catch (err: any) {
            Alert.alert(
                "Couldn't change setting",
                err.message || "Please try again.",
            );
        } finally {
            setTogglingBiometric(false);
        }
    };

    /* ------------------------------------------------------------ */
    /* Share                                                          */
    /* ------------------------------------------------------------ */
    const handleShare = async () => {
        if (!profile) return;
        try {
            const content = `
========================================
    STAFF PROFILE — ${roleLabel}
========================================

Name: ${profile.full_name || "N/A"}
Role: ${roleLabel}
Email: ${user?.email || "N/A"}

PERSONAL
----------------------------------------
Gender: ${profile.gender || "N/A"}
Birth date: ${formatDate(profile.birth_date)}
Civil status: ${profile.civil_status || "N/A"}
Citizenship: ${profile.citizenship || "N/A"}

CONTACT
----------------------------------------
Phone: ${profile.phone_number || "N/A"}

WORK
----------------------------------------
Occupation: ${profile.occupation || "N/A"}
Education: ${profile.education_attainment || "N/A"}

ACCOUNT
----------------------------------------
Status: ${user?.account_status?.toUpperCase() || "ACTIVE"}
Last login: ${user?.last_login_at ? formatDate(user.last_login_at) : "N/A"}
      `;
            await Share.share({
                message: content,
                title: `Staff Profile — ${profile.full_name || roleLabel}`,
            });
        } catch (error) {
            console.error("Share staff profile error:", error);
        }
    };

    /* ------------------------------------------------------------ */
    /* Loading / empty states                                         */
    /* ------------------------------------------------------------ */
    if (loading) {
        return (
            <View style={[styles.loadingScreen, { paddingTop: insets.top }]}>
                <StatusBar barStyle="dark-content" backgroundColor={C.paper} />
                <ActivityIndicator size="large" color={C.ink} />
                <Text style={styles.loadingText}>Loading your profile</Text>
            </View>
        );
    }

    const fullName =
        profile?.full_name ||
        `${profile?.first_name ?? ""} ${profile?.last_name ?? ""}`.trim() ||
        user?.email ||
        roleLabel;
    const initials =
        `${profile?.first_name?.[0] ?? ""}${profile?.last_name?.[0] ?? ""}`.toUpperCase() ||
        roleLabel[0];

    return (
        <View style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={C.ink} />

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        tintColor={C.marigold}
                        colors={[C.ink]}
                        progressViewOffset={insets.top}
                    />
                }
            >
                {/* ---------- Hero ---------- */}
                <View style={[styles.hero, { paddingTop: insets.top + 10 }]}>
                    <View style={styles.topBar}>
                        <TouchableOpacity
                            onPress={() => navigation.goBack()}
                            style={styles.iconButton}
                            accessibilityLabel="Go back"
                        >
                            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
                        </TouchableOpacity>
                        <Text style={styles.screenTitle}>My profile</Text>
                        <TouchableOpacity
                            onPress={handleShare}
                            style={styles.iconButton}
                            accessibilityLabel="Share profile"
                        >
                            <Ionicons name="share-outline" size={22} color={C.marigold} />
                        </TouchableOpacity>
                    </View>

                    <View style={styles.identity}>
                        <View style={styles.monogram}>
                            <Text style={styles.monogramText}>{initials}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.name} numberOfLines={2}>
                                {fullName}
                            </Text>
                            <View style={styles.rolePill}>
                                <Ionicons name="shield-checkmark" size={12} color={C.mint} />
                                <Text style={styles.rolePillText}>{roleLabel}</Text>
                            </View>
                            {!!roleSubtitle && (
                                <Text style={styles.roleSubtitle}>{roleSubtitle}</Text>
                            )}
                        </View>
                    </View>
                </View>

                {/* ---------- Record sections ---------- */}
                <View style={styles.sections}>
                    {profile ? (
                        <>
                            <Section
                                id="personal"
                                title="Personal information"
                                icon="person-outline"
                                open={expandedSection === "personal"}
                                onToggle={toggleSection}
                            >
                                <Row label="First name" value={profile.first_name} />
                                {!!profile.middle_name && (
                                    <Row label="Middle name" value={profile.middle_name} />
                                )}
                                <Row label="Last name" value={profile.last_name} />
                                {!!profile.suffix && (
                                    <Row label="Suffix" value={profile.suffix} />
                                )}
                                <Row label="Gender" value={profile.gender} />
                                <Row label="Birth date" value={formatDate(profile.birth_date)} />
                                <Row label="Place of birth" value={profile.place_of_birth} />
                                <Row label="Civil status" value={profile.civil_status} />
                                <Row label="Citizenship" value={profile.citizenship} last />
                            </Section>

                            <Section
                                id="contact"
                                title="Contact"
                                icon="call-outline"
                                open={expandedSection === "contact"}
                                onToggle={toggleSection}
                            >
                                <Row
                                    label="Phone number"
                                    value={profile.phone_number || "Not provided"}
                                />
                                <Row label="Email" value={user?.email} last />
                            </Section>

                            <Section
                                id="professional"
                                title="Work and education"
                                icon="briefcase-outline"
                                open={expandedSection === "professional"}
                                onToggle={toggleSection}
                            >
                                <Row
                                    label="Occupation"
                                    value={profile.occupation || "Not provided"}
                                />
                                <Row
                                    label="Education"
                                    value={profile.education_attainment || "Not provided"}
                                />
                                <Row
                                    label="Monthly income"
                                    value={formatCurrency(profile.monthly_income)}
                                    last
                                />
                            </Section>
                        </>
                    ) : (
                        <View style={styles.notice}>
                            <Ionicons
                                name="information-circle-outline"
                                size={20}
                                color={C.muted}
                            />
                            <Text style={styles.noticeText}>
                                This staff account isn't linked to a resident record yet. Once
                                it is, your personal details will show up here.
                            </Text>
                        </View>
                    )}

                    <Section
                        id="security"
                        title="Security"
                        icon="finger-print-outline"
                        open={expandedSection === "security"}
                        onToggle={toggleSection}
                    >
                        {biometricAvailable ? (
                            <View style={styles.biometricRow}>
                                <View style={{ flex: 1, paddingRight: 12 }}>
                                    <Text style={styles.biometricTitle}>
                                        Unlock with {biometricLabel.toLowerCase()}
                                    </Text>
                                    <Text style={styles.biometricSub}>
                                        Ask for a fingerprint or face scan every time you open the
                                        app. Your biometric data never leaves your device.
                                    </Text>
                                </View>
                                {togglingBiometric ? (
                                    <ActivityIndicator size="small" color={C.ink} />
                                ) : (
                                    <Switch
                                        value={isBiometricEnabled}
                                        onValueChange={handleToggleBiometric}
                                        trackColor={{ false: C.line, true: C.inkSoft }}
                                        thumbColor={isBiometricEnabled ? C.marigold : "#FFFFFF"}
                                    />
                                )}
                            </View>
                        ) : (
                            <View style={styles.biometricUnavailable}>
                                <Ionicons
                                    name="information-circle-outline"
                                    size={18}
                                    color={C.muted}
                                    style={{ marginRight: 8 }}
                                />
                                <Text style={styles.biometricUnavailableText}>
                                    This device doesn't have biometrics set up. Add a fingerprint
                                    or face in your device settings to enable this option.
                                </Text>
                            </View>
                        )}
                    </Section>

                    <Section
                        id="account"
                        title="Account"
                        icon="shield-checkmark-outline"
                        open={expandedSection === "account"}
                        onToggle={toggleSection}
                    >
                        <Row label="Email" value={user?.email} />
                        <Row
                            label="Role"
                            value={roleLabel}
                        />
                        <Row
                            label="Account status"
                            value={user?.account_status?.toUpperCase() || "ACTIVE"}
                        />
                        <Row
                            label="First login"
                            value={user?.is_first_login ? "No" : "Yes"}
                        />
                        <Row
                            label="Last login"
                            value={
                                user?.last_login_at ? formatDate(user.last_login_at) : "N/A"
                            }
                            last
                        />
                    </Section>
                </View>

                {/* ---------- Sign out ---------- */}
                <View style={styles.footer}>
                    <TouchableOpacity
                        style={styles.signOutButton}
                        onPress={() =>
                            Alert.alert("Log out", "Are you sure you want to log out?", [
                                { text: "Cancel", style: "cancel" },
                                {
                                    text: "Log out",
                                    style: "destructive",
                                    onPress: async () => {
                                        await logout();
                                    },
                                },
                            ])
                        }
                    >
                        <Ionicons name="log-out-outline" size={20} color={C.danger} />
                        <Text style={styles.signOutText}>Log out</Text>
                    </TouchableOpacity>
                </View>
            </ScrollView>

            {/* ---------- Edit sheet ---------- */}
            <Modal
                visible={showEditModal}
                transparent
                animationType="slide"
                onRequestClose={() => setShowEditModal(false)}
            >
                <KeyboardAvoidingView
                    style={styles.overlay}
                    behavior={Platform.OS === "ios" ? "padding" : undefined}
                >
                    <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
                        <View style={styles.handle} />
                        <View style={styles.sheetHead}>
                            <Text style={styles.sheetTitle}>Edit my details</Text>
                            <TouchableOpacity
                                onPress={() => setShowEditModal(false)}
                                style={styles.iconButton}
                                accessibilityLabel="Close"
                            >
                                <Ionicons name="close" size={24} color={C.ink} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView
                            keyboardShouldPersistTaps="handled"
                            showsVerticalScrollIndicator={false}
                            style={{ maxHeight: 440 }}
                        >
                            <Text style={styles.inputLabel}>Phone number</Text>
                            <TextInput
                                value={editForm.phone_number}
                                onChangeText={(t) =>
                                    setEditForm({ ...editForm, phone_number: t })
                                }
                                style={styles.input}
                                keyboardType="phone-pad"
                                placeholder="e.g., 09123456789"
                                placeholderTextColor="#98A7B1"
                            />

                            <Text style={styles.inputLabel}>Place of birth</Text>
                            <TextInput
                                value={editForm.place_of_birth}
                                onChangeText={(t) =>
                                    setEditForm({ ...editForm, place_of_birth: t })
                                }
                                style={styles.input}
                                placeholder="e.g., Opol, Misamis Oriental"
                                placeholderTextColor="#98A7B1"
                            />

                            <Text style={styles.inputLabel}>Occupation</Text>
                            <TextInput
                                value={editForm.occupation}
                                onChangeText={(t) =>
                                    setEditForm({ ...editForm, occupation: t })
                                }
                                style={styles.input}
                                placeholder="e.g., Barangay Health Worker"
                                placeholderTextColor="#98A7B1"
                            />

                            <Text style={styles.inputLabel}>Education</Text>
                            <TextInput
                                value={editForm.education_attainment}
                                onChangeText={(t) =>
                                    setEditForm({ ...editForm, education_attainment: t })
                                }
                                style={styles.input}
                                placeholder="e.g., College graduate"
                                placeholderTextColor="#98A7B1"
                            />

                            <Text style={styles.inputLabel}>Civil status</Text>
                            <View style={styles.chips}>
                                {CIVIL_STATUSES.map((status) => {
                                    const selected = editForm.civil_status === status;
                                    return (
                                        <TouchableOpacity
                                            key={status}
                                            style={[styles.chip, selected && styles.chipSelected]}
                                            onPress={() =>
                                                setEditForm({ ...editForm, civil_status: status })
                                            }
                                            accessibilityRole="radio"
                                            accessibilityState={{ selected }}
                                        >
                                            <Text
                                                style={[
                                                    styles.chipText,
                                                    selected && styles.chipTextSelected,
                                                ]}
                                            >
                                                {status}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </ScrollView>

                        <View style={styles.sheetActions}>
                            <TouchableOpacity
                                style={[styles.sheetBtn, styles.sheetBtnOutline]}
                                onPress={() => setShowEditModal(false)}
                                disabled={saving}
                            >
                                <Text style={styles.sheetBtnOutlineText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.sheetBtn, styles.sheetBtnPrimary, { flex: 1.4 }]}
                                onPress={handleSaveProfile}
                                disabled={saving}
                            >
                                {saving ? (
                                    <ActivityIndicator size="small" color="#fff" />
                                ) : (
                                    <Text style={styles.sheetBtnPrimaryText}>Save changes</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
        </View>
    );
};

/* ------------------------------------------------------------------ */
/* Styles                                                              */
/* ------------------------------------------------------------------ */

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: C.paper },
    loadingScreen: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: C.paper,
    },
    loadingText: { marginTop: 12, fontSize: 15, color: C.muted },

    iconButton: { padding: 6 },

    /* hero */
    hero: {
        backgroundColor: C.ink,
        paddingHorizontal: 16,
        paddingBottom: 26,
        borderBottomLeftRadius: 28,
        borderBottomRightRadius: 28,
    },
    topBar: { flexDirection: "row", alignItems: "center", marginBottom: 18 },
    screenTitle: {
        flex: 1,
        marginLeft: 6,
        fontSize: 17,
        fontWeight: "600",
        color: "#FFFFFF",
    },
    identity: { flexDirection: "row", alignItems: "center", gap: 14 },
    monogram: {
        width: 72,
        height: 72,
        borderRadius: 20,
        backgroundColor: C.marigold,
        alignItems: "center",
        justifyContent: "center",
    },
    monogramText: {
        fontSize: 28,
        fontWeight: "800",
        color: C.marigoldInk,
    },
    name: {
        fontSize: 22,
        lineHeight: 28,
        fontWeight: "800",
        color: "#FFFFFF",
        letterSpacing: -0.4,
    },
    rolePill: {
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        gap: 6,
        marginTop: 8,
        paddingVertical: 4,
        paddingHorizontal: 10,
        borderRadius: 999,
        backgroundColor: "rgba(255,255,255,0.12)",
    },
    rolePillText: { fontSize: 12, color: C.mint, fontWeight: "600" },
    roleSubtitle: {
        fontSize: 12,
        color: "rgba(211,233,222,0.75)",
        marginTop: 4,
    },

    /* sections */
    sections: { paddingHorizontal: 16, paddingTop: 20, gap: 10 },
    section: { backgroundColor: C.surface, borderRadius: 14, overflow: "hidden" },
    sectionHead: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: 14,
    },
    sectionIcon: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: C.mint,
        alignItems: "center",
        justifyContent: "center",
    },
    sectionTitle: {
        flex: 1,
        fontSize: 16,
        fontWeight: "700",
        color: C.text,
        letterSpacing: -0.2,
    },
    sectionBody: { paddingHorizontal: 16, paddingBottom: 6 },
    row: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        paddingVertical: 11,
        borderBottomWidth: 1,
        borderBottomColor: C.line,
    },
    rowLabel: { fontSize: 13, color: C.muted, flexShrink: 0 },
    rowValue: {
        flex: 1,
        marginLeft: 16,
        textAlign: "right",
        fontSize: 14,
        fontWeight: "600",
        color: C.text,
    },

    notice: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 10,
        backgroundColor: C.surface,
        borderRadius: 14,
        padding: 16,
    },
    noticeText: {
        flex: 1,
        fontSize: 13,
        lineHeight: 19,
        color: C.muted,
    },

    /* biometric */
    biometricRow: {
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: 14,
    },
    biometricTitle: { fontSize: 14, fontWeight: "600", color: C.text },
    biometricSub: {
        fontSize: 12,
        color: C.muted,
        marginTop: 3,
        lineHeight: 17,
    },
    biometricUnavailable: {
        flexDirection: "row",
        alignItems: "flex-start",
        paddingVertical: 14,
    },
    biometricUnavailableText: {
        flex: 1,
        fontSize: 13,
        color: C.muted,
        lineHeight: 19,
    },

    /* footer */
    footer: { paddingHorizontal: 16, paddingTop: 24 },
    signOutButton: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        minHeight: 52,
        borderRadius: 14,
        borderWidth: 1.5,
        borderColor: C.danger,
        backgroundColor: "#FDECEA",
    },
    signOutText: { fontSize: 15, fontWeight: "700", color: C.danger },

    /* edit sheet */
    overlay: {
        flex: 1,
        justifyContent: "flex-end",
        backgroundColor: "rgba(14,59,51,0.55)",
    },
    sheet: {
        backgroundColor: C.surface,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingHorizontal: 20,
        paddingTop: 10,
    },
    handle: {
        alignSelf: "center",
        width: 40,
        height: 4,
        borderRadius: 2,
        backgroundColor: C.line,
        marginBottom: 10,
    },
    sheetHead: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 4,
    },
    sheetTitle: {
        fontSize: 20,
        fontWeight: "800",
        color: C.text,
        letterSpacing: -0.3,
    },
    inputLabel: {
        fontSize: 13,
        fontWeight: "700",
        color: C.muted,
        marginTop: 14,
        marginBottom: 6,
    },
    input: {
        minHeight: 48,
        borderWidth: 1.5,
        borderColor: C.line,
        borderRadius: 10,
        paddingHorizontal: 14,
        fontSize: 15,
        color: C.text,
        backgroundColor: C.surface,
    },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingBottom: 4 },
    chip: {
        paddingVertical: 9,
        paddingHorizontal: 14,
        borderRadius: 10,
        borderWidth: 1.5,
        borderColor: C.line,
        backgroundColor: C.surface,
    },
    chipSelected: { backgroundColor: C.ink, borderColor: C.ink },
    chipText: { fontSize: 14, fontWeight: "600", color: C.text },
    chipTextSelected: { color: "#FFFFFF" },
    sheetActions: { flexDirection: "row", gap: 10, marginTop: 18 },
    sheetBtn: {
        flex: 1,
        minHeight: 50,
        borderRadius: 12,
        alignItems: "center",
        justifyContent: "center",
    },
    sheetBtnOutline: { borderWidth: 1.5, borderColor: C.line },
    sheetBtnOutlineText: { fontSize: 15, fontWeight: "700", color: C.ink },
    sheetBtnPrimary: { backgroundColor: C.ink },
    sheetBtnPrimaryText: { fontSize: 15, fontWeight: "800", color: "#FFFFFF" },
});

export default StaffProfileScreen;
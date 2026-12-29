// src/utils/downloadCertificate.ts
//
// One place for "download the certificate PDF and share/save it".
// RequestStatus and RequestDetail both used to carry their own copy of this
// logic (and the copies had drifted apart), so they now call these helpers.

import { Alert, Share } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import residentApi from "../api/residents";

type DownloadableRequest = {
    id: number;
    reference_number?: string;
    document_name?: string;
};

type SharableRequest = {
    reference_number?: string;
    certificate_type?: string;
    status: string;
    purpose?: string;
    requested_at: string;
};

const getStorageDirectory = (): string => {
    let dir = FileSystem.documentDirectory || FileSystem.cacheDirectory || "";
    if (dir && !dir.endsWith("/")) dir += "/";
    return dir;
};

const ensureDirectoryExists = async (dir: string): Promise<boolean> => {
    try {
        if (!dir) return false;
        const info = await FileSystem.getInfoAsync(dir);
        if (!info.exists) {
            await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
        }
        return true;
    } catch (error) {
        console.error("Error creating directory:", error);
        return false;
    }
};

const blobToBase64 = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve((reader.result as string).split(",")[1]);
        reader.onerror = () => reject(new Error("Failed to read file data"));
        reader.readAsDataURL(blob);
    });

/** Confirms the file landed on disk, then opens the share sheet. */
const verifyAndShare = async (fileUri: string) => {
    const info = await FileSystem.getInfoAsync(fileUri);
    if (!(info.exists && info.size > 0)) {
        Alert.alert("Error", "File was not saved properly");
        return;
    }
    if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri);
    } else {
        Alert.alert("Download complete", `File saved to: ${fileUri}`, [{ text: "OK" }]);
    }
};

const writeBase64AndShare = async (fileUri: string, base64: string) => {
    try {
        await FileSystem.writeAsStringAsync(fileUri, base64, { encoding: "base64" });
        await verifyAndShare(fileUri);
    } catch (error) {
        console.error("Error writing file:", error);
        Alert.alert("Error", "Failed to save file. Please try again.");
    }
};

/**
 * Downloads the certificate for a request and opens the share sheet.
 * Handles every response shape the API can return (Blob, { file_content },
 * { url }, raw base64) and shows its own alerts. Resolves when finished,
 * so callers can safely clear their "downloading" state afterwards.
 */
export const downloadAndShareCertificate = async (
    request: DownloadableRequest
): Promise<void> => {
    if (!request?.id) {
        Alert.alert("Error", "Invalid certificate ID");
        return;
    }

    try {
        const storageDir = getStorageDirectory();
        if (!storageDir) {
            Alert.alert("Error", "Cannot access device storage. Please check app permissions.");
            return;
        }
        if (!(await ensureDirectoryExists(storageDir))) {
            Alert.alert("Error", "Cannot create storage directory. Please check app permissions.");
            return;
        }

        const response = await residentApi.downloadCertificate(request.id);

        const rawName =
            request.document_name || `certificate_${request.reference_number || request.id}.pdf`;
        const fileUri = storageDir + rawName.replace(/[^a-zA-Z0-9_.-]/g, "_");

        // Remove an older copy so we never share a stale file
        try {
            const existing = await FileSystem.getInfoAsync(fileUri);
            if (existing.exists) await FileSystem.deleteAsync(fileUri);
        } catch {
            /* nothing to delete */
        }

        const data = response.data;

        if (data instanceof Blob) {
            await writeBase64AndShare(fileUri, await blobToBase64(data));
        } else if (data?.file_content) {
            await writeBase64AndShare(fileUri, data.file_content);
        } else if (data?.url) {
            const result = await FileSystem.downloadAsync(data.url, fileUri);
            if (result.status === 200) {
                await verifyAndShare(fileUri);
            } else {
                Alert.alert("Error", "Failed to download file from server");
            }
        } else if (data && typeof data === "string") {
            await writeBase64AndShare(fileUri, data);
        } else {
            Alert.alert("Info", "Document is not available for download yet");
        }
    } catch (error: any) {
        console.error("Download error:", error);
        Alert.alert(
            "Download failed",
            error?.response?.data?.message || error?.message || "Failed to download certificate",
            [{ text: "OK" }]
        );
    }
};

/** Text-only share of a request's key details. */
export const shareCertificateSummary = async (
    request: SharableRequest,
    options: { withTime?: boolean } = {}
): Promise<void> => {
    try {
        const when = new Date(request.requested_at);
        const requested = isNaN(when.getTime())
            ? "N/A"
            : options.withTime
                ? when.toLocaleString()
                : when.toLocaleDateString();

        const message = `
Certificate Details
========================================
Reference: ${request.reference_number || "N/A"}
Type: ${request.certificate_type || "N/A"}
Status: ${request.status.toUpperCase()}
Purpose: ${request.purpose || "N/A"}
Requested: ${requested}
      `;
        await Share.share({
            message,
            title: `Certificate ${request.reference_number || ""}`.trim(),
        });
    } catch (error) {
        console.error("Error sharing:", error);
    }
};
// services/ThermalPrinterService.ts
// With Connection Persistence - Survives app restarts

import { Platform, PermissionsAndroid } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  BleManager,
  Device,
  Characteristic,
  State,
  Subscription,
} from "react-native-ble-plx";
// @ts-ignore - qrcode-generator has no bundled types
import qrcodegen from "qrcode-generator";

export interface QRPrintData {
  householdNumber: string;
  householdId: number;
  trackingNumber: string;
  zone: string;
  street: string;
  headOfFamily: string;
  membersCount: number;
  /** Public landing-page link from the server. When present it becomes the QR content. */
  qrUrl?: string | null;
}

// Storage keys
const STORAGE_KEYS = {
  CONNECTED_DEVICE_ID: "@printer_connected_device_id",
  CONNECTED_DEVICE_NAME: "@printer_connected_device_name",
};

// NIIMBOT BLE identifiers
const NIIMBOT_SERVICE_UUID = "e7810a71-73ae-499d-8c15-faa9aef0c3f2";
const NIIMBOT_CHARACTERISTIC_UUID = "bef8d6c9-9c21-4c9e-b632-bd58c1009f9f";

// When true, a print only counts as successful if the printer reports that it
// finished (progress 100%) or acknowledges End Print. Set to false to restore
// the old "always report success" behaviour if your printer answers differently.
const STRICT_PRINT_CONFIRMATION = true;

// ---------------------------------------------------------------------------
// Base64 helpers
// ---------------------------------------------------------------------------
const B64_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function bytesToBase64(bytes: number[]): string {
  let result = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i];
    const b2 = i + 1 < bytes.length ? bytes[i + 1] : undefined;
    const b3 = i + 2 < bytes.length ? bytes[i + 2] : undefined;

    result += B64_CHARS[b1 >> 2];
    result += B64_CHARS[((b1 & 0x03) << 4) | (b2 !== undefined ? b2 >> 4 : 0)];
    result +=
      b2 !== undefined
        ? B64_CHARS[((b2 & 0x0f) << 2) | (b3 !== undefined ? b3 >> 6 : 0)]
        : "=";
    result += b3 !== undefined ? B64_CHARS[b3 & 0x3f] : "=";
  }
  return result;
}

function base64ToBytes(b64: string): number[] {
  const clean = b64.replace(/=+$/, "");
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (let i = 0; i < clean.length; i++) {
    const idx = B64_CHARS.indexOf(clean[i]);
    if (idx === -1) continue;
    buffer = (buffer << 6) | idx;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return bytes;
}

// ---------------------------------------------------------------------------
// NIIMBOT packet framing
// ---------------------------------------------------------------------------
function buildPacket(command: number, data: number[]): number[] {
  const len = data.length;
  let checksum = command ^ len;
  for (const b of data) checksum ^= b;
  return [0x55, 0x55, command, len, ...data, checksum, 0xaa, 0xaa];
}

function buildConnectPacket(): number[] {
  return [0x03, ...buildPacket(0xc1, [0x01])];
}

// ---------------------------------------------------------------------------
// Bitmap functions
// ---------------------------------------------------------------------------
export interface Bitmap {
  width: number;
  height: number;
  rows: Uint8Array[];
}

function createBitmap(width: number, height: number): Bitmap {
  const bytesPerRow = Math.ceil(width / 8);
  const rows: Uint8Array[] = [];
  for (let y = 0; y < height; y++) rows.push(new Uint8Array(bytesPerRow));
  return { width, height, rows };
}

function setPixel(bmp: Bitmap, x: number, y: number, dark = true) {
  if (x < 0 || x >= bmp.width || y < 0 || y >= bmp.height) return;
  const byteIndex = x >> 3;
  const bitIndex = 7 - (x & 7);
  if (dark) bmp.rows[y][byteIndex] |= 1 << bitIndex;
  else bmp.rows[y][byteIndex] &= ~(1 << bitIndex);
}

function fillRect(
  bmp: Bitmap,
  x0: number,
  y0: number,
  w: number,
  h: number,
  dark = true,
) {
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) setPixel(bmp, x, y, dark);
  }
}

// ---------------------------------------------------------------------------
// Label layout constants + text helpers
// (exported so the on-screen preview shows exactly what gets printed)
// ---------------------------------------------------------------------------
const LABEL_WIDTH = 320;
const MARGIN = 12;
const TEXT_SCALE = 2;

// The built-in 5x7 font only has A-Z, 0-9 and basic symbols, so accented
// letters are folded to their plain version (e.g. PEÑA -> PENA).
const ACCENT_FROM = "ÀÁÂÃÄÅàáâãäåÈÉÊËèéêëÌÍÎÏìíîïÒÓÔÕÖòóôõöÙÚÛÜùúûüÝýÿÑñÇç";
const ACCENT_TO =
  "AAAAAAaaaaaa" +
  "EEEEeeee" +
  "IIIIiiii" +
  "OOOOOooooo" +
  "UUUUuuuu" +
  "Yyy" +
  "Nn" +
  "Cc";
const ACCENT_MAP: Record<string, string> = {};
for (let i = 0; i < ACCENT_FROM.length; i++) {
  ACCENT_MAP[ACCENT_FROM[i]] = ACCENT_TO[i];
}

export function toPrintable(text: unknown): string {
  const s = String(text ?? "");
  let out = "";
  for (const ch of s) out += ACCENT_MAP[ch] ?? ch;
  return out.replace(/\s+/g, " ").trim().toUpperCase();
}

export function fitText(text: string, scale: number, maxWidth: number): string {
  if (textWidth(text, scale) <= maxWidth) return text;
  const ellipsis = "...";
  let t = text;
  while (t.length > 0 && textWidth(t + ellipsis, scale) > maxWidth) {
    t = t.slice(0, -1);
  }
  return t.trimEnd() + ellipsis;
}

// Fixed YYYY-MM-DD so the width never depends on the phone's locale
export function formatPrintDate(d: Date = new Date()): string {
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** The 5 text lines of the label, already folded + shortened to fit. */
export function getLabelLines(
  data: QRPrintData,
  date: Date = new Date(),
): string[] {
  const maxW = LABEL_WIDTH - MARGIN * 2;
  const fit = (t: unknown) => fitText(toPrintable(t), TEXT_SCALE, maxW);
  return [
    fit(data.headOfFamily),
    fit(data.zone),
    fit(data.street),
    fit(`HouseHold: ${data.householdNumber ?? ""}`),
    fit(`DatePrinted: ${formatPrintDate(date)}`),
  ];
}

/** Single source of truth for the QR contents (modal preview + printer). */
export function buildQRPayload(data: QRPrintData): string {
  // A normal link opens in ANY phone camera. Fall back to the old JSON only
  // when the server did not provide one.
  if (data.qrUrl) return data.qrUrl;

  return JSON.stringify({
    v: 2,
    id: data.householdId ?? null,
    hn: String(data.householdNumber ?? ""),
    h: String(data.headOfFamily ?? "").slice(0, 26),
    p: String(data.street ?? "").slice(0, 22),
    z: String(data.zone ?? "").slice(0, 22),
  });
}

// ---------------------------------------------------------------------------
// QR drawing
// ---------------------------------------------------------------------------

// qrcode-generator stores text as Latin-1 by default, but QR scanners read
// UTF-8. Turn the text into a "byte string" of its UTF-8 bytes first so
// characters like Ñ scan correctly.
function toUtf8ByteString(text: string): string {
  let out = "";
  for (const ch of text) {
    const cp = ch.codePointAt(0) as number;
    if (cp < 0x80) {
      out += String.fromCharCode(cp);
    } else if (cp < 0x800) {
      out += String.fromCharCode(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    } else if (cp < 0x10000) {
      out += String.fromCharCode(
        0xe0 | (cp >> 12),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f),
      );
    } else {
      out += String.fromCharCode(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 0x3f),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f),
      );
    }
  }
  return out;
}

function makeQR(text: string): any {
  const qr = qrcodegen(0, "M");
  qr.addData(toUtf8ByteString(text), "Byte");
  qr.make();
  return qr;
}

function drawQR(
  bmp: Bitmap,
  qr: any,
  x0: number,
  y0: number,
  moduleScale: number,
): number {
  const count = qr.getModuleCount();
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.isDark(r, c)) {
        fillRect(
          bmp,
          x0 + c * moduleScale,
          y0 + r * moduleScale,
          moduleScale,
          moduleScale,
          true,
        );
      }
    }
  }
  return count * moduleScale;
}

// Font
const FONT5x7: Record<string, number[]> = {
  " ": [0x00, 0x00, 0x00, 0x00, 0x00],
  "!": [0x00, 0x00, 0x5f, 0x00, 0x00],
  '"': [0x00, 0x07, 0x00, 0x07, 0x00],
  "#": [0x14, 0x7f, 0x14, 0x7f, 0x14],
  $: [0x24, 0x2a, 0x7f, 0x2a, 0x12],
  "%": [0x23, 0x13, 0x08, 0x64, 0x62],
  "&": [0x36, 0x49, 0x56, 0x20, 0x50],
  "'": [0x00, 0x05, 0x03, 0x00, 0x00],
  "(": [0x00, 0x1c, 0x22, 0x41, 0x00],
  ")": [0x00, 0x41, 0x22, 0x1c, 0x00],
  "*": [0x2a, 0x1c, 0x7f, 0x1c, 0x2a],
  "+": [0x08, 0x08, 0x3e, 0x08, 0x08],
  ",": [0x00, 0x50, 0x30, 0x00, 0x00],
  "-": [0x08, 0x08, 0x08, 0x08, 0x08],
  ".": [0x00, 0x00, 0x60, 0x60, 0x00],
  "/": [0x20, 0x10, 0x08, 0x04, 0x02],
  "0": [0x3e, 0x51, 0x49, 0x45, 0x3e],
  "1": [0x00, 0x42, 0x7f, 0x40, 0x00],
  "2": [0x42, 0x61, 0x51, 0x49, 0x46],
  "3": [0x21, 0x41, 0x45, 0x4b, 0x31],
  "4": [0x18, 0x14, 0x12, 0x7f, 0x10],
  "5": [0x27, 0x45, 0x45, 0x45, 0x39],
  "6": [0x3c, 0x4a, 0x49, 0x49, 0x30],
  "7": [0x01, 0x71, 0x09, 0x05, 0x03],
  "8": [0x36, 0x49, 0x49, 0x49, 0x36],
  "9": [0x06, 0x49, 0x49, 0x29, 0x1e],
  ":": [0x00, 0x36, 0x36, 0x00, 0x00],
  ";": [0x00, 0x56, 0x36, 0x00, 0x00],
  "<": [0x08, 0x14, 0x22, 0x41, 0x00],
  "=": [0x14, 0x14, 0x14, 0x14, 0x14],
  ">": [0x00, 0x41, 0x22, 0x14, 0x08],
  "?": [0x02, 0x01, 0x51, 0x09, 0x06],
  "@": [0x32, 0x49, 0x79, 0x41, 0x3e],
  A: [0x7e, 0x11, 0x11, 0x11, 0x7e],
  B: [0x7f, 0x49, 0x49, 0x49, 0x36],
  C: [0x3e, 0x41, 0x41, 0x41, 0x22],
  D: [0x7f, 0x41, 0x41, 0x22, 0x1c],
  E: [0x7f, 0x49, 0x49, 0x49, 0x41],
  F: [0x7f, 0x09, 0x09, 0x09, 0x01],
  G: [0x3e, 0x41, 0x49, 0x49, 0x7a],
  H: [0x7f, 0x08, 0x08, 0x08, 0x7f],
  I: [0x00, 0x41, 0x7f, 0x41, 0x00],
  J: [0x20, 0x40, 0x41, 0x3f, 0x01],
  K: [0x7f, 0x08, 0x14, 0x22, 0x41],
  L: [0x7f, 0x40, 0x40, 0x40, 0x40],
  M: [0x7f, 0x02, 0x0c, 0x02, 0x7f],
  N: [0x7f, 0x04, 0x08, 0x10, 0x7f],
  O: [0x3e, 0x41, 0x41, 0x41, 0x3e],
  P: [0x7f, 0x09, 0x09, 0x09, 0x06],
  Q: [0x3e, 0x41, 0x51, 0x21, 0x5e],
  R: [0x7f, 0x09, 0x19, 0x29, 0x46],
  S: [0x46, 0x49, 0x49, 0x49, 0x31],
  T: [0x01, 0x01, 0x7f, 0x01, 0x01],
  U: [0x3f, 0x40, 0x40, 0x40, 0x3f],
  V: [0x1f, 0x20, 0x40, 0x20, 0x1f],
  W: [0x7f, 0x20, 0x18, 0x20, 0x7f],
  X: [0x63, 0x14, 0x08, 0x14, 0x63],
  Y: [0x03, 0x04, 0x78, 0x04, 0x03],
  Z: [0x61, 0x51, 0x49, 0x45, 0x43],
  "[": [0x00, 0x7f, 0x41, 0x41, 0x00],
  "\\": [0x02, 0x04, 0x08, 0x10, 0x20],
  "]": [0x00, 0x41, 0x41, 0x7f, 0x00],
  "^": [0x04, 0x02, 0x01, 0x02, 0x04],
  _: [0x40, 0x40, 0x40, 0x40, 0x40],
  "`": [0x00, 0x01, 0x02, 0x04, 0x00],
  "{": [0x00, 0x08, 0x36, 0x41, 0x00],
  "|": [0x00, 0x00, 0x7f, 0x00, 0x00],
  "}": [0x00, 0x41, 0x36, 0x08, 0x00],
  "~": [0x08, 0x04, 0x08, 0x10, 0x08],
};

function drawChar(
  bmp: Bitmap,
  ch: string,
  x0: number,
  y0: number,
  scale: number,
): number {
  // Unknown characters print as "?" instead of silently disappearing
  const glyph = FONT5x7[ch.toUpperCase()] || FONT5x7["?"];
  for (let col = 0; col < 5; col++) {
    const colBits = glyph[col];
    for (let row = 0; row < 7; row++) {
      if (colBits & (1 << row)) {
        fillRect(bmp, x0 + col * scale, y0 + row * scale, scale, scale, true);
      }
    }
  }
  return 6 * scale;
}

function drawText(
  bmp: Bitmap,
  text: string,
  x0: number,
  y0: number,
  scale = 2,
): number {
  let x = x0;
  for (const ch of text) x += drawChar(bmp, ch, x, y0, scale);
  return x - x0;
}

function textWidth(text: string, scale = 2): number {
  return text.length * 6 * scale;
}

// ---------------------------------------------------------------------------
// Label renderer (pure function - no Bluetooth involved)
// ---------------------------------------------------------------------------
export function renderLabelBitmap(
  data: QRPrintData,
  qrPayload: string,
  date: Date = new Date(),
): { bmp: Bitmap; qrSize: number; modules: number; moduleScale: number } {
  const qr = makeQR(qrPayload);
  const modules = qr.getModuleCount();

  const moduleScale = Math.max(
    3,
    Math.floor((LABEL_WIDTH - MARGIN * 2) / modules),
  );
  const qrSize = modules * moduleScale;
  if (qrSize > LABEL_WIDTH) {
    throw new Error("QR code is too large for this label - shorten the data");
  }

  const [line1, line2, line3, line4, line5] = getLabelLines(data, date);

  const lineHeight = 9 * TEXT_SCALE;
  const spacing = 4;
  const totalLines = 5;
  const textHeight = (lineHeight + spacing) * totalLines;
  const qrWithPadding = qrSize + 12;
  const height = MARGIN + textHeight + qrWithPadding + MARGIN;

  const bmp = createBitmap(LABEL_WIDTH, height);
  const centered = (t: string) =>
    Math.max(0, Math.floor((LABEL_WIDTH - textWidth(t, TEXT_SCALE)) / 2));

  let y = MARGIN;

  drawText(bmp, line1, centered(line1), y, TEXT_SCALE);
  y += lineHeight + spacing;

  drawText(bmp, line2, centered(line2), y, TEXT_SCALE);
  y += lineHeight + spacing;

  drawText(bmp, line3, centered(line3), y, TEXT_SCALE);
  y += lineHeight + spacing + 6; // extra space before QR

  const qrX = Math.floor((LABEL_WIDTH - qrSize) / 2);
  drawQR(bmp, qr, qrX, y, moduleScale);
  y += qrSize + 12; // extra space after QR

  // Same scale for drawing and centering (was 2.5 vs 2 before)
  drawText(bmp, line4, centered(line4), y, TEXT_SCALE);
  y += lineHeight + spacing;

  drawText(bmp, line5, centered(line5), y, TEXT_SCALE);

  return { bmp, qrSize, modules, moduleScale };
}

// ---------------------------------------------------------------------------
// Service - PERSISTENT CONNECTION
// ---------------------------------------------------------------------------
type ConnectionListener = (connected: boolean) => void;

class ThermalPrinterService {
  private manager = new BleManager();
  private device: Device | null = null;
  private writeServiceUUID: string | null = null;
  private writeCharUUID: string | null = null;
  private isConnected = false;
  private connectedDeviceName: string | null = null;
  private savedDeviceId: string | null = null;
  private savedDeviceName: string | null = null;

  private notifySub: Subscription | null = null;
  private disconnectSub: Subscription | null = null;
  private connectingPromise: Promise<boolean> | null = null;
  private ready: Promise<void>;
  private printing = false;
  private lastError: string | null = null;
  private lastBatteryPercent: number | null = null;
  private listeners = new Set<ConnectionListener>();

  // Pending-response bookkeeping (one command waits at a time; see sendRaw)
  private waitingForCmd: number | null = null;
  private waitResolve: ((data: number[]) => void) | null = null;
  private waitReject: ((err: Error) => void) | null = null;
  private waitTimer: ReturnType<typeof setTimeout> | null = null;
  private rxBuffer: number[] = [];
  private queue: Promise<unknown> = Promise.resolve();

  // Printer config
  private density = 3;
  private labelType = 1;

  constructor() {
    // Only READ the saved printer here. Reconnecting (which can pop a
    // permission dialog) is done on demand via tryAutoReconnect().
    this.ready = this.loadSavedState();
  }

  // -------------------------------------------------------------------
  // Saved connection
  // -------------------------------------------------------------------
  private async loadSavedState(): Promise<void> {
    try {
      const [id, name] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.CONNECTED_DEVICE_ID),
        AsyncStorage.getItem(STORAGE_KEYS.CONNECTED_DEVICE_NAME),
      ]);
      if (id) {
        console.log(`📱 Found saved printer: ${name || id}`);
        this.savedDeviceId = id;
        this.savedDeviceName = name || "Niimbot B31";
      }
    } catch (error) {
      console.log("⚠️ Failed to restore connection:", error);
    }
  }

  /** Resolves once the saved printer (if any) has been read from storage. */
  whenReady(): Promise<void> {
    return this.ready;
  }

  private async saveConnectionState(
    deviceId: string,
    deviceName: string,
  ): Promise<void> {
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.CONNECTED_DEVICE_ID, deviceId);
      await AsyncStorage.setItem(
        STORAGE_KEYS.CONNECTED_DEVICE_NAME,
        deviceName,
      );
      this.savedDeviceId = deviceId;
      this.savedDeviceName = deviceName;
      console.log("💾 Saved connection state");
    } catch (error) {
      console.log("⚠️ Failed to save connection state:", error);
    }
  }

  private async clearConnectionState(): Promise<void> {
    try {
      await AsyncStorage.removeItem(STORAGE_KEYS.CONNECTED_DEVICE_ID);
      await AsyncStorage.removeItem(STORAGE_KEYS.CONNECTED_DEVICE_NAME);
      console.log("🗑️ Cleared connection state");
    } catch (error) {
      console.log("⚠️ Failed to clear connection state:", error);
    } finally {
      this.savedDeviceId = null;
      this.savedDeviceName = null;
    }
  }

  /** Reconnect to the saved printer (asks for permissions if needed). */
  async tryAutoReconnect(): Promise<boolean> {
    await this.ready;
    if (this.isConnected) return true;
    if (!this.savedDeviceId) return false;
    const granted = await this.requestPermissions();
    if (!granted) return false;
    console.log("🔄 Attempting to reconnect to saved printer...");
    return this.connectPrinter(this.savedDeviceId);
  }

  // -------------------------------------------------------------------
  // Connection-state listeners (so the UI follows unexpected disconnects)
  // -------------------------------------------------------------------
  onConnectionChange(listener: ConnectionListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setConnected(value: boolean) {
    if (this.isConnected === value) return;
    this.isConnected = value;
    this.listeners.forEach((l) => {
      try {
        l(value);
      } catch {
        /* a bad listener must not break the service */
      }
    });
  }

  // -------------------------------------------------------------------
  // Permissions / Bluetooth state
  // -------------------------------------------------------------------
  private async requestPermissions(): Promise<boolean> {
    if (Platform.OS !== "android") return true;

    const permissionsToRequest =
      Platform.Version >= 31
        ? [
            PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
            PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
            PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          ]
        : [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION];

    const results =
      await PermissionsAndroid.requestMultiple(permissionsToRequest);
    return permissionsToRequest.every(
      (p) => results[p] === PermissionsAndroid.RESULTS.GRANTED,
    );
  }

  private async waitForPoweredOn(timeoutMs = 4000): Promise<void> {
    const state = await this.manager.state();
    if (state === State.PoweredOn) return;
    await new Promise<void>((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const sub = this.manager.onStateChange((s) => {
        if (s === State.PoweredOn) {
          if (timer) clearTimeout(timer);
          sub.remove();
          resolve();
        }
      }, true);
      timer = setTimeout(() => {
        sub.remove();
        reject(new Error("Bluetooth is not powered on"));
      }, timeoutMs);
    });
  }

  // -------------------------------------------------------------------
  // Scanning
  // -------------------------------------------------------------------
  async getBluetoothDevices(): Promise<any[]> {
    try {
      const granted = await this.requestPermissions();
      if (!granted) {
        console.log("❌ Bluetooth permissions denied");
        return [];
      }
      await this.waitForPoweredOn();

      const found = new Map<string, any>();
      this.manager.stopDeviceScan(); // never run two scans at once
      return await new Promise((resolve) => {
        this.manager.startDeviceScan(null, null, (error, device) => {
          if (error) {
            console.error("❌ Scan error:", error);
            return;
          }
          if (device && !found.has(device.id)) {
            // Only show devices with names (likely printers)
            if (device.name || device.localName) {
              found.set(device.id, {
                address: device.id,
                name: device.name || device.localName || "Unknown Printer",
                type: "ble",
                device,
                isSaved: device.id === this.savedDeviceId,
              });
            }
          }
        });

        setTimeout(() => {
          this.manager.stopDeviceScan();
          console.log(`✅ Found ${found.size} BLE devices`);
          resolve(Array.from(found.values()));
        }, 5000);
      });
    } catch (error) {
      console.error("❌ Error scanning for devices:", error);
      return [];
    }
  }

  // -------------------------------------------------------------------
  // Connect
  // -------------------------------------------------------------------
  async connectPrinter(deviceId: string): Promise<boolean> {
    // Never run two connection attempts at the same time
    if (this.connectingPromise) {
      const result = await this.connectingPromise;
      if (this.isConnected && this.device?.id === deviceId) return result;
    }

    const attempt = this.doConnect(deviceId).finally(() => {
      if (this.connectingPromise === attempt) this.connectingPromise = null;
    });
    this.connectingPromise = attempt;
    return attempt;
  }

  private async doConnect(deviceId: string): Promise<boolean> {
    try {
      if (this.isConnected && this.device?.id === deviceId) {
        console.log("✅ Already connected to this printer");
        return true;
      }

      // Connected to a different device? Release it first (keeps nothing saved
      // for it - the new device is saved below on success).
      if (this.isConnected) await this.teardown(true);

      console.log("🔌 Connecting to printer:", deviceId);
      this.manager.stopDeviceScan();
      this.lastError = null;

      let device = await this.manager.connectToDevice(deviceId, {
        autoConnect: false,
        requestMTU: 247,
        timeout: 10000, // don't hang forever if the printer is off
      });
      device = await device.discoverAllServicesAndCharacteristics();
      this.device = device;

      // Locate the Niimbot service/characteristic
      const services = await device.services();
      let target: Characteristic | null = null;

      for (const svc of services) {
        if (svc.uuid.toLowerCase() === NIIMBOT_SERVICE_UUID) {
          const chars = await svc.characteristics();
          target =
            chars.find(
              (c) => c.uuid.toLowerCase() === NIIMBOT_CHARACTERISTIC_UUID,
            ) || null;
        }
        if (target) break;
      }

      if (!target) {
        for (const svc of services) {
          const chars = await svc.characteristics();
          target =
            chars.find((c) => c.isNotifiable && c.isWritableWithoutResponse) ||
            null;
          if (target) break;
        }
      }

      if (!target) {
        throw new Error(
          "Could not find a writable/notifiable characteristic on this device",
        );
      }

      this.writeServiceUUID = target.serviceUUID;
      this.writeCharUUID = target.uuid;

      this.rxBuffer = [];
      this.notifySub = device.monitorCharacteristicForService(
        this.writeServiceUUID,
        this.writeCharUUID,
        (error, characteristic) => {
          if (error) {
            console.log("⚠️ Notify error:", error.message);
            return;
          }
          if (characteristic?.value) {
            this.rxBuffer.push(...base64ToBytes(characteristic.value));
            this.drainFrames();
          }
        },
      );

      // Notice when the printer turns off / goes out of range
      this.disconnectSub = this.manager.onDeviceDisconnected(deviceId, () => {
        console.log("⚠️ Printer disconnected unexpectedly");
        void this.teardown(false);
      });

      // Protocol handshake
      const connectData = await this.sendRaw(buildConnectPacket(), 0xc2, 4000);
      if (!connectData || connectData.length < 1 || connectData[0] === 0x00) {
        throw new Error("Printer rejected Connect handshake");
      }

      this.connectedDeviceName = device.name || "Niimbot B31";
      this.setConnected(true);

      await this.saveConnectionState(deviceId, this.connectedDeviceName);

      console.log("✅ Printer connected & handshake OK");
      return true;
    } catch (error: any) {
      const message = String(error?.message || error || "");

      // BLE operations that the user cancelled are not real failures.
      const isCancellation =
        /operation was cancelled/i.test(message) ||
        /cancelled/i.test(message) ||
        error?.code === "OPERATION_CANCELLED";

      if (isCancellation) {
        console.log("ℹ️ Printer connection cancelled by user");
      } else {
        console.error("❌ Failed to connect printer:", message);
      }

      this.lastError = message;
      // Close the half-open Bluetooth link so the next attempt can succeed
      await this.teardown(true, deviceId);
      return false;
    }
  }

  /**
   * Drop all connection state. cancelBle=true also closes the Bluetooth link
   * (skip it when the link is already gone). The SAVED printer is kept.
   */
  private async teardown(cancelBle: boolean, deviceId?: string): Promise<void> {
    const id = deviceId ?? this.device?.id ?? null;

    this.notifySub?.remove();
    this.notifySub = null;
    this.disconnectSub?.remove();
    this.disconnectSub = null;

    this.failWaiter(new Error("Printer disconnected"));
    this.rxBuffer = [];

    this.device = null;
    this.writeServiceUUID = null;
    this.writeCharUUID = null;
    this.connectedDeviceName = null;
    this.setConnected(false);

    if (cancelBle && id) {
      try {
        await this.manager.cancelDeviceConnection(id);
      } catch {
        /* already disconnected */
      }
    }
  }

  // -------------------------------------------------------------------
  // Disconnect (user-initiated) - forgets the saved printer
  // -------------------------------------------------------------------
  async disconnectPrinter(): Promise<void> {
    try {
      await this.teardown(true);
    } catch (error) {
      console.error("❌ Failed to disconnect printer:", error);
    } finally {
      await this.clearConnectionState();
      console.log("✅ Printer disconnected");
    }
  }

  /**
   * Is the printer still reachable? Never sends anything while a label is
   * printing. A failed check keeps the saved printer so it can be reconnected.
   */
  async checkConnection(): Promise<boolean> {
    if (this.printing) return this.isConnected;
    if (!this.isConnected || !this.device) return false;

    try {
      const battery = await this.sendCommand(0x40, [0x0a], 0x4a, 1500);
      this.lastBatteryPercent = this.batteryFrom(battery);
      return true;
    } catch {
      console.log("⚠️ Connection lost, marking as disconnected");
      await this.teardown(true);
      return false;
    }
  }

  getSavedDeviceId(): string | null {
    return this.savedDeviceId;
  }

  getSavedDeviceName(): string | null {
    return this.savedDeviceName;
  }

  getLastError(): string | null {
    return this.lastError;
  }

  // -------------------------------------------------------------------
  // Low-level packet I/O
  // -------------------------------------------------------------------
  private drainFrames() {
    while (true) {
      const buf = this.rxBuffer;
      const headerIdx = buf.findIndex(
        (b, i) => b === 0x55 && buf[i + 1] === 0x55,
      );
      if (headerIdx === -1) return;
      if (buf.length - headerIdx < 4) return;

      const cmd = buf[headerIdx + 2];
      const len = buf[headerIdx + 3];
      const total = headerIdx + 7 + len;
      if (buf.length < total) return;

      const data = buf.slice(headerIdx + 4, headerIdx + 4 + len);
      this.rxBuffer = buf.slice(total);

      if (this.waitingForCmd === cmd) {
        const resolve = this.waitResolve;
        if (this.waitTimer) clearTimeout(this.waitTimer);
        this.waitTimer = null;
        this.waitingForCmd = null;
        this.waitResolve = null;
        this.waitReject = null;
        resolve?.(data);
      }
    }
  }

  /** Reject + clear whatever command is currently waiting for a reply. */
  private failWaiter(err: Error) {
    if (this.waitTimer) clearTimeout(this.waitTimer);
    const reject = this.waitReject;
    this.waitTimer = null;
    this.waitingForCmd = null;
    this.waitResolve = null;
    this.waitReject = null;
    reject?.(err);
  }

  /**
   * Commands are queued so only ONE is ever waiting for a reply. Without this,
   * a status check during printing would overwrite the waiting print command.
   */
  private sendRaw(
    packetBytes: number[],
    expectResponseCmd: number | null,
    timeoutMs = 3000,
  ): Promise<number[] | null> {
    const run = () =>
      this.sendRawNow(packetBytes, expectResponseCmd, timeoutMs);
    const result = this.queue.then(run, run);
    this.queue = result.catch(() => undefined);
    return result;
  }

  private async sendRawNow(
    packetBytes: number[],
    expectResponseCmd: number | null,
    timeoutMs: number,
  ): Promise<number[] | null> {
    if (!this.device || !this.writeServiceUUID || !this.writeCharUUID) {
      throw new Error("Printer not connected");
    }

    let waitPromise: Promise<number[]> | null = null;
    if (expectResponseCmd !== null) {
      waitPromise = new Promise<number[]>((resolve, reject) => {
        this.waitingForCmd = expectResponseCmd;
        this.waitResolve = resolve;
        this.waitReject = reject;
        this.waitTimer = setTimeout(() => {
          this.failWaiter(
            new Error(
              `Timed out waiting for response 0x${expectResponseCmd.toString(16)}`,
            ),
          );
        }, timeoutMs);
      });
      // Mark as handled so a rejection while we are still writing can never
      // surface as an "unhandled promise rejection".
      waitPromise.catch(() => undefined);
    }

    try {
      await this.device.writeCharacteristicWithoutResponseForService(
        this.writeServiceUUID,
        this.writeCharUUID,
        bytesToBase64(packetBytes),
      );
    } catch (error) {
      this.failWaiter(new Error("Write to printer failed"));
      throw error;
    }

    return waitPromise ? await waitPromise : null;
  }

  private async sendCommand(
    cmd: number,
    data: number[],
    expectResponseCmd: number,
    timeoutMs = 3000,
  ): Promise<number[]> {
    const packet = buildPacket(cmd, data);
    const response = await this.sendRaw(packet, expectResponseCmd, timeoutMs);
    if (!response)
      throw new Error(`No response for command 0x${cmd.toString(16)}`);
    return response;
  }

  private async sendOneWay(cmd: number, data: number[]): Promise<void> {
    await this.sendRaw(buildPacket(cmd, data), null);
  }

  /** true = printer reported 100% printed + fed, false = never confirmed. */
  private async pollPrintStatus(
    maxAttempts = 60,
    intervalMs = 250,
  ): Promise<boolean> {
    for (let i = 0; i < maxAttempts; i++) {
      try {
        const status = await this.sendCommand(0xa3, [0x01], 0xb3, 2000);
        const printProgress = status[2] ?? 0;
        const feedProgress = status[3] ?? 0;
        if (printProgress >= 100 && feedProgress >= 100) return true;
      } catch (error) {
        if (!this.isConnected) throw error; // printer is gone - stop waiting
      }
      await new Promise((r) => setTimeout(r, intervalMs));
    }
    return false;
  }

  // -------------------------------------------------------------------
  // Print task
  // -------------------------------------------------------------------
  private async sendBitmapLabel(bmp: Bitmap, copies = 1): Promise<boolean> {
    if (!this.isConnected) throw new Error("Printer not connected");

    await this.sendCommand(0x21, [this.density], 0x31);
    await this.sendCommand(0x23, [this.labelType], 0x33);
    await this.sendCommand(
      0x01,
      [0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00],
      0x02,
    );
    await this.sendCommand(0x03, [0x01], 0x04);

    const rows = bmp.height;
    const cols = bmp.width;
    await this.sendCommand(
      0x13,
      [
        (rows >> 8) & 0xff,
        rows & 0xff,
        (cols >> 8) & 0xff,
        cols & 0xff,
        (copies >> 8) & 0xff,
        copies & 0xff,
      ],
      0x14,
    );

    for (let y = 0; y < bmp.height; y++) {
      const rowBytes = bmp.rows[y];
      const isEmpty = rowBytes.every((b) => b === 0);
      if (isEmpty) {
        await this.sendOneWay(0x84, [(y >> 8) & 0xff, y & 0xff, 0x01]);
      } else {
        await this.sendOneWay(0x85, [
          (y >> 8) & 0xff,
          y & 0xff,
          0x00,
          0x00,
          0x00,
          0x01,
          ...Array.from(rowBytes),
        ]);
      }
    }

    await this.sendCommand(0xe3, [0x01], 0xe4);
    const finished = await this.pollPrintStatus();

    let acknowledged = false;
    for (let attempt = 0; attempt < 5 && !acknowledged; attempt++) {
      try {
        const res = await this.sendCommand(0xf3, [0x01], 0xf4, 3000);
        if (res[0] === 0x01) acknowledged = true;
      } catch (error) {
        if (!this.isConnected) throw error;
      }
      if (!acknowledged) await new Promise((r) => setTimeout(r, 300));
    }

    if (finished || acknowledged) return true;

    console.log("⚠️ Printer never confirmed that printing finished");
    if (STRICT_PRINT_CONFIRMATION) {
      this.lastError =
        "The printer did not confirm that the label was printed. Check the paper and try again.";
      return false;
    }
    return true;
  }

  // -------------------------------------------------------------------
  // Public print methods
  // -------------------------------------------------------------------
  async printHHQrCode(
    data: QRPrintData,
    customPayload?: string,
  ): Promise<boolean> {
    this.lastError = null;

    if (!this.isConnected) {
      this.lastError = "Printer is not connected.";
      console.error("❌ Printer not connected");
      return false;
    }
    if (this.printing) {
      this.lastError = "A label is already printing.";
      return false;
    }

    this.printing = true;
    try {
      const qrPayload = customPayload ?? buildQRPayload(data);
      console.log("🖨️ QR payload length:", qrPayload.length);

      const { bmp, qrSize, modules, moduleScale } = renderLabelBitmap(
        data,
        qrPayload,
      );

      console.log("📐 Dimensions:", {
        width: bmp.width,
        height: bmp.height,
        qrSize,
        modules,
        moduleScale,
      });

      const ok = await this.sendBitmapLabel(bmp);
      console.log(ok ? "✅ Label printed" : "❌ Label failed");
      return ok;
    } catch (error: any) {
      this.lastError = String(error?.message || error || "Print failed");
      console.error("❌ Failed to print:", error);
      return false;
    } finally {
      this.printing = false;
    }
  }

  // -------------------------------------------------------------------
  // Status and helpers
  // -------------------------------------------------------------------
  private batteryFrom(battery: number[]): number | null {
    const levels = [0, 25, 50, 75, 100];
    return levels[battery[0]] ?? null;
  }

  async getPrinterStatus(): Promise<any> {
    try {
      if (!this.isConnected) return null;
      if (this.printing) {
        return {
          connected: true,
          batteryPercent: this.lastBatteryPercent,
          deviceName: this.connectedDeviceName,
        };
      }
      const battery = await this.sendCommand(0x40, [0x0a], 0x4a, 2000);
      this.lastBatteryPercent = this.batteryFrom(battery);
      return {
        connected: true,
        batteryPercent: this.lastBatteryPercent,
        deviceName: this.connectedDeviceName,
      };
    } catch {
      return { connected: this.isConnected, batteryPercent: null };
    }
  }

  isPrinterConnected(): boolean {
    return this.isConnected;
  }

  getConnectedDevice(): any {
    return this.device
      ? { address: this.device.id, name: this.device.name }
      : null;
  }

  async resetPrinter(): Promise<void> {
    await this.disconnectPrinter();
    console.log("✅ Printer reset");
  }
}

export default new ThermalPrinterService();

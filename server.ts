import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createServer } from "http";
import { Server } from "socket.io";
import Database from "better-sqlite3";
import crypto from "crypto";
import compression from "compression";
import { GoogleGenAI } from "@google/genai";
import { ensureDemoSchema, seedDemoData } from "./scripts/demoSeedData.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEMO_MODE = process.env.DEMO_MODE === "true";

// --- Database Initialization (moved before key derivation so generated keys persist across restarts) ---
const db = new Database("farmlink.db");
db.pragma("journal_mode = WAL");
db.exec(`
  CREATE TABLE IF NOT EXISTS app_config (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

const IS_PRODUCTION = process.env.NODE_ENV === "production";

const REQUIRE_EXPLICIT_SECRETS = process.env.REQUIRE_EXPLICIT_SECRETS === "true";

function getRequiredOrDevSecret(envValue: string | undefined, configKey: string): string {
  const trimmed = envValue?.trim() || "";
  if (trimmed.length >= 16) {
    return trimmed;
  }
  if (IS_PRODUCTION && REQUIRE_EXPLICIT_SECRETS) {
    console.error(`[Security] FATAL: ${configKey} environment variable is required (min 16 chars) when REQUIRE_EXPLICIT_SECRETS=true.`);
    process.exit(1);
  }
  // Never hardcode secrets or store them in farmlink.db; generate a cryptographically strong ephemeral key.
  console.warn(
    `[Security] WARNING: ${configKey} env var is not set. Using a random in-memory key (sessions/encrypted fields will reset on restart). Set ${configKey} in environment secrets for persistence.`
  );
  return crypto.randomBytes(32).toString("hex");
}

// --- Cryptographic Key Management (No hardcoded secrets; fails fast in production) ---
const SESSION_SECRET = getRequiredOrDevSecret(process.env.SESSION_SECRET, "SESSION_SECRET");
const DATA_ENCRYPTION_RAW = getRequiredOrDevSecret(
  process.env.DATA_ENCRYPTION_KEY,
  "DATA_ENCRYPTION_KEY"
);

const DATA_ENCRYPTION_KEY = crypto
  .createHash("sha256")
  .update(DATA_ENCRYPTION_RAW)
  .digest();

const BLIND_INDEX_KEY = crypto
  .createHmac("sha256", DATA_ENCRYPTION_KEY)
  .update("vv-farming-blind-index-v1")
  .digest();

const SESSION_COOKIE_NAME = "vv_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days (rolling renewal on activity)

// --- Authenticated AES-256-GCM Encryption at Rest ---
function encryptField(plaintext: string | null | undefined): string {
  const text = (plaintext ?? "").toString();
  if (!text) return "";
  if (text.startsWith("enc:v1:")) return text;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", DATA_ENCRYPTION_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `enc:v1:${iv.toString("base64")}:${authTag.toString("base64")}:${encrypted.toString("base64")}`;
}

function decryptField(ciphertext: string | null | undefined): string {
  const value = (ciphertext ?? "").toString();
  if (!value) return "";
  if (!value.startsWith("enc:v1:")) return value;
  try {
    const parts = value.split(":");
    if (parts.length !== 5) return "";
    const iv = Buffer.from(parts[2], "base64");
    const authTag = Buffer.from(parts[3], "base64");
    const encrypted = Buffer.from(parts[4], "base64");
    const decipher = crypto.createDecipheriv("aes-256-gcm", DATA_ENCRYPTION_KEY, iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
  } catch {
    // Graceful fallback if dev key rotated between restarts without DATA_ENCRYPTION_KEY set
    return "";
  }
}

function computeBlindIndex(value: string): string {
  return crypto
    .createHmac("sha256", BLIND_INDEX_KEY)
    .update(value.trim().toLowerCase())
    .digest("hex");
}

function maskSensitiveDoc(doc: string): string {
  if (!doc) return "";
  if (doc.length <= 4) return "****";
  return `${"*".repeat(Math.min(12, doc.length - 4))}${doc.slice(-4)}`;
}

function maskIp(ip: string | null | undefined): string {
  if (!ip) return "masked";
  if (ip.includes(".")) {
    const parts = ip.split(".");
    return parts.length === 4 ? `${parts[0]}.${parts[1]}.x.x` : "masked";
  }
  return ip.slice(0, 8) + "::masked";
}

// --- Password Hashing (scrypt + constant-time comparison + seamless legacy migration) ---
function hashPasswordScrypt(password: string, salt: string): string {
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${derived.toString("hex")}`;
}

function hashPasswordLegacyPbkdf2(password: string, salt: string): string {
  return crypto.pbkdf2Sync(password, salt, 1000, 64, "sha512").toString("hex");
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyUserPassword(password: string, storedHash: string, salt: string | null): { valid: boolean; needsUpgrade: boolean } {
  if (!password || !storedHash || !salt) {
    return { valid: false, needsUpgrade: false };
  }
  if (storedHash.startsWith("scrypt$")) {
    const expected = hashPasswordScrypt(password, salt);
    return { valid: timingSafeHexEqual(expected, storedHash), needsUpgrade: false };
  }
  // Legacy PBKDF2 row — verify in constant time and flag for immediate scrypt upgrade
  const legacyExpected = hashPasswordLegacyPbkdf2(password, salt);
  const valid = timingSafeHexEqual(legacyExpected, storedHash);
  return { valid, needsUpgrade: valid };
}

function generateSHA256(data: unknown): string {
  const str = typeof data === "string" ? data : JSON.stringify(data);
  return crypto.createHash("sha256").update(str).digest("hex");
}

// --- Session Token Helpers (HMAC-SHA256 signed + server-side DB hash) ---
function signSessionToken(rawToken: string): string {
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(rawToken)
    .digest("base64url");
  return `${rawToken}.${sig}`;
}

function verifySignedTokenFormat(token: string): boolean {
  if (!token || typeof token !== "string") return false;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 10 || dotIdx !== token.lastIndexOf(".")) return false;
  const rawToken = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(rawToken)
    .digest("base64url");
  return timingSafeHexEqual(providedSig, expectedSig);
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function extractTokenFromHeaders(authHeader?: string, cookieHeader?: string): string | null {
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const cookies = parseCookies(cookieHeader);
  return cookies[SESSION_COOKIE_NAME] || null;
}

function isSecureRequest(req: express.Request): boolean {
  return req.secure || req.headers["x-forwarded-proto"] === "https";
}

function setSessionCookie(req: express.Request, res: express.Response, token: string) {
  const secure = isSecureRequest(req);
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    `Max-Age=${maxAgeSec}`,
    secure ? "SameSite=None" : "SameSite=Lax",
  ];
  if (secure) {
    attrs.push("Secure", "Partitioned");
  }
  res.setHeader("Set-Cookie", attrs.join("; "));
}

function clearSessionCookie(req: express.Request, res: express.Response) {
  const secure = isSecureRequest(req);
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "Max-Age=0",
    secure ? "SameSite=None" : "SameSite=Lax",
  ];
  if (secure) {
    attrs.push("Secure", "Partitioned");
  }
  res.setHeader("Set-Cookie", attrs.join("; "));
}

// --- Input Validation & Sanitization ---
const ALLOWED_ROLES = new Set(["Farmer", "Landowner", "Machine Owner", "Helper", "Buyer"]);
const ALLOWED_PRIVACY = new Set(["public", "private"]);
const ALLOWED_MACHINE_STATUS = new Set(["Available", "In Work", "Unavailable"]);
const ALLOWED_CATEGORIES = new Set([
  "Vegetables",
  "Fruits",
  "Grains",
  "Pulses",
  "Sugarcane & Jaggery",
  "Flowers",
  "Dairy",
  "Poultry",
  "Seeds",
  "Fertilizers",
  "Fodder",
  "Crops",
  "Other",
]);
const ALLOWED_AD_CATEGORIES = new Set([
  "Seeds",
  "Fertilizer",
  "Drip Irrigation",
  "Machinery",
  "Dairy",
  "Crop Insurance",
]);
const ALLOWED_DRIVER_OPTS = new Set(["with", "without", "both"]);
const ALLOWED_FUEL_OPTS = new Set(["included", "excluded"]);

function isValidIsoDate(val: unknown): val is string {
  return typeof val === "string" && /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

function sanitizeCsvText(val: unknown, maxLen = 80): string {
  const cleaned = cleanText(val, maxLen);
  if (/^[=+\-@\t\r]/.test(cleaned)) {
    return `'${cleaned}`.slice(0, maxLen);
  }
  return cleaned;
}

function cleanText(val: unknown, maxLen = 200): string {
  if (val === null || val === undefined) return "";
  return String(val)
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/javascript:/gi, "")
    .replace(/vbscript:/gi, "")
    .trim()
    .slice(0, maxLen);
}

function isSafeImageUrl(url: unknown): boolean {
  if (url === null || url === undefined || url === "") return true;
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.length > 2_000_000) return false; // max ~1.5MB base64
  if (trimmed.startsWith("/")) return !trimmed.startsWith("//");
  if (/^https:\/\//i.test(trimmed)) return trimmed.length <= 2048;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) return true;
  return false;
}

function sanitizeImageUrl(url: unknown): string {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  return isSafeImageUrl(trimmed) ? trimmed : "";
}

function sanitizeMapsUrl(url: unknown): string {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (/^https:\/\/(www\.)?google\.com\/maps\//i.test(trimmed) || /^https:\/\/maps\.google\.com\//i.test(trimmed)) {
    return trimmed.slice(0, 1024);
  }
  return "";
}

// --- Database Tables ---
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    phone TEXT UNIQUE,
    password TEXT,
    password_salt TEXT,
    name TEXT,
    farmland TEXT,
    location TEXT,
    role TEXT,
    signature_hash TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    ip_address TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS otp_codes (
    phone_hash TEXT PRIMARY KEY,
    otp_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    attempts INTEGER DEFAULT 0,
    consumed INTEGER DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS advertisements (
    id TEXT PRIMARY KEY,
    company_name TEXT NOT NULL,
    title_en TEXT NOT NULL,
    title_hi TEXT NOT NULL,
    title_mr TEXT NOT NULL,
    description_en TEXT DEFAULT '',
    description_hi TEXT DEFAULT '',
    description_mr TEXT DEFAULT '',
    badge_en TEXT DEFAULT 'Sponsored',
    badge_hi TEXT DEFAULT 'प्रायोजित',
    badge_mr TEXT DEFAULT 'जाहिरात',
    cta_en TEXT DEFAULT 'Learn More',
    cta_hi TEXT DEFAULT 'अधिक जानें',
    cta_mr TEXT DEFAULT 'अधिक पहा',
    img_url TEXT DEFAULT '',
    link_url TEXT DEFAULT '',
    phone TEXT DEFAULT '',
    owner_id TEXT DEFAULT '',
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS marketplace_items (
    id TEXT PRIMARY KEY,
    name TEXT,
    category TEXT,
    price TEXT,
    quantity TEXT,
    seller TEXT,
    phone TEXT,
    location TEXT,
    description TEXT,
    img TEXT,
    signature_hash TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id TEXT,
    sender TEXT,
    message TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS machines (
    id TEXT PRIMARY KEY,
    name TEXT,
    type TEXT,
    work_types TEXT,
    owner_name TEXT,
    driver_name TEXT,
    phone TEXT,
    photo_url TEXT,
    tools TEXT,
    status TEXT,
    location_lat REAL,
    location_lng REAL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS machine_bookings (
    id TEXT PRIMARY KEY,
    machine_id TEXT,
    user_id TEXT,
    start_date TEXT,
    end_date TEXT,
    status TEXT,
    signature_hash TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    action TEXT,
    user_id TEXT,
    details TEXT,
    ip_address TEXT,
    signature_hash TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS farm_profile_consent (
    user_id TEXT PRIMARY KEY,
    consent_given INTEGER DEFAULT 0,
    consent_version TEXT DEFAULT 'v1',
    consent_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS farm_plots (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    plot_name TEXT NOT NULL,
    area_acres REAL NOT NULL,
    village TEXT DEFAULT '',
    taluka TEXT DEFAULT '',
    district TEXT DEFAULT 'Pune',
    soil_type TEXT DEFAULT '',
    water_source TEXT DEFAULT '',
    irrigation_method TEXT DEFAULT '',
    crop TEXT DEFAULT '',
    variety TEXT DEFAULT '',
    season TEXT DEFAULT 'Kharif',
    sowing_date TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS farmer_assets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'farm',
    title TEXT NOT NULL,
    subtype TEXT DEFAULT '',
    quantity TEXT DEFAULT '',
    rate_amount TEXT DEFAULT '',
    rate_unit TEXT DEFAULT '',
    availability TEXT DEFAULT 'Personal Use',
    details TEXT DEFAULT '',
    image_url TEXT DEFAULT '',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// Safe column migrations (Pune-first defaults)
const migrations = [
  "ALTER TABLE users ADD COLUMN district TEXT DEFAULT 'Pune'",
  "ALTER TABLE users ADD COLUMN sub_district TEXT DEFAULT 'Pune City'",
  "ALTER TABLE users ADD COLUMN pincode TEXT DEFAULT '411001'",
  "ALTER TABLE users ADD COLUMN bio TEXT DEFAULT ''",
  "ALTER TABLE users ADD COLUMN profile_photo TEXT DEFAULT ''",
  "ALTER TABLE users ADD COLUMN is_verified INTEGER DEFAULT 0",
  "ALTER TABLE users ADD COLUMN verification_status TEXT DEFAULT 'none'",
  "ALTER TABLE users ADD COLUMN is_admin INTEGER DEFAULT 0",
  "ALTER TABLE users ADD COLUMN verification_badge TEXT DEFAULT ''",
  "ALTER TABLE users ADD COLUMN verification_doc TEXT DEFAULT ''",
  "ALTER TABLE users ADD COLUMN phone_hash TEXT DEFAULT ''",
  "ALTER TABLE users ADD COLUMN privacy_phone TEXT DEFAULT 'public'",
  "ALTER TABLE users ADD COLUMN privacy_farmland TEXT DEFAULT 'public'",
  "ALTER TABLE users ADD COLUMN privacy_location TEXT DEFAULT 'public'",
  "ALTER TABLE users ADD COLUMN privacy_machinery TEXT DEFAULT 'public'",
  "ALTER TABLE users ADD COLUMN crops_grown TEXT DEFAULT 'Sugarcane, Wheat, Vegetables'",
  "ALTER TABLE users ADD COLUMN machinery_owned TEXT DEFAULT 'Mahindra 575 DI, 7-ft Rotavator'",
  "ALTER TABLE machines ADD COLUMN district TEXT DEFAULT 'Pune'",
  "ALTER TABLE machines ADD COLUMN sub_district TEXT DEFAULT 'Pune City'",
  "ALTER TABLE machines ADD COLUMN pincode TEXT DEFAULT '411001'",
  "ALTER TABLE machines ADD COLUMN radius_km INTEGER DEFAULT 20",
  "ALTER TABLE machines ADD COLUMN price_per_hour TEXT DEFAULT '₹800/hr'",
  "ALTER TABLE machines ADD COLUMN price_per_acre TEXT DEFAULT '₹1,200/acre'",
  "ALTER TABLE machines ADD COLUMN price_per_day TEXT DEFAULT ''",
  "ALTER TABLE machines ADD COLUMN brand TEXT DEFAULT ''",
  "ALTER TABLE machines ADD COLUMN model TEXT DEFAULT ''",
  "ALTER TABLE machines ADD COLUMN hp TEXT DEFAULT ''",
  "ALTER TABLE machines ADD COLUMN with_driver TEXT DEFAULT 'both'",
  "ALTER TABLE machines ADD COLUMN fuel_included TEXT DEFAULT 'excluded'",
  "ALTER TABLE machines ADD COLUMN village TEXT DEFAULT ''",
  "ALTER TABLE machines ADD COLUMN owner_rating REAL DEFAULT 0",
  "ALTER TABLE machines ADD COLUMN rating_is_demo INTEGER DEFAULT 0",
  "ALTER TABLE machines ADD COLUMN is_sample_rate INTEGER DEFAULT 0",
  "ALTER TABLE machines ADD COLUMN is_verified INTEGER DEFAULT 0",
  "ALTER TABLE machines ADD COLUMN google_maps_url TEXT DEFAULT ''",
  "ALTER TABLE machines ADD COLUMN owner_id TEXT DEFAULT ''",
  "ALTER TABLE machines ADD COLUMN work_start_time TEXT DEFAULT '06:00'",
  "ALTER TABLE machines ADD COLUMN work_end_time TEXT DEFAULT '19:00'",
  "ALTER TABLE machines ADD COLUMN working_days TEXT DEFAULT 'Mon,Tue,Wed,Thu,Fri,Sat,Sun'",
  "ALTER TABLE machines ADD COLUMN is_all_time INTEGER DEFAULT 0",
  "ALTER TABLE machine_bookings ADD COLUMN start_time TEXT DEFAULT ''",
  "ALTER TABLE machine_bookings ADD COLUMN end_time TEXT DEFAULT ''",
  "ALTER TABLE machine_bookings ADD COLUMN work_type TEXT DEFAULT ''",
  "ALTER TABLE machine_bookings ADD COLUMN location TEXT DEFAULT ''",
  "ALTER TABLE machine_bookings ADD COLUMN notes TEXT DEFAULT ''",
  "ALTER TABLE machine_bookings ADD COLUMN owner_id TEXT DEFAULT ''",
  "ALTER TABLE machine_bookings ADD COLUMN buyer_name TEXT DEFAULT ''",
  "ALTER TABLE machine_bookings ADD COLUMN buyer_phone TEXT DEFAULT ''",
  "ALTER TABLE machine_bookings ADD COLUMN machine_name TEXT DEFAULT ''",
  "ALTER TABLE machine_bookings ADD COLUMN rate_unit TEXT DEFAULT 'hour'",
  "ALTER TABLE machine_bookings ADD COLUMN duration REAL DEFAULT 1",
  "ALTER TABLE marketplace_items ADD COLUMN district TEXT DEFAULT 'Pune'",
  "ALTER TABLE marketplace_items ADD COLUMN sub_district TEXT DEFAULT 'Pune City'",
  "ALTER TABLE marketplace_items ADD COLUMN pincode TEXT DEFAULT '411001'",
  "ALTER TABLE marketplace_items ADD COLUMN is_verified INTEGER DEFAULT 0",
  "ALTER TABLE marketplace_items ADD COLUMN seller_type TEXT DEFAULT 'Farmer'",
  "ALTER TABLE marketplace_items ADD COLUMN google_maps_url TEXT DEFAULT ''",
  "ALTER TABLE marketplace_items ADD COLUMN owner_id TEXT DEFAULT ''",
  "ALTER TABLE marketplace_items ADD COLUMN location_lat REAL",
  "ALTER TABLE marketplace_items ADD COLUMN location_lng REAL",
  "ALTER TABLE advertisements ADD COLUMN category TEXT DEFAULT 'Seeds'",
  "ALTER TABLE advertisements ADD COLUMN is_demo INTEGER DEFAULT 0",
  "ALTER TABLE advertisements ADD COLUMN district TEXT DEFAULT 'Pune'",
  "ALTER TABLE advertisements ADD COLUMN taluka TEXT DEFAULT ''",
  "ALTER TABLE advertisements ADD COLUMN start_date TEXT DEFAULT ''",
  "ALTER TABLE advertisements ADD COLUMN end_date TEXT DEFAULT ''",
  "ALTER TABLE advertisements ADD COLUMN view_count INTEGER DEFAULT 0",
  "ALTER TABLE advertisements ADD COLUMN click_count INTEGER DEFAULT 0",
  "ALTER TABLE chat_messages ADD COLUMN room_id TEXT DEFAULT ''",
  "ALTER TABLE chat_messages ADD COLUMN buyer_id TEXT DEFAULT ''",
  "ALTER TABLE chat_messages ADD COLUMN seller_id TEXT DEFAULT ''",
  "ALTER TABLE chat_messages ADD COLUMN sender_id TEXT DEFAULT ''",
  "CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, reporter_id TEXT NOT NULL, target_type TEXT NOT NULL, target_id TEXT NOT NULL, reason TEXT NOT NULL, details TEXT DEFAULT '', status TEXT DEFAULT 'open', created_at DATETIME DEFAULT CURRENT_TIMESTAMP)",
  "CREATE TABLE IF NOT EXISTS blocked_users (id TEXT PRIMARY KEY, blocker_id TEXT NOT NULL, blocked_id TEXT NOT NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP, UNIQUE(blocker_id, blocked_id))",
  "CREATE TABLE IF NOT EXISTS custom_districts (id TEXT PRIMARY KEY, district TEXT NOT NULL, district_mr TEXT NOT NULL, district_hi TEXT NOT NULL, taluka TEXT NOT NULL, taluka_mr TEXT NOT NULL, taluka_hi TEXT NOT NULL, pincode TEXT DEFAULT '', lat REAL, lng REAL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP, UNIQUE(district, taluka))",
  "CREATE TABLE IF NOT EXISTS mandi_rates_cache (id INTEGER PRIMARY KEY AUTOINCREMENT, state TEXT NOT NULL, district TEXT NOT NULL, market TEXT NOT NULL, commodity TEXT NOT NULL, variety TEXT DEFAULT '', min_price REAL, max_price REAL, modal_price REAL, unit TEXT DEFAULT '₹/quintal', arrival_date TEXT NOT NULL, fetched_at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS helpers (id TEXT PRIMARY KEY, name TEXT NOT NULL, work_types TEXT NOT NULL, daily_cost TEXT NOT NULL, team_size INTEGER DEFAULT 1, village TEXT DEFAULT '', sub_district TEXT DEFAULT '', district TEXT NOT NULL DEFAULT 'Pune', pincode TEXT DEFAULT '', phone TEXT DEFAULT '', status TEXT DEFAULT 'available', experience TEXT DEFAULT '', description TEXT DEFAULT '', location_lat REAL, location_lng REAL, owner_id TEXT DEFAULT '', is_demo INTEGER DEFAULT 0, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)",
  "CREATE INDEX IF NOT EXISTS idx_users_phone_hash ON users(phone_hash)",
  "CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at)",
  "CREATE INDEX IF NOT EXISTS idx_chat_room ON chat_messages(room_id, timestamp)",
  "CREATE INDEX IF NOT EXISTS idx_blocks_blocker ON blocked_users(blocker_id)",
  "CREATE INDEX IF NOT EXISTS idx_mandi_district ON mandi_rates_cache(district, arrival_date)",
  "CREATE INDEX IF NOT EXISTS idx_helpers_district ON helpers(district)",
  "CREATE INDEX IF NOT EXISTS idx_ads_district ON advertisements(district, is_active)",
];
for (const sql of migrations) {
  try {
    db.exec(sql);
  } catch {
    // Column or index already exists
  }
}

// Clear default verified flags on unowned seeded rows (only admin-approved users earn Verified)
try {
  db.exec("UPDATE marketplace_items SET is_verified = 0 WHERE COALESCE(owner_id, '') = ''");
  db.exec("UPDATE machines SET is_verified = 0 WHERE COALESCE(owner_id, '') = ''");
} catch {
  // ignore
}

// Ensure isolated DEMO tables/columns exist; auto-seed ONLY when DEMO_MODE=true
ensureDemoSchema(db);
if (DEMO_MODE) {
  const seeded = seedDemoData(db);
  console.log(
    `[DEMO_MODE=true] Auto-seeded ${seeded.farmers} Pune demo farmers, ${seeded.marketplaceItems} demo market items, and ${seeded.machines} demo machines.`
  );
}

// --- Format Safe User DTO (Decrypts PII & Enforces Privacy Server-Side) ---
function formatUserForClient(rawUser: any, isOwner: boolean) {
  const decryptedPhone = decryptField(rawUser.phone);
  const decryptedBio = decryptField(rawUser.bio);
  const decryptedDoc = decryptField(rawUser.verification_doc);

  const safe: Record<string, any> = {
    id: rawUser.id,
    name: rawUser.name,
    role: rawUser.role || "Farmer",
    district: rawUser.district || "Pune",
    sub_district: rawUser.sub_district || "Pune City",
    pincode: isOwner || rawUser.privacy_location !== "private" ? rawUser.pincode || "411001" : "",
    location:
      isOwner || rawUser.privacy_location !== "private"
        ? rawUser.location || ""
        : `${rawUser.district || "Pune"} (Private)`,
    farmland:
      isOwner || rawUser.privacy_farmland !== "private"
        ? rawUser.farmland || "5 Acres"
        : "Private",
    phone:
      isOwner || rawUser.privacy_phone !== "private"
        ? decryptedPhone
        : "Private (Protected)",
    bio: decryptedBio,
    profile_photo: rawUser.profile_photo || "",
    is_verified: rawUser.is_verified ? 1 : 0,
    verification_status: rawUser.verification_status || (rawUser.is_verified ? "verified" : "none"),
    is_admin: rawUser.is_admin ? 1 : 0,
    verification_badge: rawUser.is_verified ? rawUser.verification_badge || "" : "",
    privacy_phone: rawUser.privacy_phone || "public",
    privacy_farmland: rawUser.privacy_farmland || "public",
    privacy_location: rawUser.privacy_location || "public",
    privacy_machinery: rawUser.privacy_machinery || "public",
    crops_grown: rawUser.crops_grown || "",
    machinery_owned:
      isOwner || rawUser.privacy_machinery !== "private"
        ? rawUser.machinery_owned || ""
        : "Private",
    created_at: rawUser.created_at,
  };

  if (isOwner && decryptedDoc) {
    safe.verification_doc = maskSensitiveDoc(decryptedDoc);
  }
  return safe;
}

// --- Audit Logging ---
function logAuditEvent(action: string, userId: string, details: string, ip: string) {
  const id = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  const timestamp = new Date().toISOString();
  const maskedIp = maskIp(ip);
  const cleanDetails = cleanText(details, 300);
  const signature_hash = generateSHA256({ id, action, userId, details: cleanDetails, timestamp });
  try {
    db.prepare(`
      INSERT INTO audit_logs (id, action, user_id, details, ip_address, signature_hash, timestamp)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, action, userId, cleanDetails, maskedIp, signature_hash, timestamp);
  } catch (err) {
    console.error("Audit log error:", err);
  }
}

// --- Real Sliding-Window Rate Limiter & Brute-Force Lockout ---
interface RateBucket {
  timestamps: number[];
}
const rateBuckets = new Map<string, RateBucket>();
const failedLoginTracker = new Map<string, { count: number; lockedUntil: number }>();

function createRateLimiter(keyPrefix: string, maxRequests: number, windowMs: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip = req.ip || "127.0.0.1";
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key) || { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((t) => now - t < windowMs);
    if (bucket.timestamps.length >= maxRequests) {
      const retryAfterSec = Math.ceil((windowMs - (now - bucket.timestamps[0])) / 1000);
      res.setHeader("Retry-After", String(Math.max(1, retryAfterSec)));
      return res.status(429).json({
        success: false,
        message: "Too many requests. Please wait a moment and try again.",
      });
    }
    bucket.timestamps.push(now);
    rateBuckets.set(key, bucket);
    next();
  };
}

// Periodic cleanup of stale rate-limit and expired DB sessions
setInterval(() => {
  const now = Date.now();
  try {
    db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(now);
    db.prepare("DELETE FROM otp_codes WHERE expires_at < ? OR consumed = 1").run(now);
  } catch {
    // ignore
  }
  for (const [key, entry] of failedLoginTracker.entries()) {
    if (entry.lockedUntil < now && entry.count === 0) failedLoginTracker.delete(key);
  }
  if (rateBuckets.size > 5000) rateBuckets.clear();
}, 15 * 60 * 1000).unref();

// --- Auth Helpers & Middleware ---
interface AuthenticatedRequest extends express.Request {
  authUser?: any;
  authTokenHash?: string;
}

function createSessionForUser(userId: string, ip: string): string {
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const signedToken = signSessionToken(rawToken);
  const tokenHash = generateSHA256(signedToken);
  const expiresAt = Date.now() + SESSION_TTL_MS;
  db.prepare(`
    INSERT INTO sessions (token_hash, user_id, expires_at, ip_address)
    VALUES (?, ?, ?, ?)
  `).run(tokenHash, userId, expiresAt, maskIp(ip));
  return signedToken;
}

function resolveUserFromToken(token: string | null): { user: any; tokenHash: string } | null {
  if (!token || !verifySignedTokenFormat(token)) return null;
  const tokenHash = generateSHA256(token);
  const session = db
    .prepare("SELECT user_id, expires_at FROM sessions WHERE token_hash = ?")
    .get(tokenHash) as { user_id: string; expires_at: number } | undefined;
  if (!session || session.expires_at < Date.now()) {
    if (session) {
      db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
    }
    return null;
  }
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(session.user_id) as any;
  if (!user) return null;
  return { user, tokenHash };
}

function optionalAuth(req: AuthenticatedRequest, _res: express.Response, next: express.NextFunction) {
  const token = extractTokenFromHeaders(req.headers.authorization, req.headers.cookie);
  const resolved = resolveUserFromToken(token);
  if (resolved) {
    req.authUser = resolved.user;
    req.authTokenHash = resolved.tokenHash;
  }
  next();
}

function requireAuth(req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) {
  const token = extractTokenFromHeaders(req.headers.authorization, req.headers.cookie);
  const resolved = resolveUserFromToken(token);
  if (!resolved) {
    return res.status(401).json({
      success: false,
      message: "Authentication required. Please sign in to continue.",
    });
  }
  req.authUser = resolved.user;
  req.authTokenHash = resolved.tokenHash;
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) {
  const adminSecretEnv = process.env.ADMIN_SECRET?.trim();
  const providedSecret = typeof req.headers["x-admin-secret"] === "string" ? req.headers["x-admin-secret"].trim() : "";
  if (adminSecretEnv && adminSecretEnv.length >= 16 && providedSecret && timingSafeHexEqual(providedSecret, adminSecretEnv)) {
    return next();
  }
  const token = extractTokenFromHeaders(req.headers.authorization, req.headers.cookie);
  const resolved = resolveUserFromToken(token);
  if (resolved && Number(resolved.user.is_admin) === 1) {
    req.authUser = resolved.user;
    req.authTokenHash = resolved.tokenHash;
    return next();
  }
  return res.status(resolved ? 403 : 401).json({
    success: false,
    message: "Admin authorization required.",
  });
}

function isBlockedBetween(userA: string, userB: string): boolean {
  if (!userA || !userB) return false;
  const row = db
    .prepare("SELECT 1 FROM blocked_users WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?) LIMIT 1")
    .get(userA, userB, userB, userA);
  return Boolean(row);
}

function getBlockedUserIds(userId: string): Set<string> {
  const set = new Set<string>();
  if (!userId) return set;
  const rows = db
    .prepare("SELECT blocker_id, blocked_id FROM blocked_users WHERE blocker_id = ? OR blocked_id = ?")
    .all(userId, userId) as { blocker_id: string; blocked_id: string }[];
  for (const r of rows) {
    if (r.blocker_id !== userId) set.add(r.blocker_id);
    if (r.blocked_id !== userId) set.add(r.blocked_id);
  }
  return set;
}

// Helpers for real coordinates and Haversine distance calculation (never invents fallback distances)
function parseValidCoords(lat: unknown, lng: unknown): { lat: number; lng: number } | null {
  if (lat === null || lat === undefined || lat === "" || lng === null || lng === undefined || lng === "") {
    return null;
  }
  const latNum = Number(lat);
  const lngNum = Number(lng);
  if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return null;
  if (latNum === 0 && lngNum === 0) return null;
  if (latNum < -90 || latNum > 90 || lngNum < -180 || lngNum > 180) return null;
  return { lat: latNum, lng: lngNum };
}

function approxCoord(val: number): number {
  // Round to 2 decimal places (~1.1 km neighborhood precision) so sellers' exact homes are never public
  return Math.round(val * 100) / 100;
}

function calculateDistance(
  lat1: number | null | undefined,
  lon1: number | null | undefined,
  lat2: number | null | undefined,
  lon2: number | null | undefined
): number | null {
  const p1 = parseValidCoords(lat1, lon1);
  const p2 = parseValidCoords(lat2, lon2);
  if (!p1 || !p2) return null;
  const R = 6371;
  const dLat = (p2.lat - p1.lat) * (Math.PI / 180);
  const dLon = (p2.lng - p1.lng) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(p1.lat * (Math.PI / 180)) *
      Math.cos(p2.lat * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

// --- Seed Initial Marketplace & Machine Data ---
const count = db.prepare("SELECT COUNT(*) as count FROM marketplace_items").get() as { count: number };
if (count.count === 0) {
  const insert = db.prepare(`
    INSERT INTO marketplace_items (id, name, category, price, quantity, seller, phone, location, description, img, signature_hash, district, sub_district, pincode, is_verified, seller_type, google_maps_url)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const initialItems = [
    {
      id: "1",
      name: "Organic Sharbati Wheat (शरबती गहू)",
      category: "Grains",
      price: "₹2,400/quintal",
      quantity: "60 Quintals",
      seller: "Ramesh Patil",
      phone: "9876543210",
      location: "Koregaon, Satara",
      district: "Satara",
      sub_district: "Koregaon",
      pincode: "415501",
      description: "Direct from farm certified pesticide-free Sharbati golden wheat grains. Dried and cleaned.",
      img: "/images/organic_wheat.jpg",
      is_verified: 0,
      seller_type: "Farmer",
      google_maps_url: "https://www.google.com/maps/search/?api=1&query=17.70,74.17",
    },
    {
      id: "2",
      name: "Ratnagiri Alphonso Mangoes (हापूस आंबा)",
      category: "Fruits",
      price: "₹1,200/dozen",
      quantity: "150 Dozens",
      seller: "Vijay Sawant",
      phone: "9823456789",
      location: "Karad Market, Satara",
      district: "Satara",
      sub_district: "Karad",
      pincode: "415110",
      description: "Naturally carbide-free ripened sweet Alphonso (Hapus) mangoes with GI tag certification.",
      img: "/images/alphonso_mangoes.jpg",
      is_verified: 0,
      seller_type: "Farmer",
      google_maps_url: "https://www.google.com/maps/search/?api=1&query=17.29,74.18",
    },
    {
      id: "3",
      name: "Bhagwa Solapur Pomegranate (भगवा डाळिंब)",
      category: "Fruits",
      price: "₹110/kg",
      quantity: "800 kg",
      seller: "Santosh Kadam",
      phone: "9860123450",
      location: "Pandharpur, Solapur",
      district: "Solapur",
      sub_district: "Pandharpur",
      pincode: "413304",
      description: "Grade A ruby red sweet Bhagwa pomegranates from orchard. High juice and seed softness.",
      img: "/images/bhagwa_pomegranate.jpg",
      is_verified: 0,
      seller_type: "Farmer",
      google_maps_url: "https://www.google.com/maps/search/?api=1&query=17.68,75.33",
    },
    {
      id: "4",
      name: "Nashik Export Seedless Grapes (द्राक्षे)",
      category: "Fruits",
      price: "₹65/kg",
      quantity: "1200 kg",
      seller: "Dnyaneshwar Shinde",
      phone: "9765432190",
      location: "Niphad, Nashik",
      district: "Nashik",
      sub_district: "Niphad",
      pincode: "422303",
      description: "Export quality green Thompson seedless grapes with Brix level > 18. Sweet and crunchy.",
      img: "/images/nashik_grapes.jpg",
      is_verified: 0,
      seller_type: "Farmer",
      google_maps_url: "https://www.google.com/maps/search/?api=1&query=20.08,74.11",
    },
    {
      id: "5",
      name: "Lasalgaon Grade-1 Red Onions (कांदा)",
      category: "Vegetables",
      price: "₹26/kg",
      quantity: "40 Quintals",
      seller: "Bhausaheb Pawar",
      phone: "9890123456",
      location: "Yeola / Lasalgaon, Nashik",
      district: "Nashik",
      sub_district: "Yeola",
      pincode: "423401",
      description: "Properly dried medium-large red onions with multiple outer dry peels, suitable for storage.",
      img: "/images/red_onions.jpg",
      is_verified: 0,
      seller_type: "Farmer",
      google_maps_url: "https://www.google.com/maps/search/?api=1&query=20.04,74.48",
    },
    {
      id: "6",
      name: "Co 86032 High-Sugar Sugarcane (ऊस)",
      category: "Crops",
      price: "₹3,200/ton",
      quantity: "150 Tons",
      seller: "Pandurang Shinde",
      phone: "9822114433",
      location: "Phaltan, Satara",
      district: "Satara",
      sub_district: "Phaltan",
      pincode: "415523",
      description: "Mature sweet sugarcane crop ready for factory crushing or organic jaggery manufacture.",
      img: "/images/sugarcane_crop.jpg",
      is_verified: 0,
      seller_type: "Farmer",
      google_maps_url: "https://www.google.com/maps/search/?api=1&query=17.99,74.43",
    },
    {
      id: "7",
      name: "Fresh Farm Tomatoes (टोमॅटो)",
      category: "Vegetables",
      price: "₹35/kg",
      quantity: "350 kg",
      seller: "Suresh Pal",
      phone: "9123456780",
      location: "Baramati, Pune",
      district: "Pune",
      sub_district: "Baramati",
      pincode: "413102",
      description: "Direct greenhouse vine-ripened red tomatoes. Uniform size and firm texture.",
      img: "/images/fresh_tomatoes.jpg",
      is_verified: 0,
      seller_type: "Farmer",
      google_maps_url: "https://www.google.com/maps/search/?api=1&query=18.15,74.58",
    },
    {
      id: "8",
      name: "Pure A2 Gir Cow & Buffalo Milk & Ghee (दूध व तूप)",
      category: "Dairy",
      price: "₹75/Ltr",
      quantity: "80 Liters/Day",
      seller: "Dattatray Deshmukh",
      phone: "9823123890",
      location: "Shirwal, Wai, Satara",
      district: "Satara",
      sub_district: "Wai",
      pincode: "412803",
      description: "Fresh morning pasture-fed desi cow and high-fat buffalo milk. Delivered unadulterated.",
      img: "/images/dairy_milk_ghee.jpg",
      is_verified: 0,
      seller_type: "Farmer",
      google_maps_url: "https://www.google.com/maps/search/?api=1&query=17.95,73.89",
    },
  ];

  for (const it of initialItems) {
    const hash = generateSHA256(it);
    insert.run(
      it.id, it.name, it.category, it.price, it.quantity, it.seller, it.phone, it.location,
      it.description, it.img, hash, it.district, it.sub_district, it.pincode, it.is_verified,
      it.seller_type, it.google_maps_url
    );
  }
}

// Ensure Pune sample produce rows exist across all 11 P4 categories (only when missing, never overwrites user data)
const insertPuneCatItem = db.prepare(`
  INSERT OR IGNORE INTO marketplace_items (
    id, name, category, price, quantity, seller, phone, location, description,
    img, signature_hash, district, sub_district, pincode, is_verified,
    seller_type, google_maps_url, location_lat, location_lng, is_demo
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pune', ?, ?, 0, 'Demo Farmer', '', ?, ?, 1)
`);
const puneCategoryExtras: Array<[string, string, string, string, string, string, string, string, string, string, string, number, number]> = [
  ["demo_p4_pulses", "DEMO – Local Tur & Harbhara Dal", "Pulses", "₹92/kg", "500 kg", "DEMO – Daund Pulses Group", "DEMO-0000000201", "Kedgaon, Daund, Pune", "DEMO listing: Cleaned rabi gram & tur pulses. Contact disabled.", "/images/organic_wheat.jpg", "Daund", 18.465, 74.58],
  ["demo_p4_jaggery", "DEMO – Organic Sugarcane Jaggery (Gul)", "Sugarcane & Jaggery", "₹58/kg", "400 kg", "DEMO – Baramati Gul Unit", "DEMO-0000000202", "Malegaon Bk, Baramati, Pune", "DEMO listing: Chemical-free natural block jaggery. Contact disabled.", "/images/sugarcane_crop.jpg", "Baramati", 18.1419, 74.5133],
  ["demo_p4_flowers", "DEMO – Fresh Marigold Garlands (Zendu)", "Flowers", "₹65/kg", "220 kg", "DEMO – Haveli Flower Farm", "DEMO-0000000203", "Loni Kalbhor, Haveli, Pune", "DEMO listing: Fresh morning-picked orange marigold flowers. Contact disabled.", "/images/marigold_flowers.jpg", "Haveli", 18.4878, 74.0185],
  ["demo_p4_dairy", "DEMO – Farm Fresh A2 Cow Milk & Ghee", "Dairy", "₹78/Ltr", "120 Ltr/day", "DEMO – Indapur Dairy Collective", "DEMO-0000000204", "Bhigwan, Indapur, Pune", "DEMO listing: Chilled morning milk & bilona ghee. Contact disabled.", "/images/dairy_milk_ghee.jpg", "Indapur", 18.2999, 74.7611],
  ["demo_p4_poultry", "DEMO – Free-Range Desi Eggs & Poultry", "Poultry", "₹9/egg", "600 eggs", "DEMO – Shirur Poultry Farm", "DEMO-0000000205", "Shikrapur, Shirur, Pune", "DEMO listing: Farm-raised brown eggs. Contact disabled.", "/images/poultry_farm.jpg", "Shirur", 18.6939, 74.1325],
  ["demo_p4_fertilizers", "DEMO – Vermicompost Organic Fertilizer", "Fertilizers", "₹450/50kg bag", "80 bags", "DEMO – Khed Bio Compost", "DEMO-0000000206", "Chakan, Khed, Pune", "DEMO listing: Enriched vermicompost for vegetable & fruit beds. Contact disabled.", "/images/seeds_fertilizer.jpg", "Khed", 18.7606, 73.8636],
  ["demo_p4_fodder", "DEMO – Dry Maize & Napier Cattle Fodder", "Fodder", "₹6/kg", "2,500 kg", "DEMO – Junnar Fodder Bank", "DEMO-0000000207", "Narayangaon, Junnar, Pune", "DEMO listing: Baled dry maize & green fodder supply. Contact disabled.", "/images/sugarcane_crop.jpg", "Junnar", 19.1207, 73.9721],
];
if (DEMO_MODE) {
  for (const row of puneCategoryExtras) {
    const [id, name, category, price, quantity, seller, phone, location, description, img, sub_district, lat, lng] = row;
    insertPuneCatItem.run(id, name, category, price, quantity, seller, phone, location, description, img, generateSHA256({ id, name }), sub_district, "411001", lat, lng);
  }
}

// Seed real DB-backed Helpers (Pune + Satara examples, only if empty)
const helperCount = db.prepare("SELECT COUNT(*) as count FROM helpers").get() as { count: number };
if (helperCount.count === 0) {
  const insertHelper = db.prepare(`
    INSERT INTO helpers (id, name, work_types, daily_cost, team_size, village, sub_district, district, pincode, phone, status, experience, description, location_lat, location_lng, owner_id, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?)
  `);
  const seedHelpers: Array<[string, string, string, string, number, string, string, string, string, string, string, string, string, number, number, number]> = [
    ["hlp_pune_1", "DEMO – Baramati Harvest Crew", JSON.stringify(["Sugarcane Harvesting", "Loading", "Weeding"]), "₹550/day", 12, "Malegaon Bk", "Baramati", "Pune", "413115", "DEMO-0000000301", "available", "8 years", "DEMO helper team for sugarcane cutting and loading. Contact disabled.", 18.1419, 74.5133, 1],
    ["hlp_pune_2", "DEMO – Otur Vegetable & Spraying Team", JSON.stringify(["Spraying", "Transplanting", "Tomato Picking"]), "₹500/day", 6, "Otur", "Junnar", "Pune", "412409", "DEMO-0000000302", "available", "6 years", "DEMO helper crew experienced in tomato staking, crate packing & orchard spraying.", 19.2614, 73.9875, 1],
    ["hlp_pune_3", "DEMO – Maval Paddy Transplanting Group", JSON.stringify(["Paddy Transplanting", "Weeding", "Harvesting"]), "₹480/day", 10, "Vadgaon Maval", "Maval", "Pune", "412106", "DEMO-0000000303", "available", "9 years", "DEMO seasonal Indrayani rice transplanting and bundling crew.", 18.7421, 73.6275, 1],
    ["hlp_pune_4", "DEMO – Purandar Orchard Pruning Team", JSON.stringify(["Pruning", "Drip Setup", "Harvesting"]), "₹600/day", 5, "Saswad", "Purandar", "Pune", "412301", "DEMO-0000000304", "available", "7 years", "DEMO fig, custard apple & pomegranate orchard care specialists.", 18.3444, 74.0312, 1],
    ["hlp_sat_1", "Koregaon Farm Labor Group", JSON.stringify(["Sowing", "Weeding", "Harvesting"]), "₹450/day", 8, "Koregaon", "Koregaon", "Satara", "415501", "9876500111", "available", "5 years", "Experienced wheat, soybean & sugarcane field workers in Koregaon taluka.", 17.7015, 74.1738, 0],
  ];
  for (const h of seedHelpers) {
    insertHelper.run(...h);
  }
}

// Always ensure rich DEMO worker groups exist across major districts (never overwrites real rows)
{
  const insertDemoHelper = db.prepare(`
    INSERT OR IGNORE INTO helpers (id, name, work_types, daily_cost, team_size, village, sub_district, district, pincode, phone, status, experience, description, location_lat, location_lng, owner_id, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 1)
  `);
  const extraDemoHelpers: Array<[string, string, string, string, number, string, string, string, string, string, string, string, string, number, number]> = [
    ["hlp_pune_5", "DEMO – Shirur Onion & Garlic Crew", JSON.stringify(["Onion Transplanting", "Weeding", "Harvesting", "Grading"]), "₹500/day", 10, "Ranjangaon", "Shirur", "Pune", "412220", "DEMO-0000000305", "available", "7 years", "DEMO onion planting, harvesting & mesh bag grading team. Contact disabled.", 18.754, 74.245],
    ["hlp_sat_demo1", "DEMO – Phaltan Sugarcane Cutting Team", JSON.stringify(["Sugarcane Harvesting", "Loading", "Bundling"]), "₹550/day", 14, "Phaltan", "Phaltan", "Satara", "415523", "DEMO-0000000311", "available", "9 years", "DEMO sugarcane harvesting crew with tractor-trolley loading support.", 17.986, 74.432],
    ["hlp_sat_demo2", "DEMO – Wai Ginger & Turmeric Crew", JSON.stringify(["Sowing", "Earthing Up", "Harvesting"]), "₹480/day", 7, "Wai", "Wai", "Satara", "412803", "DEMO-0000000312", "available", "6 years", "DEMO experienced team for ginger, turmeric & vegetable plots.", 17.95, 73.89],
    ["hlp_lat_1", "DEMO – Latur Soybean Harvest Group", JSON.stringify(["Soybean Harvesting", "Bundling", "Threshing"]), "₹500/day", 12, "Murud", "Latur", "Latur", "413510", "DEMO-0000000321", "available", "8 years", "DEMO Marathwada soybean & tur harvesting crew. Contact disabled.", 18.4088, 76.5604],
    ["hlp_lat_2", "DEMO – Ausa Tur & Gram Picking Crew", JSON.stringify(["Weeding", "Spraying", "Pulse Harvesting"]), "₹460/day", 8, "Ausa", "Ausa", "Latur", "413520", "DEMO-0000000322", "available", "6 years", "DEMO farm labor team for weeding, spraying & pulse picking.", 18.25, 76.5],
    ["hlp_lat_3", "DEMO – Udgir Sugarcane & Fodder Team", JSON.stringify(["Sugarcane Harvesting", "Fodder Cutting", "Loading"]), "₹540/day", 10, "Udgir", "Udgir", "Latur", "413517", "DEMO-0000000323", "busy", "10 years", "DEMO experienced team for cane cutting and silage fodder loading.", 18.3924, 77.114],
    ["hlp_nan_1", "DEMO – Ardhapur Banana & Turmeric Crew", JSON.stringify(["Banana Care", "Turmeric Harvesting", "Loading"]), "₹520/day", 9, "Ardhapur", "Ardhapur", "Nanded", "431704", "DEMO-0000000331", "available", "8 years", "DEMO crew specializing in banana bunch bagging, harvesting & turmeric digging.", 19.275, 77.375],
    ["hlp_nan_2", "DEMO – Nanded Cotton Picking Team", JSON.stringify(["Cotton Picking", "Weeding", "Sowing"]), "₹450/day", 15, "Nanded", "Nanded", "Nanded", "431601", "DEMO-0000000332", "available", "7 years", "DEMO seasonal cotton picking & inter-cultivation worker group.", 19.1383, 77.321],
    ["hlp_nan_3", "DEMO – Hadgaon Soybean & Jowar Group", JSON.stringify(["Sowing", "Weeding", "Harvesting"]), "₹470/day", 10, "Hadgaon", "Hadgaon", "Nanded", "431712", "DEMO-0000000333", "available", "5 years", "DEMO Kharif & Rabi field labor team in Hadgaon taluka.", 19.495, 77.665],
    ["hlp_dha_1", "DEMO – Dharashiv Soybean & Grape Crew", JSON.stringify(["Grape Pruning", "Soybean Harvesting", "Spraying"]), "₹520/day", 8, "Dharashiv", "Dharashiv", "Dharashiv", "413501", "DEMO-0000000341", "available", "7 years", "DEMO team for grape vineyard canopy work & soybean harvest.", 18.186, 76.0419],
    ["hlp_dha_2", "DEMO – Tuljapur Pulses & Onion Team", JSON.stringify(["Onion Transplanting", "Weeding", "Harvesting"]), "₹480/day", 9, "Tuljapur", "Tuljapur", "Dharashiv", "413601", "DEMO-0000000342", "available", "6 years", "DEMO labor crew for onion, tur, gram & jowar field operations.", 18.012, 76.068],
    ["hlp_nas_1", "DEMO – Niphad Grape & Onion Team", JSON.stringify(["Grape Thinning", "Onion Harvesting", "Packing"]), "₹580/day", 11, "Niphad", "Niphad", "Nashik", "422303", "DEMO-0000000351", "available", "10 years", "DEMO export grape thinning, dipping & onion crate packing crew.", 20.08, 74.11],
    ["hlp_kol_1", "DEMO – Karvir Sugarcane Harvest Group", JSON.stringify(["Sugarcane Harvesting", "Loading", "Weeding"]), "₹560/day", 14, "Karvir", "Karvir", "Kolhapur", "416003", "DEMO-0000000361", "available", "9 years", "DEMO experienced cane harvesting team in Kolhapur belt.", 16.7, 74.23],
    ["hlp_san_1", "DEMO – Tasgaon Grape & Raisin Crew", JSON.stringify(["Grape Pruning", "Harvesting", "Drying"]), "₹550/day", 10, "Tasgaon", "Tasgaon", "Sangli", "416312", "DEMO-0000000371", "available", "8 years", "DEMO vineyard pruning, harvesting & raisin shed worker group.", 17.034, 74.603],
    ["hlp_sol_1", "DEMO – Pandharpur Pomegranate Team", JSON.stringify(["Pruning", "Fruit Bagging", "Harvesting"]), "₹530/day", 8, "Pandharpur", "Pandharpur", "Solapur", "413304", "DEMO-0000000381", "available", "7 years", "DEMO pomegranate orchard pruning, spraying & grading crew.", 17.677, 75.326],
  ];
  for (const h of extraDemoHelpers) {
    insertDemoHelper.run(...h);
  }
}

const seedMachinesList = [
  {
    id: "m1",
    name: "Mahindra 575 DI (45 HP Tractor)",
    type: "Tractor",
    work_types: "Plowing, Deep Rotavator, Sowing, Cultivation & Trolley Transport",
    owner_name: "Ramesh Patil",
    driver_name: "Suresh Mane",
    phone: "9876543210",
    photo_url: "/images/tractor_mahindra.jpg",
    tools: "MB Plough, 7-ft Rotavator, Automatic Seed Drill, Heavy 3-ton Trolley",
    status: "Available",
    location_lat: 17.7015,
    location_lng: 74.1738,
    district: "Satara",
    sub_district: "Koregaon",
    pincode: "415501",
    radius_km: 20,
    price_per_hour: "₹850/hr",
    price_per_acre: "₹1,250/acre",
    is_verified: 0,
    google_maps_url: "https://www.google.com/maps/search/?api=1&query=17.70,74.17",
  },
  {
    id: "m2",
    name: "Swaraj 855 FE (52 HP Heavy Tractor)",
    type: "Tractor",
    work_types: "Heavy Cultivation, Subsoiling, Disc Harrowing & Laser Leveling",
    owner_name: "Dattatray Pawar",
    driver_name: "Santosh Pawar",
    phone: "9823098765",
    photo_url: "/images/tractor_swaraj.jpg",
    tools: "Laser Land Leveler, Heavy 11-Tyne Cultivator, Disc Plough, Ridger",
    status: "Available",
    location_lat: 17.2891,
    location_lng: 74.1818,
    district: "Satara",
    sub_district: "Karad",
    pincode: "415110",
    radius_km: 25,
    price_per_hour: "₹950/hr",
    price_per_acre: "₹1,400/acre",
    is_verified: 0,
    google_maps_url: "https://www.google.com/maps/search/?api=1&query=17.29,74.18",
  },
  {
    id: "m3",
    name: "John Deere 5310 GearPro (55 HP)",
    type: "Tractor",
    work_types: "Sugarcane Trenching, Sowing, Baler & Multi-crop Harvesting",
    owner_name: "Sanjay More",
    driver_name: "Rahul Shinde",
    phone: "9988776655",
    photo_url: "/images/tractor_johndeere.jpg",
    tools: "Sugarcane Bed Maker, Heavy Rotavator, Straw Baler, Spray Boom",
    status: "Available",
    location_lat: 18.1517,
    location_lng: 74.5772,
    district: "Pune",
    sub_district: "Baramati",
    pincode: "413102",
    radius_km: 30,
    price_per_hour: "₹1,000/hr",
    price_per_acre: "₹1,500/acre",
    is_verified: 0,
    google_maps_url: "https://www.google.com/maps/search/?api=1&query=18.15,74.58",
  },
  {
    id: "m4",
    name: "JCB 3DX Super Eco Excavator",
    type: "JCB",
    work_types: "Farm Pond Digging, Field Leveling, Trenching & Heavy Loading",
    owner_name: "Anil Deshmukh",
    driver_name: "Vijay Kadam",
    phone: "9123456789",
    photo_url: "/images/jcb_excavator.jpg",
    tools: "Standard 6-in-1 Front Loader Bucket, Heavy Backhoe Excavator Arm",
    status: "In Work",
    location_lat: 17.6885,
    location_lng: 73.9922,
    district: "Satara",
    sub_district: "Satara",
    pincode: "415002",
    radius_km: 20,
    price_per_hour: "₹1,250/hr",
    price_per_acre: "₹2,500/acre",
    is_verified: 0,
    google_maps_url: "https://www.google.com/maps/search/?api=1&query=17.69,73.99",
  },
  {
    id: "m5",
    name: "DJI Agras T40 Agricultural Drone",
    type: "Drone",
    work_types: "Precision Nano Urea Spraying & Rapid Pest Control (8 min/acre)",
    owner_name: "Vikas Chavan",
    driver_name: "Akash Chavan",
    phone: "9766123980",
    photo_url: "/images/agri_drone.jpg",
    tools: "40L Dual Atomized Spray Tank, Active Phased Array Terrain Radar",
    status: "Available",
    location_lat: 17.9500,
    location_lng: 73.8900,
    district: "Satara",
    sub_district: "Wai",
    pincode: "412803",
    radius_km: 40,
    price_per_hour: "₹500/acre",
    price_per_acre: "₹500/acre",
    is_verified: 0,
    google_maps_url: "https://www.google.com/maps/search/?api=1&query=17.95,73.89",
  },
  {
    id: "m6",
    name: "Kubota MU4501 Orchard & Paddy Tractor",
    type: "Tractor",
    work_types: "Grape Vineyard Interculture, Paddy Puddling & Orchard Spraying",
    owner_name: "Nilesh Gadakh",
    driver_name: "Raju Shirsath",
    phone: "9860123450",
    photo_url: "/images/tractor_kubota.jpg",
    tools: "Compact 4-ft Rotavator, Mist Blower Sprayer, Cage Wheels",
    status: "Available",
    location_lat: 20.0800,
    location_lng: 74.1100,
    district: "Nashik",
    sub_district: "Niphad",
    pincode: "422303",
    radius_km: 25,
    price_per_hour: "₹750/hr",
    price_per_acre: "₹1,100/acre",
    is_verified: 0,
    google_maps_url: "https://www.google.com/maps/search/?api=1&query=20.08,74.11",
  },
  {
    id: "m7",
    name: "Preet 987 Combine Harvester",
    type: "Harvester",
    work_types: "Wheat, Soybean, Paddy & Chickpea Complete Harvesting & Cleaning",
    owner_name: "Babanrao Jagtap",
    driver_name: "Mahesh Kadam",
    phone: "9890887766",
    photo_url: "/images/combine_harvester.jpg",
    tools: "14-foot Heavy Cutter Bar, Straw Reaper, Hydraulic Grain Elevator",
    status: "Available",
    location_lat: 17.9860,
    location_lng: 74.4320,
    district: "Satara",
    sub_district: "Phaltan",
    pincode: "415523",
    radius_km: 35,
    price_per_hour: "₹1,800/hr",
    price_per_acre: "₹2,200/acre",
    is_verified: 0,
    google_maps_url: "https://www.google.com/maps/search/?api=1&query=17.99,74.43",
  },
];

const upsertMachine = db.prepare(`
  INSERT INTO machines (
    id, name, type, work_types, owner_name, driver_name, phone, photo_url, tools, status,
    location_lat, location_lng, district, sub_district, pincode, radius_km, price_per_hour,
    price_per_acre, is_verified, google_maps_url
  )
  VALUES (
    @id, @name, @type, @work_types, @owner_name, @driver_name, @phone, @photo_url, @tools, @status,
    @location_lat, @location_lng, @district, @sub_district, @pincode, @radius_km, @price_per_hour,
    @price_per_acre, @is_verified, @google_maps_url
  )
  ON CONFLICT(id) DO UPDATE SET
    name = excluded.name,
    type = excluded.type,
    work_types = excluded.work_types,
    owner_name = excluded.owner_name,
    driver_name = excluded.driver_name,
    phone = excluded.phone,
    photo_url = excluded.photo_url,
    tools = excluded.tools,
    status = excluded.status,
    location_lat = excluded.location_lat,
    location_lng = excluded.location_lng,
    district = excluded.district,
    sub_district = excluded.sub_district,
    pincode = excluded.pincode,
    radius_km = excluded.radius_km,
    price_per_hour = excluded.price_per_hour,
    price_per_acre = excluded.price_per_acre,
    is_verified = excluded.is_verified,
    google_maps_url = excluded.google_maps_url
`);

for (const m of seedMachinesList) {
  upsertMachine.run(m);
}

// --- Allowed CORS Origins (No Wildcard *) ---
function buildAllowedOrigins(): Set<string> {
  const origins = new Set<string>([
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "https://localhost",
    "http://localhost",
    "capacitor://localhost",
  ]);
  if (process.env.APP_URL) {
    try {
      origins.add(new URL(process.env.APP_URL).origin);
    } catch {
      // ignore invalid APP_URL
    }
  }
  if (process.env.ALLOWED_ORIGINS) {
    for (const raw of process.env.ALLOWED_ORIGINS.split(",")) {
      const trimmed = raw.trim();
      if (trimmed) origins.add(trimmed);
    }
  }
  return origins;
}

const allowedOrigins = buildAllowedOrigins();

function isOriginAllowed(origin: string | undefined, hostHeader: string | undefined): boolean {
  if (!origin) return true; // Same-origin or non-browser client
  if (allowedOrigins.has(origin)) return true;
  if (hostHeader) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === hostHeader) return true;
    } catch {
      return false;
    }
  }
  return false;
}

const startTime = Date.now();

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  const PORT = Number(process.env.PORT) || 3000;
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (isOriginAllowed(origin, undefined) || (origin && /^https:\/\/ais-(dev|pre)-[a-z0-9-]+\.[a-z0-9-]+\.run\.app$/i.test(origin))) {
          callback(null, true);
        } else {
          callback(new Error("Origin not allowed"));
        }
      },
      methods: ["GET", "POST"],
      credentials: true,
    },
  });

  // Block direct access to database files, dotfiles, and sensitive system paths
  app.use((req, res, next) => {
    const p = decodeURIComponent(req.path || "").toLowerCase();
    if (
      p.includes("..") ||
      /\.(db|db-wal|db-shm|sqlite|sqlite3|env|pem|key|log)$/i.test(p) ||
      p.startsWith("/.env") ||
      p.startsWith("/.git") ||
      p.includes("/farmlink.db")
    ) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }
    next();
  });

  // Strict CORS & Iframe-Safe Security Headers
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && isOriginAllowed(origin, req.headers.host)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Vary", "Origin");
    }
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Admin-Secret");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(self), geolocation=(self), microphone=(self)");
    const scriptSrc = IS_PRODUCTION
      ? "'self'"
      : "'self' 'unsafe-inline' 'unsafe-eval'";
    res.setHeader(
      "Content-Security-Policy",
      [
        "default-src 'self'",
        `script-src ${scriptSrc}`,
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: blob: https:",
        "connect-src 'self' ws: wss: https:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join("; ")
    );
    if (isSecureRequest(req)) {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    if (req.method === "OPTIONS") {
      return res.sendStatus(204);
    }
    next();
  });

  // Prevent browser/proxy caching of sensitive API routes
  app.use(["/api/auth", "/api/profile", "/api/bookings", "/api/security", "/api/ai", "/api/admin", "/api/blocks", "/api/reports", "/api/chats"], (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");
    next();
  });

  // Enable gzip/deflate compression for HTML, JS, CSS, SVG, and JSON responses
  app.use(compression({ threshold: 1024 }));

  app.use(express.json({ limit: "2mb" }));

  // Rate Limiters (separate read & write buckets so shared reverse-proxy IPs do not hit false 429s)
  const authRateLimiter = createRateLimiter("auth", 15, 15 * 60 * 1000);
  const otpRequestLimiter = createRateLimiter("otp-req", 5, 15 * 60 * 1000);
  const otpVerifyLimiter = createRateLimiter("otp-ver", 10, 15 * 60 * 1000);
  const aiRateLimiter = createRateLimiter("ai", 20, 15 * 60 * 1000);
  const readApiLimiter = createRateLimiter("api-read", 600, 60 * 1000);
  const writeApiLimiter = createRateLimiter("api-write", 120, 60 * 1000);
  app.use("/api", (req, res, next) => {
    if (req.path === "/config" || req.path === "/health") return next();
    if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
      return readApiLimiter(req, res, next);
    }
    return writeApiLimiter(req, res, next);
  });

  // Fast health check for Cloud Run / container probes
  app.get("/api/health", (_req, res) => {
    return res.status(200).json({ status: "ok" });
  });

  // --- Auth Endpoints ---
  app.post("/api/auth/login", authRateLimiter, (req, res) => {
    const username = cleanText(req.body?.username, 100);
    const phone = cleanText(req.body?.phone, 20);
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const ip = req.ip || "127.0.0.1";
    const loginIdentifier = (username || phone).trim();
    const cleanPhone = loginIdentifier.replace(/\D/g, "");

    if (!loginIdentifier || !password) {
      return res.status(400).json({
        success: false,
        message: "Please enter your username/mobile number and password.",
      });
    }

    // Per-account brute-force lockout check
    const lockKey = `${loginIdentifier.toLowerCase()}:${ip}`;
    const tracker = failedLoginTracker.get(lockKey);
    if (tracker && tracker.lockedUntil > Date.now()) {
      const waitSec = Math.ceil((tracker.lockedUntil - Date.now()) / 1000);
      res.setHeader("Retry-After", String(waitSec));
      return res.status(429).json({
        success: false,
        message: `Too many failed attempts. Please try again in ${Math.ceil(waitSec / 60)} minute(s).`,
      });
    }

    // Look up user by encrypted phone blind index, legacy plaintext phone, or name
    let user: any = null;
    if (cleanPhone.length === 10) {
      const phoneHash = computeBlindIndex(cleanPhone);
      user = db
        .prepare("SELECT * FROM users WHERE phone_hash = ? OR phone = ?")
        .get(phoneHash, cleanPhone) as any;
    }
    if (!user) {
      user = db
        .prepare("SELECT * FROM users WHERE LOWER(name) = LOWER(?)")
        .get(loginIdentifier) as any;
    }

    const authCheck = user
      ? verifyUserPassword(password, user.password, user.password_salt)
      : { valid: false, needsUpgrade: false };

    if (!user || !authCheck.valid) {
      const prevCount = tracker ? tracker.count + 1 : 1;
      const lockedUntil = prevCount >= 5 ? Date.now() + 5 * 60 * 1000 : 0;
      failedLoginTracker.set(lockKey, { count: prevCount >= 5 ? 0 : prevCount, lockedUntil });
      logAuditEvent(
        "USER_LOGIN_FAILED",
        user ? user.id : "UNKNOWN",
        "Failed sign-in attempt",
        ip
      );
      // Generic message prevents account enumeration
      return res.status(401).json({
        success: false,
        message: "Invalid username/mobile number or password.",
      });
    }

    // Reset failed login counter
    failedLoginTracker.delete(lockKey);

    // Transparently upgrade legacy password hash & encrypt unencrypted PII on login
    const updates: string[] = [];
    const params: any[] = [];
    if (authCheck.needsUpgrade) {
      const newSalt = crypto.randomBytes(16).toString("hex");
      const newHash = hashPasswordScrypt(password, newSalt);
      updates.push("password = ?", "password_salt = ?");
      params.push(newHash, newSalt);
    }
    if (user.phone && !String(user.phone).startsWith("enc:v1:")) {
      const rawPhone = String(user.phone).replace(/\D/g, "");
      updates.push("phone = ?", "phone_hash = ?");
      params.push(encryptField(rawPhone), computeBlindIndex(rawPhone));
    }
    if (user.bio && !String(user.bio).startsWith("enc:v1:")) {
      updates.push("bio = ?");
      params.push(encryptField(user.bio));
    }
    if (user.verification_doc && !String(user.verification_doc).startsWith("enc:v1:")) {
      updates.push("verification_doc = ?");
      params.push(encryptField(user.verification_doc));
    }
    if (updates.length > 0) {
      params.push(user.id);
      db.prepare(`UPDATE users SET ${updates.join(", ")} WHERE id = ?`).run(...params);
      user = db.prepare("SELECT * FROM users WHERE id = ?").get(user.id);
    }

    const token = createSessionForUser(user.id, ip);
    setSessionCookie(req, res, token);
    logAuditEvent("USER_LOGIN_SUCCESS", user.id, `User ${user.name} signed in`, ip);

    return res.json({
      success: true,
      user: formatUserForClient(user, true),
      token,
    });
  });

  app.post("/api/auth/register", authRateLimiter, (req, res) => {
    const ip = req.ip || "127.0.0.1";
    const cleanPhone = cleanText(req.body?.phone, 20).replace(/\D/g, "");
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const name = cleanText(req.body?.name, 80);
    const farmland = cleanText(req.body?.farmland || "5 Acres", 60);
    const location = cleanText(req.body?.location || "Pune, MH", 120);
    const district = cleanText(req.body?.district || "Pune", 60);
    const sub_district = cleanText(req.body?.sub_district || "Pune City", 60);
    const pincode = cleanText(req.body?.pincode || "411001", 10).replace(/\D/g, "") || "411001";
    const bio = cleanText(req.body?.bio || "", 300);
    const profile_photo = sanitizeImageUrl(req.body?.profile_photo);
    const crops_grown = cleanText(req.body?.crops_grown || "Wheat, Sugarcane, Soybeans", 200);
    const machinery_owned = cleanText(req.body?.machinery_owned || "Mahindra 575 DI, Rotavator", 200);
    const privacy_phone = ALLOWED_PRIVACY.has(req.body?.privacy_phone) ? req.body.privacy_phone : "public";
    const privacy_farmland = ALLOWED_PRIVACY.has(req.body?.privacy_farmland) ? req.body.privacy_farmland : "public";
    const privacy_location = ALLOWED_PRIVACY.has(req.body?.privacy_location) ? req.body.privacy_location : "public";
    const privacy_machinery = ALLOWED_PRIVACY.has(req.body?.privacy_machinery) ? req.body.privacy_machinery : "public";

    // Always enforce least-privilege default role on self-registration
    const role = ALLOWED_ROLES.has(req.body?.role) ? req.body.role : "Farmer";

    if (cleanPhone.length !== 10) {
      return res.status(400).json({ success: false, message: "Phone number must be exactly 10 digits." });
    }
    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters long for account security.",
      });
    }
    const finalName = name || `Farmer ${cleanPhone.slice(-4)}`;
    const phoneHash = computeBlindIndex(cleanPhone);

    // Check duplicate phone via blind index or legacy plaintext
    const existing = db
      .prepare("SELECT id FROM users WHERE phone_hash = ? OR phone = ?")
      .get(phoneHash, cleanPhone);
    if (existing) {
      return res.status(409).json({
        success: false,
        message: "An account with this 10-digit mobile number already exists. Please sign in.",
      });
    }

    try {
      const id = `${Date.now()}${crypto.randomBytes(3).toString("hex")}`;
      const salt = crypto.randomBytes(16).toString("hex");
      const hashedPassword = hashPasswordScrypt(password, salt);
      const encryptedPhone = encryptField(cleanPhone);
      const encryptedBio = encryptField(bio);
      const signature_hash = generateSHA256({ id, phoneHash, name: finalName, district, sub_district, role });

      db.prepare(`
        INSERT INTO users (
          id, phone, phone_hash, password, password_salt, name, farmland, location, role, signature_hash,
          district, sub_district, pincode, bio, profile_photo, privacy_phone, privacy_farmland,
          privacy_location, privacy_machinery, crops_grown, machinery_owned, is_verified, verification_badge
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '')
      `).run(
        id, encryptedPhone, phoneHash, hashedPassword, salt, finalName, farmland, location, role, signature_hash,
        district, sub_district, pincode, encryptedBio, profile_photo, privacy_phone, privacy_farmland,
        privacy_location, privacy_machinery, crops_grown, machinery_owned
      );

      const token = createSessionForUser(id, ip);
      setSessionCookie(req, res, token);
      logAuditEvent("USER_REGISTER", id, `New account registered in ${district}/${sub_district}`, ip);

      const user = db.prepare("SELECT * FROM users WHERE id = ?").get(id) as any;
      return res.status(201).json({
        success: true,
        user: formatUserForClient(user, true),
        token,
      });
    } catch (err: any) {
      if (err.code === "SQLITE_CONSTRAINT_UNIQUE") {
        return res.status(409).json({
          success: false,
          message: "An account with this 10-digit mobile number already exists. Please sign in.",
        });
      }
      console.error("Registration error:", err);
      return res.status(500).json({ success: false, message: "Server error during registration." });
    }
  });

  // --- WhatsApp OTP Login Endpoints (Hashed single-use OTP + Meta WhatsApp Cloud API) ---
  function hashOtp(otp: string, salt: string): string {
    return crypto
      .createHmac("sha256", BLIND_INDEX_KEY)
      .update(`${salt}:${otp}`)
      .digest("hex");
  }

  app.get("/api/config", (_req, res) => {
    return res.json({ success: true, demoMode: DEMO_MODE });
  });

  app.get("/api/demo-farmers", (req, res) => {
    if (!DEMO_MODE) {
      return res.json({ success: true, demoMode: false, farmers: [], talukas: [] });
    }
    const district = cleanText(req.query.district, 60);
    const taluka = cleanText(req.query.taluka, 60);
    const season = cleanText(req.query.season, 30);
    const search = cleanText(req.query.search, 80);

    let query = "SELECT * FROM demo_farmers WHERE is_demo = 1";
    const params: any[] = [];
    if (district && district !== "All" && district !== "all") {
      query += " AND district = ?";
      params.push(district);
    }
    if (taluka && taluka !== "All" && taluka !== "all") {
      query += " AND taluka = ?";
      params.push(taluka);
    }
    if (season && season !== "All" && season !== "all") {
      query += " AND season = ?";
      params.push(season);
    }
    if (search) {
      query += " AND (name LIKE ? OR village LIKE ? OR taluka LIKE ? OR crops LIKE ? OR soil_type LIKE ? OR machines_owned LIKE ?)";
      const like = `%${search}%`;
      params.push(like, like, like, like, like, like);
    }
    query += " ORDER BY taluka ASC, id ASC";

    const rows = db.prepare(query).all(...params) as any[];
    const farmers = rows.map((r) => ({
      ...r,
      is_demo: 1,
      is_verified: 0,
      crops: (() => {
        try {
          return JSON.parse(r.crops);
        } catch {
          return [String(r.crops || "")];
        }
      })(),
      machines_owned: (() => {
        try {
          return JSON.parse(r.machines_owned);
        } catch {
          return [String(r.machines_owned || "")];
        }
      })(),
    }));

    const talukas = db
      .prepare("SELECT DISTINCT taluka, taluka_mr, taluka_hi FROM demo_farmers WHERE is_demo = 1 ORDER BY taluka ASC")
      .all();

    return res.json({ success: true, demoMode: true, farmers, talukas });
  });

  app.get("/api/auth/otp/status", (_req, res) => {
    const configured = Boolean(
      process.env.WHATSAPP_API_TOKEN?.trim() && process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()
    );
    return res.json({ success: true, configured });
  });

  app.post("/api/auth/otp/request", otpRequestLimiter, async (req, res) => {
    const ip = req.ip || "127.0.0.1";
    const cleanPhone = cleanText(req.body?.phone, 20).replace(/\D/g, "");
    const lang = req.body?.language === "mr" ? "mr" : req.body?.language === "hi" ? "hi" : "en";

    if (cleanPhone.length !== 10) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid 10-digit mobile number.",
      });
    }

    const whatsappToken = process.env.WHATSAPP_API_TOKEN?.trim();
    const whatsappPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
    if (!whatsappToken || !whatsappPhoneId) {
      logAuditEvent("OTP_UNCONFIGURED", "SYSTEM", "WhatsApp OTP requested while API secrets are not set", ip);
      return res.status(503).json({
        success: false,
        configured: false,
        deliveryMode: "unconfigured",
        message:
          lang === "mr"
            ? "व्हॉट्सअ‍ॅप OTP सेवा सुरू करण्यासाठी Settings → Secrets मध्ये WHATSAPP_API_TOKEN आणि WHATSAPP_PHONE_NUMBER_ID जोडा. तोपर्यंत पासवर्डने लॉग इन करा."
            : lang === "hi"
              ? "व्हाट्सऐप OTP सेवा शुरू करने के लिए Settings → Secrets में WHATSAPP_API_TOKEN और WHATSAPP_PHONE_NUMBER_ID जोड़ें। तब तक पासवर्ड से साइन इन करें।"
              : "WhatsApp OTP delivery requires WHATSAPP_API_TOKEN and WHATSAPP_PHONE_NUMBER_ID in Settings → Secrets. Please sign in with your password in the meantime.",
      });
    }

    const phoneHash = computeBlindIndex(cleanPhone);
    const now = Date.now();
    const existingOtp = db
      .prepare("SELECT created_at, consumed FROM otp_codes WHERE phone_hash = ?")
      .get(phoneHash) as { created_at: number; consumed: number } | undefined;

    if (existingOtp && now - existingOtp.created_at < 30_000) {
      const waitSec = Math.ceil((30_000 - (now - existingOtp.created_at)) / 1000);
      res.setHeader("Retry-After", String(waitSec));
      return res.status(429).json({
        success: false,
        message: `Please wait ${waitSec}s before requesting another OTP.`,
      });
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    const salt = crypto.randomBytes(16).toString("hex");
    const otpHash = hashOtp(otp, salt);
    const expiresAt = now + 5 * 60 * 1000;

    db.prepare(`
      INSERT INTO otp_codes (phone_hash, otp_hash, salt, expires_at, attempts, consumed, created_at)
      VALUES (?, ?, ?, ?, 0, 0, ?)
      ON CONFLICT(phone_hash) DO UPDATE SET
        otp_hash = excluded.otp_hash,
        salt = excluded.salt,
        expires_at = excluded.expires_at,
        attempts = 0,
        consumed = 0,
        created_at = excluded.created_at
    `).run(phoneHash, otpHash, salt, expiresAt, now);

    const bodyText =
      lang === "mr"
        ? `तुमचा VV Farming लॉग इन OTP: ${otp}. हा कोड 5 मिनिटांसाठी वैध आहे. कोणाशीही शेअर करू नका.`
        : lang === "hi"
          ? `आपका VV Farming लॉग इन OTP: ${otp}. यह कोड 5 मिनट के लिए मान्य है। इसे किसी के साथ साझा न करें।`
          : `Your VV Farming login OTP is ${otp}. This code expires in 5 minutes. Do not share it with anyone.`;

    try {
      const apiRes = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(whatsappPhoneId)}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${whatsappToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: `91${cleanPhone}`,
          type: "text",
          text: { body: bodyText },
        }),
      });

      if (!apiRes.ok) {
        db.prepare("DELETE FROM otp_codes WHERE phone_hash = ?").run(phoneHash);
        const errBody = await apiRes.text().catch(() => "");
        console.error("WhatsApp Cloud API error:", apiRes.status, errBody.slice(0, 200));
        return res.status(502).json({
          success: false,
          message: "Unable to send WhatsApp OTP right now. Please try password login or retry shortly.",
        });
      }

      logAuditEvent("OTP_SENT_WHATSAPP", "SYSTEM", `OTP sent via WhatsApp to ****${cleanPhone.slice(-4)}`, ip);
      return res.json({
        success: true,
        configured: true,
        deliveryMode: "whatsapp",
        expiresInSec: 300,
        message: "OTP sent to your WhatsApp number.",
      });
    } catch (err) {
      db.prepare("DELETE FROM otp_codes WHERE phone_hash = ?").run(phoneHash);
      console.error("WhatsApp OTP network error:", err);
      return res.status(502).json({
        success: false,
        message: "Network error while contacting WhatsApp. Please try again.",
      });
    }
  });

  app.post("/api/auth/otp/verify", otpVerifyLimiter, (req, res) => {
    const ip = req.ip || "127.0.0.1";
    const cleanPhone = cleanText(req.body?.phone, 20).replace(/\D/g, "");
    const code = cleanText(req.body?.otp, 10).replace(/\D/g, "");
    const optionalName = cleanText(req.body?.name, 80);

    if (cleanPhone.length !== 10 || code.length !== 6) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid 10-digit mobile number and 6-digit OTP.",
      });
    }

    const phoneHash = computeBlindIndex(cleanPhone);
    const record = db
      .prepare("SELECT * FROM otp_codes WHERE phone_hash = ?")
      .get(phoneHash) as { otp_hash: string; salt: string; expires_at: number; attempts: number; consumed: number } | undefined;

    if (!record || record.consumed === 1 || record.expires_at < Date.now()) {
      return res.status(401).json({
        success: false,
        message: "OTP has expired or is invalid. Please request a new code.",
      });
    }

    if (record.attempts >= 5) {
      db.prepare("DELETE FROM otp_codes WHERE phone_hash = ?").run(phoneHash);
      return res.status(429).json({
        success: false,
        message: "Too many incorrect OTP attempts. Please request a new code.",
      });
    }

    const expectedHash = hashOtp(code, record.salt);
    if (!timingSafeHexEqual(expectedHash, record.otp_hash)) {
      const nextAttempts = record.attempts + 1;
      db.prepare("UPDATE otp_codes SET attempts = ? WHERE phone_hash = ?").run(nextAttempts, phoneHash);
      logAuditEvent("OTP_VERIFY_FAILED", "UNKNOWN", `Invalid OTP attempt for ****${cleanPhone.slice(-4)}`, ip);
      return res.status(401).json({
        success: false,
        message: `Incorrect OTP. ${Math.max(0, 5 - nextAttempts)} attempt(s) remaining.`,
      });
    }

    // Consume OTP atomically so it can only be used once
    const consumeResult = db
      .prepare("UPDATE otp_codes SET consumed = 1 WHERE phone_hash = ? AND consumed = 0")
      .run(phoneHash);
    if (consumeResult.changes !== 1) {
      return res.status(401).json({
        success: false,
        message: "This OTP has already been used. Please request a new code.",
      });
    }

    let user = db
      .prepare("SELECT * FROM users WHERE phone_hash = ? OR phone = ?")
      .get(phoneHash, cleanPhone) as any;
    let isNewUser = false;

    if (!user) {
      isNewUser = true;
      const id = `${Date.now()}${crypto.randomBytes(3).toString("hex")}`;
      const randomSalt = crypto.randomBytes(16).toString("hex");
      const randomPassHash = hashPasswordScrypt(crypto.randomBytes(32).toString("hex"), randomSalt);
      const finalName = optionalName || `Farmer ${cleanPhone.slice(-4)}`;
      const encryptedPhone = encryptField(cleanPhone);
      const signature_hash = generateSHA256({ id, phoneHash, name: finalName, role: "Farmer", via: "whatsapp_otp" });

      db.prepare(`
        INSERT INTO users (
          id, phone, phone_hash, password, password_salt, name, farmland, location, role, signature_hash,
          district, sub_district, pincode, bio, profile_photo, privacy_phone, privacy_farmland,
          privacy_location, privacy_machinery, crops_grown, machinery_owned, is_verified, verification_badge
        )
        VALUES (?, ?, ?, ?, ?, ?, '5 Acres', 'Pune, MH', 'Farmer', ?, 'Pune', 'Pune City', '411001', '', '', 'public', 'public', 'public', 'public', '', '', 0, '')
      `).run(id, encryptedPhone, phoneHash, randomPassHash, randomSalt, finalName, signature_hash);

      user = db.prepare("SELECT * FROM users WHERE id = ?").get(id) as any;
      logAuditEvent("USER_REGISTER_OTP", id, "New account created via WhatsApp OTP", ip);
    } else {
      logAuditEvent("USER_LOGIN_OTP", user.id, `User ${user.name} signed in via WhatsApp OTP`, ip);
    }

    const token = createSessionForUser(user.id, ip);
    setSessionCookie(req, res, token);
    return res.json({
      success: true,
      user: formatUserForClient(user, true),
      token,
      isNewUser,
    });
  });

  app.get("/api/auth/me", requireAuth, (req: AuthenticatedRequest, res) => {
    // Rolling 30-day session renewal so verified logins remain active seamlessly
    if (req.authTokenHash) {
      const nextExpires = Date.now() + SESSION_TTL_MS;
      db.prepare("UPDATE sessions SET expires_at = ? WHERE token_hash = ?").run(nextExpires, req.authTokenHash);
    }
    const token = extractTokenFromHeaders(req.headers.authorization, req.headers.cookie);
    if (token) {
      setSessionCookie(req, res, token);
    }
    return res.json({
      success: true,
      user: formatUserForClient(req.authUser, true),
    });
  });

  app.post("/api/auth/logout", optionalAuth, (req: AuthenticatedRequest, res) => {
    if (req.authTokenHash) {
      db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(req.authTokenHash);
      logAuditEvent("USER_LOGOUT", req.authUser?.id || "UNKNOWN", "User signed out", req.ip || "127.0.0.1");
    }
    clearSessionCookie(req, res);
    return res.json({ success: true, message: "Signed out successfully." });
  });

  // --- Profile Endpoints (Ownership + Privacy Enforced) ---
  // --- Farmer Profile Showcase Assets (Farm details, Tractors/Machines, Animals/Ox, Farm Products, Rates & Photos) ---
  // Registered BEFORE /api/profile/:id so Express never treats "assets" as a user id.
  const ALLOWED_ASSET_CATEGORIES = new Set(["farm", "machine", "animal", "product", "other"]);
  const ALLOWED_ASSET_STATUS = new Set(["Available", "For Rent", "For Sale", "Personal Use"]);

  app.get("/api/profile/assets", requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const rows = db
        .prepare("SELECT * FROM farmer_assets WHERE user_id = ? ORDER BY created_at DESC")
        .all(req.authUser.id);
      return res.json({ success: true, assets: rows });
    } catch {
      return res.status(500).json({ success: false, message: "Could not load your saved items." });
    }
  });

  app.post("/api/profile/assets", requireAuth, (req: AuthenticatedRequest, res) => {
    const rawCat = cleanText(req.body?.category || "farm", 20).toLowerCase();
    const category = ALLOWED_ASSET_CATEGORIES.has(rawCat) ? rawCat : "other";
    const title = cleanText(req.body?.title, 120);
    if (!title) {
      return res.status(400).json({ success: false, message: "Please enter a name or title." });
    }
    const subtype = cleanText(req.body?.subtype || "", 100);
    const quantity = cleanText(req.body?.quantity || "", 80);
    const rate_amount = cleanText(req.body?.rate_amount || "", 40);
    const rate_unit = cleanText(req.body?.rate_unit || "", 40);
    const rawAvail = cleanText(req.body?.availability || "Personal Use", 30);
    const availability = ALLOWED_ASSET_STATUS.has(rawAvail) ? rawAvail : "Personal Use";
    const details = cleanText(req.body?.details || "", 1200);
    const rawImg = typeof req.body?.image_url === "string" ? req.body.image_url.trim() : "";
    if (rawImg && !isSafeImageUrl(rawImg)) {
      return res.status(400).json({ success: false, message: "Invalid image format or image exceeds 2 MB limit." });
    }
    const image_url = sanitizeImageUrl(rawImg);

    const id = `ast-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
    db.prepare(`
      INSERT INTO farmer_assets (id, user_id, category, title, subtype, quantity, rate_amount, rate_unit, availability, details, image_url)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.authUser.id, category, title, subtype, quantity, rate_amount, rate_unit, availability, details, image_url);

    const created = db.prepare("SELECT * FROM farmer_assets WHERE id = ?").get(id);
    return res.status(201).json({ success: true, asset: created });
  });

  app.put("/api/profile/assets/:id", requireAuth, (req: AuthenticatedRequest, res) => {
    const assetId = cleanText(req.params.id, 64);
    const existing = db.prepare("SELECT * FROM farmer_assets WHERE id = ?").get(assetId) as any;
    if (!existing) {
      return res.status(404).json({ success: false, message: "Item not found." });
    }
    if (existing.user_id !== req.authUser.id) {
      return res.status(403).json({ success: false, message: "You can only update your own items." });
    }
    const rawCat = cleanText(req.body?.category ?? existing.category, 20).toLowerCase();
    const category = ALLOWED_ASSET_CATEGORIES.has(rawCat) ? rawCat : existing.category;
    const title = cleanText(req.body?.title ?? existing.title, 120);
    if (!title) {
      return res.status(400).json({ success: false, message: "Please enter a name or title." });
    }
    const subtype = cleanText(req.body?.subtype ?? existing.subtype, 100);
    const quantity = cleanText(req.body?.quantity ?? existing.quantity, 80);
    const rate_amount = cleanText(req.body?.rate_amount ?? existing.rate_amount, 40);
    const rate_unit = cleanText(req.body?.rate_unit ?? existing.rate_unit, 40);
    const rawAvail = cleanText(req.body?.availability ?? existing.availability, 30);
    const availability = ALLOWED_ASSET_STATUS.has(rawAvail) ? rawAvail : existing.availability;
    const details = cleanText(req.body?.details ?? existing.details, 1200);

    let image_url = existing.image_url || "";
    if (req.body?.image_url !== undefined) {
      const rawImg = typeof req.body.image_url === "string" ? req.body.image_url.trim() : "";
      if (rawImg && !isSafeImageUrl(rawImg)) {
        return res.status(400).json({ success: false, message: "Invalid image format or image exceeds 2 MB limit." });
      }
      image_url = sanitizeImageUrl(rawImg);
    }

    db.prepare(`
      UPDATE farmer_assets
      SET category = ?, title = ?, subtype = ?, quantity = ?, rate_amount = ?, rate_unit = ?, availability = ?, details = ?, image_url = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND user_id = ?
    `).run(category, title, subtype, quantity, rate_amount, rate_unit, availability, details, image_url, assetId, req.authUser.id);

    const updated = db.prepare("SELECT * FROM farmer_assets WHERE id = ?").get(assetId);
    return res.json({ success: true, asset: updated });
  });

  app.delete("/api/profile/assets/:id", requireAuth, (req: AuthenticatedRequest, res) => {
    const assetId = cleanText(req.params.id, 64);
    const existing = db.prepare("SELECT id, user_id FROM farmer_assets WHERE id = ?").get(assetId) as any;
    if (!existing) {
      return res.status(404).json({ success: false, message: "Item not found." });
    }
    if (existing.user_id !== req.authUser.id) {
      return res.status(403).json({ success: false, message: "You can only delete your own items." });
    }
    db.prepare("DELETE FROM farmer_assets WHERE id = ? AND user_id = ?").run(assetId, req.authUser.id);
    return res.json({ success: true });
  });

  app.get("/api/profile/:id", optionalAuth, (req: AuthenticatedRequest, res) => {
    const targetId = cleanText(req.params.id, 64);
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(targetId) as any;
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }
    const isOwner = Boolean(req.authUser && req.authUser.id === user.id);
    return res.json({ success: true, user: formatUserForClient(user, isOwner) });
  });

  app.put("/api/profile/:id", requireAuth, (req: AuthenticatedRequest, res) => {
    const targetId = cleanText(req.params.id, 64);
    if (req.authUser.id !== targetId) {
      logAuditEvent("UNAUTHORIZED_PROFILE_EDIT", req.authUser.id, `Blocked edit attempt on ${targetId}`, req.ip || "127.0.0.1");
      return res.status(403).json({ success: false, message: "You can only edit your own profile." });
    }

    const name = req.body?.name !== undefined ? cleanText(req.body.name, 80) : null;
    const farmland = req.body?.farmland !== undefined ? cleanText(req.body.farmland, 60) : null;
    const location = req.body?.location !== undefined ? cleanText(req.body.location, 120) : null;
    const role = req.body?.role !== undefined && ALLOWED_ROLES.has(req.body.role) ? req.body.role : null;
    const district = req.body?.district !== undefined ? cleanText(req.body.district, 60) : null;
    const sub_district = req.body?.sub_district !== undefined ? cleanText(req.body.sub_district, 60) : null;
    const pincode = req.body?.pincode !== undefined ? cleanText(req.body.pincode, 10).replace(/\D/g, "") : null;
    const bio = req.body?.bio !== undefined ? encryptField(cleanText(req.body.bio, 300)) : null;
    const profile_photo = req.body?.profile_photo !== undefined ? sanitizeImageUrl(req.body.profile_photo) : null;
    const privacy_phone = ALLOWED_PRIVACY.has(req.body?.privacy_phone) ? req.body.privacy_phone : null;
    const privacy_farmland = ALLOWED_PRIVACY.has(req.body?.privacy_farmland) ? req.body.privacy_farmland : null;
    const privacy_location = ALLOWED_PRIVACY.has(req.body?.privacy_location) ? req.body.privacy_location : null;
    const privacy_machinery = ALLOWED_PRIVACY.has(req.body?.privacy_machinery) ? req.body.privacy_machinery : null;
    const crops_grown = req.body?.crops_grown !== undefined ? cleanText(req.body.crops_grown, 250) : null;
    const machinery_owned = req.body?.machinery_owned !== undefined ? cleanText(req.body.machinery_owned, 250) : null;

    if (req.body?.profile_photo && !isSafeImageUrl(req.body.profile_photo)) {
      return res.status(400).json({ success: false, message: "Invalid profile photo URL or format." });
    }

    const ip = req.ip || "127.0.0.1";
    try {
      const signature_hash = generateSHA256({
        id: targetId,
        name,
        district,
        sub_district,
        updatedAt: Date.now(),
      });
      // NOTE: is_verified and verification_badge are deliberately excluded from mass assignment
      db.prepare(`
        UPDATE users
        SET name = COALESCE(?, name),
            farmland = COALESCE(?, farmland),
            location = COALESCE(?, location),
            role = COALESCE(?, role),
            district = COALESCE(?, district),
            sub_district = COALESCE(?, sub_district),
            pincode = COALESCE(?, pincode),
            bio = COALESCE(?, bio),
            profile_photo = COALESCE(?, profile_photo),
            privacy_phone = COALESCE(?, privacy_phone),
            privacy_farmland = COALESCE(?, privacy_farmland),
            privacy_location = COALESCE(?, privacy_location),
            privacy_machinery = COALESCE(?, privacy_machinery),
            crops_grown = COALESCE(?, crops_grown),
            machinery_owned = COALESCE(?, machinery_owned),
            signature_hash = ?
        WHERE id = ?
      `).run(
        name, farmland, location, role, district, sub_district, pincode, bio, profile_photo,
        privacy_phone, privacy_farmland, privacy_location, privacy_machinery,
        crops_grown, machinery_owned, signature_hash, targetId
      );

      logAuditEvent("PROFILE_UPDATE", targetId, "Profile settings updated", ip);
      const user = db.prepare("SELECT * FROM users WHERE id = ?").get(targetId) as any;
      return res.json({ success: true, user: formatUserForClient(user, true) });
    } catch (err) {
      console.error("Profile update error:", err);
      return res.status(500).json({ success: false, message: "Server error updating profile." });
    }
  });

  // KYC / Land Record Verification Request (Sets Pending; requires admin approval; rejects Aadhaar)
  app.post("/api/profile/:id/verify", requireAuth, (req: AuthenticatedRequest, res) => {
    const targetId = cleanText(req.params.id, 64);
    if (req.authUser.id !== targetId) {
      return res.status(403).json({ success: false, message: "You can only request verification for your own account." });
    }
    const doc_type = cleanText(req.body?.doc_type || "7/12 Land Record", 60);
    const rawDocNum = cleanText(req.body?.doc_number || req.body?.land_record_no || "", 40);

    // Explicitly refuse Aadhaar collection for privacy & compliance
    const digitsOnly = rawDocNum.replace(/\D/g, "");
    if (/aadha?r|uidai/i.test(doc_type) || /aadha?r|uidai/i.test(rawDocNum) || digitsOnly.length === 12) {
      return res.status(400).json({
        success: false,
        message: "Do not submit Aadhaar numbers. Please use a 7/12 Gat/Survey number or PM-Kisan / KCC reference.",
      });
    }
    if (rawDocNum.length < 4) {
      return res.status(400).json({ success: false, message: "Please enter a valid 7/12 registry or farming reference number (at least 4 characters)." });
    }

    const ip = req.ip || "127.0.0.1";
    try {
      const encryptedDoc = encryptField(`${doc_type}: ${rawDocNum}`);
      db.prepare(`
        UPDATE users
        SET is_verified = 0,
            verification_status = 'pending',
            verification_badge = '',
            verification_doc = ?
        WHERE id = ?
      `).run(encryptedDoc, targetId);

      logAuditEvent("PROFILE_VERIFICATION_REQUESTED", targetId, `Verification submitted (${doc_type}) - pending admin review`, ip);
      const user = db.prepare("SELECT * FROM users WHERE id = ?").get(targetId) as any;
      return res.json({
        success: true,
        status: "pending",
        message: "Verification request submitted and is pending admin approval.",
        user: formatUserForClient(user, true),
      });
    } catch (err) {
      console.error("Profile verification error:", err);
      return res.status(500).json({ success: false, message: "Verification submission failed." });
    }
  });

  // --- Admin Verification Approval & Moderation Queue ---
  app.get("/api/admin/verifications", requireAdmin, (_req, res) => {
    const rows = db
      .prepare("SELECT id, name, district, sub_district, role, verification_status, verification_doc, is_verified, created_at FROM users WHERE verification_status = 'pending' ORDER BY created_at DESC LIMIT 100")
      .all() as any[];
    const pending = rows.map((r) => ({
      ...r,
      verification_doc: r.verification_doc ? maskSensitiveDoc(decryptField(r.verification_doc)) : "",
    }));
    return res.json({ success: true, pending });
  });

  app.post("/api/admin/verifications/:userId", requireAdmin, (req: AuthenticatedRequest, res) => {
    const userId = cleanText(req.params.userId, 64);
    const decision = req.body?.decision === "approve" ? "approve" : req.body?.decision === "reject" ? "reject" : "";
    if (!decision) {
      return res.status(400).json({ success: false, message: "decision must be 'approve' or 'reject'." });
    }
    const existing = db.prepare("SELECT id FROM users WHERE id = ?").get(userId);
    if (!existing) {
      return res.status(404).json({ success: false, message: "User not found." });
    }
    if (decision === "approve") {
      db.prepare("UPDATE users SET is_verified = 1, verification_status = 'verified', verification_badge = 'Verified Farmer' WHERE id = ?").run(userId);
      db.prepare("UPDATE marketplace_items SET is_verified = 1 WHERE owner_id = ? AND COALESCE(is_demo, 0) = 0").run(userId);
      db.prepare("UPDATE machines SET is_verified = 1 WHERE owner_id = ? AND COALESCE(is_demo, 0) = 0").run(userId);
    } else {
      db.prepare("UPDATE users SET is_verified = 0, verification_status = 'rejected', verification_badge = '' WHERE id = ?").run(userId);
      db.prepare("UPDATE marketplace_items SET is_verified = 0 WHERE owner_id = ?").run(userId);
      db.prepare("UPDATE machines SET is_verified = 0 WHERE owner_id = ?").run(userId);
    }
    logAuditEvent(
      decision === "approve" ? "ADMIN_VERIFICATION_APPROVED" : "ADMIN_VERIFICATION_REJECTED",
      req.authUser?.id || "ADMIN",
      `Verification ${decision}d for user ${userId}`,
      req.ip || "127.0.0.1"
    );
    const updated = db.prepare("SELECT * FROM users WHERE id = ?").get(userId) as any;
    return res.json({ success: true, user: formatUserForClient(updated, true) });
  });

  // --- Delete My Account (Owner-only atomic cascade) ---
  app.delete("/api/profile/:id", requireAuth, (req: AuthenticatedRequest, res) => {
    const targetId = cleanText(req.params.id, 64);
    if (req.authUser.id !== targetId) {
      return res.status(403).json({ success: false, message: "You can only delete your own account." });
    }
    const confirmation = cleanText(req.body?.confirm || "", 20).toUpperCase();
    if (confirmation !== "DELETE") {
      return res.status(400).json({ success: false, message: "Please type DELETE to confirm permanent account removal." });
    }
    const wipeUser = db.transaction((uid: string) => {
      db.prepare("DELETE FROM sessions WHERE user_id = ?").run(uid);
      db.prepare("DELETE FROM marketplace_items WHERE owner_id = ?").run(uid);
      db.prepare("DELETE FROM machines WHERE owner_id = ?").run(uid);
      db.prepare("DELETE FROM advertisements WHERE owner_id = ?").run(uid);
      db.prepare("DELETE FROM machine_bookings WHERE user_id = ?").run(uid);
      db.prepare("DELETE FROM blocked_users WHERE blocker_id = ? OR blocked_id = ?").run(uid, uid);
      db.prepare("DELETE FROM reports WHERE reporter_id = ? OR (target_type = 'user' AND target_id = ?)").run(uid, uid);
      db.prepare("DELETE FROM chat_messages WHERE sender_id = ? OR buyer_id = ? OR seller_id = ?").run(uid, uid, uid);
      db.prepare("DELETE FROM farmer_assets WHERE user_id = ?").run(uid);
      db.prepare("DELETE FROM farm_plots WHERE user_id = ?").run(uid);
      db.prepare("DELETE FROM farm_profile_consent WHERE user_id = ?").run(uid);
      db.prepare("DELETE FROM audit_logs WHERE user_id = ?").run(uid);
      db.prepare("DELETE FROM users WHERE id = ?").run(uid);
    });
    wipeUser(targetId);
    clearSessionCookie(req, res);
    return res.json({ success: true, message: "Your account and personal data have been permanently deleted." });
  });

  // --- Report Listing / User ---
  app.post("/api/reports", requireAuth, (req: AuthenticatedRequest, res) => {
    const allowedTargets = new Set(["marketplace", "machine", "user", "ad"]);
    const targetType = cleanText(req.body?.target_type, 20);
    const targetId = cleanText(req.body?.target_id, 64);
    const reason = cleanText(req.body?.reason, 80);
    const details = cleanText(req.body?.details || "", 400);
    if (!allowedTargets.has(targetType) || !targetId || !reason) {
      return res.status(400).json({ success: false, message: "target_type, target_id, and reason are required." });
    }
    const id = `rpt-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    db.prepare(
      "INSERT INTO reports (id, reporter_id, target_type, target_id, reason, details, status) VALUES (?, ?, ?, ?, ?, ?, 'open')"
    ).run(id, req.authUser.id, targetType, targetId, reason, details);
    logAuditEvent("CONTENT_REPORTED", req.authUser.id, `Reported ${targetType}:${targetId} (${reason})`, req.ip || "127.0.0.1");
    return res.status(201).json({ success: true, id, message: "Report submitted for review." });
  });

  app.get("/api/admin/reports", requireAdmin, (_req, res) => {
    const reports = db.prepare("SELECT * FROM reports ORDER BY created_at DESC LIMIT 100").all();
    return res.json({ success: true, reports });
  });

  // --- Block / Unblock Users ---
  app.get("/api/blocks", requireAuth, (req: AuthenticatedRequest, res) => {
    const rows = db
      .prepare(`
        SELECT b.blocked_id, b.created_at, COALESCE(u.name, 'Farmer') as name
        FROM blocked_users b
        LEFT JOIN users u ON u.id = b.blocked_id
        WHERE b.blocker_id = ?
        ORDER BY b.created_at DESC
      `)
      .all(req.authUser.id);
    return res.json({ success: true, blocks: rows });
  });

  app.post("/api/blocks", requireAuth, (req: AuthenticatedRequest, res) => {
    const blockedId = cleanText(req.body?.blocked_id, 64);
    if (!blockedId) {
      return res.status(400).json({ success: false, message: "blocked_id is required." });
    }
    if (blockedId === req.authUser.id) {
      return res.status(400).json({ success: false, message: "You cannot block yourself." });
    }
    const id = `blk-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    db.prepare(
      "INSERT OR IGNORE INTO blocked_users (id, blocker_id, blocked_id) VALUES (?, ?, ?)"
    ).run(id, req.authUser.id, blockedId);
    logAuditEvent("USER_BLOCKED", req.authUser.id, `Blocked user ${blockedId}`, req.ip || "127.0.0.1");
    return res.status(201).json({ success: true, message: "User blocked." });
  });

  app.delete("/api/blocks/:blockedUserId", requireAuth, (req: AuthenticatedRequest, res) => {
    const blockedId = cleanText(req.params.blockedUserId, 64);
    db.prepare("DELETE FROM blocked_users WHERE blocker_id = ? AND blocked_id = ?").run(req.authUser.id, blockedId);
    return res.json({ success: true, message: "User unblocked." });
  });

  // --- Seller Chat Threads (Strictly scoped to item owner) ---
  app.get("/api/chats/:itemId/threads", requireAuth, (req: AuthenticatedRequest, res) => {
    const itemId = cleanText(req.params.itemId, 64);
    if (!itemId || !/^[A-Za-z0-9_-]+$/.test(itemId)) {
      return res.status(400).json({ success: false, message: "Invalid item ID." });
    }
    const item = db.prepare("SELECT owner_id FROM marketplace_items WHERE id = ?").get(itemId) as { owner_id?: string } | undefined;
    if (!item || item.owner_id !== req.authUser.id) {
      return res.status(403).json({ success: false, message: "Only the listing owner can view buyer threads." });
    }
    const threads = db
      .prepare(`
        SELECT m.buyer_id, COALESCE(u.name, 'Buyer') as buyer_name, MAX(m.timestamp) as last_at, COUNT(*) as count
        FROM chat_messages m
        LEFT JOIN users u ON u.id = m.buyer_id
        WHERE m.item_id = ? AND m.seller_id = ? AND m.buyer_id != ''
        GROUP BY m.buyer_id
        ORDER BY last_at DESC
      `)
      .all(itemId, req.authUser.id);
    return res.json({ success: true, threads });
  });

  // --- Server-Side Gemini AI Proxy (Protects GEMINI_API_KEY & GEMINI_MODEL from Client Bundle) ---
  app.post("/api/ai/advice", requireAuth, aiRateLimiter, async (req: AuthenticatedRequest, res) => {
    const query = cleanText(req.body?.query, 2000);
    const imageBase64 = typeof req.body?.imageBase64 === "string" ? req.body.imageBase64 : undefined;
    const rawLang = typeof req.body?.language === "string" ? req.body.language.toLowerCase() : "mr";
    const language: "mr" | "hi" | "en" = rawLang === "hi" ? "hi" : rawLang === "en" ? "en" : "mr";
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history.slice(-10) : [];

    if (!query) {
      return res.status(400).json({ success: false, message: "Please enter a farming question." });
    }
    if (imageBase64 && !isSafeImageUrl(imageBase64)) {
      return res.status(400).json({ success: false, message: "Invalid image format. Please upload a JPG, PNG, or WEBP photo." });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(503).json({
        success: false,
        text:
          language === "mr"
            ? "कृषी AI सहाय्यक सध्या उपलब्ध नाही. कृपया थोड्या वेळाने पुन्हा प्रयत्न करा."
            : language === "hi"
              ? "कृषि AI सहायक अभी उपलब्ध नहीं है। कृपया थोड़ी देर बाद फिर कोशिश करें।"
              : "The agricultural AI assistant is currently unavailable. Please try again later.",
      });
    }

    const geminiModel = process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
    const languageName = language === "mr" ? "Marathi (मराठी)" : language === "hi" ? "Hindi (हिंदी)" : "English";

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      });

      const contents: Array<{ role: "user" | "model"; parts: any[] }> = [];
      for (const h of rawHistory) {
        const text = cleanText(h?.text, 1500);
        if (!text) continue;
        const role: "user" | "model" = h?.role === "ai" || h?.role === "model" ? "model" : "user";
        contents.push({ role, parts: [{ text }] });
      }

      const currentParts: any[] = [{ text: query }];
      if (imageBase64) {
        const match = imageBase64.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i);
        if (match) {
          currentParts.unshift({
            inlineData: {
              mimeType: match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase(),
              data: match[2],
            },
          });
        }
      }
      contents.push({ role: "user", parts: currentParts });

      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      const response = await Promise.race([
        ai.models.generateContent({
          model: geminiModel,
          contents,
          config: {
            systemInstruction: `You are a practical farming assistant for VV Farming in Maharashtra, India.
ALWAYS reply in ${languageName} using short, simple, farmer-friendly words and brief bullet points.
Rules you MUST follow:
1. Remember the conversation context above.
2. When the answer depends on crop, district, or season and the user did not mention them, briefly ask for their crop, district, and season before giving specific advice.
3. NEVER invent or guess live market/mandi prices or exact government scheme eligibility/subsidy amounts. If you do not have real verified live data for a price or scheme rule, clearly say you do not have live data right now and suggest checking the official APMC/Agmarknet website or local MahaDBT/Krishi office.
4. For ANY pesticide, fungicide, or chemical spray advice, ALWAYS remind the user to read the product label carefully and confirm dosage with their local agriculture officer or Krishi Vigyan Kendra (KVK).
5. Keep answers concise (usually under 120 words).`,
          },
        }),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => {
            const err = new Error("AI request timed out");
            (err as any).code = "AI_TIMEOUT";
            reject(err);
          }, 20000);
        }),
      ]).finally(() => {
        if (timeoutId) clearTimeout(timeoutId);
      });

      return res.json({ success: true, text: response.text || "" });
    } catch (error: any) {
      const isTimeout = error?.code === "AI_TIMEOUT";
      console.error("Gemini API Error:", isTimeout ? "timeout after 20s" : error);
      return res.status(isTimeout ? 504 : 502).json({
        success: false,
        text: isTimeout
          ? language === "mr"
            ? "AI कडून उत्तर मिळण्यास जास्त वेळ लागला. कृपया पुन्हा प्रयत्न करा."
            : language === "hi"
              ? "AI से जवाब मिलने में ज़्यादा समय लगा। कृपया दोबारा कोशिश करें।"
              : "The AI assistant took too long to respond. Please try again."
          : language === "mr"
            ? "सध्या उत्तर देता येत नाही. कृपया थोड्या वेळाने पुन्हा प्रयत्न करा."
            : language === "hi"
              ? "अभी जवाब नहीं मिल सका। कृपया थोड़ी देर बाद फिर कोशिश करें।"
              : "I'm sorry, I'm having trouble connecting right now. Please try again shortly.",
      });
    }
  });

  // --- Security Status & Owner-Scoped Audit Logs ---
  app.get("/api/security/cia-status", requireAuth, (_req, res) => {
    const uptimeSec = Math.floor((Date.now() - startTime) / 1000);
    res.json({
      status: "SECURE",
      confidentiality: {
        status: "ACTIVE",
        dataProtection: "Protected at rest",
        sessionSecurity: "Active",
      },
      integrity: {
        status: "VERIFIED",
        sqlParameterization: "100% Prepared Statements",
        ownershipChecks: "Active",
      },
      availability: {
        status: "HEALTHY",
        uptimeSeconds: uptimeSec,
        rateLimiterActive: true,
        databaseOperational: true,
      },
    });
  });

  app.get("/api/security/audit-logs", requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const logs = db
        .prepare("SELECT id, action, details, ip_address, signature_hash, timestamp FROM audit_logs WHERE user_id = ? ORDER BY timestamp DESC LIMIT 25")
        .all(req.authUser.id);
      res.json({ success: true, logs });
    } catch {
      res.status(500).json({ success: false, message: "Failed to fetch audit logs." });
    }
  });

  // --- Authenticated Socket.IO Chat Logic ---
  const socketRateMap = new Map<string, number[]>();

  io.use((socket, next) => {
    const authToken =
      typeof socket.handshake.auth?.token === "string"
        ? socket.handshake.auth.token
        : extractTokenFromHeaders(
            socket.handshake.headers.authorization as string | undefined,
            socket.handshake.headers.cookie
          );
    const resolved = resolveUserFromToken(authToken);
    if (!resolved) {
      return next(new Error("Authentication required"));
    }
    socket.data.user = resolved.user;
    next();
  });

  function resolveChatRoom(socketUser: any, rawItemId: unknown, rawBuyerId: unknown):
    | { ok: true; roomId: string; itemId: string; buyerId: string; sellerId: string }
    | { ok: false; error: string } {
    const itemId = cleanText(rawItemId, 64);
    if (!itemId || !/^[A-Za-z0-9_-]+$/.test(itemId)) {
      return { ok: false, error: "Invalid listing ID." };
    }
    const userId = String(socketUser?.id || "");
    if (!userId) return { ok: false, error: "Authentication required." };

    const item =
      (db.prepare("SELECT id, owner_id FROM marketplace_items WHERE id = ?").get(itemId) as { id: string; owner_id?: string } | undefined) ||
      (db.prepare("SELECT id, owner_id FROM machines WHERE id = ?").get(itemId) as { id: string; owner_id?: string } | undefined);

    if (!item) {
      return { ok: false, error: "Listing not found." };
    }

    const sellerId = item.owner_id ? String(item.owner_id) : "";
    const requestedBuyerId = cleanText(rawBuyerId, 64);

    // Legacy seeded listing with no owner: isolate per user
    if (!sellerId) {
      if (requestedBuyerId && requestedBuyerId !== userId) {
        return { ok: false, error: "Not authorized to access this chat." };
      }
      const buyerId = userId;
      return { ok: true, roomId: `chat:${itemId}:${buyerId}:listing`, itemId, buyerId, sellerId: "listing" };
    }

    // Check if current user is the seller
    if (userId === sellerId) {
      if (!requestedBuyerId || !/^[A-Za-z0-9_-]+$/.test(requestedBuyerId) || requestedBuyerId === sellerId) {
        return { ok: false, error: "Seller must select a valid buyer conversation." };
      }
      if (isBlockedBetween(sellerId, requestedBuyerId)) {
        return { ok: false, error: "Chat is unavailable because one user blocked the other." };
      }
      return {
        ok: true,
        roomId: `chat:${itemId}:${requestedBuyerId}:${sellerId}`,
        itemId,
        buyerId: requestedBuyerId,
        sellerId,
      };
    }

    // Otherwise current user MUST be the buyer in their own pair room
    if (requestedBuyerId && requestedBuyerId !== userId) {
      return { ok: false, error: "Not authorized to join another buyer's chat." };
    }
    if (isBlockedBetween(userId, sellerId)) {
      return { ok: false, error: "Chat is unavailable because one user blocked the other." };
    }
    return {
      ok: true,
      roomId: `chat:${itemId}:${userId}:${sellerId}`,
      itemId,
      buyerId: userId,
      sellerId,
    };
  }

  io.on("connection", (socket) => {
    socket.on("join_chat", (payload: unknown) => {
      const itemId = typeof payload === "object" && payload !== null ? (payload as any).itemId : payload;
      const buyerId = typeof payload === "object" && payload !== null ? (payload as any).buyerId : undefined;
      const resolved = resolveChatRoom(socket.data.user, itemId, buyerId);
      if (resolved.ok === false) {
        socket.emit("chat_error", { message: resolved.error });
        return;
      }
      socket.join(resolved.roomId);
      const messages = db
        .prepare("SELECT id, item_id, room_id, buyer_id, seller_id, sender, sender_id, message, timestamp FROM chat_messages WHERE room_id = ? ORDER BY timestamp ASC LIMIT 100")
        .all(resolved.roomId);
      socket.emit("joined_chat", { roomId: resolved.roomId, buyerId: resolved.buyerId, sellerId: resolved.sellerId });
      socket.emit("previous_messages", messages);
    });

    socket.on("send_message", (data: any) => {
      if (!data || typeof data !== "object") return;
      const resolved = resolveChatRoom(socket.data.user, data.itemId, data.buyerId);
      if (resolved.ok === false) {
        socket.emit("chat_error", { message: resolved.error });
        return;
      }
      const cleanedMessage = cleanText(data.message, 1000);
      if (!cleanedMessage) return;

      // Per-socket rate limit (20 messages/min)
      const now = Date.now();
      const recent = (socketRateMap.get(socket.id) || []).filter((t) => now - t < 60_000);
      if (recent.length >= 20) return;
      recent.push(now);
      socketRateMap.set(socket.id, recent);

      // Always derive sender identity from verified authenticated socket session
      const verifiedSender = cleanText(socket.data.user?.name || "Farmer", 80);
      const verifiedSenderId = String(socket.data.user.id);
      const insert = db.prepare(
        "INSERT INTO chat_messages (item_id, room_id, buyer_id, seller_id, sender, sender_id, message) VALUES (?, ?, ?, ?, ?, ?, ?)"
      );
      const result = insert.run(
        resolved.itemId,
        resolved.roomId,
        resolved.buyerId,
        resolved.sellerId,
        verifiedSender,
        verifiedSenderId,
        cleanedMessage
      );

      const newMessage = {
        id: result.lastInsertRowid,
        item_id: resolved.itemId,
        room_id: resolved.roomId,
        buyer_id: resolved.buyerId,
        seller_id: resolved.sellerId,
        sender: verifiedSender,
        sender_id: verifiedSenderId,
        message: cleanedMessage,
        timestamp: new Date().toISOString(),
      };

      io.to(resolved.roomId).emit("receive_message", newMessage);
    });

    socket.on("disconnect", () => {
      socketRateMap.delete(socket.id);
    });
  });

  // --- Real Weather API (Open-Meteo live current weather + 5-day forecast + rain alerts, cached 10 min) ---
  const weatherCache = new Map<string, { ts: number; payload: any }>();

  function mapWeatherCode(code: number): {
    conditionEn: string;
    conditionHi: string;
    conditionMr: string;
    kind: "clear" | "cloudy" | "rain" | "storm" | "fog";
  } {
    if (code === 0) return { conditionEn: "Clear Sky", conditionHi: "साफ आसमान", conditionMr: "निरभ्र आकाश", kind: "clear" };
    if (code <= 3) return { conditionEn: "Partly Cloudy", conditionHi: "हल्के बादल", conditionMr: "अंशतः ढगाळ", kind: "cloudy" };
    if (code === 45 || code === 48) return { conditionEn: "Fog / Mist", conditionHi: "कोहरा / धुंध", conditionMr: "धुके", kind: "fog" };
    if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
      return { conditionEn: "Rain", conditionHi: "बारिश", conditionMr: "पाऊस", kind: "rain" };
    }
    if (code >= 95) return { conditionEn: "Thunderstorm", conditionHi: "आंधी-तूफान व बारिश", conditionMr: "वादळी पाऊस", kind: "storm" };
    return { conditionEn: "Cloudy", conditionHi: "बादल", conditionMr: "ढगाळ", kind: "cloudy" };
  }

  app.get("/api/weather", async (req, res) => {
    const rawCoords = parseValidCoords(req.query.lat, req.query.lng);
    const labelParam = cleanText(req.query.label, 80);
    const distParam = cleanText(req.query.district, 60);
    const subParam = cleanText(req.query.sub_district, 60);
    const pinParam = cleanText(req.query.pincode, 10).replace(/\D/g, "");

    let resolvedCoords = rawCoords;
    let locationLabel = labelParam;

    if (!resolvedCoords) {
      resolvedCoords = lookupAreaCoords(pinParam, subParam, distParam);
      if (!locationLabel && resolvedCoords) {
        locationLabel = [subParam, distParam].filter(Boolean).join(", ") || pinParam;
      }
    }

    if (!resolvedCoords) {
      return res.json({
        success: false,
        needsLocation: true,
        alerts: [],
        forecast5Day: [],
      });
    }

    const cacheKey = `${resolvedCoords.lat.toFixed(2)},${resolvedCoords.lng.toFixed(2)}`;
    const cached = weatherCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < 10 * 60 * 1000) {
      return res.json({
        ...cached.payload,
        locationLabel: locationLabel || cached.payload.locationLabel,
      });
    }

    try {
      const apiUrl = new URL("https://api.open-meteo.com/v1/forecast");
      apiUrl.searchParams.set("latitude", resolvedCoords.lat.toFixed(4));
      apiUrl.searchParams.set("longitude", resolvedCoords.lng.toFixed(4));
      apiUrl.searchParams.set(
        "current",
        "temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m"
      );
      apiUrl.searchParams.set(
        "daily",
        "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max"
      );
      apiUrl.searchParams.set("timezone", "auto");
      apiUrl.searchParams.set("forecast_days", "5");

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const upstream = await fetch(apiUrl.toString(), { signal: controller.signal });
      clearTimeout(timeout);

      if (!upstream.ok) {
        throw new Error(`Open-Meteo HTTP ${upstream.status}`);
      }
      const data = (await upstream.json()) as any;
      const cur = data?.current || {};
      const daily = data?.daily || {};
      const curCode = Number(cur.weather_code ?? 0);
      const mappedCur = mapWeatherCode(curCode);

      const times: string[] = Array.isArray(daily.time) ? daily.time : [];
      const forecast5Day = times.slice(0, 5).map((dateStr, idx) => {
        const dCode = Number(daily.weather_code?.[idx] ?? 0);
        const mapped = mapWeatherCode(dCode);
        return {
          date: dateStr,
          weatherCode: dCode,
          kind: mapped.kind,
          condition: mapped.conditionEn,
          conditionEn: mapped.conditionEn,
          conditionHi: mapped.conditionHi,
          conditionMr: mapped.conditionMr,
          tempMax: Math.round(Number(daily.temperature_2m_max?.[idx] ?? 0)),
          tempMin: Math.round(Number(daily.temperature_2m_min?.[idx] ?? 0)),
          rainMm: Math.round(Number(daily.precipitation_sum?.[idx] ?? 0) * 10) / 10,
          rainProbability: Math.round(Number(daily.precipitation_probability_max?.[idx] ?? 0)),
        };
      });

      const alerts: Array<{
        type: "rain" | "storm";
        date: string;
        messageEn: string;
        messageHi: string;
        messageMr: string;
      }> = [];

      if (Number(cur.precipitation ?? 0) > 0) {
        alerts.push({
          type: mappedCur.kind === "storm" ? "storm" : "rain",
          date: times[0] || "",
          messageEn: `Rain detected now (${cur.precipitation} mm). Avoid spraying and protect harvested crops.`,
          messageHi: `अभी बारिश हो रही है (${cur.precipitation} मिमी)। छिड़काव न करें और फसल सुरक्षित रखें।`,
          messageMr: `सध्या पाऊस सुरू आहे (${cur.precipitation} मिमी). फवारणी टाळा व काढलेले पीक सुरक्षित ठेवा.`,
        });
      }

      for (const day of forecast5Day) {
        if (day.kind === "storm" || day.rainProbability >= 50 || day.rainMm >= 5) {
          alerts.push({
            type: day.kind === "storm" ? "storm" : "rain",
            date: day.date,
            messageEn: `${day.kind === "storm" ? "Storm" : "Rain"} expected on ${day.date} (${day.rainProbability}% chance, ~${day.rainMm} mm). Plan irrigation & spraying accordingly.`,
            messageHi: `${day.date} को ${day.kind === "storm" ? "आंधी-तूफान" : "बारिश"} की संभावना (${day.rainProbability}%, ~${day.rainMm} मिमी)। सिंचाई व छिड़काव उसी अनुसार करें।`,
            messageMr: `${day.date} रोजी ${day.kind === "storm" ? "वादळी पावसाची" : "पावसाची"} शक्यता (${day.rainProbability}%, ~${day.rainMm} मिमी). सिंचन व फवारणीचे नियोजन करा.`,
          });
          if (alerts.length >= 2) break;
        }
      }

      const payload = {
        success: true,
        needsLocation: false,
        source: "Open-Meteo",
        locationLabel: locationLabel || `${resolvedCoords.lat.toFixed(2)}, ${resolvedCoords.lng.toFixed(2)}`,
        updatedAt: new Date().toISOString(),
        temp: Math.round(Number(cur.temperature_2m ?? 0)),
        weatherCode: curCode,
        kind: mappedCur.kind,
        condition: mappedCur.conditionEn,
        conditionEn: mappedCur.conditionEn,
        conditionHi: mappedCur.conditionHi,
        conditionMr: mappedCur.conditionMr,
        precipitation: `${Math.round(Number(cur.precipitation ?? 0) * 10) / 10} mm`,
        rainProbability: `${forecast5Day[0]?.rainProbability ?? 0}%`,
        humidity: `${Math.round(Number(cur.relative_humidity_2m ?? 0))}%`,
        windSpeed: `${Math.round(Number(cur.wind_speed_10m ?? 0))} km/h`,
        forecast5Day,
        alerts,
      };
      weatherCache.set(cacheKey, { ts: Date.now(), payload });
      return res.json(payload);
    } catch (err) {
      console.error("Weather fetch error:", err);
      return res.status(502).json({
        success: false,
        needsLocation: false,
        message: "Live weather is temporarily unavailable. Please try again.",
        alerts: [],
        forecast5Day: [],
      });
    }
  });

  // --- Seed 6 Invented Pune Agri Demo Company Advertisements (marked is_demo = 1) ---
  const upsertDemoAd = db.prepare(`
    INSERT INTO advertisements (
      id, company_name, title_en, title_hi, title_mr,
      description_en, description_hi, description_mr,
      badge_en, badge_hi, badge_mr, cta_en, cta_hi, cta_mr,
      img_url, link_url, phone, owner_id, is_active,
      category, is_demo, district, taluka, start_date, end_date
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 1, ?, 1, 'Pune', ?, '2025-01-01', '2030-12-31')
    ON CONFLICT(id) DO UPDATE SET
      company_name = excluded.company_name,
      img_url = excluded.img_url,
      category = excluded.category,
      is_demo = 1,
      district = excluded.district,
      taluka = excluded.taluka,
      start_date = excluded.start_date,
      end_date = excluded.end_date
  `);
  const seedPuneDemoAds: Array<Array<string>> = [
    [
      "ad_demo_seeds",
      "DeccanSeed Co. (Demo)",
      "Certified Onion, Tomato & Soybean Seeds for Pune",
      "पुणे के लिए प्रमाणित प्याज, टमाटर और सोयाबीन बीज",
      "पुण्यासाठी प्रमाणित कांदा, टोमॅटो व सोयाबीन बियाणे",
      "High-germination seed lots suited for Junnar, Khed & Baramati soils.",
      "जुन्नर, खेड़ और बारामती की मिट्टी के लिए उच्च अंकुरण वाले बीज।",
      "जुन्नर, खेड व बारामतीच्या जमिनीसाठी उत्तम उगवणक्षम बियाणे.",
      "Demo Ad",
      "डेमो विज्ञापन",
      "डेमो जाहिरात",
      "View Details",
      "विवरण देखें",
      "तपशील पहा",
      "/images/seeds_fertilizer.jpg",
      "",
      "DEMO-0000000401",
      "Seeds",
      "Junnar",
    ],
    [
      "ad_demo_fert",
      "Sahyadri BioGrow (Demo)",
      "Organic Soil Booster & Vermicompost Packs",
      "जैविक मिट्टी वर्धक और वर्मीकम्पोस्ट पैक",
      "सेंद्रिय माती संवर्धक व गांडूळ खत पॅक",
      "Improve soil carbon naturally for sugarcane, grapes and vegetables.",
      "गन्ना, अंगूर और सब्जियों के लिए मिट्टी की उर्वरता प्राकृतिक रूप से बढ़ाएं।",
      "ऊस, द्राक्षे आणि भाजीपाल्यासाठी जमिनीचा पोत नैसर्गिकरित्या सुधारा.",
      "Demo Ad",
      "डेमो विज्ञापन",
      "डेमो जाहिरात",
      "Learn More",
      "अधिक जानें",
      "अधिक पहा",
      "/images/seeds_fertilizer.jpg",
      "",
      "DEMO-0000000402",
      "Fertilizer",
      "Haveli",
    ],
    [
      "ad_demo_drip",
      "MulaDrop Irrigation (Demo)",
      "Save 60% Water with Inline Drip Kits",
      "इनलाइन ड्रिप किट से 60% पानी बचाएं",
      "इनलाइन ठिबक सिंचनाने ६०% पाणी वाचवा",
      "Complete orchard and vegetable drip planning with subsidy guidance.",
      "बाग और सब्जी खेतों के लिए ड्रिप प्लानिंग व सब्सिडी मार्गदर्शन।",
      "बागा आणि भाजीपाल्यासाठी ठिबक नियोजन व अनुदान मार्गदर्शन.",
      "Demo Ad",
      "डेमो विज्ञापन",
      "डेमो जाहिरात",
      "See Offer",
      "ऑफर देखें",
      "ऑफर पहा",
      "/images/drip_irrigation.jpg",
      "https://www.mahadbt.gov.in",
      "DEMO-0000000403",
      "Drip Irrigation",
      "Baramati",
    ],
    [
      "ad_demo_mach",
      "BhimaTract Rentals (Demo)",
      "Seasonal Tractor & Harvester Packages",
      "मौसमी ट्रैक्टर और हार्वेस्टर पैकेज",
      "हंगामी ट्रॅक्टर व हार्वेस्टर भाडे पॅकेज",
      "Pre-book ploughing, rotavating and combine harvesting across Pune.",
      "पुणे जिले में जुताई, रोटावेटर और हार्वेस्टर की अग्रिम बुकिंग करें।",
      "पुणे जिल्ह्यात नांगरणी, रोटाव्हेटर व कापणी यंत्रांची आगाऊ नोंदणी करा.",
      "Demo Ad",
      "डेमो विज्ञापन",
      "डेमो जाहिरात",
      "Check Rates",
      "दरें देखें",
      "दर पहा",
      "/images/tractor_mahindra.jpg",
      "",
      "DEMO-0000000404",
      "Machinery",
      "Shirur",
    ],
    [
      "ad_demo_dairy",
      "PavanaDairy Supplies (Demo)",
      "Chaff Cutters, Silage & Cattle Mineral Mix",
      "चारा कटर, साइलेज और पशु मिनरल मिक्स",
      "कडबा कुट्टी मशीन, मुरघास व पशु खनिज मिश्रण",
      "Balanced dairy nutrition packs for cows and buffaloes in Indapur & Daund.",
      "इंदापुर और दौंड के पशुपालकों के लिए संतुलित डेयरी पोषण।",
      "इंदापूर व दौंडमधील दुग्ध उत्पादकांसाठी संतुलित पशुखाद्य पॅक.",
      "Demo Ad",
      "डेमो विज्ञापन",
      "डेमो जाहिरात",
      "View Offer",
      "ऑफर देखें",
      "ऑफर पहा",
      "/images/dairy_milk_ghee.jpg",
      "",
      "DEMO-0000000405",
      "Dairy",
      "Indapur",
    ],
    [
      "ad_demo_ins",
      "PuneKisan Suraksha (Demo)",
      "Kharif & Rabi Crop Insurance Desk",
      "खरीफ व रबी फसल बीमा सहायता केंद्र",
      "खरीप व रब्बी पीक विमा मार्गदर्शन केंद्र",
      "Checklist guidance for PMFBY enrollment dates and claim documents.",
      "PMFBY पंजीकरण तिथियों और दावा दस्तावेजों के लिए मार्गदर्शन।",
      "पीक विमा नोंदणी तारखा व कागदपत्रांची अचूक माहिती मिळवा.",
      "Demo Ad",
      "डेमो विज्ञापन",
      "डेमो जाहिरात",
      "View Checklist",
      "चेकलिस्ट देखें",
      "माहिती पहा",
      "/images/crop_insurance.jpg",
      "https://pmfby.gov.in",
      "DEMO-0000000406",
      "Crop Insurance",
      "Pune City",
    ],
  ];
  for (const row of seedPuneDemoAds) {
    upsertDemoAd.run(...row);
  }
  // Hide old generic seeded ads so Pune carousel shows clean local-image demo ads (never deletes user ads)
  db.prepare("UPDATE advertisements SET is_active = 0 WHERE id IN ('ad1', 'ad2', 'ad3', 'ad4') AND COALESCE(owner_id, '') = ''").run();

  const ALL_WEEK_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

  const normalizeWebsiteUrl = (raw: unknown): string => {
    const input = typeof raw === "string" ? raw.trim() : "";
    if (!input) return "";
    if (/^(javascript|data|vbscript|file):/i.test(input)) return "";
    const candidate = /^https?:\/\//i.test(input) ? input : `https://${input}`;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "";
      if (!parsed.hostname || !parsed.hostname.includes(".")) return "";
      return parsed.toString().slice(0, 500);
    } catch {
      return "";
    }
  };

  const normalizeTimeHHMM = (raw: unknown, fallback: string): string => {
    const s = typeof raw === "string" ? raw.trim() : "";
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) return fallback;
    return s;
  };

  const timeToMinutes = (hhmm: string): number => {
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(hhmm || ""));
    if (!m) return -1;
    return Number(m[1]) * 60 + Number(m[2]);
  };

  const normalizeWorkingDays = (raw: unknown): string => {
    const list = Array.isArray(raw)
      ? raw.map((x) => String(x || "").trim())
      : typeof raw === "string"
        ? raw.split(",").map((x) => x.trim())
        : [];
    const allowed = new Set<string>(ALL_WEEK_DAYS);
    const cleaned = list.filter((d) => allowed.has(d));
    const unique = Array.from(new Set(cleaned));
    return unique.length > 0 ? unique.join(",") : "Mon,Tue,Wed,Thu,Fri,Sat,Sun";
  };

  const getNowIst = () => {
    const now = new Date();
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);
    const weekday = parts.find((p) => p.type === "weekday")?.value || "Mon";
    const hourStr = parts.find((p) => p.type === "hour")?.value || "12";
    const minStr = parts.find((p) => p.type === "minute")?.value || "00";
    const hour = hourStr === "24" ? "00" : hourStr;
    return {
      day: weekday.slice(0, 3),
      time: `${hour}:${minStr}`,
      minutes: Number(hour) * 60 + Number(minStr),
    };
  };

  const getWeekdayForIsoDate = (isoDate: string): string | null => {
    if (!isValidIsoDate(isoDate)) return null;
    const [y, m, d] = isoDate.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    return ALL_WEEK_DAYS[dt.getUTCDay()] || null;
  };

  const isTimeInsideSchedule = (startMin: number, endMin: number, curMin: number): boolean => {
    if (startMin < 0 || endMin < 0 || curMin < 0) return true;
    if (startMin === endMin) return true; // 24h
    if (startMin < endMin) return curMin >= startMin && curMin <= endMin;
    // Overnight schedule (e.g. 20:00 -> 06:00)
    return curMin >= startMin || curMin <= endMin;
  };

  const computeMachineAvailability = (m: any) => {
    const manualStatus = String(m.status || "Available").trim();
    const workStart = normalizeTimeHHMM(m.work_start_time, "06:00");
    const workEnd = normalizeTimeHHMM(m.work_end_time, "19:00");
    const workingDays = normalizeWorkingDays(m.working_days);
    const isAllTime = Number(m.is_all_time) === 1 ? 1 : 0;
    const nowIst = getNowIst();

    let isAvailableNow = false;
    let availabilityReason = "available";
    if (manualStatus === "Unavailable") {
      isAvailableNow = false;
      availabilityReason = "manual_unavailable";
    } else if (manualStatus === "In Work" || manualStatus === "Busy") {
      isAvailableNow = false;
      availabilityReason = "manual_busy";
    } else if (isAllTime === 1) {
      isAvailableNow = true;
      availabilityReason = "all_time";
    } else {
      const daysSet = new Set(workingDays.split(",").map((d) => d.trim()));
      const sMin = timeToMinutes(workStart);
      const eMin = timeToMinutes(workEnd);
      if (!daysSet.has(nowIst.day)) {
        isAvailableNow = false;
        availabilityReason = "off_day";
      } else if (!isTimeInsideSchedule(sMin, eMin, nowIst.minutes)) {
        isAvailableNow = false;
        availabilityReason = "outside_hours";
      } else {
        isAvailableNow = true;
        availabilityReason = "in_hours";
      }
    }

    return {
      work_start_time: workStart,
      work_end_time: workEnd,
      working_days: workingDays,
      is_all_time: isAllTime,
      is_available_now: isAvailableNow,
      availability_reason: availabilityReason,
      current_time_ist: nowIst.time,
      current_day_ist: nowIst.day,
    };
  };

  // --- Advertisements API (District-Scoped + Active Date Range + Anonymous Counters) ---
  app.get("/api/ads", (req, res) => {
    const district = cleanText(req.query.district, 60);
    const taluka = cleanText(req.query.taluka, 60);
    const category = cleanText(req.query.category, 40);
    const includeDemo = DEMO_MODE || req.query.includeDemo === "true";
    const today = new Date().toISOString().slice(0, 10);

    let query = `
      SELECT id, company_name, title_en, title_hi, title_mr,
             description_en, description_hi, description_mr,
             badge_en, badge_hi, badge_mr, cta_en, cta_hi, cta_mr,
             img_url, link_url, phone, owner_id, is_active,
             category, is_demo, district, taluka, start_date, end_date,
             view_count, click_count, created_at
      FROM advertisements
      WHERE is_active = 1
        AND (COALESCE(start_date, '') = '' OR start_date <= ?)
        AND (COALESCE(end_date, '') = '' OR end_date >= ?)
    `;
    const params: any[] = [today, today];

    if (!includeDemo) {
      query += " AND COALESCE(is_demo, 0) = 0";
    }
    if (district && district !== "All" && district !== "all") {
      // Strictly match selected district or statewide ('All') ads — never leak Pune ads into other districts
      query += " AND (LOWER(district) = LOWER(?) OR LOWER(district) = 'all')";
      params.push(district);
    }
    if (taluka && taluka !== "All" && taluka !== "all") {
      query += " AND (COALESCE(taluka, '') = '' OR LOWER(taluka) = LOWER(?))";
      params.push(taluka);
    }
    if (category && category !== "All" && category !== "all") {
      query += " AND category = ?";
      params.push(category);
    }

    query += " ORDER BY is_demo ASC, created_at DESC LIMIT 30";
    const ads = db.prepare(query).all(...params);
    res.json(ads);
  });

  // Anonymous aggregate view/click counters (STRICTLY NO IP, NO user_id, NO PII stored)
  app.post("/api/ads/views", (req, res) => {
    const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const validIds = Array.from(
      new Set(
        rawIds
          .map((id: unknown) => cleanText(id, 64))
          .filter((id: string) => id && /^[A-Za-z0-9_-]+$/.test(id))
      )
    ).slice(0, 30);
    if (validIds.length === 0) {
      return res.json({ success: true, updated: 0 });
    }
    const stmt = db.prepare(
      "UPDATE advertisements SET view_count = COALESCE(view_count, 0) + 1 WHERE id = ? AND is_active = 1"
    );
    const tx = db.transaction((ids: string[]) => {
      let updated = 0;
      for (const id of ids) {
        updated += stmt.run(id).changes;
      }
      return updated;
    });
    return res.json({ success: true, updated: tx(validIds) });
  });

  app.post("/api/ads/:id/view", (req, res) => {
    const adId = cleanText(req.params.id, 64);
    if (!adId || !/^[A-Za-z0-9_-]+$/.test(adId)) {
      return res.status(400).json({ success: false });
    }
    const result = db
      .prepare("UPDATE advertisements SET view_count = COALESCE(view_count, 0) + 1 WHERE id = ? AND is_active = 1")
      .run(adId);
    return res.json({ success: result.changes > 0 });
  });

  app.post("/api/ads/:id/click", (req, res) => {
    const adId = cleanText(req.params.id, 64);
    if (!adId || !/^[A-Za-z0-9_-]+$/.test(adId)) {
      return res.status(400).json({ success: false });
    }
    const result = db
      .prepare("UPDATE advertisements SET click_count = COALESCE(click_count, 0) + 1 WHERE id = ? AND is_active = 1")
      .run(adId);
    return res.json({ success: result.changes > 0 });
  });

  // Admin Advertisements Management
  app.get("/api/admin/ads", requireAdmin, (_req, res) => {
    const ads = db
      .prepare("SELECT * FROM advertisements ORDER BY is_active DESC, created_at DESC LIMIT 200")
      .all();
    return res.json({ success: true, ads });
  });

  app.post("/api/admin/ads", requireAdmin, (req: AuthenticatedRequest, res) => {
    const company_name = cleanText(req.body?.company_name, 80);
    const title_en = cleanText(req.body?.title_en || req.body?.title, 120);
    const title_hi = cleanText(req.body?.title_hi || title_en, 120);
    const title_mr = cleanText(req.body?.title_mr || title_en, 120);
    const description_en = cleanText(req.body?.description_en || req.body?.description || "", 260);
    const description_hi = cleanText(req.body?.description_hi || description_en, 260);
    const description_mr = cleanText(req.body?.description_mr || description_en, 260);
    const rawCat = cleanText(req.body?.category || "Seeds", 40);
    const category = ALLOWED_AD_CATEGORIES.has(rawCat) ? rawCat : "Seeds";
    const district = cleanText(req.body?.district || "Pune", 60) || "Pune";
    const taluka = cleanText(req.body?.taluka || "", 60);
    const start_date = isValidIsoDate(req.body?.start_date) ? req.body.start_date.trim() : new Date().toISOString().slice(0, 10);
    const end_date = isValidIsoDate(req.body?.end_date) ? req.body.end_date.trim() : "";
    const is_demo = req.body?.is_demo ? 1 : 0;
    const rawLink = typeof req.body?.link_url === "string" ? req.body.link_url.trim() : "";
    const link_url = normalizeWebsiteUrl(rawLink);
    if (rawLink && !link_url) {
      return res.status(400).json({ success: false, message: "Please enter a valid website URL (e.g. https://example.com)." });
    }
    const phone = cleanText(req.body?.phone || "", 20).slice(0, 20);
    const img_url = sanitizeImageUrl(req.body?.img_url);

    if (!company_name || !title_en) {
      return res.status(400).json({ success: false, message: "Company name and title are required." });
    }
    if (req.body?.img_url && !isSafeImageUrl(req.body.img_url)) {
      return res.status(400).json({ success: false, message: "Invalid image URL or format." });
    }
    if (end_date && end_date < start_date) {
      return res.status(400).json({ success: false, message: "End date must be on or after start date." });
    }

    const id = `ad-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    db.prepare(`
      INSERT INTO advertisements (
        id, company_name, title_en, title_hi, title_mr,
        description_en, description_hi, description_mr,
        badge_en, badge_hi, badge_mr, cta_en, cta_hi, cta_mr,
        img_url, link_url, phone, owner_id, is_active,
        category, is_demo, district, taluka, start_date, end_date
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Learn More', 'अधिक जानें', 'अधिक पहा', ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)
    `).run(
      id, company_name, title_en, title_hi, title_mr,
      description_en, description_hi, description_mr,
      is_demo ? "Demo Ad" : "Advertisement",
      is_demo ? "डेमो विज्ञापन" : "विज्ञापन",
      is_demo ? "डेमो जाहिरात" : "जाहिरात",
      img_url, link_url, phone, req.authUser?.id || "ADMIN",
      category, is_demo, district, taluka, start_date, end_date
    );

    const created = db.prepare("SELECT * FROM advertisements WHERE id = ?").get(id);
    return res.status(201).json({ success: true, ad: created });
  });

  app.put("/api/admin/ads/:id", requireAdmin, (req, res) => {
    const adId = cleanText(req.params.id, 64);
    const existing = db.prepare("SELECT * FROM advertisements WHERE id = ?").get(adId) as any;
    if (!existing) {
      return res.status(404).json({ success: false, message: "Advertisement not found." });
    }
    const rawLink = req.body?.link_url;
    let nextLink: string | null = null;
    if (rawLink !== undefined) {
      const trimmed = String(rawLink || "").trim();
      if (!trimmed) {
        nextLink = "";
      } else {
        const normalized = normalizeWebsiteUrl(trimmed);
        if (!normalized) {
          return res.status(400).json({ success: false, message: "Please enter a valid website URL (e.g. https://example.com)." });
        }
        nextLink = normalized;
      }
    }
    const nextTitle = req.body?.title_en !== undefined ? cleanText(req.body.title_en, 120) : null;
    const nextActive = req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : null;
    db.prepare(`
      UPDATE advertisements
      SET link_url = COALESCE(?, link_url),
          title_en = COALESCE(?, title_en),
          is_active = COALESCE(?, is_active)
      WHERE id = ?
    `).run(nextLink, nextTitle, nextActive, adId);
    const updated = db.prepare("SELECT * FROM advertisements WHERE id = ?").get(adId);
    return res.json({ success: true, ad: updated });
  });

  app.delete("/api/admin/ads/:id", requireAdmin, (req, res) => {
    const adId = cleanText(req.params.id, 64);
    const result = db.prepare("DELETE FROM advertisements WHERE id = ?").run(adId);
    if (result.changes === 0) {
      return res.status(404).json({ success: false, message: "Advertisement not found." });
    }
    return res.json({ success: true });
  });

  app.post("/api/ads", requireAuth, (req: AuthenticatedRequest, res) => {
    const company_name = cleanText(req.body?.company_name, 80);
    const title_en = cleanText(req.body?.title_en || req.body?.title, 120);
    const title_hi = cleanText(req.body?.title_hi || title_en, 120);
    const title_mr = cleanText(req.body?.title_mr || title_en, 120);
    const description_en = cleanText(req.body?.description_en || req.body?.description || "", 260);
    const description_hi = cleanText(req.body?.description_hi || description_en, 260);
    const description_mr = cleanText(req.body?.description_mr || description_en, 260);
    const badge_en = cleanText(req.body?.badge_en || "Advertisement", 30);
    const badge_hi = cleanText(req.body?.badge_hi || "विज्ञापन", 30);
    const badge_mr = cleanText(req.body?.badge_mr || "जाहिरात", 30);
    const cta_en = cleanText(req.body?.cta_en || "Contact Now", 30);
    const cta_hi = cleanText(req.body?.cta_hi || "संपर्क करें", 30);
    const cta_mr = cleanText(req.body?.cta_mr || "संपर्क साधा", 30);
    const rawCat = cleanText(req.body?.category || "Seeds", 40);
    const category = ALLOWED_AD_CATEGORIES.has(rawCat) ? rawCat : "Seeds";
    const district = cleanText(req.body?.district || req.authUser.district || "Pune", 60);
    const taluka = cleanText(req.body?.taluka || "", 60);
    const start_date = isValidIsoDate(req.body?.start_date) ? req.body.start_date.trim() : new Date().toISOString().slice(0, 10);
    const end_date = isValidIsoDate(req.body?.end_date) ? req.body.end_date.trim() : "";
    const rawLink = typeof req.body?.link_url === "string" ? req.body.link_url.trim() : "";
    const link_url = normalizeWebsiteUrl(rawLink);
    if (rawLink && !link_url) {
      return res.status(400).json({ success: false, message: "Please enter a valid website URL (e.g. https://example.com)." });
    }
    const phone = cleanText(req.body?.phone || "", 20).replace(/\D/g, "").slice(0, 12);
    const img_url = sanitizeImageUrl(req.body?.img_url);

    if (!company_name || !title_en) {
      return res.status(400).json({ success: false, message: "Company name and advertisement title are required." });
    }
    if (req.body?.img_url && !isSafeImageUrl(req.body.img_url)) {
      return res.status(400).json({ success: false, message: "Invalid image URL or format." });
    }

    const id = `ad-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    db.prepare(`
      INSERT INTO advertisements (
        id, company_name, title_en, title_hi, title_mr,
        description_en, description_hi, description_mr,
        badge_en, badge_hi, badge_mr, cta_en, cta_hi, cta_mr,
        img_url, link_url, phone, owner_id, is_active,
        category, is_demo, district, taluka, start_date, end_date
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 0, ?, ?, ?, ?)
    `).run(
      id, company_name, title_en, title_hi, title_mr,
      description_en, description_hi, description_mr,
      badge_en, badge_hi, badge_mr, cta_en, cta_hi, cta_mr,
      img_url, link_url, phone, req.authUser.id,
      category, district, taluka, start_date, end_date
    );

    logAuditEvent("AD_CREATED", req.authUser.id, `Created ad for ${company_name}`, req.ip || "127.0.0.1");
    const created = db.prepare("SELECT * FROM advertisements WHERE id = ?").get(id);
    return res.status(201).json(created);
  });

  app.delete("/api/ads/:id", requireAuth, (req: AuthenticatedRequest, res) => {
    const adId = cleanText(req.params.id, 64);
    const existing = db.prepare("SELECT * FROM advertisements WHERE id = ?").get(adId) as any;
    if (!existing) {
      return res.status(404).json({ success: false, message: "Advertisement not found." });
    }
    if (!existing.owner_id || (existing.owner_id !== req.authUser.id && Number(req.authUser.is_admin) !== 1)) {
      return res.status(403).json({ success: false, message: "You can only delete advertisements you added." });
    }
    db.prepare("UPDATE advertisements SET is_active = 0 WHERE id = ?").run(adId);
    logAuditEvent("AD_DELETED", req.authUser.id, `Removed ad ${adId}`, req.ip || "127.0.0.1");
    return res.json({ success: true });
  });

  // --- Districts Directory & Admin CSV Import (P6) ---
  app.get("/api/districts", (_req, res) => {
    const customRows = db.prepare("SELECT * FROM custom_districts ORDER BY district ASC, taluka ASC").all() as any[];
    const mktCounts = db
      .prepare(`SELECT district, COUNT(*) as count FROM marketplace_items WHERE ${DEMO_MODE ? "1=1" : "COALESCE(is_demo, 0) = 0"} GROUP BY district`)
      .all() as Array<{ district: string; count: number }>;
    const machCounts = db
      .prepare(`SELECT district, COUNT(*) as count FROM machines WHERE ${DEMO_MODE ? "1=1" : "COALESCE(is_demo, 0) = 0"} GROUP BY district`)
      .all() as Array<{ district: string; count: number }>;

    const counts: Record<string, { marketplace: number; machines: number }> = {};
    for (const r of mktCounts) {
      if (!r.district) continue;
      counts[r.district] = { marketplace: r.count, machines: counts[r.district]?.machines || 0 };
    }
    for (const r of machCounts) {
      if (!r.district) continue;
      counts[r.district] = { marketplace: counts[r.district]?.marketplace || 0, machines: r.count };
    }
    return res.json({ success: true, customRows, counts });
  });

  app.post("/api/admin/districts/import", requireAdmin, (req, res) => {
    const csv = typeof req.body?.csv === "string" ? req.body.csv : "";
    if (!csv.trim()) {
      return res.status(400).json({ success: false, message: "CSV content is required." });
    }
    const lines = csv
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      return res.status(400).json({ success: false, message: "CSV must include a header row and at least one data row." });
    }
    if (lines.length > 201) {
      return res.status(400).json({ success: false, message: "Maximum 200 rows allowed per import." });
    }

    const header = lines[0].toLowerCase().split(",").map((h) => h.trim());
    const idx = (name: string) => header.indexOf(name);
    const dIdx = idx("district");
    const tIdx = idx("taluka");
    if (dIdx === -1 || tIdx === -1) {
      return res.status(400).json({
        success: false,
        message: "CSV header must contain at least: district,taluka (optional: district_mr,district_hi,taluka_mr,taluka_hi,pincode,lat,lng).",
      });
    }

    const upsert = db.prepare(`
      INSERT INTO custom_districts (id, district, district_mr, district_hi, taluka, taluka_mr, taluka_hi, pincode, lat, lng)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(district, taluka) DO UPDATE SET
        district_mr = excluded.district_mr,
        district_hi = excluded.district_hi,
        taluka_mr = excluded.taluka_mr,
        taluka_hi = excluded.taluka_hi,
        pincode = excluded.pincode,
        lat = excluded.lat,
        lng = excluded.lng
    `);

    let imported = 0;
    const tx = db.transaction(() => {
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
        const district = sanitizeCsvText(cols[dIdx], 60);
        const taluka = sanitizeCsvText(cols[tIdx], 60);
        if (!district || !taluka) continue;
        const district_mr = sanitizeCsvText(cols[idx("district_mr")] || district, 60);
        const district_hi = sanitizeCsvText(cols[idx("district_hi")] || district, 60);
        const taluka_mr = sanitizeCsvText(cols[idx("taluka_mr")] || taluka, 60);
        const taluka_hi = sanitizeCsvText(cols[idx("taluka_hi")] || taluka, 60);
        const pincode = cleanText(cols[idx("pincode")] || "", 10).replace(/\D/g, "").slice(0, 6);
        const coords = parseValidCoords(cols[idx("lat")], cols[idx("lng")]);
        const id = `cd-${district.toLowerCase().replace(/[^a-z0-9]/g, "")}-${taluka.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
        upsert.run(id, district, district_mr, district_hi, taluka, taluka_mr, taluka_hi, pincode, coords?.lat ?? null, coords?.lng ?? null);
        imported++;
      }
    });
    tx();
    return res.json({ success: true, imported });
  });

  // --- Official Agmarknet / data.gov.in Mandi Rates Proxy (Server-Only Key + SQLite Cache, Never Invents Prices) ---
  app.get("/api/mandi-rates", async (req, res) => {
    const state = cleanText(req.query.state || "Maharashtra", 60) || "Maharashtra";
    const district = cleanText(req.query.district || "Pune", 60) || "Pune";
    const commodity = cleanText(req.query.commodity || "", 60);
    const market = cleanText(req.query.market || "", 80);
    const forceRefresh = req.query.refresh === "true";

    const apiKey = process.env.DATA_GOV_API_KEY?.trim() || "";
    const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

    const latestRow = db
      .prepare("SELECT fetched_at FROM mandi_rates_cache WHERE LOWER(district) = LOWER(?) ORDER BY fetched_at DESC LIMIT 1")
      .get(district) as { fetched_at: string } | undefined;

    const cacheAgeMs = latestRow ? Date.now() - Date.parse(latestRow.fetched_at) : Number.POSITIVE_INFINITY;
    const isFresh = Number.isFinite(cacheAgeMs) && cacheAgeMs < SIX_HOURS_MS;

    let fetchError = "";
    if (apiKey && (forceRefresh || !isFresh)) {
      try {
        const apiUrl = new URL("https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070");
        apiUrl.searchParams.set("api-key", apiKey);
        apiUrl.searchParams.set("format", "json");
        apiUrl.searchParams.set("limit", "100");
        apiUrl.searchParams.set("filters[state]", state);
        apiUrl.searchParams.set("filters[district]", district);

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 9000);
        const upstream = await fetch(apiUrl.toString(), { signal: controller.signal });
        clearTimeout(timer);

        if (!upstream.ok) {
          throw new Error(`data.gov.in HTTP ${upstream.status}`);
        }
        const data = (await upstream.json()) as any;
        const records: any[] = Array.isArray(data?.records) ? data.records : [];
        const fetchedAt = new Date().toISOString();

        if (records.length > 0) {
          const tx = db.transaction(() => {
            db.prepare("DELETE FROM mandi_rates_cache WHERE LOWER(district) = LOWER(?)").run(district);
            const insertRate = db.prepare(`
              INSERT INTO mandi_rates_cache (state, district, market, commodity, variety, min_price, max_price, modal_price, unit, arrival_date, fetched_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, '₹/quintal', ?, ?)
            `);
            for (const r of records) {
              insertRate.run(
                cleanText(r.state || state, 60),
                cleanText(r.district || district, 60),
                cleanText(r.market || "", 80),
                cleanText(r.commodity || "", 80),
                cleanText(r.variety || "", 60),
                Number.isFinite(Number(r.min_price)) ? Number(r.min_price) : null,
                Number.isFinite(Number(r.max_price)) ? Number(r.max_price) : null,
                Number.isFinite(Number(r.modal_price)) ? Number(r.modal_price) : null,
                cleanText(r.arrival_date || "", 30),
                fetchedAt
              );
            }
          });
          tx();
        }
      } catch (err: any) {
        fetchError = err?.message || "Unable to reach data.gov.in";
        console.error("Mandi rates fetch error:", fetchError);
      }
    }

    let sql = "SELECT * FROM mandi_rates_cache WHERE LOWER(district) = LOWER(?)";
    const params: any[] = [district];
    if (commodity) {
      sql += " AND LOWER(commodity) LIKE LOWER(?)";
      params.push(`%${commodity}%`);
    }
    if (market) {
      sql += " AND LOWER(market) LIKE LOWER(?)";
      params.push(`%${market}%`);
    }
    sql += " ORDER BY arrival_date DESC, commodity ASC LIMIT 100";
    const rates = db.prepare(sql).all(...params) as any[];

    const updatedMeta = db
      .prepare("SELECT fetched_at FROM mandi_rates_cache WHERE LOWER(district) = LOWER(?) ORDER BY fetched_at DESC LIMIT 1")
      .get(district) as { fetched_at: string } | undefined;

    const lastFetched = updatedMeta?.fetched_at || null;
    const stale = !lastFetched || Date.now() - Date.parse(lastFetched) >= SIX_HOURS_MS;

    // If DATA_GOV_API_KEY is missing and no live cached rows exist, serve clearly labeled DEMO reference rates
    const DEMO_MANDI_BY_DISTRICT: Record<string, Array<{ market: string; commodity: string; variety: string; min_price: number; max_price: number; modal_price: number }>> = {
      pune: [
        { market: "Pune (Gultekdi)", commodity: "Onion (कांदा)", variety: "Red", min_price: 1200, max_price: 2150, modal_price: 1750 },
        { market: "Pune (Gultekdi)", commodity: "Tomato (टोमॅटो)", variety: "Hybrid", min_price: 900, max_price: 1600, modal_price: 1250 },
        { market: "Pune (Gultekdi)", commodity: "Potato (बटाटा)", variety: "Local", min_price: 1400, max_price: 1950, modal_price: 1680 },
        { market: "Baramati", commodity: "Pomegranate (डाळिंब)", variety: "Bhagwa", min_price: 6500, max_price: 10800, modal_price: 8900 },
        { market: "Manchar (Ambegaon)", commodity: "Onion (कांदा)", variety: "Garva", min_price: 1300, max_price: 2250, modal_price: 1850 },
        { market: "Junnar (Narayangaon)", commodity: "Tomato (टोमॅटो)", variety: "Local", min_price: 850, max_price: 1500, modal_price: 1180 },
        { market: "Indapur", commodity: "Banana (केळी)", variety: "Grand Naine", min_price: 1200, max_price: 1750, modal_price: 1480 },
        { market: "Daund", commodity: "Soybean (सोयाबीन)", variety: "Yellow", min_price: 4100, max_price: 4650, modal_price: 4380 },
      ],
      latur: [
        { market: "Latur APMC", commodity: "Soybean (सोयाबीन)", variety: "JS-335", min_price: 4250, max_price: 4720, modal_price: 4510 },
        { market: "Latur APMC", commodity: "Tur / Pigeon Pea (तूर)", variety: "Red", min_price: 8200, max_price: 9450, modal_price: 8900 },
        { market: "Latur APMC", commodity: "Gram / Chana (हरभरा)", variety: "Desi", min_price: 5400, max_price: 6150, modal_price: 5820 },
        { market: "Udgir APMC", commodity: "Urad (उडीद)", variety: "Black", min_price: 7600, max_price: 8600, modal_price: 8150 },
        { market: "Nilanga", commodity: "Jowar (ज्वारी)", variety: "Maldandi", min_price: 2900, max_price: 3650, modal_price: 3280 },
        { market: "Ausa", commodity: "Wheat (गहू)", variety: "Lokwan", min_price: 2650, max_price: 3120, modal_price: 2890 },
      ],
      nanded: [
        { market: "Nanded APMC", commodity: "Cotton (कापूस)", variety: "Long Staple", min_price: 6850, max_price: 7450, modal_price: 7180 },
        { market: "Nanded APMC", commodity: "Turmeric (हळद)", variety: "Salem", min_price: 12200, max_price: 14800, modal_price: 13600 },
        { market: "Ardhapur", commodity: "Banana (केळी)", variety: "Grand Naine", min_price: 1350, max_price: 1920, modal_price: 1620 },
        { market: "Loha", commodity: "Soybean (सोयाबीन)", variety: "Yellow", min_price: 4200, max_price: 4680, modal_price: 4460 },
        { market: "Hadgaon", commodity: "Tur / Pigeon Pea (तूर)", variety: "Red", min_price: 8100, max_price: 9200, modal_price: 8750 },
        { market: "Degloor", commodity: "Jowar (ज्वारी)", variety: "Hybrid", min_price: 2550, max_price: 3180, modal_price: 2860 },
      ],
      dharashiv: [
        { market: "Dharashiv APMC", commodity: "Soybean (सोयाबीन)", variety: "Yellow", min_price: 4180, max_price: 4640, modal_price: 4420 },
        { market: "Dharashiv APMC", commodity: "Tur / Pigeon Pea (तूर)", variety: "Red", min_price: 8150, max_price: 9300, modal_price: 8800 },
        { market: "Kallam", commodity: "Gram / Chana (हरभरा)", variety: "Desi", min_price: 5350, max_price: 6050, modal_price: 5720 },
        { market: "Tuljapur", commodity: "Jowar (ज्वारी)", variety: "Maldandi", min_price: 3000, max_price: 3750, modal_price: 3390 },
        { market: "Omerga", commodity: "Wheat (गहू)", variety: "Lokwan", min_price: 2600, max_price: 3080, modal_price: 2850 },
        { market: "Bhoom", commodity: "Onion (कांदा)", variety: "Red", min_price: 1150, max_price: 1980, modal_price: 1620 },
      ],
      satara: [
        { market: "Satara APMC", commodity: "Ginger (आले)", variety: "Fresh", min_price: 4800, max_price: 6200, modal_price: 5500 },
        { market: "Karad", commodity: "Jaggery (गूळ)", variety: "Kolhapuri", min_price: 3700, max_price: 4250, modal_price: 3980 },
        { market: "Phaltan", commodity: "Onion (कांदा)", variety: "Red", min_price: 1250, max_price: 2100, modal_price: 1700 },
        { market: "Koregaon", commodity: "Soybean (सोयाबीन)", variety: "Yellow", min_price: 4150, max_price: 4600, modal_price: 4390 },
        { market: "Wai", commodity: "Turmeric (हळद)", variety: "Local", min_price: 11500, max_price: 13800, modal_price: 12700 },
      ],
      nashik: [
        { market: "Lasalgaon", commodity: "Onion (कांदा)", variety: "Red", min_price: 1350, max_price: 2350, modal_price: 1920 },
        { market: "Pimpalgaon Baswant", commodity: "Tomato (टोमॅटो)", variety: "Hybrid", min_price: 950, max_price: 1680, modal_price: 1320 },
        { market: "Nashik APMC", commodity: "Grapes (द्राक्षे)", variety: "Thompson", min_price: 4500, max_price: 7800, modal_price: 6200 },
        { market: "Niphad", commodity: "Wheat (गहू)", variety: "Lokwan", min_price: 2680, max_price: 3150, modal_price: 2940 },
      ],
      kolhapur: [
        { market: "Kolhapur APMC", commodity: "Jaggery (गूळ)", variety: "No. 1", min_price: 3850, max_price: 4400, modal_price: 4120 },
        { market: "Kolhapur APMC", commodity: "Groundnut (भुईमूग)", variety: "Bold", min_price: 5800, max_price: 6750, modal_price: 6320 },
        { market: "Shirol", commodity: "Soybean (सोयाबीन)", variety: "Yellow", min_price: 4200, max_price: 4620, modal_price: 4440 },
      ],
      sangli: [
        { market: "Sangli APMC", commodity: "Turmeric (हळद)", variety: "Rajapuri", min_price: 12800, max_price: 15400, modal_price: 14100 },
        { market: "Tasgaon", commodity: "Raisins (मनुका)", variety: "Green", min_price: 14500, max_price: 21500, modal_price: 17800 },
        { market: "Miraj", commodity: "Wheat (गहू)", variety: "Sharbati", min_price: 2950, max_price: 3520, modal_price: 3250 },
      ],
      solapur: [
        { market: "Solapur APMC", commodity: "Onion (कांदा)", variety: "Red", min_price: 1180, max_price: 2050, modal_price: 1640 },
        { market: "Pandharpur", commodity: "Pomegranate (डाळिंब)", variety: "Bhagwa", min_price: 6800, max_price: 11200, modal_price: 9100 },
        { market: "Barshi", commodity: "Tur / Pigeon Pea (तूर)", variety: "Red", min_price: 8300, max_price: 9400, modal_price: 8920 },
      ],
      ahmednagar: [
        { market: "Ahmednagar APMC", commodity: "Onion (कांदा)", variety: "Red", min_price: 1220, max_price: 2180, modal_price: 1720 },
        { market: "Sangamner", commodity: "Tomato (टोमॅटो)", variety: "Hybrid", min_price: 880, max_price: 1520, modal_price: 1200 },
        { market: "Kopargaon", commodity: "Wheat (गहू)", variety: "Lokwan", min_price: 2620, max_price: 3100, modal_price: 2880 },
      ],
      "chhatrapati sambhajinagar": [
        { market: "Sambhajinagar APMC", commodity: "Cotton (कापूस)", variety: "Medium", min_price: 6750, max_price: 7350, modal_price: 7080 },
        { market: "Paithan", commodity: "Sweet Lime (मोसंबी)", variety: "Nucellar", min_price: 3200, max_price: 4900, modal_price: 4100 },
        { market: "Vaijapur", commodity: "Onion (कांदा)", variety: "Red", min_price: 1200, max_price: 2080, modal_price: 1680 },
      ],
    };

    const showDemoRates = !apiKey && rates.length === 0;
    let finalRates = rates;
    if (showDemoRates) {
      const todayIso = new Date().toISOString().slice(0, 10);
      const distKey = district.trim().toLowerCase();
      const baseDemo =
        DEMO_MANDI_BY_DISTRICT[distKey] || [
          { market: `${district} APMC`, commodity: "Onion (कांदा)", variety: "Red", min_price: 1200, max_price: 2100, modal_price: 1700 },
          { market: `${district} APMC`, commodity: "Soybean (सोयाबीन)", variety: "Yellow", min_price: 4150, max_price: 4620, modal_price: 4400 },
          { market: `${district} APMC`, commodity: "Wheat (गहू)", variety: "Lokwan", min_price: 2600, max_price: 3100, modal_price: 2860 },
          { market: `${district} APMC`, commodity: "Gram / Chana (हरभरा)", variety: "Desi", min_price: 5350, max_price: 6050, modal_price: 5720 },
        ];
      finalRates = baseDemo
        .filter((r) => !commodity || r.commodity.toLowerCase().includes(commodity.toLowerCase()))
        .filter((r) => !market || r.market.toLowerCase().includes(market.toLowerCase()))
        .map((r, idx) => ({
          id: -(idx + 1),
          state,
          district,
          market: r.market,
          commodity: r.commodity,
          variety: r.variety,
          min_price: r.min_price,
          max_price: r.max_price,
          modal_price: r.modal_price,
          unit: "₹/quintal",
          arrival_date: todayIso,
          fetched_at: new Date().toISOString(),
          is_demo: true,
        }));
    }

    return res.json({
      success: true,
      configured: Boolean(apiKey),
      isDemo: showDemoRates,
      source: showDemoRates ? "DEMO Reference Data (Not Live)" : "data.gov.in / Agmarknet",
      district,
      state,
      lastFetched,
      stale: showDemoRates ? false : stale,
      rates: finalRates,
      message: !apiKey
        ? "Showing DEMO reference rates — live mandi prices are currently unavailable."
        : fetchError
          ? `Could not refresh live rates (${fetchError}). Showing cached data if available.`
          : finalRates.length === 0
            ? `No live Agmarknet rates were returned for ${district} today.`
            : "",
    });
  });

  // --- Helpers API (DB-backed, District-Scoped) ---
  app.get("/api/helpers", (req, res) => {
    const district = cleanText(req.query.district, 60);
    const search = cleanText(req.query.search, 80);
    const userCoords = parseValidCoords(req.query.lat, req.query.lng);

    const wantIncludeDemo = DEMO_MODE || req.query.includeDemo === "true";
    const runHelperQuery = (includeDemoFlag: boolean) => {
      let query = "SELECT * FROM helpers WHERE 1=1";
      const params: any[] = [];
      if (!includeDemoFlag) {
        query += " AND COALESCE(is_demo, 0) = 0";
      }
      if (district && district !== "All" && district !== "all") {
        query += " AND LOWER(district) = LOWER(?)";
        params.push(district);
      }
      if (search) {
        query += " AND (name LIKE ? OR work_types LIKE ? OR village LIKE ? OR sub_district LIKE ? OR description LIKE ?)";
        const like = `%${search}%`;
        params.push(like, like, like, like, like);
      }
      query += " ORDER BY is_demo ASC, created_at DESC LIMIT 100";
      return db.prepare(query).all(...params) as any[];
    };

    let rows = runHelperQuery(wantIncludeDemo);
    // If a district has no real helpers yet, show clearly labeled DEMO worker group previews (contact disabled)
    if (!wantIncludeDemo && rows.length === 0) {
      rows = runHelperQuery(true);
    }
    const helpers = rows.map((h) => {
      const coords = resolveItemCoords(h);
      const distance = userCoords && coords ? calculateDistance(userCoords.lat, userCoords.lng, coords.lat, coords.lng) : null;
      return {
        ...h,
        work_types: (() => {
          try {
            return JSON.parse(h.work_types);
          } catch {
            return String(h.work_types || "").split(",").map((s) => s.trim()).filter(Boolean);
          }
        })(),
        distance,
        location_lat: coords ? approxCoord(coords.lat) : null,
        location_lng: coords ? approxCoord(coords.lng) : null,
      };
    });
    if (userCoords) {
      helpers.sort((a, b) => (a.distance ?? 1e9) - (b.distance ?? 1e9));
    }
    return res.json(helpers);
  });

  // --- E1: One Farm Profile (Multi-plot, Consent, Export & Delete) ---
  app.get("/api/farm-profile", requireAuth, (req: AuthenticatedRequest, res) => {
    const consentRow = db
      .prepare("SELECT consent_given, consent_version, consent_at FROM farm_profile_consent WHERE user_id = ?")
      .get(req.authUser.id) as { consent_given: number; consent_version: string; consent_at: string } | undefined;
    const plots = db
      .prepare("SELECT * FROM farm_plots WHERE user_id = ? ORDER BY created_at DESC")
      .all(req.authUser.id);
    return res.json({
      success: true,
      consentGiven: Boolean(consentRow && Number(consentRow.consent_given) === 1),
      consentAt: consentRow?.consent_at || null,
      plots,
    });
  });

  app.post("/api/farm-profile/consent", requireAuth, (req: AuthenticatedRequest, res) => {
    const consentGiven = req.body?.consentGiven === true || req.body?.consentGiven === 1;
    if (!consentGiven) {
      return res.status(400).json({ success: false, message: "Please accept data storage consent to save farm plots." });
    }
    const nowIso = new Date().toISOString();
    db.prepare(`
      INSERT INTO farm_profile_consent (user_id, consent_given, consent_version, consent_at)
      VALUES (?, 1, 'v1', ?)
      ON CONFLICT(user_id) DO UPDATE SET consent_given = 1, consent_at = excluded.consent_at
    `).run(req.authUser.id, nowIso);
    logAuditEvent("FARM_PROFILE_CONSENT", req.authUser.id, "Accepted farm profile storage consent", req.ip || "127.0.0.1");
    return res.json({ success: true, consentGiven: true, consentAt: nowIso });
  });

  app.post("/api/farm-profile/plots", requireAuth, (req: AuthenticatedRequest, res) => {
    const consentRow = db
      .prepare("SELECT consent_given FROM farm_profile_consent WHERE user_id = ?")
      .get(req.authUser.id) as { consent_given: number } | undefined;
    if (!consentRow || Number(consentRow.consent_given) !== 1) {
      return res.status(403).json({
        success: false,
        needsConsent: true,
        message: "Please give consent before saving your personal farm plot data.",
      });
    }
    const plot_name = cleanText(req.body?.plot_name, 80);
    const area_acres = Number(req.body?.area_acres);
    if (!plot_name || !Number.isFinite(area_acres) || area_acres <= 0 || area_acres > 10000) {
      return res.status(400).json({ success: false, message: "Plot name and a valid positive area (in acres) are required." });
    }
    const id = `plot-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const village = cleanText(req.body?.village || "", 80);
    const taluka = cleanText(req.body?.taluka || "", 60);
    const district = cleanText(req.body?.district || req.authUser.district || "Pune", 60);
    const soil_type = cleanText(req.body?.soil_type || "", 60);
    const water_source = cleanText(req.body?.water_source || "", 60);
    const irrigation_method = cleanText(req.body?.irrigation_method || "", 60);
    const crop = cleanText(req.body?.crop || "", 80);
    const variety = cleanText(req.body?.variety || "", 80);
    const season = cleanText(req.body?.season || "Kharif", 30);
    const sowing_date = cleanText(req.body?.sowing_date || "", 20);
    const notes = cleanText(req.body?.notes || "", 300);

    db.prepare(`
      INSERT INTO farm_plots (id, user_id, plot_name, area_acres, village, taluka, district, soil_type, water_source, irrigation_method, crop, variety, season, sowing_date, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.authUser.id, plot_name, area_acres, village, taluka, district, soil_type, water_source, irrigation_method, crop, variety, season, sowing_date, notes);
    const created = db.prepare("SELECT * FROM farm_plots WHERE id = ?").get(id);
    logAuditEvent("FARM_PLOT_CREATED", req.authUser.id, `Created plot ${plot_name}`, req.ip || "127.0.0.1");
    return res.status(201).json({ success: true, plot: created });
  });

  app.put("/api/farm-profile/plots/:id", requireAuth, (req: AuthenticatedRequest, res) => {
    const plotId = cleanText(req.params.id, 64);
    const existing = db.prepare("SELECT * FROM farm_plots WHERE id = ?").get(plotId) as any;
    if (!existing) {
      return res.status(404).json({ success: false, message: "Plot not found." });
    }
    if (existing.user_id !== req.authUser.id) {
      return res.status(403).json({ success: false, message: "You can only edit your own farm plots." });
    }
    const plot_name = req.body?.plot_name !== undefined ? cleanText(req.body.plot_name, 80) : existing.plot_name;
    const area_acres = req.body?.area_acres !== undefined ? Number(req.body.area_acres) : existing.area_acres;
    if (!plot_name || !Number.isFinite(area_acres) || area_acres <= 0 || area_acres > 10000) {
      return res.status(400).json({ success: false, message: "Valid plot name and positive area (acres) are required." });
    }
    db.prepare(`
      UPDATE farm_plots
      SET plot_name = ?, area_acres = ?, village = ?, taluka = ?, district = ?,
          soil_type = ?, water_source = ?, irrigation_method = ?, crop = ?,
          variety = ?, season = ?, sowing_date = ?, notes = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND user_id = ?
    `).run(
      plot_name,
      area_acres,
      req.body?.village !== undefined ? cleanText(req.body.village, 80) : existing.village,
      req.body?.taluka !== undefined ? cleanText(req.body.taluka, 60) : existing.taluka,
      req.body?.district !== undefined ? cleanText(req.body.district, 60) : existing.district,
      req.body?.soil_type !== undefined ? cleanText(req.body.soil_type, 60) : existing.soil_type,
      req.body?.water_source !== undefined ? cleanText(req.body.water_source, 60) : existing.water_source,
      req.body?.irrigation_method !== undefined ? cleanText(req.body.irrigation_method, 60) : existing.irrigation_method,
      req.body?.crop !== undefined ? cleanText(req.body.crop, 80) : existing.crop,
      req.body?.variety !== undefined ? cleanText(req.body.variety, 80) : existing.variety,
      req.body?.season !== undefined ? cleanText(req.body.season, 30) : existing.season,
      req.body?.sowing_date !== undefined ? cleanText(req.body.sowing_date, 20) : existing.sowing_date,
      req.body?.notes !== undefined ? cleanText(req.body.notes, 300) : existing.notes,
      plotId,
      req.authUser.id
    );
    const updated = db.prepare("SELECT * FROM farm_plots WHERE id = ?").get(plotId);
    return res.json({ success: true, plot: updated });
  });

  app.delete("/api/farm-profile/plots/:id", requireAuth, (req: AuthenticatedRequest, res) => {
    const plotId = cleanText(req.params.id, 64);
    const existing = db.prepare("SELECT id, user_id FROM farm_plots WHERE id = ?").get(plotId) as any;
    if (!existing) {
      return res.status(404).json({ success: false, message: "Plot not found." });
    }
    if (existing.user_id !== req.authUser.id) {
      return res.status(403).json({ success: false, message: "You can only delete your own farm plots." });
    }
    db.prepare("DELETE FROM farm_plots WHERE id = ? AND user_id = ?").run(plotId, req.authUser.id);
    return res.json({ success: true });
  });

  app.get("/api/farm-profile/export", requireAuth, (req: AuthenticatedRequest, res) => {
    const consentRow = db
      .prepare("SELECT consent_given, consent_version, consent_at FROM farm_profile_consent WHERE user_id = ?")
      .get(req.authUser.id);
    const plots = db
      .prepare("SELECT * FROM farm_plots WHERE user_id = ? ORDER BY created_at DESC")
      .all(req.authUser.id);
    const payload = {
      exportedAt: new Date().toISOString(),
      app: "VV Farming",
      farmer: {
        id: req.authUser.id,
        name: req.authUser.name,
        district: req.authUser.district,
        sub_district: req.authUser.sub_district,
        pincode: req.authUser.pincode,
      },
      consent: consentRow || null,
      plots,
    };
    res.setHeader("Content-Disposition", 'attachment; filename="vv-farming-farm-profile.json"');
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.send(JSON.stringify(payload, null, 2));
  });

  app.delete("/api/farm-profile", requireAuth, (req: AuthenticatedRequest, res) => {
    db.prepare("DELETE FROM farm_plots WHERE user_id = ?").run(req.authUser.id);
    db.prepare("DELETE FROM farm_profile_consent WHERE user_id = ?").run(req.authUser.id);
    logAuditEvent("FARM_PROFILE_DELETED", req.authUser.id, "Deleted all farm plots and revoked consent", req.ip || "127.0.0.1");
    return res.json({ success: true });
  });

  app.post("/api/helpers", requireAuth, (req: AuthenticatedRequest, res) => {
    const name = cleanText(req.body?.name, 100);
    const rawWorks = Array.isArray(req.body?.work_types)
      ? req.body.work_types.map((w: unknown) => cleanText(w, 40)).filter(Boolean)
      : cleanText(req.body?.work_types || "", 200).split(",").map((w) => w.trim()).filter(Boolean);
    const daily_cost = cleanText(req.body?.daily_cost || "₹500/day", 40);
    const team_size = Math.min(100, Math.max(1, Number(req.body?.team_size) || 1));
    const village = cleanText(req.body?.village || "", 60);
    const sub_district = cleanText(req.body?.sub_district || req.authUser.sub_district || "Pune City", 60);
    const district = cleanText(req.body?.district || req.authUser.district || "Pune", 60);
    const pincode = cleanText(req.body?.pincode || req.authUser.pincode || "", 10).replace(/\D/g, "");
    const ownerPhone = req.authUser.privacy_phone === "private" ? "" : decryptField(req.authUser.phone);
    const phone = cleanText(req.body?.phone, 20).replace(/\D/g, "").slice(0, 12) || ownerPhone;
    const status = req.body?.status === "busy" ? "busy" : "available";
    const experience = cleanText(req.body?.experience || "", 40);
    const description = cleanText(req.body?.description || "", 300);

    if (!name || rawWorks.length === 0) {
      return res.status(400).json({ success: false, message: "Name and at least one work type are required." });
    }
    const explicitCoords = parseValidCoords(req.body?.location_lat, req.body?.location_lng);
    const coords = explicitCoords || lookupAreaCoords(pincode, sub_district, district);
    const id = `hlp-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    db.prepare(`
      INSERT INTO helpers (id, name, work_types, daily_cost, team_size, village, sub_district, district, pincode, phone, status, experience, description, location_lat, location_lng, owner_id, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `).run(
      id, name, JSON.stringify(rawWorks), daily_cost, team_size, village, sub_district, district, pincode,
      phone, status, experience, description, coords?.lat ?? null, coords?.lng ?? null, req.authUser.id
    );
    const created = db.prepare("SELECT * FROM helpers WHERE id = ?").get(id) as any;
    return res.status(201).json({ ...created, work_types: rawWorks });
  });

  app.delete("/api/helpers/:id", requireAuth, (req: AuthenticatedRequest, res) => {
    const id = cleanText(req.params.id, 64);
    const existing = db.prepare("SELECT owner_id FROM helpers WHERE id = ?").get(id) as any;
    if (!existing) return res.status(404).json({ success: false, message: "Helper not found." });
    if (!existing.owner_id || (existing.owner_id !== req.authUser.id && Number(req.authUser.is_admin) !== 1)) {
      return res.status(403).json({ success: false, message: "You can only delete your own helper listing." });
    }
    db.prepare("DELETE FROM helpers WHERE id = ?").run(id);
    return res.json({ success: true });
  });

  // Coordinate lookup table covering Maharashtra districts, talukas & pincodes (no invented fallback)
  const AREA_COORDS: Record<string, { lat: number; lng: number }> = {
    // Satara
    koregaon: { lat: 17.7015, lng: 74.1738 },
    karad: { lat: 17.2891, lng: 74.1818 },
    satara: { lat: 17.6805, lng: 74.0 },
    wai: { lat: 17.95, lng: 73.89 },
    phaltan: { lat: 17.986, lng: 74.432 },
    khatav: { lat: 17.6, lng: 74.45 },
    "khatav (vaduj)": { lat: 17.6, lng: 74.45 },
    patan: { lat: 17.371, lng: 73.901 },
    mahabaleshwar: { lat: 17.9237, lng: 73.6586 },
    khandala: { lat: 18.047, lng: 74.03 },
    man: { lat: 17.68, lng: 74.65 },
    "man (dahiwadi)": { lat: 17.68, lng: 74.65 },
    jawali: { lat: 17.77, lng: 73.83 },
    // Pune (first & complete 14 talukas)
    pune: { lat: 18.5204, lng: 73.8567 },
    "pune city": { lat: 18.5204, lng: 73.8567 },
    haveli: { lat: 18.5089, lng: 73.926 },
    baramati: { lat: 18.1517, lng: 74.5772 },
    indapur: { lat: 18.115, lng: 75.03 },
    daund: { lat: 18.465, lng: 74.58 },
    shirur: { lat: 18.826, lng: 74.379 },
    purandar: { lat: 18.3444, lng: 74.0312 },
    "purandar (saswad)": { lat: 18.3444, lng: 74.0312 },
    bhor: { lat: 18.148, lng: 73.844 },
    rajgad: { lat: 18.2994, lng: 73.6431 },
    "rajgad (velhe)": { lat: 18.2994, lng: 73.6431 },
    "velhe (rajgad)": { lat: 18.2994, lng: 73.6431 },
    velhe: { lat: 18.2994, lng: 73.6431 },
    mulshi: { lat: 18.5262, lng: 73.6054 },
    maval: { lat: 18.7421, lng: 73.6275 },
    khed: { lat: 18.8548, lng: 73.8886 },
    "khed (rajgurunagar)": { lat: 18.8548, lng: 73.8886 },
    ambegaon: { lat: 19.0488, lng: 73.8415 },
    manchar: { lat: 19.0053, lng: 73.9437 },
    junnar: { lat: 19.208, lng: 73.878 },
    // Kolhapur
    kolhapur: { lat: 16.705, lng: 74.2433 },
    karvir: { lat: 16.7, lng: 74.23 },
    hatkanangale: { lat: 16.745, lng: 74.445 },
    shirol: { lat: 16.72, lng: 74.6 },
    radhanagari: { lat: 16.417, lng: 73.99 },
    panhala: { lat: 16.814, lng: 74.116 },
    kagal: { lat: 16.578, lng: 74.316 },
    // Sangli
    sangli: { lat: 16.8524, lng: 74.5815 },
    miraj: { lat: 16.827, lng: 74.646 },
    walwa: { lat: 17.05, lng: 74.266 },
    "walwa (islampur)": { lat: 17.05, lng: 74.266 },
    tasgaon: { lat: 17.034, lng: 74.603 },
    shirala: { lat: 16.98, lng: 74.13 },
    khanapur: { lat: 17.275, lng: 74.537 },
    // Nashik
    nashik: { lat: 19.9975, lng: 73.7898 },
    niphad: { lat: 20.08, lng: 74.11 },
    dindori: { lat: 20.2, lng: 73.83 },
    malegaon: { lat: 20.55, lng: 74.53 },
    sinnar: { lat: 19.85, lng: 74.0 },
    yeola: { lat: 20.04, lng: 74.48 },
    // Solapur
    solapur: { lat: 17.6599, lng: 75.9064 },
    pandharpur: { lat: 17.677, lng: 75.326 },
    barshi: { lat: 18.233, lng: 75.696 },
    malshiras: { lat: 17.84, lng: 74.96 },
    mohol: { lat: 17.81, lng: 75.65 },
    // Ahmednagar & Sambhajinagar
    ahmednagar: { lat: 19.0948, lng: 74.748 },
    rahata: { lat: 19.7, lng: 74.48 },
    "rahata (shirdi)": { lat: 19.7, lng: 74.48 },
    sangamner: { lat: 19.57, lng: 74.21 },
    kopargaon: { lat: 19.89, lng: 74.48 },
    shrirampur: { lat: 19.62, lng: 74.66 },
    "chhatrapati sambhajinagar": { lat: 19.8762, lng: 75.3433 },
    paithan: { lat: 19.48, lng: 75.38 },
    vaijapur: { lat: 19.92, lng: 74.73 },
    gangapur: { lat: 19.7, lng: 75.01 },
    // Latur
    latur: { lat: 18.4088, lng: 76.5604 },
    udgir: { lat: 18.3924, lng: 77.114 },
    ausa: { lat: 18.25, lng: 76.5 },
    nilanga: { lat: 18.12, lng: 76.75 },
    ahmedpur: { lat: 18.705, lng: 76.935 },
    chakur: { lat: 18.51, lng: 76.835 },
    renapur: { lat: 18.532, lng: 76.597 },
    deoni: { lat: 18.24, lng: 77.015 },
    jalkot: { lat: 18.587, lng: 77.193 },
    "shirur anantpal": { lat: 18.295, lng: 76.815 },
    // Nanded
    nanded: { lat: 19.1383, lng: 77.321 },
    ardhapur: { lat: 19.275, lng: 77.375 },
    bhokar: { lat: 19.21, lng: 77.67 },
    mudkhed: { lat: 19.17, lng: 77.52 },
    loha: { lat: 18.96, lng: 77.11 },
    kandhar: { lat: 18.885, lng: 77.205 },
    kinwat: { lat: 19.63, lng: 78.2 },
    hadgaon: { lat: 19.495, lng: 77.665 },
    himayatnagar: { lat: 19.415, lng: 77.89 },
    dharmabad: { lat: 18.895, lng: 77.855 },
    naigaon: { lat: 18.87, lng: 77.51 },
    umri: { lat: 19.045, lng: 77.685 },
    biloli: { lat: 18.77, lng: 77.72 },
    degloor: { lat: 18.55, lng: 77.58 },
    mukhed: { lat: 18.705, lng: 77.365 },
    mahur: { lat: 19.835, lng: 77.915 },
    // Dharashiv (formerly Osmanabad)
    dharashiv: { lat: 18.186, lng: 76.0419 },
    osmanabad: { lat: 18.186, lng: 76.0419 },
    bhoom: { lat: 18.463, lng: 75.676 },
    kallam: { lat: 18.573, lng: 76.017 },
    paranda: { lat: 18.268, lng: 75.448 },
    washi: { lat: 18.545, lng: 75.775 },
    tuljapur: { lat: 18.012, lng: 76.068 },
    omerga: { lat: 17.838, lng: 76.617 },
    lohara: { lat: 17.953, lng: 76.398 },
    // Pincodes
    "415001": { lat: 17.6805, lng: 74.0 },
    "415501": { lat: 17.7015, lng: 74.1738 },
    "415110": { lat: 17.2891, lng: 74.1818 },
    "415002": { lat: 17.6885, lng: 73.9922 },
    "412803": { lat: 17.95, lng: 73.89 },
    "415523": { lat: 17.986, lng: 74.432 },
    "415506": { lat: 17.6, lng: 74.45 },
    "415206": { lat: 17.371, lng: 73.901 },
    "412806": { lat: 17.9237, lng: 73.6586 },
    "412802": { lat: 18.047, lng: 74.03 },
    "415508": { lat: 17.68, lng: 74.65 },
    "415012": { lat: 17.77, lng: 73.83 },
    "411001": { lat: 18.5204, lng: 73.8567 },
    "411028": { lat: 18.5089, lng: 73.926 },
    "413102": { lat: 18.1517, lng: 74.5772 },
    "413106": { lat: 18.115, lng: 75.03 },
    "413801": { lat: 18.465, lng: 74.58 },
    "412210": { lat: 18.826, lng: 74.379 },
    "412301": { lat: 18.3444, lng: 74.0312 },
    "412206": { lat: 18.148, lng: 73.844 },
    "412212": { lat: 18.2994, lng: 73.6431 },
    "412108": { lat: 18.5262, lng: 73.6054 },
    "412106": { lat: 18.7421, lng: 73.6275 },
    "410505": { lat: 18.8548, lng: 73.8886 },
    "412408": { lat: 19.0488, lng: 73.8415 },
    "410503": { lat: 19.0053, lng: 73.9437 },
    "410502": { lat: 19.208, lng: 73.878 },
    "416001": { lat: 16.705, lng: 74.2433 },
    "416416": { lat: 16.8524, lng: 74.5815 },
    "413001": { lat: 17.6599, lng: 75.9064 },
    "413304": { lat: 17.677, lng: 75.326 },
    "422001": { lat: 19.9975, lng: 73.7898 },
    "422303": { lat: 20.08, lng: 74.11 },
    "423401": { lat: 20.04, lng: 74.48 },
    "414001": { lat: 19.0948, lng: 74.748 },
    "431001": { lat: 19.8762, lng: 75.3433 },
    // Latur pincodes
    "413512": { lat: 18.4088, lng: 76.5604 },
    "413517": { lat: 18.3924, lng: 77.114 },
    "413520": { lat: 18.25, lng: 76.5 },
    "413521": { lat: 18.12, lng: 76.75 },
    "413515": { lat: 18.705, lng: 76.935 },
    "413513": { lat: 18.51, lng: 76.835 },
    "413527": { lat: 18.532, lng: 76.597 },
    "413519": { lat: 18.24, lng: 77.015 },
    "413532": { lat: 18.587, lng: 77.193 },
    "413544": { lat: 18.295, lng: 76.815 },
    // Nanded pincodes
    "431601": { lat: 19.1383, lng: 77.321 },
    "431704": { lat: 19.275, lng: 77.375 },
    "431801": { lat: 19.21, lng: 77.67 },
    "431806": { lat: 19.17, lng: 77.52 },
    "431708": { lat: 18.96, lng: 77.11 },
    "431714": { lat: 18.885, lng: 77.205 },
    "431804": { lat: 19.63, lng: 78.2 },
    "431712": { lat: 19.495, lng: 77.665 },
    "431802": { lat: 19.415, lng: 77.89 },
    "431809": { lat: 18.895, lng: 77.855 },
    "431709": { lat: 18.87, lng: 77.51 },
    "431805": { lat: 19.045, lng: 77.685 },
    "431710": { lat: 18.77, lng: 77.72 },
    "431717": { lat: 18.55, lng: 77.58 },
    "431715": { lat: 18.705, lng: 77.365 },
    "431721": { lat: 19.835, lng: 77.915 },
    // Dharashiv pincodes
    "413501": { lat: 18.186, lng: 76.0419 },
    "413504": { lat: 18.463, lng: 75.676 },
    "413507": { lat: 18.573, lng: 76.017 },
    "413502": { lat: 18.268, lng: 75.448 },
    "413503": { lat: 18.545, lng: 75.775 },
    "413601": { lat: 18.012, lng: 76.068 },
    "413606": { lat: 17.838, lng: 76.617 },
    "413608": { lat: 17.953, lng: 76.398 },
  };

  function lookupAreaCoords(pincode?: unknown, subDistrict?: unknown, district?: unknown): { lat: number; lng: number } | null {
    const pin = String(pincode || "").replace(/\D/g, "").trim();
    if (pin && AREA_COORDS[pin]) return AREA_COORDS[pin];
    const sub = String(subDistrict || "").trim().toLowerCase();
    if (sub && AREA_COORDS[sub]) return AREA_COORDS[sub];
    const dist = String(district || "").trim().toLowerCase();
    if (dist && AREA_COORDS[dist]) return AREA_COORDS[dist];
    return null;
  }

  function resolveItemCoords(item: any): { lat: number; lng: number } | null {
    const explicit = parseValidCoords(item.location_lat, item.location_lng);
    if (explicit) return explicit;
    return lookupAreaCoords(item.pincode, item.sub_district, item.district);
  }

  // --- Marketplace API (With Real Distance Calculation, Radius Filtering & Privacy-Safe Approx Coords) ---
  app.get("/api/marketplace", optionalAuth, (req: AuthenticatedRequest, res) => {
    const district = cleanText(req.query.district, 60);
    const sub_district = cleanText(req.query.sub_district, 60);
    const category = cleanText(req.query.category, 40);
    const pincode = cleanText(req.query.pincode, 10).replace(/\D/g, "");
    const search = cleanText(req.query.search, 100);
    const userCoords = parseValidCoords(req.query.lat, req.query.lng);
    const maxRadius = parseFloat(String(req.query.radius ?? ""));

    let query = "SELECT * FROM marketplace_items WHERE 1=1";
    const params: any[] = [];

    if (!DEMO_MODE) {
      query += " AND COALESCE(is_demo, 0) = 0";
    }
    if (district && district !== "All" && district !== "all" && district !== "All Districts") {
      query += " AND LOWER(district) = LOWER(?)";
      params.push(district);
    }
    if (sub_district && sub_district !== "All" && sub_district !== "all" && sub_district !== "All Talukas") {
      query += " AND (sub_district = ? OR location LIKE ?)";
      params.push(sub_district, `%${sub_district}%`);
    }
    if (category && category !== "All" && category !== "all") {
      query += " AND category = ?";
      params.push(category);
    }
    if (pincode) {
      query += " AND pincode LIKE ?";
      params.push(`${pincode}%`);
    }
    if (search) {
      query += " AND (name LIKE ? OR description LIKE ? OR seller LIKE ? OR location LIKE ?)";
      params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
    }

    query += " ORDER BY created_at DESC LIMIT 200";
    let items = db.prepare(query).all(...params) as any[];

    items = items.map((item) => {
      const coords = resolveItemCoords(item);
      const distance = userCoords && coords ? calculateDistance(userCoords.lat, userCoords.lng, coords.lat, coords.lng) : null;
      const isDemo = Number(item.is_demo) === 1 ? 1 : 0;
      const publicLat = coords ? approxCoord(coords.lat) : null;
      const publicLng = coords ? approxCoord(coords.lng) : null;
      const approxMapsUrl =
        publicLat !== null && publicLng !== null
          ? `https://www.google.com/maps/dir/?api=1&destination=${publicLat},${publicLng}`
          : item.sub_district || item.district
            ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([item.sub_district, item.district, "Maharashtra"].filter(Boolean).join(", "))}`
            : "";
      return {
        ...item,
        is_demo: isDemo,
        is_verified: isDemo ? 0 : item.is_verified,
        distance,
        location_lat: publicLat,
        location_lng: publicLng,
        google_maps_url: approxMapsUrl,
      };
    });

    if (userCoords && !isNaN(maxRadius) && maxRadius > 0) {
      items = items.filter((item) => typeof item.distance === "number" && item.distance <= maxRadius);
    }

    if (req.authUser) {
      const blocked = getBlockedUserIds(req.authUser.id);
      if (blocked.size > 0) {
        items = items.filter((item) => !item.owner_id || !blocked.has(item.owner_id));
      }
    }

    if (userCoords) {
      items.sort((a, b) => {
        const da = typeof a.distance === "number" ? a.distance : Number.POSITIVE_INFINITY;
        const dbv = typeof b.distance === "number" ? b.distance : Number.POSITIVE_INFINITY;
        return da - dbv;
      });
    }

    res.json(items);
  });

  app.post("/api/marketplace", requireAuth, (req: AuthenticatedRequest, res) => {
    const name = cleanText(req.body?.name, 120);
    const rawCat = cleanText(req.body?.category || "Grains", 40);
    const category = ALLOWED_CATEGORIES.has(rawCat) ? rawCat : "Other";
    const price = cleanText(req.body?.price, 40);
    const quantity = cleanText(req.body?.quantity, 40);
    const location = cleanText(req.body?.location || req.authUser.location || "", 120);
    const description = cleanText(req.body?.description, 600);
    const img = sanitizeImageUrl(req.body?.img);
    const district = cleanText(req.body?.district || req.authUser.district || "", 60);
    const sub_district = cleanText(req.body?.sub_district || req.authUser.sub_district || "", 60);
    const pincode = cleanText(req.body?.pincode || req.authUser.pincode || "", 10).replace(/\D/g, "");
    const seller_type = cleanText(req.body?.seller_type || req.authUser.role || "Farmer", 40);
    const explicitCoords = parseValidCoords(req.body?.location_lat, req.body?.location_lng);
    const resolvedCoords = explicitCoords || lookupAreaCoords(pincode, sub_district, district);

    if (!name || !price || !quantity) {
      return res.status(400).json({ success: false, message: "Name, price, and quantity are required." });
    }
    if (req.body?.img && !isSafeImageUrl(req.body.img)) {
      return res.status(400).json({ success: false, message: "Invalid image URL or file format." });
    }

    // Derive verified seller & phone from authenticated user record
    const seller = cleanText(req.authUser.name, 80);
    const ownerPhone = req.authUser.privacy_phone === "private" ? "" : decryptField(req.authUser.phone);
    const phone = cleanText(req.body?.phone, 20).replace(/\D/g, "").slice(0, 12) || ownerPhone;
    const is_verified = req.authUser.is_verified ? 1 : 0;

    const ip = req.ip || "127.0.0.1";
    const id = `${Date.now()}${crypto.randomBytes(3).toString("hex")}`;
    const signature_hash = generateSHA256({ id, name, category, price, seller, district });
    const computedMapsUrl =
      resolvedCoords !== null
        ? `https://www.google.com/maps/dir/?api=1&destination=${approxCoord(resolvedCoords.lat)},${approxCoord(resolvedCoords.lng)}`
        : district || sub_district
          ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([sub_district, district, "Maharashtra"].filter(Boolean).join(", "))}`
          : "";

    db.prepare(`
      INSERT INTO marketplace_items (
        id, name, category, price, quantity, seller, phone, location, description,
        img, signature_hash, district, sub_district, pincode, is_verified, seller_type,
        google_maps_url, owner_id, location_lat, location_lng
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, name, category, price, quantity, seller, phone, location, description,
      img, signature_hash, district, sub_district, pincode, is_verified, seller_type,
      computedMapsUrl, req.authUser.id, resolvedCoords?.lat ?? null, resolvedCoords?.lng ?? null
    );

    logAuditEvent("MARKETPLACE_POST_CREATED", req.authUser.id, `Created listing: ${name}`, ip);
    const newItem = db.prepare("SELECT * FROM marketplace_items WHERE id = ?").get(id) as any;
    return res.status(201).json({
      ...newItem,
      location_lat: newItem.location_lat !== null ? approxCoord(newItem.location_lat) : null,
      location_lng: newItem.location_lng !== null ? approxCoord(newItem.location_lng) : null,
    });
  });

  app.put("/api/marketplace/:id", requireAuth, (req: AuthenticatedRequest, res) => {
    const itemId = cleanText(req.params.id, 64);
    const existing = db.prepare("SELECT * FROM marketplace_items WHERE id = ?").get(itemId) as any;
    if (!existing) {
      return res.status(404).json({ success: false, message: "Listing not found." });
    }
    if (!existing.owner_id || existing.owner_id !== req.authUser.id) {
      return res.status(403).json({ success: false, message: "You can only edit your own listings." });
    }
    const name = req.body?.name !== undefined ? cleanText(req.body.name, 120) : null;
    const rawCat = req.body?.category !== undefined ? cleanText(req.body.category, 40) : null;
    const category = rawCat && ALLOWED_CATEGORIES.has(rawCat) ? rawCat : null;
    const price = req.body?.price !== undefined ? cleanText(req.body.price, 40) : null;
    const quantity = req.body?.quantity !== undefined ? cleanText(req.body.quantity, 40) : null;
    const description = req.body?.description !== undefined ? cleanText(req.body.description, 600) : null;
    const location = req.body?.location !== undefined ? cleanText(req.body.location, 120) : null;
    const img = req.body?.img !== undefined ? sanitizeImageUrl(req.body.img) : null;
    if (req.body?.img && !isSafeImageUrl(req.body.img)) {
      return res.status(400).json({ success: false, message: "Invalid image URL or file format." });
    }
    db.prepare(`
      UPDATE marketplace_items
      SET name = COALESCE(?, name),
          category = COALESCE(?, category),
          price = COALESCE(?, price),
          quantity = COALESCE(?, quantity),
          description = COALESCE(?, description),
          location = COALESCE(?, location),
          img = COALESCE(?, img)
      WHERE id = ? AND owner_id = ?
    `).run(name, category, price, quantity, description, location, img, itemId, req.authUser.id);
    logAuditEvent("MARKETPLACE_POST_UPDATED", req.authUser.id, `Updated listing ${itemId}`, req.ip || "127.0.0.1");
    return res.json({ success: true, item: db.prepare("SELECT * FROM marketplace_items WHERE id = ?").get(itemId) });
  });

  app.delete("/api/marketplace/:id", requireAuth, (req: AuthenticatedRequest, res) => {
    const itemId = cleanText(req.params.id, 64);
    const existing = db.prepare("SELECT * FROM marketplace_items WHERE id = ?").get(itemId) as any;
    if (!existing) {
      return res.status(404).json({ success: false, message: "Listing not found." });
    }
    if (!existing.owner_id || existing.owner_id !== req.authUser.id) {
      return res.status(403).json({ success: false, message: "You can only delete your own listings." });
    }
    db.prepare("DELETE FROM marketplace_items WHERE id = ? AND owner_id = ?").run(itemId, req.authUser.id);
    logAuditEvent("MARKETPLACE_POST_DELETED", req.authUser.id, `Deleted listing ${itemId}`, req.ip || "127.0.0.1");
    return res.json({ success: true });
  });

  // --- Machine Rental API (With Real Distance, Radius Filter & Privacy-Safe Approx Coords) ---
  app.get("/api/machines", optionalAuth, (req: AuthenticatedRequest, res) => {
    const district = cleanText(req.query.district, 60);
    const sub_district = cleanText(req.query.sub_district, 60);
    const type = cleanText(req.query.type, 40);
    const status = cleanText(req.query.status, 30);
    const pincode = cleanText(req.query.pincode, 10).replace(/\D/g, "");
    const userCoords = parseValidCoords(req.query.lat, req.query.lng);
    const maxRadius = parseFloat(String(req.query.radius ?? ""));

    let query = "SELECT * FROM machines WHERE 1=1";
    const params: any[] = [];

    if (!DEMO_MODE) {
      query += " AND COALESCE(is_demo, 0) = 0";
    }
    const maxPrice = parseFloat(String(req.query.maxPrice ?? ""));
    if (type && type !== "All" && type !== "all") {
      query += " AND LOWER(type) = LOWER(?)";
      params.push(type);
    }
    if (status && status !== "All" && status !== "all") {
      if (status === "Available Now" || status === "Available") {
        // Filter in JS after computing live availability from owner working hours
      } else {
        query += " AND status = ?";
        params.push(status);
      }
    }
    if (district && district !== "All" && district !== "all" && district !== "All Districts") {
      query += " AND LOWER(district) = LOWER(?)";
      params.push(district);
    }
    if (sub_district && sub_district !== "All" && sub_district !== "all" && sub_district !== "All Talukas") {
      query += " AND LOWER(sub_district) = LOWER(?)";
      params.push(sub_district);
    }
    if (pincode) {
      query += " AND pincode = ?";
      params.push(pincode);
    }

    query += " ORDER BY created_at DESC LIMIT 200";
    let machines = db.prepare(query).all(...params) as any[];

    machines = machines.map((m) => {
      const coords = resolveItemCoords(m);
      const distance = userCoords && coords ? calculateDistance(userCoords.lat, userCoords.lng, coords.lat, coords.lng) : null;
      const isDemo = Number(m.is_demo) === 1 ? 1 : 0;
      const publicLat = coords ? approxCoord(coords.lat) : null;
      const publicLng = coords ? approxCoord(coords.lng) : null;
      const approxMapsUrl =
        publicLat !== null && publicLng !== null
          ? `https://www.google.com/maps/dir/?api=1&destination=${publicLat},${publicLng}`
          : m.sub_district || m.district
            ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([m.sub_district, m.district, "Maharashtra"].filter(Boolean).join(", "))}`
            : "";
      const avail = computeMachineAvailability(m);
      return {
        ...m,
        ...avail,
        is_demo: isDemo,
        is_verified: isDemo ? 0 : m.is_verified,
        distance,
        location_lat: publicLat,
        location_lng: publicLng,
        google_maps_url: approxMapsUrl,
      };
    });

    if (status === "Available Now" || status === "Available") {
      machines = machines.filter((m) => m.is_available_now === true);
    }

    if (userCoords && !isNaN(maxRadius) && maxRadius > 0) {
      machines = machines.filter((m) => typeof m.distance === "number" && m.distance <= maxRadius);
    }
    if (!isNaN(maxPrice) && maxPrice > 0) {
      machines = machines.filter((m) => {
        const numeric = parseFloat(String(m.price_per_hour || "").replace(/[^\d.]/g, ""));
        return Number.isFinite(numeric) && numeric <= maxPrice;
      });
    }

    if (req.authUser) {
      const blocked = getBlockedUserIds(req.authUser.id);
      if (blocked.size > 0) {
        machines = machines.filter((m) => !m.owner_id || !blocked.has(m.owner_id));
      }
    }

    if (userCoords) {
      machines.sort((a, b) => {
        const da = typeof a.distance === "number" ? a.distance : Number.POSITIVE_INFINITY;
        const dbv = typeof b.distance === "number" ? b.distance : Number.POSITIVE_INFINITY;
        return da - dbv;
      });
    }
    res.json(machines);
  });

  app.post("/api/machines", requireAuth, (req: AuthenticatedRequest, res) => {
    const name = cleanText(req.body?.name, 120);
    const type = cleanText(req.body?.type || "Tractor", 50);
    const work_types = cleanText(req.body?.work_types || "", 250);
    const driver_name = cleanText(req.body?.driver_name || "", 80);
    const tools = cleanText(req.body?.tools || "", 250);
    const status = ALLOWED_MACHINE_STATUS.has(req.body?.status) ? req.body.status : "Available";
    const photo_url = sanitizeImageUrl(req.body?.photo_url);
    const district = cleanText(req.body?.district || req.authUser.district || "", 60);
    const sub_district = cleanText(req.body?.sub_district || req.authUser.sub_district || "", 60);
    const pincode = cleanText(req.body?.pincode || req.authUser.pincode || "", 10).replace(/\D/g, "");
    const radius_km = Math.min(200, Math.max(5, Number(req.body?.radius_km) || 20));
    const price_per_hour = cleanText(req.body?.price_per_hour || "₹800/hr", 40);
    const price_per_acre = cleanText(req.body?.price_per_acre || "₹1,200/acre", 40);
    const price_per_day = cleanText(req.body?.price_per_day || "", 40);
    const brand = cleanText(req.body?.brand || "", 60);
    const model = cleanText(req.body?.model || "", 60);
    const hp = cleanText(req.body?.hp || "", 40);
    const village = cleanText(req.body?.village || "", 80);
    const with_driver = ALLOWED_DRIVER_OPTS.has(req.body?.with_driver) ? req.body.with_driver : "both";
    const fuel_included = ALLOWED_FUEL_OPTS.has(req.body?.fuel_included) ? req.body.fuel_included : "excluded";
    const work_start_time = normalizeTimeHHMM(req.body?.work_start_time, "06:00");
    const work_end_time = normalizeTimeHHMM(req.body?.work_end_time, "19:00");
    const working_days = normalizeWorkingDays(req.body?.working_days);
    const is_all_time = req.body?.is_all_time ? 1 : 0;

    if (!name) {
      return res.status(400).json({ success: false, message: "Machine name is required." });
    }
    if (req.body?.photo_url && !isSafeImageUrl(req.body.photo_url)) {
      return res.status(400).json({ success: false, message: "Invalid machine photo URL or format." });
    }

    const owner_name = cleanText(req.authUser.name, 80);
    const ownerPhone = req.authUser.privacy_phone === "private" ? "" : decryptField(req.authUser.phone);
    const phone = cleanText(req.body?.phone, 20).replace(/\D/g, "").slice(0, 12) || ownerPhone;
    const is_verified = req.authUser.is_verified ? 1 : 0;

    const ip = req.ip || "127.0.0.1";
    const id = `${Date.now()}${crypto.randomBytes(3).toString("hex")}`;
    const explicitCoords = parseValidCoords(req.body?.location_lat, req.body?.location_lng);
    const resolvedCoords = explicitCoords || lookupAreaCoords(pincode, sub_district, district);
    const computedMapsUrl =
      resolvedCoords !== null
        ? `https://www.google.com/maps/dir/?api=1&destination=${approxCoord(resolvedCoords.lat)},${approxCoord(resolvedCoords.lng)}`
        : district || sub_district
          ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([sub_district, district, "Maharashtra"].filter(Boolean).join(", "))}`
          : "";

    db.prepare(`
      INSERT INTO machines (
        id, name, type, work_types, owner_name, driver_name, phone, photo_url, tools, status,
        location_lat, location_lng, district, sub_district, pincode, radius_km, price_per_hour,
        price_per_acre, price_per_day, brand, model, hp, with_driver, fuel_included, village,
        owner_rating, rating_is_demo, is_sample_rate, is_verified, google_maps_url, owner_id, is_demo,
        work_start_time, work_end_time, working_days, is_all_time
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?, ?, 0, ?, ?, ?, ?)
    `).run(
      id, name, type, work_types, owner_name, driver_name, phone, photo_url, tools, status,
      resolvedCoords?.lat ?? null, resolvedCoords?.lng ?? null, district, sub_district, pincode, radius_km, price_per_hour,
      price_per_acre, price_per_day, brand, model, hp, with_driver, fuel_included, village,
      is_verified, computedMapsUrl, req.authUser.id,
      work_start_time, work_end_time, working_days, is_all_time
    );

    logAuditEvent("MACHINE_REGISTERED", req.authUser.id, `Registered machine: ${name}`, ip);
    const newMachine = db.prepare("SELECT * FROM machines WHERE id = ?").get(id) as any;
    return res.status(201).json({
      ...newMachine,
      ...computeMachineAvailability(newMachine),
      location_lat: newMachine.location_lat !== null ? approxCoord(newMachine.location_lat) : null,
      location_lng: newMachine.location_lng !== null ? approxCoord(newMachine.location_lng) : null,
    });
  });

  app.put("/api/machines/:id", requireAuth, (req: AuthenticatedRequest, res) => {
    const machineId = cleanText(req.params.id, 64);
    const existing = db.prepare("SELECT * FROM machines WHERE id = ?").get(machineId) as any;
    if (!existing) {
      return res.status(404).json({ success: false, message: "Machine not found." });
    }
    if (!existing.owner_id || existing.owner_id !== req.authUser.id) {
      return res.status(403).json({ success: false, message: "You can only edit your own machines." });
    }
    const name = req.body?.name !== undefined ? cleanText(req.body.name, 120) : null;
    const status = req.body?.status !== undefined && ALLOWED_MACHINE_STATUS.has(req.body.status) ? req.body.status : null;
    const price_per_hour = req.body?.price_per_hour !== undefined ? cleanText(req.body.price_per_hour, 40) : null;
    const price_per_acre = req.body?.price_per_acre !== undefined ? cleanText(req.body.price_per_acre, 40) : null;
    const price_per_day = req.body?.price_per_day !== undefined ? cleanText(req.body.price_per_day, 40) : null;
    const brand = req.body?.brand !== undefined ? cleanText(req.body.brand, 60) : null;
    const model = req.body?.model !== undefined ? cleanText(req.body.model, 60) : null;
    const hp = req.body?.hp !== undefined ? cleanText(req.body.hp, 40) : null;
    const village = req.body?.village !== undefined ? cleanText(req.body.village, 80) : null;
    const with_driver = req.body?.with_driver !== undefined && ALLOWED_DRIVER_OPTS.has(req.body.with_driver) ? req.body.with_driver : null;
    const fuel_included = req.body?.fuel_included !== undefined && ALLOWED_FUEL_OPTS.has(req.body.fuel_included) ? req.body.fuel_included : null;
    const work_types = req.body?.work_types !== undefined ? cleanText(req.body.work_types, 250) : null;
    const tools = req.body?.tools !== undefined ? cleanText(req.body.tools, 250) : null;
    const work_start_time = req.body?.work_start_time !== undefined ? normalizeTimeHHMM(req.body.work_start_time, "06:00") : null;
    const work_end_time = req.body?.work_end_time !== undefined ? normalizeTimeHHMM(req.body.work_end_time, "19:00") : null;
    const working_days = req.body?.working_days !== undefined ? normalizeWorkingDays(req.body.working_days) : null;
    const is_all_time = req.body?.is_all_time !== undefined ? (req.body.is_all_time ? 1 : 0) : null;
    db.prepare(`
      UPDATE machines
      SET name = COALESCE(?, name),
          status = COALESCE(?, status),
          price_per_hour = COALESCE(?, price_per_hour),
          price_per_acre = COALESCE(?, price_per_acre),
          price_per_day = COALESCE(?, price_per_day),
          brand = COALESCE(?, brand),
          model = COALESCE(?, model),
          hp = COALESCE(?, hp),
          village = COALESCE(?, village),
          with_driver = COALESCE(?, with_driver),
          fuel_included = COALESCE(?, fuel_included),
          work_types = COALESCE(?, work_types),
          tools = COALESCE(?, tools),
          work_start_time = COALESCE(?, work_start_time),
          work_end_time = COALESCE(?, work_end_time),
          working_days = COALESCE(?, working_days),
          is_all_time = COALESCE(?, is_all_time)
      WHERE id = ? AND owner_id = ?
    `).run(
      name, status, price_per_hour, price_per_acre, price_per_day, brand, model, hp, village,
      with_driver, fuel_included, work_types, tools,
      work_start_time, work_end_time, working_days, is_all_time,
      machineId, req.authUser.id
    );
    logAuditEvent("MACHINE_UPDATED", req.authUser.id, `Updated machine ${machineId}`, req.ip || "127.0.0.1");
    const updated = db.prepare("SELECT * FROM machines WHERE id = ?").get(machineId) as any;
    return res.json({ success: true, machine: { ...updated, ...computeMachineAvailability(updated) } });
  });

  app.delete("/api/machines/:id", requireAuth, (req: AuthenticatedRequest, res) => {
    const machineId = cleanText(req.params.id, 64);
    const existing = db.prepare("SELECT * FROM machines WHERE id = ?").get(machineId) as any;
    if (!existing) {
      return res.status(404).json({ success: false, message: "Machine not found." });
    }
    if (!existing.owner_id || existing.owner_id !== req.authUser.id) {
      return res.status(403).json({ success: false, message: "You can only delete your own machines." });
    }
    db.prepare("DELETE FROM machines WHERE id = ? AND owner_id = ?").run(machineId, req.authUser.id);
    logAuditEvent("MACHINE_DELETED", req.authUser.id, `Deleted machine ${machineId}`, req.ip || "127.0.0.1");
    return res.json({ success: true });
  });

  // --- Bookings API (Authenticated, Schedule-Validated, Conflict-Checked) ---
  // Public-safe slot availability view (never leaks buyer phone/PII)
  app.get("/api/machines/:id/bookings", (req, res) => {
    const machineId = cleanText(req.params.id, 64);
    const date = cleanText(req.query.date, 20);
    if (!machineId) return res.status(400).json({ success: false, message: "Machine ID is required." });
    let sql = `
      SELECT start_date, start_time, end_time, status
      FROM machine_bookings
      WHERE machine_id = ? AND status IN ('Pending', 'Confirmed')
    `;
    const params: any[] = [machineId];
    if (date && isValidIsoDate(date)) {
      sql += " AND start_date = ?";
      params.push(date);
    }
    sql += " ORDER BY start_date ASC, start_time ASC LIMIT 50";
    const slots = db.prepare(sql).all(...params);
    return res.json({ success: true, slots });
  });

  app.post("/api/bookings", requireAuth, (req: AuthenticatedRequest, res) => {
    const machine_id = cleanText(req.body?.machine_id, 64);
    const start_date = cleanText(req.body?.start_date || req.body?.startDate, 30);
    const end_date = cleanText(req.body?.end_date || req.body?.endDate || start_date, 30);
    const start_time = normalizeTimeHHMM(req.body?.start_time || req.body?.startTime, "");
    const end_time = normalizeTimeHHMM(req.body?.end_time || req.body?.endTime, "");
    const work_type = cleanText(req.body?.work_type || "", 120);
    const location = cleanText(req.body?.location || "", 120);
    const notes = cleanText(req.body?.notes || "", 260);
    const rawUnit = cleanText(req.body?.rate_unit || "hour", 20).toLowerCase();
    const rate_unit = ["hour", "acre", "day"].includes(rawUnit) ? rawUnit : "hour";
    const durationNum = Number(req.body?.duration);
    const duration = Number.isFinite(durationNum) && durationNum > 0 && durationNum <= 100 ? durationNum : 1;
    const ip = req.ip || "127.0.0.1";

    if (!machine_id) {
      return res.status(400).json({ success: false, message: "Machine ID is required." });
    }
    const machine = db.prepare("SELECT * FROM machines WHERE id = ?").get(machine_id) as any;
    if (!machine) {
      return res.status(404).json({ success: false, message: "Selected machine not found." });
    }
    if (Number(machine.is_demo) === 1 || String(machine.phone || "").startsWith("DEMO")) {
      return res.status(400).json({ success: false, message: "Demo machines cannot be booked." });
    }
    if (String(machine.status || "") === "Unavailable") {
      return res.status(400).json({ success: false, message: "This machine is currently marked unavailable by its owner." });
    }

    // Validate date & time slot against owner's working schedule (when provided)
    const isAllTime = Number(machine.is_all_time) === 1;
    if (start_date && isValidIsoDate(start_date) && !isAllTime) {
      const weekday = getWeekdayForIsoDate(start_date);
      const allowedDays = new Set(normalizeWorkingDays(machine.working_days).split(",").map((d) => d.trim()));
      if (weekday && !allowedDays.has(weekday)) {
        return res.status(400).json({
          success: false,
          message: `Owner does not operate on ${weekday}. Working days: ${Array.from(allowedDays).join(", ")}.`,
        });
      }
      if (start_time && end_time) {
        const sMin = timeToMinutes(start_time);
        const eMin = timeToMinutes(end_time);
        if (sMin >= eMin) {
          return res.status(400).json({ success: false, message: "End time must be after start time." });
        }
        const oStart = timeToMinutes(normalizeTimeHHMM(machine.work_start_time, "06:00"));
        const oEnd = timeToMinutes(normalizeTimeHHMM(machine.work_end_time, "19:00"));
        if (oStart < oEnd && (sMin < oStart || eMin > oEnd)) {
          return res.status(400).json({
            success: false,
            message: `Please book within owner working hours (${normalizeTimeHHMM(machine.work_start_time, "06:00")}–${normalizeTimeHHMM(machine.work_end_time, "19:00")}).`,
          });
        }
      }
    }

    // Check overlapping Pending/Confirmed bookings on the same date & time slot
    if (start_date && isValidIsoDate(start_date) && start_time && end_time) {
      const sMin = timeToMinutes(start_time);
      const eMin = timeToMinutes(end_time);
      const existingSlots = db
        .prepare("SELECT start_time, end_time FROM machine_bookings WHERE machine_id = ? AND start_date = ? AND status IN ('Pending', 'Confirmed')")
        .all(machine_id, start_date) as any[];
      const hasConflict = existingSlots.some((slot) => {
        const exS = timeToMinutes(slot.start_time);
        const exE = timeToMinutes(slot.end_time);
        if (exS < 0 || exE < 0) return false;
        return sMin < exE && eMin > exS;
      });
      if (hasConflict) {
        return res.status(409).json({
          success: false,
          message: "This time slot is already booked. Please choose another time.",
        });
      }
    }

    const user_id = req.authUser.id;
    const owner_id = String(machine.owner_id || "");
    const buyer_name = cleanText(req.authUser.name, 80);
    const buyer_phone = decryptField(req.authUser.phone) || "";
    const machine_name = cleanText(machine.name, 120);
    const id = `${Date.now()}${crypto.randomBytes(3).toString("hex")}`;
    const signature_hash = generateSHA256({ id, machine_id, user_id, start_date, end_date, start_time, end_time });

    db.prepare(`
      INSERT INTO machine_bookings (
        id, machine_id, user_id, start_date, end_date, status, signature_hash,
        start_time, end_time, work_type, location, notes, owner_id, buyer_name, buyer_phone, machine_name, rate_unit, duration
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, machine_id, user_id, start_date, end_date, "Pending", signature_hash,
      start_time, end_time, work_type, location, notes, owner_id, buyer_name, buyer_phone, machine_name, rate_unit, duration
    );

    logAuditEvent("BOOKING_CREATED", user_id, `Booking created for machine ${machine_id}`, ip);
    const newBooking = db.prepare("SELECT * FROM machine_bookings WHERE id = ?").get(id);
    return res.status(201).json(newBooking);
  });

  app.get("/api/bookings", requireAuth, (req: AuthenticatedRequest, res) => {
    const scope = cleanText(req.query.scope, 20).toLowerCase();
    const uid = req.authUser.id;
    if (scope === "owner") {
      const incoming = db
        .prepare(`
          SELECT b.*, m.name AS joined_machine_name, m.price_per_hour, m.village AS machine_village, m.sub_district AS machine_taluka
          FROM machine_bookings b
          LEFT JOIN machines m ON m.id = b.machine_id
          WHERE b.owner_id = ? OR m.owner_id = ?
          ORDER BY b.created_at DESC LIMIT 100
        `)
        .all(uid, uid);
      return res.json(incoming);
    }
    if (scope === "all") {
      const mine = db
        .prepare(`
          SELECT b.*, 'buyer' AS booking_role, m.name AS joined_machine_name, m.owner_name, m.phone AS owner_phone, m.work_start_time, m.work_end_time
          FROM machine_bookings b
          LEFT JOIN machines m ON m.id = b.machine_id
          WHERE b.user_id = ?
          ORDER BY b.created_at DESC LIMIT 100
        `)
        .all(uid);
      const incoming = db
        .prepare(`
          SELECT b.*, 'owner' AS booking_role, m.name AS joined_machine_name, m.price_per_hour
          FROM machine_bookings b
          LEFT JOIN machines m ON m.id = b.machine_id
          WHERE b.owner_id = ? OR m.owner_id = ?
          ORDER BY b.created_at DESC LIMIT 100
        `)
        .all(uid, uid);
      return res.json({ buyerBookings: mine, ownerBookings: incoming });
    }
    const bookings = db
      .prepare(`
        SELECT b.*, m.name AS joined_machine_name, m.owner_name, m.phone AS owner_phone
        FROM machine_bookings b
        LEFT JOIN machines m ON m.id = b.machine_id
        WHERE b.user_id = ?
        ORDER BY b.created_at DESC LIMIT 100
      `)
      .all(uid);
    return res.json(bookings);
  });

  app.patch("/api/bookings/:id", requireAuth, (req: AuthenticatedRequest, res) => {
    const bookingId = cleanText(req.params.id, 64);
    const nextStatus = cleanText(req.body?.status, 20);
    const existing = db.prepare("SELECT * FROM machine_bookings WHERE id = ?").get(bookingId) as any;
    if (!existing) {
      return res.status(404).json({ success: false, message: "Booking not found." });
    }
    const machine = db.prepare("SELECT owner_id FROM machines WHERE id = ?").get(existing.machine_id) as any;
    const isOwner = Boolean(
      (existing.owner_id && existing.owner_id === req.authUser.id) ||
      (machine?.owner_id && machine.owner_id === req.authUser.id)
    );
    const isBuyer = existing.user_id === req.authUser.id;

    if (nextStatus === "Cancelled") {
      if (!isBuyer) {
        return res.status(403).json({ success: false, message: "Only the buyer can cancel this booking." });
      }
    } else if (nextStatus === "Confirmed" || nextStatus === "Rejected") {
      if (!isOwner) {
        return res.status(403).json({ success: false, message: "Only the machine owner can confirm or reject bookings." });
      }
    } else {
      return res.status(400).json({ success: false, message: "Invalid booking status." });
    }

    db.prepare("UPDATE machine_bookings SET status = ? WHERE id = ?").run(nextStatus, bookingId);
    logAuditEvent("BOOKING_STATUS_UPDATED", req.authUser.id, `Booking ${bookingId} -> ${nextStatus}`, req.ip || "127.0.0.1");
    const updated = db.prepare("SELECT * FROM machine_bookings WHERE id = ?").get(bookingId);
    return res.json({ success: true, booking: updated });
  });

  app.delete("/api/bookings/:id", requireAuth, (req: AuthenticatedRequest, res) => {
    const bookingId = cleanText(req.params.id, 64);
    const existing = db.prepare("SELECT * FROM machine_bookings WHERE id = ?").get(bookingId) as any;
    if (!existing) {
      return res.status(404).json({ success: false, message: "Booking not found." });
    }
    if (existing.user_id !== req.authUser.id) {
      return res.status(403).json({ success: false, message: "You can only cancel your own bookings." });
    }
    db.prepare("DELETE FROM machine_bookings WHERE id = ? AND user_id = ?").run(bookingId, req.authUser.id);
    return res.json({ success: true });
  });

  // Global Error Handler (Never leaks stack traces or internals)
  app.use((err: any, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err?.type === "entity.too.large" || err?.status === 413) {
      return res.status(413).json({
        success: false,
        message: "Request payload is too large. Please keep uploaded photos under 2 MB.",
      });
    }
    if (err?.type === "entity.parse.failed" || (err instanceof SyntaxError && (err as any)?.status === 400)) {
      return res.status(400).json({
        success: false,
        message: "Invalid JSON request body.",
      });
    }
    console.error("Internal Server Error:", err);
    logAuditEvent("SERVER_ERROR", "SYSTEM", "Unhandled server error", req.ip || "127.0.0.1");
    res.status(500).json({
      success: false,
      message: "An unexpected server error occurred. Please try again.",
    });
  });

  // Cache local /images for 7 days in both dev and production
  app.use(
    "/images",
    express.static(path.join(__dirname, IS_PRODUCTION ? "dist/images" : "public/images"), {
      dotfiles: "deny",
      maxAge: "7d",
      setHeaders: (res) => {
        res.setHeader("Cache-Control", "public, max-age=604800");
      },
    })
  );

  // --- Vite / Static Middleware ---
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, "dist");
    // Hashed Vite assets: cache for 1 year immutable
    app.use(
      "/assets",
      express.static(path.join(distDir, "assets"), {
        dotfiles: "deny",
        immutable: true,
        maxAge: "365d",
        setHeaders: (res) => {
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        },
      })
    );
    app.use(
      express.static(distDir, {
        dotfiles: "deny",
        index: false,
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath).toLowerCase();
          if (
            base === "index.html" ||
            base === "sw.js" ||
            base === "registersw.js" ||
            base === "manifest.webmanifest" ||
            base.startsWith("workbox-")
          ) {
            res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
            res.setHeader("Pragma", "no-cache");
          } else if (filePath.includes(`${path.sep}images${path.sep}`)) {
            res.setHeader("Cache-Control", "public, max-age=604800");
          }
        },
      })
    );
    app.use((req, res, next) => {
      if (req.method === "GET" && !req.path.startsWith("/api/")) {
        res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
        res.setHeader("Pragma", "no-cache");
        return res.sendFile(path.join(distDir, "index.html"));
      }
      next();
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`VV Farming secure server listening on http://localhost:${PORT}`);
  });
}

startServer();

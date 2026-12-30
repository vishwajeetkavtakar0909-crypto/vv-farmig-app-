import "dotenv/config";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import Database from "better-sqlite3";

const DB_PATH = path.resolve("farmlink.db");

function deriveKey(raw: string): Buffer {
  return crypto.createHash("sha256").update(raw).digest();
}

function deriveBlindIndexKey(encKey: Buffer): Buffer {
  return crypto
    .createHmac("sha256", encKey)
    .update("vv-farming-blind-index-v1")
    .digest();
}

function decryptWithKey(ciphertext: string | null | undefined, key: Buffer): string {
  const value = (ciphertext ?? "").toString();
  if (!value || !value.startsWith("enc:v1:")) return value;
  const parts = value.split(":");
  if (parts.length !== 5) return "";
  const iv = Buffer.from(parts[2], "base64");
  const authTag = Buffer.from(parts[3], "base64");
  const encrypted = Buffer.from(parts[4], "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}

function encryptWithKey(plaintext: string | null | undefined, key: Buffer): string {
  const text = (plaintext ?? "").toString();
  if (!text) return "";
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `enc:v1:${iv.toString("base64")}:${authTag.toString("base64")}:${encrypted.toString("base64")}`;
}

function computeBlindIndex(value: string, blindKey: Buffer): string {
  return crypto
    .createHmac("sha256", blindKey)
    .update(value.trim().toLowerCase())
    .digest("hex");
}

async function run() {
  if (!fs.existsSync(DB_PATH)) {
    console.log("No farmlink.db found; nothing to migrate.");
    return;
  }

  // 1. Always create a timestamped backup before touching the database (stored under gitignored backups/)
  const backupDir = path.resolve("backups");
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(backupDir, `farmlink-before-secret-rotation-${stamp}.db`);
  fs.copyFileSync(DB_PATH, backupPath);
  console.log(`[Backup] Created database backup at ${path.relative(process.cwd(), backupPath)}`);

  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");

  const tables = new Set(
    (db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((r) => r.name)
  );

  // 2. Locate old encryption key (env first, then legacy app_config row)
  let oldRaw = process.env.OLD_DATA_ENCRYPTION_KEY?.trim() || "";
  if (!oldRaw && tables.has("app_config")) {
    const row = db
      .prepare("SELECT value FROM app_config WHERE key = ?")
      .get("DATA_ENCRYPTION_KEY") as { value: string } | undefined;
    oldRaw = row?.value?.trim() || "";
  }

  const newRaw = process.env.DATA_ENCRYPTION_KEY?.trim() || "";
  let reencryptedUsers = 0;

  // 3. Re-encrypt existing user records if a new DATA_ENCRYPTION_KEY env var is provided
  if (tables.has("users")) {
    const userCols = new Set(
      (db.prepare("PRAGMA table_info(users)").all() as { name: string }[]).map((c) => c.name)
    );
    const encRows = db
      .prepare("SELECT * FROM users WHERE phone LIKE 'enc:v1:%' OR verification_doc LIKE 'enc:v1:%'")
      .all() as any[];

    if (encRows.length > 0) {
      if (!newRaw || newRaw.length < 16) {
        console.error(
          "[Error] Found encrypted user records, so DATA_ENCRYPTION_KEY (min 16 chars) must be set in the environment before re-encrypting."
        );
        db.close();
        process.exit(1);
      }
      if (!oldRaw) {
        console.error(
          "[Error] Found encrypted user records, but neither OLD_DATA_ENCRYPTION_KEY nor legacy app_config DATA_ENCRYPTION_KEY is available."
        );
        db.close();
        process.exit(1);
      }

      const oldKey = deriveKey(oldRaw);
      const newKey = deriveKey(newRaw);
      const newBlindKey = deriveBlindIndexKey(newKey);

      const tx = db.transaction(() => {
        for (const u of encRows) {
          const updates: string[] = [];
          const params: any[] = [];

          if (typeof u.phone === "string" && u.phone.startsWith("enc:v1:")) {
            const plainPhone = decryptWithKey(u.phone, oldKey);
            updates.push("phone = ?");
            params.push(encryptWithKey(plainPhone, newKey));
            if (userCols.has("phone_hash")) {
              updates.push("phone_hash = ?");
              params.push(plainPhone ? computeBlindIndex(plainPhone, newBlindKey) : "");
            }
          }
          if (typeof u.verification_doc === "string" && u.verification_doc.startsWith("enc:v1:")) {
            const plainDoc = decryptWithKey(u.verification_doc, oldKey);
            updates.push("verification_doc = ?");
            params.push(encryptWithKey(plainDoc, newKey));
          }

          if (updates.length > 0) {
            params.push(u.id);
            db.prepare(`UPDATE users SET ${updates.join(", ")} WHERE id = ?`).run(...params);
            reencryptedUsers += 1;
          }
        }
      });
      tx();
    }
  }

  // 4. Remove SESSION_SECRET and DATA_ENCRYPTION_KEY from app_config forever
  let removedSecrets = 0;
  if (tables.has("app_config")) {
    const res = db
      .prepare("DELETE FROM app_config WHERE key IN ('SESSION_SECRET', 'DATA_ENCRYPTION_KEY')")
      .run();
    removedSecrets = res.changes;
  }

  // 5. Clear old sessions signed with any removed dev secret
  let clearedSessions = 0;
  if (removedSecrets > 0 && tables.has("sessions")) {
    clearedSessions = db.prepare("DELETE FROM sessions").run().changes;
  }

  db.close();
  console.log(
    `[Done] Removed ${removedSecrets} secret(s) from app_config, re-encrypted ${reencryptedUsers} user record(s), and invalidated ${clearedSessions} old session(s).`
  );
  if (!process.env.SESSION_SECRET || !process.env.DATA_ENCRYPTION_KEY) {
    console.log(
      "[Reminder] Set fresh SESSION_SECRET and DATA_ENCRYPTION_KEY values (32+ random chars) in Settings -> Secrets before deploying with NODE_ENV=production."
    );
  }
}

run().catch((err) => {
  console.error("[Error] Secret rotation failed:", err);
  process.exit(1);
});

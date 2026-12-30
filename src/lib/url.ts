// Safely normalize and validate external company website URLs.
// Allows https:// and http:// URLs, auto-prepends https:// for bare domains (e.g. example.com),
// and strictly rejects javascript:, data:, vbscript:, or malformed strings.
export function normalizeWebsiteUrl(raw?: string | null): string {
  const input = String(raw || "").trim();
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
}

export function getDisplayHost(raw?: string | null): string {
  const safe = normalizeWebsiteUrl(raw);
  if (!safe) return "";
  try {
    return new URL(safe).hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}

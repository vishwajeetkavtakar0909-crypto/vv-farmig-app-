// Non-blocking in-app notification & safe external contact helpers (disabled on DEMO records)

export function notifyUser(message: string) {
  window.dispatchEvent(new CustomEvent("vv-toast", { detail: message }));
}

export function isDemoPhone(phone?: string | null): boolean {
  const value = String(phone || "").trim();
  return !value || /^DEMO/i.test(value) || /^0+$/.test(value.replace(/\D/g, ""));
}

export function openWhatsApp(phone: string, text: string) {
  if (isDemoPhone(phone)) {
    notifyUser("Contact is disabled for DEMO records.");
    return;
  }
  const cleanPhone = String(phone || "").replace(/\D/g, "");
  if (cleanPhone.length < 10) return;
  const fullPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
  const url = `https://wa.me/${fullPhone}?text=${encodeURIComponent(text)}`;
  window.open(url, "_blank", "noopener,noreferrer");
}

export function callPhone(phone: string) {
  if (isDemoPhone(phone)) {
    notifyUser("Contact is disabled for DEMO records.");
    return;
  }
  const cleanPhone = String(phone || "").replace(/\D/g, "");
  if (cleanPhone.length < 10) return;
  window.location.href = `tel:+91${cleanPhone.slice(-10)}`;
}

export function openMapsDirections(latOrAddress?: number | string | null, lngOrUrl?: number | string | null, address?: string) {
  if (typeof lngOrUrl === "string" && /^https:\/\/(www\.)?google\.com\/maps/i.test(lngOrUrl)) {
    window.open(lngOrUrl, "_blank", "noopener,noreferrer");
    return;
  }
  if (
    typeof latOrAddress === "number" &&
    typeof lngOrUrl === "number" &&
    Number.isFinite(latOrAddress) &&
    Number.isFinite(lngOrUrl) &&
    (latOrAddress !== 0 || lngOrUrl !== 0)
  ) {
    const approxLat = Math.round(latOrAddress * 100) / 100;
    const approxLng = Math.round(lngOrUrl * 100) / 100;
    window.open(`https://www.google.com/maps/dir/?api=1&destination=${approxLat},${approxLng}`, "_blank", "noopener,noreferrer");
    return;
  }
  const query = typeof latOrAddress === "string" ? latOrAddress.trim() : (address || "").trim();
  if (!query) {
    notifyUser("Location is not available for this listing.");
    return;
  }
  window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`, "_blank", "noopener,noreferrer");
}

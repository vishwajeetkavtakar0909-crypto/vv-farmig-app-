import React, { useState, useEffect, useCallback } from "react";
import { ShieldCheck, Megaphone, Trash2, Upload, Check, X, KeyRound, Eye, MousePointerClick, ExternalLink, Pencil } from "lucide-react";
import type { Language } from "../translations";
import { apiFetch } from "../lib/api";
import { invalidateCacheByPrefix } from "../lib/cache";
import { AD_CATEGORIES, type DistrictData } from "../data/locations";
import { notifyUser } from "../lib/contact";
import { normalizeWebsiteUrl, getDisplayHost } from "../lib/url";

interface AdminScreenProps {
  language: Language;
  currentUser: any;
  districts: DistrictData[];
  onDistrictsUpdated: () => void;
}

const SAMPLE_CSV = `district,district_mr,district_hi,taluka,taluka_mr,taluka_hi,pincode,lat,lng
Nagpur,नागपूर,नागपुर,Katol,काटोल,काटोल,441302,21.27,78.58
Amravati,अमरावती,अमरावती,Warud,वरुड,वरुड,444906,21.47,78.27`;

export default function AdminScreen({
  language,
  currentUser,
  districts,
  onDistrictsUpdated,
}: AdminScreenProps) {
  const [section, setSection] = useState<"ads" | "verify" | "districts">("ads");
  const [adminSecret, setAdminSecret] = useState("");
  const [ads, setAds] = useState<any[]>([]);
  const [pendingUsers, setPendingUsers] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Ad creation form
  const [companyName, setCompanyName] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [descEn, setDescEn] = useState("");
  const [category, setCategory] = useState<string>("Seeds");
  const [district, setDistrict] = useState<string>("Pune");
  const [taluka, setTaluka] = useState("");
  const [phone, setPhone] = useState("");
  const [imgUrl, setImgUrl] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState("");
  const [isDemoAd, setIsDemoAd] = useState(false);

  // Inline edit ad website URL
  const [editingAdId, setEditingAdId] = useState<string | null>(null);
  const [editingLink, setEditingLink] = useState("");

  // CSV District Import
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [importMsg, setImportMsg] = useState("");

  const isSignedAdmin = Boolean(currentUser && Number(currentUser.is_admin) === 1);

  const authHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = {};
    if (adminSecret.trim()) h["X-Admin-Secret"] = adminSecret.trim();
    return h;
  }, [adminSecret]);

  const loadData = useCallback(async () => {
    if (!isSignedAdmin && !adminSecret.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const [adsRes, verRes] = await Promise.all([
        apiFetch("/api/admin/ads", { headers: authHeaders() }),
        apiFetch("/api/admin/verifications", { headers: authHeaders() }),
      ]);
      if (!adsRes.ok || !verRes.ok) {
        setError(
          language === "mr"
            ? "प्रवेश नाकारला. Admin खाते किंवा योग्य ADMIN_SECRET वापरा."
            : language === "hi"
              ? "अनुमति नहीं। Admin खाता या सही ADMIN_SECRET दर्ज करें।"
              : "Admin access required. Sign in as an admin or enter ADMIN_SECRET."
        );
        return;
      }
      const adsData = await adsRes.json();
      const verData = await verRes.json();
      setAds(Array.isArray(adsData.ads) ? adsData.ads : []);
      setPendingUsers(Array.isArray(verData.pending) ? verData.pending : []);
    } catch {
      setError("Failed to load admin data.");
    } finally {
      setLoading(false);
    }
  }, [isSignedAdmin, adminSecret, authHeaders, language]);

  useEffect(() => {
    if (isSignedAdmin) loadData();
  }, [isSignedAdmin, loadData]);

  const handleCreateAd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const rawLink = linkUrl.trim();
    const normalizedLink = rawLink ? normalizeWebsiteUrl(rawLink) : "";
    if (rawLink && !normalizedLink) {
      setError(
        language === "mr"
          ? "कृपया वैध वेबसाइट पत्ता टाका (उदा. company.com किंवा https://company.com)."
          : language === "hi"
            ? "कृपया सही वेबसाइट लिंक दर्ज करें (जैसे company.com या https://company.com)।"
            : "Please enter a valid website URL (e.g. company.com or https://company.com)."
      );
      return;
    }
    try {
      const res = await apiFetch("/api/admin/ads", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          company_name: companyName.trim(),
          title_en: titleEn.trim(),
          title_hi: titleEn.trim(),
          title_mr: titleEn.trim(),
          description_en: descEn.trim(),
          description_hi: descEn.trim(),
          description_mr: descEn.trim(),
          category,
          district,
          taluka: taluka.trim(),
          phone: phone.trim(),
          img_url: imgUrl.trim(),
          link_url: normalizedLink,
          start_date: startDate,
          end_date: endDate,
          is_demo: isDemoAd,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message || "Could not create advertisement.");
        return;
      }
      setCompanyName("");
      setTitleEn("");
      setDescEn("");
      setPhone("");
      setImgUrl("");
      setLinkUrl("");
      invalidateCacheByPrefix("/api/ads");
      notifyUser(language === "mr" ? "जाहिरात जतन झाली." : language === "hi" ? "विज्ञापन सेव हुआ।" : "Advertisement saved.");
      loadData();
    } catch {
      setError("Network error while creating advertisement.");
    }
  };

  const handleDeleteAd = async (id: string) => {
    try {
      const res = await apiFetch(`/api/admin/ads/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      if (res.ok) {
        invalidateCacheByPrefix("/api/ads");
        setAds((prev) => prev.filter((a) => a.id !== id));
        notifyUser(language === "mr" ? "जाहिरात हटवली." : language === "hi" ? "विज्ञापन हटाया गया।" : "Advertisement deleted.");
      }
    } catch {
      setError("Failed to delete ad.");
    }
  };

  const handleSaveAdLink = async (id: string) => {
    setError(null);
    const raw = editingLink.trim();
    const normalized = raw ? normalizeWebsiteUrl(raw) : "";
    if (raw && !normalized) {
      setError(
        language === "mr"
          ? "कृपया वैध वेबसाइट पत्ता टाका (उदा. company.com किंवा https://company.com)."
          : language === "hi"
            ? "कृपया सही वेबसाइट लिंक दर्ज करें (जैसे company.com या https://company.com)।"
            : "Please enter a valid website URL (e.g. company.com or https://company.com)."
      );
      return;
    }
    try {
      const res = await apiFetch(`/api/admin/ads/${encodeURIComponent(id)}`, {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify({ link_url: normalized }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.message || "Could not update advertisement website.");
        return;
      }
      invalidateCacheByPrefix("/api/ads");
      setAds((prev) => prev.map((a) => (a.id === id ? { ...a, link_url: data.link_url ?? normalized } : a)));
      setEditingAdId(null);
      setEditingLink("");
      notifyUser(
        language === "mr"
          ? "जाहिरात वेबसाइट लिंक अद्यतनित झाली."
          : language === "hi"
            ? "विज्ञापन वेबसाइट लिंक अपडेट हो गया।"
            : "Ad website link updated."
      );
    } catch {
      setError("Network error while updating website URL.");
    }
  };

  const handleVerifyDecision = async (userId: string, decision: "approve" | "reject") => {
    try {
      const res = await apiFetch(`/api/admin/verifications/${encodeURIComponent(userId)}`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ decision }),
      });
      if (res.ok) {
        setPendingUsers((prev) => prev.filter((u) => u.id !== userId));
        notifyUser(`Verification ${decision}d.`);
      }
    } catch {
      setError("Could not update verification.");
    }
  };

  const handleImportCsv = async () => {
    setError(null);
    setImportMsg("");
    try {
      const res = await apiFetch("/api/admin/districts/import", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ csv: csvText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message || "CSV import failed.");
        return;
      }
      setImportMsg(
        language === "mr"
          ? `${data.imported} तालुका नोंदी यशस्वीरित्या आयात केल्या.`
          : language === "hi"
            ? `${data.imported} तहसील प्रविष्टियाँ सफलतापूर्वक आयात की गईं।`
            : `Imported ${data.imported} district/taluka row(s) successfully.`
      );
      onDistrictsUpdated();
    } catch {
      setError("Network error during CSV import.");
    }
  };

  return (
    <div className="space-y-4 pb-8 max-w-5xl mx-auto">
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-4 sm:p-5 space-y-4">
        <h2 className="text-lg sm:text-xl font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-2">
          <ShieldCheck size={22} className="text-primary dark:text-emerald-400" />
          <span>{language === "mr" ? "अ‍ॅडमिन नियंत्रण कक्ष" : language === "hi" ? "एडमिन पैनल" : "Admin Panel"}</span>
        </h2>

        {!isSignedAdmin && (
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <KeyRound size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
              <input
                type="password"
                value={adminSecret}
                onChange={(e) => setAdminSecret(e.target.value)}
                placeholder="Enter ADMIN_SECRET (stored in memory only)"
                className="w-full min-h-[44px] pl-9 pr-3 rounded-2xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={loadData}
              className="min-h-[44px] px-5 rounded-2xl bg-primary text-white text-xs font-extrabold cursor-pointer"
            >
              {language === "mr" ? "उघडा" : language === "hi" ? "अनलॉक करें" : "Unlock"}
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {[
            { id: "ads", label: language === "mr" ? "जाहिराती" : language === "hi" ? "विज्ञापन" : "Advertisements", icon: Megaphone },
            { id: "verify", label: language === "mr" ? "पडताळणी रांग" : language === "hi" ? "सत्यापन कतार" : "Verifications", icon: ShieldCheck },
            { id: "districts", label: language === "mr" ? "जिल्हा CSV आयात" : language === "hi" ? "ज़िला CSV आयात" : "District CSV Import", icon: Upload },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id as any)}
              className={`min-h-[44px] px-4 rounded-2xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer border ${
                section === tab.id
                  ? "bg-primary text-white border-primary"
                  : "bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700"
              }`}
            >
              <tab.icon size={15} /> {tab.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-bold">
          {error}
        </div>
      )}

      {section === "ads" && (
        <div className="space-y-4">
          <form onSubmit={handleCreateAd} className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
              {language === "mr" ? "नवीन कंपनी जाहिरात जोडा" : language === "hi" ? "नया कंपनी विज्ञापन जोड़ें" : "Create New Advertisement"}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Company Name"
                className="min-h-[44px] px-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-xs"
              />
              <input
                required
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                placeholder="Ad Headline / Offer Title"
                className="min-h-[44px] px-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-xs"
              />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="min-h-[44px] px-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-xs"
              >
                {AD_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.en}
                  </option>
                ))}
              </select>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="min-h-[44px] px-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-xs"
              >
                <option value="All">All Districts</option>
                {districts.map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
              <input
                value={taluka}
                onChange={(e) => setTaluka(e.target.value)}
                placeholder="Target Taluka (optional)"
                className="min-h-[44px] px-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-xs"
              />
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Contact Phone"
                className="min-h-[44px] px-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-xs"
              />
              <input
                value={imgUrl}
                onChange={(e) => setImgUrl(e.target.value)}
                placeholder="Image URL (/images/... or https://...)"
                className="min-h-[44px] px-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-xs"
              />
              <input
                type="text"
                inputMode="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="Website Link (e.g. company.com or https://company.com)"
                className="min-h-[44px] px-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-xs"
              />
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                aria-label="Start date"
                className="min-h-[44px] px-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-xs"
              />
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                aria-label="End date"
                className="min-h-[44px] px-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-xs"
              />
            </div>
            <textarea
              value={descEn}
              onChange={(e) => setDescEn(e.target.value)}
              rows={2}
              placeholder="Short description..."
              className="w-full p-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-xs"
            />
            <label className="flex items-center gap-2 text-xs font-semibold text-stone-700 dark:text-stone-300">
              <input type="checkbox" checked={isDemoAd} onChange={(e) => setIsDemoAd(e.target.checked)} />
              Mark as Demo Ad
            </label>
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-2xl bg-primary text-white text-xs font-extrabold cursor-pointer"
            >
              {language === "mr" ? "जाहिरात प्रकाशित करा" : language === "hi" ? "विज्ञापन प्रकाशित करें" : "Publish Ad"}
            </button>
          </form>

          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
              Existing Ads ({ads.length}) — Anonymous Counters (no IP/PII)
            </h3>
            {loading ? (
              <p className="text-xs text-stone-500">Loading...</p>
            ) : ads.length === 0 ? (
              <p className="text-xs text-stone-500">No ads loaded yet.</p>
            ) : (
              <div className="space-y-2">
                {ads.map((ad) => {
                  const safeUrl = normalizeWebsiteUrl(ad.link_url);
                  const host = getDisplayHost(safeUrl);
                  const isEditing = editingAdId === ad.id;
                  return (
                    <div
                      key={ad.id}
                      className="flex flex-col gap-2 p-3 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-xs font-extrabold text-stone-900 dark:text-stone-100 truncate">
                            {ad.company_name} — {ad.title_en}
                          </p>
                          <p className="text-[11px] text-stone-600 dark:text-stone-400">
                            {ad.category} · {ad.district || "Pune"} {ad.taluka ? `(${ad.taluka})` : ""} ·{" "}
                            {ad.start_date || "—"} to {ad.end_date || "Open"} {ad.is_demo ? "· DEMO" : ""}
                          </p>
                          <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-stone-700 dark:text-stone-300">
                            <span className="inline-flex items-center gap-1">
                              <Eye size={12} /> {ad.view_count ?? 0}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MousePointerClick size={12} /> {ad.click_count ?? 0}
                            </span>
                            {safeUrl ? (
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-primary dark:text-emerald-400 hover:underline"
                              >
                                <ExternalLink size={12} /> {host || safeUrl}
                              </a>
                            ) : (
                              <span className="text-stone-500 dark:text-stone-400 font-medium">
                                {language === "mr"
                                  ? "वेबसाइट सेट नाही"
                                  : language === "hi"
                                    ? "वेबसाइट सेट नहीं है"
                                    : "No website set"}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingAdId(isEditing ? null : ad.id);
                              setEditingLink(ad.link_url || "");
                            }}
                            className="min-h-[40px] px-3 rounded-xl bg-stone-200/80 dark:bg-stone-700 text-stone-900 dark:text-stone-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Pencil size={13} />
                            <span>
                              {language === "mr" ? "वेबसाइट बदला" : language === "hi" ? "वेबसाइट बदलें" : "Edit Website"}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteAd(ad.id)}
                            className="min-h-[40px] px-3 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Trash2 size={14} /> Delete
                          </button>
                        </div>
                      </div>

                      {isEditing && (
                        <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-stone-200 dark:border-stone-700">
                          <input
                            type="text"
                            inputMode="url"
                            value={editingLink}
                            onChange={(e) => setEditingLink(e.target.value)}
                            placeholder="https://company.com or company.com"
                            className="flex-1 min-h-[42px] px-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-600 text-stone-900 dark:text-stone-100 text-xs"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleSaveAdLink(ad.id)}
                              className="min-h-[42px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Check size={14} /> {language === "mr" ? "जतन करा" : language === "hi" ? "सेव करें" : "Save"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingAdId(null);
                                setEditingLink("");
                              }}
                              className="min-h-[42px] px-3 rounded-xl bg-stone-200 dark:bg-stone-700 text-stone-800 dark:text-stone-200 text-xs font-bold cursor-pointer"
                            >
                              {language === "mr" ? "रद्द करा" : language === "hi" ? "रद्द करें" : "Cancel"}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {section === "verify" && (
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-4 sm:p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
            Pending Farmer Verifications ({pendingUsers.length})
          </h3>
          {pendingUsers.length === 0 ? (
            <p className="text-xs text-stone-500">No pending verification requests.</p>
          ) : (
            <div className="space-y-2">
              {pendingUsers.map((u) => (
                <div
                  key={u.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700"
                >
                  <div className="text-xs">
                    <p className="font-extrabold text-stone-900 dark:text-stone-100">{u.name}</p>
                    <p className="text-stone-600 dark:text-stone-400">
                      {u.district} / {u.sub_district} · Doc: {u.verification_doc || "—"}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleVerifyDecision(u.id, "approve")}
                      className="min-h-[40px] px-3 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Check size={14} /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleVerifyDecision(u.id, "reject")}
                      className="min-h-[40px] px-3 rounded-xl bg-red-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <X size={14} /> Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {section === "districts" && (
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-4 sm:p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
            Import Districts & Talukas via CSV (max 200 rows)
          </h3>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            Columns: <code>district,district_mr,district_hi,taluka,taluka_mr,taluka_hi,pincode,lat,lng</code>
          </p>
          <textarea
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            rows={6}
            className="w-full p-3 rounded-2xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-xs font-mono"
          />
          {importMsg && (
            <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">{importMsg}</p>
          )}
          <button
            type="button"
            onClick={handleImportCsv}
            className="min-h-[44px] px-5 rounded-2xl bg-primary text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
          >
            <Upload size={15} /> Import CSV
          </button>
        </div>
      )}
    </div>
  );
}

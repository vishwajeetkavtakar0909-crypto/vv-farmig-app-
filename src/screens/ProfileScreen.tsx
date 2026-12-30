import React, { useState, useEffect, useRef } from "react";
import {
  ShieldCheck,
  Clock,
  LogOut,
  Trash2,
  Sun,
  Moon,
  Laptop,
  Ban,
  Camera,
  CheckCircle2,
  Lock,
} from "lucide-react";
import { Language, translations } from "../translations";
import { apiFetch, clearAuthToken } from "../lib/api";
import { clearApiCache, clearServiceWorkerApiCaches } from "../lib/cache";
import { compressImageFile } from "../lib/imageUtils";
import { notifyUser } from "../lib/contact";
import { getInitials } from "../components/ErrorBoundary";
import { FarmerAssetsPanel } from "../components/FarmerAssetsPanel";
import {
  DEFAULT_DISTRICT,
  DEFAULT_TALUKA,
  getDistrictLabel,
  type DistrictData,
} from "../data/locations";

export default function ProfileScreen({
  currentUser,
  setCurrentUser,
  language,
  setLanguage,
  theme,
  setTheme,
  onLogout,
  districts = [],
  onSelectDistrict,
}: {
  currentUser: any;
  setCurrentUser: (u: any) => void;
  language: Language;
  setLanguage: (l: Language) => void;
  theme: "light" | "dark" | "system";
  setTheme: (th: "light" | "dark" | "system") => void;
  onLogout: () => void;
  districts?: DistrictData[];
  onSelectDistrict?: (d: string) => void;
}) {
  const t = translations[language];
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    name: currentUser?.name || "",
    district: currentUser?.district || DEFAULT_DISTRICT,
    sub_district: currentUser?.sub_district || DEFAULT_TALUKA,
    pincode: currentUser?.pincode || "",
    farmland: currentUser?.farmland || "",
    bio: currentUser?.bio || "",
    profile_photo: currentUser?.profile_photo || "",
  });
  const activeDistrictObj = districts.find(
    (d) => d.name.toLowerCase() === String(form.district || "").toLowerCase()
  );
  const [saving, setSaving] = useState(false);

  // Verification (Pending workflow — NO Aadhaar accepted)
  const [docType, setDocType] = useState("7/12 Land Record (सातबारा)");
  const [docNumber, setDocNumber] = useState("");
  const [verifyBusy, setVerifyBusy] = useState(false);

  // Blocked users
  const [blocks, setBlocks] = useState<{ blocked_id: string; name: string }[]>([]);

  // Delete account modal
  const [showDelete, setShowDelete] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    apiFetch("/api/blocks")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setBlocks(Array.isArray(data?.blocks) ? data.blocks : []))
      .catch(() => {});
  }, []);

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 800);
      setForm((prev) => ({ ...prev, profile_photo: compressed }));
    } catch (err: any) {
      notifyUser(err?.message || "Could not process photo.");
    } finally {
      e.target.value = "";
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch(`/api/profile/${encodeURIComponent(currentUser.id)}`, {
        method: "PUT",
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.user) {
        setCurrentUser(data.user);
        if (form.district && onSelectDistrict) onSelectDistrict(form.district);
        notifyUser(language === "mr" ? "प्रोफाइल जतन झाले." : language === "hi" ? "प्रोफ़ाइल सहेजा गया।" : "Profile saved.");
      } else {
        notifyUser(data.message || "Could not save profile.");
      }
    } catch {
      notifyUser("Network error.");
    } finally {
      setSaving(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyBusy(true);
    try {
      const res = await apiFetch(`/api/profile/${encodeURIComponent(currentUser.id)}/verify`, {
        method: "POST",
        body: JSON.stringify({ doc_type: docType, doc_number: docNumber }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.user) {
        setCurrentUser(data.user);
        setDocNumber("");
        notifyUser(
          language === "mr"
            ? "पडताळणी विनंती पाठवली आहे (Admin मंजुरी बाकी)."
            : language === "hi"
              ? "सत्यापन अनुरोध भेजा गया (एडमिन स्वीकृति लंबित)।"
              : "Verification submitted and pending admin approval."
        );
      } else {
        notifyUser(data.message || "Verification submission failed.");
      }
    } catch {
      notifyUser("Network error.");
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleUnblock = async (blockedId: string) => {
    const res = await apiFetch(`/api/blocks/${encodeURIComponent(blockedId)}`, { method: "DELETE" });
    if (res.ok) {
      setBlocks((prev) => prev.filter((b) => b.blocked_id !== blockedId));
      notifyUser("User unblocked.");
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteConfirm.trim().toUpperCase() !== "DELETE") return;
    setDeleting(true);
    try {
      const res = await apiFetch(`/api/profile/${encodeURIComponent(currentUser.id)}`, {
        method: "DELETE",
        body: JSON.stringify({ confirm: "DELETE" }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        clearAuthToken();
        clearApiCache();
        void clearServiceWorkerApiCaches();
        setCurrentUser(null);
        notifyUser("Your account has been permanently deleted.");
      } else {
        notifyUser(data.message || "Could not delete account.");
      }
    } catch {
      notifyUser("Network error.");
    } finally {
      setDeleting(false);
    }
  };

  const isVerified = Number(currentUser?.is_verified) === 1;
  const isPending = currentUser?.verification_status === "pending" && !isVerified;

  return (
    <div className="max-w-3xl mx-auto space-y-4 pb-6">
      {/* Header Card */}
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 shadow-sm flex flex-wrap items-center gap-4">
        <div className="relative">
          <div className="w-16 h-16 rounded-full overflow-hidden bg-gradient-to-tr from-primary to-orange-500 text-white flex items-center justify-center text-lg font-extrabold">
            {form.profile_photo ? (
              <img src={form.profile_photo} alt={form.name} className="w-full h-full object-cover" />
            ) : (
              getInitials(form.name)
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" onChange={handlePhoto} className="hidden" />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            aria-label="Change profile photo"
            className="absolute -bottom-1 -right-1 w-9 h-9 rounded-full bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 flex items-center justify-center border-2 border-white dark:border-stone-900 cursor-pointer"
          >
            <Camera size={14} />
          </button>
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-lg font-extrabold text-stone-900 dark:text-stone-100 truncate">{currentUser?.name}</h2>
          <p className="text-xs text-stone-600 dark:text-stone-400">{currentUser?.role} · {currentUser?.district}</p>
          <div className="mt-1.5">
            {isVerified ? (
              <span className="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1">
                <CheckCircle2 size={13} /> {t.verifiedFarmer}
              </span>
            ) : isPending ? (
              <span className="px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1">
                <Clock size={13} /> Pending Admin Approval
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 text-xs font-bold">
                Not verified
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="min-h-[44px] px-4 rounded-2xl bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <LogOut size={15} /> {language === "mr" ? "लॉग आउट" : language === "hi" ? "लॉग आउट" : "Sign Out"}
        </button>
      </div>

      {/* Language & Theme Settings (Moved here for clean 360px header) */}
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 shadow-sm space-y-4">
        <div className="space-y-2">
          <p className="text-xs font-extrabold text-stone-700 dark:text-stone-300">{t.selectLanguage}</p>
          <div className="grid grid-cols-3 gap-2">
            {(["mr", "hi", "en"] as Language[]).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => setLanguage(lang)}
                className={`min-h-[44px] rounded-xl text-xs font-bold cursor-pointer ${
                  language === lang
                    ? "bg-primary text-white"
                    : "bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200"
                }`}
              >
                {lang === "mr" ? "मराठी" : lang === "hi" ? "हिंदी" : "English"}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-extrabold text-stone-700 dark:text-stone-300">{t.themeSettings}</p>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: "light", label: t.light, icon: Sun },
              { id: "dark", label: t.dark, icon: Moon },
              { id: "system", label: t.auto, icon: Laptop },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTheme(item.id as any)}
                className={`min-h-[44px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                  theme === item.id
                    ? "bg-orange-500 text-white"
                    : "bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200"
                }`}
              >
                <item.icon size={15} /> {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Edit Profile */}
      <form onSubmit={handleSave} className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 shadow-sm space-y-3">
        <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">{t.editDetails}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Full name" className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
          <input value={form.farmland} onChange={(e) => setForm({ ...form, farmland: e.target.value })} placeholder="Farmland (e.g. 5 Acres)" className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
          <select
            value={form.district}
            onChange={(e) => {
              const nextD = e.target.value;
              const obj = districts.find((d) => d.name === nextD);
              setForm({
                ...form,
                district: nextD,
                sub_district: obj?.subDistricts[0]?.name || "",
                pincode: obj?.defaultPincode || form.pincode,
              });
            }}
            aria-label="District"
            className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
          >
            {districts.map((d) => (
              <option key={d.name} value={d.name}>
                {getDistrictLabel(d, language)}
              </option>
            ))}
          </select>
          <select
            value={form.sub_district}
            onChange={(e) => {
              const nextT = e.target.value;
              const sub = activeDistrictObj?.subDistricts.find((s) => s.name === nextT);
              setForm({
                ...form,
                sub_district: nextT,
                pincode: sub?.pincode || form.pincode,
              });
            }}
            aria-label="Taluka"
            className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
          >
            <option value="">-- {language === "mr" ? "तालुका" : language === "hi" ? "तहसील" : "Taluka"} --</option>
            {(activeDistrictObj?.subDistricts || []).map((s) => (
              <option key={s.name} value={s.name}>
                {language === "mr" ? s.nameMr : language === "hi" ? s.nameHi : s.name} ({s.pincode})
              </option>
            ))}
          </select>
        </div>
        <button type="submit" disabled={saving} className="w-full min-h-[44px] rounded-2xl bg-primary text-white text-xs font-extrabold cursor-pointer disabled:opacity-60">
          {saving ? "..." : t.saveChanges}
        </button>
      </form>

      {/* Farmer's Farm, Tractor, Machines, Animals/Ox, Products, Rates & Photos */}
      <FarmerAssetsPanel language={language} />

      {/* Farmer Verification Request (Pending Admin Approval — NO Aadhaar!) */}
      {!isVerified && (
        <form onSubmit={handleVerifySubmit} className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} className="text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
              {language === "mr" ? "शेतकरी पडताळणी विनंती" : language === "hi" ? "किसान सत्यापन अनुरोध" : "Request Farmer Verification"}
            </h3>
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            {language === "mr"
              ? "कृपया आधार क्रमांक टाकू नका. फक्त ७/१२ गट क्रमांक किंवा पीएम-किसान संदर्भ क्रमांक द्या. मंजुरी Admin तपासणीनंतर मिळेल."
              : language === "hi"
                ? "कृपया आधार नंबर न डालें। केवल 7/12 गट संख्या या पीएम-किसान संदर्भ दें। स्वीकृति एडमिन जांच के बाद मिलेगी।"
                : "Do not enter Aadhaar numbers. Submit a 7/12 Gat/Survey number or PM-Kisan/KCC reference. Verification stays Pending until reviewed by an admin."}
          </p>
          <select value={docType} onChange={(e) => setDocType(e.target.value)} className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs">
            <option value="7/12 Land Record (सातबारा)">Maharashtra 7/12 Gat/Survey No.</option>
            <option value="Kisan Credit Card (KCC)">Kisan Credit Card (KCC) Ref</option>
            <option value="PM-Kisan Reg ID">PM-Kisan Registration ID</option>
          </select>
          <input
            required
            value={docNumber}
            onChange={(e) => setDocNumber(e.target.value)}
            placeholder="e.g. Gat No. 142/B or PMK-MH-8829"
            className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
          />
          <p className="text-xs text-stone-600 dark:text-stone-400 flex items-center gap-1.5">
            <Lock size={13} className="text-emerald-600 shrink-0" />
            <span>
              {language === "mr"
                ? "पडताळणी पूर्ण होईपर्यंत स्थिती प्रलंबित राहील."
                : language === "hi"
                  ? "समीक्षा पूरी होने तक स्थिति लंबित रहेगी।"
                  : "Status remains pending until reviewed."}
            </span>
          </p>
          <button type="submit" disabled={verifyBusy} className="w-full min-h-[44px] rounded-2xl bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60">
            {verifyBusy ? "..." : isPending ? "Update Pending Request" : "Submit for Admin Approval"}
          </button>
        </form>
      )}

      {/* Blocked Users */}
      {blocks.length > 0 && (
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <Ban size={16} className="text-rose-500" /> Blocked Users
          </h3>
          <div className="space-y-2">
            {blocks.map((b) => (
              <div key={b.blocked_id} className="flex items-center justify-between gap-2 p-3 rounded-xl bg-stone-50 dark:bg-stone-800">
                <span className="text-xs font-bold text-stone-800 dark:text-stone-200 truncate">{b.name}</span>
                <button
                  type="button"
                  onClick={() => handleUnblock(b.blocked_id)}
                  className="min-h-[44px] px-3 rounded-xl bg-stone-200 dark:bg-stone-700 text-stone-900 dark:text-stone-100 text-xs font-bold cursor-pointer"
                >
                  Unblock
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Danger Zone: Delete My Account */}
      <div className="bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 rounded-3xl p-5 space-y-3">
        <h3 className="text-sm font-extrabold text-rose-800 dark:text-rose-300 flex items-center gap-2">
          <Trash2 size={16} />
          <span>{language === "mr" ? "माझे खाते कायमचे हटवा" : language === "hi" ? "मेरा खाता स्थायी रूप से हटाएं" : "Delete my account"}</span>
        </h3>
        <p className="text-xs text-rose-700 dark:text-rose-300/90">
          {language === "mr"
            ? "तुमचे खाते, जाहिराती, यंत्रे आणि चॅट संदेश कायमचे हटवले जातील."
            : language === "hi"
              ? "आपका खाता, लिस्टिंग, मशीनें और चैट संदेश स्थायी रूप से हटा दिए जाएंगे।"
              : "Permanently deletes your profile, listings, machines, ads, bookings, and messages."}
        </p>
        {!showDelete ? (
          <button
            type="button"
            onClick={() => setShowDelete(true)}
            className="min-h-[44px] px-4 rounded-2xl bg-rose-600 text-white text-xs font-extrabold cursor-pointer"
          >
            {language === "mr" ? "माझे खाते हटवा" : language === "hi" ? "मेरा खाता हटाएं" : "Delete my account"}
          </button>
        ) : (
          <form onSubmit={handleDeleteAccount} className="space-y-2.5">
            <input
              required
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
              placeholder="Type DELETE to confirm"
              className="w-full min-h-[44px] bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 border border-rose-300 dark:border-rose-800 rounded-xl px-3 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setShowDelete(false)} className="min-h-[44px] rounded-xl bg-stone-200 dark:bg-stone-800 text-stone-800 dark:text-stone-200 text-xs font-bold cursor-pointer">
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={deleting || deleteConfirm.trim().toUpperCase() !== "DELETE"}
                className="min-h-[44px] rounded-xl bg-rose-600 text-white text-xs font-extrabold disabled:opacity-50 cursor-pointer"
              >
                {deleting ? "..." : "Confirm Delete"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

import React, { useState, useEffect, useCallback } from "react";
import {
  MapPin,
  Plus,
  Edit3,
  Trash2,
  Download,
  ShieldCheck,
  Sprout,
  Droplets,
  Calendar,
  X,
  AlertTriangle,
} from "lucide-react";
import type { Language } from "../translations";
import { apiFetch } from "../lib/api";
import { notifyUser } from "../lib/contact";
import { getDistrictLabel, type DistrictData } from "../data/locations";

export interface FarmPlot {
  id: string;
  plot_name: string;
  area_acres: number;
  village: string;
  taluka: string;
  district: string;
  soil_type: string;
  water_source: string;
  irrigation_method: string;
  crop: string;
  variety: string;
  season: string;
  sowing_date: string;
  notes: string;
}

interface FarmProfilePanelProps {
  language: Language;
  currentUser?: any;
  onRequireAuth?: (reason?: string) => void;
  selectedDistrict: string;
  districts: DistrictData[];
  searchQuery?: string;
}

const SOIL_OPTIONS = [
  "Black Cotton (काळी कसदार)",
  "Medium Black Loam (मध्यम काळी)",
  "Red Laterite (तांबडी)",
  "Alluvial / Silt (गाळाची)",
  "Sandy Loam (वालुकामय)",
];

const WATER_OPTIONS = ["Open Well", "Borewell", "Canal", "Farm Pond", "River Lift", "Rainfed"];
const IRRIGATION_OPTIONS = ["Drip Irrigation", "Sprinkler", "Flood / Furrow", "Rainfed"];
const SEASON_OPTIONS = ["Kharif", "Rabi", "Summer", "Annual"];

export function FarmProfilePanel({
  language,
  currentUser,
  onRequireAuth,
  selectedDistrict,
  districts,
  searchQuery = "",
}: FarmProfilePanelProps) {
  const [plots, setPlots] = useState<FarmPlot[]>([]);
  const [consentGiven, setConsentGiven] = useState(false);
  const [consentAt, setConsentAt] = useState<string | null>(null);
  const [consentChecked, setConsentChecked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [saving, setSaving] = useState(false);

  const emptyForm = {
    plot_name: "",
    area_acres: "",
    village: "",
    taluka: "",
    district: selectedDistrict || "Pune",
    soil_type: SOIL_OPTIONS[0],
    water_source: "Open Well",
    irrigation_method: "Drip Irrigation",
    crop: "",
    variety: "",
    season: "Kharif",
    sowing_date: "",
    notes: "",
  };
  const [form, setForm] = useState(emptyForm);

  const tx = (mr: string, hi: string, en: string) =>
    language === "mr" ? mr : language === "hi" ? hi : en;

  const loadProfile = useCallback(async () => {
    if (!currentUser) {
      setPlots([]);
      setConsentGiven(false);
      setConsentAt(null);
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch("/api/farm-profile");
      if (res.ok) {
        const data = await res.json();
        setPlots(Array.isArray(data.plots) ? data.plots : []);
        setConsentGiven(Boolean(data.consentGiven));
        setConsentAt(data.consentAt || null);
      }
    } catch {
      notifyUser(tx("शेत प्रोफाइल लोड करता आले नाही.", "फार्म प्रोफ़ाइल लोड नहीं हो सकी।", "Could not load farm profile."));
    } finally {
      setLoading(false);
    }
  }, [currentUser, language]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleGiveConsent = async () => {
    if (!consentChecked) return;
    setSaving(true);
    try {
      const res = await apiFetch("/api/farm-profile/consent", {
        method: "POST",
        body: JSON.stringify({ consentGiven: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setConsentGiven(true);
        setConsentAt(data.consentAt || new Date().toISOString());
        notifyUser(tx("संमती जतन झाली.", "सहमति सहेजी गई।", "Consent saved."));
      } else {
        notifyUser(data.message || "Could not save consent.");
      }
    } catch {
      notifyUser(tx("नेटवर्क त्रुटी.", "नेटवर्क त्रुटि।", "Network error."));
    } finally {
      setSaving(false);
    }
  };

  const openAddPlot = () => {
    setEditingId(null);
    setForm({ ...emptyForm, district: selectedDistrict || "Pune" });
    setShowForm(true);
  };

  const openEditPlot = (plot: FarmPlot) => {
    setEditingId(plot.id);
    setForm({
      plot_name: plot.plot_name || "",
      area_acres: String(plot.area_acres || ""),
      village: plot.village || "",
      taluka: plot.taluka || "",
      district: plot.district || selectedDistrict || "Pune",
      soil_type: plot.soil_type || SOIL_OPTIONS[0],
      water_source: plot.water_source || "Open Well",
      irrigation_method: plot.irrigation_method || "Drip Irrigation",
      crop: plot.crop || "",
      variety: plot.variety || "",
      season: plot.season || "Kharif",
      sowing_date: plot.sowing_date || "",
      notes: plot.notes || "",
    });
    setShowForm(true);
  };

  const handleSavePlot = async (e: React.FormEvent) => {
    e.preventDefault();
    const areaNum = Number(form.area_acres);
    if (!form.plot_name.trim() || !Number.isFinite(areaNum) || areaNum <= 0) {
      notifyUser(tx("प्लॉटचे नाव व योग्य क्षेत्र (एकर) भरा.", "प्लॉट का नाम और सही क्षेत्र (एकड़) भरें।", "Enter plot name and valid area in acres."));
      return;
    }
    setSaving(true);
    try {
      const path = editingId ? `/api/farm-profile/plots/${encodeURIComponent(editingId)}` : "/api/farm-profile/plots";
      const res = await apiFetch(path, {
        method: editingId ? "PUT" : "POST",
        body: JSON.stringify({ ...form, area_acres: areaNum }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        notifyUser(
          editingId
            ? tx("प्लॉट अपडेट झाला!", "प्लॉट अपडेट हुआ!", "Plot updated!")
            : tx("नवीन प्लॉट जतन झाला!", "नया प्लॉट सहेजा गया!", "Plot saved!")
        );
        setShowForm(false);
        setEditingId(null);
        loadProfile();
      } else {
        notifyUser(data.message || "Could not save plot.");
      }
    } catch {
      notifyUser(tx("नेटवर्क त्रुटी.", "नेटवर्क त्रुटि।", "Network error."));
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePlot = async (id: string) => {
    try {
      const res = await apiFetch(`/api/farm-profile/plots/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (res.ok) {
        setPlots((prev) => prev.filter((p) => p.id !== id));
        notifyUser(tx("प्लॉट हटवला.", "प्लॉट हटाया गया।", "Plot removed."));
      }
    } catch {
      notifyUser(tx("नेटवर्क त्रुटी.", "नेटवर्क त्रुटि।", "Network error."));
    }
  };

  const handleDownloadData = async () => {
    try {
      const res = await apiFetch("/api/farm-profile/export");
      if (!res.ok) {
        notifyUser(tx("डेटा डाउनलोड झाला नाही.", "डेटा डाउनलोड नहीं हुआ।", "Could not download data."));
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "vv-farming-farm-profile.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notifyUser(tx("डेटा डाउनलोड झाला!", "डेटा डाउनलोड हो गया!", "Farm data downloaded!"));
    } catch {
      notifyUser(tx("नेटवर्क त्रुटी.", "नेटवर्क त्रुटि।", "Network error."));
    }
  };

  const handleDeleteAllData = async () => {
    setSaving(true);
    try {
      const res = await apiFetch("/api/farm-profile", { method: "DELETE" });
      if (res.ok) {
        setPlots([]);
        setConsentGiven(false);
        setConsentAt(null);
        setConsentChecked(false);
        setConfirmDeleteAll(false);
        notifyUser(tx("सर्व शेत प्रोफाइल डेटा हटवला.", "सभी फार्म प्रोफ़ाइल डेटा हटा दिया गया।", "All farm profile data deleted."));
      }
    } catch {
      notifyUser(tx("नेटवर्क त्रुटी.", "नेटवर्क त्रुटि।", "Network error."));
    } finally {
      setSaving(false);
    }
  };

  const formDistrictObj = districts.find((d) => d.name.toLowerCase() === form.district.toLowerCase());
  const totalAcres = plots.reduce((sum, p) => sum + (Number(p.area_acres) || 0), 0);
  const q = searchQuery.trim().toLowerCase();
  const visiblePlots = plots.filter(
    (p) =>
      !q ||
      p.plot_name.toLowerCase().includes(q) ||
      p.crop.toLowerCase().includes(q) ||
      p.village.toLowerCase().includes(q) ||
      p.taluka.toLowerCase().includes(q)
  );

  if (!currentUser) {
    return (
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-6 text-center space-y-3 shadow-sm">
        <Sprout size={32} className="mx-auto text-emerald-600 dark:text-emerald-400" />
        <h3 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
          {tx("एकत्रित शेत प्रोफाइल (E1)", "एकल फार्म प्रोफ़ाइल (E1)", "One Farm Profile (E1)")}
        </h3>
        <p className="text-xs text-stone-600 dark:text-stone-400 max-w-md mx-auto">
          {tx(
            "तुमचे अनेक प्लॉट, मातीचा प्रकार, पाण्याचे स्रोत, पीक, वाण आणि पेरणीची तारीख सुरक्षितपणे जतन करण्यासाठी लॉग इन करा.",
            "अपने कई प्लॉट, मिट्टी का प्रकार, पानी का स्रोत, फसल, किस्म और बुवाई की तारीख सुरक्षित रखने के लिए साइन इन करें।",
            "Sign in to securely save multiple plots with area, village, taluka, soil type, water source, crop, variety, and sowing date."
          )}
        </p>
        <button
          type="button"
          onClick={() =>
            onRequireAuth?.(
              tx("शेत प्रोफाइल वापरण्यासाठी लॉग इन करा", "फार्म प्रोफ़ाइल के लिए साइन इन करें", "Sign in to manage your Farm Profile")
            )
          }
          className="min-h-[44px] px-5 rounded-2xl bg-primary text-white text-xs font-extrabold cursor-pointer"
        >
          {tx("लॉग इन / नोंदणी करा", "साइन इन / रजिस्टर करें", "Sign In / Register")}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header summary */}
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-base font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <Sprout size={19} className="text-emerald-600 dark:text-emerald-400" />
            <span>{tx("माझे शेत प्रोफाइल", "मेरी फार्म प्रोफ़ाइल", "My Farm Profile")}</span>
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-400 tabular-nums">
            {plots.length} {tx("प्लॉट", "प्लॉट", plots.length === 1 ? "plot" : "plots")} · {totalAcres.toFixed(2)}{" "}
            {tx("एकर एकूण", "एकड़ कुल", "acres total")}
            {consentAt && (
              <span className="ml-2 text-emerald-700 dark:text-emerald-400 font-semibold">
                · {tx("संमती जतन", "सहमति दर्ज", "Consent recorded")}
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {consentGiven && (
            <button
              type="button"
              onClick={openAddPlot}
              className="min-h-[44px] px-4 rounded-2xl bg-primary text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={15} /> {tx("प्लॉट जोडा", "प्लॉट जोड़ें", "Add Plot")}
            </button>
          )}
          {(consentGiven || plots.length > 0) && (
            <>
              <button
                type="button"
                onClick={handleDownloadData}
                className="min-h-[44px] px-3.5 rounded-2xl bg-stone-100 dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download size={14} /> {tx("डेटा डाउनलोड", "डेटा डाउनलोड", "Download Data")}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteAll(true)}
                className="min-h-[44px] px-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 size={14} /> {tx("डेटा हटवा", "डेटा हटाएं", "Delete Data")}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Explicit Consent Card */}
      {!consentGiven && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-3xl p-4 sm:p-5 space-y-3">
          <div className="flex items-start gap-2.5">
            <ShieldCheck size={20} className="text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                {tx("वैयक्तिक शेत माहिती जतन करण्याची संमती", "निजी फार्म डेटा सहेजने की सहमति", "Consent to Store Your Farm Data")}
              </h3>
              <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed">
                {tx(
                  "तुमचे प्लॉट क्षेत्र, गाव, तालुका, मातीचा प्रकार, पाण्याचे स्रोत, पीक, वाण आणि पेरणीची तारीख फक्त तुमच्या खात्यात जतन केली जाईल. तुम्ही कधीही तुमचा डेटा डाउनलोड किंवा कायमचा हटवू शकता.",
                  "आपके प्लॉट का क्षेत्र, गाँव, तालुका, मिट्टी का प्रकार, पानी का स्रोत, फसल, किस्म और बुवाई की तारीख केवल आपके खाते में सुरक्षित रखी जाएगी। आप कभी भी डेटा डाउनलोड या स्थायी रूप से हटा सकते हैं।",
                  "Your plot area, village, taluka, soil type, water source, crop, variety, and sowing date are saved privately to your account only. You can download or permanently delete this data at any time."
                )}
              </p>
            </div>
          </div>
          <label className="flex items-start gap-2.5 text-xs font-semibold text-stone-800 dark:text-stone-200 cursor-pointer">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-emerald-700"
            />
            <span>
              {tx(
                "मी माझी शेत माहिती VV Farming वर जतन करण्यास संमती देतो/देते.",
                "मैं अपनी फार्म जानकारी VV Farming पर सहेजने की सहमति देता/देती हूँ।",
                "I consent to storing my personal farm plot data inside my VV Farming account."
              )}
            </span>
          </label>
          <button
            type="button"
            disabled={!consentChecked || saving}
            onClick={handleGiveConsent}
            className="min-h-[44px] px-5 rounded-2xl bg-primary text-white text-xs font-extrabold disabled:opacity-45 cursor-pointer"
          >
            {tx("संमती द्या व सुरू करा", "सहमति दें और शुरू करें", "Save Consent & Start")}
          </button>
        </div>
      )}

      {/* Plot List */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 animate-pulse">
          {[1, 2].map((n) => (
            <div key={n} className="h-36 rounded-3xl bg-stone-200 dark:bg-stone-800" />
          ))}
        </div>
      ) : consentGiven && visiblePlots.length === 0 ? (
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-6 text-center space-y-2">
          <Sprout size={28} className="mx-auto text-stone-400" />
          <p className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
            {tx("अजून कोणताही प्लॉट जोडलेला नाही", "अभी कोई प्लॉट नहीं जोड़ा गया", "No farm plots added yet")}
          </p>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            {tx("तुमचा पहिला प्लॉट जोडा म्हणजे इतर सेवांनाही अचूक माहिती मिळेल.", "अपना पहला प्लॉट जोड़ें ताकि अन्य सेवाएं भी इसे उपयोग कर सकें।", "Add your first plot so future tools like crop calendar and money book can use it.")}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {visiblePlots.map((plot) => (
            <div
              key={plot.id}
              className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-4 shadow-sm space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100 truncate">{plot.plot_name}</h3>
                  <p className="text-xs text-stone-600 dark:text-stone-400 flex items-center gap-1 mt-0.5 truncate">
                    <MapPin size={12} className="text-orange-500 shrink-0" />
                    <span>{[plot.village, plot.taluka, plot.district].filter(Boolean).join(", ")}</span>
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 text-xs font-extrabold tabular-nums shrink-0">
                  {plot.area_acres} {tx("एकर", "एकड़", "ac")}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs text-stone-700 dark:text-stone-300 bg-stone-50 dark:bg-stone-800/60 rounded-2xl p-2.5">
                <div>
                  <span className="text-[11px] text-stone-500 dark:text-stone-400 block">{tx("पीक / वाण", "फसल / किस्म", "Crop / Variety")}</span>
                  <strong className="truncate block">{[plot.crop, plot.variety].filter(Boolean).join(" · ") || "—"}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-stone-500 dark:text-stone-400 block">{tx("माती", "मिट्टी", "Soil")}</span>
                  <strong className="truncate block">{plot.soil_type || "—"}</strong>
                </div>
                <div className="flex items-center gap-1">
                  <Droplets size={12} className="text-blue-500 shrink-0" />
                  <span className="truncate">{[plot.water_source, plot.irrigation_method].filter(Boolean).join(" · ") || "—"}</span>
                </div>
                <div className="flex items-center gap-1">
                  <Calendar size={12} className="text-orange-500 shrink-0" />
                  <span className="truncate">{plot.sowing_date || plot.season || "—"}</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => openEditPlot(plot)}
                  className="min-h-[40px] px-3 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 size={13} /> {tx("संपादन", "बदलें", "Edit")}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeletePlot(plot.id)}
                  className="min-h-[40px] px-3 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 size={13} /> {tx("हटवा", "हटाएं", "Delete")}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Plot Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm">
          <form
            onSubmit={handleSavePlot}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-stone-900 rounded-t-3xl sm:rounded-3xl p-5 pb-safe border border-stone-200 dark:border-stone-800 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
                {editingId ? tx("प्लॉट अपडेट करा", "प्लॉट अपडेट करें", "Edit Plot") : tx("नवीन प्लॉट जोडा", "नया प्लॉट जोड़ें", "Add Farm Plot")}
              </h3>
              <button type="button" onClick={() => setShowForm(false)} className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-stone-500 cursor-pointer">
                <X size={20} />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input required value={form.plot_name} onChange={(e) => setForm({ ...form, plot_name: e.target.value })} placeholder={tx("प्लॉट नाव (उदा. उत्तर शेती)", "प्लॉट का नाम (जैसे उत्तरी खेत)", "Plot name (e.g. North Field)")} className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
              <input required type="number" step="0.1" min="0.1" value={form.area_acres} onChange={(e) => setForm({ ...form, area_acres: e.target.value })} placeholder={tx("क्षेत्र (एकर)", "क्षेत्र (एकड़)", "Area in acres")} className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
              <select value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value, taluka: "" })} className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs">
                {districts.map((d) => (
                  <option key={d.name} value={d.name}>{getDistrictLabel(d, language)}</option>
                ))}
              </select>
              <select value={form.taluka} onChange={(e) => setForm({ ...form, taluka: e.target.value })} className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs">
                <option value="">-- {tx("तालुका निवडा", "तालुका चुनें", "Select Taluka")} --</option>
                {(formDistrictObj?.subDistricts || []).map((s) => (
                  <option key={s.name} value={s.name}>
                    {language === "mr" ? s.nameMr : language === "hi" ? s.nameHi : s.name}
                  </option>
                ))}
              </select>
              <input value={form.village} onChange={(e) => setForm({ ...form, village: e.target.value })} placeholder={tx("गाव", "गाँव", "Village")} className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
              <select value={form.soil_type} onChange={(e) => setForm({ ...form, soil_type: e.target.value })} className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs">
                {SOIL_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <select value={form.water_source} onChange={(e) => setForm({ ...form, water_source: e.target.value })} className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs">
                {WATER_OPTIONS.map((w) => <option key={w} value={w}>{w}</option>)}
              </select>
              <select value={form.irrigation_method} onChange={(e) => setForm({ ...form, irrigation_method: e.target.value })} className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs">
                {IRRIGATION_OPTIONS.map((i) => <option key={i} value={i}>{i}</option>)}
              </select>
              <input value={form.crop} onChange={(e) => setForm({ ...form, crop: e.target.value })} placeholder={tx("पीक (उदा. सोयाबीन, कांदा)", "फसल (जैसे सोयाबीन, प्याज)", "Crop (e.g. Soybean, Onion)")} className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
              <input value={form.variety} onChange={(e) => setForm({ ...form, variety: e.target.value })} placeholder={tx("वाण (उदा. JS-335)", "किस्म (जैसे JS-335)", "Variety (e.g. JS-335)")} className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
              <select value={form.season} onChange={(e) => setForm({ ...form, season: e.target.value })} className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs">
                {SEASON_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <input type="date" value={form.sowing_date} onChange={(e) => setForm({ ...form, sowing_date: e.target.value })} aria-label="Sowing date" className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
            </div>
            <input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder={tx("टीप (ऐच्छिक)", "नोट्स (वैकल्पिक)", "Notes (optional)")} className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
            <button type="submit" disabled={saving} className="w-full min-h-[44px] rounded-2xl bg-primary text-white text-xs font-extrabold cursor-pointer disabled:opacity-50">
              {tx("प्लॉट जतन करा", "प्लॉट सहेजें", "Save Plot")}
            </button>
          </form>
        </div>
      )}

      {/* Delete All Confirmation Modal */}
      {confirmDeleteAll && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-white dark:bg-stone-900 rounded-3xl p-5 border border-stone-200 dark:border-stone-800 space-y-4">
            <div className="flex items-start gap-2.5 text-red-600 dark:text-red-400">
              <AlertTriangle size={20} className="shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                  {tx("सर्व शेत प्रोफाइल डेटा हटवायचा का?", "सभी फार्म प्रोफ़ाइल डेटा हटाएं?", "Delete all farm profile data?")}
                </h3>
                <p className="text-xs text-stone-600 dark:text-stone-400">
                  {tx("तुमचे सर्व प्लॉट आणि संमती कायमची हटवली जाईल.", "आपके सभी प्लॉट और सहमति स्थायी रूप से हट जाएंगे।", "All your saved plots and consent record will be permanently deleted.")}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setConfirmDeleteAll(false)} className="min-h-[44px] rounded-2xl bg-stone-100 dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-xs font-bold cursor-pointer">
                {tx("रद्द करा", "रद्द करें", "Cancel")}
              </button>
              <button type="button" disabled={saving} onClick={handleDeleteAllData} className="min-h-[44px] rounded-2xl bg-red-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50">
                {tx("होय, हटवा", "हाँ, हटाएं", "Yes, Delete")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Sprout,
  Tractor,
  Package,
  Plus,
  Pencil,
  Trash2,
  Camera,
  X,
  IndianRupee,
  RefreshCw,
  Boxes,
  PawPrint,
} from "lucide-react";
import type { Language } from "../translations";
import { apiFetch } from "../lib/api";
import { compressImageFile } from "../lib/imageUtils";
import { notifyUser } from "../lib/contact";

export type AssetCategory = "farm" | "machine" | "animal" | "product" | "other";

export interface FarmerAsset {
  id: string;
  user_id: string;
  category: AssetCategory;
  title: string;
  subtype: string;
  quantity: string;
  rate_amount: string;
  rate_unit: string;
  availability: string;
  details: string;
  image_url: string;
  created_at?: string;
  updated_at?: string;
}

const CATEGORY_META: Record<
  AssetCategory,
  { mr: string; hi: string; en: string; placeholderMr: string; placeholderHi: string; placeholderEn: string; icon: React.ComponentType<{ size?: number; className?: string }> }
> = {
  farm: {
    mr: "शेती तपशील",
    hi: "खेत विवरण",
    en: "Farm Details",
    placeholderMr: "उदा. ५ एकर ठिबक ऊस शेत / फळबाग",
    placeholderHi: "जैसे 5 एकड़ ड्रिप गन्ना खेत / बाग",
    placeholderEn: "e.g. 5 Acre Drip Sugarcane Farm",
    icon: Sprout,
  },
  machine: {
    mr: "ट्रॅक्टर व यंत्रे",
    hi: "ट्रैक्टर व मशीनें",
    en: "Tractor & Machines",
    placeholderMr: "उदा. महिंद्रा ५७५ डीआय ट्रॅक्टर / रोटाव्हेटर",
    placeholderHi: "जैसे महिंद्रा 575 डीआई ट्रैक्टर / रोटावेटर",
    placeholderEn: "e.g. Mahindra 575 DI Tractor / Rotavator",
    icon: Tractor,
  },
  animal: {
    mr: "बैल व पशुधन",
    hi: "बैल व पशुधन",
    en: "Ox & Animals",
    placeholderMr: "उदा. खिल्लार बैल जोडी / गीर गाय / म्हैस",
    placeholderHi: "जैसे खिल्लार बैल जोड़ी / गिर गाय / भैंस",
    placeholderEn: "e.g. Khillar Ox Pair / Gir Cow / Buffalo",
    icon: PawPrint,
  },
  product: {
    mr: "शेती उत्पादने",
    hi: "कृषि उत्पाद",
    en: "Farm Products",
    placeholderMr: "उदा. लाल कांदा / टोमॅटो / दूध / गूळ",
    placeholderHi: "जैसे लाल प्याज / टमाटर / दूध / गुड़",
    placeholderEn: "e.g. Red Onion / Tomato / Milk / Jaggery",
    icon: Package,
  },
  other: {
    mr: "इतर साधने",
    hi: "अन्य साधन",
    en: "Other Assets",
    placeholderMr: "उदा. गोठा, शेड, पाण्याचा पंप, अवजारे",
    placeholderHi: "जैसे गोदाम, शेड, पानी का पंप, औजार",
    placeholderEn: "e.g. Shed, Water Pump, Farm Tools",
    icon: Boxes,
  },
};

const RATE_UNITS: Array<{ value: string; mr: string; hi: string; en: string }> = [
  { value: "", mr: "एकक निवडा", hi: "इकाई चुनें", en: "Select unit" },
  { value: "per hour", mr: "प्रति तास", hi: "प्रति घंटा", en: "per hour" },
  { value: "per acre", mr: "प्रति एकर", hi: "प्रति एकड़", en: "per acre" },
  { value: "per day", mr: "प्रति दिवस", hi: "प्रति दिन", en: "per day" },
  { value: "per quintal", mr: "प्रति क्विंटल", hi: "प्रति क्विंटल", en: "per quintal" },
  { value: "per kg", mr: "प्रति किलो", hi: "प्रति किलो", en: "per kg" },
  { value: "per liter", mr: "प्रति लिटर", hi: "प्रति लीटर", en: "per liter" },
  { value: "fixed / negotiable", mr: "एकूण / वाटाघाटी", hi: "कुल / बातचीत", en: "fixed / negotiable" },
];

const AVAILABILITY_OPTIONS: Array<{ value: string; mr: string; hi: string; en: string }> = [
  { value: "Personal Use", mr: "स्वतःच्या वापरासाठी", hi: "स्वयं के उपयोग हेतु", en: "Personal Use" },
  { value: "Available", mr: "उपलब्ध", hi: "उपलब्ध", en: "Available" },
  { value: "For Rent", mr: "भाड्याने उपलब्ध", hi: "किराये पर उपलब्ध", en: "For Rent" },
  { value: "For Sale", mr: "विक्रीसाठी", hi: "बिक्री हेतु", en: "For Sale" },
];

const EMPTY_FORM = {
  category: "machine" as AssetCategory,
  title: "",
  subtype: "",
  quantity: "",
  rate_amount: "",
  rate_unit: "per hour",
  availability: "For Rent",
  details: "",
  image_url: "",
};

export function FarmerAssetsPanel({ language }: { language: Language }) {
  const tx = (mr: string, hi: string, en: string) =>
    language === "mr" ? mr : language === "hi" ? hi : en;

  const [assets, setAssets] = useState<FarmerAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | AssetCategory>("all");

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadAssets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/profile/assets");
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || "Failed to load");
      }
      setAssets(Array.isArray(data.assets) ? data.assets : []);
    } catch {
      setError(
        tx(
          "माहिती लोड करता आली नाही. कृपया पुन्हा प्रयत्न करा.",
          "जानकारी लोड नहीं हो सकी। कृपया फिर से प्रयास करें।",
          "Could not load your saved items. Please try again."
        )
      );
    } finally {
      setLoading(false);
    }
  }, [language]);

  useEffect(() => {
    loadAssets();
  }, [loadAssets]);

  const openAddForm = (presetCategory?: AssetCategory) => {
    const cat = presetCategory || (filter === "all" ? "machine" : filter);
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      category: cat,
      rate_unit:
        cat === "machine"
          ? "per hour"
          : cat === "product"
            ? "per quintal"
            : cat === "farm"
              ? "per acre"
              : "",
      availability:
        cat === "machine"
          ? "For Rent"
          : cat === "product"
            ? "For Sale"
            : "Personal Use",
    });
    setShowForm(true);
  };

  const openEditForm = (item: FarmerAsset) => {
    setEditingId(item.id);
    setForm({
      category: item.category,
      title: item.title || "",
      subtype: item.subtype || "",
      quantity: item.quantity || "",
      rate_amount: item.rate_amount || "",
      rate_unit: item.rate_unit || "",
      availability: item.availability || "Personal Use",
      details: item.details || "",
      image_url: item.image_url || "",
    });
    setShowForm(true);
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const compressed = await compressImageFile(file, 800, 0.78);
      setForm((prev) => ({ ...prev, image_url: compressed }));
    } catch (err: any) {
      notifyUser(err?.message || tx("फोटो प्रोसेस करता आला नाही.", "फोटो प्रोसेस नहीं हो सका।", "Could not process photo."));
    } finally {
      setUploadingPhoto(false);
      e.target.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setSaving(true);
    try {
      const url = editingId
        ? `/api/profile/assets/${encodeURIComponent(editingId)}`
        : "/api/profile/assets";
      const res = await apiFetch(url, {
        method: editingId ? "PUT" : "POST",
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.asset) {
        notifyUser(
          data.message ||
            tx("जतन करताना अडचण आली.", "सहेजने में समस्या आई।", "Could not save item.")
        );
        return;
      }
      if (editingId) {
        setAssets((prev) => prev.map((a) => (a.id === editingId ? data.asset : a)));
        notifyUser(tx("माहिती अपडेट झाली.", "जानकारी अपडेट हो गई।", "Item updated."));
      } else {
        setAssets((prev) => [data.asset, ...prev]);
        notifyUser(tx("प्रोफाइलमध्ये यशस्वीरित्या जोडले.", "प्रोफ़ाइल में सफलतापूर्वक जोड़ा गया।", "Added to your profile."));
      }
      setShowForm(false);
      setEditingId(null);
      setForm({ ...EMPTY_FORM });
    } catch {
      notifyUser(tx("नेटवर्क त्रुटी.", "नेटवर्क त्रुटि।", "Network error."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await apiFetch(`/api/profile/assets/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setAssets((prev) => prev.filter((a) => a.id !== id));
        setConfirmDeleteId(null);
        notifyUser(tx("माहिती काढून टाकली.", "जानकारी हटाई गई।", "Item removed."));
      } else {
        notifyUser(tx("काढता आले नाही.", "हटाया नहीं जा सका।", "Could not remove item."));
      }
    } catch {
      notifyUser(tx("नेटवर्क त्रुटी.", "नेटवर्क त्रुटि।", "Network error."));
    }
  };

  const getUnitLabel = (unit: string) => {
    const found = RATE_UNITS.find((u) => u.value === unit);
    if (!found || !unit) return unit;
    return language === "mr" ? found.mr : language === "hi" ? found.hi : found.en;
  };

  const getAvailLabel = (avail: string) => {
    const found = AVAILABILITY_OPTIONS.find((o) => o.value === avail);
    if (!found) return avail;
    return language === "mr" ? found.mr : language === "hi" ? found.hi : found.en;
  };

  const visibleAssets =
    filter === "all" ? assets : assets.filter((a) => a.category === filter);

  const countByCat = (cat: AssetCategory) =>
    assets.filter((a) => a.category === cat).length;

  const currentMeta = CATEGORY_META[form.category];

  return (
    <section className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 shadow-sm space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h3 className="text-sm sm:text-base font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <Tractor size={18} className="text-primary dark:text-emerald-400 shrink-0" />
            <span>
              {tx(
                "माझी शेती, ट्रॅक्टर, बैल, पशुधन आणि उत्पादने",
                "मेरा खेत, ट्रैक्टर, बैल, पशुधन और उत्पाद",
                "My Farm, Machines, Animals & Produce"
              )}
            </span>
          </h3>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            {tx(
              "तुमची जमीन, ट्रॅक्टर, यंत्रे, बैल, गाय/म्हैस किंवा शेतीमालाचे फोटो, दर व संपूर्ण माहिती येथे जोडा.",
              "अपनी जमीन, ट्रैक्टर, मशीन, बैल, गाय/भैंस या कृषि उत्पादों के फोटो, दर और पूरी जानकारी यहाँ जोड़ें।",
              "Add photos, rates, and details for your farm, tractor, machines, ox/livestock, and produce."
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => (showForm ? setShowForm(false) : openAddForm())}
          className="min-h-[44px] px-4 rounded-2xl bg-primary text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          {showForm ? <X size={15} /> : <Plus size={15} />}
          <span>
            {showForm
              ? tx("बंद करा", "बंद करें", "Close")
              : tx("नवीन जोडा", "नया जोड़ें", "Add Item")}
          </span>
        </button>
      </div>

      {/* Category Filter Pills */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold shrink-0 cursor-pointer border ${
            filter === "all"
              ? "bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 border-stone-900 dark:border-stone-100"
              : "bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700"
          }`}
        >
          {tx("सर्व", "सभी", "All")} ({assets.length})
        </button>
        {(Object.keys(CATEGORY_META) as AssetCategory[]).map((cat) => {
          const meta = CATEGORY_META[cat];
          const Icon = meta.icon;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold shrink-0 cursor-pointer border inline-flex items-center gap-1.5 ${
                filter === cat
                  ? "bg-primary text-white border-primary"
                  : "bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700"
              }`}
            >
              <Icon size={14} />
              <span>{tx(meta.mr, meta.hi, meta.en)}</span>
              <span className="opacity-80">({countByCat(cat)})</span>
            </button>
          );
        })}
      </div>

      {/* Add / Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 p-4 space-y-3"
        >
          <p className="text-xs font-extrabold text-stone-900 dark:text-stone-100">
            {editingId
              ? tx("माहिती संपादित करा", "जानकारी संपादित करें", "Edit Item")
              : tx("नवीन माहिती जोडा", "नई जानकारी जोड़ें", "Add New Item")}
          </p>

          {/* Category selector */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {(Object.keys(CATEGORY_META) as AssetCategory[]).map((cat) => {
              const meta = CATEGORY_META[cat];
              const Icon = meta.icon;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, category: cat }))}
                  className={`min-h-[44px] px-2 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer ${
                    form.category === cat
                      ? "bg-orange-500 text-white border-orange-500"
                      : "bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 border-stone-200 dark:border-stone-700"
                  }`}
                >
                  <Icon size={14} className="shrink-0" />
                  <span className="truncate">{tx(meta.mr, meta.hi, meta.en)}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                {tx("नाव / शीर्षक *", "नाम / शीर्षक *", "Name / Title *")}
              </label>
              <input
                required
                maxLength={120}
                value={form.title}
                onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                placeholder={tx(
                  currentMeta.placeholderMr,
                  currentMeta.placeholderHi,
                  currentMeta.placeholderEn
                )}
                className="w-full min-h-[44px] bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                {tx(
                  "प्रकार / जात / मॉडेल",
                  "प्रकार / नस्ल / मॉडल",
                  "Type / Breed / Model"
                )}
              </label>
              <input
                maxLength={100}
                value={form.subtype}
                onChange={(e) => setForm((prev) => ({ ...prev, subtype: e.target.value }))}
                placeholder={tx(
                  "उदा. खिल्लार बैल / ४५ HP / लाल कांदा",
                  "जैसे खिल्लार बैल / 45 HP / लाल प्याज",
                  "e.g. Khillar Ox / 45 HP / Red Onion"
                )}
                className="w-full min-h-[44px] bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                {tx("संख्या / क्षेत्रफळ / प्रमाण", "संख्या / क्षेत्र / मात्रा", "Quantity / Size")}
              </label>
              <input
                maxLength={80}
                value={form.quantity}
                onChange={(e) => setForm((prev) => ({ ...prev, quantity: e.target.value }))}
                placeholder={tx(
                  "उदा. २ बैल / ५ एकर / २० क्विंटल",
                  "जैसे 2 बैल / 5 एकड़ / 20 क्विंटल",
                  "e.g. 2 Oxen / 5 Acres / 20 Quintals"
                )}
                className="w-full min-h-[44px] bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                {tx("स्थिती", "स्थिति", "Status")}
              </label>
              <select
                value={form.availability}
                onChange={(e) => setForm((prev) => ({ ...prev, availability: e.target.value }))}
                className="w-full min-h-[44px] bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
              >
                {AVAILABILITY_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {tx(o.mr, o.hi, o.en)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                {tx(
                  "दर / भाडे (₹)",
                  "दर / किराया (₹)",
                  "Rate / Rent (₹)"
                )}
              </label>
              <input
                maxLength={40}
                value={form.rate_amount}
                onChange={(e) => setForm((prev) => ({ ...prev, rate_amount: e.target.value }))}
                placeholder={tx("उदा. ₹700 किंवा 2200", "जैसे ₹700 या 2200", "e.g. ₹700 or 2200")}
                className="w-full min-h-[44px] bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                {tx("दराचे एकक", "दर की इकाई", "Rate Unit")}
              </label>
              <select
                value={form.rate_unit}
                onChange={(e) => setForm((prev) => ({ ...prev, rate_unit: e.target.value }))}
                className="w-full min-h-[44px] bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
              >
                {RATE_UNITS.map((u) => (
                  <option key={u.value} value={u.value}>
                    {tx(u.mr, u.hi, u.en)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Photo upload + preview */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
              {tx("फोटो (पर्यायी)", "फोटो (वैकल्पिक)", "Photo (Optional)")}
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-4 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-600 text-stone-800 dark:text-stone-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Camera size={15} />
                <span>
                  {uploadingPhoto
                    ? "..."
                    : tx("फोटो निवडा / काढा", "फोटो चुनें / खींचें", "Upload Photo")}
                </span>
              </button>
              <input
                type="url"
                value={form.image_url.startsWith("data:") ? "" : form.image_url}
                onChange={(e) => setForm((prev) => ({ ...prev, image_url: e.target.value }))}
                placeholder={tx(
                  "किंवा https:// फोटो लिंक टाका",
                  "या https:// फोटो लिंक डालें",
                  "Or paste https:// image URL"
                )}
                className="flex-1 min-w-[180px] min-h-[44px] bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
              />
            </div>

            {form.image_url && (
              <div className="relative w-32 h-24 rounded-xl overflow-hidden border border-stone-200 dark:border-stone-700">
                <img
                  src={form.image_url}
                  alt={form.title || "Preview"}
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, image_url: "" }))}
                  aria-label="Remove photo"
                  className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                >
                  <X size={13} />
                </button>
              </div>
            )}
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
              {tx(
                "संपूर्ण माहिती / टिप्पण्या",
                "पूरी जानकारी / टिप्पणी",
                "Full Details / Notes"
              )}
            </label>
            <textarea
              rows={3}
              maxLength={1200}
              value={form.details}
              onChange={(e) => setForm((prev) => ({ ...prev, details: e.target.value }))}
              placeholder={tx(
                "उदा. मॉडेल वर्ष, इंधन व ड्रायव्हर नियम, बैलांचे वय, गाईचे दूध उत्पादन, जमिनीचा प्रकार, पाणी स्रोत, काढणी तारीख इ.",
                "जैसे मॉडल वर्ष, ईंधन/ड्राइवर शर्तें, बैल की उम्र, गाय का दूध उत्पादन, मिट्टी का प्रकार, सिंचाई, कटाई तिथि आदि।",
                "e.g. model year, driver/fuel terms, animal age or milk yield, soil & water source, harvest date, working hours..."
              )}
              className="w-full bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 py-2.5 text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="min-h-[44px] rounded-xl bg-stone-200 dark:bg-stone-700 text-stone-800 dark:text-stone-100 text-xs font-bold cursor-pointer"
            >
              {tx("रद्द करा", "रद्द करें", "Cancel")}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-xl bg-primary text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {saving
                ? "..."
                : editingId
                  ? tx("बदल जतन करा", "बदलाव सहेजें", "Save Changes")
                  : tx("प्रोफाइलमध्ये जोडा", "प्रोफ़ाइल में जोड़ें", "Save to Profile")}
            </button>
          </div>
        </form>
      )}

      {/* Error State */}
      {error && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-bold flex items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={loadAssets}
            className="min-h-[40px] px-3 rounded-xl bg-red-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <RefreshCw size={13} /> {tx("पुन्हा", "पुनः", "Retry")}
          </button>
        </div>
      )}

      {/* Loading / Empty / List */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-36 rounded-2xl bg-stone-100 dark:bg-stone-800 animate-pulse" />
          ))}
        </div>
      ) : visibleAssets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 dark:border-stone-700 p-6 text-center space-y-3">
          <p className="text-xs font-bold text-stone-700 dark:text-stone-300">
            {tx(
              "अजून कोणतीही माहिती जोडलेली नाही. तुमचे ट्रॅक्टर, बैल, गाय, शेती किंवा उत्पादनांचे फोटो व दर जोडा.",
              "अभी कोई जानकारी नहीं जोड़ी गई है। अपने ट्रैक्टर, बैल, गाय, खेत या उत्पादों के फोटो और दर जोड़ें।",
              "No items added yet. Add your farm, tractor, ox/animals, or produce with photos and rates."
            )}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {(["farm", "machine", "animal", "product"] as AssetCategory[]).map((cat) => {
              const meta = CATEGORY_META[cat];
              const Icon = meta.icon;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => openAddForm(cat)}
                  className="min-h-[40px] px-3 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Icon size={14} className="text-primary dark:text-emerald-400" />
                  <span>+ {tx(meta.mr, meta.hi, meta.en)}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {visibleAssets.map((item) => {
            const meta = CATEGORY_META[item.category] || CATEGORY_META.other;
            const Icon = meta.icon;
            const rateDisplay = [
              item.rate_amount
                ? item.rate_amount.includes("₹")
                  ? item.rate_amount
                  : `₹${item.rate_amount}`
                : "",
              item.rate_unit ? getUnitLabel(item.rate_unit) : "",
            ]
              .filter(Boolean)
              .join(" / ");

            return (
              <div
                key={item.id}
                className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/40 overflow-hidden flex flex-col"
              >
                <div className="relative h-36 bg-stone-200/70 dark:bg-stone-800 flex items-center justify-center overflow-hidden">
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt={item.title}
                      width={400}
                      height={240}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Icon size={36} className="text-stone-400 dark:text-stone-500" />
                  )}
                  <span className="absolute top-2 left-2 px-2.5 py-1 rounded-full bg-white/95 dark:bg-stone-900/90 text-stone-900 dark:text-stone-100 text-[11px] font-bold inline-flex items-center gap-1 shadow-sm">
                    <Icon size={12} className="text-primary dark:text-emerald-400" />
                    {tx(meta.mr, meta.hi, meta.en)}
                  </span>
                  {item.availability && (
                    <span className="absolute top-2 right-2 px-2.5 py-1 rounded-full bg-emerald-700 text-white text-[11px] font-bold shadow-sm">
                      {getAvailLabel(item.availability)}
                    </span>
                  )}
                </div>

                <div className="p-3.5 flex-1 flex flex-col gap-2">
                  <div className="space-y-0.5">
                    <h4 className="text-sm font-extrabold text-stone-900 dark:text-stone-100 break-words">
                      {item.title}
                    </h4>
                    {(item.subtype || item.quantity) && (
                      <p className="text-xs text-stone-600 dark:text-stone-400">
                        {[item.subtype, item.quantity].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </div>

                  {rateDisplay && (
                    <div className="inline-flex items-center gap-1 self-start px-2.5 py-1 rounded-xl bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300 text-xs font-extrabold">
                      <IndianRupee size={12} />
                      <span>{rateDisplay.replace(/₹/g, "")}</span>
                    </div>
                  )}

                  {item.details && (
                    <p className="text-xs text-stone-700 dark:text-stone-300 whitespace-pre-line break-words">
                      {item.details}
                    </p>
                  )}

                  <div className="mt-auto pt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditForm(item)}
                      className="flex-1 min-h-[40px] rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-100 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Pencil size={13} />
                      <span>{tx("संपादित करा", "संपादित करें", "Edit")}</span>
                    </button>
                    {confirmDeleteId === item.id ? (
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="flex-1 min-h-[40px] rounded-xl bg-rose-600 text-white text-xs font-extrabold cursor-pointer"
                      >
                        {tx("काढा", "हटाएं", "Confirm")}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label="Delete item"
                        className="min-w-[44px] min-h-[40px] rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

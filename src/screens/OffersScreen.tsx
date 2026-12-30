import React, { useState, useEffect, useRef } from "react";
import { Tag, ExternalLink, Phone, MapPin, Megaphone } from "lucide-react";
import type { Language } from "../translations";
import { apiFetch } from "../lib/api";
import { cachedGetJson, getCached } from "../lib/cache";
import {
  AD_CATEGORIES,
  getDistrictLabel,
  type DistrictData,
} from "../data/locations";
import { getBestMatchingImage } from "../data/aiPhotoLibrary";
import { DistrictEmptyState } from "../components/DistrictEmptyState";
import { normalizeWebsiteUrl, getDisplayHost } from "../lib/url";

interface AdItem {
  id: string;
  company_name: string;
  title_en: string;
  title_hi: string;
  title_mr: string;
  description_en: string;
  description_hi: string;
  description_mr: string;
  img_url: string;
  link_url: string;
  phone: string;
  category?: string;
  is_demo?: number;
  district?: string;
  taluka?: string;
  start_date?: string;
  end_date?: string;
}

interface OffersScreenProps {
  language: Language;
  selectedDistrict: string;
  districts: DistrictData[];
  onSelectDistrict: (d: string) => void;
  onOpenAdmin?: () => void;
  isActive?: boolean;
}

export default function OffersScreen({
  language,
  selectedDistrict,
  districts,
  onSelectDistrict,
  onOpenAdmin,
  isActive = true,
}: OffersScreenProps) {
  const [ads, setAds] = useState<AdItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const viewedIds = useRef<Set<string>>(new Set());

  const currentObj = districts.find((d) => d.name.toLowerCase() === selectedDistrict.toLowerCase());
  const districtLabel = currentObj ? getDistrictLabel(currentObj, language) : selectedDistrict;

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams({ district: selectedDistrict, includeDemo: "true" });
    if (selectedCategory !== "All") qs.set("category", selectedCategory);
    const url = `/api/ads?${qs.toString()}`;
    const cached = getCached<AdItem[]>(url);
    if (cached && Array.isArray(cached.data)) {
      setAds(cached.data);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);

    cachedGetJson<AdItem[]>(url)
      .then((data) => {
        if (!active) return;
        const list: AdItem[] = Array.isArray(data) ? data : [];
        setAds(list);
      })
      .catch(() => {
        if (active && !cached) {
          setError(
            language === "mr"
              ? "ऑफर्स लोड करता आल्या नाहीत."
              : language === "hi"
                ? "ऑफर लोड नहीं हो सके।"
                : "Could not load offers."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedDistrict, selectedCategory]);

  useEffect(() => {
    if (!isActive || ads.length === 0) return;
    const newIds: string[] = [];
    for (const ad of ads) {
      if (ad?.id && !viewedIds.current.has(ad.id)) {
        viewedIds.current.add(ad.id);
        newIds.push(ad.id);
      }
    }
    if (newIds.length > 0) {
      apiFetch("/api/ads/views", {
        method: "POST",
        body: JSON.stringify({ ids: newIds }),
      }).catch(() => {});
    }
  }, [ads, isActive]);

  const trackClick = (id: string) => {
    apiFetch(`/api/ads/${encodeURIComponent(id)}/click`, { method: "POST" }).catch(() => {});
  };

  const getTitle = (ad: AdItem) =>
    language === "mr" ? ad.title_mr || ad.title_en : language === "hi" ? ad.title_hi || ad.title_en : ad.title_en;

  const getDesc = (ad: AdItem) =>
    language === "mr"
      ? ad.description_mr || ad.description_en
      : language === "hi"
        ? ad.description_hi || ad.description_en
        : ad.description_en;

  const catLabel = (catId: string) => {
    const found = AD_CATEGORIES.find((c) => c.id === catId);
    if (!found) return catId;
    return language === "mr" ? found.mr : language === "hi" ? found.hi : found.en;
  };

  return (
    <div className="space-y-4 pb-8 max-w-5xl mx-auto">
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Megaphone size={20} className="text-orange-500 shrink-0" />
              <span>
                {language === "mr"
                  ? `${districtLabel} ऑफर्स व जाहिराती`
                  : language === "hi"
                    ? `${districtLabel} ऑफ़र व विज्ञापन`
                    : `${districtLabel} Offers & Ads`}
              </span>
            </h2>
            <p className="text-xs text-stone-600 dark:text-stone-400">
              {language === "mr"
                ? "बियाणे, खते, ठिबक सिंचन, यंत्रे, डेअरी आणि पीक विमा कंपन्यांच्या जाहिराती."
                : language === "hi"
                  ? "बीज, उर्वरक, ड्रिप सिंचाई, मशीनरी, डेयरी और फसल बीमा कंपनियों के विज्ञापन।"
                  : "Local agri company advertisements across Seeds, Fertilizer, Drip Irrigation, Machinery, Dairy, and Crop Insurance."}
            </p>
          </div>
          {onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="min-h-[44px] px-4 rounded-2xl bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-xs font-bold cursor-pointer shrink-0"
            >
              {language === "mr" ? "जाहिरात व्यवस्थापित करा" : language === "hi" ? "विज्ञापन प्रबंधन" : "Manage Ads"}
            </button>
          )}
        </div>

        {/* 6 Categories */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategory("All")}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold shrink-0 cursor-pointer border ${
              selectedCategory === "All"
                ? "bg-orange-500 text-white border-orange-500"
                : "bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700"
            }`}
          >
            {language === "mr" ? "सर्व" : language === "hi" ? "सभी" : "All"}
          </button>
          {AD_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedCategory(c.id)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold shrink-0 cursor-pointer border ${
                selectedCategory === c.id
                  ? "bg-orange-500 text-white border-orange-500"
                  : "bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700"
              }`}
            >
              {language === "mr" ? c.mr : language === "hi" ? c.hi : c.en}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-bold">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-56 rounded-3xl bg-stone-200/70 dark:bg-stone-800 animate-pulse" />
          ))}
        </div>
      ) : ads.length === 0 ? (
        <DistrictEmptyState
          district={selectedDistrict}
          districts={districts}
          language={language}
          onSelectDistrict={onSelectDistrict}
          onAddFirst={onOpenAdmin}
          addButtonLabel={language === "mr" ? "जाहिरात जोडा" : language === "hi" ? "विज्ञापन जोड़ें" : "Add Advertisement"}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ads.map((ad) => {
            const isDemo = Number(ad.is_demo) === 1 || String(ad.phone || "").startsWith("DEMO");
            const imgSrc = ad.img_url || getBestMatchingImage(ad.category || ad.title_en, ad.company_name);
            const safeUrl = normalizeWebsiteUrl(ad.link_url);
            const host = getDisplayHost(safeUrl);
            return (
              <article
                key={ad.id}
                className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl overflow-hidden flex flex-col"
              >
                {safeUrl ? (
                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackClick(ad.id)}
                    className="block relative h-40 bg-stone-100 dark:bg-stone-800 overflow-hidden"
                  >
                    <img
                      src={imgSrc}
                      alt={getTitle(ad)}
                      width={480}
                      height={240}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  </a>
                ) : (
                  <div className="relative h-40 bg-stone-100 dark:bg-stone-800 overflow-hidden">
                    <img
                      src={imgSrc}
                      alt={getTitle(ad)}
                      width={480}
                      height={240}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
                      <span className="text-amber-700 dark:text-amber-300">
                        {language === "mr" ? "जाहिरात" : language === "hi" ? "विज्ञापन" : "Advertisement"}
                      </span>
                      {isDemo && (
                        <span className="text-rose-700 dark:text-rose-300">• Demo Ad</span>
                      )}
                      {ad.category && (
                        <span className="text-stone-500 dark:text-stone-400 inline-flex items-center gap-1">
                          <Tag size={12} /> {catLabel(ad.category)}
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-bold text-primary dark:text-emerald-400">{ad.company_name}</p>
                    {safeUrl ? (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackClick(ad.id)}
                        className="block hover:underline underline-offset-2"
                      >
                        <h3 className="text-base font-extrabold text-stone-900 dark:text-stone-100 leading-snug">
                          {getTitle(ad)}
                        </h3>
                      </a>
                    ) : (
                      <h3 className="text-base font-extrabold text-stone-900 dark:text-stone-100 leading-snug">
                        {getTitle(ad)}
                      </h3>
                    )}
                    <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">{getDesc(ad)}</p>
                    <p className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-1">
                      <MapPin size={12} />
                      <span>{[ad.taluka, ad.district].filter(Boolean).join(", ") || districtLabel}</span>
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
                    {safeUrl && (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackClick(ad.id)}
                        className="min-h-[44px] px-4 rounded-xl bg-primary text-white text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <ExternalLink size={14} />
                        <span>
                          {language === "mr"
                            ? `वेबसाइट पहा${host ? ` (${host})` : ""}`
                            : language === "hi"
                              ? `वेबसाइट खोलें${host ? ` (${host})` : ""}`
                              : `Visit Website${host ? ` (${host})` : ""}`}
                        </span>
                      </a>
                    )}
                    {isDemo ? (
                      <button
                        type="button"
                        disabled
                        className="min-h-[44px] px-4 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-500 dark:text-stone-400 text-xs font-bold inline-flex items-center gap-1.5 cursor-not-allowed"
                      >
                        <Phone size={14} />
                        <span>
                          {language === "mr" ? "डेमो (संपर्क बंद)" : language === "hi" ? "डेमो (संपर्क बंद)" : "Demo (Contact disabled)"}
                        </span>
                      </button>
                    ) : ad.phone ? (
                      <a
                        href={`tel:${ad.phone}`}
                        onClick={() => trackClick(ad.id)}
                        className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Phone size={14} />
                        <span>{ad.phone}</span>
                      </a>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

import React from "react";
import { MapPin, PlusCircle, Navigation } from "lucide-react";
import type { Language } from "../translations";
import {
  getDistrictLabel,
  getNearbyDistricts,
  type DistrictData,
} from "../data/locations";

interface DistrictEmptyStateProps {
  district: string;
  districts: DistrictData[];
  language: Language;
  onSelectDistrict: (districtName: string) => void;
  onAddFirst?: () => void;
  addButtonLabel?: string;
  subtitle?: string;
}

export function DistrictEmptyState({
  district,
  districts,
  language,
  onSelectDistrict,
  onAddFirst,
  addButtonLabel,
  subtitle,
}: DistrictEmptyStateProps) {
  const nearby = getNearbyDistricts(district, districts, 4);
  const currentObj = districts.find((d) => d.name.toLowerCase() === district.toLowerCase());
  const currentLabel = currentObj ? getDistrictLabel(currentObj, language) : district;

  const title =
    language === "mr"
      ? `${currentLabel} जिल्ह्यात अद्याप यादी नाही`
      : language === "hi"
        ? `${currentLabel} ज़िले में अभी कोई सूची नहीं है`
        : `No listings yet in ${currentLabel}`;

  const defaultSub =
    language === "mr"
      ? "तुमची पहिली यादी जोडून सुरुवात करा किंवा खालील जवळच्या जिल्ह्यांमधील माहिती पहा."
      : language === "hi"
        ? "अपनी पहली सूची जोड़ें या नीचे दिए गए नज़दीकी ज़िलों की जानकारी देखें।"
        : "Be the first to add a listing here, or browse listings from nearby districts below.";

  const nearbyHeading =
    language === "mr"
      ? "जवळचे जिल्हे (वेगळा जिल्हा):"
      : language === "hi"
        ? "नज़दीकी ज़िले (अन्य ज़िला):"
        : "Nearby districts (different district):";

  const addLabel =
    addButtonLabel ||
    (language === "mr"
      ? "पहिली यादी जोडा"
      : language === "hi"
        ? "पहली सूची जोड़ें"
        : "Add the first one");

  return (
    <div className="bg-white dark:bg-stone-900 border border-dashed border-stone-300 dark:border-stone-700 rounded-3xl p-6 text-center space-y-4">
      <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
        <MapPin size={24} />
      </div>
      <div className="space-y-1 max-w-md mx-auto">
        <h3 className="text-base font-extrabold text-stone-900 dark:text-stone-100">{title}</h3>
        <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
          {subtitle || defaultSub}
        </p>
      </div>

      {onAddFirst && (
        <button
          type="button"
          onClick={onAddFirst}
          className="min-h-[44px] px-5 rounded-2xl bg-primary text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
        >
          <PlusCircle size={16} />
          <span>{addLabel}</span>
        </button>
      )}

      {nearby.length > 0 && (
        <div className="pt-3 border-t border-stone-200 dark:border-stone-800 space-y-2.5">
          <p className="text-xs font-bold text-stone-600 dark:text-stone-400 flex items-center justify-center gap-1.5">
            <Navigation size={13} />
            <span>{nearbyHeading}</span>
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {nearby.map((n) => (
              <button
                key={n.name}
                type="button"
                onClick={() => onSelectDistrict(n.name)}
                className="min-h-[40px] px-3.5 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <span>{getDistrictLabel(n, language)}</span>
                {typeof n.distanceKm === "number" && (
                  <span className="text-stone-500 dark:text-stone-400 font-semibold">
                    ~{Math.round(n.distanceKm)} km
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

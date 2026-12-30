import React, { useState, useMemo } from "react";
import { MapPin, Navigation, X, AlertCircle, Check } from "lucide-react";
import { Language } from "../translations";
import { AGRICULTURAL_DISTRICTS, lookupMaharashtraArea } from "../data/locations";
import type { UserLocation } from "../hooks/useUserLocation";

interface LocationModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  currentLocation: UserLocation | null;
  onSelectLocation: (loc: UserLocation) => void;
  onClearLocation?: () => void;
}

export function LocationModal({
  isOpen,
  onClose,
  language,
  currentLocation,
  onSelectLocation,
  onClearLocation,
}: LocationModalProps) {
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [district, setDistrict] = useState(currentLocation?.district || "");
  const [taluka, setTaluka] = useState(currentLocation?.sub_district || "");
  const [pincode, setPincode] = useState(currentLocation?.pincode || "");
  const [manualError, setManualError] = useState<string | null>(null);

  const selectedDistrictObj = useMemo(
    () => AGRICULTURAL_DISTRICTS.find((d) => d.name === district),
    [district]
  );

  if (!isOpen) return null;

  const localized = {
    title:
      language === "mr"
        ? "तुमचे ठिकाण निवडा"
        : language === "hi"
          ? "अपना स्थान चुनें"
          : "Set Your Location",
    reason:
      language === "mr"
        ? "तुमच्या परिसरातील अचूक हवामान, पावसाचे इशारे आणि जवळची उत्पादने व यंत्रे (किमी अंतरासह) दाखवण्यासाठी आम्हाला तुमच्या स्थानाची गरज आहे."
        : language === "hi"
          ? "आपके क्षेत्र का सही मौसम, बारिश की चेतावनी और नज़दीकी उत्पाद व मशीनें (किमी दूरी सहित) दिखाने के लिए हमें आपके स्थान की ज़रूरत है।"
          : "We use your location to show accurate local weather, rain alerts, and the nearest farm produce & machines with real distances.",
    privacy:
      language === "mr"
        ? "तुमचे अचूक घर/ठिकाण इतर वापरकर्त्यांना कधीही दाखवले जात नाही."
        : language === "hi"
          ? "आपका सटीक पता कभी भी अन्य उपयोगकर्ताओं को नहीं दिखाया जाता।"
          : "Your exact home address is never shared publicly.",
    useGps:
      language === "mr"
        ? "GPS वापरून परवानगी द्या"
        : language === "hi"
          ? "GPS स्थान की अनुमति दें"
          : "Allow GPS Location",
    locating:
      language === "mr"
        ? "स्थान शोधत आहोत..."
        : language === "hi"
          ? "स्थान खोज रहे हैं..."
          : "Finding location...",
    orManual:
      language === "mr"
        ? "किंवा जिल्हा, तालुका किंवा पिनकोड निवडा"
        : language === "hi"
          ? "या जिला, तहसील या पिनकोड चुनें"
          : "Or choose District, Taluka, or Pincode",
    district:
      language === "mr" ? "जिल्हा" : language === "hi" ? "जिला" : "District",
    taluka:
      language === "mr" ? "तालुका" : language === "hi" ? "तहसील" : "Taluka",
    pincode:
      language === "mr" ? "पिनकोड (ऐच्छिक)" : language === "hi" ? "पिनकोड (वैकल्पिक)" : "Pincode (optional)",
    save:
      language === "mr" ? "स्थान जतन करा" : language === "hi" ? "स्थान सहेजें" : "Save Location",
    clear:
      language === "mr" ? "स्थान काढा" : language === "hi" ? "स्थान हटाएं" : "Clear",
  };

  const handleRequestGps = () => {
    setGpsError(null);
    if (!navigator.geolocation) {
      setGpsError(
        language === "mr"
          ? "या डिव्हाइसवर GPS उपलब्ध नाही. कृपया खाली जिल्हा/तालुका निवडा."
          : language === "hi"
            ? "इस डिवाइस पर GPS उपलब्ध नहीं है। कृपया नीचे जिला/तहसील चुनें।"
            : "GPS is not supported on this browser. Please select a district, taluka, or pincode below."
      );
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        onSelectLocation({
          mode: "gps",
          lat,
          lng,
          label:
            language === "mr"
              ? "सध्याचे GPS स्थान"
              : language === "hi"
                ? "वर्तमान GPS स्थान"
                : "Current GPS Location",
        });
        onClose();
      },
      (err) => {
        setGpsLoading(false);
        setGpsError(
          err.code === 1
            ? language === "mr"
              ? "स्थान परवानगी नाकारली आहे. कृपया खाली तुमचा जिल्हा, तालुका किंवा पिनकोड निवडा."
              : language === "hi"
                ? "स्थान की अनुमति नहीं दी गई। कृपया नीचे अपना जिला, तहसील या पिनकोड चुनें।"
                : "Location permission denied. Please choose your district, taluka, or pincode below."
            : language === "mr"
              ? "GPS सिग्नल मिळाला नाही. कृपया खाली जिल्हा, तालुका किंवा पिनकोड निवडा."
              : language === "hi"
                ? "GPS सिग्नल नहीं मिला। कृपया नीचे जिला, तहसील या पिनकोड चुनें।"
                : "Could not get GPS signal. Please choose your district, taluka, or pincode below."
        );
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
    );
  };

  const handleManualSave = (e: React.FormEvent) => {
    e.preventDefault();
    setManualError(null);
    const resolved = lookupMaharashtraArea({
      district: district || undefined,
      sub_district: taluka || undefined,
      pincode: pincode || undefined,
    });
    if (!resolved) {
      setManualError(
        language === "mr"
          ? "कृपया यादीतून जिल्हा/तालुका निवडा किंवा वैध पिनकोड टाका."
          : language === "hi"
            ? "कृपया सूची से जिला/तहसील चुनें या सही पिनकोड डालें।"
            : "Please select a district/taluka from the list or enter a valid Maharashtra pincode."
      );
      return;
    }
    onSelectLocation({
      mode: "area",
      lat: resolved.lat,
      lng: resolved.lng,
      label: resolved.label,
      district: resolved.district,
      sub_district: resolved.sub_district,
      pincode: resolved.pincode,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full sm:max-w-md bg-white dark:bg-stone-900 rounded-t-3xl sm:rounded-3xl border border-stone-200 dark:border-stone-800 shadow-2xl p-5 pb-safe space-y-4 max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <MapPin size={20} />
            </div>
            <h3 className="text-base font-extrabold text-stone-900 dark:text-stone-100">{localized.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-stone-500 dark:text-stone-400 cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        <div className="rounded-2xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 p-3.5 space-y-1.5">
          <p className="text-xs text-stone-800 dark:text-stone-200 leading-relaxed">{localized.reason}</p>
          <p className="text-xs font-semibold text-blue-700 dark:text-blue-300">{localized.privacy}</p>
        </div>

        <button
          type="button"
          onClick={handleRequestGps}
          disabled={gpsLoading}
          className="w-full min-h-[48px] rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <Navigation size={18} />
          <span>{gpsLoading ? localized.locating : localized.useGps}</span>
        </button>

        {gpsError && (
          <div className="flex items-start gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 p-3 text-xs text-amber-900 dark:text-amber-200">
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <span>{gpsError}</span>
          </div>
        )}

        <div className="relative flex items-center py-1">
          <div className="flex-1 border-t border-stone-200 dark:border-stone-700" />
          <span className="px-3 text-xs font-bold text-stone-500 dark:text-stone-400 text-center">
            {localized.orManual}
          </span>
          <div className="flex-1 border-t border-stone-200 dark:border-stone-700" />
        </div>

        <form onSubmit={handleManualSave} className="space-y-3">
          <div>
            <label className="text-xs font-bold text-stone-700 dark:text-stone-300">{localized.district}</label>
            <select
              value={district}
              onChange={(e) => {
                setDistrict(e.target.value);
                setTaluka("");
              }}
              className="w-full mt-1 min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
            >
              <option value="">-- {localized.district} --</option>
              {AGRICULTURAL_DISTRICTS.map((d) => (
                <option key={d.name} value={d.name}>
                  {language === "mr" ? d.nameMr : language === "hi" ? d.nameHi : d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-bold text-stone-700 dark:text-stone-300">{localized.taluka}</label>
            <select
              value={taluka}
              disabled={!selectedDistrictObj}
              onChange={(e) => {
                const nextTaluka = e.target.value;
                setTaluka(nextTaluka);
                const sub = selectedDistrictObj?.subDistricts.find((s) => s.name === nextTaluka);
                if (sub) setPincode(sub.pincode);
              }}
              className="w-full mt-1 min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs disabled:opacity-50"
            >
              <option value="">-- {localized.taluka} --</option>
              {selectedDistrictObj?.subDistricts.map((s) => (
                <option key={s.name} value={s.name}>
                  {language === "mr" ? s.nameMr : language === "hi" ? s.nameHi : s.name} ({s.pincode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-bold text-stone-700 dark:text-stone-300">{localized.pincode}</label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={pincode}
              onChange={(e) => setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="e.g. 411001, 415501"
              className="w-full mt-1 min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
            />
          </div>

          {manualError && (
            <p className="text-xs font-semibold text-red-600 dark:text-red-400">{manualError}</p>
          )}

          <div className="flex gap-2 pt-1">
            {currentLocation && onClearLocation && (
              <button
                type="button"
                onClick={() => {
                  onClearLocation();
                  onClose();
                }}
                className="min-h-[44px] px-4 rounded-2xl bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200 text-xs font-bold cursor-pointer"
              >
                {localized.clear}
              </button>
            )}
            <button
              type="submit"
              className="flex-1 min-h-[44px] rounded-2xl bg-primary text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Check size={16} />
              <span>{localized.save}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

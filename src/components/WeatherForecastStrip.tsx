import React from "react";
import { Cloud, CloudFog, CloudLightning, CloudRain, Sun, AlertTriangle, MapPin, RefreshCw } from "lucide-react";
import { Language } from "../translations";

interface ForecastDay {
  date: string;
  kind: "clear" | "cloudy" | "rain" | "storm" | "fog";
  conditionEn: string;
  conditionHi: string;
  conditionMr: string;
  tempMax: number;
  tempMin: number;
  rainMm: number;
  rainProbability: number;
}

interface WeatherAlert {
  type: "rain" | "storm";
  date: string;
  messageEn: string;
  messageHi: string;
  messageMr: string;
}

function WeatherIcon({ kind, className = "" }: { kind: string; className?: string }) {
  if (kind === "rain") return <CloudRain size={20} className={className} />;
  if (kind === "storm") return <CloudLightning size={20} className={className} />;
  if (kind === "fog") return <CloudFog size={20} className={className} />;
  if (kind === "cloudy") return <Cloud size={20} className={className} />;
  return <Sun size={20} className={className} />;
}

function formatDayLabel(dateStr: string, language: Language, idx: number): string {
  if (idx === 0) {
    return language === "mr" ? "आज" : language === "hi" ? "आज" : "Today";
  }
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr.slice(5);
  const locale = language === "mr" ? "mr-IN" : language === "hi" ? "hi-IN" : "en-IN";
  return d.toLocaleDateString(locale, { weekday: "short" });
}

export function WeatherForecastStrip({
  weather,
  weatherLoading,
  weatherError,
  language,
  onSetLocation,
  onRetry,
}: {
  weather: any;
  weatherLoading?: boolean;
  weatherError?: string | null;
  language: Language;
  onSetLocation: () => void;
  onRetry: () => void;
}) {
  const title =
    language === "mr"
      ? "५ दिवसांचा हवामान अंदाज"
      : language === "hi"
        ? "5 दिन का मौसम पूर्वानुमान"
        : "5-Day Weather Forecast";

  const alerts: WeatherAlert[] = Array.isArray(weather?.alerts) ? weather.alerts : [];
  const days: ForecastDay[] = Array.isArray(weather?.forecast5Day) ? weather.forecast5Day : [];

  return (
    <section className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-4 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-sm font-extrabold text-stone-900 dark:text-stone-100 truncate">{title}</h2>
          {weather?.locationLabel && (
            <span className="text-xs font-semibold text-stone-600 dark:text-stone-400 truncate">
              · {weather.locationLabel}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {weather?.success && (
            <button
              type="button"
              onClick={onRetry}
              aria-label="Refresh weather"
              className="min-w-[40px] min-h-[40px] rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 flex items-center justify-center cursor-pointer"
            >
              <RefreshCw size={15} className={weatherLoading ? "animate-spin" : ""} />
            </button>
          )}
          <button
            type="button"
            onClick={onSetLocation}
            className="min-h-[40px] px-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <MapPin size={14} />
            <span>
              {weather?.locationLabel
                ? language === "mr"
                  ? "स्थान बदला"
                  : language === "hi"
                    ? "स्थान बदलें"
                    : "Change"
                : language === "mr"
                  ? "ठिकाण निवडा"
                  : language === "hi"
                    ? "स्थान चुनें"
                    : "Set Location"}
            </span>
          </button>
        </div>
      </div>

      {/* Rain / Storm Alerts */}
      {alerts.length > 0 && (
        <div className="space-y-2">
          {alerts.map((al, i) => (
            <div
              key={`${al.date}-${i}`}
              className="flex items-start gap-2.5 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-100 text-xs font-semibold leading-relaxed"
            >
              <AlertTriangle size={17} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>
                {language === "mr" ? al.messageMr : language === "hi" ? al.messageHi : al.messageEn}
              </span>
            </div>
          ))}
        </div>
      )}

      {weatherLoading && days.length === 0 ? (
        <div className="grid grid-cols-5 gap-2 animate-pulse">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-24 rounded-2xl bg-stone-200 dark:bg-stone-800" />
          ))}
        </div>
      ) : weatherError ? (
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-200">
          <span>{weatherError}</span>
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[38px] px-3 rounded-xl bg-red-600 text-white font-bold cursor-pointer"
          >
            {language === "mr" ? "पुन्हा प्रयत्न करा" : language === "hi" ? "पुनः प्रयास करें" : "Retry"}
          </button>
        </div>
      ) : days.length === 0 ? (
        <p className="text-xs text-stone-600 dark:text-stone-400 py-2">
          {language === "mr"
            ? "तुमच्या भागाचा थेट ५ दिवसांचा हवामान अंदाज व पावसाचे इशारे पाहण्यासाठी ठिकाण निवडा."
            : language === "hi"
              ? "अपने क्षेत्र का लाइव 5 दिन का मौसम व बारिश की चेतावनी देखने के लिए स्थान चुनें।"
              : "Choose your location to view the live 5-day weather forecast and rain alerts."}
        </p>
      ) : (
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5">
          {days.map((day, idx) => (
            <div
              key={day.date}
              className={`rounded-2xl p-2 sm:p-3 border flex flex-col items-center text-center gap-1 ${
                day.rainProbability >= 50 || day.kind === "rain" || day.kind === "storm"
                  ? "bg-blue-50 dark:bg-blue-950/35 border-blue-200 dark:border-blue-800"
                  : "bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-700"
              }`}
            >
              <span className="text-xs font-bold text-stone-800 dark:text-stone-200">
                {formatDayLabel(day.date, language, idx)}
              </span>
              <WeatherIcon
                kind={day.kind}
                className={
                  day.kind === "rain" || day.kind === "storm"
                    ? "text-blue-600 dark:text-blue-400"
                    : day.kind === "clear"
                      ? "text-amber-500"
                      : "text-stone-500 dark:text-stone-400"
                }
              />
              <span className="text-xs font-extrabold text-stone-900 dark:text-stone-100 tabular-nums">
                {day.tempMax}° / {day.tempMin}°
              </span>
              <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-300 tabular-nums">
                {day.rainProbability}%
              </span>
              {day.rainMm > 0 && (
                <span className="text-[11px] text-stone-600 dark:text-stone-400 tabular-nums">
                  {day.rainMm} mm
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

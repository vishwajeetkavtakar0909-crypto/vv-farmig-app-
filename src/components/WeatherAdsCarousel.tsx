import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  CloudRain,
  Droplets,
  Wind,
  Sun,
  ChevronLeft,
  ChevronRight,
  Plus,
  X,
  ExternalLink,
  MessageSquare,
  Megaphone,
  Trash2,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { apiFetch } from '../lib/api';
import { cachedGetJson, getCached, invalidateCacheByPrefix } from '../lib/cache';
import { Language, translations } from '../translations';
import { getSafeImageUrl } from '../data/aiPhotoLibrary';
import { normalizeWebsiteUrl, getDisplayHost } from '../lib/url';

export interface ProductAd {
  id: string;
  company_name: string;
  title_en: string;
  title_hi: string;
  title_mr: string;
  description_en: string;
  description_hi: string;
  description_mr: string;
  badge_en: string;
  badge_hi: string;
  badge_mr: string;
  cta_en: string;
  cta_hi: string;
  cta_mr: string;
  img_url: string;
  link_url: string;
  phone: string;
  owner_id?: string;
  category?: string;
  is_demo?: number;
  district?: string;
  taluka?: string;
}

interface WeatherAdsCarouselProps {
  language: Language;
  weather: any;
  weatherLoading?: boolean;
  weatherError?: string | null;
  onSetLocation?: () => void;
  onRetryWeather?: () => void;
  currentUser?: any;
  onRequireAuth?: (reason?: string) => void;
  onNotify?: (msg: string) => void;
  selectedDistrict?: string;
  onOpenOffers?: () => void;
  isActive?: boolean;
}

const AD_DURATION_MS = 4500;
const WEATHER_DURATION_MS = 5500;

export function WeatherAdsCarousel({
  language,
  weather,
  weatherLoading,
  weatherError,
  onSetLocation,
  onRetryWeather,
  currentUser,
  onRequireAuth,
  onNotify,
  selectedDistrict = 'Pune',
  onOpenOffers,
  isActive = true,
}: WeatherAdsCarouselProps) {
  const t = translations[language];
  const [ads, setAds] = useState<ProductAd[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isPageVisible, setIsPageVisible] = useState(
    typeof document === 'undefined' ? true : !document.hidden
  );
  const [showAddModal, setShowAddModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    company_name: '',
    title: '',
    description: '',
    phone: '',
    img_url: '',
    link_url: '',
  });
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const viewedAdsRef = useRef<Set<string>>(new Set());

  const loadAds = (dist: string, force = false) => {
    const qs = new URLSearchParams({
      district: dist || 'Pune',
      includeDemo: 'true',
    });
    const url = `/api/ads?${qs.toString()}`;
    const cached = getCached<ProductAd[]>(url);
    if (cached && Array.isArray(cached.data)) {
      setAds(cached.data);
      setActiveIndex(0);
    }
    cachedGetJson<ProductAd[]>(url, { force })
      .then((data) => {
        if (Array.isArray(data)) {
          setAds(data);
          setActiveIndex((prev) => (prev >= data.length + 1 ? 0 : prev));
        }
      })
      .catch(() => {
        if (!cached) setAds([]);
      });
  };

  useEffect(() => {
    loadAds(selectedDistrict, false);
  }, [selectedDistrict]);

  // Total slides = all ads first, followed by Current Weather as the final slide
  const totalSlides = ads.length + 1;
  const safeIndex = activeIndex >= totalSlides ? 0 : activeIndex;
  const isWeatherSlide = safeIndex === ads.length;
  const currentAd = !isWeatherSlide ? ads[safeIndex] : null;
  const slideDuration = isWeatherSlide ? WEATHER_DURATION_MS : AD_DURATION_MS;

  useEffect(() => {
    const onVisibility = () => setIsPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (!isActive || !isPageVisible) return;
    if (currentAd?.id && !viewedAdsRef.current.has(currentAd.id)) {
      viewedAdsRef.current.add(currentAd.id);
      apiFetch(`/api/ads/${encodeURIComponent(currentAd.id)}/view`, { method: 'POST' }).catch(() => {});
    }
  }, [currentAd?.id, isActive, isPageVisible]);

  useEffect(() => {
    if (!isActive || !isPageVisible || isPaused || showAddModal || totalSlides <= 1) return;
    timerRef.current = setTimeout(() => {
      setActiveIndex((prev) => (prev + 1) % totalSlides);
    }, slideDuration);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [safeIndex, isActive, isPageVisible, isPaused, showAddModal, totalSlides, slideDuration]);

  const goPrev = () => setActiveIndex((prev) => (prev - 1 + totalSlides) % totalSlides);
  const goNext = () => setActiveIndex((prev) => (prev + 1) % totalSlides);

  const handleOpenAddAd = () => {
    if (!currentUser) {
      onRequireAuth?.(
        language === 'mr'
          ? 'जाहिरात जोडण्यासाठी कृपया लॉग इन करा'
          : language === 'hi'
            ? 'विज्ञापन जोड़ने के लिए कृपया साइन इन करें'
            : 'Sign in to add a company product advertisement'
      );
      return;
    }
    setShowAddModal(true);
  };

  const handleCreateAd = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawLink = formData.link_url.trim();
    const normalizedLink = rawLink ? normalizeWebsiteUrl(rawLink) : '';
    if (rawLink && !normalizedLink) {
      onNotify?.(
        language === 'mr'
          ? 'कृपया वैध वेबसाइट पत्ता टाका (उदा. company.com किंवा https://company.com)'
          : language === 'hi'
            ? 'कृपया सही वेबसाइट लिंक दर्ज करें (जैसे company.com या https://company.com)'
            : 'Please enter a valid website URL (e.g. company.com or https://company.com).'
      );
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await apiFetch('/api/ads', {
        method: 'POST',
        body: JSON.stringify({
          company_name: formData.company_name.trim(),
          title_en: formData.title.trim(),
          title_hi: formData.title.trim(),
          title_mr: formData.title.trim(),
          description_en: formData.description.trim(),
          description_hi: formData.description.trim(),
          description_mr: formData.description.trim(),
          phone: formData.phone.trim(),
          img_url: formData.img_url.trim(),
          link_url: normalizedLink,
          district: selectedDistrict || 'Pune',
        }),
      });
      if (res.ok) {
        const created = await res.json();
        invalidateCacheByPrefix('/api/ads');
        setAds((prev) => [created, ...prev]);
        setActiveIndex(0);
        setShowAddModal(false);
        setFormData({ company_name: '', title: '', description: '', phone: '', img_url: '', link_url: '' });
        onNotify?.(
          language === 'mr'
            ? 'जाहिरात यशस्वीरित्या जोडली गेली!'
            : language === 'hi'
              ? 'विज्ञापन सफलतापूर्वक जोड़ दिया गया!'
              : 'Advertisement published!'
        );
      } else {
        const err = await res.json().catch(() => ({}));
        onNotify?.(err.message || 'Unable to add advertisement.');
      }
    } catch {
      onNotify?.('Network error while adding advertisement.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteAd = async (adId: string) => {
    try {
      const res = await apiFetch(`/api/ads/${encodeURIComponent(adId)}`, { method: 'DELETE' });
      if (res.ok) {
        invalidateCacheByPrefix('/api/ads');
        setAds((prev) => prev.filter((a) => a.id !== adId));
        setActiveIndex(0);
        onNotify?.(
          language === 'mr' ? 'जाहिरात काढून टाकली.' : language === 'hi' ? 'विज्ञापन हटाया गया।' : 'Advertisement removed.'
        );
      }
    } catch {
      onNotify?.('Could not remove advertisement.');
    }
  };

  const getLocalized = (ad: ProductAd, field: 'title' | 'description' | 'badge' | 'cta') => {
    const key = `${field}_${language}` as keyof ProductAd;
    const fallbackKey = `${field}_en` as keyof ProductAd;
    return String(ad[key] || ad[fallbackKey] || '');
  };

  const isDemoAd = (ad: ProductAd) =>
    Number(ad.is_demo) === 1 || String(ad.phone || '').startsWith('DEMO');

  const trackAdClick = (adId: string) => {
    apiFetch(`/api/ads/${encodeURIComponent(adId)}/click`, { method: 'POST' }).catch(() => {});
  };

  const handleAdWhatsApp = (ad: ProductAd) => {
    if (isDemoAd(ad)) return;
    trackAdClick(ad.id);
    const cleanPhone = (ad.phone || '').replace(/\D/g, '');
    if (!cleanPhone) return;
    const fullPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const title = getLocalized(ad, 'title');
    const msg =
      language === 'mr'
        ? `नमस्कार ${ad.company_name}, VV Farming वर तुमची जाहिरात "${title}" पाहिली. मला अधिक माहिती हवी आहे.`
        : language === 'hi'
          ? `नमस्ते ${ad.company_name}, मैंने VV Farming पर आपका विज्ञापन "${title}" देखा। कृपया अधिक जानकारी दें।`
          : `Hello ${ad.company_name}, I saw your ad "${title}" on VV Farming. Please share more details.`;
    window.open(`https://wa.me/${fullPhone}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const safeAdUrl = currentAd ? normalizeWebsiteUrl(currentAd.link_url) : '';
  const adHost = getDisplayHost(safeAdUrl);

  const weatherConditionText = weather?.success
    ? language === 'mr'
      ? weather.conditionMr || weather.condition
      : language === 'hi'
        ? weather.conditionHi || weather.condition
        : weather.conditionEn || weather.condition
    : '';

  return (
    <>
      <div
        className="relative rounded-3xl overflow-hidden shadow-xl shadow-green-900/10 min-h-[250px] sm:min-h-[270px] bg-stone-900"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onTouchStart={() => setIsPaused(true)}
        onTouchEnd={() => setIsPaused(false)}
      >
        <AnimatePresence mode="wait">
          {!isWeatherSlide && currentAd ? (
            <motion.div
              key={`ad-${currentAd.id}`}
              initial={{ opacity: 0, x: 28 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -28 }}
              transition={{ duration: 0.34, ease: [0.32, 0.72, 0, 1] }}
              className="relative min-h-[250px] sm:min-h-[270px] flex flex-col justify-between p-5 sm:p-7 text-white"
            >
              {/* Background photo with dark scrim for guaranteed readability */}
              <img
                src={getSafeImageUrl(currentAd.img_url, 'crop', currentAd.company_name)}
                alt={getLocalized(currentAd, 'title')}
                width={640}
                height={360}
                loading="lazy"
                decoding="async"
                className="absolute inset-0 w-full h-full object-cover"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = getSafeImageUrl(undefined, 'crop');
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-r from-stone-950/90 via-stone-950/70 to-emerald-950/50" />

              {/* Top Row: Badge + Company + Add Ad button */}
              <div className="relative z-10 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 min-w-0 flex-wrap">
                  <span className="px-2.5 py-1 rounded-full bg-orange-500 text-white text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1 shadow-sm shrink-0">
                    <Megaphone size={11} />
                    {language === 'mr' ? 'जाहिरात' : language === 'hi' ? 'विज्ञापन' : 'Advertisement'}
                  </span>
                  {isDemoAd(currentAd) && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-300 text-stone-950 text-[10px] font-extrabold uppercase shrink-0">
                      Demo Ad
                    </span>
                  )}
                  <span className="text-xs font-bold text-amber-200 truncate">
                    {currentAd.company_name}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {onOpenOffers && (
                    <button
                      type="button"
                      onClick={onOpenOffers}
                      className="min-h-[34px] px-3 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 text-white text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <span>{language === 'mr' ? 'सर्व ऑफर्स' : language === 'hi' ? 'सभी ऑफ़र' : 'Offers'}</span>
                    </button>
                  )}
                  {currentUser && !isDemoAd(currentAd) && currentAd.owner_id === currentUser.id && (
                    <button
                      type="button"
                      onClick={() => handleDeleteAd(currentAd.id)}
                      aria-label="Delete advertisement"
                      className="min-h-[34px] min-w-[34px] rounded-full bg-black/40 hover:bg-red-600 text-white flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleOpenAddAd}
                    className="min-h-[34px] px-3 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 text-white text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Plus size={13} />
                    <span>{t.addAd}</span>
                  </button>
                </div>
              </div>

              {/* Main Ad Content — clickable when a website URL is configured */}
              <div className="relative z-10 max-w-xl my-4 space-y-2">
                {safeAdUrl ? (
                  <a
                    href={safeAdUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackAdClick(currentAd.id)}
                    className="block group focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 rounded-lg"
                  >
                    <h3 className="text-xl sm:text-3xl font-black leading-tight tracking-tight drop-shadow-sm group-hover:underline decoration-amber-300 underline-offset-4">
                      {getLocalized(currentAd, 'title')}
                    </h3>
                    {getLocalized(currentAd, 'description') && (
                      <p className="text-xs sm:text-sm text-stone-200 leading-relaxed line-clamp-2 mt-1.5">
                        {getLocalized(currentAd, 'description')}
                      </p>
                    )}
                  </a>
                ) : (
                  <>
                    <h3 className="text-xl sm:text-3xl font-black leading-tight tracking-tight drop-shadow-sm">
                      {getLocalized(currentAd, 'title')}
                    </h3>
                    {getLocalized(currentAd, 'description') && (
                      <p className="text-xs sm:text-sm text-stone-200 leading-relaxed line-clamp-2">
                        {getLocalized(currentAd, 'description')}
                      </p>
                    )}
                  </>
                )}
              </div>

              {/* Bottom Action Bar */}
              <div className="relative z-10 flex items-center justify-between gap-3 flex-wrap pb-4">
                <div className="flex items-center gap-2 flex-wrap">
                  {safeAdUrl && (
                    <a
                      href={safeAdUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => trackAdClick(currentAd.id)}
                      className="min-h-[40px] px-4 rounded-2xl bg-orange-500 hover:bg-orange-400 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-lg transition-colors"
                    >
                      <ExternalLink size={14} />
                      <span>
                        {language === 'mr'
                          ? `वेबसाइट पहा${adHost ? ` (${adHost})` : ''}`
                          : language === 'hi'
                            ? `वेबसाइट खोलें${adHost ? ` (${adHost})` : ''}`
                            : `${t.visitSite}${adHost ? ` (${adHost})` : ''}`}
                      </span>
                    </a>
                  )}
                  {isDemoAd(currentAd) ? (
                    <button
                      type="button"
                      disabled
                      className="min-h-[40px] px-4 rounded-2xl bg-stone-700/80 text-stone-200 text-xs font-bold flex items-center gap-1.5 opacity-80 cursor-not-allowed"
                    >
                      <MessageSquare size={14} />
                      <span>{language === 'mr' ? 'डेमो (संपर्क बंद)' : language === 'hi' ? 'डेमो (संपर्क बंद)' : 'Demo (Contact disabled)'}</span>
                    </button>
                  ) : currentAd.phone ? (
                    <button
                      type="button"
                      onClick={() => handleAdWhatsApp(currentAd)}
                      className="min-h-[40px] px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-lg transition-transform active:scale-95 cursor-pointer"
                    >
                      <MessageSquare size={14} />
                      <span>{getLocalized(currentAd, 'cta')}</span>
                    </button>
                  ) : null}
                </div>

                <span className="text-[11px] font-bold text-white/75">
                  {safeIndex + 1} / {totalSlides}
                </span>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="weather-slide"
              initial={{ opacity: 0, x: 28 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -28 }}
              transition={{ duration: 0.34, ease: [0.32, 0.72, 0, 1] }}
              className="relative min-h-[250px] sm:min-h-[270px] bg-gradient-to-br from-emerald-600 via-green-600 to-teal-700 p-5 sm:p-7 text-white flex flex-col justify-between overflow-hidden"
            >
              <div className="relative z-10 flex justify-between items-start gap-2">
                <div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 border border-white/25 text-[10px] font-extrabold uppercase tracking-wider mb-2">
                    <Sun size={12} className="text-amber-200" />
                    {t.currentWeather}
                  </span>
                  {weatherLoading ? (
                    <div className="text-sm font-bold text-green-100 mt-2">
                      {language === 'mr' ? 'थेट हवामान लोड होत आहे...' : language === 'hi' ? 'लाइव मौसम लोड हो रहा है...' : 'Loading live weather...'}
                    </div>
                  ) : weather?.success ? (
                    <>
                      <h3 className="text-4xl sm:text-5xl font-black tracking-tight leading-none">
                        {weather.temp}°C
                      </h3>
                      <p className="text-green-100 font-semibold text-sm mt-1">{weatherConditionText}</p>
                    </>
                  ) : weatherError ? (
                    <div className="mt-1 space-y-2">
                      <p className="text-sm font-bold text-amber-100">{weatherError}</p>
                      {onRetryWeather && (
                        <button
                          type="button"
                          onClick={onRetryWeather}
                          className="min-h-[38px] px-3.5 rounded-xl bg-white/20 text-white text-xs font-bold cursor-pointer"
                        >
                          {language === 'mr' ? 'पुन्हा प्रयत्न करा' : language === 'hi' ? 'पुनः प्रयास करें' : 'Retry'}
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="mt-1 space-y-2">
                      <p className="text-base sm:text-lg font-extrabold leading-snug">
                        {language === 'mr'
                          ? 'अचूक हवामानासाठी तुमचे ठिकाण निवडा'
                          : language === 'hi'
                            ? 'सही मौसम के लिए अपना स्थान चुनें'
                            : 'Set your location for live local weather'}
                      </p>
                      {onSetLocation && (
                        <button
                          type="button"
                          onClick={onSetLocation}
                          className="min-h-[40px] px-4 rounded-xl bg-white text-emerald-800 text-xs font-extrabold cursor-pointer"
                        >
                          {language === 'mr' ? 'ठिकाण निवडा' : language === 'hi' ? 'स्थान चुनें' : 'Set Location'}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-col items-end gap-2">
                  <button
                    type="button"
                    onClick={handleOpenAddAd}
                    className="min-h-[34px] px-3 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Plus size={13} />
                    <span>{t.addAd}</span>
                  </button>
                  {weather?.locationLabel && (
                    <button
                      type="button"
                      onClick={onSetLocation}
                      className="text-right cursor-pointer"
                    >
                      <p className="text-green-100 text-xs sm:text-sm font-bold underline decoration-white/40 underline-offset-2">
                        {weather.locationLabel}
                      </p>
                      <p className="text-[11px] opacity-85">
                        {language === 'mr' ? 'बदला' : language === 'hi' ? 'बदलें' : 'Change'}
                      </p>
                    </button>
                  )}
                </div>
              </div>

              {weather?.success && (
                <div className="relative z-10 grid grid-cols-3 gap-2.5 sm:gap-3 mt-5 pb-4">
                  <div className="bg-white/15 backdrop-blur-md rounded-2xl p-2.5 sm:p-3 flex flex-col items-center border border-white/20">
                    <CloudRain size={18} className="mb-1 opacity-90" />
                    <span className="text-[10px] uppercase font-bold text-green-100 opacity-85">{t.rain}</span>
                    <span className="font-extrabold text-xs sm:text-sm">{weather.rainProbability}</span>
                  </div>
                  <div className="bg-white/15 backdrop-blur-md rounded-2xl p-2.5 sm:p-3 flex flex-col items-center border border-white/20">
                    <Droplets size={18} className="mb-1 opacity-90" />
                    <span className="text-[10px] uppercase font-bold text-green-100 opacity-85">{t.humidity}</span>
                    <span className="font-extrabold text-xs sm:text-sm">{weather.humidity}</span>
                  </div>
                  <div className="bg-white/15 backdrop-blur-md rounded-2xl p-2.5 sm:p-3 flex flex-col items-center border border-white/20">
                    <Wind size={18} className="mb-1 opacity-90" />
                    <span className="text-[10px] uppercase font-bold text-green-100 opacity-85">{t.wind}</span>
                    <span className="font-extrabold text-xs sm:text-sm">{weather.windSpeed}</span>
                  </div>
                </div>
              )}

              <div className="absolute -right-10 -top-10 w-48 h-48 bg-white/10 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute -left-10 -bottom-10 w-48 h-48 bg-teal-400/20 rounded-full blur-3xl pointer-events-none" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Carousel Navigation Arrows */}
        {totalSlides > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous slide"
              className="hidden sm:flex absolute left-2.5 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/30 hover:bg-black/55 text-white items-center justify-center backdrop-blur-sm transition-colors cursor-pointer"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next slide"
              className="hidden sm:flex absolute right-2.5 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/30 hover:bg-black/55 text-white items-center justify-center backdrop-blur-sm transition-colors cursor-pointer"
            >
              <ChevronRight size={18} />
            </button>
          </>
        )}

        {/* Pagination Dots (Ads + Weather icon dot at end) */}
        <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/35 backdrop-blur-sm">
          {ads.map((ad, idx) => (
            <button
              key={ad.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`Slide ${idx + 1}: ${ad.company_name}`}
              className={cn(
                'h-2 rounded-full transition-all cursor-pointer',
                safeIndex === idx ? 'w-6 bg-orange-400' : 'w-2 bg-white/50 hover:bg-white/80'
              )}
            />
          ))}
          <button
            type="button"
            onClick={() => setActiveIndex(ads.length)}
            aria-label={t.currentWeather}
            title={t.currentWeather}
            className={cn(
              'h-4 px-1.5 rounded-full flex items-center gap-0.5 text-[9px] font-bold transition-all cursor-pointer',
              isWeatherSlide
                ? 'bg-emerald-400 text-stone-950'
                : 'bg-white/30 text-white hover:bg-white/50'
            )}
          >
            <Sun size={10} />
          </button>
        </div>

        {/* Auto-advance progress bar */}
        {!isPaused && totalSlides > 1 && (
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-black/20 z-20">
            <motion.div
              key={`prog-${safeIndex}-${ads.length}`}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: slideDuration / 1000, ease: 'linear' }}
              style={{ transformOrigin: 'left' }}
              className={cn(
                'h-full w-full',
                isWeatherSlide ? 'bg-emerald-300' : 'bg-orange-400'
              )}
            />
          </div>
        )}
      </div>

      {/* Add Company Product Advertisement Modal */}
      <AnimatePresence>
        {showAddModal && (
          <div
            className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center sm:p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowAddModal(false)}
              className="absolute inset-0 bg-black/55 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, y: 40, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 40, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              className="relative z-10 w-full sm:max-w-lg bg-white dark:bg-stone-900 rounded-t-[28px] sm:rounded-3xl border border-stone-200 dark:border-stone-800 shadow-2xl p-6 max-h-[90dvh] overflow-y-auto pb-safe"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <Megaphone size={20} className="text-orange-500" />
                  <span>{t.addCompanyAd}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleCreateAd} className="space-y-3.5">
                <div>
                  <label className="text-[11px] font-bold text-stone-500 dark:text-stone-400 uppercase">{t.companyName} *</label>
                  <input
                    required
                    type="text"
                    value={formData.company_name}
                    onChange={(e) => setFormData((p) => ({ ...p, company_name: e.target.value }))}
                    placeholder="e.g. Sahyadri Agro Tech"
                    className="w-full mt-1 min-h-[46px] bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-2xl px-4 text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-stone-500 dark:text-stone-400 uppercase">{t.adTitle} *</label>
                  <input
                    required
                    type="text"
                    value={formData.title}
                    onChange={(e) => setFormData((p) => ({ ...p, title: e.target.value }))}
                    placeholder="e.g. 20% Off Organic Fertilizer"
                    className="w-full mt-1 min-h-[46px] bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-2xl px-4 text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-stone-500 dark:text-stone-400 uppercase">{t.adDescLabel}</label>
                  <textarea
                    rows={2}
                    value={formData.description}
                    onChange={(e) => setFormData((p) => ({ ...p, description: e.target.value }))}
                    className="w-full mt-1 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-2xl px-4 py-2.5 text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:border-orange-500"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-stone-500 dark:text-stone-400 uppercase">{t.adPhone}</label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      value={formData.phone}
                      onChange={(e) => setFormData((p) => ({ ...p, phone: e.target.value.replace(/\D/g, '').slice(0, 12) }))}
                      placeholder="9876543210"
                      className="w-full mt-1 min-h-[44px] bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-2xl px-4 text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:border-orange-500"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-stone-500 dark:text-stone-400 uppercase">{t.adLinkUrl}</label>
                    <input
                      type="text"
                      inputMode="url"
                      value={formData.link_url}
                      onChange={(e) => setFormData((p) => ({ ...p, link_url: e.target.value }))}
                      placeholder="company.com or https://company.com"
                      className="w-full mt-1 min-h-[44px] bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-2xl px-4 text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:border-orange-500"
                    />
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1">
                      {language === 'mr'
                        ? 'जाहिरातीवर क्लिक केल्यावर ही वेबसाइट उघडेल.'
                        : language === 'hi'
                          ? 'विज्ञापन पर क्लिक करने पर यही वेबसाइट खुलेगी।'
                          : 'Clicking the ad will open this website in a new tab.'}
                    </p>
                  </div>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-stone-500 dark:text-stone-400 uppercase">{t.adImageUrl}</label>
                  <input
                    type="url"
                    value={formData.img_url}
                    onChange={(e) => setFormData((p) => ({ ...p, img_url: e.target.value }))}
                    placeholder="https://images.unsplash.com/..."
                    className="w-full mt-1 min-h-[44px] bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-2xl px-4 text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:border-orange-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[48px] bg-gradient-to-r from-orange-500 to-amber-600 text-white rounded-2xl font-extrabold text-sm shadow-lg disabled:opacity-50 active:scale-[0.98] transition-transform cursor-pointer mt-2"
                >
                  {isSubmitting ? '...' : t.publishAd}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}

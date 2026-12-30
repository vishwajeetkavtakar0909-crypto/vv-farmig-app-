import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  MapPin,
  Droplets,
  Sprout,
  Calendar,
  Tractor,
  PhoneOff,
  MessageSquareOff,
  X,
  IndianRupee,
  Layers,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { cn } from '../lib/utils';
import { Language, translations } from '../translations';

export interface DemoFarmer {
  id: string;
  is_demo: 1;
  is_verified: 0;
  name: string;
  phone: string;
  village: string;
  taluka: string;
  taluka_mr: string;
  taluka_hi: string;
  district: string;
  pincode: string;
  farm_size_acres: number;
  soil_type: string;
  water_source: string;
  irrigation_method: string;
  crops: string[];
  season: string;
  sowing_date: string;
  expected_harvest: string;
  expenses_inr: number;
  expense_breakdown: string;
  machines_owned: string[];
}

interface TalukaOption {
  taluka: string;
  taluka_mr: string;
  taluka_hi: string;
}

const SEASON_LABELS: Record<string, Record<Language, string>> = {
  Kharif: { en: 'Kharif', hi: 'खरीफ', mr: 'खरीप' },
  Rabi: { en: 'Rabi', hi: 'रबी', mr: 'रब्बी' },
  Zaid: { en: 'Zaid', hi: 'जायद', mr: 'उन्हाळी (झायद)' },
  Perennial: { en: 'Perennial', hi: 'वार्षिक', mr: 'बारमाही' },
};

export function DemoFarmersView({ language }: { language: Language }) {
  const t = translations[language];
  const [farmers, setFarmers] = useState<DemoFarmer[]>([]);
  const [talukas, setTalukas] = useState<TalukaOption[]>([]);
  const [talukaFilter, setTalukaFilter] = useState('All');
  const [seasonFilter, setSeasonFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<DemoFarmer | null>(null);

  const fetchDemoFarmers = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch('/api/demo-farmers');
      if (!res.ok) throw new Error('Failed to load demo farmers');
      const data = await res.json();
      setFarmers(Array.isArray(data?.farmers) ? data.farmers : []);
      setTalukas(Array.isArray(data?.talukas) ? data.talukas : []);
    } catch {
      setError(
        language === 'mr'
          ? 'डेमो शेतकरी यादी लोड करता आली नाही.'
          : language === 'hi'
            ? 'डेमो किसान सूची लोड नहीं हो सकी।'
            : 'Could not load demo farmers.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDemoFarmers();
  }, []);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return farmers.filter((f) => {
      if (talukaFilter !== 'All' && f.taluka !== talukaFilter) return false;
      if (seasonFilter !== 'All' && f.season !== seasonFilter) return false;
      if (!q) return true;
      const haystack = [
        f.name,
        f.village,
        f.taluka,
        f.taluka_mr,
        f.taluka_hi,
        f.soil_type,
        f.water_source,
        f.irrigation_method,
        f.season,
        ...f.crops,
        ...f.machines_owned,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [farmers, talukaFilter, seasonFilter, searchQuery]);

  const totalAcres = useMemo(
    () => filtered.reduce((acc, f) => acc + (Number(f.farm_size_acres) || 0), 0),
    [filtered]
  );

  const displayTaluka = (f: { taluka: string; taluka_mr: string; taluka_hi: string }) =>
    language === 'mr' ? f.taluka_mr : language === 'hi' ? f.taluka_hi : f.taluka;

  const displaySeason = (season: string) =>
    SEASON_LABELS[season]?.[language] || season;

  return (
    <div className="space-y-6 pb-8">
      {/* Header & DEMO notice */}
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700 text-[11px] font-extrabold tracking-wide">
                {t.demoLabel}
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-stone-900 dark:text-stone-100">
                {t.demoFarmers}
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300">
              {t.demoFarmersSubtitle}
            </p>
            <p className="text-xs text-amber-700 dark:text-amber-300 flex items-center gap-1.5 pt-0.5">
              <AlertCircle size={14} className="shrink-0" />
              <span>{t.demoFakePhoneNote}</span>
            </p>
          </div>

          {/* Summary KPI strip */}
          <div className="grid grid-cols-3 gap-3 sm:gap-5 pt-3 sm:pt-0 border-t sm:border-t-0 border-stone-200 dark:border-stone-800 shrink-0">
            <div>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 font-medium">{t.totalFarms}</p>
              <p className="text-lg sm:text-xl font-extrabold text-stone-900 dark:text-stone-100 tabular-nums">
                {filtered.length}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 font-medium">{t.talukasCovered}</p>
              <p className="text-lg sm:text-xl font-extrabold text-stone-900 dark:text-stone-100 tabular-nums">
                {talukas.length}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 font-medium">{t.totalAcres}</p>
              <p className="text-lg sm:text-xl font-extrabold text-stone-900 dark:text-stone-100 tabular-nums">
                {totalAcres.toFixed(1)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-4 shadow-sm space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative md:col-span-2">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400 dark:text-stone-500"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchDemoPlaceholder}
              className="w-full min-h-[44px] pl-10 pr-4 rounded-2xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:outline-none focus:border-primary"
            />
          </div>

          <select
            value={talukaFilter}
            onChange={(e) => setTalukaFilter(e.target.value)}
            aria-label={t.talukaLabel}
            className="w-full min-h-[44px] px-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-sm font-semibold text-stone-900 dark:text-stone-100 focus:outline-none focus:border-primary"
          >
            <option value="All">{t.allTalukas}</option>
            {talukas.map((tk) => (
              <option key={tk.taluka} value={tk.taluka}>
                {displayTaluka(tk)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {['All', 'Kharif', 'Rabi', 'Zaid', 'Perennial'].map((season) => (
            <button
              key={season}
              type="button"
              onClick={() => setSeasonFilter(season)}
              className={cn(
                'min-h-[38px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer',
                seasonFilter === season
                  ? 'bg-primary text-white shadow-sm'
                  : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-700'
              )}
            >
              {season === 'All' ? t.allSeasons : displaySeason(season)}
            </button>
          ))}
        </div>
      </div>

      {/* Loading / Error / Empty / Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-64 rounded-3xl bg-stone-200/70 dark:bg-stone-800/70 animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <div className="bg-white dark:bg-stone-900 border border-red-200 dark:border-red-900/60 rounded-3xl p-8 text-center space-y-3">
          <AlertCircle className="mx-auto text-red-500" size={28} />
          <p className="text-sm font-semibold text-stone-800 dark:text-stone-100">{error}</p>
          <button
            type="button"
            onClick={fetchDemoFarmers}
            className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-primary text-white text-sm font-bold cursor-pointer"
          >
            <RefreshCw size={15} /> {t.retry}
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-10 text-center space-y-2">
          <Sprout className="mx-auto text-stone-400" size={28} />
          <p className="text-sm font-bold text-stone-800 dark:text-stone-100">{t.noDemoFound}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((farmer) => (
            <div
              key={farmer.id}
              className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 shadow-sm flex flex-col justify-between gap-4 hover:border-amber-400/70 dark:hover:border-amber-600/70 transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="inline-flex items-center px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-[10px] font-extrabold tracking-wide border border-amber-300 dark:border-amber-700">
                        {t.demoLabel}
                      </span>
                      <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400 truncate">
                        {displaySeason(farmer.season)}
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold text-stone-900 dark:text-stone-100 truncate">
                      {farmer.name}
                    </h3>
                    <p className="text-xs text-stone-600 dark:text-stone-300 flex items-center gap-1 mt-0.5">
                      <MapPin size={13} className="text-orange-500 shrink-0" />
                      <span className="truncate">
                        {farmer.village} · {displayTaluka(farmer)} · {farmer.pincode}
                      </span>
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-extrabold text-primary dark:text-emerald-400 tabular-nums">
                      {farmer.farm_size_acres} {t.acresUnit}
                    </p>
                    <p className="text-[11px] font-semibold text-stone-500 dark:text-stone-400 tabular-nums">
                      ₹{Number(farmer.expenses_inr).toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>

                <div className="text-xs text-stone-700 dark:text-stone-200 space-y-1.5 pt-2 border-t border-stone-100 dark:border-stone-800">
                  <p className="line-clamp-1">
                    <span className="font-bold text-stone-500 dark:text-stone-400">{t.cropsLabel}:</span>{' '}
                    {farmer.crops.join(', ')}
                  </p>
                  <p className="line-clamp-1">
                    <span className="font-bold text-stone-500 dark:text-stone-400">{t.soilType}:</span>{' '}
                    {farmer.soil_type}
                  </p>
                  <p className="line-clamp-1">
                    <span className="font-bold text-stone-500 dark:text-stone-400">{t.irrigationMethod}:</span>{' '}
                    {farmer.irrigation_method}
                  </p>
                  <p className="line-clamp-1 tabular-nums text-stone-600 dark:text-stone-300">
                    <span className="font-bold text-stone-500 dark:text-stone-400">{t.sowingDate}:</span>{' '}
                    {farmer.sowing_date} → {farmer.expected_harvest}
                  </p>
                  <p className="line-clamp-1 text-stone-600 dark:text-stone-300">
                    <span className="font-bold text-stone-500 dark:text-stone-400">{t.machinesOwned}:</span>{' '}
                    {farmer.machines_owned.join(', ')}
                  </p>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-stone-100 dark:border-stone-800">
                <p className="text-[11px] font-mono text-stone-500 dark:text-stone-400">
                  {farmer.phone}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled
                    title={t.demoContactDisabled}
                    className="min-h-[40px] rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-400 dark:text-stone-500 text-[11px] font-bold flex items-center justify-center gap-1 opacity-60 cursor-not-allowed"
                  >
                    <PhoneOff size={13} /> {t.call}
                  </button>
                  <button
                    type="button"
                    disabled
                    title={t.demoContactDisabled}
                    className="min-h-[40px] rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-400 dark:text-stone-500 text-[11px] font-bold flex items-center justify-center gap-1 opacity-60 cursor-not-allowed"
                  >
                    <MessageSquareOff size={13} /> WA
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelected(farmer)}
                    className="min-h-[40px] rounded-xl bg-primary/10 dark:bg-emerald-950/60 text-primary dark:text-emerald-300 hover:bg-primary hover:text-white dark:hover:bg-emerald-700 text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    {t.viewProfile}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detail Sheet */}
      <AnimatePresence>
        {selected && (
          <div
            className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={selected.name}
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelected(null)}
              className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, y: 60 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 60 }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              className="relative z-10 w-full sm:max-w-lg bg-white dark:bg-stone-900 rounded-t-[28px] sm:rounded-3xl border border-stone-200 dark:border-stone-800 shadow-2xl max-h-[90dvh] overflow-y-auto p-5 sm:p-6 pb-safe space-y-4"
            >
              <div className="sm:hidden w-10 h-1 bg-stone-300 dark:bg-stone-700 rounded-full mx-auto" />

              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700 text-[10px] font-extrabold">
                      {t.demoLabel}
                    </span>
                    <span className="text-[11px] text-stone-500 dark:text-stone-400">
                      {t.demoNoVerifiedBadge}
                    </span>
                  </div>
                  <h3 className="text-xl font-extrabold text-stone-900 dark:text-stone-100">
                    {selected.name}
                  </h3>
                  <p className="text-xs text-stone-600 dark:text-stone-300 flex items-center gap-1">
                    <MapPin size={13} className="text-orange-500" />
                    {selected.village}, {displayTaluka(selected)}, Pune · {selected.pincode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 rounded-full flex items-center justify-center text-stone-500 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-2xl bg-stone-50 dark:bg-stone-800">
                  <p className="text-stone-500 dark:text-stone-400 font-medium">{t.farmSizeAcres}</p>
                  <p className="font-extrabold text-stone-900 dark:text-stone-100 tabular-nums mt-0.5">
                    {selected.farm_size_acres} {t.acresUnit}
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-stone-50 dark:bg-stone-800">
                  <p className="text-stone-500 dark:text-stone-400 font-medium">{t.seasonLabel}</p>
                  <p className="font-extrabold text-stone-900 dark:text-stone-100 mt-0.5">
                    {displaySeason(selected.season)}
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-stone-50 dark:bg-stone-800">
                  <p className="text-stone-500 dark:text-stone-400 font-medium flex items-center gap-1">
                    <Layers size={12} /> {t.soilType}
                  </p>
                  <p className="font-bold text-stone-900 dark:text-stone-100 mt-0.5">
                    {selected.soil_type}
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-stone-50 dark:bg-stone-800">
                  <p className="text-stone-500 dark:text-stone-400 font-medium flex items-center gap-1">
                    <Droplets size={12} /> {t.waterSource}
                  </p>
                  <p className="font-bold text-stone-900 dark:text-stone-100 mt-0.5">
                    {selected.water_source}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 text-xs text-stone-700 dark:text-stone-200 border-t border-stone-100 dark:border-stone-800 pt-3">
                <p>
                  <span className="font-bold text-stone-500 dark:text-stone-400">{t.irrigationMethod}:</span>{' '}
                  {selected.irrigation_method}
                </p>
                <p>
                  <span className="font-bold text-stone-500 dark:text-stone-400">{t.cropsLabel}:</span>{' '}
                  {selected.crops.join(' · ')}
                </p>
                <p className="flex items-center gap-1.5 tabular-nums">
                  <Calendar size={13} className="text-primary dark:text-emerald-400 shrink-0" />
                  <span>
                    <strong className="text-stone-500 dark:text-stone-400">{t.sowingDate}:</strong> {selected.sowing_date}{' '}
                    · <strong className="text-stone-500 dark:text-stone-400">{t.expectedHarvest}:</strong> {selected.expected_harvest}
                  </span>
                </p>
                <p className="flex items-start gap-1.5 tabular-nums">
                  <IndianRupee size={13} className="text-orange-500 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-stone-900 dark:text-stone-100">
                      ₹{Number(selected.expenses_inr).toLocaleString('en-IN')}
                    </strong>{' '}
                    — {selected.expense_breakdown}
                  </span>
                </p>
                <p className="flex items-start gap-1.5">
                  <Tractor size={13} className="text-primary dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-stone-500 dark:text-stone-400">{t.machinesOwned}:</strong>{' '}
                    {selected.machines_owned.join(' · ')}
                  </span>
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 space-y-2.5">
                <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                  {selected.phone} — {t.demoContactDisabled}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled
                    className="min-h-[44px] rounded-xl bg-stone-200 dark:bg-stone-800 text-stone-500 dark:text-stone-400 text-xs font-bold flex items-center justify-center gap-1.5 opacity-70 cursor-not-allowed"
                  >
                    <PhoneOff size={15} /> {t.call}
                  </button>
                  <button
                    type="button"
                    disabled
                    className="min-h-[44px] rounded-xl bg-stone-200 dark:bg-stone-800 text-stone-500 dark:text-stone-400 text-xs font-bold flex items-center justify-center gap-1.5 opacity-70 cursor-not-allowed"
                  >
                    <MessageSquareOff size={15} /> WhatsApp
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

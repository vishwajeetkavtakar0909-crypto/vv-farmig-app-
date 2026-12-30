import React, { useState, useEffect, Suspense, lazy } from "react";
import {
  LayoutDashboard,
  Sprout,
  Truck,
  Users,
  Handshake,
  Bot,
  UserCircle,
  Search,
  X,
  ShoppingBag,
  BookOpen,
  Sun,
  Moon,
  Laptop,
  ChevronRight,
  MapPin,
  TrendingUp,
  Tag,
  ShieldCheck,
} from "lucide-react";
import { MotionConfig } from "motion/react";
import { cn } from "./lib/utils";
import { Language, translations } from "./translations";
import { AppGuideModal } from "./components/AppGuideModal";
import { AuthSheet } from "./components/AuthSheet";
import { ErrorBoundary, getInitials } from "./components/ErrorBoundary";
import { OfflineIndicator } from "./components/OfflineIndicator";
import { ScreenSkeleton } from "./components/ScreenSkeleton";
import { LocationModal } from "./components/LocationModal";
import { useUserLocation } from "./hooks/useUserLocation";
import { useDistricts } from "./hooks/useDistricts";
import { DEFAULT_DISTRICT, findDistrictByName, getDistrictLabel } from "./data/locations";
import { createWelcomeMessage, type AIChatMessage } from "./lib/chatWelcome";
import { apiFetch, setAuthToken, clearAuthToken } from "./lib/api";
import { cachedGetJson, clearApiCache, clearServiceWorkerApiCaches, getCached } from "./lib/cache";
import { useDebounce } from "./hooks/useDebounce";
import { notifyUser } from "./lib/contact";
import type { AppTab } from "./screens/DashboardScreen";

const DashboardScreen = lazy(() => import("./screens/DashboardScreen"));
const FarmManagementScreen = lazy(() => import("./screens/FarmManagementScreen"));
const MachinesScreen = lazy(() => import("./screens/MachinesScreen"));
const MarketplaceScreen = lazy(() => import("./screens/MarketplaceScreen"));
const HelpersScreen = lazy(() => import("./screens/HelpersScreen"));
const PartnershipsScreen = lazy(() => import("./screens/PartnershipsScreen"));
const AIChatScreen = lazy(() => import("./screens/AIChatScreen"));
const ProfileScreen = lazy(() => import("./screens/ProfileScreen"));
const MarketRatesScreen = lazy(() => import("./screens/MarketRatesScreen"));
const OffersScreen = lazy(() => import("./screens/OffersScreen"));
const AdminScreen = lazy(() => import("./screens/AdminScreen"));
const DemoFarmersView = lazy(() =>
  import("./components/DemoFarmersView").then((m) => ({ default: m.DemoFarmersView }))
);

export default function App() {
  const [activeTab, setActiveTabState] = useState<AppTab>("dashboard");
  const [visitedTabs, setVisitedTabs] = useState<Set<AppTab>>(() => new Set<AppTab>(["dashboard"]));
  const setActiveTab = React.useCallback((tab: AppTab) => {
    setVisitedTabs((prev) => {
      if (prev.has(tab)) return prev;
      const next = new Set(prev);
      next.add(tab);
      return next;
    });
    setActiveTabState(tab);
  }, []);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [demoMode, setDemoMode] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");
  const debouncedGlobalSearch = useDebounce(globalSearch, 300);
  const [language, setLanguage] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem("vv_language");
      if (saved === "en" || saved === "hi" || saved === "mr") return saved;
    } catch {}
    return "mr";
  });
  const [theme, setTheme] = useState<"light" | "dark" | "system">(() => {
    try {
      return (localStorage.getItem("farmlink_theme") as "light" | "dark" | "system") || "system";
    } catch {
      return "system";
    }
  });
  const { location: userLocation, setLocation: setUserLocation, clearLocation } = useUserLocation();
  const { districts, counts: districtCounts, refresh: refreshDistricts } = useDistricts();
  const [selectedDistrict, setSelectedDistrict] = useState<string>(() => {
    try {
      return localStorage.getItem("vv_selected_district") || DEFAULT_DISTRICT;
    } catch {
      return DEFAULT_DISTRICT;
    }
  });
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [weather, setWeather] = useState<any>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [aiMessages, setAiMessages] = useState<AIChatMessage[]>(() => [createWelcomeMessage(language)]);
  const [isMobileMoreOpen, setIsMobileMoreOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [authPromptReason, setAuthPromptReason] = useState("");
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const t = translations[language];

  useEffect(() => {
    try {
      localStorage.setItem("vv_language", language);
    } catch {}
  }, [language]);

  useEffect(() => {
    try {
      localStorage.setItem("vv_selected_district", selectedDistrict);
    } catch {}
  }, [selectedDistrict]);

  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      if (theme === "dark") {
        root.classList.add("dark");
      } else if (theme === "light") {
        root.classList.remove("dark");
      } else {
        root.classList.toggle("dark", window.matchMedia("(prefers-color-scheme: dark)").matches);
      }
    };
    apply();
    try {
      localStorage.setItem("farmlink_theme", theme);
    } catch {}
    if (theme === "system") {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener("change", apply);
      return () => mq.removeEventListener("change", apply);
    }
  }, [theme]);

  useEffect(() => {
    const onToast = (e: Event) => {
      const msg = (e as CustomEvent<string>).detail;
      if (msg) setToastMsg(msg);
    };
    window.addEventListener("vv-toast", onToast);
    return () => window.removeEventListener("vv-toast", onToast);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const timer = setTimeout(() => setToastMsg(null), 4000);
    return () => clearTimeout(timer);
  }, [toastMsg]);

  const fetchWeather = React.useCallback(async (force = false) => {
    const distObj = findDistrictByName(selectedDistrict, districts);
    const lat = userLocation?.lat ?? distObj?.lat ?? 18.5204;
    const lng = userLocation?.lng ?? distObj?.lng ?? 73.8567;
    const label = userLocation?.label || selectedDistrict;

    const qs = new URLSearchParams({
      lat: lat.toFixed(2),
      lng: lng.toFixed(2),
      label,
      district: selectedDistrict,
    });
    const url = `/api/weather?${qs.toString()}`;
    const cached = getCached<any>(url);
    if (cached && !force) {
      setWeather(cached.data);
      if (cached.isFresh) return;
    } else if (!cached) {
      setWeatherLoading(true);
    }
    setWeatherError(null);
    try {
      const data = await cachedGetJson<any>(url, { force, ttlMs: 10 * 60 * 1000 });
      if (data?.success) {
        setWeather(data);
      } else {
        setWeather(data);
        setWeatherError(data?.message || "Could not load live weather.");
      }
    } catch {
      if (!cached) {
        setWeatherError("Network error loading live weather.");
      }
    } finally {
      setWeatherLoading(false);
    }
  }, [userLocation?.lat, userLocation?.lng, userLocation?.label, selectedDistrict, districts]);

  useEffect(() => {
    fetchWeather(false);
  }, [fetchWeather]);

  // Preload a single lazy screen chunk on hover/focus/touch for instant first tap
  const preloadTab = React.useCallback((tab: AppTab) => {
    switch (tab) {
      case "dashboard":
        void import("./screens/DashboardScreen");
        break;
      case "machines":
        void import("./screens/MachinesScreen");
        break;
      case "marketplace":
        void import("./screens/MarketplaceScreen");
        break;
      case "mandi":
        void import("./screens/MarketRatesScreen");
        break;
      case "offers":
        void import("./screens/OffersScreen");
        break;
      case "farm":
        void import("./screens/FarmManagementScreen");
        break;
      case "partnerships":
        void import("./screens/PartnershipsScreen");
        break;
      case "helpers":
        void import("./screens/HelpersScreen");
        break;
      case "ai":
        void import("./screens/AIChatScreen");
        break;
      case "profile":
        void import("./screens/ProfileScreen");
        break;
      case "admin":
        void import("./screens/AdminScreen");
        break;
      case "demo":
        void import("./components/DemoFarmersView");
        break;
    }
  }, []);

  // Preload only a small, staggered set of top screens in production builds;
  // in dev mode Vite serves unbundled files separately so bulk preload bursts trigger proxy rate limits.
  useEffect(() => {
    if (import.meta.env.DEV) return;
    const queue: Array<() => Promise<unknown>> = [
      () => import("./screens/MachinesScreen"),
      () => import("./screens/MarketplaceScreen"),
      () => import("./screens/MarketRatesScreen"),
    ];
    let cancelled = false;
    const runNext = (idx: number) => {
      if (cancelled || idx >= queue.length) return;
      void queue[idx]().catch(() => {});
      setTimeout(() => runNext(idx + 1), 1200);
    };
    const starter = setTimeout(() => runNext(0), 2500);
    return () => {
      cancelled = true;
      clearTimeout(starter);
    };
  }, []);

  const bootFetchedRef = React.useRef(false);
  useEffect(() => {
    if (bootFetchedRef.current) return;
    bootFetchedRef.current = true;
    try {
      localStorage.removeItem("farmlink_user");
    } catch {}

    apiFetch("/api/auth/me")
      .then(async (res) => {
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.user) {
            setCurrentUser(data.user);
            if (data.user.district) {
              setSelectedDistrict(data.user.district);
            }
          }
        }
      })
      .catch(() => {});

    apiFetch("/api/config")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setDemoMode(Boolean(data?.demoMode)))
      .catch(() => setDemoMode(false));
  }, []);

  const openAuthSheet = (reason?: string) => {
    setAuthPromptReason(reason || "");
    setIsAuthOpen(true);
  };

  const handleLogout = async () => {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } catch {}
    clearAuthToken();
    clearApiCache();
    void clearServiceWorkerApiCaches();
    setCurrentUser(null);
    setVisitedTabs(new Set<AppTab>(["dashboard"]));
    setActiveTabState("dashboard");
    notifyUser(
      language === "mr"
        ? "सुरक्षितपणे लॉग आउट झाले."
        : language === "hi"
          ? "सुरक्षित रूप से लॉग आउट हो गए।"
          : "Signed out securely."
    );
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!["dashboard", "marketplace", "machines", "helpers", "farm"].includes(activeTab)) {
      setActiveTab("marketplace");
    }
  };

  const navItems: { id: AppTab; label: string; icon: React.ComponentType<any> }[] = [
    { id: "dashboard", label: t.dashboard, icon: LayoutDashboard },
    { id: "machines", label: t.rentMachines, icon: Truck },
    { id: "marketplace", label: t.farmProducts, icon: ShoppingBag },
    { id: "mandi", label: language === "mr" ? "बाजारभाव" : language === "hi" ? "मंडी भाव" : "Market Rates", icon: TrendingUp },
    { id: "offers", label: language === "mr" ? "ऑफर्स" : language === "hi" ? "ऑफ़र" : "Offers", icon: Tag },
    { id: "farm", label: t.myFarm, icon: Sprout },
    { id: "partnerships", label: t.partnerships, icon: Handshake },
    { id: "helpers", label: t.findHelpers, icon: Users },
    ...(demoMode ? [{ id: "demo" as AppTab, label: t.demoFarmers, icon: Users }] : []),
    { id: "ai", label: t.aiAssistant, icon: Bot },
    ...(currentUser && Number(currentUser.is_admin) === 1
      ? [{ id: "admin" as AppTab, label: language === "mr" ? "अ‍ॅडमिन" : language === "hi" ? "एडमिन" : "Admin", icon: ShieldCheck }]
      : []),
    { id: "profile", label: t.profile, icon: UserCircle },
  ];

  const primaryMobileNav = navItems.slice(0, 4);
  const moreNavItems = navItems.slice(4);
  const activeTitle = navItems.find((n) => n.id === activeTab)?.label || t.appName;

  const activeDistrictObj = findDistrictByName(selectedDistrict, districts);
  const mobileLocationLabel =
    userLocation?.label ||
    (activeDistrictObj ? getDistrictLabel(activeDistrictObj, language) : selectedDistrict);

  const handleLogoClick = () => {
    clearApiCache();
    void fetchWeather(true);
    void refreshDistricts();
    setIsGuideOpen(true);
    notifyUser(
      language === "mr"
        ? "अ‍ॅप रिफ्रेश झाले · मार्गदर्शिका उघडली"
        : language === "hi"
          ? "ऐप रिफ्रेश हुआ · गाइड खुली"
          : "App refreshed · Guide opened"
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-screen bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 overflow-hidden">
        {/* Desktop Sidebar */}
        <aside className="hidden md:flex flex-col w-64 bg-white dark:bg-stone-900 border-r border-stone-200 dark:border-stone-800 p-4 shadow-sm z-20 shrink-0">
          <button
            type="button"
            onClick={handleLogoClick}
            title={
              language === "mr"
                ? "रिफ्रेश आणि मार्गदर्शिका उघडा"
                : language === "hi"
                  ? "रिफ्रेश करें और गाइड खोलें"
                  : "Refresh app & open guide"
            }
            aria-label={
              language === "mr"
                ? "VV Farming लोगो — रिफ्रेश आणि मार्गदर्शिका"
                : language === "hi"
                  ? "VV Farming लोगो — रिफ्रेश और गाइड"
                  : "VV Farming logo — refresh and open guide"
            }
            className="flex items-center gap-3 px-2 mb-6 text-left cursor-pointer rounded-2xl hover:bg-stone-50 dark:hover:bg-stone-800/60 py-1.5 transition-colors"
          >
            <div className="w-11 h-11 rounded-2xl border border-stone-200 dark:border-stone-700 flex items-center justify-center shadow-sm shrink-0 overflow-hidden bg-[#FAF7EC]">
              <img
                src="/images/vv-farming-logo-sm.png?v=3"
                alt="VV Farming logo"
                width={44}
                height={44}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <span className="text-lg font-extrabold tracking-tight text-primary dark:text-emerald-400 block leading-tight truncate">
                {t.appName}
              </span>
              <span className="text-xs text-stone-500 dark:text-stone-400 truncate block">{t.subtitle}</span>
            </div>
          </button>

          <nav className="flex-1 space-y-1 overflow-y-auto">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onPointerEnter={() => preloadTab(item.id)}
                onTouchStart={() => preloadTab(item.id)}
                onFocus={() => preloadTab(item.id)}
                onClick={() => {
                  if (item.id === "profile" && !currentUser) {
                    openAuthSheet(
                      language === "mr"
                        ? "तुमचे खाते उघडण्यासाठी लॉग इन करा"
                        : language === "hi"
                          ? "अपना खाता देखने के लिए साइन इन करें"
                          : "Sign in to access your profile"
                    );
                    return;
                  }
                  setActiveTab(item.id);
                }}
                className={cn(
                  "w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer",
                  activeTab === item.id
                    ? "bg-primary text-white shadow-sm"
                    : "text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                )}
              >
                <item.icon size={19} className={activeTab === item.id ? "text-white" : "text-stone-500 dark:text-stone-400"} />
                <span className="truncate">{item.label}</span>
              </button>
            ))}
          </nav>

          {/* Desktop Language & Theme */}
          <div className="mt-4 pt-4 border-t border-stone-200 dark:border-stone-800 space-y-2.5">
            <div className="grid grid-cols-3 gap-1">
              {(["mr", "hi", "en"] as Language[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setLanguage(lang)}
                  className={cn(
                    "min-h-[38px] rounded-xl text-xs font-bold cursor-pointer",
                    language === lang
                      ? "bg-orange-500 text-white"
                      : "bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300"
                  )}
                >
                  {lang === "mr" ? "मराठी" : lang === "hi" ? "हिंदी" : "EN"}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-1">
              {[
                { id: "light", icon: Sun, label: t.light },
                { id: "dark", icon: Moon, label: t.dark },
                { id: "system", icon: Laptop, label: t.auto },
              ].map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => setTheme(th.id as any)}
                  aria-label={th.label}
                  className={cn(
                    "min-h-[38px] rounded-xl text-xs font-bold flex items-center justify-center gap-1 cursor-pointer",
                    theme === th.id
                      ? "bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900"
                      : "bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300"
                  )}
                >
                  <th.icon size={14} />
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Main Column */}
        <main className="flex-1 flex flex-col overflow-hidden min-w-0 relative">
          <OfflineIndicator language={language} />

          {/* Non-blocking Toast */}
          {toastMsg && (
            <div
              role="status"
              className="fixed top-3 left-1/2 -translate-x-1/2 z-[100] max-w-md w-[92%] bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 px-4 py-3 rounded-2xl shadow-xl border border-stone-700 dark:border-stone-300 flex items-center justify-between gap-3 text-xs font-bold"
            >
              <span className="break-words">{toastMsg}</span>
              <button
                type="button"
                onClick={() => setToastMsg(null)}
                aria-label="Dismiss"
                className="min-w-[32px] min-h-[32px] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {/* Header — clean and guaranteed overflow-free on 360px phones */}
          <header className="min-h-16 pt-safe bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-2 px-3 sm:px-6 shadow-sm z-10 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={handleLogoClick}
                aria-label={
                  language === "mr"
                    ? "VV Farming लोगो — रिफ्रेश आणि मार्गदर्शिका"
                    : language === "hi"
                      ? "VV Farming लोगो — रिफ्रेश और गाइड"
                      : "VV Farming logo — refresh and open guide"
                }
                className="md:hidden w-10 h-10 rounded-xl border border-stone-200 dark:border-stone-700 flex items-center justify-center shrink-0 overflow-hidden cursor-pointer active:scale-95 transition-transform bg-[#FAF7EC]"
              >
                <img
                  src="/images/vv-farming-logo-sm.png?v=3"
                  alt="VV Farming logo"
                  width={40}
                  height={40}
                  className="w-full h-full object-cover"
                />
              </button>
              <h1 className="font-extrabold text-primary dark:text-emerald-400 md:text-stone-900 md:dark:text-stone-100 text-base md:text-lg truncate">
                <span className="md:hidden">{t.appName}</span>
                <span className="hidden md:inline">{activeTitle}</span>
              </h1>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Working Global Search (desktop/tablet) */}
              <form onSubmit={handleSearchSubmit} className="relative hidden sm:block">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" size={16} />
                <input
                  type="search"
                  value={globalSearch}
                  onChange={(e) => setGlobalSearch(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  className="min-h-[44px] pl-9 pr-3 bg-stone-100 dark:bg-stone-800 text-stone-900 dark:text-stone-100 rounded-full text-xs focus:outline-none focus:ring-2 focus:ring-primary/30 w-44 lg:w-64 border border-stone-200 dark:border-stone-700"
                />
              </form>

              {/* Mobile Combined District + Location Single Button */}
              <button
                type="button"
                onClick={() => setIsLocationModalOpen(true)}
                aria-label={
                  language === "mr"
                    ? "जिल्हा व स्थान निवडा"
                    : language === "hi"
                      ? "ज़िला और स्थान चुनें"
                      : "Select district and location"
                }
                className="md:hidden min-h-[44px] max-w-[140px] px-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5 text-xs font-bold cursor-pointer"
              >
                <MapPin size={15} className="shrink-0 text-emerald-700 dark:text-emerald-400" />
                <span className="truncate">{mobileLocationLabel}</span>
              </button>

              {/* Desktop Shared District Selector */}
              <select
                value={selectedDistrict}
                onChange={(e) => {
                  const next = e.target.value;
                  setSelectedDistrict(next);
                  const dObj = findDistrictByName(next, districts);
                  if (dObj && userLocation?.mode === "area") {
                    setUserLocation({
                      mode: "area",
                      lat: dObj.lat,
                      lng: dObj.lng,
                      label: getDistrictLabel(dObj, language),
                      district: dObj.name,
                      pincode: dObj.defaultPincode,
                    });
                  }
                }}
                aria-label="Select district"
                className="hidden md:block min-h-[44px] max-w-[140px] px-2 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-bold cursor-pointer truncate"
              >
                {districts.map((d) => (
                  <option key={d.name} value={d.name}>
                    {getDistrictLabel(d, language)}
                  </option>
                ))}
              </select>

              {/* Desktop Location button */}
              <button
                type="button"
                onClick={() => setIsLocationModalOpen(true)}
                aria-label="Set location"
                className="hidden md:flex min-w-[44px] min-h-[44px] px-2.5 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 items-center justify-center gap-1.5 text-xs font-bold cursor-pointer max-w-[140px]"
              >
                <MapPin size={16} className="shrink-0" />
                <span className="hidden lg:inline truncate">
                  {userLocation ? userLocation.label : language === "mr" ? "स्थान" : language === "hi" ? "स्थान" : "Location"}
                </span>
              </button>

              {/* Desktop Guide button (on mobile, tap the app logo to refresh & open guide) */}
              <button
                type="button"
                onClick={() => setIsGuideOpen(true)}
                aria-label="Open app guide"
                className="hidden md:flex min-w-[44px] min-h-[44px] px-2.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-200 items-center justify-center gap-1.5 text-xs font-bold cursor-pointer"
              >
                <BookOpen size={17} />
                <span className="hidden lg:inline">{t.guide}</span>
              </button>

              {/* Profile / Sign In button */}
              <button
                type="button"
                onClick={() => {
                  if (currentUser) {
                    setActiveTab("profile");
                  } else {
                    openAuthSheet(
                      language === "mr"
                        ? "लॉग इन करा किंवा नवीन खाते तयार करा"
                        : language === "hi"
                          ? "साइन इन करें या नया खाता बनाएं"
                          : "Sign in or create your farmer account"
                    );
                  }
                }}
                aria-label={currentUser ? "Open profile" : "Sign in or register"}
                className={cn(
                  "min-w-[44px] min-h-[44px] rounded-full overflow-hidden flex items-center justify-center text-xs font-extrabold cursor-pointer shrink-0",
                  currentUser
                    ? "bg-gradient-to-tr from-primary to-orange-500 text-white border-2 border-orange-500/40"
                    : "bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-300 dark:border-orange-800 px-3 gap-1.5"
                )}
              >
                {currentUser ? (
                  currentUser.profile_photo ? (
                    <img src={currentUser.profile_photo} alt={currentUser.name || "User"} className="w-full h-full object-cover" />
                  ) : (
                    <span>{getInitials(currentUser.name)}</span>
                  )
                ) : (
                  <>
                    <UserCircle size={20} />
                    <span className="hidden sm:inline">{t.signInShort}</span>
                  </>
                )}
              </button>
            </div>
          </header>

          {/* Main Scrollable Screen Area — Keep visited tabs mounted for instant 0ms switching */}
          <div className="flex-1 overflow-y-auto overflow-x-clip p-3 sm:p-4 md:p-6">
            {visitedTabs.has("dashboard") && (
              <div className={activeTab === "dashboard" ? "tab-enter h-full" : "hidden"}>
                <ErrorBoundary resetKey="dashboard" language={language}>
                  <Suspense fallback={<ScreenSkeleton variant="dashboard" />}>
                    <DashboardScreen
                      language={language}
                      onAction={setActiveTab}
                      weather={weather}
                      weatherLoading={weatherLoading}
                      weatherError={weatherError}
                      onRetryWeather={() => fetchWeather(true)}
                      userLocation={userLocation}
                      onOpenLocationModal={() => setIsLocationModalOpen(true)}
                      currentUser={currentUser}
                      onRequireAuth={openAuthSheet}
                      globalSearch={debouncedGlobalSearch}
                      selectedDistrict={selectedDistrict}
                      districts={districts}
                      onSelectDistrict={setSelectedDistrict}
                      districtListingCount={
                        (districtCounts[selectedDistrict]?.marketplace ?? 0) +
                        (districtCounts[selectedDistrict]?.machines ?? 0)
                      }
                      isActive={activeTab === "dashboard"}
                    />
                  </Suspense>
                </ErrorBoundary>
              </div>
            )}
            {visitedTabs.has("farm") && (
              <div className={activeTab === "farm" ? "tab-enter h-full" : "hidden"}>
                <ErrorBoundary resetKey="farm" language={language}>
                  <Suspense fallback={<ScreenSkeleton variant="grid" />}>
                    <FarmManagementScreen
                      language={language}
                      globalSearch={debouncedGlobalSearch}
                      currentUser={currentUser}
                      onRequireAuth={openAuthSheet}
                      selectedDistrict={selectedDistrict}
                      districts={districts}
                    />
                  </Suspense>
                </ErrorBoundary>
              </div>
            )}
            {visitedTabs.has("machines") && (
              <div className={activeTab === "machines" ? "tab-enter h-full" : "hidden"}>
                <ErrorBoundary resetKey="machines" language={language}>
                  <Suspense fallback={<ScreenSkeleton variant="grid" />}>
                    <MachinesScreen
                      language={language}
                      currentUser={currentUser}
                      onRequireAuth={openAuthSheet}
                      globalSearch={debouncedGlobalSearch}
                      userLocation={userLocation}
                      onOpenLocationModal={() => setIsLocationModalOpen(true)}
                      selectedDistrict={selectedDistrict}
                      districts={districts}
                      onSelectDistrict={setSelectedDistrict}
                    />
                  </Suspense>
                </ErrorBoundary>
              </div>
            )}
            {visitedTabs.has("marketplace") && (
              <div className={activeTab === "marketplace" ? "tab-enter h-full" : "hidden"}>
                <ErrorBoundary resetKey="marketplace" language={language}>
                  <Suspense fallback={<ScreenSkeleton variant="grid" />}>
                    <MarketplaceScreen
                      language={language}
                      currentUser={currentUser}
                      onRequireAuth={openAuthSheet}
                      globalSearch={debouncedGlobalSearch}
                      userLocation={userLocation}
                      onOpenLocationModal={() => setIsLocationModalOpen(true)}
                      selectedDistrict={selectedDistrict}
                      districts={districts}
                      onSelectDistrict={setSelectedDistrict}
                      onOpenMandiRates={() => setActiveTab("mandi")}
                    />
                  </Suspense>
                </ErrorBoundary>
              </div>
            )}
            {visitedTabs.has("mandi") && (
              <div className={activeTab === "mandi" ? "tab-enter h-full" : "hidden"}>
                <ErrorBoundary resetKey="mandi" language={language}>
                  <Suspense fallback={<ScreenSkeleton variant="grid" />}>
                    <MarketRatesScreen
                      language={language}
                      selectedDistrict={selectedDistrict}
                      districts={districts}
                      onSelectDistrict={setSelectedDistrict}
                    />
                  </Suspense>
                </ErrorBoundary>
              </div>
            )}
            {visitedTabs.has("offers") && (
              <div className={activeTab === "offers" ? "tab-enter h-full" : "hidden"}>
                <ErrorBoundary resetKey="offers" language={language}>
                  <Suspense fallback={<ScreenSkeleton variant="grid" />}>
                    <OffersScreen
                      language={language}
                      selectedDistrict={selectedDistrict}
                      districts={districts}
                      onSelectDistrict={setSelectedDistrict}
                      onOpenAdmin={currentUser && Number(currentUser.is_admin) === 1 ? () => setActiveTab("admin") : undefined}
                      isActive={activeTab === "offers"}
                    />
                  </Suspense>
                </ErrorBoundary>
              </div>
            )}
            {visitedTabs.has("admin") && (
              <div className={activeTab === "admin" ? "tab-enter h-full" : "hidden"}>
                <ErrorBoundary resetKey="admin" language={language}>
                  <Suspense fallback={<ScreenSkeleton variant="grid" />}>
                    <AdminScreen
                      language={language}
                      currentUser={currentUser}
                      districts={districts}
                      onDistrictsUpdated={refreshDistricts}
                    />
                  </Suspense>
                </ErrorBoundary>
              </div>
            )}
            {visitedTabs.has("helpers") && (
              <div className={activeTab === "helpers" ? "tab-enter h-full" : "hidden"}>
                <ErrorBoundary resetKey="helpers" language={language}>
                  <Suspense fallback={<ScreenSkeleton variant="grid" />}>
                    <HelpersScreen
                      language={language}
                      globalSearch={debouncedGlobalSearch}
                      selectedDistrict={selectedDistrict}
                      districts={districts}
                      onSelectDistrict={setSelectedDistrict}
                      currentUser={currentUser}
                      onRequireAuth={openAuthSheet}
                      userLocation={userLocation}
                    />
                  </Suspense>
                </ErrorBoundary>
              </div>
            )}
            {visitedTabs.has("partnerships") && (
              <div className={activeTab === "partnerships" ? "tab-enter h-full" : "hidden"}>
                <ErrorBoundary resetKey="partnerships" language={language}>
                  <Suspense fallback={<ScreenSkeleton variant="grid" />}>
                    <PartnershipsScreen language={language} />
                  </Suspense>
                </ErrorBoundary>
              </div>
            )}
            {demoMode && visitedTabs.has("demo") && (
              <div className={activeTab === "demo" ? "tab-enter h-full" : "hidden"}>
                <ErrorBoundary resetKey="demo" language={language}>
                  <Suspense fallback={<ScreenSkeleton variant="grid" />}>
                    <DemoFarmersView language={language} />
                  </Suspense>
                </ErrorBoundary>
              </div>
            )}
            {visitedTabs.has("ai") && (
              <div className={activeTab === "ai" ? "tab-enter h-full" : "hidden"}>
                <ErrorBoundary resetKey="ai" language={language}>
                  <Suspense fallback={<ScreenSkeleton variant="chat" />}>
                    <AIChatScreen
                      language={language}
                      currentUser={currentUser}
                      onRequireAuth={openAuthSheet}
                      messages={aiMessages}
                      setMessages={setAiMessages}
                    />
                  </Suspense>
                </ErrorBoundary>
              </div>
            )}
            {visitedTabs.has("profile") && (
              <div className={activeTab === "profile" ? "tab-enter h-full" : "hidden"}>
                <ErrorBoundary resetKey="profile" language={language}>
                  <Suspense fallback={<ScreenSkeleton variant="profile" />}>
                    {currentUser ? (
                      <ProfileScreen
                        currentUser={currentUser}
                        setCurrentUser={setCurrentUser}
                        language={language}
                        setLanguage={setLanguage}
                        theme={theme}
                        setTheme={setTheme}
                        onLogout={handleLogout}
                        districts={districts}
                        onSelectDistrict={setSelectedDistrict}
                      />
                    ) : (
                      <div className="max-w-md mx-auto mt-8 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-6 text-center shadow-sm space-y-4">
                        <UserCircle size={40} className="mx-auto text-orange-500" />
                        <h2 className="text-lg font-extrabold text-stone-900 dark:text-stone-100">
                          {language === "mr" ? "तुमचे खाते" : language === "hi" ? "आपका खाता" : "Your Farmer Account"}
                        </h2>
                        <button
                          type="button"
                          onClick={() => openAuthSheet()}
                          className="w-full min-h-[44px] rounded-2xl bg-orange-500 text-white text-xs font-extrabold cursor-pointer"
                        >
                          {language === "mr" ? "लॉग इन / नोंदणी करा" : language === "hi" ? "साइन इन / रजिस्टर करें" : "Sign In / Register"}
                        </button>
                      </div>
                    )}
                  </Suspense>
                </ErrorBoundary>
              </div>
            )}
          </div>

          {/* Mobile Bottom Navigation (44px+ targets, 12px readable labels) */}
          <nav className="md:hidden pb-safe bg-white dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 flex items-center justify-around px-1 shadow-lg z-20 shrink-0">
            {primaryMobileNav.map((item) => (
              <button
                key={item.id}
                type="button"
                onPointerEnter={() => preloadTab(item.id)}
                onTouchStart={() => preloadTab(item.id)}
                onClick={() => {
                  setActiveTab(item.id);
                  setIsMobileMoreOpen(false);
                }}
                className={cn(
                  "flex-1 min-h-[56px] flex flex-col items-center justify-center gap-0.5 px-1 text-xs font-semibold cursor-pointer",
                  activeTab === item.id ? "text-primary dark:text-emerald-400 font-bold" : "text-stone-500 dark:text-stone-400"
                )}
              >
                <item.icon size={20} />
                <span className="truncate max-w-full leading-tight">{item.label}</span>
              </button>
            ))}

            <button
              type="button"
              onClick={() => setIsMobileMoreOpen((v) => !v)}
              className={cn(
                "flex-1 min-h-[56px] flex flex-col items-center justify-center gap-0.5 px-1 text-xs font-semibold cursor-pointer",
                isMobileMoreOpen || moreNavItems.some((m) => m.id === activeTab)
                  ? "text-primary dark:text-emerald-400 font-bold"
                  : "text-stone-500 dark:text-stone-400"
              )}
            >
              <span className="w-5 h-5 rounded-md bg-stone-200 dark:bg-stone-700 text-stone-800 dark:text-stone-100 flex items-center justify-center text-sm font-bold leading-none">
                +
              </span>
              <span className="truncate">{t.more}</span>
            </button>
          </nav>

          {/* Mobile More Drawer (includes Search, Language, Theme, and secondary tabs) */}
          {isMobileMoreOpen && (
            <div className="fixed inset-0 z-50 md:hidden flex flex-col justify-end">
              <div
                onClick={() => setIsMobileMoreOpen(false)}
                className="absolute inset-0 bg-black/50 backdrop-blur-sm"
              />
              <div className="bg-white dark:bg-stone-900 w-full rounded-t-3xl p-5 pb-safe shadow-2xl relative z-10 border-t border-stone-200 dark:border-stone-800 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
                    {language === "mr" ? "अधिक सेवा" : language === "hi" ? "अधिक सेवाएं" : `${t.more} Services`}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIsMobileMoreOpen(false)}
                    aria-label="Close"
                    className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-stone-500 dark:text-stone-400 cursor-pointer"
                  >
                    <X size={20} />
                  </button>
                </div>

                {/* Mobile Search Box */}
                <form
                  onSubmit={(e) => {
                    handleSearchSubmit(e);
                    setIsMobileMoreOpen(false);
                  }}
                  className="relative"
                >
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" size={16} />
                  <input
                    type="search"
                    value={globalSearch}
                    onChange={(e) => setGlobalSearch(e.target.value)}
                    placeholder={t.searchPlaceholder}
                    className="w-full min-h-[44px] pl-9 pr-3 bg-stone-100 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-2xl text-xs"
                  />
                </form>

                <div className="grid grid-cols-2 gap-2.5">
                  {moreNavItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onPointerEnter={() => preloadTab(item.id)}
                      onTouchStart={() => preloadTab(item.id)}
                      onClick={() => {
                        setIsMobileMoreOpen(false);
                        if (item.id === "profile" && !currentUser) {
                          openAuthSheet();
                          return;
                        }
                        setActiveTab(item.id);
                      }}
                      className={cn(
                        "min-h-[48px] flex items-center gap-2.5 px-3 rounded-2xl border text-xs font-bold cursor-pointer",
                        activeTab === item.id
                          ? "bg-primary text-white border-primary"
                          : "bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-200"
                      )}
                    >
                      <item.icon size={18} className="shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(["mr", "hi", "en"] as Language[]).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setLanguage(lang)}
                      className={cn(
                        "min-h-[44px] rounded-xl text-xs font-bold cursor-pointer",
                        language === lang
                          ? "bg-primary text-white"
                          : "bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200"
                      )}
                    >
                      {lang === "mr" ? "मराठी" : lang === "hi" ? "हिंदी" : "English"}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "light", label: t.light, icon: Sun },
                    { id: "dark", label: t.dark, icon: Moon },
                    { id: "system", label: t.auto, icon: Laptop },
                  ].map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => setTheme(th.id as any)}
                      className={cn(
                        "min-h-[44px] rounded-xl text-xs font-bold flex items-center justify-center gap-1 cursor-pointer",
                        theme === th.id
                          ? "bg-orange-500 text-white"
                          : "bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200"
                      )}
                    >
                      <th.icon size={14} /> {th.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMoreOpen(false);
                    setIsGuideOpen(true);
                  }}
                  className="w-full min-h-[44px] px-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 text-amber-900 dark:text-amber-200 text-xs font-bold flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <BookOpen size={16} />
                    {t.guide}
                  </span>
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}

          <AppGuideModal isOpen={isGuideOpen} onClose={() => setIsGuideOpen(false)} language={language} />

          <LocationModal
            isOpen={isLocationModalOpen}
            onClose={() => setIsLocationModalOpen(false)}
            language={language}
            currentLocation={userLocation}
            onSelectLocation={(loc) => {
              setUserLocation(loc);
              if (loc.district) setSelectedDistrict(loc.district);
              notifyUser(
                language === "mr"
                  ? `स्थान सेट झाले: ${loc.label}`
                  : language === "hi"
                    ? `स्थान सेट हुआ: ${loc.label}`
                    : `Location set: ${loc.label}`
              );
            }}
            onClearLocation={clearLocation}
          />

          <AuthSheet
            isOpen={isAuthOpen}
            onClose={() => setIsAuthOpen(false)}
            onLogin={(user, token) => {
              if (token) setAuthToken(token);
              setCurrentUser(user);
              if (user?.district) setSelectedDistrict(user.district);
              notifyUser(
                language === "mr"
                  ? `स्वागत आहे, ${user?.name || "शेतकरी"}!`
                  : language === "hi"
                    ? `स्वागत है, ${user?.name || "किसान"}!`
                    : `Welcome, ${user?.name || "Farmer"}!`
              );
            }}
            language={language}
            setLanguage={setLanguage}
            promptReason={authPromptReason}
          />
        </main>
      </div>
    </MotionConfig>
  );
}

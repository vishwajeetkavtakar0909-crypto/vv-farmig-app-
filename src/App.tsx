/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  LayoutDashboard, 
  Sprout, 
  Truck, 
  Users, 
  Handshake, 
  MessageSquare, 
  UserCircle,
  User,
  Plus,
  TrendingUp,
  Calendar,
  MapPin,
  Phone,
  Search,
  ChevronRight,
  Bot,
  X,
  ShieldCheck,
  Clock,
  Star,
  Info,
  ShoppingBag,
  CloudRain,
  Thermometer,
  Wind,
  Droplets,
  AlertTriangle,
  MessageCircle,
  Wallet,
  ArrowUpCircle,
  ArrowDownCircle,
  FileText,
  History,
  Image as ImageIcon,
  Moon,
  Sun,
  Laptop,
  Flame,
  Lock,
  Activity,
  KeyRound,
  CheckCircle2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from './lib/utils';
import { io } from 'socket.io-client';
import { getFarmingAdvice } from './services/geminiService';
import Markdown from 'react-markdown';
import { Language, translations } from './translations';

// --- Types ---
type Tab = 'dashboard' | 'farm' | 'machines' | 'helpers' | 'partnerships' | 'ai' | 'profile' | 'marketplace' | 'buy' | 'sell' | 'security';

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [language, setLanguage] = useState<Language>('en');
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>(() => {
    return (localStorage.getItem('farmlink_theme') as 'light' | 'dark' | 'system') || 'system';
  });
  const t = translations[language];

  // Dark theme side-effect
  useEffect(() => {
    const root = document.documentElement;
    const updateClass = () => {
      if (theme === 'dark') {
        root.classList.add('dark');
      } else if (theme === 'light') {
        root.classList.remove('dark');
      } else {
        if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
          root.classList.add('dark');
        } else {
          root.classList.remove('dark');
        }
      }
    };

    updateClass();
    localStorage.setItem('farmlink_theme', theme);

    if (theme === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handler = () => updateClass();
      mediaQuery.addEventListener('change', handler);
      return () => mediaQuery.removeEventListener('change', handler);
    }
  }, [theme]);

  const [userProfile, setUserProfile] = useState<any>(null);

  // Sync user profile when currentUser changes
  useEffect(() => {
    if (currentUser) {
      setUserProfile({
        name: currentUser.name || 'Farmer',
        phone: currentUser.phone,
        farmland: currentUser.farmland || '12 Acres',
        crops: ['Wheat', 'Rice', 'Sugarcane'],
        machines: ['Tractor'],
        location: currentUser.location || 'Satara, Maharashtra',
        role: currentUser.role || 'Farmer'
      });
    }
  }, [currentUser]);
  const [tasks, setTasks] = useState([
    { id: '1', title: 'Fertilizer Application', date: '2026-03-05', completed: false, note: 'Use NPK 19:19:19' },
    { id: '2', title: 'Irrigation', date: '2026-03-08', completed: false, note: 'Check water pump' },
    { id: '3', title: 'Weeding', date: '2026-03-02', completed: true, note: 'Manual weeding' },
  ]);

  const [weather, setWeather] = useState<any>(null);
  const [isMobileMoreOpen, setIsMobileMoreOpen] = useState(false);

  useEffect(() => {
    fetch('/api/weather')
      .then(res => res.json())
      .then(data => setWeather(data))
      .catch(err => console.error('Failed to fetch weather:', err));
      
    // Auto-login check (for demo purposes)
    const savedUser = localStorage.getItem('farmlink_user');
    if (savedUser) {
      try {
        setCurrentUser(JSON.parse(savedUser));
      } catch (e) {}
    }
  }, []);

  if (!currentUser || !userProfile) {
    return <LoginView onLogin={(user) => {
      setCurrentUser(user);
      localStorage.setItem('farmlink_user', JSON.stringify(user));
    }} language={language} setLanguage={setLanguage} />;
  }

  const navItems = [
    { id: 'dashboard', label: t.dashboard, icon: LayoutDashboard },
    { id: 'machines', label: t.rentMachines, icon: Truck },
    { id: 'marketplace', label: t.farmProducts, icon: ShoppingBag },
    { id: 'farm', label: t.myFarm, icon: Sprout },
    { id: 'partnerships', label: t.partnerships, icon: Handshake },
    { id: 'security', label: t.securityCenter, icon: ShieldCheck },
    { id: 'profile', label: t.profile, icon: UserCircle },
    { id: 'helpers', label: t.findHelpers, icon: Users },
    { id: 'ai', label: t.aiAssistant, icon: Bot },
  ];

  const primaryMobileNav = [
    { id: 'dashboard', label: t.dashboard, icon: LayoutDashboard },
    { id: 'machines', label: t.rentMachines, icon: Truck },
    { id: 'marketplace', label: t.farmProducts, icon: ShoppingBag },
    { id: 'farm', label: t.myFarm, icon: Sprout },
  ];

  const moreNavItems = [
    { id: 'security', label: t.securityCenter, icon: ShieldCheck },
    { id: 'partnerships', label: t.partnerships, icon: Handshake },
    { id: 'helpers', label: t.findHelpers, icon: Users },
    { id: 'ai', label: t.aiAssistant, icon: Bot },
    { id: 'profile', label: t.profile, icon: UserCircle },
  ];

  const getActiveTabTitle = () => {
    const found = navItems.find(n => n.id === activeTab);
    return found ? found.label : activeTab;
  };

  return (
    <div className="flex h-screen bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 overflow-hidden transition-colors duration-300">
      {/* Sidebar - Desktop */}
      <aside className="hidden md:flex flex-col w-64 bg-white dark:bg-stone-900 border-r border-stone-200 dark:border-stone-800 p-4 shadow-sm z-20 transition-colors">
        <div className="flex items-center gap-3 px-2 mb-8">
          <motion.div 
            whileHover={{ scale: 1.1, rotateZ: 10 }}
            className="w-10 h-10 bg-gradient-to-tr from-primary to-orange-500 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-orange-500/20"
          >
            <Sprout size={24} />
          </motion.div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-xl font-extrabold tracking-tight text-primary dark:text-emerald-400 block leading-none">{t.appName}</span>
              <span className="px-1.5 py-0.5 bg-orange-500 text-white font-bold text-[9px] rounded-md tracking-wide shadow-sm uppercase">PRO</span>
            </div>
            <span className="text-[10px] text-stone-400 font-medium">{t.subtitle}</span>
          </div>
        </div>

        <nav className="flex-1 space-y-1.5">
          {navItems.map((item) => (
            <motion.button
              key={item.id}
              whileHover={{ scale: 1.02, x: 4 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setActiveTab(item.id as Tab)}
              className={cn(
                "w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all",
                activeTab === item.id 
                  ? "bg-gradient-to-r from-primary to-emerald-700 text-white shadow-lg shadow-primary/20" 
                  : "text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
              )}
            >
              <item.icon size={20} className={cn(activeTab === item.id ? "text-white" : "text-stone-500 dark:text-stone-400")} />
              {item.label}
            </motion.button>
          ))}
        </nav>

        <div className="mt-auto p-4 bg-stone-100/80 dark:bg-stone-800/80 rounded-2xl border border-stone-200/60 dark:border-stone-700/60">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs text-stone-500 dark:text-stone-400 font-bold uppercase tracking-wider">{t.marketRates}</p>
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-orange-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-orange-500"></span>
            </span>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-stone-600 dark:text-stone-300">Wheat (गेहूं)</span>
              <span className="text-orange-600 dark:text-orange-400 font-bold">₹2,125/q</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-stone-600 dark:text-stone-300">Rice (चावल)</span>
              <span className="text-orange-600 dark:text-orange-400 font-bold">₹1,940/q</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden relative">
        {/* Header */}
        <header className="h-16 bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between px-4 md:px-8 shadow-sm z-10 transition-colors">
          <div className="md:hidden flex items-center gap-2">
             <div className="w-8 h-8 bg-gradient-to-tr from-primary to-orange-500 text-white rounded-xl flex items-center justify-center font-bold shadow-sm">
               <Sprout size={18} />
             </div>
             <div className="flex items-center gap-1">
               <span className="font-extrabold text-primary dark:text-emerald-400 text-base">{t.appName}</span>
               <span className="px-1 py-0.2 bg-orange-500 text-white font-bold text-[8px] rounded uppercase">PRO</span>
             </div>
          </div>
          <h1 className="hidden md:block text-lg font-bold text-stone-800 dark:text-stone-100">
            {getActiveTabTitle()}
          </h1>

          <div className="flex items-center gap-2 md:gap-3">
            {/* CIA Security Quick Badge */}
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => setActiveTab('security')}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 rounded-full text-xs font-bold shadow-sm transition-all cursor-pointer"
              title="CIA Security Active (AES-256 + SHA-256 Checksums)"
            >
              <ShieldCheck size={16} className="text-emerald-500 animate-pulse" />
              <span className="hidden sm:inline">CIA Secured</span>
            </motion.button>

            {/* Theme Switcher Toggle */}
            <motion.button
              whileHover={{ scale: 1.05, rotateZ: 12 }}
              whileTap={{ scale: 0.92 }}
              onClick={() => {
                const nextTheme = theme === 'light' ? 'dark' : theme === 'dark' ? 'system' : 'light';
                setTheme(nextTheme);
              }}
              className="p-2 rounded-2xl bg-stone-100 dark:bg-stone-800 border border-stone-200/80 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-700 transition-all shadow-sm flex items-center gap-1 text-xs font-bold"
              title={`Theme: ${theme}`}
            >
              {theme === 'dark' ? (
                <>
                  <Moon size={16} className="text-indigo-400" />
                  <span className="hidden lg:inline text-[11px] text-indigo-300">{t.darkMode}</span>
                </>
              ) : theme === 'light' ? (
                <>
                  <Sun size={16} className="text-orange-500" />
                  <span className="hidden lg:inline text-[11px] text-orange-600">{t.lightMode}</span>
                </>
              ) : (
                <>
                  <Laptop size={16} className="text-emerald-500" />
                  <span className="hidden lg:inline text-[11px] text-emerald-600">{t.systemTheme}</span>
                </>
              )}
            </motion.button>

            {/* 3D Language Switcher */}
            <div className="flex bg-stone-100 dark:bg-stone-800 p-1 rounded-2xl border border-stone-200/80 dark:border-stone-700 shadow-inner">
              {(['en', 'hi', 'mr'] as Language[]).map((lang) => (
                <motion.button
                  key={lang}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setLanguage(lang)}
                  className={cn(
                    "px-2.5 py-1 text-xs font-bold rounded-xl transition-all",
                    language === lang 
                      ? "bg-gradient-to-r from-orange-500 to-amber-600 text-white shadow-md shadow-orange-500/20" 
                      : "text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white"
                  )}
                >
                  {lang === 'en' ? 'EN' : lang === 'hi' ? 'हिंदी' : 'मराठी'}
                </motion.button>
              ))}
            </div>

            <div className="relative hidden sm:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 dark:text-stone-500" size={18} />
              <input 
                type="text" 
                placeholder={t.searchPlaceholder} 
                className="pl-10 pr-4 py-2 bg-stone-100 dark:bg-stone-800 text-stone-900 dark:text-stone-100 rounded-full text-xs focus:outline-none focus:ring-2 focus:ring-orange-500/30 w-56 md:w-64 border border-transparent dark:border-stone-700"
              />
            </div>

            <motion.button 
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => setActiveTab('profile')}
              className="w-9 h-9 rounded-full bg-stone-200 dark:bg-stone-700 overflow-hidden border-2 border-orange-500/40 hover:border-orange-500 transition-all shadow-sm"
            >
              <img src="https://api.dicebear.com/7.x/avataaars/svg?seed=Felix" alt="User" />
            </motion.button>
          </div>
        </header>

        {/* Scrollable Area */}
        <div className="flex-1 overflow-y-auto p-4 md:p-8 perspective-1000">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, rotateX: -8, y: 15 }}
              animate={{ opacity: 1, rotateX: 0, y: 0 }}
              exit={{ opacity: 0, rotateX: 8, y: -15 }}
              transition={{ duration: 0.3, type: "spring", bounce: 0.2 }}
              className="transform-style-3d h-full"
            >
              {activeTab === 'dashboard' && <DashboardView language={language} onAction={setActiveTab} weather={weather} />}
              {activeTab === 'farm' && <FarmManagementView language={language} />}
              {activeTab === 'machines' && <MachineMarketplaceView language={language} />}
              {activeTab === 'marketplace' && <MarketplaceView language={language} />}
              {activeTab === 'helpers' && <HelperMarketplaceView language={language} />}
              {activeTab === 'partnerships' && <PartnershipView language={language} />}
              {activeTab === 'ai' && <AIChatView language={language} />}
              {activeTab === 'security' && <SecurityCenterView language={language} />}
              {activeTab === 'profile' && <ProfileView userProfile={userProfile} setUserProfile={setUserProfile} language={language} currentUser={currentUser} setCurrentUser={setCurrentUser} theme={theme} setTheme={setTheme} />}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Mobile Bottom Navigation */}
        <nav className="md:hidden h-16 bg-white dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 flex items-center justify-around px-2 shadow-lg z-20 transition-colors">
          {primaryMobileNav.map((item) => (
            <motion.button
              key={item.id}
              whileTap={{ scale: 0.88 }}
              onClick={() => {
                setActiveTab(item.id as Tab);
                setIsMobileMoreOpen(false);
              }}
              className={cn(
                "flex flex-col items-center gap-1 p-1.5 rounded-xl transition-all relative",
                activeTab === item.id ? "text-primary dark:text-emerald-400 font-bold" : "text-stone-400 dark:text-stone-500 hover:text-stone-600 dark:hover:text-stone-300"
              )}
            >
              <item.icon size={20} />
              <span className="text-[10px]">{item.label}</span>
              {activeTab === item.id && (
                <motion.div 
                  layoutId="mobileActiveDot"
                  className="absolute -bottom-1 w-1.5 h-1.5 bg-orange-500 rounded-full" 
                />
              )}
            </motion.button>
          ))}

          {/* More Menu Button */}
          <motion.button
            whileTap={{ scale: 0.88 }}
            onClick={() => setIsMobileMoreOpen(!isMobileMoreOpen)}
            className={cn(
              "flex flex-col items-center gap-1 p-1.5 rounded-xl transition-all relative",
              isMobileMoreOpen || moreNavItems.some(m => m.id === activeTab) ? "text-primary dark:text-emerald-400 font-bold" : "text-stone-400 dark:text-stone-500"
            )}
          >
            <div className="w-5 h-5 flex items-center justify-center rounded-lg bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300">
              <span className="text-xs font-bold">+</span>
            </div>
            <span className="text-[10px]">{t.more}</span>
            {moreNavItems.some(m => m.id === activeTab) && (
              <div className="absolute -bottom-1 w-1.5 h-1.5 bg-orange-500 rounded-full" />
            )}
          </motion.button>
        </nav>

        {/* Mobile "More" Drawer */}
        <AnimatePresence>
          {isMobileMoreOpen && (
            <div className="fixed inset-0 z-50 md:hidden flex flex-col justify-end">
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsMobileMoreOpen(false)}
                className="absolute inset-0 bg-black/50 backdrop-blur-sm"
              />
              <motion.div 
                initial={{ y: "100%", rotateX: 15 }}
                animate={{ y: 0, rotateX: 0 }}
                exit={{ y: "100%", rotateX: 15 }}
                transition={{ type: "spring", damping: 25, stiffness: 250 }}
                className="bg-white dark:bg-stone-900 w-full rounded-t-3xl p-6 shadow-2xl relative z-10 transform-style-3d border-t border-stone-200 dark:border-stone-800 text-stone-900 dark:text-stone-100"
              >
                <div className="w-12 h-1 bg-stone-300 dark:bg-stone-700 rounded-full mx-auto mb-6" />
                <div className="flex justify-between items-center mb-4">
                  <h3 className="font-bold text-stone-800 dark:text-stone-100 text-base">{t.more} Services</h3>
                  <button onClick={() => setIsMobileMoreOpen(false)} className="text-stone-400 p-1"><X size={20} /></button>
                </div>

                <div className="grid grid-cols-2 gap-3 mb-6">
                  {moreNavItems.map((item) => (
                    <motion.button
                      key={item.id}
                      whileHover={{ scale: 1.03, y: -2 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => {
                        setActiveTab(item.id as Tab);
                        setIsMobileMoreOpen(false);
                      }}
                      className={cn(
                        "flex items-center gap-3 p-3.5 rounded-2xl border text-xs font-bold transition-all shadow-sm",
                        activeTab === item.id 
                          ? "bg-primary text-white border-primary shadow-lg shadow-primary/20" 
                          : "bg-stone-50 dark:bg-stone-800 border-stone-200/80 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700"
                      )}
                    >
                      <item.icon size={18} />
                      <span>{item.label}</span>
                    </motion.button>
                  ))}
                </div>

                {/* Mobile Theme Switcher */}
                <div className="p-4 bg-stone-100 dark:bg-stone-800/80 rounded-2xl flex items-center justify-between mb-3 border border-stone-200/60 dark:border-stone-700/60">
                  <span className="text-xs font-bold text-stone-600 dark:text-stone-300">{t.themeSettings}:</span>
                  <div className="flex bg-white dark:bg-stone-900 p-1 rounded-xl border border-stone-200 dark:border-stone-700 shadow-sm gap-1">
                    <button
                      onClick={() => setTheme('light')}
                      className={cn(
                        "px-2.5 py-1 text-xs font-bold rounded-lg transition-all flex items-center gap-1",
                        theme === 'light' ? "bg-orange-500 text-white shadow-sm" : "text-stone-600 dark:text-stone-400"
                      )}
                    >
                      <Sun size={12} /> Light
                    </button>
                    <button
                      onClick={() => setTheme('dark')}
                      className={cn(
                        "px-2.5 py-1 text-xs font-bold rounded-lg transition-all flex items-center gap-1",
                        theme === 'dark' ? "bg-orange-500 text-white shadow-sm" : "text-stone-600 dark:text-stone-400"
                      )}
                    >
                      <Moon size={12} /> Dark
                    </button>
                    <button
                      onClick={() => setTheme('system')}
                      className={cn(
                        "px-2.5 py-1 text-xs font-bold rounded-lg transition-all flex items-center gap-1",
                        theme === 'system' ? "bg-orange-500 text-white shadow-sm" : "text-stone-600 dark:text-stone-400"
                      )}
                    >
                      <Laptop size={12} /> Auto
                    </button>
                  </div>
                </div>

                {/* Mobile Language Switcher inside drawer */}
                <div className="p-4 bg-stone-100 dark:bg-stone-800/80 rounded-2xl flex items-center justify-between border border-stone-200/60 dark:border-stone-700/60">
                  <span className="text-xs font-bold text-stone-600 dark:text-stone-300">{t.selectLanguage}:</span>
                  <div className="flex bg-white dark:bg-stone-900 p-1 rounded-xl border border-stone-200 dark:border-stone-700 shadow-sm">
                    {(['en', 'hi', 'mr'] as Language[]).map((lang) => (
                      <button
                        key={lang}
                        onClick={() => setLanguage(lang)}
                        className={cn(
                          "px-3 py-1 text-xs font-bold rounded-lg transition-all",
                          language === lang ? "bg-primary text-white shadow-sm" : "text-stone-600 dark:text-stone-400"
                        )}
                      >
                        {lang === 'en' ? 'English' : lang === 'hi' ? 'हिंदी' : 'मराठी'}
                      </button>
                    ))}
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

// --- Sub-Views ---

function DashboardView({ language, onAction, weather }: { language: Language, onAction: (tab: Tab) => void, weather: any }) {
  const t = translations[language];

  return (
    <div className="space-y-6">
      {/* Weather & Alerts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <motion.div 
          whileHover={{ scale: 1.02, rotateY: 2, rotateX: -2 }}
          transition={{ type: "spring", stiffness: 300 }}
          className={cn(
            "bg-gradient-to-br from-emerald-600 via-green-600 to-teal-700 rounded-3xl p-6 text-white shadow-xl shadow-green-900/10 relative overflow-hidden transform-style-3d cursor-pointer",
            weather?.alerts?.length > 0 ? "lg:col-span-2" : "lg:col-span-3"
          )}
        >
          <div className="relative z-10 transform-style-3d">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-green-100 font-semibold mb-1 text-sm">{t.currentWeather}</p>
                <h3 className="text-4xl font-extrabold mb-1 tracking-tight">{weather?.temp || '28'}°C</h3>
                <p className="text-green-100 font-medium text-sm">{weather?.condition || 'Sunny & Clear'}</p>
              </div>
              <div className="text-right">
                <p className="text-green-100 text-sm font-bold">Satara, MH</p>
                <p className="text-xs opacity-80">Today</p>
              </div>
            </div>
            
            <div className="grid grid-cols-3 gap-3 mt-8">
              <div className="bg-white/15 backdrop-blur-md rounded-2xl p-3 flex flex-col items-center border border-white/20">
                <CloudRain size={20} className="mb-1 opacity-90" />
                <span className="text-[10px] uppercase font-bold text-green-100 opacity-80">Rain</span>
                <span className="font-extrabold text-sm">{weather?.rainProbability || '10%'}</span>
              </div>
              <div className="bg-white/15 backdrop-blur-md rounded-2xl p-3 flex flex-col items-center border border-white/20">
                <Droplets size={20} className="mb-1 opacity-90" />
                <span className="text-[10px] uppercase font-bold text-green-100 opacity-80">Humidity</span>
                <span className="font-extrabold text-sm">{weather?.humidity || '62%'}</span>
              </div>
              <div className="bg-white/15 backdrop-blur-md rounded-2xl p-3 flex flex-col items-center border border-white/20">
                <Wind size={20} className="mb-1 opacity-90" />
                <span className="text-[10px] uppercase font-bold text-green-100 opacity-80">Wind</span>
                <span className="font-extrabold text-sm">{weather?.windSpeed || '12 km/h'}</span>
              </div>
            </div>
          </div>
          <div className="absolute -right-10 -top-10 w-48 h-48 bg-white/10 rounded-full blur-3xl pointer-events-none"></div>
          <div className="absolute -left-10 -bottom-10 w-48 h-48 bg-teal-400/20 rounded-full blur-3xl pointer-events-none"></div>
        </motion.div>

        {weather?.alerts?.length > 0 && (
          <motion.div 
            whileHover={{ scale: 1.02 }}
            className="bg-white dark:bg-stone-900 rounded-3xl p-6 border border-stone-200 dark:border-stone-800 shadow-sm"
          >
            <div className="flex items-center gap-2 mb-4">
              <AlertTriangle className="text-orange-500" size={20} />
              <h3 className="font-bold text-stone-800 dark:text-stone-100">{t.weatherAlerts}</h3>
            </div>
            <div className="space-y-3">
              {weather.alerts.map((alert: any) => (
                <div key={alert.id} className="p-3 bg-orange-50 dark:bg-orange-950/30 border border-orange-100 dark:border-orange-800/50 rounded-2xl">
                  <div className="flex justify-between items-start mb-1">
                    <span className="text-xs font-bold text-orange-700 dark:text-orange-400 uppercase">{alert.type}</span>
                    <span className={cn(
                      "px-2 py-0.5 rounded-full text-[8px] font-bold uppercase",
                      alert.severity === 'High' ? "bg-red-100 dark:bg-red-950/80 text-red-600 dark:text-red-400" : "bg-orange-100 dark:bg-orange-900/50 text-orange-600 dark:text-orange-300"
                    )}>
                      {alert.severity}
                    </span>
                  </div>
                  <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">{alert.message}</p>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </div>

      {/* Nearby Marketplace Section */}
      <motion.div 
        whileHover={{ y: -2 }}
        className="bg-white dark:bg-stone-900 p-6 rounded-3xl border border-stone-200 dark:border-stone-800 shadow-sm"
      >
        <div className="flex justify-between items-center mb-6">
          <h3 className="font-bold text-stone-800 dark:text-stone-100 flex items-center gap-2">
            <ShoppingBag size={20} className="text-orange-500" /> {language === 'hi' ? 'आपके पास का बाज़ार' : language === 'mr' ? 'तुमच्या जवळची बाजारपेठ' : 'Marketplace Near You'}
          </h3>
          <button 
            onClick={() => onAction('marketplace')}
            className="text-xs font-bold text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1"
          >
            View All <ChevronRight size={14} />
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <NearbyMarketplaceItems />
        </div>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white dark:bg-stone-900 p-6 rounded-3xl border border-stone-200 dark:border-stone-800 shadow-sm">
            <h3 className="font-bold text-stone-800 dark:text-stone-100 mb-6 flex items-center gap-2">
              <Sprout size={20} className="text-primary dark:text-emerald-400" /> {t.myFarmSchedule}
            </h3>
            <div className="space-y-3">
              <motion.div 
                whileHover={{ x: 4 }}
                className="flex items-center justify-between p-3.5 bg-stone-50 dark:bg-stone-800/80 rounded-2xl border border-stone-100 dark:border-stone-700/60"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-orange-100 dark:bg-orange-950/80 text-orange-700 dark:text-orange-400 flex items-center justify-center font-bold text-xs">1</div>
                  <div>
                    <p className="font-bold text-stone-800 dark:text-stone-100 text-sm">
                      {language === 'hi' ? 'उर्वरक का उपयोग (NPK 19:19:19)' : language === 'mr' ? 'खत वापर (NPK 19:19:19)' : 'Fertilizer Application (NPK 19:19:19)'}
                    </p>
                    <p className="text-[10px] text-stone-400">Wheat • 5 Acres</p>
                  </div>
                </div>
                <span className="text-xs font-bold text-orange-600 dark:text-orange-400 bg-orange-500/10 dark:bg-orange-500/20 px-3 py-1 rounded-full">Mar 05</span>
              </motion.div>

              <motion.div 
                whileHover={{ x: 4 }}
                className="flex items-center justify-between p-3.5 bg-stone-50 dark:bg-stone-800/80 rounded-2xl border border-stone-100 dark:border-stone-700/60"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-400 flex items-center justify-center font-bold text-xs">2</div>
                  <div>
                    <p className="font-bold text-stone-800 dark:text-stone-100 text-sm">
                      {language === 'hi' ? 'सिंचाई (पानी का पंप जांचें)' : language === 'mr' ? 'सिंचन (पाण्याचा पंप तपासा)' : 'Irrigation Check'}
                    </p>
                    <p className="text-[10px] text-stone-400">Rice • 3 Acres</p>
                  </div>
                </div>
                <span className="text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-500/10 dark:bg-blue-500/20 px-3 py-1 rounded-full">Mar 08</span>
              </motion.div>

              <motion.div 
                whileHover={{ x: 4 }}
                className="flex items-center justify-between p-3.5 bg-stone-50 dark:bg-stone-800/80 rounded-2xl border border-stone-100 dark:border-stone-700/60 opacity-60"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-stone-200 dark:bg-stone-700 text-stone-600 dark:text-stone-300 flex items-center justify-center font-bold text-xs">✓</div>
                  <div>
                    <p className="font-bold text-stone-800 dark:text-stone-100 text-sm line-through">
                      {language === 'hi' ? 'खरपतवार नियंत्रण' : language === 'mr' ? 'तण नियंत्रण' : 'Weeding'}
                    </p>
                    <p className="text-[10px] text-stone-400">Sugarcane • 4 Acres</p>
                  </div>
                </div>
                <span className="text-xs font-bold text-stone-500 bg-stone-200/80 dark:bg-stone-700 px-3 py-1 rounded-full">Done</span>
              </motion.div>
            </div>
          </div>
        </div>
        
        <div className="space-y-6">
          <div className="bg-white dark:bg-stone-900 p-6 rounded-3xl border border-stone-200 dark:border-stone-800 shadow-sm">
            <h3 className="font-bold text-stone-800 dark:text-stone-100 mb-4">{t.quickActions}</h3>
            <div className="grid grid-cols-2 gap-3">
              <ActionButton icon={Plus} label={t.addCrop} onClick={() => onAction('farm')} />
              <ActionButton icon={Truck} label={t.rentTractor} onClick={() => onAction('machines')} />
              <ActionButton icon={Users} label={t.hireLabor} onClick={() => onAction('helpers')} />
              <ActionButton icon={Handshake} label={t.partnerUp} onClick={() => onAction('partnerships')} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function FarmManagementView({ language }: { language: Language }) {
  const [subTab, setSubTab] = useState<'inventory' | 'ledger' | 'details' | 'ai' | 'doctors'>('inventory');
  const [selectedCrop, setSelectedCrop] = useState<any>(null);
  const [isAddingCrop, setIsAddingCrop] = useState(false);
  const [newCrop, setNewCrop] = useState({ name: '', variety: '', area: '', date: '' });
  const t = translations[language];

  const [transactions, setTransactions] = useState([
    { id: '1', date: '2026-02-15', type: 'expense', category: 'Seeds', amount: 5000, note: 'Wheat seeds for 5 acres' },
    { id: '2', date: '2026-02-20', type: 'income', category: 'Sale', amount: 15000, note: 'Sold old stock of corn' },
    { id: '3', date: '2026-01-10', type: 'expense', category: 'Fertilizer', amount: 3500, note: 'Urea and DAP' },
  ]);
  const [isAddingTransaction, setIsAddingTransaction] = useState(false);
  const [newTransaction, setNewTransaction] = useState({ date: '', type: 'expense', category: '', amount: '', note: '' });
  
  const [farmDetails, setFarmDetails] = useState({
    name: 'Green Valley Farm',
    location: 'Satara, Maharashtra',
    totalArea: '10 Acres',
    soilType: 'Black Cotton Soil',
    waterSource: 'Borewell & Canal',
    notes: 'Primary focus on wheat and rice rotation. Planning to add organic section next year.'
  });

  const [crops, setCrops] = useState([
    { 
      id: '1',
      name: 'Wheat', 
      variety: 'HD-2967',
      area: '5 Acres', 
      date: 'Oct 2025', 
      status: 'Healthy', 
      stage: 'Tillering',
      investment: '₹12,500',
      expectedYield: '25 Quintals/Acre',
      img: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&q=80&w=400',
      marketPrices: [
        { area: 'Satara Mandi', price: '₹2,125/q', trend: 'up' },
        { area: 'Karad Mandi', price: '₹2,100/q', trend: 'stable' },
        { area: 'Pune Mandi', price: '₹2,150/q', trend: 'up' },
      ],
      tasks: [
        { title: 'Fertilizer Application', date: 'Mar 5', completed: false },
        { title: 'Irrigation', date: 'Mar 8', completed: false },
      ]
    },
    { 
      id: '2',
      name: 'Rice', 
      variety: 'Indrayani',
      area: '3 Acres', 
      date: 'Nov 2025', 
      status: 'Needs Water', 
      stage: 'Vegetative',
      investment: '₹8,000',
      expectedYield: '20 Quintals/Acre',
      img: 'https://images.unsplash.com/photo-1536633100342-99882299868e?auto=format&fit=crop&q=80&w=400',
      marketPrices: [
        { area: 'Satara Mandi', price: '₹1,940/q', trend: 'down' },
        { area: 'Karad Mandi', price: '₹1,950/q', trend: 'stable' },
        { area: 'Kolhapur Mandi', price: '₹1,980/q', trend: 'up' },
      ],
      tasks: [
        { title: 'Weeding', date: 'Mar 2', completed: true },
        { title: 'Pest Control', date: 'Mar 10', completed: false },
      ]
    }
  ]);

  const handleAddCrop = (e: React.FormEvent) => {
    e.preventDefault();
    const crop = {
      ...newCrop,
      id: Date.now().toString(),
      status: 'Healthy',
      stage: 'Sowing',
      investment: '₹0',
      expectedYield: 'TBD',
      img: 'https://images.unsplash.com/photo-1464226184884-fa280b87c399?auto=format&fit=crop&q=80&w=400',
      marketPrices: [],
      tasks: []
    };
    setCrops([...crops, crop]);
    setIsAddingCrop(false);
    setNewCrop({ name: '', variety: '', area: '', date: '' });
  };

  const handleAddTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    const transaction = {
      ...newTransaction,
      id: Date.now().toString(),
      amount: Number(newTransaction.amount)
    };
    setTransactions([transaction, ...transactions]);
    setIsAddingTransaction(false);
    setNewTransaction({ date: '', type: 'expense', category: '', amount: '', note: '' });
  };

  const totals = transactions.reduce((acc, curr) => {
    if (curr.type === 'income') acc.income += curr.amount;
    else acc.expense += curr.amount;
    return acc;
  }, { income: 0, expense: 0 });

  return (
    <div className="space-y-6">
      {/* Sub-Tabs Navigation */}
      <div className="flex p-1 bg-stone-100 rounded-2xl w-fit overflow-x-auto max-w-full">
        <button 
          onClick={() => setSubTab('inventory')}
          className={cn(
            "px-4 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2 whitespace-nowrap",
            subTab === 'inventory' ? "bg-white text-primary shadow-sm" : "text-stone-500 hover:text-stone-700"
          )}
        >
          <Sprout size={18} /> Crop Inventory
        </button>
        <button 
          onClick={() => setSubTab('ledger')}
          className={cn(
            "px-4 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2 whitespace-nowrap",
            subTab === 'ledger' ? "bg-white text-primary shadow-sm" : "text-stone-500 hover:text-stone-700"
          )}
        >
          <Wallet size={18} /> Farm Ledger
        </button>
        <button 
          onClick={() => setSubTab('details')}
          className={cn(
            "px-4 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2 whitespace-nowrap",
            subTab === 'details' ? "bg-white text-primary shadow-sm" : "text-stone-500 hover:text-stone-700"
          )}
        >
          <FileText size={18} /> Farm Details
        </button>
        <button 
          onClick={() => setSubTab('ai')}
          className={cn(
            "px-4 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2 whitespace-nowrap",
            subTab === 'ai' ? "bg-white text-primary shadow-sm" : "text-stone-500 hover:text-stone-700"
          )}
        >
          <Bot size={18} /> AI Assistant
        </button>
        <button 
          onClick={() => setSubTab('doctors')}
          className={cn(
            "px-4 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2 whitespace-nowrap",
            subTab === 'doctors' ? "bg-white text-primary shadow-sm" : "text-stone-500 hover:text-stone-700"
          )}
        >
          <User size={18} /> Farm Doctors
        </button>
      </div>

      {subTab === 'inventory' && (
        <>
          <div className="flex justify-between items-center">
            <h2 className="text-2xl font-bold text-stone-800">Farm Inventory</h2>
            <button 
              onClick={() => setIsAddingCrop(true)}
              className="bg-primary text-white px-4 py-2 rounded-xl flex items-center gap-2 text-sm font-medium"
            >
              <Plus size={18} /> Add New Crop
            </button>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {crops.map((crop, i) => (
              <div 
                key={i} 
                onClick={() => setSelectedCrop(crop)}
                className="bg-white rounded-2xl overflow-hidden border border-stone-200 shadow-sm flex cursor-pointer hover:border-primary/30 transition-all group"
              >
                <div className="w-32 h-full relative overflow-hidden">
                  <img src={crop.img} className="w-full h-full object-cover transition-transform group-hover:scale-110" alt={crop.name} />
                </div>
                <div className="p-4 flex-1">
                  <div className="flex justify-between items-start mb-2">
                    <h3 className="font-bold text-lg">{crop.name}</h3>
                    <span className={cn(
                      "px-2 py-1 text-[10px] font-bold rounded-lg uppercase",
                      crop.status === 'Healthy' ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"
                    )}>{crop.status}</span>
                  </div>
                  <div className="space-y-1 text-sm text-stone-500">
                    <p>Area: {crop.area}</p>
                    <p>Variety: {crop.variety}</p>
                  </div>
                  <div className="mt-4 flex gap-2">
                    <button className="flex-1 py-2 bg-primary/10 text-primary rounded-lg text-xs font-bold">Details</button>
                    <button className="flex-1 py-2 bg-stone-100 rounded-lg text-xs font-bold" onClick={(e) => e.stopPropagation()}>Edit</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {subTab === 'ledger' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h2 className="text-2xl font-bold text-stone-800">Financial Ledger</h2>
            <button 
              onClick={() => setIsAddingTransaction(true)}
              className="bg-primary text-white px-4 py-2 rounded-xl flex items-center gap-2 text-sm font-medium"
            >
              <Plus size={18} /> Add Transaction
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm">
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-emerald-100 text-emerald-600 rounded-xl">
                  <ArrowUpCircle size={20} />
                </div>
                <span className="text-xs font-bold text-stone-400 uppercase">Total Income</span>
              </div>
              <p className="text-2xl font-bold text-emerald-600">₹{totals.income.toLocaleString()}</p>
            </div>
            <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm">
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-red-100 text-red-600 rounded-xl">
                  <ArrowDownCircle size={20} />
                </div>
                <span className="text-xs font-bold text-stone-400 uppercase">Total Expense</span>
              </div>
              <p className="text-2xl font-bold text-red-600">₹{totals.expense.toLocaleString()}</p>
            </div>
            <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm">
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-blue-100 text-blue-600 rounded-xl">
                  <Wallet size={20} />
                </div>
                <span className="text-xs font-bold text-stone-400 uppercase">Net Profit</span>
              </div>
              <p className={cn(
                "text-2xl font-bold",
                totals.income - totals.expense >= 0 ? "text-emerald-600" : "text-red-600"
              )}>
                ₹{(totals.income - totals.expense).toLocaleString()}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-stone-200 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-stone-100 flex justify-between items-center">
              <h3 className="font-bold text-stone-800 flex items-center gap-2">
                <History size={20} className="text-primary" /> Recent Transactions
              </h3>
            </div>
            <div className="divide-y divide-stone-100">
              {transactions.length > 0 ? (
                transactions.map((t) => (
                  <div key={t.id} className="p-4 flex items-center justify-between hover:bg-stone-50 transition-colors">
                    <div className="flex items-center gap-4">
                      <div className={cn(
                        "p-2 rounded-xl",
                        t.type === 'income' ? "bg-emerald-100 text-emerald-600" : "bg-red-100 text-red-600"
                      )}>
                        {t.type === 'income' ? <ArrowUpCircle size={20} /> : <ArrowDownCircle size={20} />}
                      </div>
                      <div>
                        <p className="font-bold text-stone-800">{t.category}</p>
                        <p className="text-xs text-stone-400">{t.date} • {t.note}</p>
                      </div>
                    </div>
                    <p className={cn(
                      "font-bold",
                      t.type === 'income' ? "text-emerald-600" : "text-red-600"
                    )}>
                      {t.type === 'income' ? '+' : '-'} ₹{t.amount.toLocaleString()}
                    </p>
                  </div>
                ))
              ) : (
                <div className="p-12 text-center text-stone-400">
                  <p>No transactions recorded yet.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === 'details' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h2 className="text-2xl font-bold text-stone-800">Farm Details</h2>
            <button className="text-primary text-sm font-bold hover:underline">Edit Details</button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm space-y-4">
              <div>
                <label className="text-xs font-bold text-stone-400 uppercase">Farm Name</label>
                <p className="text-lg font-bold text-stone-800">{farmDetails.name}</p>
              </div>
              <div>
                <label className="text-xs font-bold text-stone-400 uppercase">Location</label>
                <p className="text-stone-600 flex items-center gap-1"><MapPin size={16} /> {farmDetails.location}</p>
              </div>
              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-stone-100">
                <div>
                  <label className="text-xs font-bold text-stone-400 uppercase">Total Area</label>
                  <p className="font-bold text-stone-800">{farmDetails.totalArea}</p>
                </div>
                <div>
                  <label className="text-xs font-bold text-stone-400 uppercase">Soil Type</label>
                  <p className="font-bold text-stone-800">{farmDetails.soilType}</p>
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm space-y-4">
              <div>
                <label className="text-xs font-bold text-stone-400 uppercase">Water Source</label>
                <p className="font-bold text-stone-800">{farmDetails.waterSource}</p>
              </div>
              <div>
                <label className="text-xs font-bold text-stone-400 uppercase">General Notes</label>
                <div className="p-4 bg-stone-50 rounded-2xl border border-stone-100 mt-2">
                  <p className="text-sm text-stone-600 leading-relaxed italic">"{farmDetails.notes}"</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'ai' && (
        <div className="h-[calc(100vh-200px)]">
          <AIChatView language={language} />
        </div>
      )}

      {subTab === 'doctors' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h2 className="text-2xl font-bold text-stone-800">Nearby Farm Specialists</h2>
            <p className="text-stone-500 text-sm">Get expert advice for your crops</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              { name: 'Dr. Ramesh Patil', spec: 'Crop Disease Specialist', exp: '15 yrs', dist: '12 km', phone: '+91 9876543210', avail: '9 AM - 5 PM' },
              { name: 'Dr. Sunita Sharma', spec: 'Soil Health Expert', exp: '8 yrs', dist: '18 km', phone: '+91 9876543211', avail: '10 AM - 4 PM' },
              { name: 'Dr. Anil Kumar', spec: 'Pest Control Advisor', exp: '20 yrs', dist: '25 km', phone: '+91 9876543212', avail: '8 AM - 6 PM' }
            ].map((doc, i) => (
              <div key={i} className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm">
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center text-primary">
                    <User size={24} />
                  </div>
                  <div>
                    <h3 className="font-bold text-stone-800">{doc.name}</h3>
                    <p className="text-xs text-stone-500">{doc.spec}</p>
                  </div>
                </div>
                <div className="space-y-2 mb-6">
                  <p className="text-sm text-stone-600 flex items-center gap-2"><Star size={14} className="text-amber-500" /> {doc.exp} Experience</p>
                  <p className="text-sm text-stone-600 flex items-center gap-2"><MapPin size={14} className="text-stone-400" /> {doc.dist} away</p>
                  <p className="text-sm text-stone-600 flex items-center gap-2"><Clock size={14} className="text-stone-400" /> {doc.avail}</p>
                </div>
                <div className="flex gap-2">
                  <a href={`tel:${doc.phone}`} className="flex-1 py-3 bg-primary text-white rounded-xl font-bold text-center text-sm shadow-lg shadow-primary/20 flex items-center justify-center gap-2">
                    <Phone size={16} /> Call Now
                  </a>
                  <a href={`https://wa.me/${doc.phone.replace(/[^0-9]/g, '')}`} target="_blank" rel="noreferrer" className="flex-1 py-3 bg-green-500 text-white rounded-xl font-bold text-center text-sm shadow-lg shadow-green-500/20 flex items-center justify-center gap-2">
                    <MessageCircle size={16} /> WhatsApp
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Transaction Modal */}
      <AnimatePresence>
        {isAddingTransaction && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl"
            >
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-bold text-stone-800">Add Transaction</h3>
                <button onClick={() => setIsAddingTransaction(false)} className="text-stone-400"><X size={24} /></button>
              </div>
              <form onSubmit={handleAddTransaction} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-500 uppercase">Type</label>
                    <select 
                      value={newTransaction.type}
                      onChange={(e) => setNewTransaction({ ...newTransaction, type: e.target.value as 'income' | 'expense' })}
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                    >
                      <option value="expense">Expense</option>
                      <option value="income">Income</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-500 uppercase">Date</label>
                    <input 
                      type="date" 
                      required
                      value={newTransaction.date}
                      onChange={(e) => setNewTransaction({ ...newTransaction, date: e.target.value })}
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-500 uppercase">Category</label>
                  <input 
                    type="text" 
                    required
                    value={newTransaction.category}
                    onChange={(e) => setNewTransaction({ ...newTransaction, category: e.target.value })}
                    placeholder="e.g. Seeds, Fertilizer, Sale" 
                    className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-500 uppercase">Amount (₹)</label>
                  <input 
                    type="number" 
                    required
                    value={newTransaction.amount}
                    onChange={(e) => setNewTransaction({ ...newTransaction, amount: e.target.value })}
                    placeholder="0.00" 
                    className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-500 uppercase">Note</label>
                  <textarea 
                    value={newTransaction.note}
                    onChange={(e) => setNewTransaction({ ...newTransaction, note: e.target.value })}
                    placeholder="Optional details..." 
                    className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 h-20 resize-none"
                  />
                </div>
                <button type="submit" className="w-full py-3 bg-primary text-white rounded-xl font-bold shadow-lg shadow-primary/20 mt-2">
                  Save Transaction
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Crop Detail Modal */}
      <AnimatePresence>
        {selectedCrop && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white w-full max-w-2xl rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
            >
              <div className="relative h-48 sm:h-64">
                <img src={selectedCrop.img} className="w-full h-full object-cover" alt={selectedCrop.name} />
                <button 
                  onClick={() => setSelectedCrop(null)}
                  className="absolute top-4 right-4 p-2 bg-black/20 hover:bg-black/40 text-white rounded-full backdrop-blur-md transition-colors"
                >
                  <X size={24} />
                </button>
                <div className="absolute bottom-4 left-4 bg-white/90 backdrop-blur px-3 py-1.5 rounded-xl text-xs font-bold shadow-lg">
                  {selectedCrop.variety}
                </div>
              </div>

              <div className="p-6 overflow-y-auto">
                <div className="flex justify-between items-start mb-6">
                  <div>
                    <h2 className="text-2xl font-bold text-stone-800">{selectedCrop.name} Management</h2>
                    <p className="text-stone-500 text-sm mt-1">Planted on {selectedCrop.date} • {selectedCrop.area}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-stone-400 uppercase font-bold tracking-wider">Current Stage</p>
                    <p className="text-lg font-bold text-primary">{selectedCrop.stage}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-8">
                  <div className="bg-stone-50 p-3 rounded-xl border border-stone-100">
                    <p className="text-[10px] font-bold text-stone-400 uppercase mb-1">Investment</p>
                    <p className="font-bold text-stone-800">{selectedCrop.investment}</p>
                  </div>
                  <div className="bg-stone-50 p-3 rounded-xl border border-stone-100">
                    <p className="text-[10px] font-bold text-stone-400 uppercase mb-1">Exp. Yield</p>
                    <p className="font-bold text-stone-800">{selectedCrop.expectedYield}</p>
                  </div>
                  <div className="bg-stone-50 p-3 rounded-xl border border-stone-100 col-span-2 sm:col-span-1">
                    <p className="text-[10px] font-bold text-stone-400 uppercase mb-1">Health Status</p>
                    <p className="font-bold text-green-600">{selectedCrop.status}</p>
                  </div>
                </div>

                <div className="space-y-6 mb-8">
                  <div>
                    <h4 className="font-bold text-stone-800 mb-3 flex items-center gap-2">
                      <TrendingUp size={18} className="text-primary" /> Near Area Market Prices
                    </h4>
                    <div className="space-y-2">
                      {selectedCrop.marketPrices.map((m: any, idx: number) => (
                        <div key={idx} className="flex justify-between items-center p-3 bg-stone-50 rounded-xl border border-stone-100">
                          <span className="text-sm font-medium text-stone-700">{m.area}</span>
                          <div className="flex items-center gap-3">
                            <span className="text-sm font-bold text-stone-900">{m.price}</span>
                            {m.trend === 'up' ? <TrendingUp size={14} className="text-green-500" /> : 
                             m.trend === 'down' ? <TrendingUp size={14} className="text-red-500 rotate-180" /> :
                             <Clock size={14} className="text-stone-400" />}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h4 className="font-bold text-stone-800 mb-3 flex items-center gap-2">
                      <Calendar size={18} className="text-primary" /> Upcoming Tasks
                    </h4>
                    <div className="space-y-2">
                      {selectedCrop.tasks.map((t: any, idx: number) => (
                        <div key={idx} className="flex items-center gap-3 p-3 bg-white rounded-xl border border-stone-100">
                          <div className={cn(
                            "w-5 h-5 rounded-full border flex items-center justify-center",
                            t.completed ? "bg-primary border-primary text-white" : "border-stone-300"
                          )}>
                            {t.completed && <ShieldCheck size={12} />}
                          </div>
                          <div className="flex-1">
                            <p className={cn("text-sm font-medium", t.completed && "line-through text-stone-400")}>{t.title}</p>
                            <p className="text-[10px] text-stone-400">{t.date}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <button className="w-full py-4 bg-primary text-white rounded-2xl font-bold shadow-lg shadow-primary/20">
                  Generate Farm Bill Report
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Add Crop Modal */}
      <AnimatePresence>
        {isAddingCrop && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl"
            >
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-bold text-stone-800">Add New Crop</h3>
                <button onClick={() => setIsAddingCrop(false)} className="text-stone-400"><X size={24} /></button>
              </div>
              <form onSubmit={handleAddCrop} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-500 uppercase">Crop Name</label>
                  <input 
                    type="text" 
                    required
                    value={newCrop.name}
                    onChange={(e) => setNewCrop({ ...newCrop, name: e.target.value })}
                    placeholder="e.g. Wheat, Rice" 
                    className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-500 uppercase">Variety</label>
                  <input 
                    type="text" 
                    required
                    value={newCrop.variety}
                    onChange={(e) => setNewCrop({ ...newCrop, variety: e.target.value })}
                    placeholder="e.g. HD-2967" 
                    className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-500 uppercase">Area (Acres)</label>
                    <input 
                      type="text" 
                      required
                      value={newCrop.area}
                      onChange={(e) => setNewCrop({ ...newCrop, area: e.target.value })}
                      placeholder="e.g. 5 Acres" 
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-500 uppercase">Sowing Date</label>
                    <input 
                      type="month" 
                      required
                      value={newCrop.date}
                      onChange={(e) => setNewCrop({ ...newCrop, date: e.target.value })}
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                </div>
                <button type="submit" className="w-full py-4 bg-primary text-white rounded-2xl font-bold shadow-lg shadow-primary/20 mt-4">
                  Register Crop
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function MachineMarketplaceView({ language }: { language: Language }) {
  const [machines, setMachines] = useState<any[]>([]);
  const [selectedMachine, setSelectedMachine] = useState<any>(null);
  const [filterType, setFilterType] = useState('All Types');
  const [radiusFilter, setRadiusFilter] = useState<number>(50); // Default 50km
  const [isBooking, setIsBooking] = useState(false);
  const [isChatting, setIsChatting] = useState(false);
  const [chatMessage, setChatMessage] = useState('');
  const [chatHistory, setChatHistory] = useState<{sender: string, text: string, time: string}[]>([]);
  const [bookingData, setBookingData] = useState({ startDate: '', endDate: '' });
  const t = translations[language];

  useEffect(() => {
    fetch('/api/machines')
      .then(res => res.json())
      .then(data => {
        // Mock distance for demonstration (1 to 100 km)
        const withDistance = data.map((m: any) => ({
          ...m,
          distance: Math.floor(Math.random() * 80) + 5,
          price: Math.floor(Math.random() * 500) + 500 // Mock price per hour
        }));
        setMachines(withDistance);
      })
      .catch(err => console.error('Failed to fetch machines:', err));
  }, []);

  const filteredMachines = machines.filter(m => {
    const typeMatch = filterType === 'All Types' || m.type === filterType;
    const distanceMatch = m.distance <= radiusFilter;
    return typeMatch && distanceMatch;
  });

  const handleBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMachine) return;
    
    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          machine_id: selectedMachine.id,
          user_id: 'current-user',
          ...bookingData
        })
      });
      if (res.ok) {
        alert('Booking request sent successfully!');
        setIsBooking(false);
        setSelectedMachine(null);
      }
    } catch (err) {
      console.error('Booking failed:', err);
    }
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatMessage.trim()) return;
    const newMessage = {
      sender: 'me',
      text: chatMessage,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setChatHistory([...chatHistory, newMessage]);
    setChatMessage('');
    
    // Mock owner reply
    setTimeout(() => {
      setChatHistory(prev => [...prev, {
        sender: 'owner',
        text: `Hello! Yes, the ${selectedMachine?.name} is available. The rent is ₹${selectedMachine?.price}/hr.`,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }]);
    }, 1000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-stone-800">Rent Machines</h2>
          <p className="text-stone-500 text-sm">Book JCB, Tractors, and Trucks for your farm work</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-4 w-full sm:w-auto items-center">
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <span className="text-xs font-bold text-stone-500 whitespace-nowrap">Within {radiusFilter}km</span>
            <input 
              type="range" 
              min="5" 
              max="100" 
              value={radiusFilter}
              onChange={(e) => setRadiusFilter(Number(e.target.value))}
              className="w-full sm:w-32 accent-primary"
            />
          </div>
          <select 
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="bg-white border border-stone-200 rounded-xl px-3 py-2 text-sm focus:outline-none shadow-sm w-full sm:w-auto"
          >
            <option>All Types</option>
            <option>Tractor</option>
            <option>JCB</option>
            <option>Tempo/Truck</option>
            <option>Drone</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredMachines.map((m) => (
          <div 
            key={m.id} 
            onClick={() => {
              setSelectedMachine(m);
              setIsChatting(false);
              setIsBooking(false);
            }}
            className="bg-white rounded-3xl overflow-hidden border border-stone-200 shadow-sm group cursor-pointer hover:border-primary/30 transition-all"
          >
            <div className="relative h-48">
              <img src={m.photo_url || m.img} className="w-full h-full object-cover transition-transform group-hover:scale-105" alt={m.name} />
              <div className={cn(
                "absolute bottom-3 left-3 px-2 py-1 rounded-lg text-[10px] font-bold shadow-sm uppercase tracking-wider",
                m.status === 'Available' ? "bg-green-500 text-white" : 
                m.status === 'In Work' ? "bg-amber-500 text-white" : "bg-stone-500 text-white"
              )}>
                {m.status}
              </div>
              <div className="absolute top-3 right-3 bg-white/90 backdrop-blur px-2 py-1 rounded-lg text-[10px] font-bold text-primary shadow-sm">
                {m.type}
              </div>
            </div>
            <div className="p-5">
              <div className="flex justify-between items-start mb-1">
                <h3 className="font-bold text-stone-800 text-lg">{m.name}</h3>
                <span className="text-sm font-bold text-primary">₹{m.price}/hr</span>
              </div>
              <p className="text-xs text-stone-500 mb-4 line-clamp-1">{m.work_types}</p>
              
              <div className="flex items-center justify-between mt-4">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-stone-100 flex items-center justify-center text-stone-500">
                    <User size={16} />
                  </div>
                  <div className="text-[10px]">
                    <p className="font-bold text-stone-800">{m.owner_name}</p>
                    <p className="text-stone-400 flex items-center gap-1"><MapPin size={10} /> {m.distance} km away</p>
                  </div>
                </div>
                <button className="px-4 py-2 bg-primary text-white rounded-xl text-xs font-bold shadow-lg shadow-primary/20">
                  View Details
                </button>
              </div>
            </div>
          </div>
        ))}
        {filteredMachines.length === 0 && (
          <div className="col-span-full py-12 text-center text-stone-500">
            No machines found within {radiusFilter}km for the selected type.
          </div>
        )}
      </div>

      {/* Detail Modal */}
      <AnimatePresence>
        {selectedMachine && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white w-full max-w-2xl rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
            >
              <div className="relative h-64">
                <img src={selectedMachine.photo_url || selectedMachine.img} className="w-full h-full object-cover" alt={selectedMachine.name} />
                <button 
                  onClick={() => setSelectedMachine(null)}
                  className="absolute top-4 right-4 p-2 bg-black/20 hover:bg-black/40 text-white rounded-full backdrop-blur-md transition-colors"
                >
                  <X size={24} />
                </button>
              </div>

              <div className="p-6 overflow-y-auto">
                <div className="flex justify-between items-start mb-6">
                  <div>
                    <h2 className="text-2xl font-bold text-stone-800">{selectedMachine.name}</h2>
                    <p className="text-stone-500 flex items-center gap-1 text-sm mt-1">
                      <Truck size={14} /> {selectedMachine.type} • <MapPin size={14} /> {selectedMachine.distance} km away
                    </p>
                  </div>
                  <div className="text-right">
                    <div className={cn(
                      "px-3 py-1.5 rounded-xl text-xs font-bold shadow-sm uppercase tracking-widest inline-block mb-1",
                      selectedMachine.status === 'Available' ? "bg-green-500 text-white" : 
                      selectedMachine.status === 'In Work' ? "bg-amber-500 text-white" : "bg-stone-500 text-white"
                    )}>
                      {selectedMachine.status}
                    </div>
                    <p className="text-lg font-bold text-primary">₹{selectedMachine.price}/hr</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                  <div className="bg-stone-50 p-4 rounded-2xl border border-stone-100">
                    <h4 className="text-[10px] font-bold text-stone-400 uppercase mb-2">Work Types</h4>
                    <p className="text-sm text-stone-700 font-medium">{selectedMachine.work_types}</p>
                  </div>
                  <div className="bg-stone-50 p-4 rounded-2xl border border-stone-100">
                    <h4 className="text-[10px] font-bold text-stone-400 uppercase mb-2">Tools / Attachments</h4>
                    <p className="text-sm text-stone-700 font-medium">{selectedMachine.tools}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
                  <div className="flex items-center gap-3 p-4 bg-stone-50 rounded-2xl border border-stone-100">
                    <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                      <User size={20} />
                    </div>
                    <div>
                      <p className="text-xs text-stone-400">Owner</p>
                      <p className="font-bold text-stone-800">{selectedMachine.owner_name}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 p-4 bg-stone-50 rounded-2xl border border-stone-100">
                    <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center text-amber-600">
                      <Truck size={20} />
                    </div>
                    <div>
                      <p className="text-xs text-stone-400">Driver</p>
                      <p className="font-bold text-stone-800">{selectedMachine.driver_name}</p>
                    </div>
                  </div>
                </div>

                {!isBooking ? (
                  <div className="flex gap-3">
                    <button 
                      onClick={() => setIsBooking(true)}
                      className="flex-1 py-4 bg-primary text-white rounded-2xl font-bold shadow-lg shadow-primary/20"
                    >
                      Schedule Booking
                    </button>
                    <button 
                      onClick={() => {
                        setIsChatting(true);
                        setChatHistory([{
                          sender: 'owner',
                          text: `Hi! Are you interested in renting the ${selectedMachine.name}?`,
                          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        }]);
                      }}
                      className="flex-1 py-4 bg-stone-800 text-white rounded-2xl font-bold shadow-lg shadow-stone-800/20 flex items-center justify-center gap-2"
                    >
                      <MessageCircle size={20} /> Chat & Negotiate
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleBooking} className="space-y-4 bg-stone-50 p-6 rounded-3xl border border-stone-200">
                    <h4 className="font-bold text-stone-800">Schedule Your Work</h4>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-stone-400 uppercase">Start Date</label>
                        <input 
                          type="date" 
                          required
                          value={bookingData.startDate}
                          onChange={(e) => setBookingData({...bookingData, startDate: e.target.value})}
                          className="w-full bg-white border border-stone-200 rounded-xl px-4 py-2 text-sm focus:outline-none" 
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-stone-400 uppercase">End Date</label>
                        <input 
                          type="date" 
                          required
                          value={bookingData.endDate}
                          onChange={(e) => setBookingData({...bookingData, endDate: e.target.value})}
                          className="w-full bg-white border border-stone-200 rounded-xl px-4 py-2 text-sm focus:outline-none" 
                        />
                      </div>
                    </div>
                    <div className="flex gap-2 pt-2">
                      <button 
                        type="button"
                        onClick={() => setIsBooking(false)}
                        className="flex-1 py-3 bg-stone-200 text-stone-700 rounded-xl font-bold text-sm"
                      >
                        Cancel
                      </button>
                      <button 
                        type="submit"
                        className="flex-[2] py-3 bg-primary text-white rounded-xl font-bold text-sm shadow-lg shadow-primary/20"
                      >
                        Confirm Booking
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Chat Modal */}
      <AnimatePresence>
        {isChatting && selectedMachine && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white w-full max-w-md rounded-3xl overflow-hidden shadow-2xl flex flex-col h-[80vh]"
            >
              <div className="bg-primary p-4 text-white flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center">
                    <User size={20} />
                  </div>
                  <div>
                    <h3 className="font-bold">{selectedMachine.owner_name}</h3>
                    <p className="text-xs text-white/80">Owner of {selectedMachine.name}</p>
                  </div>
                </div>
                <button onClick={() => setIsChatting(false)} className="p-2 hover:bg-white/10 rounded-full transition-colors">
                  <X size={20} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-stone-50">
                <div className="text-center text-xs text-stone-400 my-2">Today</div>
                {chatHistory.map((msg, idx) => (
                  <div key={idx} className={cn(
                    "flex flex-col max-w-[80%]",
                    msg.sender === 'me' ? "ml-auto items-end" : "mr-auto items-start"
                  )}>
                    <div className={cn(
                      "px-4 py-2 rounded-2xl text-sm",
                      msg.sender === 'me' ? "bg-primary text-white rounded-tr-sm" : "bg-white border border-stone-200 text-stone-800 rounded-tl-sm"
                    )}>
                      {msg.text}
                    </div>
                    <span className="text-[10px] text-stone-400 mt-1">{msg.time}</span>
                  </div>
                ))}
              </div>

              <form onSubmit={handleSendMessage} className="p-4 bg-white border-t border-stone-100 flex gap-2">
                <input 
                  type="text" 
                  value={chatMessage}
                  onChange={(e) => setChatMessage(e.target.value)}
                  placeholder="Type a message..." 
                  className="flex-1 bg-stone-100 border-none rounded-full px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
                <button 
                  type="submit" 
                  disabled={!chatMessage.trim()}
                  className="w-10 h-10 bg-primary text-white rounded-full flex items-center justify-center disabled:opacity-50"
                >
                  <ChevronRight size={20} />
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function HelperMarketplaceView({ language }: { language: Language }) {
  const [selectedHelper, setSelectedHelper] = useState<any>(null);
  const t = translations[language];

  const helpers = [
    { 
      id: '1',
      name: 'Sunil & Team', 
      type: 'Ploughing', 
      rate: '₹400/day', 
      size: 4, 
      location: 'Village A', 
      experience: '15 Years',
      rating: 4.8,
      status: 'available',
      contact: '+91 98765 43210',
      description: 'Expert team for traditional and modern ploughing. We bring our own basic tools if needed.',
      img: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&q=80&w=400' 
    },
    { 
      id: '2',
      name: 'Anita Devi', 
      type: 'Sowing', 
      rate: '₹350/day', 
      size: 1, 
      location: 'Village B', 
      experience: '10 Years',
      rating: 4.9,
      status: 'busy',
      contact: '+91 98765 43211',
      description: 'Specialist in manual seed sowing and nursery management. Very meticulous work.',
      img: 'https://images.unsplash.com/photo-1595273670150-db0a3d37d482?auto=format&fit=crop&q=80&w=400' 
    },
  ];

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-stone-800">Farm Helpers</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {helpers.map((h, i) => (
          <div 
            key={i} 
            onClick={() => setSelectedHelper(h)}
            className="bg-white p-4 rounded-2xl border border-stone-200 shadow-sm flex gap-4 cursor-pointer hover:border-primary/30 transition-all"
          >
            <img src={h.img} className="w-24 h-24 rounded-xl object-cover" alt={h.name} />
            <div className="flex-1">
              <div className="flex justify-between items-start">
                <h3 className="font-bold text-stone-800">{h.name}</h3>
                <span className="text-primary font-bold">{h.rate}</span>
              </div>
              <p className="text-sm text-stone-500">{h.type} • Team of {h.size}</p>
              <div className="flex items-center gap-2 mt-1">
                <span className={cn(
                  "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase",
                  h.status === 'available' ? "bg-green-100 text-green-700" : "bg-stone-100 text-stone-500"
                )}>
                  {h.status}
                </span>
                <p className="text-xs text-stone-400 flex items-center gap-1">
                  <MapPin size={12} /> {h.location}
                </p>
              </div>
              <div className="mt-3 flex gap-2">
                <button className="flex-1 py-2 bg-primary text-white rounded-lg text-xs font-bold">View Profile</button>
                <button 
                  className="px-3 py-2 bg-stone-100 rounded-lg text-xs font-bold"
                  onClick={(e) => { e.stopPropagation(); window.open(`tel:${h.contact}`); }}
                >
                  <Phone size={14} />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Helper Detail Modal */}
      <AnimatePresence>
        {selectedHelper && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="bg-white w-full max-w-lg rounded-3xl overflow-hidden shadow-2xl flex flex-col"
            >
              <div className="p-6">
                <div className="flex justify-between items-start mb-6">
                  <div className="flex gap-4">
                    <img src={selectedHelper.img} className="w-20 h-20 rounded-2xl object-cover shadow-md" alt={selectedHelper.name} />
                    <div>
                      <h2 className="text-xl font-bold text-stone-800">{selectedHelper.name}</h2>
                      <p className="text-stone-500 text-sm">{selectedHelper.type} Expert</p>
                      <div className="flex items-center gap-1 mt-1">
                        <Star size={14} className="text-amber-500 fill-amber-500" />
                        <span className="text-sm font-bold">{selectedHelper.rating}</span>
                        <span className="text-stone-300 mx-1">|</span>
                        <span className="text-xs text-stone-500">{selectedHelper.experience} Exp.</span>
                      </div>
                    </div>
                  </div>
                  <button 
                    onClick={() => setSelectedHelper(null)}
                    className="p-2 text-stone-400 hover:text-stone-600 transition-colors"
                  >
                    <X size={24} />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-4 mb-6">
                  <div className="bg-stone-50 p-3 rounded-xl border border-stone-100">
                    <p className="text-[10px] font-bold text-stone-400 uppercase mb-1">Daily Rate</p>
                    <p className="font-bold text-primary">{selectedHelper.rate}</p>
                  </div>
                  <div className="bg-stone-50 p-3 rounded-xl border border-stone-100">
                    <p className="text-[10px] font-bold text-stone-400 uppercase mb-1">Team Size</p>
                    <p className="font-bold text-stone-800">{selectedHelper.size} Persons</p>
                  </div>
                </div>

                <div className="space-y-4 mb-8">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-stone-800">Availability</h4>
                    <span className={cn(
                      "px-3 py-1 rounded-full text-xs font-bold uppercase",
                      selectedHelper.status === 'available' ? "bg-green-100 text-green-700" : "bg-stone-100 text-stone-500"
                    )}>
                      {selectedHelper.status}
                    </span>
                  </div>
                  <p className="text-stone-600 text-sm leading-relaxed">
                    {selectedHelper.description}
                  </p>
                  <div className="flex items-center gap-2 text-sm text-stone-500">
                    <MapPin size={16} className="text-primary" />
                    <span>Based in {selectedHelper.location}</span>
                  </div>
                </div>

                <div className="flex gap-3">
                  <button className="flex-1 py-4 bg-primary text-white rounded-2xl font-bold shadow-lg shadow-primary/20">
                    Hire Now
                  </button>
                  <button 
                    onClick={() => window.open(`tel:${selectedHelper.contact}`)}
                    className="px-6 py-4 bg-stone-100 text-stone-800 rounded-2xl font-bold flex items-center gap-2"
                  >
                    <Phone size={20} /> Call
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

function PartnershipView({ language }: { language: Language }) {
  const [view, setView] = useState<'models' | 'marketplace' | 'register'>('models');
  const t = translations[language];

  const opportunities = [
    { id: '1', farmer: 'Anil Deshmukh', land: '15 Acres', location: 'Satara', type: 'Give Farm', model: '65-35', img: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&q=80&w=400' },
    { id: '2', farmer: 'Ganesh Patil', land: '50 Acres', location: 'Karad', type: 'Get Farm', model: '60-40', img: 'https://images.unsplash.com/photo-1595273670150-db0a3d37d482?auto=format&fit=crop&q=80&w=400' },
  ];

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-stone-800">Partnership Farming</h2>
          <p className="text-stone-500 text-sm">Collaborate for better yields and shared growth.</p>
        </div>
        <div className="flex bg-stone-100 p-1 rounded-xl">
          <button 
            onClick={() => setView('models')}
            className={cn("px-4 py-2 text-xs font-bold rounded-lg transition-all", view === 'models' ? "bg-white text-primary shadow-sm" : "text-stone-500")}
          >
            Models
          </button>
          <button 
            onClick={() => setView('marketplace')}
            className={cn("px-4 py-2 text-xs font-bold rounded-lg transition-all", view === 'marketplace' ? "bg-white text-primary shadow-sm" : "text-stone-500")}
          >
            Marketplace
          </button>
          <button 
            onClick={() => setView('register')}
            className={cn("px-4 py-2 text-xs font-bold rounded-lg transition-all", view === 'register' ? "bg-white text-primary shadow-sm" : "text-stone-500")}
          >
            Register
          </button>
        </div>
      </div>

      {view === 'models' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
          <div className="bg-white p-8 rounded-3xl border-2 border-primary/10 shadow-xl relative overflow-hidden">
            <div className="absolute top-0 right-0 bg-primary text-white px-4 py-1 rounded-bl-2xl text-xs font-bold">Popular</div>
            <h3 className="text-xl font-bold text-stone-800 mb-4">65-35 Model</h3>
            <ul className="space-y-3 mb-8 text-stone-600 text-sm">
              <li className="flex gap-2">✅ At least one village-level farm partner manages 100 acres</li>
              <li className="flex gap-2">✅ Partner provides machinery, seeds & workforce</li>
              <li className="flex gap-2">✅ Full farming operations covered</li>
              <li className="flex gap-2 font-bold text-primary">💰 65% to Owner | 35% to Partner</li>
            </ul>
            <button onClick={() => setView('register')} className="w-full py-3 bg-primary text-white rounded-xl font-bold">Register for this Model</button>
          </div>

          <div className="bg-white p-8 rounded-3xl border border-stone-200 shadow-sm">
            <h3 className="text-xl font-bold text-stone-800 mb-4">60-40 Model</h3>
            <ul className="space-y-3 mb-8 text-stone-600 text-sm">
              <li className="flex gap-2">✅ Designed for landowners who don't want to invest money</li>
              <li className="flex gap-2">✅ Partner handles all operations & expenses</li>
              <li className="flex gap-2">✅ Best for Job holders & NRIs</li>
              <li className="flex gap-2 font-bold text-primary">💰 60% to Owner | 40% to Partner</li>
            </ul>
            <button onClick={() => setView('register')} className="w-full py-3 bg-stone-100 text-stone-800 rounded-xl font-bold">Register for this Model</button>
          </div>
        </div>
      )}

      {view === 'marketplace' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
          {opportunities.map((opt) => (
            <div key={opt.id} className="bg-white p-4 rounded-2xl border border-stone-200 shadow-sm flex gap-4">
              <img src={opt.img} className="w-24 h-24 rounded-xl object-cover" alt={opt.farmer} />
              <div className="flex-1">
                <div className="flex justify-between items-start">
                  <h3 className="font-bold text-stone-800">{opt.farmer}</h3>
                  <span className={cn(
                    "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase",
                    opt.type === 'Give Farm' ? "bg-blue-100 text-blue-700" : "bg-emerald-100 text-emerald-700"
                  )}>
                    {opt.type}
                  </span>
                </div>
                <p className="text-sm text-stone-500">{opt.land} • {opt.model} Model</p>
                <p className="text-xs text-stone-400 mt-1 flex items-center gap-1">
                  <MapPin size={12} /> {opt.location}
                </p>
                <div className="mt-3 flex gap-2">
                  <button className="flex-1 py-2 bg-primary text-white rounded-lg text-xs font-bold">Connect</button>
                  <button className="px-3 py-2 bg-stone-100 rounded-lg text-xs font-bold">Details</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {view === 'register' && (
        <div className="bg-white p-6 md:p-8 rounded-3xl border border-stone-200 shadow-sm max-w-2xl mx-auto">
          <h3 className="text-xl font-bold text-stone-800 mb-6">Register for Partnership</h3>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); alert('Registration submitted successfully!'); setView('marketplace'); }}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-500 uppercase">I want to...</label>
                <select className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20">
                  <option>Give my farm for partnership</option>
                  <option>Manage others' farms (Partner)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-500 uppercase">Preferred Model</label>
                <select className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20">
                  <option>65-35 Model</option>
                  <option>60-40 Model</option>
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-500 uppercase">Land Size (Acres)</label>
              <input type="number" placeholder="e.g. 10" className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-500 uppercase">Location / Village</label>
              <input type="text" placeholder="Enter village name" className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-500 uppercase">Additional Details</label>
              <textarea placeholder="Describe your farm or your experience..." rows={3} className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
            <button type="submit" className="w-full py-4 bg-primary text-white rounded-2xl font-bold shadow-lg shadow-primary/20 mt-4">
              Submit Registration
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

function MarketplaceView({ language, initialView = 'browse' }: { language: Language, initialView?: 'browse' | 'sell' }) {
  const [items, setItems] = useState<any[]>([]);
  const [filteredItems, setFilteredItems] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [view, setView] = useState<'browse' | 'sell'>(initialView);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedItemForChat, setSelectedItemForChat] = useState<any>(null);
  const [newItem, setNewItem] = useState({
    name: '',
    category: 'Grains',
    price: '',
    quantity: '',
    seller: 'Felix Farmer', // Default to current user
    phone: '+91 98765 43210',
    location: 'Satara, MH',
    description: '',
    img: 'https://images.unsplash.com/photo-1464226184884-fa280b87c399?auto=format&fit=crop&q=80&w=400'
  });

  useEffect(() => {
    fetch('/api/marketplace')
      .then(res => res.json())
      .then(data => {
        setItems(data);
        setFilteredItems(data);
      })
      .catch(err => console.error('Failed to fetch marketplace:', err));
  }, []);

  useEffect(() => {
    const query = searchQuery.toLowerCase();
    const filtered = items.filter(item => 
      item.name.toLowerCase().includes(query) || 
      item.location.toLowerCase().includes(query) ||
      item.category.toLowerCase().includes(query)
    );
    setFilteredItems(filtered);
  }, [searchQuery, items]);

  const handleSell = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/marketplace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newItem)
      });
      if (res.ok) {
        const addedItem = await res.json();
        setItems([addedItem, ...items]);
        setView('browse');
        setNewItem({
          name: '',
          category: 'Grains',
          price: '',
          quantity: '',
          seller: 'Felix Farmer',
          phone: '+91 98765 43210',
          location: 'Satara, MH',
          description: '',
          img: 'https://images.unsplash.com/photo-1464226184884-fa280b87c399?auto=format&fit=crop&q=80&w=400'
        });
      }
    } catch (err) {
      console.error('Failed to post item:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-stone-800">Farm Marketplace</h2>
          <p className="text-stone-500 text-sm">Buy and sell farm products directly with local farmers</p>
        </div>
        <div className="flex bg-stone-100 p-1 rounded-xl w-full md:w-auto">
          <button 
            onClick={() => setView('browse')}
            className={cn("flex-1 md:flex-none px-4 py-2 text-xs font-bold rounded-lg transition-all", view === 'browse' ? "bg-white text-primary shadow-sm" : "text-stone-500")}
          >
            Browse
          </button>
          <button 
            onClick={() => setView('sell')}
            className={cn("flex-1 md:flex-none px-4 py-2 text-xs font-bold rounded-lg transition-all", view === 'sell' ? "bg-white text-primary shadow-sm" : "text-stone-500")}
          >
            Sell
          </button>
        </div>
      </div>

      {view === 'browse' && (
        <div className="space-y-6">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400" size={18} />
            <input 
              type="text" 
              placeholder="Search by product, location, or category..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-3 bg-white border border-stone-200 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 shadow-sm"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredItems.map((item) => (
              <div key={item.id} className="bg-white rounded-3xl border border-stone-200 shadow-sm overflow-hidden group">
                <div className="h-48 overflow-hidden relative">
                  <img src={item.img} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" alt={item.name} />
                  <div className="absolute top-4 right-4 bg-white/90 backdrop-blur-sm px-3 py-1 rounded-full text-[10px] font-bold text-primary uppercase shadow-sm">
                    {item.category}
                  </div>
                </div>
                <div className="p-5">
                  <div className="flex justify-between items-start mb-2">
                    <h3 className="font-bold text-stone-800 text-lg">{item.name}</h3>
                    <span className="text-primary font-bold">{item.price}</span>
                  </div>
                  <p className="text-xs text-stone-500 mb-4 line-clamp-2">{item.description}</p>
                  
                  <div className="flex items-center gap-2 text-[10px] text-stone-400 mb-4">
                    <MapPin size={12} /> {item.location} • <Users size={12} /> {item.seller}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <a 
                      href={`tel:${item.phone}`}
                      className="flex items-center justify-center gap-2 py-2.5 bg-primary text-white rounded-xl text-xs font-bold shadow-lg shadow-primary/20"
                    >
                      <Phone size={14} /> Call
                    </a>
                    <button 
                      onClick={() => setSelectedItemForChat(item)}
                      className="flex items-center justify-center gap-2 py-2.5 bg-stone-100 text-stone-700 rounded-xl text-xs font-bold"
                    >
                      <MessageCircle size={14} /> Chat
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
          {filteredItems.length === 0 && (
            <div className="text-center py-20 bg-white rounded-3xl border border-dashed border-stone-200">
              <ShoppingBag size={48} className="mx-auto text-stone-200 mb-4" />
              <p className="text-stone-500">No products found matching your search.</p>
            </div>
          )}
        </div>
      )}

      {view === 'sell' && (
        <div className="max-w-2xl mx-auto bg-white p-8 rounded-3xl border border-stone-200 shadow-sm">
          <h3 className="text-xl font-bold text-stone-800 mb-6">List Your Product</h3>
          <form onSubmit={handleSell} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-500 uppercase">Product Name</label>
                <input 
                  type="text" 
                  required
                  value={newItem.name}
                  onChange={(e) => setNewItem({...newItem, name: e.target.value})}
                  placeholder="e.g. Organic Wheat" 
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" 
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-500 uppercase">Category</label>
                <select 
                  value={newItem.category}
                  onChange={(e) => setNewItem({...newItem, category: e.target.value})}
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  <option>Grains</option>
                  <option>Vegetables</option>
                  <option>Fruits</option>
                  <option>Dairy</option>
                  <option>Other</option>
                </select>
              </div>
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-500 uppercase">Price (e.g. ₹2000/q)</label>
                <input 
                  type="text" 
                  required
                  value={newItem.price}
                  onChange={(e) => setNewItem({...newItem, price: e.target.value})}
                  placeholder="₹" 
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" 
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-500 uppercase">Quantity Available</label>
                <input 
                  type="text" 
                  required
                  value={newItem.quantity}
                  onChange={(e) => setNewItem({...newItem, quantity: e.target.value})}
                  placeholder="e.g. 50 Quintals" 
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" 
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-500 uppercase">Location</label>
              <input 
                type="text" 
                required
                value={newItem.location}
                onChange={(e) => setNewItem({...newItem, location: e.target.value})}
                placeholder="e.g. Satara, MH" 
                className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" 
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-500 uppercase">Description</label>
              <textarea 
                required
                value={newItem.description}
                onChange={(e) => setNewItem({...newItem, description: e.target.value})}
                placeholder="Describe your product quality, harvest date, etc." 
                rows={3} 
                className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" 
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-500 uppercase">Product Photo URL</label>
              <input 
                type="text" 
                value={newItem.img}
                onChange={(e) => setNewItem({...newItem, img: e.target.value})}
                placeholder="Paste image URL here" 
                className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" 
              />
            </div>

            <button 
              type="submit" 
              disabled={isSubmitting}
              className="w-full py-4 bg-primary text-white rounded-2xl font-bold shadow-lg shadow-primary/20 mt-4 disabled:opacity-50"
            >
              {isSubmitting ? 'Posting...' : 'Post Product for Sale'}
            </button>
          </form>
        </div>
      )}

      {/* Chat Modal */}
      <AnimatePresence>
        {selectedItemForChat && (
          <ChatModal 
            item={selectedItemForChat} 
            onClose={() => setSelectedItemForChat(null)} 
            currentUser="Felix Farmer"
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function ChatModal({ item, onClose, currentUser }: { item: any, onClose: () => void, currentUser: string }) {
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState('');
  const [socket, setSocket] = useState<any>(null);
  const scrollRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    const newSocket = io();
    setSocket(newSocket);

    newSocket.emit('join_chat', item.id);

    newSocket.on('previous_messages', (msgs: any[]) => {
      setMessages(msgs);
    });

    newSocket.on('receive_message', (msg: any) => {
      setMessages(prev => [...prev, msg]);
    });

    return () => {
      newSocket.disconnect();
    };
  }, [item.id]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || !socket) return;

    socket.emit('send_message', {
      itemId: item.id,
      sender: currentUser,
      message: input
    });
    setInput('');
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="bg-white w-full max-w-md h-[600px] rounded-3xl overflow-hidden shadow-2xl flex flex-col"
      >
        <div className="p-4 border-bottom border-stone-100 flex items-center justify-between bg-stone-50">
          <div className="flex items-center gap-3">
            <img src={item.img} className="w-10 h-10 rounded-full object-cover" alt={item.name} />
            <div>
              <h4 className="font-bold text-stone-800 text-sm">{item.seller}</h4>
              <p className="text-[10px] text-stone-400">Re: {item.name}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-stone-400 hover:text-stone-600 transition-colors">
            <X size={20} />
          </button>
        </div>

        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((msg) => (
            <div 
              key={msg.id} 
              className={cn(
                "flex flex-col max-w-[80%]",
                msg.sender === currentUser ? "ml-auto items-end" : "items-start"
              )}
            >
              <div className={cn(
                "px-4 py-2 rounded-2xl text-sm",
                msg.sender === currentUser 
                  ? "bg-primary text-white rounded-tr-none" 
                  : "bg-stone-100 text-stone-800 rounded-tl-none"
              )}>
                {msg.message}
              </div>
              <span className="text-[8px] text-stone-400 mt-1">
                {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          ))}
          {messages.length === 0 && (
            <div className="text-center py-20 text-stone-400 text-xs italic">
              Start a conversation with {item.seller} about this product.
            </div>
          )}
        </div>

        <form onSubmit={handleSend} className="p-4 border-t border-stone-100 bg-white">
          <div className="flex gap-2">
            <input 
              type="text" 
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type your message..." 
              className="flex-1 bg-stone-50 border border-stone-200 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
            <button 
              type="submit"
              className="w-10 h-10 bg-primary text-white rounded-xl flex items-center justify-center shadow-lg shadow-primary/20 hover:scale-105 transition-transform"
            >
              <ChevronRight size={20} />
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

function AIChatView({ language }: { language: Language }) {
  const t = translations[language];
  const [messages, setMessages] = useState<{role: 'user' | 'assistant', content: string, image?: string}[]>([
    { role: 'assistant', content: language === 'hi' ? "नमस्ते! मैं आपका vv farming एआई सहायक हूं। आज मैं आपकी खेती में कैसे मदद कर सकता हूं? मुझसे फसल की किस्मों, उर्वरकों या सरकारी योजनाओं के बारे में पूछें।" : 
                                   language === 'mr' ? "नमस्कार! मी तुमचा vv farming एआय सहाय्यक आहे. आज मी तुम्हाला तुमच्या शेतीमध्ये कशी मदत करू शकतो? मला पिकांच्या जाती, खते किंवा सरकारी योजनांबद्दल विचारा।" :
                                   "Hello! I'm your vv farming AI Assistant. How can I help you with your farming today? Ask me about crop varieties, fertilizers, or government schemes." }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setSelectedImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSend = async () => {
    if (!input.trim() && !selectedImage) return;
    
    const userMsg = input;
    const userImg = selectedImage;
    setInput('');
    setSelectedImage(null);
    setMessages(prev => [...prev, { role: 'user', content: userMsg, image: userImg || undefined }]);
    setIsLoading(true);

    const response = await getFarmingAdvice(userMsg || "Please analyze this image.", userImg || undefined);
    setMessages(prev => [...prev, { role: 'assistant', content: response || 'Sorry, I encountered an error.' }]);
    setIsLoading(false);
  };

  return (
    <div className="max-w-3xl mx-auto h-[calc(100vh-12rem)] flex flex-col bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
      <div className="p-4 border-b border-stone-100 flex items-center gap-3 bg-primary text-white">
        <Bot size={24} />
        <div>
          <h3 className="font-bold text-sm">Farming Assistant</h3>
          <p className="text-[10px] opacity-80">Powered by Gemini AI</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((msg, i) => (
          <div key={i} className={cn(
            "flex",
            msg.role === 'user' ? "justify-end" : "justify-start"
          )}>
            <div className={cn(
              "max-w-[85%] p-3 rounded-2xl text-sm",
              msg.role === 'user' 
                ? "bg-primary text-white rounded-tr-none" 
                : "bg-stone-100 text-stone-800 rounded-tl-none"
            )}>
              {msg.image && (
                <img src={msg.image} alt="Uploaded" className="max-w-full h-auto rounded-xl mb-2 max-h-48 object-cover" />
              )}
              {msg.content && <Markdown>{msg.content}</Markdown>}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-stone-100 p-3 rounded-2xl rounded-tl-none animate-pulse text-stone-400 text-xs">
              Thinking...
            </div>
          </div>
        )}
      </div>

      <div className="p-4 border-t border-stone-100 flex flex-col gap-2">
        {selectedImage && (
          <div className="relative w-20 h-20 rounded-xl overflow-hidden border border-stone-200">
            <img src={selectedImage} alt="Preview" className="w-full h-full object-cover" />
            <button 
              onClick={() => setSelectedImage(null)}
              className="absolute top-1 right-1 bg-black/50 text-white rounded-full p-1 hover:bg-black/70"
            >
              <X size={12} />
            </button>
          </div>
        )}
        <div className="flex gap-2">
          <label className="bg-stone-100 text-stone-500 p-2 rounded-xl cursor-pointer hover:bg-stone-200 transition-colors flex items-center justify-center">
            <ImageIcon size={20} />
            <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
          </label>
          <input 
            type="text" 
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Ask about crops, weather, or upload a photo..."
            className="flex-1 bg-stone-100 rounded-xl px-4 py-2 text-sm focus:outline-none"
          />
          <button 
            onClick={handleSend}
            disabled={isLoading || (!input.trim() && !selectedImage)}
            className="bg-primary text-white p-2 rounded-xl disabled:opacity-50"
          >
            <ChevronRight size={20} />
          </button>
        </div>
      </div>
    </div>
  );
}

function SecurityCenterView({ language }: { language: Language }) {
  const [ciaStatus, setCiaStatus] = useState<any>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [testPayload, setTestPayload] = useState('{\n  "booking_id": "b101",\n  "amount": "₹2200",\n  "status": "Confirmed"\n}');
  const [signature, setSignature] = useState('');
  const [verificationResult, setVerificationResult] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const t = translations[language];

  const fetchSecurityData = async () => {
    setIsLoading(true);
    try {
      const [statusRes, logsRes] = await Promise.all([
        fetch('/api/security/cia-status'),
        fetch('/api/security/audit-logs')
      ]);
      const statusData = await statusRes.json();
      const logsData = await logsRes.json();
      setCiaStatus(statusData);
      if (logsData.success) setAuditLogs(logsData.logs || []);
    } catch (e) {
      console.error("Failed to load security status:", e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSecurityData();
  }, []);

  const handleVerify = async () => {
    if (!testPayload) return;
    try {
      let parsed = testPayload;
      try { parsed = JSON.parse(testPayload); } catch (e) {}
      const res = await fetch('/api/security/verify-integrity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payload: parsed, signature_hash: signature })
      });
      const data = await res.json();
      setVerificationResult(data);
    } catch (e) {
      setVerificationResult({ verified: false, message: 'Verification error' });
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-stone-900 via-stone-800 to-orange-950 p-6 sm:p-8 rounded-3xl text-white shadow-xl relative overflow-hidden border border-orange-500/20">
        <div className="relative z-10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <ShieldCheck className="text-orange-400" size={28} />
              <h2 className="text-2xl font-black tracking-tight">{t.securityCenter || "Security & CIA Center"}</h2>
              <span className="px-2.5 py-1 bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 text-xs font-bold rounded-full">
                99.8% CIA Score
              </span>
            </div>
            <p className="text-stone-300 text-sm max-w-xl">
              Enterprise Confidentiality (AES-256 + Salted Hashes), Integrity (SHA-256 Signatures), and Availability (Rate Limiting & DoS Shield) active.
            </p>
          </div>
          <button 
            onClick={fetchSecurityData}
            className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs rounded-xl shadow-lg shadow-orange-500/30 flex items-center gap-2 transition-all cursor-pointer"
          >
            <History size={14} /> Refresh Audit Status
          </button>
        </div>
      </div>

      {/* CIA 3-Column Parameter Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Confidentiality */}
        <div className="bg-white dark:bg-stone-900 rounded-3xl p-6 border border-stone-200 dark:border-stone-800 shadow-sm space-y-3">
          <div className="w-10 h-10 rounded-2xl bg-orange-100 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 flex items-center justify-center font-bold">
            <Lock size={20} />
          </div>
          <div>
            <h3 className="font-extrabold text-stone-800 dark:text-stone-100 text-base">{t.confidentiality || "Confidentiality"}</h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">{t.dataProtection || "AES-256 & Salted Hashes"}</p>
          </div>
          <div className="space-y-2 text-xs pt-2">
            <div className="flex items-center justify-between p-2 rounded-xl bg-stone-50 dark:bg-stone-800/60">
              <span className="text-stone-600 dark:text-stone-300">Transit Encryption</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">AES-256</span>
            </div>
            <div className="flex items-center justify-between p-2 rounded-xl bg-stone-50 dark:bg-stone-800/60">
              <span className="text-stone-600 dark:text-stone-300">Password Salt</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">PBKDF2 SHA-512</span>
            </div>
            <div className="flex items-center justify-between p-2 rounded-xl bg-stone-50 dark:bg-stone-800/60">
              <span className="text-stone-600 dark:text-stone-300">XSS Sanitizer</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">Active</span>
            </div>
          </div>
        </div>

        {/* Integrity */}
        <div className="bg-white dark:bg-stone-900 rounded-3xl p-6 border border-stone-200 dark:border-stone-800 shadow-sm space-y-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
            <ShieldCheck size={20} />
          </div>
          <div>
            <h3 className="font-extrabold text-stone-800 dark:text-stone-100 text-base">{t.integrity || "Integrity"}</h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">{t.hashIntegrity || "SHA-256 Signatures"}</p>
          </div>
          <div className="space-y-2 text-xs pt-2">
            <div className="flex items-center justify-between p-2 rounded-xl bg-stone-50 dark:bg-stone-800/60">
              <span className="text-stone-600 dark:text-stone-300">Digital Signatures</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">SHA-256</span>
            </div>
            <div className="flex items-center justify-between p-2 rounded-xl bg-stone-50 dark:bg-stone-800/60">
              <span className="text-stone-600 dark:text-stone-300">SQL Injection</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">Protected (Prepared)</span>
            </div>
            <div className="flex items-center justify-between p-2 rounded-xl bg-stone-50 dark:bg-stone-800/60">
              <span className="text-stone-600 dark:text-stone-300">Audit Records</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">{auditLogs.length} Logged</span>
            </div>
          </div>
        </div>

        {/* Availability */}
        <div className="bg-white dark:bg-stone-900 rounded-3xl p-6 border border-stone-200 dark:border-stone-800 shadow-sm space-y-3">
          <div className="w-10 h-10 rounded-2xl bg-blue-100 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
            <Activity size={20} />
          </div>
          <div>
            <h3 className="font-extrabold text-stone-800 dark:text-stone-100 text-base">{t.availability || "Availability"}</h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">{t.rateLimitation || "DoS & Uptime Protection"}</p>
          </div>
          <div className="space-y-2 text-xs pt-2">
            <div className="flex items-center justify-between p-2 rounded-xl bg-stone-50 dark:bg-stone-800/60">
              <span className="text-stone-600 dark:text-stone-300">Rate Limit Window</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">120 req/min</span>
            </div>
            <div className="flex items-center justify-between p-2 rounded-xl bg-stone-50 dark:bg-stone-800/60">
              <span className="text-stone-600 dark:text-stone-300">System Uptime</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">{ciaStatus?.availability?.uptimeSeconds || 0}s</span>
            </div>
            <div className="flex items-center justify-between p-2 rounded-xl bg-stone-50 dark:bg-stone-800/60">
              <span className="text-stone-600 dark:text-stone-300">Database Engine</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">Operational</span>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive SHA-256 Signature Verifier Tool */}
      <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-6 shadow-sm space-y-4">
        <div className="flex justify-between items-center border-b border-stone-100 dark:border-stone-800 pb-3">
          <div>
            <h3 className="font-bold text-stone-800 dark:text-stone-100 flex items-center gap-2">
              <KeyRound size={18} className="text-orange-500" /> Digital SHA-256 Checksum Verifier
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">Validate dataset integrity against unauthorized alteration or tampering</p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-bold text-stone-500 dark:text-stone-400 uppercase">Data Payload (JSON / String)</label>
            <textarea 
              rows={3} 
              value={testPayload} 
              onChange={e => setTestPayload(e.target.value)}
              className="w-full bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 rounded-xl p-3 text-xs font-mono focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold text-stone-500 dark:text-stone-400 uppercase">Signature Hash (Optional to match)</label>
            <textarea 
              rows={3} 
              placeholder="Paste signature hash or leave empty to compute SHA-256"
              value={signature} 
              onChange={e => setSignature(e.target.value)}
              className="w-full bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 rounded-xl p-3 text-xs font-mono focus:outline-none"
            />
          </div>
        </div>
        <div className="flex justify-end gap-3">
          <button 
            onClick={handleVerify}
            className="px-5 py-2.5 bg-gradient-to-r from-orange-500 to-amber-600 text-white rounded-xl text-xs font-bold shadow-md shadow-orange-500/20 cursor-pointer"
          >
            Compute & Verify SHA-256 Signature
          </button>
        </div>
        {verificationResult && (
          <div className={cn(
            "p-4 rounded-2xl border text-xs font-mono space-y-1",
            verificationResult.verified !== false 
              ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300"
              : "bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300"
          )}>
            <div className="font-bold">{verificationResult.message}</div>
            <div>Computed SHA-256: <span className="underline">{verificationResult.computedHash}</span></div>
          </div>
        )}
      </div>

      {/* Immutable Security Audit Trail Logs */}
      <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-6 shadow-sm space-y-4">
        <div className="flex justify-between items-center border-b border-stone-100 dark:border-stone-800 pb-3">
          <div>
            <h3 className="font-bold text-stone-800 dark:text-stone-100 flex items-center gap-2">
              <FileText size={18} className="text-orange-500" /> Immutable Security Audit Logs
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">Cryptographically signed transaction log for security compliance</p>
          </div>
        </div>
        <div className="divide-y divide-stone-100 dark:divide-stone-800 max-h-72 overflow-y-auto">
          {auditLogs.length === 0 ? (
            <p className="text-xs text-stone-400 py-4 text-center">No security audit logs recorded yet.</p>
          ) : (
            auditLogs.map((log) => (
              <div key={log.id} className="py-3 flex flex-col sm:flex-row justify-between sm:items-center gap-2 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-orange-600 dark:text-orange-400">{log.action}</span>
                    <span className="text-stone-400">•</span>
                    <span className="text-stone-600 dark:text-stone-300">{log.details}</span>
                  </div>
                  <div className="text-[10px] text-stone-400 font-mono mt-0.5">Hash: {log.signature_hash}</div>
                </div>
                <div className="text-[10px] text-stone-400 shrink-0 font-medium">
                  {new Date(log.timestamp).toLocaleString()}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function ProfileView({ userProfile, setUserProfile, language, currentUser, setCurrentUser, theme, setTheme }: { userProfile: any, setUserProfile: any, language: Language, currentUser: any, setCurrentUser: any, theme: 'light' | 'dark' | 'system', setTheme: (t: 'light' | 'dark' | 'system') => void }) {
  const [isEditing, setIsEditing] = useState(false);
  const [editData, setEditData] = useState(userProfile);
  const [showAddMachine, setShowAddMachine] = useState(false);
  const [newMachine, setNewMachine] = useState({
    name: '', type: 'Tractor', work_types: '', owner_name: userProfile.name, driver_name: '', phone: userProfile.phone, photo_url: '', tools: '', status: 'Available'
  });
  const t = translations[language];

  // Update edit data when userProfile changes
  useEffect(() => {
    setEditData(userProfile);
  }, [userProfile]);

  const handleSave = async () => {
    try {
      const res = await fetch(`/api/profile/${currentUser.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: editData.name,
          farmland: editData.farmland,
          location: editData.location,
          role: editData.role
        })
      });

      if (res.ok) {
        const data = await res.json();
        setCurrentUser(data.user);
        setUserProfile({
          ...userProfile,
          name: data.user.name,
          farmland: data.user.farmland,
          location: data.user.location,
          role: data.user.role
        });
        setIsEditing(false);
      } else {
        alert("Failed to update profile");
      }
    } catch (err) {
      console.error(err);
      alert("Failed to update profile");
    }
  };

  const handleUpdateLocation = () => {
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition((position) => {
        const { latitude, longitude } = position.coords;
        const newLoc = `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
        setUserProfile({ ...userProfile, location: newLoc });
        setEditData({ ...editData, location: newLoc });
        alert(`Location updated to: ${newLoc}`);
      });
    } else {
      alert("Geolocation is not supported by this browser.");
    }
  };

  const handleAddMachine = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/machines', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...newMachine,
          location_lat: 17.68,
          location_lng: 74.00
        })
      });
      if (res.ok) {
        alert('Machine added successfully!');
        setShowAddMachine(false);
        setNewMachine({
          name: '', type: 'Tractor', work_types: '', owner_name: userProfile.name, driver_name: '', phone: userProfile.phone, photo_url: '', tools: '', status: 'Available'
        });
      }
    } catch (err) {
      console.error('Failed to add machine:', err);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <div className="flex flex-col items-center text-center space-y-4">
        <div className="w-24 h-24 rounded-full bg-stone-200 dark:bg-stone-700 border-4 border-white dark:border-stone-800 shadow-lg overflow-hidden">
          <img src="https://api.dicebear.com/7.x/avataaars/svg?seed=Felix" alt="Profile" />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-stone-800 dark:text-stone-100">{userProfile.name}</h2>
          <p className="text-stone-500 dark:text-stone-400 text-sm">{t.memberSince} Feb 2026 • <span className="text-orange-600 dark:text-orange-400 font-bold">Premium Farmer</span></p>
        </div>
      </div>

      {/* Theme Settings Section */}
      <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 shadow-sm p-6">
        <h3 className="font-bold text-stone-800 dark:text-stone-100 mb-1 flex items-center gap-2">
          <Sun size={18} className="text-orange-500" /> {t.themeSettings}
        </h3>
        <p className="text-xs text-stone-500 dark:text-stone-400 mb-4">Choose your preferred visual mode for the app interface</p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => setTheme('light')}
            className={cn(
              "p-4 rounded-2xl border flex flex-col items-center gap-2 transition-all cursor-pointer",
              theme === 'light'
                ? "bg-orange-50 dark:bg-orange-950/30 border-orange-500 text-orange-600 dark:text-orange-400 font-bold shadow-md shadow-orange-500/10"
                : "bg-stone-50 dark:bg-stone-800/60 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-stone-300 dark:hover:border-stone-600"
            )}
          >
            <div className={cn(
              "w-10 h-10 rounded-xl flex items-center justify-center transition-colors",
              theme === 'light' ? "bg-orange-500 text-white" : "bg-stone-200 dark:bg-stone-700 text-stone-600 dark:text-stone-300"
            )}>
              <Sun size={20} />
            </div>
            <span className="text-sm">{t.lightMode}</span>
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => setTheme('dark')}
            className={cn(
              "p-4 rounded-2xl border flex flex-col items-center gap-2 transition-all cursor-pointer",
              theme === 'dark'
                ? "bg-orange-50 dark:bg-orange-950/30 border-orange-500 text-orange-600 dark:text-orange-400 font-bold shadow-md shadow-orange-500/10"
                : "bg-stone-50 dark:bg-stone-800/60 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-stone-300 dark:hover:border-stone-600"
            )}
          >
            <div className={cn(
              "w-10 h-10 rounded-xl flex items-center justify-center transition-colors",
              theme === 'dark' ? "bg-orange-500 text-white" : "bg-stone-200 dark:bg-stone-700 text-stone-600 dark:text-stone-300"
            )}>
              <Moon size={20} />
            </div>
            <span className="text-sm">{t.darkMode}</span>
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => setTheme('system')}
            className={cn(
              "p-4 rounded-2xl border flex flex-col items-center gap-2 transition-all cursor-pointer",
              theme === 'system'
                ? "bg-orange-50 dark:bg-orange-950/30 border-orange-500 text-orange-600 dark:text-orange-400 font-bold shadow-md shadow-orange-500/10"
                : "bg-stone-50 dark:bg-stone-800/60 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-stone-300 dark:hover:border-stone-600"
            )}
          >
            <div className={cn(
              "w-10 h-10 rounded-xl flex items-center justify-center transition-colors",
              theme === 'system' ? "bg-orange-500 text-white" : "bg-stone-200 dark:bg-stone-700 text-stone-600 dark:text-stone-300"
            )}>
              <Laptop size={20} />
            </div>
            <span className="text-sm">{t.systemTheme}</span>
          </motion.button>
        </div>
      </div>

      <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-stone-100 dark:border-stone-800 flex justify-between items-center">
          <h3 className="font-bold text-stone-800 dark:text-stone-100">Farm & Profile Details</h3>
          <div className="flex gap-4 items-center">
            <button 
              onClick={handleUpdateLocation}
              className="text-xs font-bold text-orange-600 dark:text-orange-400 flex items-center gap-1 hover:underline"
            >
              <MapPin size={14} /> Update Live Location
            </button>
            <button 
              onClick={() => setIsEditing(!isEditing)}
              className="text-sm text-primary dark:text-emerald-400 font-bold hover:underline"
            >
              {isEditing ? 'Cancel' : t.editDetails}
            </button>
          </div>
        </div>

        {isEditing ? (
          <div className="p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-500 dark:text-stone-400 uppercase">Full Name</label>
                <input 
                  type="text" 
                  value={editData.name}
                  onChange={(e) => setEditData({ ...editData, name: e.target.value })}
                  className="w-full bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 rounded-xl px-4 py-2.5 text-sm focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-500 dark:text-stone-400 uppercase">{t.role}</label>
                <select 
                  value={editData.role}
                  onChange={(e) => setEditData({ ...editData, role: e.target.value })}
                  className="w-full bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 rounded-xl px-4 py-2.5 text-sm focus:outline-none"
                >
                  <option value="Buyer">{t.buyer}</option>
                  <option value="Seller">{t.seller}</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-500 dark:text-stone-400 uppercase">{t.totalLand}</label>
                <input 
                  type="text" 
                  value={editData.farmland}
                  onChange={(e) => setEditData({ ...editData, farmland: e.target.value })}
                  className="w-full bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 rounded-xl px-4 py-2.5 text-sm focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-500 dark:text-stone-400 uppercase">{t.location}</label>
                <input 
                  type="text" 
                  value={editData.location}
                  onChange={(e) => setEditData({ ...editData, location: e.target.value })}
                  className="w-full bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 rounded-xl px-4 py-2.5 text-sm focus:outline-none"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-500 dark:text-stone-400 uppercase">{t.cropsPlanted} (Comma separated)</label>
              <input 
                type="text" 
                value={editData.crops.join(', ')}
                onChange={(e) => setEditData({ ...editData, crops: e.target.value.split(',').map(s => s.trim()) })}
                className="w-full bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 rounded-xl px-4 py-2.5 text-sm focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-500 dark:text-stone-400 uppercase">{t.machinesOwned} (Comma separated)</label>
              <input 
                type="text" 
                value={editData.machines.join(', ')}
                onChange={(e) => setEditData({ ...editData, machines: e.target.value.split(',').map(s => s.trim()) })}
                placeholder="e.g. Tractor, Harvester"
                className="w-full bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 rounded-xl px-4 py-2.5 text-sm focus:outline-none"
              />
            </div>
            <button 
              onClick={handleSave}
              className="w-full py-4 bg-gradient-to-r from-orange-500 to-amber-600 text-white rounded-2xl font-bold shadow-lg shadow-orange-500/20"
            >
              {t.saveChanges}
            </button>
          </div>
        ) : (
          <div className="divide-y divide-stone-100 dark:divide-stone-800">
            <ProfileItem label={t.phone} value={userProfile.phone} />
            <ProfileItem label={t.role} value={userProfile.role === 'Buyer' ? t.buyer : t.seller} />
            <ProfileItem label={t.location} value={userProfile.location} />
            <ProfileItem label={t.totalLand} value={userProfile.farmland} />
            <ProfileItem label={t.cropsPlanted} value={userProfile.crops.join(', ')} />
            <ProfileItem label={t.machinesOwned} value={userProfile.machines.join(', ') || 'None'} />
          </div>
        )}
      </div>

      {/* My Machines Section */}
      <div className="bg-white rounded-3xl border border-stone-200 shadow-sm p-8">
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-xl font-bold text-stone-800">My Machines for Rent</h3>
          <button 
            onClick={() => setShowAddMachine(true)}
            className="px-4 py-2 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20"
          >
            + Add Machine
          </button>
        </div>

        {showAddMachine && (
          <form onSubmit={handleAddMachine} className="mb-8 p-6 bg-stone-50 rounded-3xl border border-stone-200 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-stone-400 uppercase">Machine Name</label>
                <input 
                  type="text" required
                  value={newMachine.name}
                  onChange={(e) => setNewMachine({...newMachine, name: e.target.value})}
                  placeholder="e.g. Mahindra 575 DI" 
                  className="w-full bg-white border border-stone-200 rounded-xl px-4 py-2 text-sm focus:outline-none" 
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-stone-400 uppercase">Type</label>
                <select 
                  value={newMachine.type}
                  onChange={(e) => setNewMachine({...newMachine, type: e.target.value})}
                  className="w-full bg-white border border-stone-200 rounded-xl px-4 py-2 text-sm focus:outline-none"
                >
                  <option>Tractor</option>
                  <option>JCB</option>
                  <option>Tempo/Truck</option>
                  <option>Drone</option>
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-stone-400 uppercase">Work Types (comma separated)</label>
              <input 
                type="text" required
                value={newMachine.work_types}
                onChange={(e) => setNewMachine({...newMachine, work_types: e.target.value})}
                placeholder="e.g. Plowing, Carrying farm products" 
                className="w-full bg-white border border-stone-200 rounded-xl px-4 py-2 text-sm focus:outline-none" 
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-stone-400 uppercase">Driver Name</label>
                <input 
                  type="text" required
                  value={newMachine.driver_name}
                  onChange={(e) => setNewMachine({...newMachine, driver_name: e.target.value})}
                  placeholder="Driver Name" 
                  className="w-full bg-white border border-stone-200 rounded-xl px-4 py-2 text-sm focus:outline-none" 
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-stone-400 uppercase">Tools / Attachments</label>
                <input 
                  type="text"
                  value={newMachine.tools}
                  onChange={(e) => setNewMachine({...newMachine, tools: e.target.value})}
                  placeholder="e.g. Plow, Trailer" 
                  className="w-full bg-white border border-stone-200 rounded-xl px-4 py-2 text-sm focus:outline-none" 
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-stone-400 uppercase">Photo URL</label>
              <input 
                type="text"
                value={newMachine.photo_url}
                onChange={(e) => setNewMachine({...newMachine, photo_url: e.target.value})}
                placeholder="Image URL" 
                className="w-full bg-white border border-stone-200 rounded-xl px-4 py-2 text-sm focus:outline-none" 
              />
            </div>
            <div className="flex gap-2">
              <button 
                type="button"
                onClick={() => setShowAddMachine(false)}
                className="flex-1 py-3 bg-stone-200 text-stone-700 rounded-xl font-bold"
              >
                Cancel
              </button>
              <button 
                type="submit"
                className="flex-[2] py-3 bg-primary text-white rounded-xl font-bold shadow-lg shadow-primary/20"
              >
                Save Machine
              </button>
            </div>
          </form>
        )}

        <div className="text-center py-12 text-stone-400 text-sm italic border border-dashed border-stone-200 rounded-3xl">
          List your machinery here to start earning from rentals.
        </div>
      </div>
    </div>
  );
}

function LoginView({ onLogin, language, setLanguage }: { onLogin: (user: any) => void, language: Language, setLanguage: (l: Language) => void }) {
  const [step, setStep] = useState<'phone' | 'otp' | 'password'>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const t = translations[language];

  const handleNext = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    
    if (step === 'phone') {
      if (phone.length < 10) {
        setErrorMsg('Please enter a valid phone number');
        return;
      }
      setStep('otp');
    }
    else if (step === 'otp') {
      if (otp.length < 4) {
        setErrorMsg('Please enter a valid OTP');
        return;
      }
      setStep('password');
    }
    else {
      if (password.length < 4) {
        setErrorMsg('Password too short');
        return;
      }
      setLoading(true);
      try {
        // Try login first
        let res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone, password })
        });
        
        // If login fails (possibly user doesn't exist), try register
        if (!res.ok) {
          res = await fetch('/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone, password, name: 'Farmer ' + phone.substring(phone.length - 4) })
          });
          
          if (!res.ok) {
            const err = await res.json();
            throw new Error(err.message || 'Authentication failed');
          }
        }
        
        const data = await res.json();
        if (data.success && data.user) {
          onLogin(data.user);
        } else {
          throw new Error('Invalid response from server');
        }
      } catch (err: any) {
        setErrorMsg(err.message);
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 flex items-center justify-center p-4 perspective-1000">
      <motion.div 
        initial={{ opacity: 0, rotateY: 90, scale: 0.8 }}
        animate={{ opacity: 1, rotateY: 0, scale: 1 }}
        transition={{ duration: 0.8, type: "spring", bounce: 0.4 }}
        className="bg-white w-full max-w-md rounded-3xl p-8 shadow-2xl border border-stone-200 transform-style-3d"
      >
        <div className="flex flex-col items-center text-center mb-8 transform-style-3d" style={{ transform: 'translateZ(40px)' }}>
          <motion.div 
            whileHover={{ scale: 1.1, rotateZ: 10 }}
            className="w-16 h-16 bg-primary rounded-2xl flex items-center justify-center text-white mb-4 shadow-lg shadow-primary/20"
          >
            <Sprout size={32} />
          </motion.div>
          <h2 className="text-2xl font-bold text-stone-800">vv farming</h2>
          <p className="text-stone-500 text-sm">{t.subtitle}</p>
        </div>

        <div className="mb-8 transform-style-3d" style={{ transform: 'translateZ(30px)' }}>
          <label className="text-xs font-bold text-stone-500 uppercase block mb-3 text-center">{t.selectLanguage}</label>
          <div className="flex bg-stone-100 p-1 rounded-xl">
            {(['en', 'hi', 'mr'] as Language[]).map((lang) => (
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                key={lang}
                onClick={() => setLanguage(lang)}
                className={cn(
                  "flex-1 py-2 text-xs font-bold rounded-lg transition-all",
                  language === lang ? "bg-white text-primary shadow-sm" : "text-stone-500"
                )}
              >
                {lang === 'en' ? 'English' : lang === 'hi' ? 'हिंदी' : 'मराठी'}
              </motion.button>
            ))}
          </div>
        </div>

        <form onSubmit={handleNext} className="space-y-6 transform-style-3d" style={{ transform: 'translateZ(20px)' }}>
          {step === 'phone' && (
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-500 uppercase">{t.mobileNumber}</label>
              <input 
                type="tel" 
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 00000 00000" 
                className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
          )}

          {step === 'otp' && (
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-500 uppercase">{t.enterOtp}</label>
              <input 
                type="text" 
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="0000" 
                className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 text-center tracking-widest"
              />
              <p className="text-[10px] text-stone-400 text-center mt-2">{t.otpSent} {phone}</p>
            </div>
          )}

          {step === 'password' && (
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-500 uppercase">{t.setPassword}</label>
              <input 
                type="password" 
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••" 
                className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
          )}

          {errorMsg && (
            <div className="p-3 bg-red-50 text-red-600 border border-red-200 rounded-xl text-sm font-medium">
              {errorMsg}
            </div>
          )}

          <motion.button 
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            disabled={loading} type="submit" className="w-full py-4 bg-primary text-white rounded-2xl font-bold shadow-lg shadow-primary/20 transition-transform disabled:opacity-50"
          >
            {loading ? 'Please wait...' : (step === 'phone' ? t.sendOtp : step === 'otp' ? t.verifyOtp : t.login)}
          </motion.button>
        </form>
      </motion.div>
    </div>
  );
}

// --- Helper Components ---

function NearbyMarketplaceItems() {
  const [items, setItems] = useState<any[]>([]);

  useEffect(() => {
    fetch('/api/marketplace')
      .then(res => res.json())
      .then(data => setItems(data.slice(0, 3)))
      .catch(err => console.error('Failed to fetch nearby items:', err));
  }, []);

  if (items.length === 0) {
    return <div className="col-span-full py-8 text-center text-stone-400 dark:text-stone-500 text-sm italic">No items found nearby</div>;
  }

  return (
    <>
      {items.map((item) => (
        <motion.div 
          key={item.id} 
          whileHover={{ scale: 1.02 }}
          className="p-4 bg-stone-50 dark:bg-stone-800/80 rounded-2xl border border-stone-100 dark:border-stone-700/80 flex gap-4 transition-colors"
        >
          <img src={item.img} className="w-16 h-16 rounded-xl object-cover shadow-sm" alt={item.name} />
          <div className="flex-1 min-w-0">
            <h4 className="font-bold text-stone-800 dark:text-stone-100 text-sm truncate">{item.name}</h4>
            <p className="text-orange-600 dark:text-orange-400 font-extrabold text-xs">{item.price}</p>
            <p className="text-[10px] text-stone-400 dark:text-stone-400 mt-1 flex items-center gap-1">
              <MapPin size={10} /> {item.location}
            </p>
          </div>
        </motion.div>
      ))}
    </>
  );
}

function StatCard({ title, value, icon: Icon, trend, color }: any) {
  return (
    <motion.div 
      whileHover={{ scale: 1.05, rotateY: 5, rotateX: 5 }}
      transition={{ type: "spring", stiffness: 300 }}
      className="bg-white dark:bg-stone-900 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-sm transform-style-3d cursor-pointer"
    >
      <div className="flex justify-between items-start mb-4">
        <div className={cn("p-2 rounded-xl text-white transform-style-3d shadow-md", color)} style={{ transform: 'translateZ(20px)' }}>
          <Icon size={20} />
        </div>
        {trend && <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/80 px-2 py-1 rounded-lg transform-style-3d border border-emerald-200 dark:border-emerald-800" style={{ transform: 'translateZ(10px)' }}>{trend}</span>}
      </div>
      <p className="text-sm text-stone-500 dark:text-stone-400 font-medium transform-style-3d" style={{ transform: 'translateZ(15px)' }}>{title}</p>
      <p className="text-2xl font-bold text-stone-800 dark:text-stone-100 transform-style-3d" style={{ transform: 'translateZ(30px)' }}>{value}</p>
    </motion.div>
  );
}

function ProgressItem({ label, progress, status }: any) {
  return (
    <div className="space-y-2">
      <div className="flex justify-between text-sm">
        <span className="font-medium text-stone-700 dark:text-stone-300">{label}</span>
        <span className="text-stone-500 dark:text-stone-400">{status}</span>
      </div>
      <div className="h-2 bg-stone-100 dark:bg-stone-800 rounded-full overflow-hidden">
        <div className="h-full bg-gradient-to-r from-primary to-orange-500 transition-all duration-500" style={{ width: `${progress}%` }} />
      </div>
    </div>
  );
}

function ActionButton({ icon: Icon, label, onClick }: any) {
  return (
    <motion.button 
      onClick={onClick}
      whileHover={{ scale: 1.05, y: -3 }}
      whileTap={{ scale: 0.95 }}
      className="flex flex-col items-center gap-2 p-4 bg-stone-50 dark:bg-stone-800/80 rounded-2xl hover:bg-orange-500/10 dark:hover:bg-orange-500/20 transition-colors w-full shadow-sm border border-stone-200/80 dark:border-stone-700/80 group"
    >
      <div className="p-2 rounded-xl bg-orange-500/10 dark:bg-orange-500/20 text-orange-600 dark:text-orange-400 group-hover:scale-110 transition-transform">
        <Icon size={20} />
      </div>
      <span className="text-xs font-bold text-stone-700 dark:text-stone-200 group-hover:text-orange-600 dark:group-hover:text-orange-400 transition-colors">{label}</span>
    </motion.button>
  );
}

function ProfileItem({ label, value }: any) {
  return (
    <div className="p-4 flex justify-between items-center border-b border-stone-100 dark:border-stone-800 last:border-b-0">
      <span className="text-sm text-stone-500 dark:text-stone-400 font-medium">{label}</span>
      <span className="text-sm font-bold text-stone-800 dark:text-stone-100">{value}</span>
    </div>
  );
}

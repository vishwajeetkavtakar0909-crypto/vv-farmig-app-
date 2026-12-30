import React, { useState } from "react";
import { Sprout, Wallet, FileText, Phone, MessageCircle, Plus, X, ArrowUpCircle, ArrowDownCircle, MapPin } from "lucide-react";
import { Language, translations } from "../translations";
import { callPhone, openWhatsApp } from "../lib/contact";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { OfflineBannerInline, EmptyState } from "../components/StateViews";
import { FarmProfilePanel } from "../components/FarmProfilePanel";
import type { DistrictData } from "../data/locations";

export default function FarmManagementScreen({
  language,
  globalSearch = "",
  currentUser,
  onRequireAuth,
  selectedDistrict = "Pune",
  districts = [],
}: {
  language: Language;
  globalSearch?: string;
  currentUser?: any;
  onRequireAuth?: (reason?: string) => void;
  selectedDistrict?: string;
  districts?: DistrictData[];
}) {
  const t = translations[language];
  const isOnline = useOnlineStatus();
  const [subTab, setSubTab] = useState<"profile" | "inventory" | "ledger" | "details" | "doctors">("profile");
  const [crops, setCrops] = useState([
    { id: "c1", name: "Organic Wheat (गहू)", area: "2.5 Acres", stage: "Vegetative", harvest: "2026-04-12" },
    { id: "c2", name: "Sugarcane CO-86032 (ऊस)", area: "3.0 Acres", stage: "Grand Growth", harvest: "2026-12-20" },
  ]);
  const [txns, setTxns] = useState([
    { id: "t1", title: "Wheat Seed Purchase", amount: 8500, type: "expense" as const, date: "2026-01-14" },
    { id: "t2", title: "Milk Cooperative Payout", amount: 24000, type: "income" as const, date: "2026-02-02" },
  ]);
  const [showAddCrop, setShowAddCrop] = useState(false);
  const [showAddTxn, setShowAddTxn] = useState(false);
  const [newCrop, setNewCrop] = useState({ name: "", area: "", stage: "Sown", harvest: "" });
  const [newTxn, setNewTxn] = useState({ title: "", amount: "", type: "expense" as "income" | "expense", date: "" });

  const income = txns.filter((x) => x.type === "income").reduce((s, x) => s + x.amount, 0);
  const expense = txns.filter((x) => x.type === "expense").reduce((s, x) => s + x.amount, 0);
  const q = globalSearch.trim().toLowerCase();
  const filteredCrops = crops.filter((c) => !q || c.name.toLowerCase().includes(q) || c.stage.toLowerCase().includes(q));

  const specialists = [
    { id: "d1", name: "Dr. Pravin Kulkarni", spec: "Soil & Drip Nutrition", exp: "12 yrs", phone: "9876543210", dist: "6 km" },
    { id: "d2", name: "Dr. Sneha Deshmukh", spec: "Crop Pest & Fungal Control", exp: "9 yrs", phone: "9823456789", dist: "11 km" },
  ];

  const handleAddCrop = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCrop.name.trim()) return;
    setCrops((prev) => [{ id: String(Date.now()), ...newCrop }, ...prev]);
    setNewCrop({ name: "", area: "", stage: "Sown", harvest: "" });
    setShowAddCrop(false);
  };

  const handleAddTxn = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(newTxn.amount);
    if (!newTxn.title.trim() || !amt) return;
    setTxns((prev) => [
      { id: String(Date.now()), title: newTxn.title, amount: amt, type: newTxn.type, date: newTxn.date || "2026-03-01" },
      ...prev,
    ]);
    setNewTxn({ title: "", amount: "", type: "expense", date: "" });
    setShowAddTxn(false);
  };

  return (
    <div className="space-y-4 max-w-5xl mx-auto pb-4">
      {!isOnline && <OfflineBannerInline language={language} />}

      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-3 shadow-sm">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {[
            { id: "profile", label: language === "mr" ? "शेत प्रोफाइल" : language === "hi" ? "फार्म प्रोफ़ाइल" : "Farm Profile", icon: MapPin },
            { id: "inventory", label: t.farmInventory, icon: Sprout },
            { id: "ledger", label: t.farmLedger, icon: Wallet },
            { id: "details", label: t.farmDetails, icon: FileText },
            { id: "doctors", label: t.farmDoctors, icon: Phone },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as any)}
              className={`min-h-[44px] px-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                subTab === tab.id
                  ? "bg-primary text-white"
                  : "bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200"
              }`}
            >
              <tab.icon size={15} className="shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {subTab === "profile" && (
        <FarmProfilePanel
          language={language}
          currentUser={currentUser}
          onRequireAuth={onRequireAuth}
          selectedDistrict={selectedDistrict}
          districts={districts}
          searchQuery={globalSearch}
        />
      )}

      {subTab === "inventory" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-stone-900 dark:text-stone-100">{t.farmInventory}</h2>
            <button
              type="button"
              onClick={() => setShowAddCrop(true)}
              className="min-h-[44px] px-4 rounded-2xl bg-primary text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={15} /> {t.addNewCrop}
            </button>
          </div>
          {filteredCrops.length === 0 ? (
            <EmptyState language={language} title={language === "mr" ? "कोणतेही पीक नाही" : language === "hi" ? "कोई फसल नहीं" : "No crops found"} />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredCrops.map((crop) => (
                <div key={crop.id} className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 shadow-sm space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">{crop.name}</h3>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                      {crop.stage}
                    </span>
                  </div>
                  <p className="text-xs text-stone-700 dark:text-stone-300">{t.farmSizeAcres}: <strong>{crop.area}</strong></p>
                  <p className="text-xs text-stone-600 dark:text-stone-400">{t.expectedHarvest}: {crop.harvest}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === "ledger" && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 rounded-2xl p-3">
              <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">{t.income}</p>
              <p className="text-sm sm:text-lg font-extrabold text-emerald-900 dark:text-emerald-100 tabular-nums">₹{income.toLocaleString("en-IN")}</p>
            </div>
            <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-2xl p-3">
              <p className="text-xs font-semibold text-rose-800 dark:text-rose-300">{t.expense}</p>
              <p className="text-sm sm:text-lg font-extrabold text-rose-900 dark:text-rose-100 tabular-nums">₹{expense.toLocaleString("en-IN")}</p>
            </div>
            <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-3">
              <p className="text-xs font-semibold text-stone-600 dark:text-stone-400">{t.balance}</p>
              <p className="text-sm sm:text-lg font-extrabold text-stone-900 dark:text-stone-100 tabular-nums">₹{(income - expense).toLocaleString("en-IN")}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAddTxn(true)}
            className="w-full sm:w-auto min-h-[44px] px-4 rounded-2xl bg-primary text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus size={15} /> {t.addTransaction}
          </button>

          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl divide-y divide-stone-200 dark:divide-stone-800">
            {txns.map((tx) => (
              <div key={tx.id} className="p-3.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {tx.type === "income" ? (
                    <ArrowUpCircle size={20} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <ArrowDownCircle size={20} className="text-rose-600 dark:text-rose-400 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate">{tx.title}</p>
                    <p className="text-xs text-stone-600 dark:text-stone-400">{tx.date}</p>
                  </div>
                </div>
                <span className={`text-xs font-extrabold tabular-nums shrink-0 ${tx.type === "income" ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>
                  {tx.type === "income" ? "+" : "-"}₹{tx.amount.toLocaleString("en-IN")}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === "details" && (
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 shadow-sm">
          {[
            [t.totalLand, "5.5 Acres"],
            [t.soilType, "Medium Black Loam (काळी कसदार)"],
            [t.waterSource, "Canal & Open Well"],
            [t.irrigationMethod, "Drip Irrigation (ठिबक सिंचन)"],
          ].map(([k, v]) => (
            <div key={k} className="p-3 rounded-2xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700">
              <p className="text-xs font-semibold text-stone-600 dark:text-stone-400">{k}</p>
              <p className="text-sm font-extrabold text-stone-900 dark:text-stone-100 mt-0.5">{v}</p>
            </div>
          ))}
        </div>
      )}

      {subTab === "doctors" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {specialists.map((d) => (
            <div key={d.id} className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 shadow-sm space-y-3">
              <div>
                <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">{d.name}</h3>
                <p className="text-xs text-stone-700 dark:text-stone-300">{d.spec}</p>
                <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">{t.experience}: {d.exp} · {d.dist}</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => callPhone(d.phone)} className="min-h-[44px] rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer">
                  <Phone size={14} /> {t.callNow}
                </button>
                <button type="button" onClick={() => openWhatsApp(d.phone, `Hello ${d.name}, I need crop advice via VV Farming.`)} className="min-h-[44px] rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer">
                  <MessageCircle size={14} /> {t.whatsapp}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showAddCrop && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm">
          <form onSubmit={handleAddCrop} className="w-full max-w-md bg-white dark:bg-stone-900 rounded-t-3xl sm:rounded-3xl p-5 pb-safe border border-stone-200 dark:border-stone-800 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-stone-900 dark:text-stone-100">{t.addNewCrop}</h3>
              <button type="button" onClick={() => setShowAddCrop(false)} className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-stone-500 dark:text-stone-400 cursor-pointer"><X size={20} /></button>
            </div>
            <input required value={newCrop.name} onChange={(e) => setNewCrop({ ...newCrop, name: e.target.value })} placeholder="Crop name" className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
            <input required value={newCrop.area} onChange={(e) => setNewCrop({ ...newCrop, area: e.target.value })} placeholder="Area (e.g. 2 Acres)" className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
            <input type="date" value={newCrop.harvest} onChange={(e) => setNewCrop({ ...newCrop, harvest: e.target.value })} className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
            <button type="submit" className="w-full min-h-[44px] rounded-2xl bg-primary text-white text-xs font-extrabold cursor-pointer">{t.save}</button>
          </form>
        </div>
      )}

      {showAddTxn && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm">
          <form onSubmit={handleAddTxn} className="w-full max-w-md bg-white dark:bg-stone-900 rounded-t-3xl sm:rounded-3xl p-5 pb-safe border border-stone-200 dark:border-stone-800 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-stone-900 dark:text-stone-100">{t.addTransaction}</h3>
              <button type="button" onClick={() => setShowAddTxn(false)} className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-stone-500 dark:text-stone-400 cursor-pointer"><X size={20} /></button>
            </div>
            <input required value={newTxn.title} onChange={(e) => setNewTxn({ ...newTxn, title: e.target.value })} placeholder="Description" className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
            <input required type="number" min="1" value={newTxn.amount} onChange={(e) => setNewTxn({ ...newTxn, amount: e.target.value })} placeholder="Amount (₹)" className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
            <select value={newTxn.type} onChange={(e) => setNewTxn({ ...newTxn, type: e.target.value as any })} className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs">
              <option value="expense">{t.expense}</option>
              <option value="income">{t.income}</option>
            </select>
            <button type="submit" className="w-full min-h-[44px] rounded-2xl bg-primary text-white text-xs font-extrabold cursor-pointer">{t.save}</button>
          </form>
        </div>
      )}
    </div>
  );
}

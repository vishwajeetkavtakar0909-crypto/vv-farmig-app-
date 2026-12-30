import React, { useState } from "react";
import { Handshake, CheckCircle2, MapPin, Send } from "lucide-react";
import { Language, translations } from "../translations";
import { notifyUser } from "../lib/contact";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { OfflineBannerInline } from "../components/StateViews";

export default function PartnershipsScreen({ language }: { language: Language }) {
  const t = translations[language];
  const isOnline = useOnlineStatus();
  const [subTab, setSubTab] = useState<"models" | "register">("models");
  const [form, setForm] = useState({ name: "", area: "", village: "", model: "65-35" });

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    notifyUser(
      language === "mr"
        ? "भागीदारी नोंदणी विनंती जतन केली गेली!"
        : language === "hi"
          ? "साझेदारी पंजीकरण अनुरोध सहेजा गया!"
          : "Partnership registration request saved!"
    );
    setForm({ name: "", area: "", village: "", model: "65-35" });
    setSubTab("models");
  };

  return (
    <div className="space-y-4 max-w-5xl mx-auto pb-4">
      {!isOnline && <OfflineBannerInline language={language} />}

      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-4 shadow-sm space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0">
            <Handshake size={20} />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-stone-900 dark:text-stone-100">{t.partnershipFarming}</h2>
            <p className="text-xs text-stone-600 dark:text-stone-400">
              {language === "mr" ? "पारदर्शक नफा वाटणी करार" : language === "hi" ? "पारदर्शी लाभ-बंटवारा मॉडल" : "Transparent profit-sharing farming models"}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setSubTab("models")}
            className={`min-h-[44px] rounded-xl text-xs font-bold cursor-pointer ${
              subTab === "models"
                ? "bg-primary text-white"
                : "bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200"
            }`}
          >
            {t.models}
          </button>
          <button
            type="button"
            onClick={() => setSubTab("register")}
            className={`min-h-[44px] rounded-xl text-xs font-bold cursor-pointer ${
              subTab === "register"
                ? "bg-primary text-white"
                : "bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200"
            }`}
          >
            {t.partnershipRegister}
          </button>
        </div>
      </div>

      {subTab === "models" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            {
              title: "65-35 Crop Share",
              badge: language === "mr" ? "सर्वाधिक पसंती" : language === "hi" ? "लोकप्रिय" : "Popular",
              desc: language === "mr" ? "जमीनदार बियाणे व पाणी पुरवतो, शेतकरी मेहनत व व्यवस्थापन करतो." : language === "hi" ? "ज़मींदार बीज व पानी देता है, किसान मेहनत व प्रबंधन करता है।" : "Landowner provides land & irrigation; farmer handles labor and crop care.",
              points: ["65% Working Farmer", "35% Landowner", "Written seasonal agreement"],
            },
            {
              title: "60-40 Input Split",
              badge: language === "mr" ? "समसमान गुंतवणूक" : language === "hi" ? "समान लागत" : "Shared Cost",
              desc: language === "mr" ? "खते व औषधांचा खर्च निम्मा-निम्मा, नफा ६०-४० प्रमाणात वाटप." : language === "hi" ? "खाद व दवा की लागत आधी-आधी, मुनाफा 60-40।" : "Input expenses shared 50/50 with clear post-harvest payout.",
              points: ["60% Farmer / Operator", "40% Investor / Owner", "Ledger-tracked expenses"],
            },
          ].map((m) => (
            <div key={m.title} className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-extrabold text-stone-900 dark:text-stone-100">{m.title}</h3>
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                  {m.badge}
                </span>
              </div>
              <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed">{m.desc}</p>
              <ul className="space-y-1.5">
                {m.points.map((pt) => (
                  <li key={pt} className="text-xs text-stone-800 dark:text-stone-200 flex items-center gap-2">
                    <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => {
                  setForm((f) => ({ ...f, model: m.title }));
                  setSubTab("register");
                }}
                className="w-full min-h-[44px] rounded-2xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-extrabold cursor-pointer"
              >
                {t.applyPartner}
              </button>
            </div>
          ))}
        </div>
      ) : (
        <form onSubmit={handleRegister} className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 space-y-3 shadow-sm">
          <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">{t.partnershipRegister}</h3>
          <input
            type="text"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder={language === "mr" ? "तुमचे नाव" : language === "hi" ? "आपका नाम" : "Your full name"}
            className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3.5 text-xs"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={form.area}
              onChange={(e) => setForm({ ...form, area: e.target.value })}
              placeholder={language === "mr" ? "जमीन क्षेत्र (एकर)" : language === "hi" ? "भूमि क्षेत्र (एकड़)" : "Land area (acres)"}
              className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3.5 text-xs"
            />
            <div className="relative">
              <MapPin size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                required
                value={form.village}
                onChange={(e) => setForm({ ...form, village: e.target.value })}
                placeholder={language === "mr" ? "गाव / तालुका" : language === "hi" ? "गाँव / तहसील" : "Village / Taluka"}
                className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl pl-9 pr-3.5 text-xs"
              />
            </div>
          </div>
          <select
            value={form.model}
            onChange={(e) => setForm({ ...form, model: e.target.value })}
            className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3.5 text-xs"
          >
            <option value="65-35">65-35 Crop Share</option>
            <option value="60-40">60-40 Input Split</option>
          </select>
          <button
            type="submit"
            className="w-full min-h-[44px] rounded-2xl bg-primary text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Send size={15} /> {t.submit}
          </button>
        </form>
      )}
    </div>
  );
}

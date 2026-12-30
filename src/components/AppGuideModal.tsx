import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  BookOpen, X, Tractor, ShoppingBag, ShieldCheck, MapPin, 
  MessageCircle, CheckCircle2, ChevronRight, HelpCircle, Eye, EyeOff, Sparkles
} from 'lucide-react';
import { Language } from '../translations';

interface AppGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
}

export function AppGuideModal({ isOpen, onClose, language }: AppGuideModalProps) {
  const [activeTopic, setActiveTopic] = useState<'machine' | 'market' | 'privacy' | 'whatsapp' | 'maps'>('machine');

  if (!isOpen) return null;

  const content = {
    mr: {
      title: "VV Farming अ‍ॅप वापर मार्गदर्शक",
      subtitle: "शेतकरी, खरेदीदार आणि ट्रॅक्टर मालकांसाठी सर्व वैशिष्ट्यांची सोपी माहिती",
      topics: {
        machine: {
          title: "🚜 ट्रॅक्टर व शेत यंत्रे भाड्याने घेणे",
          short: "मशिन भाडे, २० किमी परिसर",
          points: [
            "आपल्या गावाजवळील (जसे की २० किमी किंवा तालुक्यानुसार) सर्व ट्रॅक्टर, रोटाव्हेटर, नांगर, हार्वेस्टर आणि फवारणी ड्रोन एकाच ठिकाणी शोधा.",
            "लाईव्ह उपलब्धता (Available Now / उपलब्ध) तपासा जेणेकरून शेतातील काम तातडीने सुरू करता येईल.",
            "थेट ट्रॅक्टर मालकाशी मराठीत व्हॉट्सअ‍ॅप चॅट किंवा फोन कॉलद्वारे बोलून दर ठरवा.",
            "आपला स्वतःचा ट्रॅक्टर किंवा अवजारे देखील इतर शेतकऱ्यांसाठी भाड्याने नोंदवू शकता."
          ]
        },
        market: {
          title: "🌾 जिल्हा व तालुकानिहाय शेतमाल बाजारपेठ",
          short: "शेतमाल खरेदी-विक्री",
          points: [
            "आपल्या जिल्ह्यानुसार (उदा. पुणे, सातारा, नाशिक, कोल्हापूर) आणि तालुक्यानुसार शेतमाल फिल्टर करा.",
            "फळे (हापूस आंबा, डाळिंब, द्राक्षे), भाजीपाला (कांदा, टोमॅटो), धान्य आणि नगदी पिकांचे ताजे भाव तपासा.",
            "मध्यस्थांशिवाय (दलालांशिवाय) थेट खरेदीदार किंवा विक्रेत्या शेतकर्‍यांशी संपर्क साधा.",
            "आपला शेतमाल फोटो, प्रमाण आणि दरासह २ मिनिटांत विक्रीसाठी टाका."
          ]
        },
        privacy: {
          title: "🔒 शेतकरी प्रोफाईल सुरक्षा व गोपनीयता",
          short: "खाजगी / सार्वजनिक माहिती",
          points: [
            "प्रत्येक शेतकऱ्याचे प्रोफाईल स्वतंत्र आहे. आपण कोणती माहिती सार्वजनिक (Public) ठेवायची आणि कोणती खाजगी (Private) ठेवायची हे स्वतः ठरवू शकता.",
            "मोबाईल नंबर खाजगी ठेवल्यास अनोळखी व्यक्तींना नंबर दिसणार नाही, फक्त अ‍ॅपद्वारे संपर्क साधता येईल.",
            "७/१२ गट क्रमांक किंवा पीएम-किसान/KCC संदर्भाची अ‍ॅडमिन तपासणी झाल्यावर '✓ प्रमाणित शेतकरी (Verified Farmer)' बॅज मिळतो (आधार क्रमांक घेतला जात नाही).",
            "जमिनीचे क्षेत्रफळ व पिकांचे तपशील सुरक्षित राहतील."
          ]
        },
        whatsapp: {
          title: "💬 आपल्या पसंतीच्या भाषेत व्हॉट्सअ‍ॅप चॅट",
          short: "मराठी/हिंदी/इंग्रजी मेसेज",
          points: [
            "अ‍ॅपमध्ये आपण जी भाषा निवडाल (मराठी, हिंदी किंवा इंग्रजी), त्याच भाषेत व्हॉट्सअ‍ॅप मेसेज आपोआप तयार होतो.",
            "मेसेजमध्ये ट्रॅक्टरचे नाव, अवजारे, शेतमालाचे नाव आणि गावाचे अंतर आपोआप समाविष्ट होते.",
            "एका टॅपमध्ये व्हॉट्सअ‍ॅप उघडून मालकाशी किंवा खरेदीदाराशी त्वरित संवाद सुरू करा."
          ]
        },
        maps: {
          title: "🗺️ गुगल मॅप्स (Google Maps) थेट दिशादर्शन",
          short: "शेताचा व ट्रॅक्टरचा थेट नकाशा",
          points: [
            "प्रत्येक ट्रॅक्टर आणि शेतमालाच्या कार्डवर 'Google Maps' बटण दिलेले आहे.",
            "त्यावर क्लिक करताच आपल्या मोबाईलमधील गुगल मॅप्स उघडेल आणि शेतापर्यंत पोहोचण्याचा अचूक रस्ता व अंतर दिसेल.",
            "पिनकोड व तालुक्यानुसार जवळचे शेतकरी सहज शोधता येतात."
          ]
        }
      },
      close: "समजले, बंद करा",
      tip: "टीप: आपण सेटिंग्जमध्ये जाऊन कधीही आपल्या आवडीची भाषा (मराठी / हिंदी / इंग्रजी) बदलू शकता."
    },
    hi: {
      title: "VV Farming ऐप उपयोग गाइड",
      subtitle: "किसानों, खरीदारों और ट्रैक्टर मालिकों के लिए सभी सुविधाओं की सरल जानकारी",
      topics: {
        machine: {
          title: "🚜 ट्रैक्टर व कृषि उपकरण किराए पर लें",
          short: "मशीन किराया, 20 किमी दायरा",
          points: [
            "अपने गांव के पास (जैसे 20 किमी या तहसील अनुसार) सभी ट्रैक्टर, रोटावेटर, कंबाइन और स्प्रे ड्रोन खोजें।",
            "लाइव उपलब्धता (Available Now / उपलब्ध) देखें ताकि बुवाई व जुताई का काम समय पर हो सके।",
            "सीधे मशीन मालिक से अपनी भाषा में व्हाट्सएप या कॉल द्वारा बात करें।",
            "अपना स्वयं का ट्रैक्टर या उपकरण भी किराए पर देने के लिए आसानी से जोड़ें।"
          ]
        },
        market: {
          title: "🌾 जिला व तहसील अनुसार फसल मंडी",
          short: "फसल क्रय-विक्रय",
          points: [
            "अपने जिले (पुणे, सतारा, नासिक आदि) और तहसील के अनुसार फसलें और फल खोजें।",
            "बिना किसी बिचौलिए के सीधे किसान या व्यापारी से संपर्क करें।",
            "फलों (आम, अनार, अंगूर), सब्जियों (प्याज, टमाटर) और अनाज की ताजा सूची देखें।",
            "अपनी उपज फोटो और रेट के साथ तुरंत बिक्री के लिए पोस्ट करें।"
          ]
        },
        privacy: {
          title: "🔒 किसान प्रोफाइल सुरक्षा व प्राइवेसी",
          short: "निजी / सार्वजनिक विवरण",
          points: [
            "प्रत्येक किसान अपनी प्रोफ़ाइल में चुन सकता है कि कौन सा विवरण पब्लिक रखना है और कौन सा प्राइवेट।",
            "मोबाइल नंबर को प्राइवेट रखने पर वह किसी को नहीं दिखेगा।",
            "7/12 गट संख्या या पीएम-किसान/KCC संदर्भ की एडमिन जांच के बाद '✓ सत्यापित किसान (Verified Farmer)' बैज मिलता है (आधार नंबर नहीं लिया जाता)।",
            "जमीन व बैंक जानकारी पूरी तरह सुरक्षित रखी जाती है।"
          ]
        },
        whatsapp: {
          title: "💬 आपकी चुनी हुई भाषा में व्हाट्सएप चैट",
          short: "हिंदी/मराठी/अंग्रेजी संदेश",
          points: [
            "ऐप में आप जो भाषा चुनेंगे (हिंदी, मराठी या अंग्रेजी), उसी भाषा में ऑटो-ड्राफ्ट व्हाट्सएप संदेश तैयार होगा।",
            "संदेश में वस्तु का नाम, मूल्य, और स्थान पहले से दर्ज रहेगा।",
            "एक क्लिक में व्हाट्सएप से सीधे सौदेबाजी शुरू करें।"
          ]
        },
        maps: {
          title: "🗺️ गूगल मैप्स (Google Maps) 1-टैप नेविगेशन",
          short: "खेत व ट्रैक्टर का सीधा नक्शा",
          points: [
            "हर ट्रैक्टर और फसल कार्ड पर 'Google Maps' बटन दिया गया है।",
            "क्लिक करते ही गूगल मैप्स पर खेत या ट्रैक्टर तक पहुंचने का रास्ता खुल जाएगा।",
            "पिनकोड और स्थान से नजदीकी दूरी का सटीक पता चलता है।"
          ]
        }
      },
      close: "समझ गया, बंद करें",
      tip: "सुझाव: सेटिंग्स में जाकर कभी भी अपनी भाषा (हिंदी / मराठी / English) बदल सकते हैं।"
    },
    en: {
      title: "VV Farming App User Guide",
      subtitle: "Simple step-by-step instructions for farmers, buyers, and machine owners",
      topics: {
        machine: {
          title: "🚜 Farm Machines & Tractor Rentals",
          short: "Tractor rental & 20 km radius",
          points: [
            "Find tractors, rotavators, seed drills, harvesters, and spraying drones near your location (customizable radius up to 20 km or more).",
            "Check live machine availability ('Available Now' / 'In Work') before booking.",
            "Connect directly with machine owners via localized WhatsApp or phone call.",
            "List your own machinery to earn rental income during farm idle hours."
          ]
        },
        market: {
          title: "🌾 District & Sub-District Marketplace",
          short: "Crop Buy & Sell",
          points: [
            "Filter marketplace goods by District (Pune, Satara, Nashik, etc.) and Sub-district/Taluka.",
            "Discover fresh fruits (Mangoes, Pomegranates, Grapes), vegetables, grains, and cash crops.",
            "Connect directly with farmers and buyers with zero middleman commissions.",
            "List your harvest with photos, transparent pricing, and mandi pickup locations."
          ]
        },
        privacy: {
          title: "🔒 Farmer Profile Security & Privacy",
          short: "Public vs Private Controls",
          points: [
            "Granular privacy controls: Choose which details are Public (visible to buyers) and which are Private (e.g. phone number, exact farmland survey).",
            "Verified Farmer Badge ('✓ Verified Farmer'): Granted after admin review of 7/12 land record or KCC/PM-Kisan reference (no Aadhaar collected).",
            "Custom profile with your specific crops, implements, and village details."
          ]
        },
        whatsapp: {
          title: "💬 Localized WhatsApp Direct Messaging",
          short: "Marathi/Hindi/English WhatsApp",
          points: [
            "Messages are auto-generated in your active app language (Marathi, Hindi, or English).",
            "Includes pre-filled machine tools, crop names, quantities, and village location.",
            "One-tap connection straight into WhatsApp with zero typing hassle."
          ]
        },
        maps: {
          title: "🗺️ 1-Tap Google Maps Navigation",
          short: "Turn-by-turn farm navigation",
          points: [
            "Tap 'Google Maps' on any tractor or produce listing to open turn-by-turn driving directions.",
            "Calculate accurate distances based on pincode and sub-district GPS coordinates."
          ]
        }
      },
      close: "Got it, Close",
      tip: "Tip: You can switch between Marathi, Hindi, and English anytime in Profile / Settings."
    }
  };

  const t = content[language] || content.en;
  const currentTopicData = t.topics[activeTopic];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/70 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.96 }}
        transition={{ type: "spring", stiffness: 380, damping: 34, mass: 0.9 }}
        className="bg-white dark:bg-stone-900 w-full max-w-2xl rounded-3xl shadow-2xl border border-stone-200 dark:border-stone-800 overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-orange-600 via-amber-600 to-emerald-700 p-6 text-white relative">
          <button
            onClick={onClose}
            className="absolute top-5 right-5 w-9 h-9 rounded-full bg-black/20 hover:bg-black/30 flex items-center justify-center text-white transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
          <div className="flex items-center gap-2 mb-1">
            <BookOpen size={22} className="text-amber-200" />
            <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-xs font-bold uppercase tracking-wider">
              Help & Feature Guide
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black">{t.title}</h2>
          <p className="text-xs sm:text-sm text-amber-100 mt-1">{t.subtitle}</p>
        </div>

        {/* Topic Selector Tabs */}
        <div className="flex overflow-x-auto p-2 bg-stone-100 dark:bg-stone-800/60 border-b border-stone-200 dark:border-stone-800 gap-1.5 scrollbar-none">
          <button
            onClick={() => setActiveTopic('machine')}
            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer ${
              activeTopic === 'machine'
                ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20'
                : 'text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-800'
            }`}
          >
            <Tractor size={14} /> {t.topics.machine.short}
          </button>
          <button
            onClick={() => setActiveTopic('market')}
            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer ${
              activeTopic === 'market'
                ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20'
                : 'text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-800'
            }`}
          >
            <ShoppingBag size={14} /> {t.topics.market.short}
          </button>
          <button
            onClick={() => setActiveTopic('privacy')}
            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer ${
              activeTopic === 'privacy'
                ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20'
                : 'text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-800'
            }`}
          >
            <ShieldCheck size={14} /> {t.topics.privacy.short}
          </button>
          <button
            onClick={() => setActiveTopic('whatsapp')}
            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer ${
              activeTopic === 'whatsapp'
                ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20'
                : 'text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-800'
            }`}
          >
            <MessageCircle size={14} /> {t.topics.whatsapp.short}
          </button>
          <button
            onClick={() => setActiveTopic('maps')}
            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer ${
              activeTopic === 'maps'
                ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20'
                : 'text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-800'
            }`}
          >
            <MapPin size={14} /> {t.topics.maps.short}
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-black text-stone-800 dark:text-stone-100">
              {currentTopicData.title}
            </h3>
          </div>

          <div className="space-y-3">
            {currentTopicData.points.map((pt, idx) => (
              <div 
                key={idx} 
                className="flex items-start gap-3 p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-100 dark:border-stone-800"
              >
                <div className="w-6 h-6 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                  <CheckCircle2 size={15} />
                </div>
                <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
                  {pt}
                </p>
              </div>
            ))}
          </div>

          <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs flex items-center gap-2">
            <Sparkles size={16} className="text-amber-600 shrink-0" />
            <span>{t.tip}</span>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-stone-50 dark:bg-stone-800/80 border-t border-stone-200 dark:border-stone-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-6 py-2.5 bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-bold rounded-xl hover:opacity-90 transition-opacity cursor-pointer"
          >
            {t.close}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

// Districts, Sub-Districts (Talukas), Coordinates & Pincodes for Maharashtra Agricultural Hubs
// Pune is the primary default district with all 14 talukas in English, Hindi, and Marathi.

export interface TalukaData {
  name: string;
  nameMr: string;
  nameHi: string;
  pincode: string;
  lat: number;
  lng: number;
}

export interface DistrictData {
  name: string;
  nameMr: string;
  nameHi: string;
  lat: number;
  lng: number;
  defaultPincode: string;
  state?: string;
  isCustom?: boolean;
  subDistricts: TalukaData[];
}

export const DEFAULT_DISTRICT = "Pune";
export const DEFAULT_TALUKA = "Pune City";
export const DEFAULT_PINCODE = "411001";

export const AGRICULTURAL_DISTRICTS: DistrictData[] = [
  {
    name: "Pune",
    nameMr: "पुणे",
    nameHi: "पुणे",
    lat: 18.5204,
    lng: 73.8567,
    defaultPincode: "411001",
    state: "Maharashtra",
    subDistricts: [
      { name: "Pune City", nameMr: "पुणे शहर", nameHi: "पुणे शहर", pincode: "411001", lat: 18.5204, lng: 73.8567 },
      { name: "Haveli", nameMr: "हवेली", nameHi: "हवेली", pincode: "411028", lat: 18.5018, lng: 73.9260 },
      { name: "Baramati", nameMr: "बारामती", nameHi: "बारामती", pincode: "413102", lat: 18.1517, lng: 74.5772 },
      { name: "Indapur", nameMr: "इंदापूर", nameHi: "इंदापुर", pincode: "413106", lat: 18.1135, lng: 75.0289 },
      { name: "Daund", nameMr: "दौंड", nameHi: "दौंड", pincode: "413801", lat: 18.4648, lng: 74.5818 },
      { name: "Shirur", nameMr: "शिरूर", nameHi: "शिरूर", pincode: "412210", lat: 18.8260, lng: 74.3790 },
      { name: "Purandar", nameMr: "पुरंदर (सासवड)", nameHi: "पुरंदर (सासवड)", pincode: "412301", lat: 18.3444, lng: 74.0312 },
      { name: "Bhor", nameMr: "भोर", nameHi: "भोर", pincode: "412206", lat: 18.1486, lng: 73.8442 },
      { name: "Rajgad (Velhe)", nameMr: "राजगड (वेल्हे)", nameHi: "राजगढ़ (वेल्हे)", pincode: "412212", lat: 18.2994, lng: 73.6431 },
      { name: "Mulshi", nameMr: "मुळशी (पौड)", nameHi: "मुलशी (पौड)", pincode: "412108", lat: 18.5262, lng: 73.6054 },
      { name: "Maval", nameMr: "मावळ (वडगाव)", nameHi: "मावल (वडगांव)", pincode: "412106", lat: 18.7421, lng: 73.6275 },
      { name: "Khed", nameMr: "खेड (राजगुरुनगर)", nameHi: "खेड़ (राजगुरुनगर)", pincode: "410505", lat: 18.8548, lng: 73.8886 },
      { name: "Ambegaon", nameMr: "आंबेगाव (घोडेगाव)", nameHi: "आंबेगांव (घोडेगांव)", pincode: "412408", lat: 19.0488, lng: 73.8415 },
      { name: "Junnar", nameMr: "जुन्नर", nameHi: "जुन्नर", pincode: "410502", lat: 19.2080, lng: 73.8780 },
    ],
  },
  {
    name: "Satara",
    nameMr: "सातारा",
    nameHi: "सतारा",
    lat: 17.6805,
    lng: 74.0000,
    defaultPincode: "415001",
    state: "Maharashtra",
    subDistricts: [
      { name: "Koregaon", nameMr: "कोरेगाव", nameHi: "कोरेगांव", pincode: "415501", lat: 17.7015, lng: 74.1738 },
      { name: "Karad", nameMr: "कराड", nameHi: "कराड", pincode: "415110", lat: 17.2891, lng: 74.1818 },
      { name: "Satara", nameMr: "सातारा शहर/ग्रामीण", nameHi: "सतारा ग्रामीण", pincode: "415002", lat: 17.6885, lng: 73.9922 },
      { name: "Wai", nameMr: "वाई", nameHi: "वाई", pincode: "412803", lat: 17.9500, lng: 73.8900 },
      { name: "Phaltan", nameMr: "फलटण", nameHi: "फलटन", pincode: "415523", lat: 17.9860, lng: 74.4320 },
      { name: "Khatav (Vaduj)", nameMr: "खटाव (वडूज)", nameHi: "खटाव (वडूज)", pincode: "415506", lat: 17.6000, lng: 74.4500 },
      { name: "Patan", nameMr: "पाटण", nameHi: "पाटन", pincode: "415206", lat: 17.3710, lng: 73.9010 },
      { name: "Mahabaleshwar", nameMr: "महाबळेश्वर", nameHi: "महाबलेश्वर", pincode: "412806", lat: 17.9237, lng: 73.6586 },
      { name: "Khandala", nameMr: "खंडाळा", nameHi: "खंडाला", pincode: "412802", lat: 18.0470, lng: 74.0300 },
      { name: "Man (Dahiwadi)", nameMr: "माण (दहीवडी)", nameHi: "माण (दहीवडी)", pincode: "415508", lat: 17.6800, lng: 74.6500 },
      { name: "Jawali", nameMr: "जावळी (मेढा)", nameHi: "जावली", pincode: "415012", lat: 17.7700, lng: 73.8300 },
    ],
  },
  {
    name: "Kolhapur",
    nameMr: "कोल्हापूर",
    nameHi: "कोल्हापुर",
    lat: 16.7050,
    lng: 74.2433,
    defaultPincode: "416001",
    state: "Maharashtra",
    subDistricts: [
      { name: "Karvir", nameMr: "करवीर", nameHi: "करवीर", pincode: "416003", lat: 16.7000, lng: 74.2300 },
      { name: "Hatkanangale", nameMr: "हातकणंगले", nameHi: "हातकणंगले", pincode: "416109", lat: 16.7450, lng: 74.4450 },
      { name: "Shirol", nameMr: "शिरोळ", nameHi: "शिरोल", pincode: "416103", lat: 16.7200, lng: 74.6000 },
      { name: "Radhanagari", nameMr: "राधानगरी", nameHi: "राधानगरी", pincode: "416211", lat: 16.4170, lng: 73.9900 },
      { name: "Panhala", nameMr: "पन्हाळा", nameHi: "पन्हाला", pincode: "416201", lat: 16.8140, lng: 74.1160 },
      { name: "Kagal", nameMr: "कागल", nameHi: "कागल", pincode: "416216", lat: 16.5780, lng: 74.3160 },
    ],
  },
  {
    name: "Sangli",
    nameMr: "सांगली",
    nameHi: "सांगली",
    lat: 16.8524,
    lng: 74.5815,
    defaultPincode: "416416",
    state: "Maharashtra",
    subDistricts: [
      { name: "Miraj", nameMr: "मिरज", nameHi: "मिरज", pincode: "416410", lat: 16.8270, lng: 74.6460 },
      { name: "Walwa (Islampur)", nameMr: "वाळवा (इस्लामपूर)", nameHi: "वालवा (इस्लामपुर)", pincode: "415409", lat: 17.0500, lng: 74.2660 },
      { name: "Tasgaon", nameMr: "तासगाव", nameHi: "तासगांव", pincode: "416312", lat: 17.0340, lng: 74.6030 },
      { name: "Shirala", nameMr: "शिराळा", nameHi: "शिराला", pincode: "415408", lat: 16.9800, lng: 74.1300 },
      { name: "Khanapur (Vita)", nameMr: "खानापूर (विटा)", nameHi: "खानापुर (विटा)", pincode: "415311", lat: 17.2750, lng: 74.5370 },
    ],
  },
  {
    name: "Nashik",
    nameMr: "नाशिक",
    nameHi: "नासिक",
    lat: 19.9975,
    lng: 73.7898,
    defaultPincode: "422001",
    state: "Maharashtra",
    subDistricts: [
      { name: "Niphad", nameMr: "निफाड", nameHi: "निफाड", pincode: "422303", lat: 20.0800, lng: 74.1100 },
      { name: "Dindori", nameMr: "दिंडोरी", nameHi: "डिंडोरी", pincode: "422202", lat: 20.2000, lng: 73.8300 },
      { name: "Malegaon", nameMr: "मालेगाव", nameHi: "मालेगांव", pincode: "423203", lat: 20.5500, lng: 74.5300 },
      { name: "Sinnar", nameMr: "सिन्नर", nameHi: "सिन्नर", pincode: "422103", lat: 19.8500, lng: 74.0000 },
      { name: "Yeola", nameMr: "येवला", nameHi: "येवला", pincode: "423401", lat: 20.0400, lng: 74.4800 },
    ],
  },
  {
    name: "Solapur",
    nameMr: "सोलापूर",
    nameHi: "सोलापुर",
    lat: 17.6599,
    lng: 75.9064,
    defaultPincode: "413001",
    state: "Maharashtra",
    subDistricts: [
      { name: "Pandharpur", nameMr: "पंढरपूर", nameHi: "पंढरपुर", pincode: "413304", lat: 17.6770, lng: 75.3260 },
      { name: "Barshi", nameMr: "बार्शी", nameHi: "बार्शी", pincode: "413401", lat: 18.2330, lng: 75.6960 },
      { name: "Malshiras", nameMr: "माळशिरस", nameHi: "मालशिरस", pincode: "413107", lat: 17.8400, lng: 74.9600 },
      { name: "Mohol", nameMr: "मोहोळ", nameHi: "मोहोळ", pincode: "413213", lat: 17.8100, lng: 75.6500 },
    ],
  },
  {
    name: "Ahmednagar",
    nameMr: "अहिल्यानगर (अहमदनगर)",
    nameHi: "अहमदनगर",
    lat: 19.0948,
    lng: 74.7480,
    defaultPincode: "414001",
    state: "Maharashtra",
    subDistricts: [
      { name: "Rahata (Shirdi)", nameMr: "राहाता (शिर्डी)", nameHi: "राहाता (शिर्डी)", pincode: "423107", lat: 19.7000, lng: 74.4800 },
      { name: "Sangamner", nameMr: "संगमनेर", nameHi: "संगमनेर", pincode: "422605", lat: 19.5700, lng: 74.2100 },
      { name: "Kopargaon", nameMr: "कोपरगाव", nameHi: "कोपरगांव", pincode: "423601", lat: 19.8900, lng: 74.4800 },
      { name: "Shrirampur", nameMr: "श्रीरामपूर", nameHi: "श्रीरामपुर", pincode: "413709", lat: 19.6200, lng: 74.6600 },
    ],
  },
  {
    name: "Chhatrapati Sambhajinagar",
    nameMr: "छत्रपती संभाजीनगर",
    nameHi: "छत्रपति संभाजीनगर",
    lat: 19.8762,
    lng: 75.3433,
    defaultPincode: "431001",
    state: "Maharashtra",
    subDistricts: [
      { name: "Paithan", nameMr: "पैठण", nameHi: "पैठन", pincode: "431107", lat: 19.4800, lng: 75.3800 },
      { name: "Vaijapur", nameMr: "वैजापूर", nameHi: "वैजापुर", pincode: "423701", lat: 19.9200, lng: 74.7300 },
      { name: "Gangapur", nameMr: "गंगापूर", nameHi: "गंगापुर", pincode: "431109", lat: 19.7000, lng: 75.0100 },
    ],
  },
  {
    name: "Latur",
    nameMr: "लातूर",
    nameHi: "लातूर",
    lat: 18.4088,
    lng: 76.5604,
    defaultPincode: "413512",
    state: "Maharashtra",
    subDistricts: [
      { name: "Latur", nameMr: "लातूर", nameHi: "लातूर", pincode: "413512", lat: 18.4088, lng: 76.5604 },
      { name: "Udgir", nameMr: "उदगीर", nameHi: "उदगीर", pincode: "413517", lat: 18.3924, lng: 77.1140 },
      { name: "Ausa", nameMr: "औसा", nameHi: "औसा", pincode: "413520", lat: 18.2500, lng: 76.5000 },
      { name: "Nilanga", nameMr: "निलंगा", nameHi: "निलंगा", pincode: "413521", lat: 18.1200, lng: 76.7500 },
      { name: "Ahmedpur", nameMr: "अहमदपूर", nameHi: "अहमदपुर", pincode: "413515", lat: 18.7050, lng: 76.9350 },
      { name: "Chakur", nameMr: "चाकूर", nameHi: "चाकूर", pincode: "413513", lat: 18.5100, lng: 76.8350 },
      { name: "Renapur", nameMr: "रेणापूर", nameHi: "रेणापुर", pincode: "413527", lat: 18.5320, lng: 76.5970 },
      { name: "Deoni", nameMr: "देवणी", nameHi: "देवणी", pincode: "413519", lat: 18.2400, lng: 77.0150 },
      { name: "Jalkot", nameMr: "जळकोट", nameHi: "जळकोट", pincode: "413532", lat: 18.5870, lng: 77.1930 },
      { name: "Shirur Anantpal", nameMr: "शिरूर अनंतपाळ", nameHi: "शिरूर अनंतपाल", pincode: "413544", lat: 18.2950, lng: 76.8150 },
    ],
  },
  {
    name: "Nanded",
    nameMr: "नांदेड",
    nameHi: "नांदेड़",
    lat: 19.1383,
    lng: 77.3210,
    defaultPincode: "431601",
    state: "Maharashtra",
    subDistricts: [
      { name: "Nanded", nameMr: "नांदेड", nameHi: "नांदेड़", pincode: "431601", lat: 19.1383, lng: 77.3210 },
      { name: "Ardhapur", nameMr: "अर्धापूर", nameHi: "अर्धापुर", pincode: "431704", lat: 19.2750, lng: 77.3750 },
      { name: "Bhokar", nameMr: "भोकर", nameHi: "भोकर", pincode: "431801", lat: 19.2100, lng: 77.6700 },
      { name: "Mudkhed", nameMr: "मुदखेड", nameHi: "मुदखेड़", pincode: "431806", lat: 19.1700, lng: 77.5200 },
      { name: "Loha", nameMr: "लोहा", nameHi: "लोहा", pincode: "431708", lat: 18.9600, lng: 77.1100 },
      { name: "Kandhar", nameMr: "कंधार", nameHi: "कंधार", pincode: "431714", lat: 18.8850, lng: 77.2050 },
      { name: "Kinwat", nameMr: "किनवट", nameHi: "किनवट", pincode: "431804", lat: 19.6300, lng: 78.2000 },
      { name: "Hadgaon", nameMr: "हदगाव", nameHi: "हदगांव", pincode: "431712", lat: 19.4950, lng: 77.6650 },
      { name: "Himayatnagar", nameMr: "हिमायतनगर", nameHi: "हिमायतनगर", pincode: "431802", lat: 19.4150, lng: 77.8900 },
      { name: "Dharmabad", nameMr: "धर्माबाद", nameHi: "धर्माबाद", pincode: "431809", lat: 18.8950, lng: 77.8550 },
      { name: "Naigaon", nameMr: "नायगाव (खैरगाव)", nameHi: "नायगांव (खैरगांव)", pincode: "431709", lat: 18.8700, lng: 77.5100 },
      { name: "Umri", nameMr: "उमरी", nameHi: "उमरी", pincode: "431805", lat: 19.0450, lng: 77.6850 },
      { name: "Biloli", nameMr: "बिलोली", nameHi: "बिलोली", pincode: "431710", lat: 18.7700, lng: 77.7200 },
      { name: "Degloor", nameMr: "देगलूर", nameHi: "देगलूर", pincode: "431717", lat: 18.5500, lng: 77.5800 },
      { name: "Mukhed", nameMr: "मुखेड", nameHi: "मुखेड़", pincode: "431715", lat: 18.7050, lng: 77.3650 },
      { name: "Mahur", nameMr: "माहूर", nameHi: "माहूर", pincode: "431721", lat: 19.8350, lng: 77.9150 },
    ],
  },
  {
    name: "Dharashiv",
    nameMr: "धाराशिव",
    nameHi: "धाराशिव",
    lat: 18.1860,
    lng: 76.0419,
    defaultPincode: "413501",
    state: "Maharashtra",
    subDistricts: [
      { name: "Dharashiv", nameMr: "धाराशिव", nameHi: "धाराशिव", pincode: "413501", lat: 18.1860, lng: 76.0419 },
      { name: "Bhoom", nameMr: "भूम", nameHi: "भूम", pincode: "413504", lat: 18.4630, lng: 75.6760 },
      { name: "Kallam", nameMr: "कळंब", nameHi: "कलंब", pincode: "413507", lat: 18.5730, lng: 76.0170 },
      { name: "Paranda", nameMr: "परांडा", nameHi: "परांडा", pincode: "413502", lat: 18.2680, lng: 75.4480 },
      { name: "Washi", nameMr: "वाशी", nameHi: "वाशी", pincode: "413503", lat: 18.5450, lng: 75.7750 },
      { name: "Tuljapur", nameMr: "तुळजापूर", nameHi: "तुलजापुर", pincode: "413601", lat: 18.0120, lng: 76.0680 },
      { name: "Omerga", nameMr: "उमरगा", nameHi: "उमरगा", pincode: "413606", lat: 17.8380, lng: 76.6170 },
      { name: "Lohara", nameMr: "लोहारा", nameHi: "लोहारा", pincode: "413608", lat: 17.9530, lng: 76.3980 },
    ],
  },
];

// All 16 Machine Types (P3)
export const ALL_MACHINE_TYPES = [
  "Tractor",
  "Mini Tractor",
  "Rotavator",
  "Plough",
  "Seed Drill",
  "Rice Transplanter",
  "Sprayer",
  "Spraying Drone",
  "Combine Harvester",
  "Sugarcane Harvester",
  "Thresher",
  "Baler",
  "JCB",
  "Trolley",
  "Water Tanker",
  "Pump",
] as const;

// All 11 Farm Product Categories (P4)
export const PRODUCT_CATEGORIES = [
  { id: "Vegetables", en: "Vegetables", hi: "सब्जियां", mr: "भाजीपाला" },
  { id: "Fruits", en: "Fruits", hi: "फल", mr: "फळे" },
  { id: "Grains", en: "Grains", hi: "अनाज", mr: "धान्य" },
  { id: "Pulses", en: "Pulses", hi: "दालें", mr: "कडधान्य" },
  { id: "Sugarcane & Jaggery", en: "Sugarcane & Jaggery", hi: "गन्ना व गुड़", mr: "ऊस व गूळ" },
  { id: "Flowers", en: "Flowers", hi: "फूल", mr: "फुले" },
  { id: "Dairy", en: "Dairy", hi: "डेयरी", mr: "दुग्धव्यवसाय" },
  { id: "Poultry", en: "Poultry", hi: "पोल्ट्री / अंडे", mr: "कुक्कुटपालन" },
  { id: "Seeds", en: "Seeds", hi: "बीज", mr: "बियाणे" },
  { id: "Fertilizers", en: "Fertilizers", hi: "खाद / उर्वरक", mr: "खते" },
  { id: "Fodder", en: "Fodder", hi: "चारा", mr: "चारा" },
] as const;

// All 6 Agriculture Company Ad Categories (P5)
export const AD_CATEGORIES = [
  { id: "Seeds", en: "Seeds", hi: "बीज", mr: "बियाणे" },
  { id: "Fertilizer", en: "Fertilizer", hi: "उर्वरक", mr: "खते" },
  { id: "Drip Irrigation", en: "Drip Irrigation", hi: "ड्रिप सिंचाई", mr: "ठिबक सिंचन" },
  { id: "Machinery", en: "Machinery", hi: "मशीनरी", mr: "अवजारे व यंत्रे" },
  { id: "Dairy", en: "Dairy", hi: "डेयरी", mr: "दुग्धव्यवसाय" },
  { id: "Crop Insurance", en: "Crop Insurance", hi: "फसल बीमा", mr: "पीक विमा" },
] as const;

export const MAHARASHTRA_DISTRICTS = AGRICULTURAL_DISTRICTS.map((d) => ({
  name: d.name,
  nameMr: d.nameMr,
  nameHi: d.nameHi,
  lat: d.lat,
  lng: d.lng,
  defaultPincode: d.defaultPincode,
  talukas: d.subDistricts.map((s) => s.name),
  subDistricts: d.subDistricts,
}));

export function getDistrictLabel(d: { name: string; nameMr?: string; nameHi?: string }, language: "en" | "hi" | "mr"): string {
  if (language === "mr") return d.nameMr || d.name;
  if (language === "hi") return d.nameHi || d.name;
  return d.name;
}

export function findDistrictByName(name: string | undefined | null, list: DistrictData[] = AGRICULTURAL_DISTRICTS): DistrictData | undefined {
  if (!name) return undefined;
  const clean = name.trim().toLowerCase();
  return list.find((d) => d.name.toLowerCase() === clean);
}

export function getNearbyDistricts(
  districtName: string,
  list: DistrictData[] = AGRICULTURAL_DISTRICTS,
  limit = 4
): Array<DistrictData & { distanceKm: number | null }> {
  const current = findDistrictByName(districtName, list);
  const candidates = list.filter((d) => d.name.toLowerCase() !== districtName.trim().toLowerCase());
  if (!current) {
    return candidates.slice(0, limit).map((d) => ({ ...d, distanceKm: null }));
  }
  return candidates
    .map((d) => ({
      ...d,
      distanceKm: calculateDistanceKm(current.lat, current.lng, d.lat, d.lng),
    }))
    .sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999))
    .slice(0, limit);
}

// Distance Calculation using Haversine formula (km). Returns null when coordinates are missing.
export function calculateDistanceKm(
  lat1?: number | null,
  lon1?: number | null,
  lat2?: number | null,
  lon2?: number | null
): number | null {
  if (
    typeof lat1 !== "number" ||
    typeof lon1 !== "number" ||
    typeof lat2 !== "number" ||
    typeof lon2 !== "number" ||
    !Number.isFinite(lat1) ||
    !Number.isFinite(lon1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lon2) ||
    (lat1 === 0 && lon1 === 0) ||
    (lat2 === 0 && lon2 === 0)
  ) {
    return null;
  }
  const R = 6371;
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

// Resolve Maharashtra district, taluka, or pincode to approximate coordinates
export function lookupMaharashtraArea(
  opts: {
    district?: string;
    sub_district?: string;
    pincode?: string;
  },
  districtsList: DistrictData[] = AGRICULTURAL_DISTRICTS
): { lat: number; lng: number; label: string; district: string; sub_district?: string; pincode?: string } | null {
  const cleanPin = (opts.pincode || "").replace(/\D/g, "").trim();
  if (cleanPin) {
    for (const d of districtsList) {
      const sub = d.subDistricts.find((s) => s.pincode === cleanPin);
      if (sub) {
        return { lat: sub.lat, lng: sub.lng, label: `${sub.name}, ${d.name}`, district: d.name, sub_district: sub.name, pincode: sub.pincode };
      }
      if (d.defaultPincode === cleanPin) {
        return { lat: d.lat, lng: d.lng, label: `${d.name} (${cleanPin})`, district: d.name, pincode: cleanPin };
      }
    }
  }
  if (opts.district) {
    const d = districtsList.find((x) => x.name.toLowerCase() === opts.district!.trim().toLowerCase());
    if (d) {
      if (opts.sub_district) {
        const subNeedle = opts.sub_district.trim().toLowerCase();
        const sub = d.subDistricts.find(
          (s) => s.name.toLowerCase() === subNeedle || s.name.toLowerCase().includes(subNeedle) || subNeedle.includes(s.name.toLowerCase())
        );
        if (sub) {
          return { lat: sub.lat, lng: sub.lng, label: `${sub.name}, ${d.name}`, district: d.name, sub_district: sub.name, pincode: sub.pincode };
        }
      }
      return { lat: d.lat, lng: d.lng, label: d.name, district: d.name, pincode: d.defaultPincode };
    }
  }
  return null;
}

// Privacy-safe Google Maps Directions URL (rounds coordinates to ~1.1 km neighborhood precision)
export function getGoogleMapsUrl(location: string, district?: string, lat?: number | null, lng?: number | null): string {
  if (typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
    const approxLat = Math.round(lat * 100) / 100;
    const approxLng = Math.round(lng * 100) / 100;
    return `https://www.google.com/maps/dir/?api=1&destination=${approxLat},${approxLng}`;
  }
  const query = encodeURIComponent([location, district, "Maharashtra, India"].filter(Boolean).join(", "));
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

// Parse a seller price string like "₹2,400/quintal" or "₹32/kg" into normalized ₹/kg and ₹/quintal
export function parsePriceUnit(priceStr: string): { perKg: number | null; perQuintal: number | null; unit: "kg" | "quintal" | "ton" | "other"; rawNumber: number | null } {
  const s = String(priceStr || "").toLowerCase().replace(/,/g, "");
  const m = s.match(/(\d+(?:\.\d+)?)/);
  if (!m) return { perKg: null, perQuintal: null, unit: "other", rawNumber: null };
  const val = parseFloat(m[1]);
  if (!Number.isFinite(val) || val <= 0) return { perKg: null, perQuintal: null, unit: "other", rawNumber: null };
  if (/\/\s*(kg|kilo|किलो|किग्रॅ)/i.test(s) || /\bper\s*kg\b/i.test(s)) {
    return { perKg: val, perQuintal: Math.round(val * 100), unit: "kg", rawNumber: val };
  }
  if (/\/\s*(q|quintal|qt|क्विंटल)/i.test(s) || /\bper\s*quintal\b/i.test(s)) {
    return { perKg: Math.round((val / 100) * 100) / 100, perQuintal: val, unit: "quintal", rawNumber: val };
  }
  if (/\/\s*(ton|tonne|टन)/i.test(s)) {
    return { perKg: Math.round((val / 1000) * 100) / 100, perQuintal: Math.round((val / 10) * 100) / 100, unit: "ton", rawNumber: val };
  }
  return { perKg: null, perQuintal: null, unit: "other", rawNumber: val };
}

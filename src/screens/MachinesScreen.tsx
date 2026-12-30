import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Truck,
  MapPin,
  Phone,
  MessageCircle,
  Flag,
  Trash2,
  CheckCircle2,
  Plus,
  Image as ImageIcon,
  Navigation,
  ExternalLink,
  Star,
  Fuel,
  UserCheck,
  Wrench,
  Calendar,
  Clock,
  X,
  Check,
  Settings2,
} from "lucide-react";
import { Language, translations } from "../translations";
import { getSafeImageUrl } from "../data/aiPhotoLibrary";
import {
  ALL_MACHINE_TYPES,
  DEFAULT_DISTRICT,
  getDistrictLabel,
  type DistrictData,
} from "../data/locations";
import type { UserLocation } from "../hooks/useUserLocation";
import { apiFetch } from "../lib/api";
import { cachedGetJson, getCached, invalidateCacheByPrefix } from "../lib/cache";
import { useDebounce } from "../hooks/useDebounce";
import { callPhone, openWhatsApp, openMapsDirections, notifyUser } from "../lib/contact";
import { compressImageFile } from "../lib/imageUtils";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { ErrorState, OfflineBannerInline } from "../components/StateViews";
import { DistrictEmptyState } from "../components/DistrictEmptyState";
import { ReportListingModal } from "../components/ReportBlockModal";

const WEEK_DAYS = [
  { id: "Mon", en: "Mon", hi: "सोम", mr: "सोम" },
  { id: "Tue", en: "Tue", hi: "मंगल", mr: "मंगळ" },
  { id: "Wed", en: "Wed", hi: "बुध", mr: "बुध" },
  { id: "Thu", en: "Thu", hi: "गुरु", mr: "गुरु" },
  { id: "Fri", en: "Fri", hi: "शुक्र", mr: "शुक्र" },
  { id: "Sat", en: "Sat", hi: "शनि", mr: "शनि" },
  { id: "Sun", en: "Sun", hi: "रवि", mr: "रवि" },
];

export default function MachinesScreen({
  language,
  currentUser,
  onRequireAuth,
  globalSearch = "",
  userLocation = null,
  onOpenLocationModal,
  selectedDistrict = DEFAULT_DISTRICT,
  districts = [],
  onSelectDistrict,
}: {
  language: Language;
  currentUser?: any;
  onRequireAuth?: (reason?: string) => void;
  globalSearch?: string;
  userLocation?: UserLocation | null;
  onOpenLocationModal?: () => void;
  selectedDistrict?: string;
  districts?: DistrictData[];
  onSelectDistrict?: (d: string) => void;
}) {
  const t = translations[language];
  const isOnline = useOnlineStatus();
  const [machines, setMachines] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState("All");
  const [talukaFilter, setTalukaFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [maxPrice, setMaxPrice] = useState("");
  const debouncedMaxPrice = useDebounce(maxPrice, 300);
  const [radius, setRadius] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [reportTarget, setReportTarget] = useState<any>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Booking Modal state
  const [bookingMachine, setBookingMachine] = useState<any>(null);
  const [bookedSlots, setBookedSlots] = useState<any[]>([]);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingError, setBookingError] = useState("");
  const todayIso = new Date().toISOString().slice(0, 10);
  const [bookingForm, setBookingForm] = useState({
    start_date: todayIso,
    start_time: "08:00",
    end_time: "12:00",
    rate_unit: "hour" as "hour" | "acre" | "day",
    duration: "4",
    work_type: "",
    location: "",
    notes: "",
  });

  // Owner Schedule Modal state
  const [scheduleMachine, setScheduleMachine] = useState<any>(null);
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [scheduleForm, setScheduleForm] = useState({
    status: "Available",
    is_all_time: false,
    work_start_time: "06:00",
    work_end_time: "19:00",
    working_days: WEEK_DAYS.map((d) => d.id),
  });

  // My Bookings Modal state
  const [showMyBookings, setShowMyBookings] = useState(false);
  const [bookingsTab, setBookingsTab] = useState<"buyer" | "owner">("buyer");
  const [buyerBookings, setBuyerBookings] = useState<any[]>([]);
  const [ownerBookings, setOwnerBookings] = useState<any[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);

  const activeDistrictObj = districts.find(
    (d) => d.name.toLowerCase() === selectedDistrict.toLowerCase()
  );
  const talukas = activeDistrictObj?.subDistricts || [];

  const [form, setForm] = useState({
    name: "",
    type: "Tractor",
    brand: "",
    model: "",
    hp: "",
    price_per_hour: "₹850/hr",
    price_per_acre: "",
    price_per_day: "",
    tools: "",
    work_types: "",
    with_driver: "both",
    fuel_included: "excluded",
    village: "",
    sub_district: "",
    district: selectedDistrict,
    photo_url: "",
    work_start_time: "06:00",
    work_end_time: "19:00",
    working_days: WEEK_DAYS.map((d) => d.id),
    is_all_time: false,
  });

  useEffect(() => {
    setTalukaFilter("All");
    setForm((prev) => ({
      ...prev,
      district: selectedDistrict,
      sub_district: "",
    }));
  }, [selectedDistrict]);

  const reqIdRef = useRef(0);

  const loadMachines = useCallback(async (force = false) => {
    const reqId = ++reqIdRef.current;
    const qs = new URLSearchParams();
    if (selectedDistrict) qs.set("district", selectedDistrict);
    if (typeFilter !== "All") qs.set("type", typeFilter);
    if (talukaFilter !== "All") qs.set("sub_district", talukaFilter);
    if (statusFilter !== "All") qs.set("status", statusFilter);
    if (debouncedMaxPrice.trim()) qs.set("maxPrice", debouncedMaxPrice.trim());
    if (userLocation) {
      qs.set("lat", String(userLocation.lat));
      qs.set("lng", String(userLocation.lng));
    }
    if (radius && userLocation) qs.set("radius", radius);
    const url = `/api/machines?${qs.toString()}`;
    const cached = getCached<any[]>(url);
    if (cached && Array.isArray(cached.data)) {
      setMachines(cached.data);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const data = await cachedGetJson<any[]>(url, { force });
      if (reqId !== reqIdRef.current) return;
      setMachines(Array.isArray(data) ? data : []);
    } catch {
      if (reqId !== reqIdRef.current) return;
      if (!cached) {
        setError(
          language === "mr"
            ? "यंत्रांची यादी लोड झाली नाही."
            : language === "hi"
              ? "मशीनें लोड नहीं हो सकीं।"
              : "Failed to load machines."
        );
      }
    } finally {
      if (reqId === reqIdRef.current) setLoading(false);
    }
  }, [selectedDistrict, typeFilter, talukaFilter, statusFilter, debouncedMaxPrice, radius, userLocation, language]);

  useEffect(() => {
    loadMachines(false);
  }, [loadMachines]);

  // Load booked slots for selected machine & date inside Book modal
  useEffect(() => {
    if (!bookingMachine?.id || !bookingForm.start_date) return;
    apiFetch(
      `/api/machines/${encodeURIComponent(bookingMachine.id)}/bookings?date=${encodeURIComponent(bookingForm.start_date)}`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        setBookedSlots(Array.isArray(data?.slots) ? data.slots : []);
      })
      .catch(() => setBookedSlots([]));
  }, [bookingMachine?.id, bookingForm.start_date]);

  const loadMyBookings = useCallback(async () => {
    if (!currentUser) return;
    setBookingsLoading(true);
    try {
      const res = await apiFetch("/api/bookings?scope=all");
      if (res.ok) {
        const data = await res.json();
        setBuyerBookings(Array.isArray(data?.buyerBookings) ? data.buyerBookings : []);
        setOwnerBookings(Array.isArray(data?.ownerBookings) ? data.ownerBookings : []);
      }
    } catch {
      // keep existing
    } finally {
      setBookingsLoading(false);
    }
  }, [currentUser]);

  const handleOpenMyBookings = () => {
    if (!currentUser) {
      onRequireAuth?.(
        language === "mr"
          ? "तुमच्या बुकिंग पाहण्यासाठी लॉग इन करा"
          : language === "hi"
            ? "अपनी बुकिंग देखने के लिए साइन इन करें"
            : "Sign in to view your machine bookings"
      );
      return;
    }
    setShowMyBookings(true);
    loadMyBookings();
  };

  const handleOpenBookModal = (m: any) => {
    if (Number(m.is_demo) === 1 || String(m.phone || "").startsWith("DEMO")) return;
    if (!currentUser) {
      onRequireAuth?.(
        language === "mr"
          ? "यंत्र बुक करण्यासाठी कृपया लॉग इन करा"
          : language === "hi"
            ? "मशीन बुक करने के लिए कृपया साइन इन करें"
            : "Sign in to book this machine"
      );
      return;
    }
    setBookingError("");
    const startDefault = m.is_all_time ? "08:00" : m.work_start_time || "08:00";
    const endHour = Math.min(23, Number(startDefault.split(":")[0] || 8) + 2);
    const maxEnd = m.is_all_time ? "22:00" : m.work_end_time || "19:00";
    const computedEnd = `${String(endHour).padStart(2, "0")}:00`;
    const endDefault = computedEnd > maxEnd && startDefault < maxEnd ? maxEnd : computedEnd;
    setBookingForm({
      start_date: todayIso,
      start_time: startDefault,
      end_time: endDefault,
      rate_unit: "hour",
      duration: "2",
      work_type: "",
      location: [userLocation?.sub_district, userLocation?.district].filter(Boolean).join(", "),
      notes: "",
    });
    setBookingMachine(m);
  };

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingMachine) return;
    setBookingBusy(true);
    setBookingError("");
    try {
      const res = await apiFetch("/api/bookings", {
        method: "POST",
        body: JSON.stringify({
          machine_id: bookingMachine.id,
          start_date: bookingForm.start_date,
          end_date: bookingForm.start_date,
          start_time: bookingForm.start_time,
          end_time: bookingForm.end_time,
          rate_unit: bookingForm.rate_unit,
          duration: Number(bookingForm.duration) || 1,
          work_type: bookingForm.work_type,
          location: bookingForm.location,
          notes: bookingForm.notes,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBookingError(data?.message || "Could not create booking.");
        return;
      }
      notifyUser(
        language === "mr"
          ? "बुकिंग विनंती पाठवली! मालकाच्या मंजुरीनंतर निश्चित होईल."
          : language === "hi"
            ? "बुकिंग अनुरोध भेजा गया! मालिक की स्वीकृति पर पक्का होगा।"
            : "Booking request sent! Awaiting machine owner confirmation."
      );
      setBookingMachine(null);
      loadMyBookings();
    } catch {
      setBookingError("Network error. Please retry.");
    } finally {
      setBookingBusy(false);
    }
  };

  const handleOpenScheduleModal = (m: any) => {
    setScheduleForm({
      status: m.status === "In Work" || m.status === "Unavailable" ? m.status : "Available",
      is_all_time: Number(m.is_all_time) === 1,
      work_start_time: m.work_start_time || "06:00",
      work_end_time: m.work_end_time || "19:00",
      working_days: String(m.working_days || "Mon,Tue,Wed,Thu,Fri,Sat,Sun")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    });
    setScheduleMachine(m);
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleMachine) return;
    setScheduleBusy(true);
    try {
      const res = await apiFetch(`/api/machines/${encodeURIComponent(scheduleMachine.id)}`, {
        method: "PUT",
        body: JSON.stringify({
          status: scheduleForm.status,
          is_all_time: scheduleForm.is_all_time,
          work_start_time: scheduleForm.work_start_time,
          work_end_time: scheduleForm.work_end_time,
          working_days: scheduleForm.working_days.join(","),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        notifyUser(
          language === "mr"
            ? "कामाची वेळ व उपलब्धता जतन झाली!"
            : language === "hi"
              ? "काम का समय और उपलब्धता सहेजी गई!"
              : "Working hours & availability saved!"
        );
        invalidateCacheByPrefix("/api/machines");
        setScheduleMachine(null);
        loadMachines(true);
      } else {
        notifyUser(data?.message || "Could not update schedule.");
      }
    } catch {
      notifyUser("Network error.");
    } finally {
      setScheduleBusy(false);
    }
  };

  const handleUpdateBookingStatus = async (bookingId: string, status: "Confirmed" | "Rejected" | "Cancelled") => {
    try {
      const res = await apiFetch(`/api/bookings/${encodeURIComponent(bookingId)}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        notifyUser(
          language === "mr"
            ? `बुकिंग स्थिती: ${status}`
            : language === "hi"
              ? `बुकिंग स्थिति: ${status}`
              : `Booking marked ${status}.`
        );
        loadMyBookings();
      } else {
        notifyUser(data?.message || "Could not update booking.");
      }
    } catch {
      notifyUser("Network error.");
    }
  };

  const toggleDayInList = (list: string[], dayId: string): string[] => {
    if (list.includes(dayId)) {
      return list.length > 1 ? list.filter((d) => d !== dayId) : list;
    }
    return [...list, dayId];
  };

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 800);
      setForm((prev) => ({ ...prev, photo_url: compressed }));
    } catch (err: any) {
      notifyUser(err?.message || "Image error");
    } finally {
      e.target.value = "";
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth?.(
        language === "mr"
          ? "यंत्र नोंदवण्यासाठी लॉग इन करा"
          : language === "hi"
            ? "मशीन जोड़ने के लिए साइन इन करें"
            : "Sign in to list your machine"
      );
      return;
    }
    try {
      const chosenDist = form.district || selectedDistrict || DEFAULT_DISTRICT;
      const dObj = districts.find((d) => d.name.toLowerCase() === chosenDist.toLowerCase());
      const subObj = dObj?.subDistricts.find((s) => s.name === form.sub_district);
      const res = await apiFetch("/api/machines", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          hp: form.hp ? Number(form.hp) : null,
          working_days: form.working_days.join(","),
          district: chosenDist,
          sub_district: form.sub_district || dObj?.subDistricts[0]?.name || "",
          pincode: subObj?.pincode || dObj?.defaultPincode || "",
          location_lat: subObj?.lat ?? userLocation?.lat ?? dObj?.lat ?? null,
          location_lng: subObj?.lng ?? userLocation?.lng ?? dObj?.lng ?? null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.id) {
        notifyUser(language === "mr" ? "यंत्र जोडले!" : language === "hi" ? "मशीन जोड़ी गई!" : "Machine listed!");
        setForm({
          name: "",
          type: "Tractor",
          brand: "",
          model: "",
          hp: "",
          price_per_hour: "₹850/hr",
          price_per_acre: "",
          price_per_day: "",
          tools: "",
          work_types: "",
          with_driver: "both",
          fuel_included: "excluded",
          village: "",
          sub_district: "",
          district: selectedDistrict,
          photo_url: "",
          work_start_time: "06:00",
          work_end_time: "19:00",
          working_days: WEEK_DAYS.map((d) => d.id),
          is_all_time: false,
        });
        invalidateCacheByPrefix("/api/machines");
        setShowAdd(false);
        loadMachines(true);
      } else {
        notifyUser(data.message || "Could not list machine.");
      }
    } catch {
      notifyUser("Network error.");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await apiFetch(`/api/machines/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (res.ok) {
        invalidateCacheByPrefix("/api/machines");
        setMachines((prev) => prev.filter((m) => m.id !== id));
        notifyUser(language === "mr" ? "यंत्र काढले." : language === "hi" ? "मशीन हटाई गई।" : "Machine removed.");
      }
    } catch {
      notifyUser("Network error.");
    }
  };

  const driverLabel = (v?: string) => {
    if (v === "with") return language === "mr" ? "ड्रायव्हरसह" : language === "hi" ? "ड्राइवर सहित" : "With driver";
    if (v === "without") return language === "mr" ? "ड्रायव्हरशिवाय" : language === "hi" ? "बिना ड्राइवर" : "Without driver";
    return language === "mr" ? "ड्रायव्हरसह / शिवाय" : language === "hi" ? "ड्राइवर सहित/बिना" : "With/Without driver";
  };

  const fuelLabel = (v?: string) => {
    if (v === "included") return language === "mr" ? "इंधन समाविष्ट" : language === "hi" ? "ईंधन शामिल" : "Fuel included";
    return language === "mr" ? "इंधन वेगळे" : language === "hi" ? "ईंधन अलग" : "Fuel excluded";
  };

  const formatAvailability = (m: any) => {
    const isAllTime = Number(m.is_all_time) === 1;
    const reason = String(m.availability_reason || "");
    const avail = Boolean(m.is_available_now ?? String(m.status || "").toLowerCase().includes("available"));
    const start = m.work_start_time || "06:00";
    const end = m.work_end_time || "19:00";

    if (reason === "manual_unavailable" || m.status === "Unavailable") {
      return {
        label: language === "mr" ? "अनुपलब्ध" : language === "hi" ? "अनुपलब्ध" : "Unavailable",
        cls: "bg-red-600 text-white",
        detail: language === "mr" ? "मालकाने तात्पुरते बंद केले" : language === "hi" ? "मालिक द्वारा बंद" : "Marked unavailable by owner",
      };
    }
    if (reason === "manual_busy" || m.status === "In Work") {
      return {
        label: language === "mr" ? "कामावर आहे" : language === "hi" ? "काम पर है" : "In Work",
        cls: "bg-stone-800 text-white",
        detail: `${start}–${end}`,
      };
    }
    if (isAllTime) {
      return {
        label: language === "mr" ? "उपलब्ध (24×7)" : language === "hi" ? "उपलब्ध (24×7)" : "Available 24×7",
        cls: "bg-emerald-600 text-white",
        detail: language === "mr" ? "सर्व वेळी बुकिंगसाठी उपलब्ध" : language === "hi" ? "हर समय बुकिंग के लिए उपलब्ध" : "Open all time for booking",
      };
    }
    if (avail) {
      return {
        label: language === "mr" ? "आता उपलब्ध" : language === "hi" ? "अभी उपलब्ध" : "Available Now",
        cls: "bg-emerald-600 text-white",
        detail: `${start}–${end}`,
      };
    }
    if (reason === "off_day") {
      return {
        label: language === "mr" ? "आज सुट्टी" : language === "hi" ? "आज बंद" : "Closed Today",
        cls: "bg-amber-600 text-white",
        detail: `${start}–${end}`,
      };
    }
    return {
      label: language === "mr" ? "वेळेबाहेर" : language === "hi" ? "समय के बाहर" : "Closed Now",
      cls: "bg-amber-600 text-white",
      detail: language === "mr" ? `उघडण्याची वेळ: ${start}–${end}` : language === "hi" ? `समय: ${start}–${end}` : `Opens ${start}–${end}`,
    };
  };

  const formatDaysShort = (daysCsv?: string) => {
    const arr = String(daysCsv || "Mon,Tue,Wed,Thu,Fri,Sat,Sun")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (arr.length === 7) return language === "mr" ? "दररोज" : language === "hi" ? "रोज़ाना" : "Every day";
    return arr
      .map((id) => {
        const found = WEEK_DAYS.find((d) => d.id === id);
        return found ? (language === "mr" ? found.mr : language === "hi" ? found.hi : found.en) : id;
      })
      .join(", ");
  };

  const q = globalSearch.trim().toLowerCase();
  const visible = machines.filter(
    (m) =>
      !q ||
      String(m.name || "").toLowerCase().includes(q) ||
      String(m.brand || "").toLowerCase().includes(q) ||
      String(m.model || "").toLowerCase().includes(q) ||
      String(m.type || "").toLowerCase().includes(q) ||
      String(m.tools || "").toLowerCase().includes(q) ||
      String(m.work_types || "").toLowerCase().includes(q) ||
      String(m.village || "").toLowerCase().includes(q) ||
      String(m.sub_district || "").toLowerCase().includes(q)
  );

  const districtLabel = activeDistrictObj ? getDistrictLabel(activeDistrictObj, language) : selectedDistrict;

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-4">
      {!isOnline && <OfflineBannerInline language={language} onRetry={loadMachines} />}

      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
              <Truck size={20} />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
                {t.rentMachines} · {districtLabel}
              </h2>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                {language === "mr"
                  ? "मालकाच्या वेळेनुसार थेट यंत्र बुक करा"
                  : language === "hi"
                    ? "मालिक के कार्य समय अनुसार सीधे मशीन बुक करें"
                    : "Check live owner working hours & book machines directly"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleOpenMyBookings}
              className="min-h-[44px] px-3.5 rounded-2xl bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Calendar size={15} />
              <span>{language === "mr" ? "माझ्या बुकिंग" : language === "hi" ? "मेरी बुकिंग" : "My Bookings"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!currentUser) {
                  onRequireAuth?.(
                    language === "mr"
                      ? "यंत्र नोंदवण्यासाठी लॉग इन करा"
                      : language === "hi"
                        ? "मशीन जोड़ने के लिए साइन इन करें"
                        : "Sign in to register your tractor or machine"
                  );
                  return;
                }
                setShowAdd((v) => !v);
              }}
              className="min-h-[44px] px-4 rounded-2xl bg-orange-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus size={15} /> {showAdd ? t.cancel : language === "mr" ? "यंत्र जोडा" : language === "hi" ? "मशीन जोड़ें" : "Add Machine"}
            </button>
          </div>
        </div>

        {/* All 16 machine type filter pills */}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {["All", ...ALL_MACHINE_TYPES].map((tp) => (
            <button
              key={tp}
              type="button"
              onClick={() => setTypeFilter(tp)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer border ${
                typeFilter === tp
                  ? "bg-primary text-white border-primary"
                  : "bg-stone-50 dark:bg-stone-800 text-stone-800 dark:text-stone-200 border-stone-200 dark:border-stone-700"
              }`}
            >
              {tp === "All" ? t.allTypes : tp}
            </button>
          ))}
        </div>

        {/* Taluka, Availability, Max ₹/hr, Distance filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <select
            value={talukaFilter}
            onChange={(e) => setTalukaFilter(e.target.value)}
            aria-label="Filter by taluka"
            className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs font-semibold"
          >
            <option value="All">
              {language === "mr" ? "सर्व तालुके" : language === "hi" ? "सभी तहसील" : "All Talukas"}
            </option>
            {talukas.map((tl) => (
              <option key={tl.name} value={tl.name}>
                {language === "mr" ? tl.nameMr : language === "hi" ? tl.nameHi : tl.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by availability"
            className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs font-semibold"
          >
            <option value="All">{language === "mr" ? "सर्व स्थिती" : language === "hi" ? "सभी स्थिति" : "Any Availability"}</option>
            <option value="Available Now">{language === "mr" ? "आता उपलब्ध" : language === "hi" ? "अभी उपलब्ध" : "Available Now"}</option>
            <option value="In Work">{language === "mr" ? "कामावर" : language === "hi" ? "काम पर" : "In Work"}</option>
            <option value="Unavailable">{language === "mr" ? "अनुपलब्ध" : language === "hi" ? "अनुपलब्ध" : "Unavailable"}</option>
          </select>

          <input
            type="number"
            min="0"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder={language === "mr" ? "कमाल दर ₹/तास" : language === "hi" ? "अधिकतम ₹/घंटा" : "Max ₹/hr (e.g. 1200)"}
            className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
          />

          <button
            type="button"
            onClick={() => onOpenLocationModal?.()}
            className="min-h-[44px] px-3.5 rounded-xl bg-blue-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Navigation size={14} />
            <span className="truncate">{userLocation ? userLocation.label : t.nearMe}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {["", "5", "10", "25", "50"].map((km) => (
            <button
              key={km || "all"}
              type="button"
              onClick={() => {
                if (km && !userLocation) {
                  onOpenLocationModal?.();
                  return;
                }
                setRadius(km);
              }}
              className={`min-h-[40px] px-3 rounded-xl text-xs font-bold cursor-pointer border ${
                radius === km
                  ? "bg-primary text-white border-primary"
                  : "bg-stone-50 dark:bg-stone-800 text-stone-800 dark:text-stone-200 border-stone-200 dark:border-stone-700"
              }`}
            >
              {km ? `${km} km` : t.anyDistance}
            </button>
          ))}
        </div>
      </div>

      {/* Add Machine Form */}
      {showAdd && (
        <form onSubmit={handleAdd} className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 space-y-3 shadow-sm max-w-2xl">
          <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
            {language === "mr" ? "नवीन यंत्र नोंदवा" : language === "hi" ? "नई मशीन जोड़ें" : "Add Farm Machine"}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Machine title (e.g. Mahindra 575 DI XP)" className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs">
              {ALL_MACHINE_TYPES.map((tp) => (
                <option key={tp} value={tp}>{tp}</option>
              ))}
            </select>
            <input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} placeholder="Brand (e.g. Mahindra, John Deere)" className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
            <input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} placeholder="Model (e.g. 575 DI XP Plus)" className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
            <input type="number" min="0" value={form.hp} onChange={(e) => setForm({ ...form, hp: e.target.value })} placeholder="HP (e.g. 47)" className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
            <input required value={form.price_per_hour} onChange={(e) => setForm({ ...form, price_per_hour: e.target.value })} placeholder="Rent per hour (e.g. ₹850/hr)" className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
            <input value={form.price_per_acre} onChange={(e) => setForm({ ...form, price_per_acre: e.target.value })} placeholder="Rent per acre (e.g. ₹1,400/acre)" className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
            <input value={form.price_per_day} onChange={(e) => setForm({ ...form, price_per_day: e.target.value })} placeholder="Rent per day (e.g. ₹5,500/day)" className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
            <select value={form.with_driver} onChange={(e) => setForm({ ...form, with_driver: e.target.value })} className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs">
              <option value="with">{driverLabel("with")}</option>
              <option value="without">{driverLabel("without")}</option>
              <option value="both">{driverLabel("both")}</option>
            </select>
            <select value={form.fuel_included} onChange={(e) => setForm({ ...form, fuel_included: e.target.value })} className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs">
              <option value="excluded">{fuelLabel("excluded")}</option>
              <option value="included">{fuelLabel("included")}</option>
            </select>
            <select value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value, sub_district: "" })} className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs">
              {districts.map((d) => (
                <option key={d.name} value={d.name}>{getDistrictLabel(d, language)}</option>
              ))}
            </select>
            <select value={form.sub_district} onChange={(e) => setForm({ ...form, sub_district: e.target.value })} className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs">
              <option value="">-- Taluka --</option>
              {(districts.find((d) => d.name === form.district)?.subDistricts || []).map((s) => (
                <option key={s.name} value={s.name}>{s.name}</option>
              ))}
            </select>
            <input value={form.village} onChange={(e) => setForm({ ...form, village: e.target.value })} placeholder="Village" className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
            <input value={form.tools} onChange={(e) => setForm({ ...form, tools: e.target.value })} placeholder="Attachments (Rotavator, Plough...)" className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
          </div>

          {/* Owner Working Hours Setup */}
          <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 space-y-2.5">
            <p className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
              <Clock size={14} />
              <span>
                {language === "mr"
                  ? "मालकाची कामाची वेळ व उपलब्धता"
                  : language === "hi"
                    ? "मालिक का कार्य समय और उपलब्धता"
                    : "Owner Working Hours & Availability"}
              </span>
            </p>
            <label className="flex items-center gap-2 text-xs font-bold text-stone-800 dark:text-stone-200 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_all_time}
                onChange={(e) => setForm({ ...form, is_all_time: e.target.checked })}
              />
              {language === "mr" ? "24×7 (सर्व वेळी उपलब्ध)" : language === "hi" ? "24×7 (हर समय उपलब्ध)" : "Available 24×7 (All Time)"}
            </label>
            {!form.is_all_time && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-[11px] font-bold text-stone-600 dark:text-stone-300 space-y-1">
                    <span>{language === "mr" ? "सुरुवात वेळ" : language === "hi" ? "शुरू समय" : "Start Time"}</span>
                    <input type="time" value={form.work_start_time} onChange={(e) => setForm({ ...form, work_start_time: e.target.value })} className="w-full min-h-[40px] bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-2 text-xs" />
                  </label>
                  <label className="text-[11px] font-bold text-stone-600 dark:text-stone-300 space-y-1">
                    <span>{language === "mr" ? "बंद वेळ" : language === "hi" ? "समाप्ति समय" : "End Time"}</span>
                    <input type="time" value={form.work_end_time} onChange={(e) => setForm({ ...form, work_end_time: e.target.value })} className="w-full min-h-[40px] bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-2 text-xs" />
                  </label>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {WEEK_DAYS.map((d) => {
                    const active = form.working_days.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setForm({ ...form, working_days: toggleDayInList(form.working_days, d.id) })}
                        className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold cursor-pointer border ${
                          active
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-stone-700"
                        }`}
                      >
                        {language === "mr" ? d.mr : language === "hi" ? d.hi : d.en}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          <input value={form.work_types} onChange={(e) => setForm({ ...form, work_types: e.target.value })} placeholder="Work types (Plowing, Sowing, Spraying...)" className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs" />
          <div className="flex items-center gap-2">
            <input ref={fileRef} type="file" accept="image/*" onChange={handlePhoto} className="hidden" />
            <button type="button" onClick={() => fileRef.current?.click()} className="min-h-[44px] px-4 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200 text-xs font-bold inline-flex items-center gap-2 cursor-pointer">
              <ImageIcon size={15} /> {t.uploadPhoto} (≤800px)
            </button>
            {form.photo_url && <img src={form.photo_url} alt="Preview" className="w-12 h-12 rounded-xl object-cover" />}
          </div>
          <button type="submit" className="w-full min-h-[44px] rounded-2xl bg-primary text-white text-xs font-extrabold cursor-pointer">{t.save}</button>
        </form>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-80 rounded-3xl bg-stone-200 dark:bg-stone-800" />
          ))}
        </div>
      ) : error ? (
        <ErrorState language={language} message={error} onRetry={loadMachines} />
      ) : visible.length === 0 ? (
        <DistrictEmptyState
          district={selectedDistrict}
          districts={districts}
          language={language}
          onSelectDistrict={(d) => onSelectDistrict?.(d)}
          onAddFirst={() => {
            if (!currentUser) {
              onRequireAuth?.("Sign in to add the first machine");
              return;
            }
            setShowAdd(true);
          }}
          addButtonLabel={language === "mr" ? "पहिले यंत्र जोडा" : language === "hi" ? "पहली मशीन जोड़ें" : "Add the first one"}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visible.map((m) => {
            const isDemo = Number(m.is_demo) === 1;
            const isVerified = !isDemo && Number(m.is_verified) === 1;
            const isOwner = Boolean(currentUser?.id && m.owner_id === currentUser.id);
            const isSampleRate = Number(m.is_sample_rate) === 1 || isDemo;
            const avail = formatAvailability(m);
            const canBook = !isDemo && m.status !== "Unavailable";

            return (
              <div key={m.id} className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl overflow-hidden shadow-sm flex flex-col">
                <div className="relative h-44 bg-stone-200 dark:bg-stone-800">
                  <img
                    src={getSafeImageUrl(m.photo_url, m.type, m.name)}
                    alt={m.name}
                    width={400}
                    height={260}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = getSafeImageUrl(undefined, m.type, m.name);
                    }}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                    {isDemo ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-500 text-stone-950 text-xs font-extrabold">DEMO</span>
                    ) : isVerified ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1">
                        <CheckCircle2 size={12} /> {t.verifiedFarmer}
                      </span>
                    ) : null}
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${avail.cls}`}>
                      {avail.label}
                    </span>
                  </div>
                  {!isDemo && (
                    <button
                      type="button"
                      onClick={() => (isOwner ? handleDelete(m.id) : setReportTarget(m))}
                      aria-label={isOwner ? "Delete machine" : "Report machine"}
                      className="absolute top-2.5 right-2.5 min-w-[44px] min-h-[44px] rounded-full bg-black/55 text-white flex items-center justify-center cursor-pointer"
                    >
                      {isOwner ? <Trash2 size={16} /> : <Flag size={16} />}
                    </button>
                  )}
                </div>

                <div className="p-4 flex-1 flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100 leading-snug">{m.name}</h3>
                      <p className="text-xs text-stone-600 dark:text-stone-400">
                        {[m.type, m.brand, m.model, m.hp ? `${m.hp} HP` : ""].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    {typeof m.owner_rating === "number" && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-amber-300 shrink-0">
                        <Star size={12} className="fill-current" />
                        {m.owner_rating.toFixed(1)}
                        {(Number(m.rating_is_demo) === 1 || isDemo) && (
                          <span className="text-[10px] font-semibold">(Demo)</span>
                        )}
                      </span>
                    )}
                  </div>

                  {/* Working Hours & Live Availability Strip */}
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-stone-700 dark:text-stone-300 bg-stone-50 dark:bg-stone-800/80 border border-stone-200 dark:border-stone-700 rounded-xl px-2.5 py-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Clock size={13} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span className="truncate">
                        {Number(m.is_all_time) === 1
                          ? avail.detail
                          : `${m.work_start_time || "06:00"}–${m.work_end_time || "19:00"} · ${formatDaysShort(m.working_days)}`}
                      </span>
                    </div>
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => handleOpenScheduleModal(m)}
                        className="px-2 py-1 rounded-lg bg-primary/10 text-primary dark:text-emerald-300 font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Settings2 size={12} />
                        <span>{language === "mr" ? "वेळ बदला" : language === "hi" ? "समय बदलें" : "Set Hours"}</span>
                      </button>
                    )}
                  </div>

                  {/* Rent rates */}
                  <div className="bg-orange-50/70 dark:bg-orange-950/30 border border-orange-200/70 dark:border-orange-900/50 rounded-xl p-2.5 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-extrabold text-orange-700 dark:text-orange-300 tabular-nums">
                      {m.price_per_hour && <span>{m.price_per_hour}</span>}
                      {m.price_per_acre && <span>{m.price_per_acre}</span>}
                      {m.price_per_day && <span>{m.price_per_day}</span>}
                    </div>
                    {isSampleRate && (
                      <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                        {language === "mr" ? "नमुना दर (Sample rate)" : language === "hi" ? "अनुमानित / नमूना दर (Sample rate)" : "Sample rate"}
                      </p>
                    )}
                  </div>

                  {m.tools && (
                    <p className="text-xs text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
                      <Wrench size={13} className="text-stone-500 shrink-0" />
                      <span className="line-clamp-1">{m.tools}</span>
                    </p>
                  )}

                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-stone-600 dark:text-stone-400">
                    <span className="inline-flex items-center gap-1">
                      <UserCheck size={13} className="shrink-0" /> {driverLabel(m.with_driver)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Fuel size={13} className="shrink-0" /> {fuelLabel(m.fuel_included)}
                    </span>
                  </div>

                  <p className="text-xs text-stone-600 dark:text-stone-400 flex items-center gap-1">
                    <MapPin size={13} className="text-orange-500 shrink-0" />
                    <span className="truncate">{[m.village, m.sub_district, m.district].filter(Boolean).join(", ") || "-"}</span>
                    <span className="ml-auto font-bold tabular-nums shrink-0">
                      {typeof m.distance === "number"
                        ? language === "mr" || language === "hi"
                          ? `${m.distance} किमी`
                          : `${m.distance} km away`
                        : language === "mr"
                          ? "अंतर अज्ञात"
                          : language === "hi"
                            ? "दूरी अज्ञात"
                            : "Distance unknown"}
                    </span>
                  </p>

                  {isDemo && <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">{t.demoContactDisabled}</p>}

                  {/* Primary CTA: Book Machine */}
                  <button
                    type="button"
                    disabled={!canBook}
                    onClick={() => handleOpenBookModal(m)}
                    className="mt-auto w-full min-h-[44px] rounded-xl bg-primary hover:bg-primary/90 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Calendar size={15} />
                    <span>
                      {isDemo
                        ? language === "mr" ? "डेमो (बुकिंग बंद)" : language === "hi" ? "डेमो (बुकिंग बंद)" : "Demo (Booking disabled)"
                        : m.status === "Unavailable"
                          ? language === "mr" ? "सध्या अनुपलब्ध" : language === "hi" ? "अभी अनुपलब्ध" : "Unavailable"
                          : language === "mr" ? "यंत्र बुक करा" : language === "hi" ? "मशीन बुक करें" : "Book Machine"}
                    </span>
                  </button>

                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      disabled={isDemo}
                      onClick={() => callPhone(m.phone)}
                      className="min-h-[44px] rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Phone size={14} /> {t.call}
                    </button>
                    <button
                      type="button"
                      disabled={isDemo}
                      onClick={() => openWhatsApp(m.phone, `Hello, I want to book ${m.name} on VV Farming.`)}
                      className="min-h-[44px] rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <MessageCircle size={14} /> WA
                    </button>
                    <button
                      type="button"
                      onClick={() => openMapsDirections(m.location_lat, m.location_lng, m.google_maps_url || [m.sub_district, m.district].filter(Boolean).join(", "))}
                      className="min-h-[44px] rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <ExternalLink size={14} /> {t.map}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Book Machine Modal */}
      {bookingMachine && (
        <div className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSubmitBooking}
            className="w-full sm:max-w-md bg-white dark:bg-stone-900 rounded-t-3xl sm:rounded-3xl border border-stone-200 dark:border-stone-800 shadow-2xl p-5 pb-safe space-y-3 max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
                  {language === "mr" ? "यंत्र बुक करा" : language === "hi" ? "मशीन बुक करें" : "Book Machine"}
                </h3>
                <p className="text-xs font-semibold text-primary dark:text-emerald-400">{bookingMachine.name}</p>
              </div>
              <button type="button" onClick={() => setBookingMachine(null)} className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-stone-500 cursor-pointer">
                <X size={20} />
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 text-xs text-emerald-900 dark:text-emerald-200 space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <Clock size={13} />
                <span>
                  {Number(bookingMachine.is_all_time) === 1
                    ? language === "mr" ? "मालकाची वेळ: 24×7 उपलब्ध" : language === "hi" ? "मालिक का समय: 24×7 उपलब्ध" : "Owner hours: Available 24×7"
                    : `${language === "mr" ? "मालकाची वेळ:" : language === "hi" ? "मालिक का समय:" : "Owner hours:"} ${bookingMachine.work_start_time || "06:00"}–${bookingMachine.work_end_time || "19:00"} (${formatDaysShort(bookingMachine.working_days)})`}
                </span>
              </p>
              {bookedSlots.length > 0 && (
                <p className="text-[11px] text-amber-800 dark:text-amber-300 font-semibold">
                  {language === "mr" ? "या तारखेस आधीच बुक केलेल्या वेळा: " : language === "hi" ? "इस तारीख को बुक समय: " : "Already booked slots: "}
                  {bookedSlots.map((s) => `${s.start_time || "?"}–${s.end_time || "?"}`).join(", ")}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300 space-y-1">
                <span>{language === "mr" ? "बुकिंग तारीख" : language === "hi" ? "बुकिंग तारीख" : "Booking Date"}</span>
                <input
                  required
                  type="date"
                  min={todayIso}
                  value={bookingForm.start_date}
                  onChange={(e) => setBookingForm({ ...bookingForm, start_date: e.target.value })}
                  className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs font-bold text-stone-700 dark:text-stone-300 space-y-1">
                  <span>{language === "mr" ? "सुरुवात वेळ" : language === "hi" ? "शुरू समय" : "Start Time"}</span>
                  <input
                    required
                    type="time"
                    value={bookingForm.start_time}
                    onChange={(e) => setBookingForm({ ...bookingForm, start_time: e.target.value })}
                    className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
                  />
                </label>
                <label className="text-xs font-bold text-stone-700 dark:text-stone-300 space-y-1">
                  <span>{language === "mr" ? "बंद वेळ" : language === "hi" ? "समाप्ति समय" : "End Time"}</span>
                  <input
                    required
                    type="time"
                    value={bookingForm.end_time}
                    onChange={(e) => setBookingForm({ ...bookingForm, end_time: e.target.value })}
                    className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={bookingForm.rate_unit}
                  onChange={(e) => setBookingForm({ ...bookingForm, rate_unit: e.target.value as any })}
                  className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
                >
                  <option value="hour">{language === "mr" ? "तासानुसार" : language === "hi" ? "घंटे के अनुसार" : "Per Hour"}</option>
                  <option value="acre">{language === "mr" ? "एकरनुसार" : language === "hi" ? "एकड़ के अनुसार" : "Per Acre"}</option>
                  <option value="day">{language === "mr" ? "दिवसानुसार" : language === "hi" ? "दिन के अनुसार" : "Per Day"}</option>
                </select>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={bookingForm.duration}
                  onChange={(e) => setBookingForm({ ...bookingForm, duration: e.target.value })}
                  placeholder="Qty / Hours"
                  className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
                />
              </div>

              <input
                value={bookingForm.work_type}
                onChange={(e) => setBookingForm({ ...bookingForm, work_type: e.target.value })}
                placeholder={language === "mr" ? "कामाचा प्रकार (उदा. नांगरणी, फवारणी)" : language === "hi" ? "काम का प्रकार (जैसे जुताई)" : "Work type (e.g. Ploughing, Spraying)"}
                className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
              />
              <input
                value={bookingForm.location}
                onChange={(e) => setBookingForm({ ...bookingForm, location: e.target.value })}
                placeholder={language === "mr" ? "गाव / शेताचा परिसर" : language === "hi" ? "गांव / खेत का क्षेत्र" : "Village / Farm Area"}
                className="min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
              />
              <textarea
                rows={2}
                value={bookingForm.notes}
                onChange={(e) => setBookingForm({ ...bookingForm, notes: e.target.value })}
                placeholder={language === "mr" ? "अतिरिक्त सूचना (ऐच्छिक)" : language === "hi" ? "अन्य विवरण (वैकल्पिक)" : "Notes (optional)"}
                className="bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl p-3 text-xs"
              />
            </div>

            {bookingError && (
              <p className="text-xs font-bold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl p-2.5">
                {bookingError}
              </p>
            )}

            <button
              type="submit"
              disabled={bookingBusy}
              className="w-full min-h-[48px] rounded-2xl bg-primary text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {bookingBusy ? "..." : language === "mr" ? "बुकिंग निश्चित करा" : language === "hi" ? "बुकिंग अनुरोध भेजें" : "Confirm Booking Request"}
            </button>
          </form>
        </div>
      )}

      {/* Owner Schedule & Status Modal */}
      {scheduleMachine && (
        <div className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSaveSchedule}
            className="w-full sm:max-w-md bg-white dark:bg-stone-900 rounded-t-3xl sm:rounded-3xl border border-stone-200 dark:border-stone-800 shadow-2xl p-5 pb-safe space-y-3.5 max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
                  {language === "mr" ? "कामाची वेळ व स्थिती" : language === "hi" ? "कार्य समय व स्थिति" : "Working Hours & Availability"}
                </h3>
                <p className="text-xs font-semibold text-primary dark:text-emerald-400">{scheduleMachine.name}</p>
              </div>
              <button type="button" onClick={() => setScheduleMachine(null)} className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-stone-500 cursor-pointer">
                <X size={20} />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-stone-700 dark:text-stone-300">
                {language === "mr" ? "सध्याची स्थिती" : language === "hi" ? "वर्तमान स्थिति" : "Manual Status"}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(["Available", "In Work", "Unavailable"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setScheduleForm({ ...scheduleForm, status: st })}
                    className={`min-h-[42px] rounded-xl text-xs font-bold cursor-pointer border ${
                      scheduleForm.status === st
                        ? "bg-primary text-white border-primary"
                        : "bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-200 border-stone-200 dark:border-stone-700"
                    }`}
                  >
                    {st === "Available"
                      ? language === "mr" ? "उपलब्ध" : language === "hi" ? "उपलब्ध" : "Available"
                      : st === "In Work"
                        ? language === "mr" ? "कामावर" : language === "hi" ? "काम पर" : "In Work"
                        : language === "mr" ? "बंद" : language === "hi" ? "बंद" : "Unavailable"}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-bold text-stone-800 dark:text-stone-200 cursor-pointer">
              <input
                type="checkbox"
                checked={scheduleForm.is_all_time}
                onChange={(e) => setScheduleForm({ ...scheduleForm, is_all_time: e.target.checked })}
              />
              {language === "mr" ? "24×7 (सर्व वेळी उपलब्ध)" : language === "hi" ? "24×7 (हर समय उपलब्ध)" : "Available 24×7 (All Time)"}
            </label>

            {!scheduleForm.is_all_time && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs font-bold text-stone-700 dark:text-stone-300 space-y-1">
                    <span>{language === "mr" ? "सुरुवात वेळ" : language === "hi" ? "शुरू समय" : "Start Time"}</span>
                    <input
                      type="time"
                      value={scheduleForm.work_start_time}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, work_start_time: e.target.value })}
                      className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
                    />
                  </label>
                  <label className="text-xs font-bold text-stone-700 dark:text-stone-300 space-y-1">
                    <span>{language === "mr" ? "बंद वेळ" : language === "hi" ? "समाप्ति समय" : "End Time"}</span>
                    <input
                      type="time"
                      value={scheduleForm.work_end_time}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, work_end_time: e.target.value })}
                      className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl px-3 text-xs"
                    />
                  </label>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-stone-700 dark:text-stone-300">
                    {language === "mr" ? "कामाचे दिवस" : language === "hi" ? "काम के दिन" : "Working Days"}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {WEEK_DAYS.map((d) => {
                      const active = scheduleForm.working_days.includes(d.id);
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() =>
                            setScheduleForm({
                              ...scheduleForm,
                              working_days: toggleDayInList(scheduleForm.working_days, d.id),
                            })
                          }
                          className={`min-h-[38px] px-3 rounded-xl text-xs font-bold cursor-pointer border ${
                            active
                              ? "bg-emerald-600 text-white border-emerald-600"
                              : "bg-stone-50 dark:bg-stone-800 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-stone-700"
                          }`}
                        >
                          {language === "mr" ? d.mr : language === "hi" ? d.hi : d.en}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={scheduleBusy}
              className="w-full min-h-[48px] rounded-2xl bg-primary text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {scheduleBusy ? "..." : t.save}
            </button>
          </form>
        </div>
      )}

      {/* My Bookings & Incoming Requests Modal */}
      {showMyBookings && (
        <div className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="w-full sm:max-w-lg bg-white dark:bg-stone-900 rounded-t-3xl sm:rounded-3xl border border-stone-200 dark:border-stone-800 shadow-2xl p-5 pb-safe space-y-3.5 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
                {language === "mr" ? "माझ्या बुकिंग" : language === "hi" ? "मेरी बुकिंग" : "Machine Bookings"}
              </h3>
              <button type="button" onClick={() => setShowMyBookings(false)} className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-stone-500 cursor-pointer">
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setBookingsTab("buyer")}
                className={`min-h-[42px] rounded-xl text-xs font-bold cursor-pointer ${
                  bookingsTab === "buyer" ? "bg-primary text-white" : "bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300"
                }`}
              >
                {language === "mr" ? `माझ्या विनंत्या (${buyerBookings.length})` : language === "hi" ? `मेरे अनुरोध (${buyerBookings.length})` : `My Requests (${buyerBookings.length})`}
              </button>
              <button
                type="button"
                onClick={() => setBookingsTab("owner")}
                className={`min-h-[42px] rounded-xl text-xs font-bold cursor-pointer ${
                  bookingsTab === "owner" ? "bg-primary text-white" : "bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300"
                }`}
              >
                {language === "mr" ? `आलेल्या विनंत्या (${ownerBookings.length})` : language === "hi" ? `आई बुकिंग (${ownerBookings.length})` : `Incoming (${ownerBookings.length})`}
              </button>
            </div>

            {bookingsLoading ? (
              <p className="text-xs text-stone-500 py-4 text-center">Loading...</p>
            ) : bookingsTab === "buyer" ? (
              buyerBookings.length === 0 ? (
                <p className="text-xs text-stone-500 py-6 text-center">
                  {language === "mr" ? "तुम्ही अद्याप कोणतेही यंत्र बुक केलेले नाही." : language === "hi" ? "आपने अभी कोई मशीन बुक नहीं की है।" : "No booking requests yet."}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {buyerBookings.map((b) => (
                    <div key={b.id} className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 space-y-1.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-extrabold text-stone-900 dark:text-stone-100">{b.joined_machine_name || b.machine_name}</p>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          b.status === "Confirmed" ? "bg-emerald-600 text-white" : b.status === "Rejected" || b.status === "Cancelled" ? "bg-red-600 text-white" : "bg-amber-500 text-stone-950"
                        }`}>
                          {b.status}
                        </span>
                      </div>
                      <p className="text-stone-600 dark:text-stone-400">
                        {b.start_date} {b.start_time && b.end_time ? `· ${b.start_time}–${b.end_time}` : ""} · {b.duration || 1} {b.rate_unit || "hour"}
                      </p>
                      {b.work_type && <p className="text-stone-600 dark:text-stone-400">{b.work_type}</p>}
                      {b.status === "Pending" && (
                        <button
                          type="button"
                          onClick={() => handleUpdateBookingStatus(b.id, "Cancelled")}
                          className="min-h-[36px] px-3 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 font-bold cursor-pointer"
                        >
                          {language === "mr" ? "रद्द करा" : language === "hi" ? "रद्द करें" : "Cancel"}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )
            ) : ownerBookings.length === 0 ? (
              <p className="text-xs text-stone-500 py-6 text-center">
                {language === "mr" ? "तुमच्या यंत्रांसाठी सध्या कोणतीही बुकिंग नाही." : language === "hi" ? "आपकी मशीनों के लिए अभी कोई बुकिंग नहीं।" : "No incoming bookings for your machines."}
              </p>
            ) : (
              <div className="space-y-2.5">
                {ownerBookings.map((b) => (
                  <div key={b.id} className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-extrabold text-stone-900 dark:text-stone-100">{b.joined_machine_name || b.machine_name}</p>
                        <p className="text-stone-600 dark:text-stone-400">
                          {b.buyer_name || "Farmer"} {b.buyer_phone ? `· ${b.buyer_phone}` : ""}
                        </p>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        b.status === "Confirmed" ? "bg-emerald-600 text-white" : b.status === "Rejected" || b.status === "Cancelled" ? "bg-red-600 text-white" : "bg-amber-500 text-stone-950"
                      }`}>
                        {b.status}
                      </span>
                    </div>
                    <p className="text-stone-600 dark:text-stone-400">
                      {b.start_date} {b.start_time && b.end_time ? `· ${b.start_time}–${b.end_time}` : ""} {b.location ? `· ${b.location}` : ""}
                    </p>
                    {b.work_type && <p className="text-stone-600 dark:text-stone-400">{b.work_type}</p>}
                    {b.status === "Pending" && (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleUpdateBookingStatus(b.id, "Confirmed")}
                          className="min-h-[40px] rounded-xl bg-emerald-600 text-white font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Check size={14} /> {language === "mr" ? "मंजूर करा" : language === "hi" ? "मंजूर करें" : "Confirm"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateBookingStatus(b.id, "Rejected")}
                          className="min-h-[40px] rounded-xl bg-red-600 text-white font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <X size={14} /> {language === "mr" ? "नाकारा" : language === "hi" ? "अस्वीकार" : "Reject"}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <ReportListingModal
        isOpen={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        targetType="machine"
        targetId={reportTarget?.id || ""}
        targetName={reportTarget?.name || ""}
        ownerId={reportTarget?.owner_id || undefined}
        language={language}
        isSignedIn={Boolean(currentUser)}
        onRequireAuth={onRequireAuth}
        onBlocked={() => loadMachines()}
      />
    </div>
  );
}

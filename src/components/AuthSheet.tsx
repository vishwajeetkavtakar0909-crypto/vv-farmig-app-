import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Lock,
  Eye,
  EyeOff,
  AlertTriangle,
  CheckCircle2,
  X,
  MessageCircle,
  ShieldCheck,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { apiFetch } from '../lib/api';
import { Language, translations } from '../translations';
import { AGRICULTURAL_DISTRICTS, DEFAULT_DISTRICT, getDistrictLabel } from '../data/locations';

type AuthMode = 'login' | 'register' | 'otp';

interface AuthSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onLogin: (user: any, token?: string) => void;
  language: Language;
  setLanguage: (l: Language) => void;
  promptReason?: string;
}

export function AuthSheet({
  isOpen,
  onClose,
  onLogin,
  language,
  setLanguage,
  promptReason,
}: AuthSheetProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState('');
  const [regName, setRegName] = useState('');
  const [regLand, setRegLand] = useState('5 Acres');
  const [regDistrict, setRegDistrict] = useState(DEFAULT_DISTRICT);
  const [regLocation, setRegLocation] = useState('Pune, MH');

  // WhatsApp OTP state
  const [otpPhone, setOtpPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpName, setOtpName] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpConfigured, setOtpConfigured] = useState<boolean | null>(null);
  const [resendTimer, setResendTimer] = useState(0);
  const [infoMsg, setInfoMsg] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const t = translations[language];

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setInfoMsg('');
    apiFetch('/api/auth/otp/status')
      .then((res) => res.json())
      .then((data) => {
        if (typeof data?.configured === 'boolean') {
          setOtpConfigured(data.configured);
        }
      })
      .catch(() => setOtpConfigured(null));
  }, [isOpen]);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const id = setTimeout(() => setResendTimer((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(id);
  }, [resendTimer]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    if (!username.trim()) {
      setErrorMsg(
        language === 'mr'
          ? 'कृपया युझरनेम किंवा 10 अंकी मोबाईल नंबर टाका.'
          : language === 'hi'
            ? 'कृपया यूज़रनेम या 10 अंकों का मोबाइल नंबर दर्ज करें।'
            : 'Please enter your username or 10-digit mobile number.'
      );
      return;
    }
    if (!password || password.length < 4) {
      setErrorMsg(
        language === 'mr'
          ? 'कृपया तुमचा पासवर्ड टाका.'
          : language === 'hi'
            ? 'कृपया अपना पासवर्ड दर्ज करें।'
            : 'Please enter your password.'
      );
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        onLogin(data.user, data.token);
        onClose();
      } else {
        setErrorMsg(
          data.message ||
            (language === 'mr'
              ? 'चुकीची माहिती. कृपया पुन्हा तपासा.'
              : language === 'hi'
                ? 'गलत जानकारी। कृपया पुनः जांचें।'
                : 'Invalid credentials. Please check your details.')
        );
      }
    } catch {
      setErrorMsg(
        language === 'mr'
          ? 'नेटवर्क त्रुटी. लॉग इन करता आले नाही.'
          : language === 'hi'
            ? 'नेटवर्क त्रुटि। साइन इन नहीं हो सका।'
            : 'Network error. Unable to sign in. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    const cleanPhone = phone.replace(/\D/g, '');

    if (cleanPhone.length !== 10) {
      setErrorMsg(
        language === 'mr'
          ? 'कृपया वैध 10 अंकी मोबाईल नंबर टाका.'
          : language === 'hi'
            ? 'कृपया सही 10 अंकों का मोबाइल नंबर दर्ज करें।'
            : 'Please enter a valid 10-digit mobile number.'
      );
      return;
    }
    if (!password || password.length < 8) {
      setErrorMsg(
        language === 'mr'
          ? 'पासवर्ड किमान 8 अक्षरांचा असावा.'
          : language === 'hi'
            ? 'पासवर्ड कम से कम 8 अक्षरों का होना चाहिए।'
            : 'Password must be at least 8 characters long.'
      );
      return;
    }
    if (!regName.trim()) {
      setErrorMsg(
        language === 'mr'
          ? 'कृपया तुमचे पूर्ण नाव टाका.'
          : language === 'hi'
            ? 'कृपया अपना पूरा नाम दर्ज करें।'
            : 'Please enter your full name.'
      );
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          phone: cleanPhone,
          password,
          name: regName.trim(),
          farmland: regLand,
          district: regDistrict,
          location: regLocation || `${regDistrict}, MH`,
          role: 'Farmer',
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        onLogin(data.user, data.token);
        onClose();
      } else {
        setErrorMsg(
          data.message ||
            (language === 'mr'
              ? 'नोंदणी अयशस्वी. कृपया माहिती तपासा.'
              : language === 'hi'
                ? 'रजिस्ट्रेशन असफल। कृपया विवरण जांचें।'
                : 'Registration failed. Please check your details.')
        );
      }
    } catch {
      setErrorMsg(
        language === 'mr'
          ? 'नोंदणी त्रुटी. कृपया पुन्हा प्रयत्न करा.'
          : language === 'hi'
            ? 'रजिस्ट्रेशन त्रुटि। कृपया पुनः प्रयास करें।'
            : 'Registration error. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    const cleanPhone = otpPhone.replace(/\D/g, '');

    if (cleanPhone.length !== 10) {
      setErrorMsg(
        language === 'mr'
          ? 'कृपया वैध 10 अंकी मोबाईल नंबर टाका.'
          : language === 'hi'
            ? 'कृपया सही 10 अंकों का मोबाइल नंबर दर्ज करें।'
            : 'Please enter a valid 10-digit mobile number.'
      );
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone: cleanPhone, language }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setOtpSent(true);
        setResendTimer(30);
        setInfoMsg(
          language === 'mr'
            ? `तुमच्या +91 ${cleanPhone} या व्हॉट्सअ‍ॅप नंबरवर 6 अंकी OTP पाठवला आहे.`
            : language === 'hi'
              ? `आपके +91 ${cleanPhone} व्हाट्सऐप नंबर पर 6 अंकों का OTP भेज दिया गया है।`
              : `A 6-digit OTP has been sent to +91 ${cleanPhone} on WhatsApp.`
        );
      } else {
        if (data?.deliveryMode === 'unconfigured') {
          setOtpConfigured(false);
        }
        setErrorMsg(data.message || 'Unable to send WhatsApp OTP right now.');
      }
    } catch {
      setErrorMsg('Network error while requesting OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanPhone = otpPhone.replace(/\D/g, '');
    const cleanCode = otpCode.replace(/\D/g, '');

    if (cleanCode.length !== 6) {
      setErrorMsg(
        language === 'mr'
          ? 'कृपया व्हॉट्सअ‍ॅपवर आलेला 6 अंकी OTP टाका.'
          : language === 'hi'
            ? 'कृपया व्हाट्सऐप पर मिला 6 अंकों का OTP दर्ज करें।'
            : 'Please enter the 6-digit OTP received on WhatsApp.'
      );
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({
          phone: cleanPhone,
          otp: cleanCode,
          name: otpName.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        onLogin(data.user, data.token);
        onClose();
      } else {
        setErrorMsg(
          data.message ||
            (language === 'mr'
              ? 'चुकीचा किंवा कालबाह्य झालेला OTP.'
              : language === 'hi'
                ? 'गलत या समय सीमा समाप्त OTP।'
                : 'Invalid or expired OTP.')
        );
      }
    } catch {
      setErrorMsg(
        language === 'mr'
          ? 'OTP तपासताना नेटवर्क त्रुटी आली.'
          : language === 'hi'
            ? 'OTP सत्यापित करते समय नेटवर्क त्रुटि हुई।'
            : 'Network error while verifying OTP.'
      );
    } finally {
      setLoading(false);
    }
  };

  const labels = {
    signIn: language === 'mr' ? 'लॉग इन' : language === 'hi' ? 'साइन इन' : 'Sign In',
    signingIn: language === 'mr' ? 'लॉग इन होत आहे...' : language === 'hi' ? 'साइन इन हो रहा है...' : 'Signing In...',
    register: language === 'mr' ? 'नोंदणी' : language === 'hi' ? 'रजिस्टर' : 'Register',
    registerSubmit: language === 'mr' ? 'नोंदणी व लॉग इन करा' : language === 'hi' ? 'रजिस्टर और साइन इन करें' : 'Register & Sign In',
    creating: language === 'mr' ? 'खाते तयार होत आहे...' : language === 'hi' ? 'खाता बन रहा है...' : 'Creating Account...',
    otp: 'WhatsApp OTP',
    sendOtp:
      language === 'mr'
        ? 'व्हॉट्सअ‍ॅपवर OTP पाठवा'
        : language === 'hi'
          ? 'व्हाट्सऐप पर OTP भेजें'
          : 'Send OTP on WhatsApp',
    sendingOtp: language === 'mr' ? 'OTP पाठवत आहे...' : language === 'hi' ? 'OTP भेजा जा रहा है...' : 'Sending OTP...',
    verifyOtp:
      language === 'mr'
        ? 'OTP तपासा व लॉग इन करा'
        : language === 'hi'
          ? 'OTP सत्यापित करें'
          : 'Verify & Sign In',
    verifying: language === 'mr' ? 'तपासत आहे...' : language === 'hi' ? 'सत्यापित हो रहा है...' : 'Verifying...',
    usernameLabel:
      language === 'mr'
        ? 'युझरनेम किंवा 10 अंकी मोबाईल'
        : language === 'hi'
          ? 'यूज़रनेम या 10 अंकों का मोबाइल'
          : 'Username or 10-Digit Mobile',
    usernamePlaceholder:
      language === 'mr'
        ? 'उदा. रमेश पाटील किंवा 9876543210'
        : language === 'hi'
          ? 'जैसे रमेश पाटिल या 9876543210'
          : 'e.g. Ramesh Patil or 9876543210',
    passwordLabel: language === 'mr' ? 'पासवर्ड' : language === 'hi' ? 'पासवर्ड' : 'Password',
    whatsappMobile:
      language === 'mr'
        ? 'व्हॉट्सअ‍ॅप मोबाईल नंबर'
        : language === 'hi'
          ? 'व्हाट्सऐप मोबाइल नंबर'
          : 'WhatsApp Mobile Number',
    yourNameOptional:
      language === 'mr'
        ? 'तुमचे नाव (नवीन युझरसाठी ऐच्छिक)'
        : language === 'hi'
          ? 'आपका नाम (नए उपयोगकर्ता के लिए वैकल्पिक)'
          : 'Your Name (Optional for new users)',
    enterOtp:
      language === 'mr'
        ? '6 अंकी व्हॉट्सअ‍ॅप OTP टाका'
        : language === 'hi'
          ? '6 अंकों का व्हाट्सऐप OTP दर्ज करें'
          : 'Enter 6-Digit WhatsApp OTP',
    changeNumber: language === 'mr' ? 'नंबर बदला' : language === 'hi' ? 'नंबर बदलें' : 'Change number',
    resendOtp: language === 'mr' ? 'OTP पुन्हा पाठवा' : language === 'hi' ? 'OTP पुनः भेजें' : 'Resend OTP',
    resendIn: (s: number) =>
      language === 'mr' ? `${s} से. नंतर पुन्हा पाठवा` : language === 'hi' ? `${s} से. में पुनः भेजें` : `Resend in ${s}s`,
    fullName: language === 'mr' ? 'पूर्ण नाव' : language === 'hi' ? 'पूरा नाम' : 'Full Name',
    mobile10: language === 'mr' ? '10 अंकी मोबाईल' : language === 'hi' ? '10 अंकों का मोबाइल' : '10-Digit Mobile',
    createPass:
      language === 'mr'
        ? 'पासवर्ड तयार करा (8+ अक्षरे)'
        : language === 'hi'
          ? 'पासवर्ड बनाएं (8+ अक्षर)'
          : 'Create Password (8+ chars)',
    passPlaceholder:
      language === 'mr'
        ? 'किमान 8 अक्षरे'
        : language === 'hi'
          ? 'कम से कम 8 अक्षर'
          : 'At least 8 characters',
    farmlandPlaceholder:
      language === 'mr'
        ? 'शेतजमीन (उदा. 5 एकर)'
        : language === 'hi'
          ? 'खेती की भूमि (जैसे 5 एकड़)'
          : 'Farmland (e.g. 5 Acres)',
    districtPlaceholder:
      language === 'mr'
        ? 'जिल्हा (उदा. पुणे)'
        : language === 'hi'
          ? 'ज़िला (जैसे पुणे)'
          : 'District (e.g. Pune)',
    namePlaceholder:
      language === 'mr'
        ? 'उदा. रमेश पाटील'
        : language === 'hi'
          ? 'जैसे रमेश पाटिल'
          : 'e.g. Ramesh Patil',
    securityNote:
      language === 'mr'
        ? 'तुमची खाते माहिती सुरक्षित आणि खाजगी ठेवली जाते'
        : language === 'hi'
          ? 'आपके खाते की जानकारी सुरक्षित और निजी रखी जाती है'
          : 'Your account details are kept private and secure',
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Sign in or register"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
          />

          {/* iPhone-style Bottom Sheet on mobile, centered card on desktop */}
          <motion.div
            initial={{ opacity: 0, y: 80, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 80, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34, mass: 0.9 }}
            className="relative z-10 w-full sm:max-w-md bg-white dark:bg-stone-900 rounded-t-[28px] sm:rounded-3xl border-t sm:border border-stone-200 dark:border-stone-800 shadow-2xl max-h-[92dvh] overflow-y-auto pb-safe"
          >
            {/* Mobile drag handle */}
            <div className="sm:hidden pt-3 pb-1 flex justify-center">
              <div className="w-10 h-1 rounded-full bg-stone-300 dark:bg-stone-700" />
            </div>

            <div className="p-5 sm:p-7 space-y-5">
              {/* Top header */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl border border-stone-200 dark:border-stone-700 flex items-center justify-center shadow-sm shrink-0 overflow-hidden bg-[#FAF7EC]">
                    <img
                      src="/images/vv-farming-logo-sm.png?v=3"
                      alt="VV Farming logo"
                      width={48}
                      height={48}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold text-stone-900 dark:text-stone-100 leading-tight">
                      VV Farming
                    </h2>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      {promptReason || t.subtitle}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close sign in"
                  className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 rounded-full flex items-center justify-center text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Compact language selector */}
              <div className="flex bg-stone-100 dark:bg-stone-800 p-1 rounded-2xl">
                {(['en', 'hi', 'mr'] as Language[]).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setLanguage(lang)}
                    className={cn(
                      'flex-1 min-h-[36px] text-xs font-bold rounded-xl transition-all cursor-pointer',
                      language === lang
                        ? 'bg-white dark:bg-stone-900 text-orange-600 dark:text-orange-400 shadow-sm'
                        : 'text-stone-500 dark:text-stone-400'
                    )}
                  >
                    {lang === 'en' ? 'English' : lang === 'hi' ? 'हिंदी' : 'मराठी'}
                  </button>
                ))}
              </div>

              {/* Segmented mode control: Sign In | WhatsApp OTP | Register */}
              <div className="grid grid-cols-3 bg-stone-100 dark:bg-stone-800 p-1 rounded-2xl gap-1">
                {([
                  { id: 'login', label: labels.signIn },
                  { id: 'otp', label: labels.otp },
                  { id: 'register', label: labels.register },
                ] as { id: AuthMode; label: string }[]).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setMode(tab.id);
                      setErrorMsg('');
                      setInfoMsg('');
                    }}
                    className={cn(
                      'min-h-[40px] px-2 text-[11px] sm:text-xs font-extrabold rounded-xl transition-all cursor-pointer',
                      mode === tab.id
                        ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-sm'
                        : 'text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200'
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Animated Form Body */}
              <AnimatePresence mode="wait">
                {mode === 'login' && (
                  <motion.form
                    key="login-form"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18 }}
                    onSubmit={handleLoginSubmit}
                    className="space-y-3.5"
                  >
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-stone-600 dark:text-stone-300 uppercase tracking-wide">
                        {labels.usernameLabel}
                      </label>
                      <input
                        type="text"
                        required
                        value={username}
                        onChange={(e) => {
                          setUsername(e.target.value);
                          if (errorMsg) setErrorMsg('');
                        }}
                        placeholder={labels.usernamePlaceholder}
                        className="w-full min-h-[48px] bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 focus:border-orange-500 focus:bg-white dark:focus:bg-stone-900 rounded-2xl px-4 text-sm font-semibold text-stone-900 dark:text-stone-100 focus:outline-none transition-colors"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-stone-600 dark:text-stone-300 uppercase tracking-wide">
                        {labels.passwordLabel}
                      </label>
                      <div className="relative flex items-center">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (errorMsg) setErrorMsg('');
                          }}
                          placeholder="••••••••"
                          className="w-full min-h-[48px] bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 focus:border-orange-500 focus:bg-white dark:focus:bg-stone-900 rounded-2xl px-4 pr-12 text-sm font-semibold text-stone-900 dark:text-stone-100 focus:outline-none transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label="Toggle password visibility"
                          className="absolute right-1 min-w-[44px] min-h-[44px] flex items-center justify-center text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
                        >
                          {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                      </div>
                    </div>

                    {errorMsg && (
                      <div className="p-3 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900 rounded-2xl text-xs font-semibold flex items-start gap-2">
                        <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                        <span>{errorMsg}</span>
                      </div>
                    )}

                    <button
                      disabled={loading || !username.trim() || !password}
                      type="submit"
                      className="w-full min-h-[50px] bg-gradient-to-r from-orange-500 to-amber-600 text-white rounded-2xl font-extrabold text-sm shadow-lg shadow-orange-500/20 disabled:opacity-50 flex items-center justify-center gap-2 active:scale-[0.98] transition-transform cursor-pointer"
                    >
                      <Lock size={16} />
                      <span>{loading ? labels.signingIn : labels.signIn}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMode('otp');
                        setErrorMsg('');
                      }}
                      className="w-full min-h-[44px] bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform cursor-pointer"
                    >
                      <MessageCircle size={15} />
                      <span>{labels.sendOtp}</span>
                    </button>
                  </motion.form>
                )}

                {mode === 'otp' && (
                  <motion.div
                    key="otp-form"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18 }}
                    className="space-y-3.5"
                  >
                    {otpConfigured === false && (
                      <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-2xl text-[11px] text-amber-800 dark:text-amber-200 leading-relaxed flex items-start gap-2">
                        <ShieldCheck size={16} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                        <span>
                          {language === 'mr'
                            ? 'लाइव्ह व्हॉट्सअ‍ॅप OTP पाठवण्यासाठी Settings → Secrets मध्ये WHATSAPP_API_TOKEN आणि WHATSAPP_PHONE_NUMBER_ID सेट करा. तोपर्यंत पासवर्ड लॉग इन वापरा.'
                            : language === 'hi'
                              ? 'लाइव व्हाट्सऐप OTP के लिए Settings → Secrets में WHATSAPP_API_TOKEN और WHATSAPP_PHONE_NUMBER_ID जोड़ें। तब तक पासवर्ड लॉग इन का उपयोग करें।'
                              : 'Live WhatsApp OTP needs WHATSAPP_API_TOKEN and WHATSAPP_PHONE_NUMBER_ID in Settings → Secrets. Use password sign-in until configured.'}
                        </span>
                      </div>
                    )}

                    {!otpSent ? (
                      <form onSubmit={handleRequestOtp} className="space-y-3.5">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-stone-600 dark:text-stone-300 uppercase tracking-wide">
                            {labels.whatsappMobile}
                          </label>
                          <div className="relative flex items-center">
                            <span className="absolute left-3.5 text-xs font-bold text-stone-500 border-r border-stone-200 dark:border-stone-700 pr-2.5">
                              +91
                            </span>
                            <input
                              type="tel"
                              inputMode="numeric"
                              maxLength={10}
                              required
                              value={otpPhone}
                              onChange={(e) => {
                                setOtpPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
                                if (errorMsg) setErrorMsg('');
                              }}
                              placeholder="9876543210"
                              className="w-full min-h-[48px] bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 focus:border-emerald-500 rounded-2xl pl-16 pr-4 text-sm font-bold text-stone-900 dark:text-stone-100 focus:outline-none transition-colors"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-stone-600 dark:text-stone-300 uppercase tracking-wide">
                            {labels.yourNameOptional}
                          </label>
                          <input
                            type="text"
                            value={otpName}
                            onChange={(e) => setOtpName(e.target.value)}
                            placeholder={labels.namePlaceholder}
                            className="w-full min-h-[46px] bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 focus:border-emerald-500 rounded-2xl px-4 text-sm font-semibold text-stone-900 dark:text-stone-100 focus:outline-none transition-colors"
                          />
                        </div>

                        {errorMsg && (
                          <div className="p-3 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900 rounded-2xl text-xs font-semibold flex items-start gap-2">
                            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                            <span>{errorMsg}</span>
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={loading || otpPhone.length !== 10}
                          className="w-full min-h-[50px] bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-extrabold text-sm shadow-lg shadow-emerald-600/20 disabled:opacity-50 flex items-center justify-center gap-2 active:scale-[0.98] transition-transform cursor-pointer"
                        >
                          <MessageCircle size={17} />
                          <span>{loading ? labels.sendingOtp : labels.sendOtp}</span>
                        </button>
                      </form>
                    ) : (
                      <form onSubmit={handleVerifyOtp} className="space-y-3.5">
                        {infoMsg && (
                          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 rounded-2xl text-xs font-semibold flex items-start gap-2">
                            <CheckCircle2 size={15} className="shrink-0 mt-0.5 text-emerald-600" />
                            <span>{infoMsg}</span>
                          </div>
                        )}

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-stone-600 dark:text-stone-300 uppercase tracking-wide">
                            {labels.enterOtp}
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            autoFocus
                            required
                            value={otpCode}
                            onChange={(e) => {
                              setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                              if (errorMsg) setErrorMsg('');
                            }}
                            placeholder="123456"
                            className="w-full min-h-[52px] bg-stone-50 dark:bg-stone-800 border-2 border-emerald-400 dark:border-emerald-600 rounded-2xl px-4 text-center text-2xl font-black tracking-[0.4em] text-stone-900 dark:text-stone-100 focus:outline-none"
                          />
                        </div>

                        {errorMsg && (
                          <div className="p-3 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900 rounded-2xl text-xs font-semibold flex items-start gap-2">
                            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                            <span>{errorMsg}</span>
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={loading || otpCode.length !== 6}
                          className="w-full min-h-[50px] bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-extrabold text-sm shadow-lg shadow-emerald-600/20 disabled:opacity-50 flex items-center justify-center gap-2 active:scale-[0.98] transition-transform cursor-pointer"
                        >
                          <ArrowRight size={17} />
                          <span>{loading ? labels.verifying : labels.verifyOtp}</span>
                        </button>

                        <div className="flex items-center justify-between text-xs pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setOtpSent(false);
                              setOtpCode('');
                              setErrorMsg('');
                              setInfoMsg('');
                            }}
                            className="min-h-[36px] text-stone-500 hover:text-stone-800 dark:hover:text-stone-200 font-semibold cursor-pointer"
                          >
                            {labels.changeNumber}
                          </button>
                          <button
                            type="button"
                            disabled={resendTimer > 0 || loading}
                            onClick={() => handleRequestOtp()}
                            className="min-h-[36px] text-emerald-600 dark:text-emerald-400 font-bold disabled:opacity-50 flex items-center gap-1 cursor-pointer"
                          >
                            <RefreshCw size={12} />
                            <span>{resendTimer > 0 ? labels.resendIn(resendTimer) : labels.resendOtp}</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </motion.div>
                )}

                {mode === 'register' && (
                  <motion.form
                    key="register-form"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18 }}
                    onSubmit={handleRegisterSubmit}
                    className="space-y-3"
                  >
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-stone-600 dark:text-stone-300 uppercase tracking-wide">
                        {labels.fullName}
                      </label>
                      <input
                        type="text"
                        required
                        value={regName}
                        onChange={(e) => {
                          setRegName(e.target.value);
                          if (errorMsg) setErrorMsg('');
                        }}
                        placeholder={labels.namePlaceholder}
                        className="w-full min-h-[46px] bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 focus:border-orange-500 rounded-2xl px-4 text-sm font-semibold text-stone-900 dark:text-stone-100 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between items-center">
                        <label className="text-[11px] font-bold text-stone-600 dark:text-stone-300 uppercase tracking-wide">
                          {labels.mobile10}
                        </label>
                        <span
                          className={cn(
                            'text-[10px] font-bold',
                            phone.length === 10 ? 'text-emerald-600' : 'text-stone-400'
                          )}
                        >
                          {phone.length}/10
                        </span>
                      </div>
                      <div className="relative flex items-center">
                        <span className="absolute left-3.5 text-xs font-bold text-stone-500 border-r border-stone-200 dark:border-stone-700 pr-2.5">
                          +91
                        </span>
                        <input
                          type="tel"
                          inputMode="numeric"
                          required
                          maxLength={10}
                          value={phone}
                          onChange={(e) => {
                            setPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
                            if (errorMsg) setErrorMsg('');
                          }}
                          placeholder="9876543210"
                          className="w-full min-h-[46px] bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 focus:border-orange-500 rounded-2xl pl-16 pr-4 text-sm font-bold text-stone-900 dark:text-stone-100 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-stone-600 dark:text-stone-300 uppercase tracking-wide">
                        {labels.createPass}
                      </label>
                      <div className="relative flex items-center">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (errorMsg) setErrorMsg('');
                          }}
                          placeholder={labels.passPlaceholder}
                          className="w-full min-h-[46px] bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 focus:border-orange-500 rounded-2xl px-4 pr-12 text-sm font-semibold text-stone-900 dark:text-stone-100 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label="Toggle password visibility"
                          className="absolute right-1 min-w-[44px] min-h-[44px] flex items-center justify-center text-stone-400 cursor-pointer"
                        >
                          {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={regLand}
                        onChange={(e) => setRegLand(e.target.value)}
                        placeholder={labels.farmlandPlaceholder}
                        className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-2xl px-3 text-xs font-semibold text-stone-900 dark:text-stone-100 focus:outline-none"
                      />
                      <select
                        value={regDistrict}
                        onChange={(e) => {
                          const next = e.target.value;
                          setRegDistrict(next);
                          setRegLocation(`${next}, MH`);
                        }}
                        aria-label={labels.districtPlaceholder}
                        className="w-full min-h-[44px] bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-2xl px-3 text-xs font-semibold text-stone-900 dark:text-stone-100 focus:outline-none"
                      >
                        {AGRICULTURAL_DISTRICTS.map((d) => (
                          <option key={d.name} value={d.name}>
                            {getDistrictLabel(d, language)}
                          </option>
                        ))}
                      </select>
                    </div>

                    {errorMsg && (
                      <div className="p-3 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900 rounded-2xl text-xs font-semibold flex items-start gap-2">
                        <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                        <span>{errorMsg}</span>
                      </div>
                    )}

                    <button
                      disabled={loading || phone.length !== 10 || password.length < 8 || !regName.trim()}
                      type="submit"
                      className="w-full min-h-[50px] bg-gradient-to-r from-orange-500 to-amber-600 text-white rounded-2xl font-extrabold text-sm shadow-lg shadow-orange-500/20 disabled:opacity-50 flex items-center justify-center gap-2 active:scale-[0.98] transition-transform cursor-pointer"
                    >
                      <CheckCircle2 size={16} />
                      <span>{loading ? labels.creating : labels.registerSubmit}</span>
                    </button>
                  </motion.form>
                )}
              </AnimatePresence>

              <p className="text-[10px] text-center text-stone-400 dark:text-stone-500 flex items-center justify-center gap-1 pt-1">
                <Lock size={11} />
                <span>{labels.securityNote}</span>
              </p>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Language } from '../translations';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallbackTitle?: string;
  language?: Language;
  onReset?: () => void;
  resetKey?: string | number;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error?.message || '' };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('View error caught by ErrorBoundary:', error, info.componentStack);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  render() {
    if (this.state.hasError) {
      const lang = this.props.language || 'en';
      const title =
        this.props.fallbackTitle ||
        (lang === 'mr'
          ? 'हे पान लोड करताना अडचण आली'
          : lang === 'hi'
            ? 'यह स्क्रीन लोड करने में समस्या आई'
            : 'Something went wrong in this screen');
      const desc =
        lang === 'mr'
          ? 'तुमचा डेटा सुरक्षित आहे. पुन्हा प्रयत्न करण्यासाठी खाली क्लिक करा.'
          : lang === 'hi'
            ? 'आपका डेटा सुरक्षित है। दोबारा कोशिश करने के लिए नीचे टैप करें।'
            : "Don't worry, your data is safe. Tap below to try loading this screen again.";
      const retryLabel =
        lang === 'mr' ? 'पुन्हा प्रयत्न करा' : lang === 'hi' ? 'फिर से कोशिश करें' : 'Try again';

      return (
        <div className="min-h-[260px] w-full flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-6 text-center shadow-lg space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
              <AlertTriangle size={24} />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
                {title}
              </h3>
              <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                {desc}
              </p>
              {import.meta.env.DEV && this.state.errorMessage && (
                <p className="text-xs font-mono text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 rounded-xl p-2 break-words text-left">
                  {this.state.errorMessage}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={this.handleReload}
              className="min-h-[44px] w-full px-5 py-2.5 bg-gradient-to-r from-primary to-emerald-700 text-white rounded-2xl text-sm font-bold flex items-center justify-center gap-2 shadow-md active:scale-[0.98] transition-transform cursor-pointer"
            >
              <RotateCcw size={16} />
              <span>{retryLabel}</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export function getInitials(name?: string | null): string {
  const cleaned = (name || '').trim();
  if (!cleaned) return 'VV';
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

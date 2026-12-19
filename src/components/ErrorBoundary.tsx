import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('WiFi Hunter ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendlyMessage = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && parsed.operationType && parsed.error) {
          friendlyMessage = `Cloud sync ${parsed.operationType} error: ${parsed.error}`;
        }
      } catch {
        // Keep original message
      }

      return (
        <div className="min-h-screen bg-[#09090B] text-[#F4F4F5] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#111114] border border-white/10 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-[#FACC15]">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="text-lg font-semibold text-white">
                Connection Recovery Needed
              </h2>
            </div>
            <p className="text-sm text-zinc-400 leading-relaxed break-words">
              {friendlyMessage}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FACC15] text-[#09090B] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#FDE047] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reload WiFi Hunter
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

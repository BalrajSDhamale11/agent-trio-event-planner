"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, X } from "lucide-react";

interface ToastProps {
  error: string | null;
  onDismiss: () => void;
}

export function ErrorToast({ error, onDismiss }: ToastProps) {
  const [dismissedError, setDismissedError] = useState<string | null>(null);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => {
        onDismiss();
      }, 8000);
      return () => clearTimeout(timer);
    }
  }, [error, onDismiss]);

  if (!error || dismissedError === error) return null;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="fixed bottom-20 sm:bottom-6 right-4 sm:right-6 z-50 max-w-md w-full bg-[#131A2E] border border-[#FF5C5C]/65 shadow-2xl rounded-2xl p-4 flex items-start gap-3 backdrop-blur-md"
    >
      <div className="p-2 rounded-xl bg-[#FF5C5C]/15 text-[#FF5C5C] shrink-0 mt-0.5">
        <AlertTriangle className="w-5 h-5" aria-hidden="true" />
      </div>
      <div className="flex-1 min-w-0">
        <h4 className="text-sm font-semibold text-[#E8ECF8]">Planning Error</h4>
        <p className="text-xs text-[#8A94B2] mt-0.5 leading-relaxed">
          {error}
        </p>
      </div>
      <button
        type="button"
        onClick={() => {
          setDismissedError(error);
          onDismiss();
        }}
        aria-label="Dismiss error notification"
        className="p-1 rounded-lg text-[#8A94B2] hover:text-[#E8ECF8] hover:bg-[#243049]/50 transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B7CFF]"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

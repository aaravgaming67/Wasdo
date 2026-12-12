import { Check, X } from 'lucide-react';

interface ToastProps {
  message: string | null;
  onDismiss: () => void;
}

export function Toast({ message, onDismiss }: ToastProps) {
  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-16 md:top-20 right-4 left-4 sm:left-auto sm:right-6 z-50 flex justify-center sm:justify-end pointer-events-none"
    >
      <div className="pointer-events-auto max-w-sm w-full sm:w-auto px-4 py-3 rounded-xl bg-[#111827] text-white border border-[#111827] shadow-lg flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Check className="w-4 h-4 shrink-0" strokeWidth={2.5} />
          <span className="text-xs sm:text-sm font-medium truncate">
            {message}
          </span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="w-7 h-7 rounded-md flex items-center justify-center text-[#9CA3AF] hover:text-white cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

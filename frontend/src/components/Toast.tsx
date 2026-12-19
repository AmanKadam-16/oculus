import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

export type ToastVariant = "info" | "success" | "warning" | "error";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

const STYLES: Record<ToastVariant, string> = {
  info: "border-sky-200 bg-white text-zinc-900 dark:border-sky-900/60 dark:bg-zinc-900 dark:text-zinc-100",
  success:
    "border-emerald-200 bg-white text-zinc-900 dark:border-emerald-900/60 dark:bg-zinc-900 dark:text-zinc-100",
  warning:
    "border-amber-200 bg-white text-zinc-900 dark:border-amber-900/60 dark:bg-zinc-900 dark:text-zinc-100",
  error:
    "border-rose-200 bg-white text-zinc-900 dark:border-rose-900/60 dark:bg-zinc-900 dark:text-zinc-100",
};

const ICONS: Record<ToastVariant, typeof Info> = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: AlertTriangle,
};

const ICON_COLORS: Record<ToastVariant, string> = {
  info: "text-sky-600 dark:text-sky-400",
  success: "text-emerald-600 dark:text-emerald-400",
  warning: "text-amber-600 dark:text-amber-400",
  error: "text-rose-600 dark:text-rose-400",
};

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-10 right-4 z-50 flex w-full max-w-sm flex-col gap-2"
      role="region"
      aria-label="Notifications"
    >
      {toasts.map((toast) => {
        const Icon = ICONS[toast.variant];
        return (
          <div
            key={toast.id}
            className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-3 shadow-lg transition-all ${STYLES[toast.variant]}`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${ICON_COLORS[toast.variant]}`} />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium leading-snug">{toast.title}</p>
              {toast.description ? (
                <p className="mt-0.5 text-[12px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                  {toast.description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

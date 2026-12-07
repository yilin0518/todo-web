interface ToastProps {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function Toast({ message, actionLabel, onAction }: ToastProps) {
  return (
    <div className="pointer-events-none fixed bottom-20 left-1/2 z-50 -translate-x-1/2 lg:bottom-6">
      <div className="pointer-events-auto flex items-center gap-3 rounded-full bg-zinc-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg shadow-black/20 dark:bg-zinc-100 dark:text-zinc-900">
        <span>{message}</span>
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="rounded-full bg-white/15 px-2.5 py-0.5 font-semibold text-blue-300 transition hover:bg-white/25 dark:bg-black/10 dark:text-blue-600 dark:hover:bg-black/15"
          >
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  );
}

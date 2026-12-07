export function getTodayStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysStr(days: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isOverdue(dueDate: string | null): boolean {
  if (!dueDate) return false;
  return dueDate < getTodayStr();
}

export function formatDueDate(dueDate: string | null): {
  label: string;
  overdue: boolean;
  isToday: boolean;
} {
  if (!dueDate) return { label: '', overdue: false, isToday: false };
  const today = getTodayStr();
  const tomorrow = addDaysStr(1);
  const yesterday = addDaysStr(-1);

  if (dueDate === today) return { label: '今天', overdue: false, isToday: true };
  if (dueDate === tomorrow) return { label: '明天', overdue: false, isToday: false };
  if (dueDate === yesterday) return { label: '昨天', overdue: true, isToday: false };

  const [y, m, d] = dueDate.split('-').map(Number);
  const currentYear = new Date().getFullYear();
  const dateObj = new Date(y, m - 1, d);
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const wd = weekdays[dateObj.getDay()];

  const base = y === currentYear ? `${m}月${d}日 ${wd}` : `${y}年${m}月${d}日`;
  return {
    label: base,
    overdue: dueDate < today,
    isToday: false,
  };
}

export function formatTodayHeading(): string {
  const now = new Date();
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  return `${now.getMonth() + 1}月${now.getDate()}日 · ${weekdays[now.getDay()]}`;
}

export function formatDateTimeShort(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const m = dt.getMonth() + 1;
  const d = dt.getDate();
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${m}月${d}日 ${hh}:${mm}`;
}

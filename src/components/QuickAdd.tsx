import { useEffect, useState, type FormEvent } from 'react';
import { Calendar, Flag, Folder, Plus, Sun } from 'lucide-react';
import type { ActiveView, Priority, TodoList } from '../types';
import { addDaysStr, formatDueDate, getTodayStr } from '../utils/date';

interface QuickAddProps {
  activeView: ActiveView;
  lists: TodoList[];
  onAdd: (input: {
    title: string;
    inMyDay: boolean;
    dueDate: string | null;
    priority: Priority;
    listId: string | null;
  }) => Promise<void>;
}

const PRIORITY_META: Record<Priority, { label: string; cls: string }> = {
  0: { label: '优先级', cls: 'text-zinc-500 dark:text-zinc-400' },
  1: { label: '低', cls: 'text-sky-600 bg-sky-500/10 dark:text-sky-400' },
  2: { label: '中', cls: 'text-amber-600 bg-amber-500/10 dark:text-amber-400' },
  3: { label: '高', cls: 'text-rose-600 bg-rose-500/10 dark:text-rose-400' },
};

export function QuickAdd({ activeView, lists, onAdd }: QuickAddProps) {
  const defaultListId = activeView.startsWith('list:') ? activeView.slice(5) : null;
  const defaultInMyDay = activeView === 'today';
  const defaultDueDate = activeView === 'today' || activeView === 'planned' ? getTodayStr() : null;

  const [title, setTitle] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [dueDate, setDueDate] = useState<string | null>(defaultDueDate);
  const [inMyDay, setInMyDay] = useState<boolean>(defaultInMyDay);
  const [priority, setPriority] = useState<Priority>(0);
  const [listId, setListId] = useState<string | null>(defaultListId);
  const [submitting, setSubmitting] = useState(false);

  // Sync smart defaults whenever activeView changes
  useEffect(() => {
    setListId(activeView.startsWith('list:') ? activeView.slice(5) : null);
    setInMyDay(activeView === 'today');
    setDueDate(activeView === 'today' || activeView === 'planned' ? getTodayStr() : null);
  }, [activeView]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onAdd({
        title: trimmed,
        inMyDay,
        dueDate,
        priority,
        listId,
      });
      setTitle('');
      setPriority(0);
      setDueDate(activeView === 'today' || activeView === 'planned' ? getTodayStr() : null);
      setInMyDay(activeView === 'today');
      setListId(activeView.startsWith('list:') ? activeView.slice(5) : null);
    } finally {
      setSubmitting(false);
    }
  };

  const cyclePriority = () => {
    setPriority((prev) => ((prev + 1) % 4) as Priority);
  };

  const dueMeta = formatDueDate(dueDate);

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-zinc-200/80 bg-white shadow-xs transition focus-within:border-blue-500/60 focus-within:ring-4 focus-within:ring-blue-500/10 dark:border-zinc-800 dark:bg-[#171921] dark:focus-within:border-blue-500/60"
    >
      <div className="flex items-center gap-2.5 px-3.5 py-2.5 sm:px-4">
        <Plus className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
        <input
          type="text"
          value={title}
          onFocus={() => setExpanded(true)}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="写下待办事项，按回车快速添加..."
          maxLength={300}
          className="min-w-0 flex-1 bg-transparent text-sm text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-zinc-100 dark:placeholder:text-zinc-500"
        />
        {title.trim() && (
          <button
            type="submit"
            disabled={submitting}
            className="shrink-0 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-blue-700 disabled:opacity-50"
          >
            添加
          </button>
        )}
      </div>

      {(expanded || title.trim().length > 0) && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-zinc-100 px-3.5 py-2 text-xs sm:px-4 dark:border-zinc-800/80">
          {/* Today pin */}
          <button
            type="button"
            onClick={() => setInMyDay((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium transition ${
              inMyDay
                ? 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
                : 'text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
            }`}
          >
            <Sun className="h-3.5 w-3.5" />
            <span>今天</span>
          </button>

          {/* Quick date selector */}
          <label className="relative inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 font-medium text-zinc-500 transition hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800">
            <Calendar className={`h-3.5 w-3.5 ${dueDate ? 'text-blue-600 dark:text-blue-400' : ''}`} />
            <span className={dueDate ? 'text-blue-600 dark:text-blue-400' : ''}>
              {dueDate ? dueMeta.label : '截止日期'}
            </span>
            <input
              type="date"
              value={dueDate || ''}
              onChange={(e) => setDueDate(e.target.value || null)}
              className="absolute inset-0 cursor-pointer opacity-0"
              aria-label="选择截止日期"
            />
          </label>

          {!dueDate && (
            <button
              type="button"
              onClick={() => setDueDate(addDaysStr(1))}
              className="hidden rounded-lg px-2 py-1 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-600 sm:inline-flex dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
            >
              明天
            </button>
          )}

          {dueDate && (
            <button
              type="button"
              onClick={() => setDueDate(null)}
              className="rounded-md px-1.5 py-0.5 text-[11px] text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800"
              title="清除日期"
            >
              ×
            </button>
          )}

          {/* Priority toggle */}
          <button
            type="button"
            onClick={cyclePriority}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium transition hover:bg-zinc-100 dark:hover:bg-zinc-800 ${PRIORITY_META[priority].cls}`}
          >
            <Flag className="h-3.5 w-3.5" />
            <span>{PRIORITY_META[priority].label}</span>
          </button>

          {/* List selector */}
          <div className="relative inline-flex items-center">
            <Folder className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-zinc-400" />
            <select
              value={listId || ''}
              onChange={(e) => setListId(e.target.value || null)}
              aria-label="选择清单"
              className="cursor-pointer appearance-none rounded-lg bg-transparent py-1 pl-7 pr-3 font-medium text-zinc-600 outline-none transition hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <option value="" className="dark:bg-[#171921]">
                收件箱
              </option>
              {lists.map((l) => (
                <option key={l.id} value={l.id} className="dark:bg-[#171921]">
                  {l.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
    </form>
  );
}

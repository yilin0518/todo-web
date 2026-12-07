import { Calendar, Check, FileText, ListChecks, Sun } from 'lucide-react';
import type { Priority, TodoItem, TodoList } from '../types';
import { formatDueDate } from '../utils/date';

interface TodoRowProps {
  todo: TodoItem;
  list?: TodoList;
  selected: boolean;
  onSelect: () => void;
  onToggleComplete: () => void;
  onToggleMyDay: () => void;
}

const CHECKBOX_RING: Record<Priority, string> = {
  0: 'border-zinc-300 hover:border-blue-500 dark:border-zinc-600 dark:hover:border-blue-400',
  1: 'border-sky-400 bg-sky-500/5 hover:border-sky-500 dark:border-sky-500/70',
  2: 'border-amber-400 bg-amber-500/5 hover:border-amber-500 dark:border-amber-500/70',
  3: 'border-rose-500 bg-rose-500/5 hover:border-rose-600 dark:border-rose-500/80',
};

export function TodoRow({
  todo,
  list,
  selected,
  onSelect,
  onToggleComplete,
  onToggleMyDay,
}: TodoRowProps) {
  const due = formatDueDate(todo.dueDate);
  const totalSub = todo.subtasks.length;
  const doneSub = todo.subtasks.filter((s) => s.completed).length;

  return (
    <div
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
      className={`group flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition ${
        selected
          ? 'border-blue-500/40 bg-blue-500/[0.04] dark:border-blue-500/40 dark:bg-blue-500/[0.08]'
          : 'border-zinc-200/70 bg-white hover:border-zinc-300/90 hover:bg-zinc-50/50 dark:border-zinc-800/80 dark:bg-[#171921] dark:hover:border-zinc-700/90 dark:hover:bg-[#1b1e28]'
      }`}
    >
      {/* Checkbox with generous hit target */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleComplete();
        }}
        aria-label={todo.completed ? '标记为未完成' : '标记为已完成'}
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-[1.75px] transition active:scale-90 ${
          todo.completed
            ? 'border-blue-600 bg-blue-600 text-white dark:border-blue-500 dark:bg-blue-500'
            : CHECKBOX_RING[todo.priority]
        }`}
      >
        {todo.completed && <Check className="h-3 w-3 stroke-[3]" />}
      </button>

      {/* Main text + meta */}
      <div className="min-w-0 flex-1">
        <div
          className={`break-words text-sm leading-snug ${
            todo.completed
              ? 'text-zinc-400 line-through dark:text-zinc-500'
              : 'font-medium text-zinc-900 dark:text-zinc-100'
          }`}
        >
          {todo.title}
        </div>

        {(due.label || list || totalSub > 0 || todo.notes.trim()) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
            {due.label && (
              <span
                className={`inline-flex items-center gap-1 ${
                  due.overdue && !todo.completed
                    ? 'font-medium text-rose-600 dark:text-rose-400'
                    : due.isToday && !todo.completed
                      ? 'font-medium text-blue-600 dark:text-blue-400'
                      : ''
                }`}
              >
                <Calendar className="h-3 w-3" />
                <span>{due.label}</span>
              </span>
            )}

            {list && (
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: list.color }}
                />
                <span className="max-w-[120px] truncate">{list.name}</span>
              </span>
            )}

            {totalSub > 0 && (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <ListChecks className="h-3 w-3" />
                <span>
                  {doneSub}/{totalSub}
                </span>
              </span>
            )}

            {todo.notes.trim() && (
              <span className="inline-flex items-center text-zinc-400 dark:text-zinc-500" title="包含备注">
                <FileText className="h-3 w-3" />
              </span>
            )}
          </div>
        )}
      </div>

      {/* Quick Today pin button */}
      {!todo.completed && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleMyDay();
          }}
          title={todo.inMyDay ? '移出「今天」' : '加入「今天」'}
          aria-label={todo.inMyDay ? '移出今天' : '加入今天'}
          className={`shrink-0 rounded-lg p-1.5 transition ${
            todo.inMyDay
              ? 'text-amber-500 hover:bg-amber-500/10'
              : 'text-zinc-300 opacity-100 hover:bg-zinc-100 hover:text-zinc-500 sm:opacity-0 sm:group-hover:opacity-100 dark:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-300'
          }`}
        >
          <Sun className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

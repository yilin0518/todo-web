import { useEffect, useState, type FormEvent } from 'react';
import {
  Calendar,
  Check,
  ChevronLeft,
  Flag,
  Folder,
  Plus,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { Priority, TodoItem, TodoList } from '../types';
import { addDaysStr, formatDateTimeShort, getTodayStr } from '../utils/date';

interface TodoDetailProps {
  todo: TodoItem | null;
  lists: TodoList[];
  onClose: () => void;
  onUpdate: (
    id: string,
    patch: Partial<{
      title: string;
      notes: string;
      completed: boolean;
      inMyDay: boolean;
      dueDate: string | null;
      priority: Priority;
      listId: string | null;
    }>
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onAddSubtask: (todoId: string, title: string) => Promise<void>;
  onToggleSubtask: (todoId: string, subtaskId: string, completed: boolean) => Promise<void>;
  onDeleteSubtask: (todoId: string, subtaskId: string) => Promise<void>;
}

const PRIORITIES: { value: Priority; label: string; activeCls: string }[] = [
  { value: 0, label: '无', activeCls: 'bg-zinc-200 text-zinc-900 dark:bg-zinc-700 dark:text-zinc-100' },
  { value: 1, label: '低', activeCls: 'bg-sky-500/15 text-sky-600 dark:text-sky-400' },
  { value: 2, label: '中', activeCls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400' },
  { value: 3, label: '高', activeCls: 'bg-rose-500/15 text-rose-600 dark:text-rose-400' },
];

export function TodoDetail({
  todo,
  lists,
  onClose,
  onUpdate,
  onDelete,
  onAddSubtask,
  onToggleSubtask,
  onDeleteSubtask,
}: TodoDetailProps) {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [newSubTitle, setNewSubTitle] = useState('');

  useEffect(() => {
    if (todo) {
      setTitle(todo.title);
      setNotes(todo.notes);
      setNewSubTitle('');
    }
  }, [todo?.id, todo?.title, todo?.notes]);

  if (!todo) return null;

  const commitTitle = () => {
    const trimmed = title.trim();
    if (trimmed && trimmed !== todo.title) {
      onUpdate(todo.id, { title: trimmed });
    } else if (!trimmed) {
      setTitle(todo.title);
    }
  };

  const commitNotes = () => {
    if (notes !== todo.notes) {
      onUpdate(todo.id, { notes });
    }
  };

  const handleAddSubtask = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newSubTitle.trim();
    if (!trimmed) return;
    setNewSubTitle('');
    await onAddSubtask(todo.id, trimmed);
  };

  const totalSub = todo.subtasks.length;
  const doneSub = todo.subtasks.filter((s) => s.completed).length;
  const subProgress = totalSub > 0 ? Math.round((doneSub / totalSub) * 100) : 0;

  const panelContent = (
    <div className="flex h-full flex-col bg-white dark:bg-[#14161d]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-200/80 px-4 py-3 dark:border-zinc-800/80">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 lg:hidden dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>返回列表</span>
        </button>
        <span className="hidden text-xs font-medium text-zinc-400 lg:inline dark:text-zinc-500">
          待办详情
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onDelete(todo.id)}
            title="删除待办"
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-rose-500/10 hover:text-rose-500"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="关闭详情 (Esc)"
            className="hidden rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 lg:inline-flex dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
        {/* Complete + Title */}
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => onUpdate(todo.id, { completed: !todo.completed })}
            className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-[1.75px] transition ${
              todo.completed
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-zinc-300 hover:border-blue-500 dark:border-zinc-600'
            }`}
          >
            {todo.completed && <Check className="h-3 w-3 stroke-[3]" />}
          </button>
          <textarea
            rows={2}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
            className={`w-full resize-none bg-transparent text-base font-semibold leading-snug outline-none ${
              todo.completed
                ? 'text-zinc-400 line-through dark:text-zinc-500'
                : 'text-zinc-900 dark:text-zinc-100'
            }`}
          />
        </div>

        {/* Today toggle */}
        <button
          type="button"
          onClick={() => onUpdate(todo.id, { inMyDay: !todo.inMyDay })}
          className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm font-medium transition ${
            todo.inMyDay
              ? 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400'
              : 'border-zinc-200/80 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800/50'
          }`}
        >
          <span className="flex items-center gap-2">
            <Sun className="h-4 w-4" />
            <span>{todo.inMyDay ? '已加入「今天」' : '加入到「今天」'}</span>
          </span>
          {todo.inMyDay && <span className="text-xs opacity-80">点击移出</span>}
        </button>

        {/* Metadata controls */}
        <div className="space-y-3 rounded-xl border border-zinc-200/80 p-3.5 dark:border-zinc-800/80">
          {/* Due date */}
          <div>
            <div className="mb-2 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Calendar className="h-3.5 w-3.5" />
                <span>截止日期</span>
              </span>
              {todo.dueDate && (
                <button
                  type="button"
                  onClick={() => onUpdate(todo.id, { dueDate: null })}
                  className="text-[11px] text-zinc-400 hover:text-rose-500"
                >
                  清除
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { label: '今天', val: getTodayStr() },
                { label: '明天', val: addDaysStr(1) },
                { label: '三天后', val: addDaysStr(3) },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => onUpdate(todo.id, { dueDate: opt.val })}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    todo.dueDate === opt.val
                      ? 'bg-blue-600 text-white'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
              <input
                type="date"
                value={todo.dueDate || ''}
                onChange={(e) => onUpdate(todo.id, { dueDate: e.target.value || null })}
                className="rounded-lg border border-zinc-200 bg-transparent px-2 py-1 text-xs text-zinc-700 outline-none focus:border-blue-500 dark:border-zinc-700 dark:text-zinc-200"
              />
            </div>
          </div>

          <div className="h-px bg-zinc-100 dark:bg-zinc-800/80" />

          {/* Priority */}
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
              <Flag className="h-3.5 w-3.5" />
              <span>优先级</span>
            </span>
            <div className="flex items-center gap-1 rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800/80">
              {PRIORITIES.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => onUpdate(todo.id, { priority: p.value })}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    todo.priority === p.value
                      ? p.activeCls
                      : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-px bg-zinc-100 dark:bg-zinc-800/80" />

          {/* List */}
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
              <Folder className="h-3.5 w-3.5" />
              <span>所属清单</span>
            </span>
            <select
              value={todo.listId || ''}
              onChange={(e) => onUpdate(todo.id, { listId: e.target.value || null })}
              className="rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1 text-xs font-medium text-zinc-700 outline-none focus:border-blue-500 dark:border-zinc-700 dark:text-zinc-200"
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

        {/* Subtasks */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              步骤 / 子任务
            </span>
            {totalSub > 0 && (
              <span className="text-xs tabular-nums text-zinc-400 dark:text-zinc-500">
                {doneSub} / {totalSub}
              </span>
            )}
          </div>

          {totalSub > 0 && (
            <div className="mb-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-300 dark:bg-blue-500"
                style={{ width: `${subProgress}%` }}
              />
            </div>
          )}

          <div className="space-y-1">
            {todo.subtasks.map((sub) => (
              <div
                key={sub.id}
                className="group flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
              >
                <button
                  type="button"
                  onClick={() => onToggleSubtask(todo.id, sub.id, !sub.completed)}
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition ${
                    sub.completed
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-zinc-300 hover:border-blue-500 dark:border-zinc-600'
                  }`}
                >
                  {sub.completed && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                </button>
                <span
                  className={`min-w-0 flex-1 break-words text-sm ${
                    sub.completed
                      ? 'text-zinc-400 line-through dark:text-zinc-500'
                      : 'text-zinc-700 dark:text-zinc-200'
                  }`}
                >
                  {sub.title}
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteSubtask(todo.id, sub.id)}
                  className="rounded p-1 text-zinc-300 opacity-100 hover:text-rose-500 sm:opacity-0 sm:group-hover:opacity-100 dark:text-zinc-600"
                  aria-label="删除子任务"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddSubtask} className="mt-2 flex items-center gap-2 rounded-xl border border-dashed border-zinc-200 px-3 py-2 dark:border-zinc-800">
            <Plus className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
            <input
              type="text"
              value={newSubTitle}
              onChange={(e) => setNewSubTitle(e.target.value)}
              placeholder="添加子任务，按回车确认..."
              maxLength={200}
              className="min-w-0 flex-1 bg-transparent text-sm text-zinc-800 outline-none placeholder:text-zinc-400 dark:text-zinc-200 dark:placeholder:text-zinc-500"
            />
            {newSubTitle.trim() && (
              <button
                type="submit"
                className="text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400"
              >
                添加
              </button>
            )}
          </form>
        </div>

        {/* Notes */}
        <div>
          <label
            htmlFor="todo-notes"
            className="mb-2 block text-xs font-semibold text-zinc-500 dark:text-zinc-400"
          >
            备注
          </label>
          <textarea
            id="todo-notes"
            rows={5}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={commitNotes}
            placeholder="写点补充说明、链接或想法..."
            className="w-full resize-none rounded-xl border border-zinc-200/80 bg-zinc-50/50 p-3 text-sm leading-relaxed text-zinc-800 outline-none transition placeholder:text-zinc-400 focus:border-blue-500/60 focus:bg-white focus:ring-4 focus:ring-blue-500/10 dark:border-zinc-800 dark:bg-[#191c25] dark:text-zinc-200 dark:placeholder:text-zinc-500 dark:focus:bg-[#191c25]"
          />
        </div>
      </div>

      {/* Footer timestamps */}
      <div className="border-t border-zinc-200/80 px-5 py-2.5 text-[11px] text-zinc-400 dark:border-zinc-800/80 dark:text-zinc-500">
        创建于 {formatDateTimeShort(todo.createdAt)} · 更新于 {formatDateTimeShort(todo.updatedAt)}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop right inspector */}
      <aside className="hidden w-[380px] shrink-0 border-l border-zinc-200/80 lg:block dark:border-zinc-800/80">
        {panelContent}
      </aside>

      {/* Mobile full-screen slide-over */}
      <div className="fixed inset-0 z-50 lg:hidden">
        {panelContent}
      </div>
    </>
  );
}

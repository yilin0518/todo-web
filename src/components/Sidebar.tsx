import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  Download,
  Inbox,
  KeyRound,
  Layers,
  LogOut,
  Monitor,
  Moon,
  Pencil,
  Plus,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../api';
import type { ActiveView, SmartView, ThemeMode, TodoList } from '../types';

export const LIST_COLORS = [
  '#3b82f6',
  '#8b5cf6',
  '#10b981',
  '#f59e0b',
  '#f43f5e',
  '#64748b',
];

interface SidebarProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  lists: TodoList[];
  counts: {
    today: number;
    inbox: number;
    planned: number;
    all: number;
    completed: number;
    byList: Record<string, number>;
  };
  onCreateList: (name: string, color: string) => Promise<void>;
  onUpdateList: (id: string, patch: { name?: string; color?: string }) => Promise<void>;
  onDeleteList: (id: string) => Promise<void>;
  onImportBackup: (data: unknown) => Promise<void>;
  onOpenChangePassword: () => void;
  onLogout: () => Promise<void>;
  theme: ThemeMode;
  onCycleTheme: () => void;
  username?: string;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const SMART_ITEMS: { key: SmartView; label: string; icon: typeof Sun; iconColor: string }[] = [
  { key: 'today', label: '今天', icon: Sun, iconColor: 'text-amber-500' },
  { key: 'inbox', label: '收件箱', icon: Inbox, iconColor: 'text-blue-500' },
  { key: 'planned', label: '计划内', icon: CalendarDays, iconColor: 'text-rose-500' },
  { key: 'all', label: '全部待办', icon: Layers, iconColor: 'text-zinc-500 dark:text-zinc-400' },
  { key: 'completed', label: '已完成', icon: CheckCircle2, iconColor: 'text-emerald-500' },
];

export function Sidebar({
  activeView,
  onSelectView,
  lists,
  counts,
  onCreateList,
  onUpdateList,
  onDeleteList,
  onImportBackup,
  onOpenChangePassword,
  onLogout,
  theme,
  onCycleTheme,
  username,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(LIST_COLORS[0]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState(LIST_COLORS[0]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSelect = (view: ActiveView) => {
    onSelectView(view);
    onCloseMobile();
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    await onCreateList(trimmed, newColor);
    setNewName('');
    setNewColor(LIST_COLORS[0]);
    setCreating(false);
  };

  const startEdit = (list: TodoList) => {
    setEditingId(list.id);
    setEditName(list.name);
    setEditColor(list.color);
  };

  const handleEditSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingId || !editName.trim()) return;
    await onUpdateList(editingId, { name: editName.trim(), color: editColor });
    setEditingId(null);
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await onImportBackup(parsed);
    } catch {
      alert('备份文件解析失败，请确认选择的是轻待办导出的 JSON 文件。');
    } finally {
      e.target.value = '';
    }
  };

  const ThemeIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor;
  const themeLabel = theme === 'dark' ? '暗黑' : theme === 'light' ? '亮色' : '跟随系统';

  const content = (
    <div className="flex h-full flex-col bg-[#fbfbfc] dark:bg-[#0f1116]">
      {/* Brand header */}
      <div className="flex items-center justify-between px-4 pb-3 pt-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
            <Check className="h-4 w-4 stroke-[2.75]" />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              轻待办
            </div>
            {username && (
              <div className="text-[11px] text-zinc-400 dark:text-zinc-500">{username}</div>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-200/60 hover:text-zinc-700 lg:hidden dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          aria-label="关闭侧边栏"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-1">
        <nav className="space-y-0.5" aria-label="智能视图">
          {SMART_ITEMS.map(({ key, label, icon: Icon, iconColor }) => {
            const active = activeView === key;
            const count = counts[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleSelect(key)}
                className={`group flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition ${
                  active
                    ? 'bg-blue-500/10 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
                    : 'text-zinc-700 hover:bg-zinc-200/60 dark:text-zinc-300 dark:hover:bg-zinc-800/60'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`h-4 w-4 ${active ? 'text-blue-600 dark:text-blue-400' : iconColor}`} />
                  <span>{label}</span>
                </span>
                {count > 0 && (
                  <span
                    className={`text-xs tabular-nums ${
                      active ? 'text-blue-600 dark:text-blue-400' : 'text-zinc-400 dark:text-zinc-500'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Custom Lists */}
        <div className="mt-6">
          <div className="mb-1.5 flex items-center justify-between px-3">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              我的清单
            </span>
            <button
              type="button"
              onClick={() => setCreating((v) => !v)}
              className="rounded-md p-1 text-zinc-400 transition hover:bg-zinc-200/70 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              title="新建清单"
              aria-label="新建清单"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {creating && (
            <form
              onSubmit={handleCreateSubmit}
              className="mb-2 rounded-xl border border-zinc-200 bg-white p-2.5 shadow-xs dark:border-zinc-800 dark:bg-[#171921]"
            >
              <input
                type="text"
                autoFocus
                maxLength={60}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="输入清单名称..."
                className="w-full bg-transparent text-sm text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-zinc-100"
              />
              <div className="mt-2.5 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  {LIST_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewColor(c)}
                      className={`h-4 w-4 rounded-full transition ${
                        newColor === c ? 'ring-2 ring-zinc-400 ring-offset-2 dark:ring-offset-[#171921]' : ''
                      }`}
                      style={{ backgroundColor: c }}
                      aria-label={`选择颜色 ${c}`}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setCreating(false)}
                    className="rounded-lg px-2 py-1 text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700"
                  >
                    创建
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="space-y-0.5">
            {lists.map((list) => {
              const viewKey: ActiveView = `list:${list.id}`;
              const active = activeView === viewKey;
              const count = counts.byList[list.id] || 0;

              if (editingId === list.id) {
                return (
                  <form
                    key={list.id}
                    onSubmit={handleEditSubmit}
                    className="rounded-xl border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-[#171921]"
                  >
                    <input
                      type="text"
                      autoFocus
                      maxLength={60}
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full bg-transparent text-sm text-zinc-900 outline-none dark:text-zinc-100"
                    />
                    <div className="mt-2 flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        {LIST_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setEditColor(c)}
                            className={`h-4 w-4 rounded-full ${
                              editColor === c
                                ? 'ring-2 ring-zinc-400 ring-offset-2 dark:ring-offset-[#171921]'
                                : ''
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-md px-2 py-0.5 text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          取消
                        </button>
                        <button
                          type="submit"
                          className="rounded-md bg-blue-600 px-2 py-0.5 text-xs text-white"
                        >
                          保存
                        </button>
                      </div>
                    </div>
                  </form>
                );
              }

              return (
                <div
                  key={list.id}
                  className={`group flex items-center rounded-xl transition ${
                    active
                      ? 'bg-blue-500/10 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
                      : 'text-zinc-700 hover:bg-zinc-200/60 dark:text-zinc-300 dark:hover:bg-zinc-800/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelect(viewKey)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 py-2 pl-3 pr-2 text-left text-sm font-medium"
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: list.color }}
                    />
                    <span className="truncate">{list.name}</span>
                  </button>
                  <div className="flex items-center gap-0.5 pr-2">
                    <button
                      type="button"
                      onClick={() => startEdit(list)}
                      className="hidden rounded-md p-1 text-zinc-400 hover:bg-zinc-200/80 hover:text-zinc-700 group-hover:inline-flex dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
                      title="重命名清单"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`确定删除清单「${list.name}」？其中的待办会保留并移回「收件箱」。`)) {
                          onDeleteList(list.id);
                        }
                      }}
                      className="hidden rounded-md p-1 text-zinc-400 hover:bg-rose-500/10 hover:text-rose-500 group-hover:inline-flex"
                      title="删除清单"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                    {count > 0 && (
                      <span
                        className={`px-1 text-xs tabular-nums group-hover:hidden ${
                          active ? 'text-blue-600 dark:text-blue-400' : 'text-zinc-400 dark:text-zinc-500'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom utilities */}
      <div className="border-t border-zinc-200/80 p-3 dark:border-zinc-800/80">
        <div className="flex items-center justify-between gap-1">
          <button
            type="button"
            onClick={onCycleTheme}
            title={`切换主题（当前：${themeLabel}）`}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <ThemeIcon className="h-3.5 w-3.5" />
            <span>{themeLabel}</span>
          </button>

          <div className="flex items-center gap-0.5">
            <a
              href={api.backup.exportUrl}
              download
              title="导出 JSON 备份"
              className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              <Download className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="导入 JSON 备份"
              className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              <Upload className="h-3.5 w-3.5" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => {
                onCloseMobile();
                onOpenChangePassword();
              }}
              title="修改密码"
              className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              <KeyRound className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onLogout}
              title="退出登录"
              className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-rose-500/10 hover:text-rose-500 dark:text-zinc-400"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop static sidebar */}
      <aside className="hidden w-[252px] shrink-0 border-r border-zinc-200/80 lg:block dark:border-zinc-800/80">
        {content}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-[280px] max-w-[82vw] shadow-2xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}

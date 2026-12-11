import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  CalendarDays,
  CheckCircle2,
  Inbox,
  Layers,
  Menu,
  Monitor,
  Moon,
  Search,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { api, ApiError, TODO_NOTES_LIMIT } from './api';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { LoginView } from './components/LoginView';
import { QuickAdd } from './components/QuickAdd';
import { Sidebar } from './components/Sidebar';
import { Toast } from './components/Toast';
import { TodoDetail } from './components/TodoDetail';
import { TodoRow } from './components/TodoRow';
import { useTheme } from './hooks/useTheme';
import type { ActiveView, AuthState, Priority, SortMode, TodoItem, TodoList } from './types';
import { addDaysStr, formatTodayHeading, getTodayStr } from './utils/date';

interface ToastState {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface NotesDraft {
  text: string;
  saving?: Promise<void>;
}

export function App() {
  const { theme, cycleTheme } = useTheme();
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [lists, setLists] = useState<TodoList[]>([]);
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [activeView, setActiveView] = useState<ActiveView>('today');
  const [todoSelection, setTodoSelection] = useState<{ id: string; initialNotes: string } | null>(null);
  const selectedTodoId = todoSelection?.id;
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [changePwdOpen, setChangePwdOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const openedRowRef = useRef<HTMLElement | null>(null);
  const notesDraftsRef = useRef(new Map<string, NotesDraft>());

  const showToast = useCallback((next: ToastState) => {
    setToast(next);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4500);
  }, []);

  const loadData = useCallback(async () => {
    setLoadingData(true);
    try {
      const data = await api.bootstrap();
      setLists(data.lists);
      setTodos(data.todos);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setAuth({ authenticated: false });
      } else {
        showToast({ message: '加载数据失败，请刷新重试' });
      }
    } finally {
      setLoadingData(false);
    }
  }, [showToast]);

  useEffect(() => {
    api.auth
      .me()
      .then((res) => {
        setAuth(res);
        if (res.authenticated) loadData();
      })
      .catch(() => setAuth({ authenticated: false }));
  }, [loadData]);

  const closeTodoDetail = useCallback((focusTarget = openedRowRef.current) => {
    // Commit focused edits before removing the detail page, including when Esc is used.
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && mainRef.current?.contains(focused)) focused.blur();
    setTodoSelection(null);
    if (focusTarget) {
      window.requestAnimationFrame(() => focusTarget.focus({ preventScroll: true }));
    }
  }, []);

  // Global keyboard shortcuts: Cmd/Ctrl+K search, Esc close detail
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (e.key === 'Escape' && selectedTodoId) {
        closeTodoDetail();
        return;
      }
      if (e.defaultPrevented) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (selectedTodoId) closeTodoDetail(searchInputRef.current);
        else searchInputRef.current?.focus();
      } else if (e.key === 'Escape' && searchQuery) {
        setSearchQuery('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeTodoDetail, selectedTodoId, searchQuery]);

  const listMap = useMemo(() => {
    const map = new Map<string, TodoList>();
    for (const l of lists) map.set(l.id, l);
    return map;
  }, [lists]);

  const today = getTodayStr();
  const tomorrow = addDaysStr(1);

  // Sidebar live counts
  const counts = useMemo(() => {
    const byList: Record<string, number> = {};
    let todayCount = 0;
    let inboxCount = 0;
    let plannedCount = 0;
    let allCount = 0;
    let completedCount = 0;

    for (const t of todos) {
      if (t.completed) {
        completedCount += 1;
        continue;
      }
      allCount += 1;
      if (t.inMyDay || (t.dueDate && t.dueDate <= today)) todayCount += 1;
      if (!t.listId) inboxCount += 1;
      else byList[t.listId] = (byList[t.listId] || 0) + 1;
      if (t.dueDate) plannedCount += 1;
    }

    return {
      today: todayCount,
      inbox: inboxCount,
      planned: plannedCount,
      all: allCount,
      completed: completedCount,
      byList,
    };
  }, [todos, today]);

  // Filter + search + sort todos for current view
  const visibleTodos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = todos.filter((t) => {
      if (q) {
        const hitTitle = t.title.toLowerCase().includes(q);
        const hitNotes = t.notes.toLowerCase().includes(q);
        const hitSub = t.subtasks.some((s) => s.title.toLowerCase().includes(q));
        return hitTitle || hitNotes || hitSub;
      }

      if (activeView === 'completed') return t.completed;
      if (t.completed) return false;

      if (activeView === 'today') return t.inMyDay || (t.dueDate !== null && t.dueDate <= today);
      if (activeView === 'inbox') return t.listId === null;
      if (activeView === 'planned') return t.dueDate !== null;
      if (activeView === 'all') return true;
      if (activeView.startsWith('list:')) return t.listId === activeView.slice(5);
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      if (activeView === 'completed') {
        return (b.completedAt || b.updatedAt).localeCompare(a.completedAt || a.updatedAt);
      }
      if (sortMode === 'priority') {
        if (b.priority !== a.priority) return b.priority - a.priority;
      } else if (sortMode === 'dueDate') {
        const ad = a.dueDate || '9999-12-31';
        const bd = b.dueDate || '9999-12-31';
        if (ad !== bd) return ad.localeCompare(bd);
      } else if (sortMode === 'createdAt') {
        return b.createdAt.localeCompare(a.createdAt);
      }
      // Default: incomplete first, then sortOrder asc, then createdAt desc
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      return b.createdAt.localeCompare(a.createdAt);
    });

    return sorted;
  }, [todos, activeView, searchQuery, sortMode, today]);

  // Planned view grouping
  const plannedGroups = useMemo(() => {
    if (activeView !== 'planned' || searchQuery.trim()) return null;
    const overdue: TodoItem[] = [];
    const todayItems: TodoItem[] = [];
    const tomorrowItems: TodoItem[] = [];
    const upcoming: TodoItem[] = [];

    for (const t of visibleTodos) {
      if (!t.dueDate) continue;
      if (t.dueDate < today) overdue.push(t);
      else if (t.dueDate === today) todayItems.push(t);
      else if (t.dueDate === tomorrow) tomorrowItems.push(t);
      else upcoming.push(t);
    }

    return [
      { key: 'overdue', title: '已过期', tone: 'text-rose-600 dark:text-rose-400', items: overdue },
      { key: 'today', title: '今天', tone: 'text-blue-600 dark:text-blue-400', items: todayItems },
      { key: 'tomorrow', title: '明天', tone: 'text-zinc-600 dark:text-zinc-300', items: tomorrowItems },
      { key: 'upcoming', title: '未来计划', tone: 'text-zinc-500 dark:text-zinc-400', items: upcoming },
    ].filter((g) => g.items.length > 0);
  }, [activeView, searchQuery, visibleTodos, today, tomorrow]);

  const selectedTodo = useMemo(
    () => todos.find((t) => t.id === selectedTodoId) || null,
    [todos, selectedTodoId]
  );

  const selectView = (view: ActiveView) => {
    if (selectedTodoId) closeTodoDetail(null);
    setActiveView(view);
    setSearchQuery('');
  };

  // CRUD handlers
  const handleAddTodo = async (input: {
    title: string;
    inMyDay: boolean;
    dueDate: string | null;
    priority: Priority;
    listId: string | null;
  }) => {
    const { todo } = await api.todos.create(input);
    setTodos((prev) => [todo, ...prev]);
  };

  const handleUpdateTodo = async (
    id: string,
    patch: Partial<{
      title: string;
      completed: boolean;
      inMyDay: boolean;
      dueDate: string | null;
      priority: Priority;
      listId: string | null;
    }>
  ) => {
    const previous = todos.find((t) => t.id === id);
    setTodos((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    try {
      const { todo } = await api.todos.update(id, patch);
      setTodos((prev) => prev.map((t) => t.id === id ? {
        ...todo,
        notes: t.notes,
        updatedAt: t.updatedAt > todo.updatedAt ? t.updatedAt : todo.updatedAt,
      } : t));
      if (patch.completed === true && previous && !previous.completed) {
        showToast({
          message: `已完成「${todo.title.slice(0, 18)}${todo.title.length > 18 ? '…' : ''}」`,
          actionLabel: '撤销',
          onAction: () => {
            setToast(null);
            handleUpdateTodo(id, { completed: false });
          },
        });
      }
    } catch {
      if (previous) {
        setTodos((prev) => prev.map((t) => t.id === id ? {
          ...previous,
          notes: t.notes,
          updatedAt: t.updatedAt,
        } : t));
      }
      showToast({ message: '保存失败，请检查网络连接' });
    }
  };

  const handleSaveNotes = (id: string, notes: string) => {
    const todo = todos.find((t) => t.id === id);
    if (!todo) return;

    const drafts = notesDraftsRef.current;
    const previous = drafts.get(id);
    if (previous?.saving && previous.text === notes) return;
    if (!previous?.saving && todo.notes === notes) {
      drafts.delete(id);
      return;
    }

    // Keep the draft available when reopening the page and save each note in order.
    const draft: NotesDraft = { text: notes };
    draft.saving = (previous?.saving ?? Promise.resolve()).then(async () => {
      if (!drafts.has(id)) return;
      if (notes.length > TODO_NOTES_LIMIT) {
        draft.saving = undefined;
        if (drafts.get(id) === draft) {
          showToast({ message: `备注最多 ${TODO_NOTES_LIMIT} 个字符，草稿已保留` });
        }
        return;
      }
      try {
        const { todo: saved } = await api.todos.update(id, { notes });
        setTodos((current) => current.map((item) => item.id === id ? {
          ...item,
          notes: saved.notes,
          updatedAt: item.updatedAt > saved.updatedAt ? item.updatedAt : saved.updatedAt,
        } : item));
        if (drafts.get(id) === draft) drafts.delete(id);
      } catch {
        draft.saving = undefined;
        if (drafts.get(id) === draft) {
          showToast({ message: '备注保存失败，草稿已保留，可再次编辑重试' });
        }
      }
    });
    drafts.set(id, draft);
  };

  const handleDeleteTodo = async (id: string) => {
    const target = todos.find((t) => t.id === id);
    if (!target) return;
    const notes = notesDraftsRef.current.get(id)?.text ?? target.notes;
    setTodos((prev) => prev.filter((t) => t.id !== id));
    if (selectedTodoId === id) setTodoSelection(null);

    try {
      await api.todos.delete(id);
      notesDraftsRef.current.delete(id);
      showToast({
        message: '已删除待办',
        actionLabel: '撤销',
        onAction: async () => {
          setToast(null);
          const { todo: restored } = await api.todos.create({
            title: target.title,
            notes,
            inMyDay: target.inMyDay,
            dueDate: target.dueDate,
            priority: target.priority,
            listId: target.listId,
          });
          for (const sub of target.subtasks) {
            const { subtask } = await api.subtasks.create(restored.id, sub.title);
            if (sub.completed) {
              await api.subtasks.update(subtask.id, { completed: true });
            }
          }
          await loadData();
        },
      });
    } catch {
      const savedNotes = notesDraftsRef.current.has(id) ? target.notes : notes;
      setTodos((prev) => [{ ...target, notes: savedNotes }, ...prev]);
      showToast({ message: '删除失败，请重试' });
    }
  };

  const handleClearCompleted = async () => {
    if (!confirm('确定清空所有已完成的待办吗？此操作无法撤销。')) return;
    const { deleted } = await api.todos.clearCompleted();
    setTodos((prev) => prev.filter((t) => !t.completed));
    if (selectedTodo?.completed) setTodoSelection(null);
    showToast({ message: `已清空 ${deleted} 条已完成待办` });
  };

  const handleCreateList = async (name: string, color: string) => {
    const { list } = await api.lists.create(name, color);
    setLists((prev) => [...prev, list]);
    selectView(`list:${list.id}`);
  };

  const handleUpdateList = async (id: string, patch: { name?: string; color?: string }) => {
    const { list } = await api.lists.update(id, patch);
    setLists((prev) => prev.map((l) => (l.id === id ? list : l)));
  };

  const handleDeleteList = async (id: string) => {
    await api.lists.delete(id);
    setLists((prev) => prev.filter((l) => l.id !== id));
    setTodos((prev) => prev.map((t) => (t.listId === id ? { ...t, listId: null } : t)));
    if (activeView === `list:${id}`) setActiveView('inbox');
    showToast({ message: '清单已删除，相关待办已移至收件箱' });
  };

  const handleAddSubtask = async (todoId: string, title: string) => {
    const { subtask } = await api.subtasks.create(todoId, title);
    setTodos((prev) =>
      prev.map((t) => (t.id === todoId ? { ...t, subtasks: [...t.subtasks, subtask] } : t))
    );
  };

  const handleToggleSubtask = async (todoId: string, subtaskId: string, completed: boolean) => {
    setTodos((prev) =>
      prev.map((t) =>
        t.id === todoId
          ? {
              ...t,
              subtasks: t.subtasks.map((s) => (s.id === subtaskId ? { ...s, completed } : s)),
            }
          : t
      )
    );
    await api.subtasks.update(subtaskId, { completed });
  };

  const handleDeleteSubtask = async (todoId: string, subtaskId: string) => {
    setTodos((prev) =>
      prev.map((t) =>
        t.id === todoId
          ? { ...t, subtasks: t.subtasks.filter((s) => s.id !== subtaskId) }
          : t
      )
    );
    await api.subtasks.delete(subtaskId);
  };

  const handleImportBackup = async (payload: unknown) => {
    if (!confirm('导入备份会覆盖当前所有清单和待办数据，确定继续吗？')) return;
    const res = await api.backup.import(payload);
    notesDraftsRef.current.clear();
    setTodoSelection(null);
    await loadData();
    showToast({ message: `已恢复 ${res.lists} 个清单、${res.todos} 条待办` });
  };

  const handleLogout = async () => {
    await api.auth.logout();
    setAuth((prev) => ({
      authenticated: false,
      allowRegistration: prev?.allowRegistration ?? true,
      inviteCodeRequired: prev?.inviteCodeRequired ?? false,
    }));
    setLists([]);
    setTodos([]);
    notesDraftsRef.current.clear();
    setTodoSelection(null);
  };

  // Loading auth state
  if (auth === null) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-white dark:bg-[#13151a]">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-zinc-200 border-t-blue-600 dark:border-zinc-700 dark:border-t-blue-400" />
      </div>
    );
  }

  // Login / Register screen
  if (!auth.authenticated) {
    return (
      <LoginView
        theme={theme}
        onCycleTheme={cycleTheme}
        allowRegistration={auth.allowRegistration}
        inviteCodeRequired={auth.inviteCodeRequired}
        onSuccess={(nextAuth) => {
          setAuth(nextAuth);
          loadData();
        }}
      />
    );
  }

  // Current view title & subtitle
  let viewTitle = '今天';
  let viewSubtitle = '';
  let viewDotColor: string | null = null;

  if (searchQuery.trim()) {
    viewTitle = `搜索「${searchQuery.trim()}」`;
    viewSubtitle = `共找到 ${visibleTodos.length} 条结果`;
  } else if (activeView === 'today') {
    viewTitle = '今天';
    viewSubtitle = formatTodayHeading();
  } else if (activeView === 'inbox') {
    viewTitle = '收件箱';
    viewSubtitle = '随时记录，稍后整理';
  } else if (activeView === 'planned') {
    viewTitle = '计划内';
    viewSubtitle = '按截止时间排程的待办';
  } else if (activeView === 'all') {
    viewTitle = '全部待办';
    viewSubtitle = `当前共有 ${counts.all} 项未完成`;
  } else if (activeView === 'completed') {
    viewTitle = '已完成';
    viewSubtitle = `累计完成 ${counts.completed} 项`;
  } else if (activeView.startsWith('list:')) {
    const l = listMap.get(activeView.slice(5));
    viewTitle = l?.name || '清单';
    viewDotColor = l?.color || null;
  }

  const ThemeIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor;

  const renderTodoRow = (todo: TodoItem) => (
    <TodoRow
      key={todo.id}
      todo={todo}
      list={todo.listId ? listMap.get(todo.listId) : undefined}
      onSelect={(row) => {
        openedRowRef.current = row;
        setTodoSelection({
          id: todo.id,
          initialNotes: notesDraftsRef.current.get(todo.id)?.text ?? todo.notes,
        });
      }}
      onToggleComplete={() => handleUpdateTodo(todo.id, { completed: !todo.completed })}
      onToggleMyDay={() => handleUpdateTodo(todo.id, { inMyDay: !todo.inMyDay })}
    />
  );

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-white text-zinc-900 dark:bg-[#13151a] dark:text-zinc-100">
      <Sidebar
        activeView={activeView}
        onSelectView={selectView}
        lists={lists}
        counts={counts}
        onCreateList={handleCreateList}
        onUpdateList={handleUpdateList}
        onDeleteList={handleDeleteList}
        onImportBackup={handleImportBackup}
        onOpenChangePassword={() => setChangePwdOpen(true)}
        onLogout={handleLogout}
        theme={theme}
        onCycleTheme={cycleTheme}
        username={auth.username}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Center main content */}
      <main ref={mainRef} className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {selectedTodo && todoSelection && (
          <TodoDetail
            key={selectedTodo.id}
            todo={selectedTodo}
            initialNotes={todoSelection.initialNotes}
            lists={lists}
            onClose={() => closeTodoDetail()}
            onUpdate={handleUpdateTodo}
            onSaveNotes={handleSaveNotes}
            onDelete={handleDeleteTodo}
            onAddSubtask={handleAddSubtask}
            onToggleSubtask={handleToggleSubtask}
            onDeleteSubtask={handleDeleteSubtask}
          />
        )}

        {/* Mobile top header */}
        <header
          hidden={!!selectedTodo}
          className="flex items-center justify-between border-b border-zinc-200/80 px-3 py-2.5 lg:hidden dark:border-zinc-800/80"
        >
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="rounded-xl p-2 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            aria-label="打开菜单"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {viewTitle}
          </span>
          <button
            type="button"
            onClick={cycleTheme}
            className="rounded-xl p-2 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            aria-label="切换主题"
          >
            <ThemeIcon className="h-4 w-4" />
          </button>
        </header>

        {/* Scrollable task workspace */}
        <div
          hidden={!!selectedTodo}
          className="flex-1 overflow-y-auto px-4 pb-24 pt-5 sm:px-8 lg:pb-10 lg:pt-8"
        >
          <div className="mx-auto w-full max-w-3xl">
            {/* View Header + Search + Sort */}
            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <div className="flex items-center gap-2.5">
                  {viewDotColor && (
                    <span
                      className="h-3.5 w-3.5 rounded-full"
                      style={{ backgroundColor: viewDotColor }}
                    />
                  )}
                  <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                    {viewTitle}
                  </h1>
                </div>
                {viewSubtitle && (
                  <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500">{viewSubtitle}</p>
                )}
              </div>

              <div className="flex items-center gap-2">
                {/* Search box */}
                <div className="relative flex-1 sm:w-52 sm:flex-none">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="搜索待办... (⌘K)"
                    className="w-full rounded-xl border border-zinc-200/80 bg-zinc-50/70 py-1.5 pl-8 pr-7 text-xs text-zinc-800 outline-none transition placeholder:text-zinc-400 focus:border-blue-500/60 focus:bg-white dark:border-zinc-800 dark:bg-[#171921] dark:text-zinc-200 dark:focus:bg-[#171921]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Sort select or Clear Completed */}
                {activeView === 'completed' ? (
                  counts.completed > 0 && (
                    <button
                      type="button"
                      onClick={handleClearCompleted}
                      className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-zinc-200/80 px-3 py-1.5 text-xs font-medium text-zinc-500 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-rose-500/30 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>清空</span>
                    </button>
                  )
                ) : (
                  <div className="relative inline-flex shrink-0 items-center">
                    <ArrowUpDown className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-zinc-400" />
                    <select
                      value={sortMode}
                      onChange={(e) => setSortMode(e.target.value as SortMode)}
                      aria-label="排序方式"
                      className="cursor-pointer appearance-none rounded-xl border border-zinc-200/80 bg-zinc-50/70 py-1.5 pl-7 pr-3 text-xs font-medium text-zinc-600 outline-none transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#171921] dark:text-zinc-300"
                    >
                      <option value="default" className="dark:bg-[#171921]">
                        默认排序
                      </option>
                      <option value="dueDate" className="dark:bg-[#171921]">
                        按截止日期
                      </option>
                      <option value="priority" className="dark:bg-[#171921]">
                        按优先级
                      </option>
                      <option value="createdAt" className="dark:bg-[#171921]">
                        按创建时间
                      </option>
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* Quick Add input (hidden in Completed view) */}
            {activeView !== 'completed' && !searchQuery.trim() && (
              <div className="mb-5">
                <QuickAdd activeView={activeView} lists={lists} onAdd={handleAddTodo} />
              </div>
            )}

            {/* Task list */}
            {loadingData ? (
              <div className="flex justify-center py-16">
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-zinc-200 border-t-blue-600 dark:border-zinc-700 dark:border-t-blue-400" />
              </div>
            ) : visibleTodos.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-200/80 px-6 py-16 text-center dark:border-zinc-800/80">
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-400 dark:bg-zinc-800/80 dark:text-zinc-500">
                  {activeView === 'completed' ? (
                    <CheckCircle2 className="h-5 w-5" />
                  ) : (
                    <Sparkles className="h-5 w-5" />
                  )}
                </div>
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  {searchQuery.trim()
                    ? '没有找到匹配的待办事项'
                    : activeView === 'completed'
                      ? '还没有已完成的待办'
                      : '当前清单已清空，轻松一下吧'}
                </p>
                {!searchQuery.trim() && activeView !== 'completed' && (
                  <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500">
                    在上方输入框写下想法，按回车即可快速记录
                  </p>
                )}
              </div>
            ) : plannedGroups ? (
              <div className="space-y-6">
                {plannedGroups.map((group) => (
                  <section key={group.key}>
                    <h2 className={`mb-2 px-1 text-xs font-semibold ${group.tone}`}>
                      {group.title} · {group.items.length}
                    </h2>
                    <div className="space-y-2">{group.items.map(renderTodoRow)}</div>
                  </section>
                ))}
              </div>
            ) : (
              <div className="space-y-2">{visibleTodos.map(renderTodoRow)}</div>
            )}
          </div>
        </div>

        {/* Mobile bottom navigation bar */}
        <nav
          aria-label="移动端底部导航"
          hidden={!!selectedTodo}
          className="pb-safe fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-zinc-200/80 bg-white/90 pt-1.5 backdrop-blur-md lg:hidden dark:border-zinc-800/80 dark:bg-[#13151a]/90"
        >
          {[
            { key: 'today' as ActiveView, label: '今天', icon: Sun },
            { key: 'inbox' as ActiveView, label: '收件箱', icon: Inbox },
            { key: 'planned' as ActiveView, label: '计划内', icon: CalendarDays },
            { key: 'all' as ActiveView, label: '全部', icon: Layers },
          ].map(({ key, label, icon: Icon }) => {
            const active = activeView === key && !searchQuery.trim();
            return (
              <button
                key={key}
                type="button"
                onClick={() => selectView(key)}
                className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-medium transition ${
                  active ? 'text-blue-600 dark:text-blue-400' : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-medium transition ${
              activeView.startsWith('list:') || activeView === 'completed'
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <Menu className="h-5 w-5" />
            <span>清单</span>
          </button>
        </nav>
      </main>

      <ChangePasswordModal
        open={changePwdOpen}
        onClose={() => setChangePwdOpen(false)}
        onSuccess={() => showToast({ message: '密码已更新' })}
      />

      {toast && (
        <Toast
          message={toast.message}
          actionLabel={toast.actionLabel}
          onAction={toast.onAction}
        />
      )}
    </div>
  );
}
export default App;

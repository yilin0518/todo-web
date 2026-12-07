import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { config } from './env.js';
import type { BackupPayload, PublicUser, Subtask, TodoItem, TodoList, UserRecord } from './types.js';

const db = new DatabaseSync(config.dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS lists (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT '#3b82f6',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS todos (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    completed INTEGER NOT NULL DEFAULT 0,
    completed_at TEXT,
    in_my_day INTEGER NOT NULL DEFAULT 0,
    due_date TEXT,
    priority INTEGER NOT NULL DEFAULT 0,
    list_id TEXT REFERENCES lists(id) ON DELETE SET NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS subtasks (
    id TEXT PRIMARY KEY,
    todo_id TEXT NOT NULL REFERENCES todos(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
`);

function nowIso(): string {
  return new Date().toISOString();
}

function newId(): string {
  return crypto.randomUUID();
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

// Migrate legacy single-user DB (lists/todos without user_id) safely
function migrateLegacyTablesIfNeeded(): void {
  const listCols = db.prepare('PRAGMA table_info(lists)').all() as unknown as { name: string }[];
  const todoCols = db.prepare('PRAGMA table_info(todos)').all() as unknown as { name: string }[];

  const hasListUserId = listCols.some((c) => c.name === 'user_id');
  const hasTodoUserId = todoCols.some((c) => c.name === 'user_id');

  if (!hasListUserId) {
    db.exec('ALTER TABLE lists ADD COLUMN user_id TEXT');
  }
  if (!hasTodoUserId) {
    db.exec('ALTER TABLE todos ADD COLUMN user_id TEXT');
  }

  if (!hasListUserId || !hasTodoUserId) {
    const orphanLists = db.prepare('SELECT COUNT(*) as c FROM lists WHERE user_id IS NULL').get() as { c: number };
    const orphanTodos = db.prepare('SELECT COUNT(*) as c FROM todos WHERE user_id IS NULL').get() as { c: number };
    if (orphanLists.c > 0 || orphanTodos.c > 0) {
      const legacyUsername = (process.env.APP_USERNAME || 'admin').trim();
      const legacyPassword = process.env.APP_PASSWORD || 'todo123456';
      let owner = db
        .prepare('SELECT id FROM users WHERE username = ?')
        .get(legacyUsername) as { id: string } | undefined;
      if (!owner) {
        const ownerId = newId();
        db.prepare(
          'INSERT INTO users (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)'
        ).run(ownerId, legacyUsername, hashPassword(legacyPassword), nowIso());
        owner = { id: ownerId };
      }
      db.prepare('UPDATE lists SET user_id = ? WHERE user_id IS NULL').run(owner.id);
      db.prepare('UPDATE todos SET user_id = ? WHERE user_id IS NULL').run(owner.id);
    }
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_lists_user_id ON lists(user_id);
    CREATE INDEX IF NOT EXISTS idx_todos_user_id ON todos(user_id);
    CREATE INDEX IF NOT EXISTS idx_todos_list_id ON todos(list_id);
    CREATE INDEX IF NOT EXISTS idx_todos_completed ON todos(completed);
    CREATE INDEX IF NOT EXISTS idx_todos_due_date ON todos(due_date);
    CREATE INDEX IF NOT EXISTS idx_subtasks_todo_id ON subtasks(todo_id);
  `);
}

migrateLegacyTablesIfNeeded();

// Seed starter lists & welcome task for a newly registered user
export function seedStarterDataForUser(userId: string): void {
  const now = nowIso();
  const today = new Date().toLocaleDateString('sv-SE');

  const insertList = db.prepare(
    'INSERT INTO lists (id, user_id, name, color, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  );
  insertList.run(newId(), userId, '工作', '#3b82f6', 0, now);
  insertList.run(newId(), userId, '学习', '#8b5cf6', 1, now);
  insertList.run(newId(), userId, '生活', '#10b981', 2, now);

  const welcomeTodoId = newId();
  db.prepare(
    `INSERT INTO todos
      (id, user_id, title, notes, completed, completed_at, in_my_day, due_date, priority, list_id, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, 0, NULL, 1, ?, 2, NULL, 0, ?, ?)`
  ).run(
    welcomeTodoId,
    userId,
    '欢迎使用轻待办 ✨ 点我查看详情与子任务',
    '这是属于你的私人云端待办空间：\n- 支持「今天 / 收件箱 / 计划内 / 自定义清单」\n- 支持亮色与暗黑模式切换\n- 数据独立隔离保存，电脑和手机浏览器随时同步',
    today,
    now,
    now
  );

  const insertSub = db.prepare(
    'INSERT INTO subtasks (id, todo_id, title, completed, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  );
  insertSub.run(newId(), welcomeTodoId, '在顶部输入框写下你的第一条待办', 0, 0, now);
  insertSub.run(newId(), welcomeTodoId, '点击侧边栏新建或自定义你的清单分类', 0, 1, now);
  insertSub.run(newId(), welcomeTodoId, '试着切换亮色 / 暗黑主题', 0, 2, now);
}

// --- Users ---
interface UserRow {
  id: string;
  username: string;
  password_hash: string;
  created_at: string;
}

function mapUser(row: UserRow): UserRecord {
  return {
    id: row.id,
    username: row.username,
    passwordHash: row.password_hash,
    createdAt: row.created_at,
  };
}

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    username: user.username,
    createdAt: user.createdAt,
  };
}

export function findUserByUsername(username: string): UserRecord | null {
  const row = db
    .prepare('SELECT id, username, password_hash, created_at FROM users WHERE username = ?')
    .get(username.trim()) as unknown as UserRow | undefined;
  return row ? mapUser(row) : null;
}

export function findUserById(id: string): UserRecord | null {
  const row = db
    .prepare('SELECT id, username, password_hash, created_at FROM users WHERE id = ?')
    .get(id) as unknown as UserRow | undefined;
  return row ? mapUser(row) : null;
}

export function createUser(username: string, password: string): PublicUser {
  const id = newId();
  const now = nowIso();
  const trimmed = username.trim();
  const passwordHash = hashPassword(password);

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      'INSERT INTO users (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)'
    ).run(id, trimmed, passwordHash, now);
    seedStarterDataForUser(id);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { id, username: trimmed, createdAt: now };
}

export function updateUserPassword(userId: string, newPassword: string): boolean {
  const res = db
    .prepare('UPDATE users SET password_hash = ? WHERE id = ?')
    .run(hashPassword(newPassword), userId);
  return Number(res.changes) > 0;
}

// --- Lists ---
interface ListRow {
  id: string;
  name: string;
  color: string;
  sort_order: number;
  created_at: string;
}

interface TodoRow {
  id: string;
  title: string;
  notes: string;
  completed: number;
  completed_at: string | null;
  in_my_day: number;
  due_date: string | null;
  priority: number;
  list_id: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface SubtaskRow {
  id: string;
  todo_id: string;
  title: string;
  completed: number;
  sort_order: number;
  created_at: string;
}

function mapList(row: ListRow): TodoList {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
  };
}

function mapSubtask(row: SubtaskRow): Subtask {
  return {
    id: row.id,
    todoId: row.todo_id,
    title: row.title,
    completed: Boolean(row.completed),
    sortOrder: row.sort_order,
    createdAt: row.created_at,
  };
}

function mapTodo(row: TodoRow, subtasks: Subtask[]): TodoItem {
  const priority = (row.priority >= 0 && row.priority <= 3 ? row.priority : 0) as 0 | 1 | 2 | 3;
  return {
    id: row.id,
    title: row.title,
    notes: row.notes,
    completed: Boolean(row.completed),
    completedAt: row.completed_at,
    inMyDay: Boolean(row.in_my_day),
    dueDate: row.due_date,
    priority,
    listId: row.list_id,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    subtasks,
  };
}

function userOwnsList(userId: string, listId: string): boolean {
  const row = db
    .prepare('SELECT id FROM lists WHERE id = ? AND user_id = ?')
    .get(listId, userId);
  return Boolean(row);
}

export function getAllLists(userId: string): TodoList[] {
  const rows = db
    .prepare(
      'SELECT id, name, color, sort_order, created_at FROM lists WHERE user_id = ? ORDER BY sort_order ASC, created_at ASC'
    )
    .all(userId) as unknown as ListRow[];
  return rows.map(mapList);
}

export function createList(userId: string, input: { name: string; color?: string }): TodoList {
  const id = newId();
  const now = nowIso();
  const maxRow = db
    .prepare('SELECT COALESCE(MAX(sort_order), -1) as maxOrder FROM lists WHERE user_id = ?')
    .get(userId) as { maxOrder: number };
  const sortOrder = maxRow.maxOrder + 1;
  const color = input.color || '#3b82f6';

  db.prepare(
    'INSERT INTO lists (id, user_id, name, color, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, userId, input.name.trim(), color, sortOrder, now);

  return { id, name: input.name.trim(), color, sortOrder, createdAt: now };
}

export function updateList(
  userId: string,
  id: string,
  input: { name?: string; color?: string }
): TodoList | null {
  const existing = db
    .prepare('SELECT id, name, color, sort_order, created_at FROM lists WHERE id = ? AND user_id = ?')
    .get(id, userId) as unknown as ListRow | undefined;
  if (!existing) return null;

  const name = input.name !== undefined ? input.name.trim() : existing.name;
  const color = input.color !== undefined ? input.color : existing.color;
  db.prepare('UPDATE lists SET name = ?, color = ? WHERE id = ? AND user_id = ?').run(
    name,
    color,
    id,
    userId
  );

  return mapList({ ...existing, name, color });
}

export function deleteList(userId: string, id: string): boolean {
  const res = db.prepare('DELETE FROM lists WHERE id = ? AND user_id = ?').run(id, userId);
  return Number(res.changes) > 0;
}

// --- Todos ---
export function getAllTodos(userId: string): TodoItem[] {
  const todoRows = db
    .prepare(
      `SELECT id, title, notes, completed, completed_at, in_my_day, due_date, priority, list_id, sort_order, created_at, updated_at
       FROM todos
       WHERE user_id = ?
       ORDER BY completed ASC, sort_order ASC, created_at DESC`
    )
    .all(userId) as unknown as TodoRow[];

  const subtaskRows = db
    .prepare(
      `SELECT s.id, s.todo_id, s.title, s.completed, s.sort_order, s.created_at
       FROM subtasks s
       INNER JOIN todos t ON t.id = s.todo_id
       WHERE t.user_id = ?
       ORDER BY s.sort_order ASC, s.created_at ASC`
    )
    .all(userId) as unknown as SubtaskRow[];

  const subMap = new Map<string, Subtask[]>();
  for (const row of subtaskRows) {
    const sub = mapSubtask(row);
    const arr = subMap.get(sub.todoId);
    if (arr) arr.push(sub);
    else subMap.set(sub.todoId, [sub]);
  }

  return todoRows.map((row) => mapTodo(row, subMap.get(row.id) ?? []));
}

export function getTodoById(userId: string, id: string): TodoItem | null {
  const row = db
    .prepare(
      `SELECT id, title, notes, completed, completed_at, in_my_day, due_date, priority, list_id, sort_order, created_at, updated_at
       FROM todos WHERE id = ? AND user_id = ?`
    )
    .get(id, userId) as unknown as TodoRow | undefined;
  if (!row) return null;

  const subtaskRows = db
    .prepare(
      `SELECT id, todo_id, title, completed, sort_order, created_at
       FROM subtasks WHERE todo_id = ?
       ORDER BY sort_order ASC, created_at ASC`
    )
    .all(id) as unknown as SubtaskRow[];

  return mapTodo(row, subtaskRows.map(mapSubtask));
}

export function createTodo(
  userId: string,
  input: {
    title: string;
    notes?: string;
    inMyDay?: boolean;
    dueDate?: string | null;
    priority?: 0 | 1 | 2 | 3;
    listId?: string | null;
  }
): TodoItem {
  const id = newId();
  const now = nowIso();
  const minRow = db
    .prepare('SELECT COALESCE(MIN(sort_order), 1) as minOrder FROM todos WHERE user_id = ?')
    .get(userId) as { minOrder: number };
  const sortOrder = minRow.minOrder - 1;
  const listId = input.listId && userOwnsList(userId, input.listId) ? input.listId : null;

  db.prepare(
    `INSERT INTO todos
      (id, user_id, title, notes, completed, completed_at, in_my_day, due_date, priority, list_id, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, 0, NULL, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    userId,
    input.title.trim(),
    input.notes ?? '',
    input.inMyDay ? 1 : 0,
    input.dueDate ?? null,
    input.priority ?? 0,
    listId,
    sortOrder,
    now,
    now
  );

  return getTodoById(userId, id)!;
}

export function updateTodo(
  userId: string,
  id: string,
  input: {
    title?: string;
    notes?: string;
    completed?: boolean;
    inMyDay?: boolean;
    dueDate?: string | null;
    priority?: 0 | 1 | 2 | 3;
    listId?: string | null;
  }
): TodoItem | null {
  const existing = db
    .prepare(
      `SELECT id, title, notes, completed, completed_at, in_my_day, due_date, priority, list_id, sort_order, created_at, updated_at
       FROM todos WHERE id = ? AND user_id = ?`
    )
    .get(id, userId) as unknown as TodoRow | undefined;
  if (!existing) return null;

  const now = nowIso();
  const title = input.title !== undefined ? input.title.trim() : existing.title;
  const notes = input.notes !== undefined ? input.notes : existing.notes;
  const completed = input.completed !== undefined ? (input.completed ? 1 : 0) : existing.completed;
  let completedAt = existing.completed_at;
  if (input.completed !== undefined) {
    completedAt = input.completed ? now : null;
  }
  const inMyDay = input.inMyDay !== undefined ? (input.inMyDay ? 1 : 0) : existing.in_my_day;
  const dueDate = input.dueDate !== undefined ? input.dueDate : existing.due_date;
  const priority = input.priority !== undefined ? input.priority : existing.priority;

  let listId = existing.list_id;
  if (input.listId !== undefined) {
    listId = input.listId && userOwnsList(userId, input.listId) ? input.listId : null;
  }

  db.prepare(
    `UPDATE todos
     SET title = ?, notes = ?, completed = ?, completed_at = ?, in_my_day = ?, due_date = ?, priority = ?, list_id = ?, updated_at = ?
     WHERE id = ? AND user_id = ?`
  ).run(title, notes, completed, completedAt, inMyDay, dueDate, priority, listId, now, id, userId);

  return getTodoById(userId, id);
}

export function deleteTodo(userId: string, id: string): boolean {
  const res = db.prepare('DELETE FROM todos WHERE id = ? AND user_id = ?').run(id, userId);
  return Number(res.changes) > 0;
}

export function clearCompletedTodos(userId: string): number {
  const res = db
    .prepare('DELETE FROM todos WHERE user_id = ? AND completed = 1')
    .run(userId);
  return Number(res.changes);
}

// --- Subtasks ---
export function createSubtask(userId: string, todoId: string, title: string): Subtask | null {
  const todo = db
    .prepare('SELECT id FROM todos WHERE id = ? AND user_id = ?')
    .get(todoId, userId);
  if (!todo) return null;

  const id = newId();
  const now = nowIso();
  const maxRow = db
    .prepare('SELECT COALESCE(MAX(sort_order), -1) as maxOrder FROM subtasks WHERE todo_id = ?')
    .get(todoId) as { maxOrder: number };
  const sortOrder = maxRow.maxOrder + 1;

  db.prepare(
    'INSERT INTO subtasks (id, todo_id, title, completed, sort_order, created_at) VALUES (?, ?, ?, 0, ?, ?)'
  ).run(id, todoId, title.trim(), sortOrder, now);
  db.prepare('UPDATE todos SET updated_at = ? WHERE id = ? AND user_id = ?').run(now, todoId, userId);

  return { id, todoId, title: title.trim(), completed: false, sortOrder, createdAt: now };
}

export function updateSubtask(
  userId: string,
  subtaskId: string,
  input: { title?: string; completed?: boolean }
): Subtask | null {
  const existing = db
    .prepare(
      `SELECT s.id, s.todo_id, s.title, s.completed, s.sort_order, s.created_at
       FROM subtasks s
       INNER JOIN todos t ON t.id = s.todo_id
       WHERE s.id = ? AND t.user_id = ?`
    )
    .get(subtaskId, userId) as unknown as SubtaskRow | undefined;
  if (!existing) return null;

  const title = input.title !== undefined ? input.title.trim() : existing.title;
  const completed = input.completed !== undefined ? (input.completed ? 1 : 0) : existing.completed;
  db.prepare('UPDATE subtasks SET title = ?, completed = ? WHERE id = ?').run(title, completed, subtaskId);
  db.prepare('UPDATE todos SET updated_at = ? WHERE id = ? AND user_id = ?').run(
    nowIso(),
    existing.todo_id,
    userId
  );

  return mapSubtask({ ...existing, title, completed });
}

export function deleteSubtask(userId: string, subtaskId: string): boolean {
  const existing = db
    .prepare(
      `SELECT s.todo_id
       FROM subtasks s
       INNER JOIN todos t ON t.id = s.todo_id
       WHERE s.id = ? AND t.user_id = ?`
    )
    .get(subtaskId, userId) as { todo_id: string } | undefined;
  if (!existing) return false;

  const res = db.prepare('DELETE FROM subtasks WHERE id = ?').run(subtaskId);
  if (Number(res.changes) > 0) {
    db.prepare('UPDATE todos SET updated_at = ? WHERE id = ? AND user_id = ?').run(
      nowIso(),
      existing.todo_id,
      userId
    );
    return true;
  }
  return false;
}

// --- Per-User Backup ---
export function exportBackup(userId: string): BackupPayload {
  return {
    version: 1,
    exportedAt: nowIso(),
    lists: getAllLists(userId),
    todos: getAllTodos(userId),
  };
}

export function importBackup(userId: string, payload: BackupPayload): { lists: number; todos: number } {
  db.exec('BEGIN IMMEDIATE');
  try {
    // Delete only current user's todos (subtasks cascade) and lists
    db.prepare('DELETE FROM todos WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM lists WHERE user_id = ?').run(userId);

    // Remap IDs with fresh UUIDs to prevent any cross-user primary key collision
    const listIdMap = new Map<string, string>();
    const insertList = db.prepare(
      'INSERT INTO lists (id, user_id, name, color, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    );

    for (const [index, list] of payload.lists.entries()) {
      const freshListId = newId();
      if (list.id) listIdMap.set(String(list.id), freshListId);
      insertList.run(
        freshListId,
        userId,
        String(list.name || '未命名清单').slice(0, 60),
        String(list.color || '#3b82f6'),
        Number.isFinite(list.sortOrder) ? list.sortOrder : index,
        list.createdAt || nowIso()
      );
    }

    const insertTodo = db.prepare(
      `INSERT INTO todos
        (id, user_id, title, notes, completed, completed_at, in_my_day, due_date, priority, list_id, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertSub = db.prepare(
      'INSERT INTO subtasks (id, todo_id, title, completed, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    );

    for (const [index, todo] of payload.todos.entries()) {
      const freshTodoId = newId();
      const now = nowIso();
      const mappedListId = todo.listId ? (listIdMap.get(String(todo.listId)) ?? null) : null;
      const priority = [0, 1, 2, 3].includes(todo.priority) ? todo.priority : 0;

      insertTodo.run(
        freshTodoId,
        userId,
        String(todo.title || '未命名任务').slice(0, 300),
        String(todo.notes || ''),
        todo.completed ? 1 : 0,
        todo.completed ? todo.completedAt || now : null,
        todo.inMyDay ? 1 : 0,
        todo.dueDate || null,
        priority,
        mappedListId,
        Number.isFinite(todo.sortOrder) ? todo.sortOrder : index,
        todo.createdAt || now,
        todo.updatedAt || now
      );

      if (Array.isArray(todo.subtasks)) {
        for (const [sIdx, sub] of todo.subtasks.entries()) {
          insertSub.run(
            newId(),
            freshTodoId,
            String(sub.title || '').slice(0, 200),
            sub.completed ? 1 : 0,
            Number.isFinite(sub.sortOrder) ? sub.sortOrder : sIdx,
            sub.createdAt || now
          );
        }
      }
    }

    db.exec('COMMIT');
    return { lists: payload.lists.length, todos: payload.todos.length };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

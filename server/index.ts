import fs from 'node:fs';
import path from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import {
  clearLoginFailures,
  clearSessionCookie,
  getAuthenticatedUser,
  getClientIp,
  isLoginRateLimited,
  isRegisterRateLimited,
  recordLoginFailure,
  recordRegisterAttempt,
  safeEqualString,
  setSessionCookie,
} from './auth.js';
import {
  clearCompletedTodos,
  createList,
  createSubtask,
  createTodo,
  createUser,
  deleteList,
  deleteSubtask,
  deleteTodo,
  exportBackup,
  findUserById,
  findUserByUsername,
  getAllLists,
  getAllTodos,
  importBackup,
  updateList,
  updateSubtask,
  updateTodo,
  updateUserPassword,
  verifyPassword,
} from './db.js';
import { config } from './env.js';
import type { BackupPayload, PublicUser } from './types.js';

type AppVariables = {
  user: PublicUser;
};

const app = new Hono<{ Variables: AppVariables }>();

const USERNAME_RE = /^[\u4e00-\u9fa5a-zA-Z0-9_-]{2,24}$/;

// Health check for Docker / Aliyun monitoring
app.get('/api/health', (c) => c.json({ ok: true, time: new Date().toISOString() }));

// Auth endpoints
app.get('/api/auth/me', (c) => {
  const user = getAuthenticatedUser(c);
  const meta = {
    allowRegistration: config.allowRegistration,
    inviteCodeRequired: config.inviteCode.length > 0,
  };
  if (!user) {
    return c.json({ authenticated: false, ...meta });
  }
  return c.json({
    authenticated: true,
    userId: user.id,
    username: user.username,
    ...meta,
  });
});

app.post('/api/auth/register', async (c) => {
  if (!config.allowRegistration) {
    return c.json({ error: '管理员已关闭新用户注册' }, 403);
  }

  const ip = getClientIp(c);
  const limit = isRegisterRateLimited(ip);
  if (limit.limited) {
    return c.json(
      { error: `注册请求过于频繁，请在 ${Math.ceil(limit.retryAfterSec / 60)} 分钟后重试` },
      429
    );
  }

  let body: { username?: string; password?: string; inviteCode?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: '请求格式错误' }, 400);
  }

  if (config.inviteCode) {
    const providedCode = typeof body.inviteCode === 'string' ? body.inviteCode.trim() : '';
    if (!providedCode || !safeEqualString(providedCode, config.inviteCode)) {
      recordRegisterAttempt(ip);
      return c.json({ error: '邀请码不正确' }, 403);
    }
  }

  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!USERNAME_RE.test(username)) {
    return c.json({ error: '用户名需为 2–24 位中文、字母、数字、下划线或短横线' }, 400);
  }
  if (password.length < 6 || password.length > 72) {
    return c.json({ error: '密码长度需为 6–72 位' }, 400);
  }

  if (findUserByUsername(username)) {
    return c.json({ error: '该用户名已被注册，请换一个' }, 409);
  }

  recordRegisterAttempt(ip);
  const user = createUser(username, password);
  setSessionCookie(c, user);

  return c.json(
    {
      authenticated: true,
      userId: user.id,
      username: user.username,
      allowRegistration: config.allowRegistration,
      inviteCodeRequired: config.inviteCode.length > 0,
    },
    201
  );
});

app.post('/api/auth/login', async (c) => {
  const ip = getClientIp(c);
  const limit = isLoginRateLimited(ip);
  if (limit.limited) {
    return c.json(
      { error: `登录尝试过于频繁，请在 ${Math.ceil(limit.retryAfterSec / 60)} 分钟后重试` },
      429
    );
  }

  let body: { username?: string; password?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: '请求格式错误' }, 400);
  }

  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  const record = username ? findUserByUsername(username) : null;
  if (!record || !verifyPassword(password, record.passwordHash)) {
    recordLoginFailure(ip);
    return c.json({ error: '账号或密码不正确' }, 401);
  }

  clearLoginFailures(ip);
  setSessionCookie(c, record);
  return c.json({
    authenticated: true,
    userId: record.id,
    username: record.username,
    allowRegistration: config.allowRegistration,
    inviteCodeRequired: config.inviteCode.length > 0,
  });
});

app.post('/api/auth/logout', (c) => {
  clearSessionCookie(c);
  return c.json({ ok: true });
});

app.post('/api/auth/change-password', async (c) => {
  const user = getAuthenticatedUser(c);
  if (!user) return c.json({ error: '未登录或登录已过期' }, 401);

  const body = (await c.req.json().catch(() => ({}))) as {
    currentPassword?: string;
    newPassword?: string;
  };
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

  if (newPassword.length < 6 || newPassword.length > 72) {
    return c.json({ error: '新密码长度需为 6–72 位' }, 400);
  }

  const record = findUserById(user.id);
  if (!record || !verifyPassword(currentPassword, record.passwordHash)) {
    return c.json({ error: '当前密码不正确' }, 400);
  }

  updateUserPassword(user.id, newPassword);
  return c.json({ ok: true });
});

// Protect all other /api/* routes & attach authenticated user to context
app.use('/api/*', async (c, next) => {
  const p = c.req.path;
  if (p === '/api/health' || p.startsWith('/api/auth/')) {
    return next();
  }
  const user = getAuthenticatedUser(c);
  if (!user) {
    return c.json({ error: '未登录或登录已过期' }, 401);
  }
  c.set('user', user);
  return next();
});

// Bootstrap endpoint (loads current user's lists + todos in one request)
app.get('/api/bootstrap', (c) => {
  const user = c.get('user');
  return c.json({
    lists: getAllLists(user.id),
    todos: getAllTodos(user.id),
  });
});

// Lists CRUD (scoped to current user)
app.get('/api/lists', (c) => {
  const user = c.get('user');
  return c.json({ lists: getAllLists(user.id) });
});

app.post('/api/lists', async (c) => {
  const user = c.get('user');
  const body = await c.req.json().catch(() => ({}));
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > 60) {
    return c.json({ error: '清单名称需为 1–60 个字符' }, 400);
  }
  const color =
    typeof body.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.color)
      ? body.color
      : '#3b82f6';
  const list = createList(user.id, { name, color });
  return c.json({ list }, 201);
});

app.patch('/api/lists/:id', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => ({}));
  const patch: { name?: string; color?: string } = {};
  if (typeof body.name === 'string') {
    const trimmed = body.name.trim();
    if (!trimmed || trimmed.length > 60) {
      return c.json({ error: '清单名称需为 1–60 个字符' }, 400);
    }
    patch.name = trimmed;
  }
  if (typeof body.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.color)) {
    patch.color = body.color;
  }
  const list = updateList(user.id, id, patch);
  if (!list) return c.json({ error: '清单不存在' }, 404);
  return c.json({ list });
});

app.delete('/api/lists/:id', (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const ok = deleteList(user.id, id);
  if (!ok) return c.json({ error: '清单不存在' }, 404);
  return c.json({ ok: true });
});

// Todos CRUD (scoped to current user)
app.get('/api/todos', (c) => {
  const user = c.get('user');
  return c.json({ todos: getAllTodos(user.id) });
});

app.post('/api/todos', async (c) => {
  const user = c.get('user');
  const body = await c.req.json().catch(() => ({}));
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title || title.length > 300) {
    return c.json({ error: '待办标题需为 1–300 个字符' }, 400);
  }
  const priority = ([0, 1, 2, 3].includes(body.priority) ? body.priority : 0) as 0 | 1 | 2 | 3;
  const dueDate =
    typeof body.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate)
      ? body.dueDate
      : null;
  const listId = typeof body.listId === 'string' && body.listId.trim() ? body.listId.trim() : null;
  const notes = typeof body.notes === 'string' ? body.notes.slice(0, 10000) : '';
  const inMyDay = Boolean(body.inMyDay);

  const todo = createTodo(user.id, { title, notes, inMyDay, dueDate, priority, listId });
  return c.json({ todo }, 201);
});

app.delete('/api/todos/completed', (c) => {
  const user = c.get('user');
  const deleted = clearCompletedTodos(user.id);
  return c.json({ deleted });
});

app.patch('/api/todos/:id', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => ({}));
  const patch: Parameters<typeof updateTodo>[2] = {};

  if (typeof body.title === 'string') {
    const trimmed = body.title.trim();
    if (!trimmed || trimmed.length > 300) {
      return c.json({ error: '待办标题需为 1–300 个字符' }, 400);
    }
    patch.title = trimmed;
  }
  if (typeof body.notes === 'string') {
    patch.notes = body.notes.slice(0, 10000);
  }
  if (typeof body.completed === 'boolean') {
    patch.completed = body.completed;
  }
  if (typeof body.inMyDay === 'boolean') {
    patch.inMyDay = body.inMyDay;
  }
  if (body.dueDate === null) {
    patch.dueDate = null;
  } else if (typeof body.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate)) {
    patch.dueDate = body.dueDate;
  }
  if ([0, 1, 2, 3].includes(body.priority)) {
    patch.priority = body.priority as 0 | 1 | 2 | 3;
  }
  if (body.listId === null || body.listId === '') {
    patch.listId = null;
  } else if (typeof body.listId === 'string') {
    patch.listId = body.listId;
  }

  const todo = updateTodo(user.id, id, patch);
  if (!todo) return c.json({ error: '待办不存在' }, 404);
  return c.json({ todo });
});

app.delete('/api/todos/:id', (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const ok = deleteTodo(user.id, id);
  if (!ok) return c.json({ error: '待办不存在' }, 404);
  return c.json({ ok: true });
});

// Subtasks CRUD (scoped to current user)
app.post('/api/todos/:id/subtasks', async (c) => {
  const user = c.get('user');
  const todoId = c.req.param('id');
  const body = await c.req.json().catch(() => ({}));
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title || title.length > 200) {
    return c.json({ error: '子任务标题需为 1–200 个字符' }, 400);
  }
  const subtask = createSubtask(user.id, todoId, title);
  if (!subtask) return c.json({ error: '父待办不存在' }, 404);
  return c.json({ subtask }, 201);
});

app.patch('/api/subtasks/:id', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => ({}));
  const patch: { title?: string; completed?: boolean } = {};
  if (typeof body.title === 'string') {
    const trimmed = body.title.trim();
    if (!trimmed || trimmed.length > 200) {
      return c.json({ error: '子任务标题需为 1–200 个字符' }, 400);
    }
    patch.title = trimmed;
  }
  if (typeof body.completed === 'boolean') {
    patch.completed = body.completed;
  }
  const subtask = updateSubtask(user.id, id, patch);
  if (!subtask) return c.json({ error: '子任务不存在' }, 404);
  return c.json({ subtask });
});

app.delete('/api/subtasks/:id', (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const ok = deleteSubtask(user.id, id);
  if (!ok) return c.json({ error: '子任务不存在' }, 404);
  return c.json({ ok: true });
});

// Backup export / import (scoped to current user)
app.get('/api/backup/export', (c) => {
  const user = c.get('user');
  const payload = exportBackup(user.id);
  const safeName = encodeURIComponent(user.username);
  c.header(
    'Content-Disposition',
    `attachment; filename="qingtodo-${safeName}-${new Date().toISOString().slice(0, 10)}.json"`
  );
  return c.json(payload);
});

app.post('/api/backup/import', async (c) => {
  const user = c.get('user');
  const body = (await c.req.json().catch(() => null)) as Partial<BackupPayload> | null;
  if (!body || !Array.isArray(body.lists) || !Array.isArray(body.todos)) {
    return c.json({ error: '备份文件格式不正确' }, 400);
  }
  const summary = importBackup(user.id, {
    version: 1,
    exportedAt: body.exportedAt || new Date().toISOString(),
    lists: body.lists,
    todos: body.todos,
  });
  return c.json({ ok: true, ...summary });
});

// Serve built frontend in production
const publicDir = path.resolve(process.cwd(), 'dist/public');
if (fs.existsSync(publicDir)) {
  app.use('/assets/*', async (c, next) => {
    await next();
    c.header('Cache-Control', 'public, max-age=31536000, immutable');
  });

  app.use('/*', serveStatic({ root: './dist/public' }));

  app.get('*', (c) => {
    const indexFile = path.join(publicDir, 'index.html');
    if (fs.existsSync(indexFile)) {
      c.header('Cache-Control', 'no-cache');
      return c.html(fs.readFileSync(indexFile, 'utf-8'));
    }
    return c.text('Frontend build not found', 404);
  });
}

console.log(`[QingTodo] Starting multi-user server on http://0.0.0.0:${config.port}`);
console.log(`[QingTodo] Database: ${config.dbPath}`);
console.log(
  `[QingTodo] Registration: ${config.allowRegistration ? (config.inviteCode ? 'invite-only' : 'open') : 'disabled'}`
);

serve({
  fetch: app.fetch,
  port: config.port,
  hostname: '0.0.0.0',
});

import type { AuthState, Priority, Subtask, TodoItem, TodoList } from './types';

export const TODO_NOTES_LIMIT = 10_000;

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    let msg = `请求失败 (${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data?.error) msg = data.error;
    } catch {
      // ignore json parse failure
    }
    throw new ApiError(msg, res.status);
  }

  return res.json() as Promise<T>;
}

export const api = {
  auth: {
    me: () => request<AuthState>('/api/auth/me'),
    register: (username: string, password: string, inviteCode?: string) =>
      request<AuthState>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ username, password, inviteCode }),
      }),
    login: (username: string, password: string) =>
      request<AuthState>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      }),
    logout: () =>
      request<{ ok: boolean }>('/api/auth/logout', {
        method: 'POST',
      }),
    changePassword: (currentPassword: string, newPassword: string) =>
      request<{ ok: boolean }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      }),
  },

  bootstrap: () => request<{ lists: TodoList[]; todos: TodoItem[] }>('/api/bootstrap'),

  lists: {
    create: (name: string, color: string) =>
      request<{ list: TodoList }>('/api/lists', {
        method: 'POST',
        body: JSON.stringify({ name, color }),
      }),
    update: (id: string, patch: { name?: string; color?: string }) =>
      request<{ list: TodoList }>(`/api/lists/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }),
    delete: (id: string) =>
      request<{ ok: boolean }>(`/api/lists/${id}`, {
        method: 'DELETE',
      }),
  },

  todos: {
    create: (input: {
      title: string;
      notes?: string;
      inMyDay?: boolean;
      dueDate?: string | null;
      priority?: Priority;
      listId?: string | null;
    }) =>
      request<{ todo: TodoItem }>('/api/todos', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    update: (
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
    ) =>
      request<{ todo: TodoItem }>(`/api/todos/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }),
    delete: (id: string) =>
      request<{ ok: boolean }>(`/api/todos/${id}`, {
        method: 'DELETE',
      }),
    clearCompleted: () =>
      request<{ deleted: number }>('/api/todos/completed', {
        method: 'DELETE',
      }),
  },

  subtasks: {
    create: (todoId: string, title: string) =>
      request<{ subtask: Subtask }>(`/api/todos/${todoId}/subtasks`, {
        method: 'POST',
        body: JSON.stringify({ title }),
      }),
    update: (id: string, patch: { title?: string; completed?: boolean }) =>
      request<{ subtask: Subtask }>(`/api/subtasks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }),
    delete: (id: string) =>
      request<{ ok: boolean }>(`/api/subtasks/${id}`, {
        method: 'DELETE',
      }),
  },

  backup: {
    exportUrl: '/api/backup/export',
    import: (payload: unknown) =>
      request<{ ok: boolean; lists: number; todos: number }>('/api/backup/import', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  },
};

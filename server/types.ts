export interface UserRecord {
  id: string;
  username: string;
  passwordHash: string;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  username: string;
  createdAt: string;
}

export interface TodoList {
  id: string;
  name: string;
  color: string;
  sortOrder: number;
  createdAt: string;
}

export interface Subtask {
  id: string;
  todoId: string;
  title: string;
  completed: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface TodoItem {
  id: string;
  title: string;
  notes: string;
  completed: boolean;
  completedAt: string | null;
  inMyDay: boolean;
  dueDate: string | null;
  priority: 0 | 1 | 2 | 3;
  listId: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  subtasks: Subtask[];
}

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  lists: TodoList[];
  todos: TodoItem[];
}

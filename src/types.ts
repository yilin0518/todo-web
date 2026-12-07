export type Priority = 0 | 1 | 2 | 3;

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
  priority: Priority;
  listId: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  subtasks: Subtask[];
}

export type SmartView = 'today' | 'inbox' | 'planned' | 'all' | 'completed';
export type ActiveView = SmartView | `list:${string}`;
export type SortMode = 'default' | 'dueDate' | 'priority' | 'createdAt';
export type ThemeMode = 'system' | 'light' | 'dark';

export interface AuthState {
  authenticated: boolean;
  userId?: string;
  username?: string;
  allowRegistration?: boolean;
  inviteCodeRequired?: boolean;
}

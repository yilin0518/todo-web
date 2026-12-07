import { useState, type FormEvent } from 'react';
import { Check, Eye, EyeOff, KeyRound, Lock, Monitor, Moon, Sun, User } from 'lucide-react';
import { api, ApiError } from '../api';
import type { AuthState, ThemeMode } from '../types';

interface LoginViewProps {
  onSuccess: (auth: AuthState) => void;
  theme: ThemeMode;
  onCycleTheme: () => void;
  allowRegistration?: boolean;
  inviteCodeRequired?: boolean;
}

export function LoginView({
  onSuccess,
  theme,
  onCycleTheme,
  allowRegistration = true,
  inviteCodeRequired = false,
}: LoginViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const switchMode = (next: 'login' | 'register') => {
    setMode(next);
    setError(null);
    setPassword('');
    setConfirmPassword('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setError('请输入用户名和密码');
      return;
    }

    if (mode === 'register') {
      if (trimmedUser.length < 2 || trimmedUser.length > 24) {
        setError('用户名长度需为 2–24 位');
        return;
      }
      if (password.length < 6) {
        setError('密码长度至少需要 6 位');
        return;
      }
      if (password !== confirmPassword) {
        setError('两次输入的密码不一致');
        return;
      }
      if (inviteCodeRequired && !inviteCode.trim()) {
        setError('请输入注册邀请码');
        return;
      }
    }

    setLoading(true);
    setError(null);
    try {
      const auth =
        mode === 'register'
          ? await api.auth.register(trimmedUser, password, inviteCode.trim() || undefined)
          : await api.auth.login(trimmedUser, password);
      onSuccess(auth);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : mode === 'register'
            ? '注册失败，请稍后重试'
            : '登录失败，请稍后重试'
      );
    } finally {
      setLoading(false);
    }
  };

  const ThemeIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor;
  const themeLabel = theme === 'dark' ? '暗黑' : theme === 'light' ? '亮色' : '跟随系统';

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center bg-[#fbfbfc] px-5 py-10 dark:bg-[#0d0e11]">
      <button
        type="button"
        onClick={onCycleTheme}
        title={`当前主题：${themeLabel}（点击切换）`}
        className="fixed right-5 top-5 inline-flex items-center gap-1.5 rounded-full border border-zinc-200/80 bg-white/80 px-3 py-1.5 text-xs font-medium text-zinc-600 backdrop-blur transition hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-800 dark:bg-[#171920]/80 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-zinc-100"
      >
        <ThemeIcon className="h-3.5 w-3.5" />
        <span>{themeLabel}</span>
      </button>

      <div className="w-full max-w-[390px]">
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm shadow-blue-600/20">
            <Check className="h-6 w-6 stroke-[2.75]" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            轻待办
          </h1>
          <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
            {mode === 'register'
              ? '创建你的专属云端待办空间'
              : '登录你的云端待办，随时随地同步'}
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-sm shadow-zinc-900/[0.03] dark:border-zinc-800/90 dark:bg-[#15171e] dark:shadow-none"
        >
          {/* Mode Switcher */}
          {allowRegistration && (
            <div className="mb-5 grid grid-cols-2 rounded-xl bg-zinc-100 p-1 dark:bg-[#1d202a]">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                  mode === 'login'
                    ? 'bg-white text-zinc-900 shadow-xs dark:bg-[#2a2e3d] dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                登录
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                  mode === 'register'
                    ? 'bg-white text-zinc-900 shadow-xs dark:bg-[#2a2e3d] dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                注册新账号
              </button>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label
                htmlFor="auth-username"
                className="mb-1.5 block text-xs font-medium text-zinc-600 dark:text-zinc-400"
              >
                用户名
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  id="auth-username"
                  type="text"
                  autoComplete="username"
                  autoFocus
                  maxLength={24}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50/50 py-2.5 pl-10 pr-3.5 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10 dark:border-zinc-800 dark:bg-[#1b1e27] dark:text-zinc-100 dark:focus:border-blue-500 dark:focus:bg-[#1b1e27]"
                  placeholder={mode === 'register' ? '2–24 位中文、字母或数字' : '输入用户名'}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="mb-1.5 block text-xs font-medium text-zinc-600 dark:text-zinc-400"
              >
                密码
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  maxLength={72}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50/50 py-2.5 pl-10 pr-10 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10 dark:border-zinc-800 dark:bg-[#1b1e27] dark:text-zinc-100 dark:focus:border-blue-500 dark:focus:bg-[#1b1e27]"
                  placeholder={mode === 'register' ? '设置至少 6 位密码' : '输入登录密码'}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-zinc-400 transition hover:text-zinc-600 dark:hover:text-zinc-200"
                  aria-label={showPassword ? '隐藏密码' : '显示密码'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="mb-1.5 block text-xs font-medium text-zinc-600 dark:text-zinc-400"
                >
                  确认密码
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    id="auth-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    maxLength={72}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full rounded-xl border border-zinc-200 bg-zinc-50/50 py-2.5 pl-10 pr-3.5 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10 dark:border-zinc-800 dark:bg-[#1b1e27] dark:text-zinc-100 dark:focus:border-blue-500 dark:focus:bg-[#1b1e27]"
                    placeholder="再次输入密码"
                  />
                </div>
              </div>
            )}

            {mode === 'register' && inviteCodeRequired && (
              <div>
                <label
                  htmlFor="auth-invite-code"
                  className="mb-1.5 block text-xs font-medium text-zinc-600 dark:text-zinc-400"
                >
                  邀请码
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    id="auth-invite-code"
                    type="text"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    className="w-full rounded-xl border border-zinc-200 bg-zinc-50/50 py-2.5 pl-10 pr-3.5 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10 dark:border-zinc-800 dark:bg-[#1b1e27] dark:text-zinc-100 dark:focus:border-blue-500 dark:focus:bg-[#1b1e27]"
                    placeholder="输入管理员提供的邀请码"
                  />
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-600 dark:bg-rose-500/10 dark:text-rose-400">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-1 flex w-full items-center justify-center rounded-xl bg-blue-600 py-2.5 text-sm font-medium text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700 active:scale-[0.99] disabled:opacity-60"
            >
              {loading
                ? mode === 'register'
                  ? '正在创建账号...'
                  : '正在登录...'
                : mode === 'register'
                  ? '创建账号并进入'
                  : '进入我的待办'}
            </button>
          </div>
        </form>

        <p className="mt-5 text-center text-xs text-zinc-400 dark:text-zinc-500">
          每个账号数据独立隔离 · 密码加密存储 · 30 天免重复登录
        </p>
      </div>
    </div>
  );
}

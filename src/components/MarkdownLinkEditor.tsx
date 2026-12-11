import { useState } from 'react';

interface MarkdownLinkEditorProps {
  initialAddress: string;
  onSave: (address: string) => boolean;
  onCancel: () => void;
}

const LINK_PROTOCOLS = ['http:', 'https:', 'mailto:', 'tel:', 'ftp:'];

function resolveLinkAddress(address: string) {
  if (!address) return null;
  try {
    const url = new URL(address, window.location.href);
    return LINK_PROTOCOLS.includes(url.protocol) ? url : null;
  } catch {
    return null;
  }
}

export function MarkdownLinkEditor({ initialAddress, onSave, onCancel }: MarkdownLinkEditorProps) {
  const [address, setAddress] = useState(initialAddress);
  const [error, setError] = useState('');
  const trimmedAddress = address.trim();
  const link = resolveLinkAddress(trimmedAddress);

  return (
    <form
      aria-label="编辑链接"
      className="space-y-2 border-b border-zinc-200/80 bg-zinc-50/70 px-4 py-3 dark:border-zinc-800 dark:bg-[#191c25]/60"
      onSubmit={(event) => {
        event.preventDefault();
        if (!link) setError('请输入有效的链接地址');
        else if (!onSave(trimmedAddress)) setError('链接已变化，请重新点击链接后编辑');
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
        event.preventDefault();
        event.stopPropagation();
        onCancel();
      }}
    >
      <label htmlFor="todo-note-link-address" className="block text-xs font-semibold text-zinc-600 dark:text-zinc-300">
        链接地址
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id="todo-note-link-address"
          type="text"
          inputMode="url"
          autoCapitalize="off"
          spellCheck={false}
          autoFocus
          value={address}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => {
            setAddress(event.target.value);
            setError('');
          }}
          aria-invalid={!!error}
          aria-describedby={error ? 'todo-note-link-error' : undefined}
          placeholder="https://example.com"
          className="w-full min-w-0 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-blue-500/60 sm:w-auto sm:flex-1 dark:border-zinc-700 dark:bg-[#171921]"
        />
        <div className="ml-auto flex items-center gap-2 text-xs font-medium">
          {link && (
            <a href={link.href} target="_blank" rel="noopener noreferrer" className="rounded-md px-2 py-1.5 text-blue-600 hover:bg-blue-500/10 dark:text-blue-400">
              打开链接
            </a>
          )}
          <button type="button" onClick={onCancel} className="rounded-md px-2 py-1.5 text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-300 dark:hover:bg-zinc-800">
            取消
          </button>
          <button type="submit" className="rounded-md bg-blue-600 px-3 py-1.5 text-white hover:bg-blue-700">
            保存
          </button>
        </div>
      </div>
      {error && <p id="todo-note-link-error" role="alert" className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
    </form>
  );
}

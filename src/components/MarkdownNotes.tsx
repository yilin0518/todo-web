import { useState } from 'react';
import {
  Editor,
  defaultValueCtx,
  editorViewCtx,
  editorViewOptionsCtx,
  parserCtx,
  preserveSourceCtx,
  rootCtx,
} from '@milkdown/kit/core';
import { clipboard } from '@milkdown/kit/plugin/clipboard';
import { history } from '@milkdown/kit/plugin/history';
import {
  commonmark,
  linkSchema,
  listItemSchema,
  paragraphSchema,
  remarkCjkFriendlyPlugin,
} from '@milkdown/kit/preset/commonmark';
import { gfm, taskCheckboxPlugin } from '@milkdown/kit/preset/gfm';
import { getMarkRange, type MarkRange } from '@milkdown/kit/prose';
import { closeHistory } from '@milkdown/kit/prose/history';
import { InputRule } from '@milkdown/kit/prose/inputrules';
import { NodeRange, Slice, type Node as ProseNode, type ResolvedPos } from '@milkdown/kit/prose/model';
import { Plugin, PluginKey, Selection, TextSelection } from '@milkdown/kit/prose/state';
import { liftTarget } from '@milkdown/kit/prose/transform';
import type { EditorView } from '@milkdown/kit/prose/view';
import { $inputRule, $prose, getMarkdown, setMarkdown } from '@milkdown/kit/utils';
import { Milkdown, MilkdownProvider, useEditor } from '@milkdown/react';
import '@milkdown/kit/prose/view/style/prosemirror.css';
import { TODO_NOTES_LIMIT } from '../api';
import { MarkdownLinkEditor } from './MarkdownLinkEditor';

interface MarkdownNotesProps {
  initialNotes: string;
  onSave: (notes: string) => void;
}

interface EditingLink {
  document: ProseNode;
  range: MarkRange;
}

function isTaskDeleteKey(event: KeyboardEvent) {
  return (event.key === 'Backspace' || event.key === 'Delete') &&
    !event.isComposing && !event.altKey && !event.ctrlKey && !event.metaKey;
}

function unwrapTaskItem(view: EditorView, checkboxCursor?: ResolvedPos) {
  const { doc, selection } = view.state;
  if (view.composing || (!checkboxCursor && !selection.empty)) return false;

  const cursor = checkboxCursor ?? selection.$from;
  const depth = cursor.depth - 1;
  if (depth < 1 || cursor.parentOffset !== 0 || cursor.index(depth) !== 0 ||
      typeof cursor.node(depth).attrs.checked !== 'boolean') return false;

  // Lift the item's blocks together so neighboring list items keep their structure.
  const range = new NodeRange(doc.resolve(cursor.start(depth)), doc.resolve(cursor.end(depth)), depth);
  const target = liftTarget(range);
  if (target === null) return false;

  const tr = view.state.tr;
  if (checkboxCursor) tr.setSelection(TextSelection.create(doc, cursor.pos));
  view.dispatch(closeHistory(tr).lift(range, target).scrollIntoView());
  return true;
}

const taskSeparatorKey = new PluginKey<number | null>('markdown-task-separator');

// A space immediately after a converted marker is the Markdown separator.
const taskSeparator = $prose(() => new Plugin<number | null>({
  key: taskSeparatorKey,
  state: {
    init: () => null,
    apply(transaction, position) {
      const next = transaction.getMeta(taskSeparatorKey) as number | null | undefined;
      if (next !== undefined) return next;
      return transaction.docChanged || transaction.selectionSet ? null : position;
    },
  },
  props: {
    handleTextInput(view, from, to, text) {
      if (from !== to || from !== taskSeparatorKey.getState(view.state) || !text.startsWith(' ')) return false;
      const transaction = view.state.tr.setMeta(taskSeparatorKey, null);
      if (text.length > 1) transaction.insertText(text.slice(1), from, to);
      view.dispatch(transaction);
      return true;
    },
  },
}));

const markdownTaskInput = $inputRule((ctx) => new InputRule(
  /^(?:(?<marker>[-+*]|\d{1,9}[.)])[ \t]+)?\[(?<box>[ xX])\](?:[ \t]+(?<label>[^\r\n]*))?$/,
  (state, match, from, to) => {
    const start = state.doc.resolve(from);
    const end = state.doc.resolve(to);
    if (start.parent.type !== paragraphSchema.type(ctx) || !start.sameParent(end) ||
        start.parentOffset !== 0 || end.parentOffset !== end.parent.content.size) return null;

    const { marker, box, label } = match.groups!;
    const container = start.node(-1);
    const index = start.index(-1);
    if (!marker && (container.type !== listItemSchema.type(ctx) || index !== 0 || container.attrs.checked != null)) {
      return null;
    }

    if (!marker && !label) {
      const transaction = state.tr.delete(from, to).setNodeAttribute(start.before(-1), 'checked', box !== ' ');
      if (label === undefined) transaction.setMeta(taskSeparatorKey, transaction.selection.from);
      return transaction;
    }

    const list = ctx.get(parserCtx)(marker ? match[0] : `- ${match[0]}`).firstChild;
    const item = list?.firstChild;
    if (!list || !item?.firstChild || (label && item.attrs.checked == null)) return null;

    if (!marker) {
      return state.tr.replaceWith(from, to, item.firstChild.content)
        .setNodeAttribute(start.before(-1), 'checked', item.attrs.checked);
    }

    // The Markdown parser treats a marker with an empty label as a regular list item.
    const task = label ? list : list.type.create(list.attrs,
      item.type.create({ ...item.attrs, checked: box !== ' ' }, item.firstChild.copy())
    );
    if (!container.canReplaceWith(index, index + 1, list.type)) return null;
    const position = start.before();
    const transaction = state.tr.replaceWith(position, start.after(), task);
    transaction.setSelection(Selection.near(transaction.doc.resolve(position + task.nodeSize), -1));
    if (label === undefined) transaction.setMeta(taskSeparatorKey, transaction.selection.from);
    return transaction;
  },
  { inCodeMark: false }
));

const markdownLinkInput = $inputRule((ctx) => new InputRule(
  /(?<![!\\])(?:\[[^\]\r\n]+\]\([^\r\n]*\)|<[^\s<>]+>)$|(?<!\S)(?:https?:\/\/|www\.)[^\s<>`]+([ \t])$/i,
  (state, match, from, to) => {
    const paragraph = ctx.get(parserCtx)(match[0].trimEnd()).firstChild;
    if (!paragraph?.firstChild?.marks.some((mark) => mark.type === linkSchema.type(ctx))) return null;

    const transaction = state.tr.replaceWith(from, to, paragraph.content);
    if (match[1]) transaction.insertText(match[1], from + paragraph.content.size);
    return transaction;
  },
  { inCodeMark: false }
));

function NotesEditor({ initialNotes, onSave }: MarkdownNotesProps) {
  const [source, setSource] = useState<string | null>(null);
  const [editingLink, setEditingLink] = useState<EditingLink | null>(null);
  const { get, loading } = useEditor((root) => Editor.make()
    .config((ctx) => {
      ctx.set(rootCtx, root);
      ctx.set(defaultValueCtx, initialNotes);
      ctx.set(preserveSourceCtx, true);
      ctx.set(editorViewOptionsCtx, {
        editable: () => true,
        handleKeyDown: (view, event) => isTaskDeleteKey(event) && unwrapTaskItem(view),
        handleDOMEvents: {
          beforeinput: (view, event) => {
            const deletion = event.inputType === 'deleteContentBackward' || event.inputType === 'deleteContentForward';
            if (!deletion || event.isComposing || !event.cancelable || !unwrapTaskItem(view)) return false;
            event.preventDefault();
            return true;
          },
        },
        handlePaste: (view, event) => {
          const clipboard = event.clipboardData;
          if (!clipboard?.getData('text/html')) return false;

          const { selection, storedMarks } = view.state;
          const marks = storedMarks ?? selection.$from.marks();
          if (selection.$from.parent.type.spec.code || marks.some((mark) => mark.type.spec.code)) return false;

          // Text copied from a web code snippet often also carries HTML for the raw source.
          const source = clipboard.getData('text/plain');
          const hasTask = /^[ \t]*(?:[-+*]|\d{1,9}[.)])[ \t]+\[[ xX]\][ \t]+\S/m.test(source);
          const hasLink = /\[[^\]\r\n]+\]\([^\r\n]+\)|<[^\s<>]+>/.test(source);
          if (!hasTask && !hasLink) return false;

          const document = ctx.get(parserCtx)(source);
          let hasRenderedMarkdown = false;
          document.descendants((node) => {
            if (node.attrs.checked != null || node.marks.some((mark) => mark.type === linkSchema.type(ctx))) {
              hasRenderedMarkdown = true;
            }
          });
          if (!hasRenderedMarkdown) return false;

          const transaction = view.state.tr.replaceSelection(Slice.maxOpen(document.content));
          view.dispatch(transaction.setMeta('paste', true).setMeta('uiEvent', 'paste').scrollIntoView());
          return true;
        },
        attributes: {
          class: 'markdown-content',
          id: 'todo-notes-editor',
          'aria-labelledby': 'todo-notes-label',
          'aria-multiline': 'true',
          'aria-placeholder': '输入 Markdown…',
          spellcheck: 'false',
        },
      });
    })
    .use(commonmark)
    .use(remarkCjkFriendlyPlugin)
    .use(gfm)
    .use(history)
    .use(clipboard)
    .use(taskCheckboxPlugin)
    .use(taskSeparator)
    .use(markdownTaskInput)
    .use(markdownLinkInput), [initialNotes]);

  const currentNotes = () => source ?? get()?.action(getMarkdown()) ?? initialNotes;

  const toggleSource = () => {
    setEditingLink(null);
    if (source === null) {
      setSource(currentNotes());
      return;
    }

    const editor = get();
    if (!editor) return;
    if (source !== editor.action(getMarkdown())) editor.action(setMarkdown(source));
    setSource(null);
  };

  const saveLinkAddress = (href: string) => {
    const editor = get();
    if (!editor || !editingLink) return false;
    const view = editor.action((ctx) => ctx.get(editorViewCtx));
    if (view.state.doc !== editingLink.document) return false;

    const { from, to, mark } = editingLink.range;
    const replacement = mark.type.create({ ...mark.attrs, href });
    if (!mark.eq(replacement)) {
      view.dispatch(view.state.tr.removeMark(from, to, mark).addMark(from, to, replacement));
      onSave(editor.action(getMarkdown()));
    }
    setEditingLink(null);
    view.focus();
    return true;
  };

  return (
    <div
      className="min-w-0 rounded-xl border border-zinc-200/80 focus-within:border-blue-500/60 dark:border-zinc-800 dark:focus-within:border-blue-500/60"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) onSave(currentNotes());
      }}
      onKeyDown={(event) => {
        const target = event.target;
        if (!isTaskDeleteKey(event.nativeEvent) || !(target instanceof HTMLInputElement) ||
            !target.matches('.milkdown-task-checkbox')) return;

        get()?.action((ctx) => {
          const view = ctx.get(editorViewCtx);
          const position = view.state.doc.resolve(view.posAtDOM(target, 0));
          if (!unwrapTaskItem(view, Selection.near(position, 1).$from)) return;
          event.preventDefault();
          view.focus();
        });
      }}
      onClick={(event) => {
        const target = event.target;
        if (target instanceof HTMLInputElement && target.matches('.milkdown-task-checkbox')) {
          setEditingLink(null);
          onSave(currentNotes());
          return;
        }
        if (!(target instanceof Element) || event.detail > 1) return;
        const link = target.closest<HTMLAnchorElement>('.markdown-content a[href]');
        if (!link) return;

        event.preventDefault();
        if (event.ctrlKey || event.metaKey) {
          if (link.getAttribute('href')) window.open(link.href, '_blank', 'noopener,noreferrer');
          return;
        }
        const editor = get();
        if (!editor) return;
        editor.action((ctx) => {
          const view = ctx.get(editorViewCtx);
          const position = view.posAtDOM(link, 0);
          const range = getMarkRange(view.state.doc.resolve(position), linkSchema.type(ctx));
          if (range) setEditingLink({ range, document: view.state.doc });
        });
      }}
    >
      <div className="flex items-center justify-between rounded-t-xl border-b border-zinc-200/80 bg-zinc-50 px-4 py-2 text-sm font-medium dark:border-zinc-800 dark:bg-[#191c25]">
        <span id="todo-notes-label">备注</span>
        <button
          type="button"
          onClick={toggleSource}
          disabled={source !== null && loading}
          className="rounded-md px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-200/70 disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          {source === null ? 'Markdown 源码' : '返回编辑'}
        </button>
      </div>

      {editingLink && (
        <MarkdownLinkEditor
          key={editingLink.range.from}
          initialAddress={editingLink.range.mark.attrs.href}
          onSave={saveLinkAddress}
          onCancel={() => {
            setEditingLink(null);
            get()?.action((ctx) => ctx.get(editorViewCtx).focus());
          }}
        />
      )}
      <div hidden={source !== null} onFocus={() => setEditingLink(null)}>
        {loading && <p className="px-4 py-3 text-sm text-zinc-500 dark:text-zinc-400">加载备注…</p>}
        <Milkdown />
      </div>
      {source !== null && (
        <textarea
          aria-label="Markdown 源码"
          autoFocus
          value={source}
          onChange={(e) => setSource(e.target.value)}
          maxLength={TODO_NOTES_LIMIT}
          spellCheck={false}
          placeholder="输入 Markdown…"
          className="block min-h-52 w-full resize-y bg-transparent px-4 py-3 font-mono text-sm leading-6 outline-none placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
        />
      )}
    </div>
  );
}

export default function MarkdownNotes(props: MarkdownNotesProps) {
  return (
    <MilkdownProvider>
      <NotesEditor {...props} />
    </MilkdownProvider>
  );
}

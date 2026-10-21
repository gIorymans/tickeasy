"use client";

import { useEffect } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { sanitizeDescription } from "@/lib/organization/event-draft";
import { useCreatorCopy } from "./creator-copy";
import { cn } from "@/lib/cn";

/** Tiptap owns selection, formatting, paste and history; persisted HTML stays allowlisted. */
export function RichTextEditor({ value, onChange, lang, id, label }: {
  value: string; onChange: (value: string) => void; lang: string; id: string; label: string;
}) {
  const t = useCreatorCopy();
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [StarterKit.configure({ heading: { levels: [2, 3] }, link: false, code: false, codeBlock: false, blockquote: false, horizontalRule: false, strike: false, underline: false, trailingNode: false })],
    content: value,
    editorProps: { attributes: { id, role: "textbox", "aria-multiline": "true", "aria-labelledby": `${id}-label`, "aria-describedby": `${id}-hint`, lang,
      class: "min-h-[192px] px-md py-md text-body-md text-ink break-words outline-none focus-visible:ring-2 focus-visible:ring-info focus-visible:ring-offset-2 [&_h2]:text-headline-md [&_h3]:text-headline-sm [&_li]:ml-xl [&_ol]:list-decimal [&_p]:mb-sm [&_ul]:list-disc",
    } },
    onUpdate: ({ editor: current }) => onChange(sanitizeDescription(current.getHTML())),
  });
  const state = useEditorState({ editor, selector: ({ editor: current }) => ({ bold: current?.isActive("bold"), italic: current?.isActive("italic"), heading: current?.isActive("heading"), list: current?.isActive("bulletList") }) });
  useEffect(() => {
    if (editor && !editor.isFocused && sanitizeDescription(editor.getHTML()) !== value) editor.commands.setContent(value, { emitUpdate: false });
  }, [editor, value]);
  const actions = [
    { label: t.bold, active: state?.bold, run: () => editor?.chain().focus().toggleBold().run() },
    { label: t.italic, active: state?.italic, run: () => editor?.chain().focus().toggleItalic().run() },
    { label: t.heading, active: state?.heading, run: () => editor?.chain().focus().toggleHeading({ level: 3 }).run() },
    { label: t.list, active: state?.list, run: () => editor?.chain().focus().toggleBulletList().run() },
    { label: t.paragraph, active: false, run: () => editor?.chain().focus().setParagraph().run() },
    { label: t.undo, run: () => editor?.chain().focus().undo().run() },
    { label: t.redo, run: () => editor?.chain().focus().redo().run() },
  ];
  return <div className="flex min-w-0 flex-col gap-sm">
    <span id={`${id}-label`} className="text-label-md text-ink">{label}</span>
    <div className="rounded-sm border border-border-strong bg-surface">
      <div role="group" aria-label={label} className="flex flex-wrap gap-xs border-b border-border px-sm">
        {actions.map((action) => <button key={action.label} type="button" disabled={!editor} aria-pressed={action.active} className={cn("min-h-tap-min px-sm text-label-md hover:bg-neutral disabled:text-ink-subtle", action.active && "bg-ink text-on-ink hover:bg-ink")} onMouseDown={(event) => event.preventDefault()} onClick={action.run}>{action.label}</button>)}
      </div>
      <EditorContent editor={editor} />
    </div>
    <p id={`${id}-hint`} className="text-body-sm text-ink-subtle">{t.editorHint}</p>
  </div>;
}

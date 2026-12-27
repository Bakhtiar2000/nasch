"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Heading2,
  Heading3,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Minus,
  Palette,
  Pilcrow,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Underline,
  Undo2,
  Unlink,
} from "lucide-react";
import {
  charCount,
  COLOR_HEX,
  docFromText,
  docToEditorHtml,
  linkOk,
  TEXT_COLORS,
  type RichDoc,
  type TextColor,
} from "@/lib/rich-text";
import { domToDoc, htmlToDoc } from "@/lib/rich-text-dom";
import { siteConfig } from "@/site.config";
import { cn } from "@/lib/utils";

const COLOR_LABEL: Record<TextColor, string> = {
  burgundy: "Burgundy",
  caramel: "Caramel",
  gold: "Gold",
  sage: "Sage",
};

type Block = "p" | "h2" | "h3" | "blockquote";
interface Active {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  ul: boolean;
  ol: boolean;
  block: Block;
  align: "left" | "center" | "right";
  link: boolean;
}
const NONE: Active = {
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  ul: false,
  ol: false,
  block: "p",
  align: "left",
  link: false,
};

// The browser's editing commands do the typing; what they produce is always
// read back through `domToDoc`, so only the stored format survives.
const run = (cmd: string, value?: string) =>
  document.execCommand(cmd, false, value);

/** A toolbar button. It keeps the text selection (mouse down does not steal focus). */
function Tool({
  title,
  pressed,
  onClick,
  children,
}: {
  title: string;
  pressed?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={pressed}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "inline-flex size-8 items-center justify-center rounded-md text-cocoa transition-[background-color,transform] duration-200 ease-soft hover:bg-biscuit/40 active:scale-90 focus-visible:outline-2 focus-visible:outline-burgundy",
        pressed && "bg-cocoa text-ivory hover:bg-cocoa/90",
      )}
    >
      {children}
    </button>
  );
}

/**
 * The console's rich-text editor (D-76): headings, paragraphs, bold, italic,
 * underline, strike-through, brand colours, links, bullet and numbered
 * lists, quotes, alignment and dividers, with undo. Pasted text keeps only
 * what the format knows. Uncontrolled: give it a new `key` to load another
 * document.
 */
export function RichEditor({
  label,
  value,
  onChange,
  maxChars,
  placeholder = "Start writing…",
  hint,
  minRows = 6,
}: {
  label: string;
  value: RichDoc;
  onChange: (doc: RichDoc) => void;
  maxChars: number;
  placeholder?: string;
  hint?: string;
  minRows?: number;
}) {
  const id = useId();
  const surface = useRef<HTMLDivElement>(null);
  const saved = useRef<Range | null>(null);
  const [active, setActive] = useState<Active>(NONE);
  const [count, setCount] = useState(() => charCount(value));
  const [empty, setEmpty] = useState(
    () => charCount(value) === 0 && !value.length,
  );
  const [panel, setPanel] = useState<"link" | "color" | null>(null);
  const [href, setHref] = useState("");
  const [linkProblem, setLinkProblem] = useState<string | null>(null);

  // Load the document once; afterwards the surface is the source of truth.
  const initial = useRef(value);
  useEffect(() => {
    const el = surface.current;
    if (!el) return;
    el.innerHTML = docToEditorHtml(initial.current);
  }, []);

  const read = useCallback(() => {
    const el = surface.current;
    if (!el) return;
    const doc = domToDoc(el);
    setCount(charCount(doc));
    setEmpty(!doc.length);
    onChange(doc);
  }, [onChange]);

  const inSurface = (n: Node | null) =>
    !!n && !!surface.current && surface.current.contains(n);

  const refresh = useCallback(() => {
    const sel = document.getSelection();
    if (!sel || !inSurface(sel.anchorNode)) return;
    const block = String(document.queryCommandValue("formatBlock") || "p")
      .toLowerCase()
      .replace(/[<>]/g, "");
    let node: Node | null = sel.anchorNode;
    let link = false;
    let align: Active["align"] = "left";
    while (node && node !== surface.current) {
      if (node instanceof HTMLElement) {
        if (node.tagName === "A") link = true;
        const a = node.style.textAlign;
        if (align === "left" && (a === "center" || a === "right")) align = a;
      }
      node = node.parentNode;
    }
    setActive({
      bold: document.queryCommandState("bold"),
      italic: document.queryCommandState("italic"),
      underline: document.queryCommandState("underline"),
      strike: document.queryCommandState("strikeThrough"),
      ul: document.queryCommandState("insertUnorderedList"),
      ol: document.queryCommandState("insertOrderedList"),
      block: (["h2", "h3", "blockquote"].includes(block)
        ? block
        : "p") as Block,
      align,
      link,
    });
  }, []);

  useEffect(() => {
    document.addEventListener("selectionchange", refresh);
    return () => document.removeEventListener("selectionchange", refresh);
  }, [refresh]);

  const focus = () => {
    surface.current?.focus();
    const sel = document.getSelection();
    if (saved.current && sel) {
      sel.removeAllRanges();
      sel.addRange(saved.current);
    }
  };
  const keepSelection = () => {
    const sel = document.getSelection();
    if (sel?.rangeCount && inSurface(sel.anchorNode))
      saved.current = sel.getRangeAt(0).cloneRange();
  };

  const apply = (fn: () => void) => {
    focus();
    run("styleWithCSS", "false");
    run("defaultParagraphSeparator", "p");
    fn();
    read();
    refresh();
  };

  const block = (tag: Block) =>
    apply(() =>
      run("formatBlock", active.block === tag && tag !== "p" ? "p" : tag),
    );

  const openLink = () => {
    keepSelection();
    const sel = document.getSelection();
    let node: Node | null = sel?.anchorNode ?? null;
    while (
      node &&
      node !== surface.current &&
      !(node instanceof HTMLAnchorElement)
    )
      node = node.parentNode;
    setHref(
      node instanceof HTMLAnchorElement
        ? (node.getAttribute("href") ?? "")
        : "",
    );
    setLinkProblem(null);
    setPanel("link");
  };
  const applyLink = () => {
    const h = href.trim();
    if (!linkOk(h)) {
      setLinkProblem("Use a path like /shop or an https:// address");
      return;
    }
    apply(() => {
      const sel = document.getSelection();
      if (sel && sel.isCollapsed) {
        // No words chosen: the address itself becomes the link text.
        run(
          "insertHTML",
          `<a href="${h.replace(/"/g, "&quot;")}">${h.replace(/[<>&]/g, "")}</a>`,
        );
      } else run("createLink", h);
    });
    setPanel(null);
  };

  const color = (c: TextColor | null) => {
    apply(() =>
      run("foreColor", c ? COLOR_HEX[c] : siteConfig.brand.colors.cocoa),
    );
    setPanel(null);
  };

  const onPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const html = e.clipboardData.getData("text/html");
    const text = e.clipboardData.getData("text/plain");
    apply(() => {
      if (html) run("insertHTML", docToEditorHtml(htmlToDoc(html)));
      else if (text.includes("\n\n"))
        run("insertHTML", docToEditorHtml(docFromText(text)));
      else run("insertText", text);
    });
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "k") {
      e.preventDefault();
      openLink();
    }
    if (e.key === "Escape" && panel) setPanel(null);
  };

  const over = count > maxChars;
  const sep = <span aria-hidden className="mx-1 h-5 w-px bg-biscuit" />;
  const i = "size-4";

  return (
    <div className="space-y-1.5">
      <span id={`${id}-label`} className="block text-sm font-medium">
        {label}
      </span>
      <div
        className={cn(
          "overflow-hidden rounded-xl border bg-ivory shadow-soft transition-[border-color,box-shadow] focus-within:border-cocoa/50 focus-within:shadow-lift",
          over ? "border-burgundy" : "border-biscuit",
        )}
      >
        <div
          role="toolbar"
          aria-label={`${label}: formatting`}
          className="sticky top-0 z-10 flex flex-wrap items-center gap-0.5 border-b border-biscuit/70 bg-cream/80 px-2 py-1.5 backdrop-blur"
        >
          <Tool
            title="Paragraph"
            pressed={active.block === "p" && !active.ul && !active.ol}
            onClick={() => block("p")}
          >
            <Pilcrow className={i} />
          </Tool>
          <Tool
            title="Heading"
            pressed={active.block === "h2"}
            onClick={() => block("h2")}
          >
            <Heading2 className={i} />
          </Tool>
          <Tool
            title="Subheading"
            pressed={active.block === "h3"}
            onClick={() => block("h3")}
          >
            <Heading3 className={i} />
          </Tool>
          <Tool
            title="Quote"
            pressed={active.block === "blockquote"}
            onClick={() => block("blockquote")}
          >
            <Quote className={i} />
          </Tool>
          {sep}
          <Tool
            title="Bold (Ctrl+B)"
            pressed={active.bold}
            onClick={() => apply(() => run("bold"))}
          >
            <Bold className={i} />
          </Tool>
          <Tool
            title="Italic (Ctrl+I)"
            pressed={active.italic}
            onClick={() => apply(() => run("italic"))}
          >
            <Italic className={i} />
          </Tool>
          <Tool
            title="Underline (Ctrl+U)"
            pressed={active.underline}
            onClick={() => apply(() => run("underline"))}
          >
            <Underline className={i} />
          </Tool>
          <Tool
            title="Strike through"
            pressed={active.strike}
            onClick={() => apply(() => run("strikeThrough"))}
          >
            <Strikethrough className={i} />
          </Tool>
          <Tool
            title="Text colour"
            pressed={panel === "color"}
            onClick={() => {
              keepSelection();
              setPanel(panel === "color" ? null : "color");
            }}
          >
            <Palette className={i} />
          </Tool>
          {sep}
          <Tool
            title="Bulleted list"
            pressed={active.ul}
            onClick={() => apply(() => run("insertUnorderedList"))}
          >
            <List className={i} />
          </Tool>
          <Tool
            title="Numbered list"
            pressed={active.ol}
            onClick={() => apply(() => run("insertOrderedList"))}
          >
            <ListOrdered className={i} />
          </Tool>
          {sep}
          <Tool
            title="Align left"
            pressed={active.align === "left"}
            onClick={() => apply(() => run("justifyLeft"))}
          >
            <AlignLeft className={i} />
          </Tool>
          <Tool
            title="Centre"
            pressed={active.align === "center"}
            onClick={() => apply(() => run("justifyCenter"))}
          >
            <AlignCenter className={i} />
          </Tool>
          <Tool
            title="Align right"
            pressed={active.align === "right"}
            onClick={() => apply(() => run("justifyRight"))}
          >
            <AlignRight className={i} />
          </Tool>
          {sep}
          <Tool title="Link (Ctrl+K)" pressed={active.link} onClick={openLink}>
            <LinkIcon className={i} />
          </Tool>
          {active.link ? (
            <Tool
              title="Remove link"
              onClick={() => apply(() => run("unlink"))}
            >
              <Unlink className={i} />
            </Tool>
          ) : null}
          <Tool
            title="Divider"
            onClick={() => apply(() => run("insertHorizontalRule"))}
          >
            <Minus className={i} />
          </Tool>
          <Tool
            title="Clear formatting"
            onClick={() =>
              apply(() => {
                run("removeFormat");
                run("unlink");
                run("formatBlock", "p");
              })
            }
          >
            <RemoveFormatting className={i} />
          </Tool>
          {sep}
          <Tool title="Undo (Ctrl+Z)" onClick={() => apply(() => run("undo"))}>
            <Undo2 className={i} />
          </Tool>
          <Tool title="Redo (Ctrl+Y)" onClick={() => apply(() => run("redo"))}>
            <Redo2 className={i} />
          </Tool>
        </div>

        {panel === "color" ? (
          <div className="flex animate-pop-in flex-wrap items-center gap-2 border-b border-biscuit/70 px-3 py-2 text-sm">
            <span className="text-cocoa/80">Colour:</span>
            {TEXT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => color(c)}
                className="inline-flex items-center gap-1.5 rounded-full border border-biscuit px-2.5 py-1 transition-transform hover:-translate-y-px active:scale-95"
              >
                <span
                  aria-hidden
                  className="size-3 rounded-full"
                  style={{ background: COLOR_HEX[c] }}
                />
                {COLOR_LABEL[c]}
              </button>
            ))}
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => color(null)}
              className="rounded-full border border-biscuit px-2.5 py-1 transition-transform hover:-translate-y-px active:scale-95"
            >
              Default
            </button>
          </div>
        ) : null}

        {panel === "link" ? (
          <div className="flex animate-pop-in flex-wrap items-center gap-2 border-b border-biscuit/70 px-3 py-2 text-sm">
            <label htmlFor={`${id}-href`} className="text-cocoa/80">
              Link to
            </label>
            <input
              id={`${id}-href`}
              autoFocus
              value={href}
              placeholder="/shop or https://…"
              onChange={(e) => setHref(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  applyLink();
                }
                if (e.key === "Escape") setPanel(null);
              }}
              className="h-8 min-w-56 flex-1 rounded-md border border-biscuit bg-ivory px-2 focus-visible:outline-2 focus-visible:outline-burgundy"
            />
            <button
              type="button"
              onClick={applyLink}
              className="h-8 rounded-full bg-cocoa px-3 font-medium text-ivory transition-transform active:scale-95"
            >
              Apply
            </button>
            <button
              type="button"
              onClick={() => setPanel(null)}
              className="h-8 px-2 text-cocoa/80"
            >
              Cancel
            </button>
            {linkProblem ? (
              <p role="alert" className="w-full text-burgundy">
                {linkProblem}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="relative">
          {empty ? (
            <span
              aria-hidden
              className="pointer-events-none absolute left-4 top-3 text-cocoa/45"
            >
              {placeholder}
            </span>
          ) : null}
          <div
            ref={surface}
            role="textbox"
            aria-multiline="true"
            aria-labelledby={`${id}-label`}
            aria-describedby={hint ? `${id}-hint` : undefined}
            contentEditable
            suppressContentEditableWarning
            spellCheck
            onInput={read}
            onBlur={() => {
              keepSelection();
              read();
            }}
            onKeyUp={refresh}
            onMouseUp={refresh}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
            onDrop={(e) => {
              e.preventDefault();
              const text = e.dataTransfer.getData("text/plain");
              if (text) apply(() => run("insertText", text));
            }}
            style={{ minHeight: `${minRows * 1.75}rem` }}
            className="rich-editor max-h-[32rem] overflow-y-auto px-4 py-3 text-base leading-relaxed text-cocoa outline-none"
          />
        </div>
      </div>
      <div className="flex justify-between gap-3 text-xs">
        <span id={`${id}-hint`} className="text-cocoa/70">
          {hint}
        </span>
        <span
          className={cn(
            "tabular-nums",
            over ? "font-medium text-burgundy" : "text-cocoa/60",
          )}
        >
          {count.toLocaleString("en")} / {maxChars.toLocaleString("en")}
        </span>
      </div>
    </div>
  );
}

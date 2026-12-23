"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MAX_MENU_ITEMS, menuProblem, move } from "@/lib/admin/content";
import { apiMessage } from "@/lib/store/base-api";
import {
  useMenuQuery,
  useSaveMenuMutation,
  type MenuItem,
  type MenuName,
} from "@/lib/store/content-api";

const MENUS: { name: MenuName; title: string; where: string }[] = [
  {
    name: "header",
    title: "Header",
    where: "After the categories in the strip under the logo.",
  },
  {
    name: "footer",
    title: "Footer",
    where: "After the journal and the pages marked “show in footer”.",
  },
];

/** Header and footer links (D-58); each menu is saved whole. */
export function MenusDesk() {
  return (
    <div className="space-y-10">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-semibold">Menus</h1>
        <p className="text-sm text-cocoa/70">
          Categories always lead the header. Use a path on this site, such as
          /collection/eid, or an https:// address. Leave out the language: each
          shopper gets their own.
        </p>
      </div>
      {MENUS.map((m) => (
        <MenuSection key={m.name} {...m} />
      ))}
    </div>
  );
}

function MenuSection({ name, title, where }: (typeof MENUS)[number]) {
  const q = useMenuQuery(name);
  // Kept here: a save refetches the menu and remounts the editor.
  const [msg, setMsg] = useState<Msg>(null);
  return (
    <section aria-labelledby={`menu-${name}`} className="space-y-3">
      <h2 id={`menu-${name}`} className="text-xl font-semibold">
        {title}
      </h2>
      <p className="text-sm text-cocoa/70">{where}</p>
      {q.isLoading ? (
        <p>Loading…</p>
      ) : q.isError || !q.data ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(q.error, "Could not load the menu")}
        </p>
      ) : (
        <MenuEditor
          key={JSON.stringify(q.data)}
          name={name}
          title={title}
          initial={q.data}
          msg={msg}
          setMsg={setMsg}
        />
      )}
    </section>
  );
}

type Msg = { ok: boolean; text: string } | null;

const EMPTY: MenuItem = { labelBn: "", labelEn: "", href: "" };

function MenuEditor({
  name,
  title,
  initial,
  msg,
  setMsg,
}: {
  name: MenuName;
  title: string;
  initial: MenuItem[];
  msg: Msg;
  setMsg: (m: Msg) => void;
}) {
  const [list, setList] = useState(initial);
  const [save, saving] = useSaveMenuMutation();
  const changed = JSON.stringify(list) !== JSON.stringify(initial);
  const set = (i: number, patch: Partial<MenuItem>) =>
    setList(list.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    <div className="space-y-3">
      {list.length ? (
        <ol className="divide-y divide-biscuit rounded-lg border border-biscuit">
          {list.map((item, i) => {
            const n = `${title} link ${i + 1}`;
            return (
              <li
                key={i}
                aria-label={n}
                className="grid gap-2 px-3 py-3 text-sm md:grid-cols-[1fr_1fr_1.4fr_auto]"
              >
                <Input
                  aria-label={`${n}: Bengali label`}
                  placeholder="বাংলা লেবেল"
                  lang="bn"
                  maxLength={40}
                  value={item.labelBn}
                  onChange={(e) => set(i, { labelBn: e.target.value })}
                />
                <Input
                  aria-label={`${n}: English label`}
                  placeholder="English label"
                  maxLength={40}
                  value={item.labelEn}
                  onChange={(e) => set(i, { labelEn: e.target.value })}
                />
                <Input
                  aria-label={`${n}: address`}
                  placeholder="/collection/eid"
                  maxLength={500}
                  value={item.href}
                  onChange={(e) => set(i, { href: e.target.value })}
                />
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Move ${n} up`}
                    disabled={i === 0}
                    onClick={() => setList(move(list, i, -1))}
                  >
                    ↑
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Move ${n} down`}
                    disabled={i === list.length - 1}
                    onClick={() => setList(move(list, i, 1))}
                  >
                    ↓
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Remove ${n}`}
                    onClick={() => setList(list.filter((_, j) => j !== i))}
                  >
                    Remove
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="text-sm text-cocoa/80">No links yet.</p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={list.length >= MAX_MENU_ITEMS}
          onClick={() => setList([...list, EMPTY])}
        >
          Add a {title.toLowerCase()} link
        </Button>
        <Button
          type="button"
          disabled={!changed || saving.isLoading}
          onClick={async () => {
            setMsg(null);
            const problem = menuProblem(list);
            if (problem) return setMsg({ ok: false, text: problem });
            try {
              await save({
                menu: name,
                items: list.map((x) => ({
                  labelBn: x.labelBn.trim(),
                  labelEn: x.labelEn.trim(),
                  href: x.href.trim(),
                })),
              }).unwrap();
              setMsg({ ok: true, text: `${title} menu saved` });
            } catch (e) {
              setMsg({ ok: false, text: apiMessage(e, "Could not save") });
            }
          }}
        >
          Save {title.toLowerCase()} menu
        </Button>
        {changed ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => setList(initial)}
          >
            Undo changes
          </Button>
        ) : null}
        {msg ? (
          <p
            role={msg.ok ? "status" : "alert"}
            className={msg.ok ? "text-sm" : "text-sm text-burgundy"}
          >
            {msg.text}
          </p>
        ) : null}
      </div>
    </div>
  );
}

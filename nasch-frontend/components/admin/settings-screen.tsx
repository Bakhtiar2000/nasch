"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { groupSettings, parseSetting } from "@/lib/admin/settings-form";
import { apiMessage } from "@/lib/store/base-api";
import {
  useAdminSettingsQuery,
  useSaveSettingsMutation,
  type AdminSetting,
} from "@/lib/store/settings-api";

/**
 * Every operational setting, straight from the registry: labels, bounds and
 * defaults come from the server, so a new setting appears here by itself.
 */
export function SettingsScreen() {
  const { data, isLoading, isError, error } = useAdminSettingsQuery();
  return (
    <div className="space-y-8">
      <h1 className="font-display text-3xl font-semibold">Settings</h1>
      {isLoading ? <p role="status">Loading…</p> : null}
      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load settings")}
        </p>
      ) : null}
      {data
        ? groupSettings(data).map((g) => (
            <section key={g.title} aria-labelledby={`s-${g.title}`}>
              <h2
                id={`s-${g.title}`}
                className="mb-2 font-display text-xl font-semibold"
              >
                {g.title}
              </h2>
              <ul className="divide-y divide-biscuit rounded-lg border border-biscuit bg-ivory">
                {g.items.map((s) => (
                  <SettingRow key={s.key} setting={s} />
                ))}
              </ul>
            </section>
          ))
        : null}
    </div>
  );
}

function SettingRow({ setting: s }: { setting: AdminSetting }) {
  const [save, state] = useSaveSettingsMutation();
  const [draft, setDraft] = useState(String(s.value));
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const id = `setting-${s.key}`;

  const send = async (value: string | boolean | null) => {
    setProblem(null);
    setSaved(false);
    let body: Record<string, string | number | boolean | null>;
    if (value === null) body = { [s.key]: null };
    else {
      const parsed = parseSetting(s, value);
      if ("problem" in parsed) {
        setProblem(parsed.problem);
        return;
      }
      body = { [s.key]: parsed.value };
    }
    try {
      const after = await save(body).unwrap();
      const now = after.find((x) => x.key === s.key);
      if (now) setDraft(String(now.value));
      setSaved(true);
    } catch (e) {
      setProblem(apiMessage(e, "Could not save"));
    }
  };

  return (
    <li className="grid gap-2 p-4 md:grid-cols-[1fr_auto] md:items-center">
      <div>
        <label htmlFor={id} className="font-medium">
          {s.label}
        </label>
        <p className="text-sm text-cocoa/70">{s.description}</p>
        <p className="mt-1 flex flex-wrap gap-2 text-xs text-cocoa/70">
          {s.source === "default" ? <Badge>Default</Badge> : null}
          {s.isPublic ? <Badge>Shown to shoppers</Badge> : null}
          {!s.enabledOnServer ? (
            <Badge>Switched off for this deployment</Badge>
          ) : null}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {s.type === "boolean" ? (
          <label className="flex items-center gap-2 text-sm">
            <input
              id={id}
              type="checkbox"
              checked={s.value === true}
              disabled={state.isLoading}
              onChange={(e) => void send(e.target.checked)}
            />
            {s.value === true ? "On" : "Off"}
          </label>
        ) : (
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void send(draft);
            }}
          >
            <Input
              id={id}
              className="w-32"
              inputMode={s.type === "number" ? "decimal" : undefined}
              value={draft}
              aria-invalid={!!problem}
              aria-describedby={problem ? `${id}-error` : undefined}
              onChange={(e) => setDraft(e.target.value)}
            />
            {s.unit ? <span className="text-sm">{s.unit}</span> : null}
            <Button
              type="submit"
              size="sm"
              disabled={state.isLoading || draft === String(s.value)}
            >
              Save
            </Button>
          </form>
        )}
        {s.source === "saved" ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={state.isLoading}
            onClick={() => void send(null)}
          >
            Reset to {String(s.defaultValue)}
          </Button>
        ) : null}
        {saved ? (
          <span role="status" className="text-sm text-sage">
            Saved
          </span>
        ) : null}
        {problem ? (
          <p
            id={`${id}-error`}
            role="alert"
            className="w-full text-sm text-burgundy"
          >
            {problem}
          </p>
        ) : null}
      </div>
    </li>
  );
}

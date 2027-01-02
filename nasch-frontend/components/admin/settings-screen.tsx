"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loading } from "@/components/ui/loading";
import { Tabs } from "@/components/ui/tabs";
import {
  buildSave,
  defaultText,
  draftOf,
  groupSettings,
  isChanged,
  matchesSearch,
  type SettingDraft,
} from "@/lib/admin/settings-form";
import { apiMessage } from "@/lib/store/base-api";
import {
  useAdminSettingsQuery,
  useSaveSettingsMutation,
  type AdminSetting,
} from "@/lib/store/settings-api";
import { useLeaveGuard } from "@/lib/use-leave-guard";

/**
 * Every operational setting, straight from the registry: labels, bounds and
 * defaults come from the server, so a new setting appears here by itself.
 * One tab per section (`?tab=social` opens that one), or a search across all.
 *
 * Every change is a draft until "Save changes" (D-109): switches and text
 * alike, in any tab, saved together in one request. Tabs with unsaved
 * changes are marked, and leaving the page with any asks first.
 */
export function SettingsScreen() {
  const { data, isLoading, isError, error } = useAdminSettingsQuery();
  const [save, saving] = useSaveSettingsMutation();
  const [drafts, setDrafts] = useState<Record<string, SettingDraft>>({});
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const settings = data ?? [];
  const changed = settings.filter((s) => isChanged(s, drafts[s.key]));
  useLeaveGuard(changed.length > 0);

  const setDraft = (s: AdminSetting, v: SettingDraft) => {
    setDrafts((d) => ({ ...d, [s.key]: v }));
    if (problems[s.key])
      setProblems((p) => {
        const rest = { ...p };
        delete rest[s.key];
        return rest;
      });
  };
  const discard = () => {
    setDrafts({});
    setProblems({});
    setFailure(null);
  };
  const saveAll = async () => {
    setFailure(null);
    const plan = buildSave(settings, drafts);
    if ("problems" in plan) {
      setProblems(plan.problems);
      const n = Object.keys(plan.problems).length;
      setFailure(
        `${n === 1 ? "One setting needs" : `${n} settings need`} fixing before anything is saved.`,
      );
      return;
    }
    try {
      await save(plan.values).unwrap();
      setDrafts({});
      setProblems({});
    } catch {
      // The notice says why (D-110).
    }
  };

  const row = (s: AdminSetting) => (
    <SettingRow
      key={s.key}
      setting={s}
      draft={drafts[s.key] ?? draftOf(s)}
      changed={isChanged(s, drafts[s.key])}
      problem={problems[s.key]}
      disabled={saving.isLoading}
      onChange={(v) => setDraft(s, v)}
    />
  );
  const groups = groupSettings(settings);
  const found = query.trim()
    ? groups
        .map((g) => ({
          ...g,
          items: g.items.filter((s) => matchesSearch(s, query)),
        }))
        .filter((g) => g.items.length > 0)
    : null;

  return (
    <div className="space-y-6 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">Settings</h1>
        {data ? (
          <Input
            type="search"
            aria-label="Find a setting"
            placeholder="Find a setting"
            className="w-64"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        ) : null}
      </div>
      {isLoading ? <Loading /> : null}
      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load settings")}
        </p>
      ) : null}

      {found ? (
        found.length === 0 ? (
          <p className="text-cocoa/80">No setting matches “{query.trim()}”.</p>
        ) : (
          <div className="space-y-6">
            {found.map((g) => (
              <section key={g.key} aria-labelledby={`found-${g.key}`}>
                <h2
                  id={`found-${g.key}`}
                  className="mb-2 font-display text-lg font-semibold"
                >
                  {g.title}
                </h2>
                <ul className="divide-y divide-biscuit rounded-lg border border-biscuit bg-ivory">
                  {g.items.map(row)}
                </ul>
              </section>
            ))}
          </div>
        )
      ) : data ? (
        <Tabs
          label="Settings sections"
          tabs={groups.map((g) => {
            const n = g.items.filter((s) => isChanged(s, drafts[s.key])).length;
            return {
              id: g.key,
              label: (
                <span className="inline-flex items-center gap-1.5">
                  {g.title}
                  {n ? (
                    <span
                      aria-label={`${n} unsaved`}
                      className="size-2 rounded-full bg-caramel"
                    />
                  ) : null}
                </span>
              ),
              content: (
                <ul className="divide-y divide-biscuit rounded-lg border border-biscuit bg-ivory">
                  {g.items.map(row)}
                </ul>
              ),
            };
          })}
        />
      ) : null}

      {changed.length > 0 || failure ? (
        <div
          role="region"
          aria-label="Unsaved changes"
          className="sticky bottom-4 z-30 flex flex-wrap items-center gap-3 rounded-lg border border-caramel bg-ivory p-3 shadow-lift"
        >
          <p className="flex-1 text-sm" role="status">
            {failure ? (
              <span className="text-burgundy">{failure}</span>
            ) : (
              `${changed.length === 1 ? "1 unsaved change" : `${changed.length} unsaved changes`}: ${changed
                .map((s) => s.label)
                .join(", ")}`
            )}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={saving.isLoading}
            onClick={discard}
          >
            Discard
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={saving.isLoading || changed.length === 0}
            onClick={() => void saveAll()}
            loading={saving.isLoading}
          >
            {"Save changes"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** Wide enough to read what the setting holds: an address needs room, a number does not. */
const inputWidth = (s: AdminSetting) =>
  s.type === "number"
    ? "w-32"
    : s.format === "url" || (s.maxLength ?? 0) > 40
      ? "min-w-0 flex-1 md:w-96 md:flex-none"
      : "w-56";

function SettingRow({
  setting: s,
  draft,
  changed,
  problem,
  disabled,
  onChange,
}: {
  setting: AdminSetting;
  draft: SettingDraft;
  changed: boolean;
  problem?: string;
  disabled: boolean;
  onChange: (v: SettingDraft) => void;
}) {
  const id = `setting-${s.key}`;
  const atDefault = s.source === "default" && !changed;
  const defaultDraft: SettingDraft =
    s.type === "boolean"
      ? s.defaultValue === true
      : String(s.defaultValue ?? "");

  return (
    <li
      className={`grid gap-2 p-4 md:grid-cols-[1fr_auto] md:items-center ${changed ? "bg-caramel/10" : ""}`}
    >
      <div>
        <label htmlFor={id} className="font-medium">
          {s.label}
        </label>
        <p className="text-sm text-cocoa/70">{s.description}</p>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-cocoa/70">
          {changed ? <Badge tone="warn">Not saved yet</Badge> : null}
          {atDefault ? (
            <Badge>Default</Badge>
          ) : (
            <span>Default: {defaultText(s)}</span>
          )}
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
              className="size-4"
              checked={draft === true}
              disabled={disabled}
              onChange={(e) => onChange(e.target.checked)}
            />
            {draft === true ? "On" : "Off"}
          </label>
        ) : (
          <div className="flex w-full items-center gap-2 md:w-auto">
            <Input
              id={id}
              className={inputWidth(s)}
              inputMode={
                s.type === "number"
                  ? "decimal"
                  : s.format === "url"
                    ? "url"
                    : s.format === "digits"
                      ? "tel"
                      : undefined
              }
              type={s.format === "date" ? "date" : undefined}
              placeholder={s.format === "url" ? "https://" : undefined}
              value={String(draft)}
              disabled={disabled}
              aria-invalid={!!problem}
              aria-describedby={problem ? `${id}-error` : undefined}
              onChange={(e) => onChange(e.target.value)}
            />
            {s.unit ? <span className="text-sm">{s.unit}</span> : null}
          </div>
        )}
        {draft !== defaultDraft ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={() => onChange(defaultDraft)}
          >
            Use default
          </Button>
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

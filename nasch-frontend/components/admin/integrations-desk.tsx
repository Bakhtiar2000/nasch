"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { integrationValues, missingRequired } from "@/lib/admin/team";
import { apiMessage } from "@/lib/store/base-api";
import {
  useIntegrationsQuery,
  useSaveIntegrationMutation,
  type Integration,
} from "@/lib/store/team-api";
import { Loading } from "@/components/ui/loading";

/**
 * Provider credentials (email, SMS, payment gateways). Owner only. Secrets
 * are sealed on the server (AES-256-GCM) and never come back: the console
 * only learns whether one is set. Leaving a secret blank keeps it.
 */
export function IntegrationsDesk() {
  const q = useIntegrationsQuery();
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-semibold">Integrations</h1>
      <p className="max-w-2xl text-sm text-cocoa/80">
        Only the owner sees this page. Secrets are stored encrypted and are
        never shown again, not even here; type a new one to replace it.
      </p>
      {q.isLoading ? (
        <Loading />
      ) : q.isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(q.error, "Could not load integrations")}
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {(q.data ?? []).map((i) => (
            <IntegrationCard key={`${i.key}:${JSON.stringify(i)}`} item={i} />
          ))}
        </div>
      )}
    </div>
  );
}

function IntegrationCard({ item }: { item: Integration }) {
  const [typed, setTyped] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      item.fields.filter((f) => !f.secret).map((f) => [f.key, f.value ?? ""]),
    ),
  );
  const [cleared, setCleared] = useState<Set<string>>(new Set());
  const [enabled, setEnabled] = useState(item.enabled);
  const [save, saving] = useSaveIntegrationMutation();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const missing = missingRequired(item.fields, typed);

  return (
    <form
      noValidate
      className="space-y-4 rounded-lg border border-biscuit bg-ivory p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setMsg(null);
        if (enabled && missing.length) {
          setMsg({
            ok: false,
            text: `Fill in ${missing.join(", ")} to switch it on`,
          });
          return;
        }
        try {
          await save({
            key: item.key,
            values: integrationValues(item.fields, typed, cleared),
            enabled,
          }).unwrap();
          setMsg(null);
        } catch {
          // The notice says why (D-110).
        }
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{item.label}</h2>
        <Badge>{item.enabled ? "On" : "Off"}</Badge>
      </div>
      {item.fields.map((f) => {
        const id = `${item.key}-${f.key}`;
        if (!f.secret)
          return (
            <Field
              key={f.key}
              id={id}
              label={`${f.label}${f.required ? "" : " (optional)"}`}
            >
              <Input
                id={id}
                autoComplete="off"
                value={typed[f.key] ?? ""}
                onChange={(e) =>
                  setTyped({ ...typed, [f.key]: e.target.value })
                }
              />
            </Field>
          );
        const isCleared = cleared.has(f.key);
        return (
          <Field
            key={f.key}
            id={id}
            label={f.label}
            hint={
              isCleared
                ? "Will be removed when you save"
                : f.isSet
                  ? "Set. Leave blank to keep it."
                  : "Not set"
            }
          >
            <div className="flex gap-2">
              <PasswordInput
                id={id}
                autoComplete="new-password"
                disabled={isCleared}
                value={typed[f.key] ?? ""}
                onChange={(e) =>
                  setTyped({ ...typed, [f.key]: e.target.value })
                }
              />
              {f.isSet ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    const next = new Set(cleared);
                    if (isCleared) next.delete(f.key);
                    else next.add(f.key);
                    setCleared(next);
                  }}
                >
                  {isCleared ? "Keep" : "Remove"}
                </Button>
              ) : null}
            </div>
          </Field>
        );
      })}
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-cocoa"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
        />
        On
      </label>
      {msg ? (
        <p
          role={msg.ok ? "status" : "alert"}
          className={msg.ok ? "text-sm" : "text-sm text-burgundy"}
        >
          {msg.text}
        </p>
      ) : null}
      <Button
        type="submit"
        disabled={saving.isLoading}
        loading={saving.isLoading}
      >
        {"Save"}
      </Button>
    </form>
  );
}

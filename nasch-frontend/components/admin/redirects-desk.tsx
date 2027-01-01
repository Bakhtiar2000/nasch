"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { redirectSchema, type RedirectValues } from "@/lib/admin/content";
import { formatDhakaDateTime } from "@/lib/format";
import { apiMessage } from "@/lib/store/base-api";
import {
  useCreateRedirectMutation,
  useDeleteRedirectMutation,
  useRedirectsQuery,
} from "@/lib/store/content-api";
import { Loading } from "@/components/ui/loading";

/**
 * Old addresses that moved (a renamed product, a retired page). Applies to
 * both languages; the shop checks it only where it would otherwise show
 * "not found", so a redirect never hides a live page. No chains: point at the
 * final address.
 */
export function RedirectsDesk() {
  const q = useRedirectsQuery();
  const [create, creating] = useCreateRedirectMutation();
  const [remove] = useDeleteRedirectMutation();
  const form = useForm<RedirectValues>({
    resolver: zodResolver(redirectSchema),
    defaultValues: { fromPath: "", toPath: "", permanent: true },
  });
  const e = form.formState.errors;

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-semibold">Redirects</h1>
      <form
        noValidate
        className="grid gap-4 rounded-lg border border-biscuit bg-ivory p-4 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={form.handleSubmit(async (v) => {
          try {
            await create(v).unwrap();
            form.reset();
          } catch {
            // The notice says why (D-110).
          }
        })}
      >
        <Field
          id="r-from"
          label="Old address"
          hint="Without /en; both languages follow it"
          error={e.fromPath?.message}
        >
          <Input
            id="r-from"
            placeholder="/product/old-name"
            {...form.register("fromPath")}
          />
        </Field>
        <Field id="r-to" label="New address" error={e.toPath?.message}>
          <Input
            id="r-to"
            placeholder="/product/new-name"
            {...form.register("toPath")}
          />
        </Field>
        <div className="flex flex-col justify-end gap-2 pb-0.5">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-cocoa"
              {...form.register("permanent")}
            />
            Permanent (308)
          </label>
          <Button type="submit" disabled={creating.isLoading}>
            Add
          </Button>
        </div>
      </form>
      {q.isLoading ? (
        <Loading />
      ) : q.isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(q.error, "Could not load redirects")}
        </p>
      ) : !q.data?.length ? (
        <p className="text-sm text-cocoa/80">No redirects.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-biscuit text-left">
                <th className="py-2 font-medium">Old address</th>
                <th className="py-2 font-medium">Goes to</th>
                <th className="py-2 font-medium">Kind</th>
                <th className="py-2 font-medium">Added</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {q.data.map((r) => (
                <tr key={r.id} className="border-b border-biscuit/60">
                  <td className="py-2 font-mono text-xs">{r.fromPath}</td>
                  <td className="py-2 font-mono text-xs">{r.toPath}</td>
                  <td className="py-2">
                    {r.permanent ? "Permanent" : "Temporary"}
                  </td>
                  <td className="py-2 text-cocoa/70">
                    {formatDhakaDateTime(r.createdAt)}
                  </td>
                  <td className="py-2 text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        try {
                          await remove(r.id).unwrap();
                        } catch {
                          // The notice says why (D-110).
                        }
                      }}
                    >
                      Remove
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

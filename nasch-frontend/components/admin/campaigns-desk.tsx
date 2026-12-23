"use client";

import Link from "next/link";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { useLocale } from "@/components/locale-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  campaignSchema,
  toCampaignBody,
  toDhakaInput,
  type CampaignValues,
} from "@/lib/admin/campaigns";
import { discountLabel } from "@/lib/format";
import { localePath } from "@/lib/i18n";
import { useAdminCollectionsQuery } from "@/lib/store/admin-api";
import { apiMessage } from "@/lib/store/base-api";
import {
  useCampaignsQuery,
  useCreateCampaignMutation,
  useDeleteCampaignMutation,
  useUpdateCampaignMutation,
  type Campaign,
  type CampaignState,
} from "@/lib/store/campaign-api";

const STATE: Record<CampaignState, string> = {
  RUNNING: "Running",
  SCHEDULED: "Scheduled",
  OFF: "Off",
  ENDED: "Ended",
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Dhaka",
  });

/**
 * A campaign takes money off every product in one collection between two
 * Dhaka times (D-47). The collection's page is the landing page. Prices are
 * worked out by the API's pricing service, the same one the basket charges.
 */
export function CampaignsDesk() {
  const { data, isLoading, isError, error } = useCampaignsQuery();
  const [editing, setEditing] = useState<Campaign | "new" | null>(null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">Campaigns</h1>
        <Button
          type="button"
          onClick={() => setEditing(editing === "new" ? null : "new")}
        >
          {editing === "new" ? "Close" : "New campaign"}
        </Button>
      </div>
      <p className="max-w-2xl text-sm text-cocoa/70">
        Times are Bangladesh time. A campaign changes prices on the shop, in
        baskets and at checkout at the moment it starts and ends. Shop pages may
        take up to a minute to show the change; baskets and checkout never lag.
        Where campaigns overlap, the customer gets the lowest price.
      </p>
      {editing === "new" ? (
        <CampaignForm onDone={() => setEditing(null)} />
      ) : null}
      {isLoading ? <p role="status">Loading…</p> : null}
      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load campaigns")}
        </p>
      ) : null}
      {data && data.length === 0 ? (
        <p className="text-cocoa/70">No campaigns yet.</p>
      ) : null}
      {data && data.length > 0 ? (
        <table className="w-full text-left text-sm">
          <thead className="border-b border-biscuit text-cocoa/70">
            <tr>
              <th className="py-2">Campaign</th>
              <th>Discount</th>
              <th>Runs</th>
              <th>State</th>
              <th className="text-end">Sold</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {data.map((c) => (
              <Row
                key={c.id}
                campaign={c}
                editing={editing !== "new" && editing?.id === c.id}
                edit={() =>
                  setEditing(
                    editing !== "new" && editing?.id === c.id ? null : c,
                  )
                }
                done={() => setEditing(null)}
              />
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}

function Row({
  campaign: c,
  editing,
  edit,
  done,
}: {
  campaign: Campaign;
  editing: boolean;
  edit: () => void;
  done: () => void;
}) {
  const { locale } = useLocale();
  const [update, updating] = useUpdateCampaignMutation();
  const [remove, removing] = useDeleteCampaignMutation();
  const [problem, setProblem] = useState<string | null>(null);
  const ended = c.state === "ENDED";
  const act = (p: Promise<unknown>, fallback: string) => {
    setProblem(null);
    p.catch((e) => setProblem(apiMessage(e, fallback)));
  };

  return (
    <>
      <tr className="border-b border-biscuit/60 align-top">
        <td className="py-2">
          <span className="font-medium">{c.name}</span>
          <br />
          <Link
            className="text-cocoa/70 underline"
            href={localePath(locale, `/collection/${c.collection.slug}`)}
          >
            {c.collection.name}
          </Link>{" "}
          <span className="text-cocoa/70">
            · {c.collection.products} products
          </span>
          {!c.collection.visible ? (
            <span className="block text-burgundy">
              The collection page is hidden; prices still change.
            </span>
          ) : null}
        </td>
        <td>{discountLabel(c.discountType, c.discountValue)}</td>
        <td>
          {when(c.startsAt)}
          <br />
          <span className="text-cocoa/70">to {when(c.endsAt)}</span>
        </td>
        <td>
          <Badge>{STATE[c.state]}</Badge>
        </td>
        <td className="text-end">
          {c.sold.units} units
          <br />
          <span className="text-cocoa/70">{c.sold.orders} orders</span>
        </td>
        <td className="space-y-1 text-end">
          {!ended ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={updating.isLoading}
              onClick={() =>
                act(
                  update({
                    id: c.id,
                    body: { isActive: !c.isActive },
                  }).unwrap(),
                  "Could not switch it",
                )
              }
            >
              {c.isActive ? "Switch off" : "Switch on"}
            </Button>
          ) : null}{" "}
          {!ended ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-expanded={editing}
              onClick={edit}
            >
              {editing ? "Close" : "Edit"}
            </Button>
          ) : null}{" "}
          {c.sold.orders === 0 ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={removing.isLoading}
              onClick={() => {
                if (window.confirm(`Delete "${c.name}"?`))
                  act(remove(c.id).unwrap(), "Could not delete it");
              }}
            >
              Delete
            </Button>
          ) : null}
          {problem ? (
            <p role="alert" className="text-burgundy">
              {problem}
            </p>
          ) : null}
        </td>
      </tr>
      {editing ? (
        <tr>
          <td colSpan={6} className="bg-ivory p-4">
            <CampaignForm campaign={c} onDone={done} />
          </td>
        </tr>
      ) : null}
    </>
  );
}

function CampaignForm({
  campaign,
  onDone,
}: {
  campaign?: Campaign;
  onDone: () => void;
}) {
  const collections = useAdminCollectionsQuery();
  const [create, creating] = useCreateCampaignMutation();
  const [update, updating] = useUpdateCampaignMutation();
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm<
    CampaignValues,
    unknown,
    z.output<typeof campaignSchema>
  >({
    resolver: zodResolver(campaignSchema),
    defaultValues: campaign
      ? {
          name: campaign.name,
          collectionId: campaign.collection.id,
          discountType: campaign.discountType,
          discountValue: Number(campaign.discountValue),
          startsAt: toDhakaInput(campaign.startsAt),
          endsAt: toDhakaInput(campaign.endsAt),
          isActive: campaign.isActive,
        }
      : {
          name: "",
          collectionId: "",
          discountType: "PERCENT",
          discountValue: "",
          startsAt: "",
          endsAt: "",
          isActive: false,
        },
  });
  const err = (k: keyof CampaignValues) =>
    form.formState.errors[k]?.message as string | undefined;
  const type = useWatch({ control: form.control, name: "discountType" });
  const submit = form.handleSubmit(async (v) => {
    setProblem(null);
    try {
      const body = toCampaignBody(v);
      if (campaign) await update({ id: campaign.id, body }).unwrap();
      else await create(body).unwrap();
      onDone();
    } catch (e) {
      setProblem(apiMessage(e, "Could not save the campaign"));
    }
  });
  const id = campaign?.id ?? "new";

  return (
    <form
      onSubmit={submit}
      noValidate
      className="grid gap-4 rounded-lg border border-biscuit bg-ivory p-4 md:grid-cols-3"
    >
      <Field id={`cn-${id}`} label="Name (staff only)" error={err("name")}>
        <Input id={`cn-${id}`} maxLength={80} {...form.register("name")} />
      </Field>
      <Field
        id={`cc-${id}`}
        label="Collection"
        hint="Every product in it gets the discount; its page is the landing page."
        error={err("collectionId")}
      >
        <Select id={`cc-${id}`} {...form.register("collectionId")}>
          <option value="">Choose…</option>
          {collections.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.translations.find((t) => t.locale === "en")?.name ?? c.slug} (
              {c.productIds.length})
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id={`ct-${id}`} label="Discount">
          <Select id={`ct-${id}`} {...form.register("discountType")}>
            <option value="PERCENT">Percent off</option>
            <option value="FIXED">Taka off each</option>
          </Select>
        </Field>
        <Field
          id={`cv-${id}`}
          label={type === "PERCENT" ? "Percent" : "Taka"}
          error={err("discountValue")}
        >
          <Input
            id={`cv-${id}`}
            inputMode="decimal"
            {...form.register("discountValue")}
          />
        </Field>
      </div>
      <Field
        id={`cs-${id}`}
        label="Starts (Bangladesh time)"
        error={err("startsAt")}
      >
        <Input
          id={`cs-${id}`}
          type="datetime-local"
          {...form.register("startsAt")}
        />
      </Field>
      <Field
        id={`ce-${id}`}
        label="Ends (Bangladesh time)"
        error={err("endsAt")}
      >
        <Input
          id={`ce-${id}`}
          type="datetime-local"
          {...form.register("endsAt")}
        />
      </Field>
      <label className="flex items-center gap-2 self-end pb-2 text-sm">
        <input type="checkbox" {...form.register("isActive")} />
        Switched on (prices change at the start time)
      </label>
      {type === "FIXED" ? (
        <p className="text-sm text-cocoa/70 md:col-span-3">
          A fixed amount is skipped for any item it would make free.
        </p>
      ) : null}
      {problem ? (
        <p role="alert" className="text-burgundy md:col-span-3">
          {problem}
        </p>
      ) : null}
      <div className="flex gap-3 md:col-span-3">
        <Button
          type="submit"
          disabled={creating.isLoading || updating.isLoading}
        >
          {campaign ? "Save changes" : "Create campaign"}
        </Button>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ImageUpload } from "@/components/admin/image-upload";
import { RichEditor } from "@/components/rich-text/rich-editor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { PopupCard } from "@/components/welcome-popup";
import {
  FREQUENCY_LABEL,
  PAGES_LABEL,
  POPUP_BODY_MAX_CHARS,
  popupBodyProblem,
  popupSchema,
  popupValues,
  toPopupBody,
  TRIGGER_BOUNDS,
  TRIGGER_LABEL,
  type AdminPopup,
  type PopupValues,
} from "@/lib/admin/popup";
import { formatDhakaDateTime } from "@/lib/format";
import type { PopupFrequency, PopupPages, PopupTrigger } from "@/lib/popup";
import type { RichDoc } from "@/lib/rich-text";
import { apiMessage } from "@/lib/store/base-api";
import {
  useDeletePopupMutation,
  usePopupsQuery,
  useSavePopupMutation,
} from "@/lib/store/popup-api";
import { Loading } from "@/components/ui/loading";
import { useLeaveGuard } from "@/lib/use-leave-guard";
import { confirmAction } from "@/lib/confirm";

const STATE: Record<AdminPopup["state"], string> = {
  LIVE: "Showing",
  SCHEDULED: "Scheduled",
  OFF: "Off",
  ENDED: "Ended",
};

const keys = <K extends string>(r: Record<K, string>) => Object.keys(r) as K[];

/**
 * Content → Welcome pop-up (D-75): a message, offer or coupon greeting
 * visitors, with a picture and rich text. One shows at a time: the live one
 * with the lowest priority number.
 */
export function PopupDesk() {
  const q = usePopupsQuery();
  const [remove] = useDeletePopupMutation();
  const [editing, setEditing] = useState<AdminPopup | "new" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">
            Welcome pop-up
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-cocoa/75">
            A message that greets visitors: an offer, a coupon, a seasonal note.
            It waits until the cookie question is answered, never shows on
            checkout, sign-in or order pages, and shows only as often as you
            choose. When several are live, the lowest priority number wins.
          </p>
        </div>
        {editing ? null : (
          <Button size="sm" onClick={() => setEditing("new")}>
            New pop-up
          </Button>
        )}
      </div>

      {editing ? (
        <PopupForm
          key={editing === "new" ? "new" : editing.id}
          popup={editing === "new" ? null : editing}
          onDone={() => setEditing(null)}
        />
      ) : null}

      {problem ? (
        <p role="alert" className="text-burgundy">
          {problem}
        </p>
      ) : null}

      {q.isLoading ? (
        <Loading />
      ) : q.isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(q.error, "Could not load the pop-ups")}
        </p>
      ) : !q.data?.length ? (
        <p className="text-sm text-cocoa/80">
          No pop-ups yet. Visitors see none until you add one and switch it on.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-biscuit text-left">
                <th className="py-2 font-medium">Pop-up</th>
                <th className="py-2 font-medium">Shows</th>
                <th className="py-2 font-medium">When</th>
                <th className="py-2 font-medium">State</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {q.data.map((p) => (
                <tr key={p.id} className="border-b border-biscuit/60 align-top">
                  <td className="py-2">
                    <span className="block font-medium">{p.name}</span>
                    <span className="text-cocoa/70">{p.title}</span>
                  </td>
                  <td className="py-2 text-cocoa/80">
                    {p.pages === "HOME" ? "Home page" : "Every page"} ·{" "}
                    {FREQUENCY_LABEL[p.frequency].toLowerCase()} · #{p.priority}
                  </td>
                  <td className="py-2 text-cocoa/80">
                    {p.startsAt ? formatDhakaDateTime(p.startsAt) : "Now"}
                    {" → "}
                    {p.endsAt ? formatDhakaDateTime(p.endsAt) : "no end"}
                  </td>
                  <td className="py-2">
                    <Badge>{STATE[p.state]}</Badge>
                  </td>
                  <td className="whitespace-nowrap py-2 text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setEditing(p)}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        const ok = await confirmAction({
                          title: `Delete the pop-up "${p.name}"?`,
                          body: "If it is live, shoppers stop seeing it at once.",
                          confirmLabel: "Delete pop-up",
                          tone: "danger",
                        });
                        if (!ok) return;
                        setProblem(null);
                        try {
                          await remove(p.id).unwrap();
                          if (editing !== "new" && editing?.id === p.id)
                            setEditing(null);
                        } catch {
                          // The notice says why (D-110).
                        }
                      }}
                    >
                      Delete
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

function PopupForm({
  popup,
  onDone,
}: {
  popup: AdminPopup | null;
  onDone: () => void;
}) {
  const form = useForm<PopupValues>({
    resolver: zodResolver(popupSchema),
    defaultValues: popupValues(popup),
  });
  const [body, setBody] = useState<RichDoc>(popup?.body ?? []);
  const [image, setImage] = useState(popup?.imageUrl ?? "");
  const [initialBody] = useState(body);
  useLeaveGuard(
    form.formState.isDirty ||
      body !== initialBody ||
      image !== (popup?.imageUrl ?? ""),
  );
  const [save, saving] = useSavePopupMutation();
  const [problem, setProblem] = useState<string | null>(null);
  const e = form.formState.errors;
  const v = useWatch({ control: form.control });
  const trigger = (v.trigger ?? "DELAY") as PopupTrigger;
  const bodyProblem = popupBodyProblem(body);

  const text = (
    name: "name" | "title" | "ctaLabel" | "ctaHref" | "couponCode" | "imageAlt",
    label: string,
    hint?: string,
  ) => (
    <Field id={`p-${name}`} label={label} hint={hint} error={e[name]?.message}>
      <Input id={`p-${name}`} {...form.register(name)} />
    </Field>
  );

  return (
    <form
      noValidate
      aria-label={popup ? `Edit ${popup.name}` : "New pop-up"}
      className="grid gap-6 rounded-2xl border border-biscuit bg-ivory p-5 lg:grid-cols-[1.15fr_1fr]"
      onSubmit={form.handleSubmit(async (values) => {
        setProblem(null);
        if (bodyProblem) return setProblem(bodyProblem);
        try {
          await save({
            id: popup?.id,
            body: toPopupBody(
              popupSchema.parse({ ...values, imageUrl: image }),
              body,
            ),
          }).unwrap();
          onDone();
        } catch {
          // The notice says why (D-110).
        }
      })}
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          {text("name", "Name", "Only staff see it")}
          {text("title", "Heading")}
        </div>

        <RichEditor
          label="Message"
          value={body}
          onChange={setBody}
          maxChars={POPUP_BODY_MAX_CHARS}
          minRows={4}
          hint="Short and friendly: what the offer is and how to get it."
        />

        <div className="space-y-1.5">
          <span className="block text-sm font-medium">Picture (optional)</span>
          {image ? (
            <div className="flex items-center gap-2">
              <span className="max-w-xs truncate font-mono text-xs">
                {image}
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setImage("");
                  form.setValue("imageUrl", "");
                }}
              >
                Remove
              </Button>
            </div>
          ) : (
            <ImageUpload
              label="Upload picture"
              onUploaded={(url) => {
                setImage(url);
                form.setValue("imageUrl", url);
              }}
            />
          )}
        </div>
        {image
          ? text(
              "imageAlt",
              "Describe the picture",
              "Read aloud to people who cannot see it",
            )
          : null}

        <div className="grid gap-4 sm:grid-cols-2">
          {text("ctaLabel", "Button (optional)", "For example: Shop the offer")}
          {text(
            "ctaHref",
            "Button goes to",
            "A path such as /shop or an https:// address",
          )}
          {text(
            "couponCode",
            "Coupon code (optional)",
            "Shown with a copy button; create it under Coupons",
          )}
        </div>

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold">When it shows</legend>
          <Field id="p-pages" label="On">
            <Select id="p-pages" {...form.register("pages")}>
              {keys<PopupPages>(PAGES_LABEL).map((k) => (
                <option key={k} value={k}>
                  {PAGES_LABEL[k]}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="p-frequency" label="How often">
            <Select id="p-frequency" {...form.register("frequency")}>
              {keys<PopupFrequency>(FREQUENCY_LABEL).map((k) => (
                <option key={k} value={k}>
                  {FREQUENCY_LABEL[k]}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            id="p-trigger"
            label="Opens"
            hint={
              trigger === "EXIT"
                ? "On phones, which have no pointer to leave with, after 20 seconds"
                : undefined
            }
          >
            <Select id="p-trigger" {...form.register("trigger")}>
              {keys<PopupTrigger>(TRIGGER_LABEL).map((k) => (
                <option key={k} value={k}>
                  {TRIGGER_LABEL[k]}
                </option>
              ))}
            </Select>
          </Field>
          {trigger === "EXIT" ? null : (
            <Field
              id="p-value"
              label={
                trigger === "DELAY"
                  ? "Seconds after arriving"
                  : "Per cent of the page scrolled"
              }
              error={e.triggerValue?.message}
            >
              <Input
                id="p-value"
                type="number"
                min={TRIGGER_BOUNDS[trigger].min}
                max={TRIGGER_BOUNDS[trigger].max}
                {...form.register("triggerValue")}
              />
            </Field>
          )}
          <Field id="p-start" label="From (Dhaka time, optional)">
            <Input
              id="p-start"
              type="datetime-local"
              {...form.register("startsAt")}
            />
          </Field>
          <Field id="p-end" label="Until (optional)" error={e.endsAt?.message}>
            <Input
              id="p-end"
              type="datetime-local"
              {...form.register("endsAt")}
            />
          </Field>
          <Field
            id="p-priority"
            label="Priority"
            hint="Lower wins when several are live"
            error={e.priority?.message}
          >
            <Input
              id="p-priority"
              type="number"
              min={0}
              {...form.register("priority")}
            />
          </Field>
        </fieldset>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-cocoa"
            {...form.register("isActive")}
          />
          On (shown while inside its dates). Saving changes shows it again to
          visitors who closed it.
        </label>

        {problem ? (
          <p role="alert" className="text-burgundy">
            {problem}
          </p>
        ) : null}
        <div className="flex gap-2">
          <Button
            type="submit"
            disabled={saving.isLoading}
            loading={saving.isLoading}
          >
            {"Save pop-up"}
          </Button>
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </div>

      <div className="space-y-2 lg:sticky lg:top-24 lg:self-start">
        <p className="eyebrow text-cocoa/70">Preview</p>
        <div inert aria-hidden className="rounded-3xl bg-cocoa/55 p-4 sm:p-6">
          <PopupCard
            className="max-h-none"
            popup={{
              title: v.title || "Your heading",
              body,
              imageUrl: image || null,
              imageAlt: v.imageAlt ?? null,
              ctaLabel: v.ctaLabel || null,
              ctaHref: v.ctaHref || null,
              couponCode: v.couponCode ? v.couponCode.toUpperCase() : null,
            }}
          />
        </div>
      </div>
    </form>
  );
}

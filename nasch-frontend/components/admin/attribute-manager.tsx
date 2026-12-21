"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { can } from "@/lib/permissions";
import {
  useAddOptionMutation,
  useAttributesQuery,
  useCreateAttributeMutation,
  useProductTypesQuery,
  useSaveProductTypeMutation,
} from "@/lib/store/admin-api";
import { apiMessage } from "@/lib/store/base-api";
import { useAppSelector } from "@/lib/store/hooks";

export function AttributeManager() {
  const user = useAppSelector((s) => s.auth.user);
  const may = can(user, "products.manage");
  const attrs = useAttributesQuery();
  const types = useProductTypesQuery();
  const [create, { isLoading: creating }] = useCreateAttributeMutation();
  const [addOption] = useAddOptionMutation();
  const [saveType] = useSaveProductTypeMutation();
  const [message, setMessage] = useState<string | null>(null);
  const [a, setA] = useState({
    key: "",
    name: "",
    kind: "SELECT",
    role: "DESCRIPTIVE",
  });
  const [opt, setOpt] = useState<
    Record<string, { value: string; label: string }>
  >({});

  const run = async (p: Promise<unknown>, fallback: string) => {
    try {
      await p;
      setMessage(null);
      return true;
    } catch (e) {
      setMessage(apiMessage(e, fallback));
      return false;
    }
  };

  if (attrs.isLoading || types.isLoading) return <p role="status">Loading…</p>;
  if (attrs.isError)
    return (
      <p role="alert" className="text-burgundy">
        {apiMessage(attrs.error, "Could not load attributes")}
      </p>
    );

  return (
    <div className="space-y-8">
      <h1 className="font-display text-3xl font-semibold">
        Attributes &amp; product types
      </h1>
      {message ? (
        <p
          role="alert"
          className="rounded-md border border-burgundy bg-burgundy/10 p-3 text-sm text-burgundy"
        >
          {message}
        </p>
      ) : null}

      <section className="space-y-4" aria-labelledby="attrs">
        <h2 id="attrs" className="text-xl font-medium">
          Attributes
        </h2>
        <ul className="space-y-3">
          {attrs.data?.map((x) => (
            <li
              key={x.id}
              className="rounded-lg border border-biscuit bg-ivory p-4"
            >
              <p className="font-medium">
                {x.name}{" "}
                <span className="text-sm font-normal text-cocoa/70">
                  · {x.key} ·{" "}
                  {x.role === "VARIANT_AXIS" ? "variant option" : "descriptive"}{" "}
                  · {x.kind.toLowerCase()}
                </span>
              </p>
              {x.kind === "SELECT" ? (
                <>
                  <p className="mt-2 text-sm">
                    {x.options.map((o) => o.label).join(", ") ||
                      "No options yet"}
                  </p>
                  {may ? (
                    <form
                      className="mt-3 flex flex-wrap items-end gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const v = opt[x.id];
                        if (!v?.label.trim()) return;
                        void run(
                          addOption({
                            attributeId: x.id,
                            body: {
                              value:
                                v.value.trim() ||
                                v.label
                                  .trim()
                                  .toLowerCase()
                                  .replace(/\s+/g, "-"),
                              label: v.label.trim(),
                            },
                          }).unwrap(),
                          "Could not add the option",
                        ).then(
                          (ok) =>
                            ok &&
                            setOpt({
                              ...opt,
                              [x.id]: { value: "", label: "" },
                            }),
                        );
                      }}
                    >
                      <Field id={`o-${x.id}`} label="New option">
                        <Input
                          id={`o-${x.id}`}
                          value={opt[x.id]?.label ?? ""}
                          onChange={(e) =>
                            setOpt({
                              ...opt,
                              [x.id]: {
                                value: opt[x.id]?.value ?? "",
                                label: e.target.value,
                              },
                            })
                          }
                        />
                      </Field>
                      <Button type="submit" size="sm" variant="outline">
                        Add
                      </Button>
                    </form>
                  ) : null}
                </>
              ) : null}
            </li>
          ))}
        </ul>
        {may ? (
          <form
            className="grid gap-3 rounded-lg border border-dashed border-biscuit p-4 sm:grid-cols-5"
            onSubmit={(e) => {
              e.preventDefault();
              void run(
                create({
                  key: a.key.trim(),
                  name: a.name.trim(),
                  kind: a.kind,
                  role: a.role,
                }).unwrap(),
                "Could not create the attribute",
              ).then((ok) => ok && setA({ ...a, key: "", name: "" }));
            }}
          >
            <Field id="na-name" label="Name">
              <Input
                id="na-name"
                value={a.name}
                onChange={(e) => setA({ ...a, name: e.target.value })}
              />
            </Field>
            <Field id="na-key" label="Key" hint="Lowercase, used in URLs.">
              <Input
                id="na-key"
                value={a.key}
                onChange={(e) => setA({ ...a, key: e.target.value })}
              />
            </Field>
            <Field id="na-kind" label="Kind">
              <Select
                id="na-kind"
                value={a.kind}
                onChange={(e) => setA({ ...a, kind: e.target.value })}
              >
                <option value="SELECT">Choice</option>
                <option value="NUMBER">Number</option>
                <option value="TEXT">Text</option>
                <option value="BOOLEAN">Yes / no</option>
              </Select>
            </Field>
            <Field id="na-role" label="Used as">
              <Select
                id="na-role"
                value={a.role}
                onChange={(e) => setA({ ...a, role: e.target.value })}
              >
                <option value="DESCRIPTIVE">Descriptive</option>
                <option value="VARIANT_AXIS">Variant option</option>
              </Select>
            </Field>
            <div className="self-end">
              <Button type="submit" disabled={creating}>
                Add attribute
              </Button>
            </div>
          </form>
        ) : null}
      </section>

      <section className="space-y-4" aria-labelledby="types">
        <h2 id="types" className="text-xl font-medium">
          Product types
        </h2>
        <ul className="space-y-3">
          {types.data?.map((t) => (
            <li
              key={t.id}
              className="rounded-lg border border-biscuit bg-ivory p-4"
            >
              <div className="flex items-center justify-between">
                <p className="font-medium">
                  {t.name}{" "}
                  {t.isActive ? null : (
                    <span className="text-sm text-cocoa/70">(off)</span>
                  )}
                </p>
                {may ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void run(
                        saveType({
                          id: t.id,
                          body: {
                            name: t.name,
                            nameBn: t.nameBn,
                            isActive: !t.isActive,
                            attributes: t.attributes.map((x) => ({
                              attributeId: x.attributeId,
                              isRequired: x.isRequired,
                              isFilterable: x.isFilterable,
                            })),
                          },
                        }).unwrap(),
                        "Could not update the type",
                      )
                    }
                  >
                    {t.isActive ? "Switch off" : "Switch on"}
                  </Button>
                ) : null}
              </div>
              <p className="mt-1 text-sm text-cocoa/80">
                {t.attributes
                  .map((x) => x.attribute.name + (x.isRequired ? " *" : ""))
                  .join(", ") || "No attributes"}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

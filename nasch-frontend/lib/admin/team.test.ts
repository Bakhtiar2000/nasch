import { describe, expect, it } from "vitest";
import {
  groupPermissions,
  integrationValues,
  inviteSchema,
  missingRequired,
  togglePermission,
  type IntegrationField,
  type PermissionInfo,
} from "./team";

const CAT: PermissionInfo[] = [
  { key: "orders.view", group: "Orders", label: "View", description: "" },
  {
    key: "orders.manage",
    group: "Orders",
    label: "Process",
    description: "",
    requires: ["orders.view"],
  },
  {
    key: "payments.refund",
    group: "Money",
    label: "Refund",
    description: "",
    sensitive: true,
    requires: ["orders.manage"],
  },
];

describe("permissions", () => {
  it("groups in catalogue order", () => {
    expect(
      groupPermissions(CAT).map((g) => [g.group, g.items.length]),
    ).toEqual([
      ["Orders", 2],
      ["Money", 1],
    ]);
  });

  it("adds what a permission needs, and removes what needs a removed one", () => {
    expect(togglePermission([], "payments.refund", true, CAT)).toEqual([
      "orders.view",
      "orders.manage",
      "payments.refund",
    ]);
    expect(
      togglePermission(
        ["orders.view", "orders.manage", "payments.refund"],
        "orders.view",
        false,
        CAT,
      ),
    ).toEqual([]);
    expect(
      togglePermission(["orders.view", "orders.manage"], "orders.manage", false, CAT),
    ).toEqual(["orders.view"]);
  });

  it("normalises an invitation", () => {
    expect(
      inviteSchema.parse({
        fullName: " Rina Akter ",
        email: " Rina@Example.COM ",
        roleId: "r1",
      }),
    ).toEqual({ fullName: "Rina Akter", email: "rina@example.com", roleId: "r1" });
    expect(
      inviteSchema.safeParse({ fullName: "R", email: "x", roleId: "" }).success,
    ).toBe(false);
  });
});

describe("integrations", () => {
  const fields: IntegrationField[] = [
    { key: "host", label: "Host", secret: false, required: true, value: "smtp.x", isSet: true },
    { key: "user", label: "User", secret: false, required: false, value: null, isSet: false },
    { key: "password", label: "Password", secret: true, required: false, value: null, isSet: true },
  ];

  it("keeps a stored secret unless one is typed or it is cleared", () => {
    expect(integrationValues(fields, { host: "smtp.y", user: "" }, new Set())).toEqual({
      host: "smtp.y",
      user: null,
    });
    expect(
      integrationValues(fields, { host: "smtp.y", password: " s3cret " }, new Set()),
    ).toMatchObject({ password: "s3cret" });
    expect(
      integrationValues(fields, { host: "smtp.y" }, new Set(["password"])),
    ).toMatchObject({ password: null });
  });

  it("names required fields that are empty", () => {
    expect(missingRequired(fields, { host: " " })).toEqual(["Host"]);
    expect(missingRequired(fields, { host: "a" })).toEqual([]);
  });
});

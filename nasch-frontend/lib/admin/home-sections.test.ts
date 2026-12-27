import { describe, expect, it } from "vitest";
import {
  emptyRow,
  formValues,
  problems,
  sectionSummary,
  setIn,
  toSettings,
  visible,
  type Field,
  type SectionTypeDef,
} from "./home-sections";

const tiles: Field & { kind: "list" } = {
  key: "tiles",
  label: "Tiles",
  kind: "list",
  max: 2,
  itemLabel: "Tile",
  of: [
    { key: "image", label: "Picture", kind: "image" },
    { key: "title", label: "Title", kind: "text", max: 10, required: true },
    { key: "linkLabel", label: "Link: words", kind: "text", max: 40 },
    { key: "linkHref", label: "Link: address", kind: "href" },
  ],
};

const def: SectionTypeDef = {
  type: "products",
  label: "Product shelf",
  group: "Products",
  description: "",
  fields: [
    {
      key: "source",
      label: "Which products",
      kind: "select",
      default: "featured",
      options: [
        { value: "featured", label: "Featured products" },
        { value: "collection", label: "One collection" },
      ],
    },
    {
      key: "collection",
      label: "Collection",
      kind: "collection",
      when: { key: "source", is: ["collection"] },
    },
    { key: "title", label: "Title", kind: "text", max: 20 },
    {
      key: "count",
      label: "How many",
      kind: "number",
      min: 2,
      max: 12,
      default: 8,
    },
    { key: "carousel", label: "Row", kind: "toggle", default: false },
    tiles,
  ],
};

describe("homepage section forms (D-81)", () => {
  it("starts from what is saved, else blanks and defaults", () => {
    expect(
      formValues(def.fields, { title: "Ours", tiles: [{ title: "A" }] }),
    ).toEqual({
      source: "featured",
      collection: "",
      title: "Ours",
      count: 8,
      carousel: false,
      tiles: [{ image: "", title: "A", linkLabel: "", linkHref: "" }],
    });
    expect(emptyRow(tiles)).toEqual({
      image: "",
      title: "",
      linkLabel: "",
      linkHref: "",
    });
  });

  it("shows a field only when its condition holds", () => {
    const f = def.fields[1];
    expect(visible(f, { source: "featured" })).toBe(false);
    expect(visible(f, { source: "collection" })).toBe(true);
    expect(visible(def.fields[2], {})).toBe(true);
  });

  it("finds problems by field path, as the API words them", () => {
    const v = formValues(def.fields, {});
    expect(problems(def, v)).toEqual({});
    expect(
      problems(def, {
        ...v,
        source: "collection",
        title: "x".repeat(21),
        count: Number.NaN,
        tiles: [
          { image: "", title: "", linkLabel: "Go", linkHref: "" },
          { image: "", title: "B", linkLabel: "", linkHref: "javascript:x" },
        ],
      }),
    ).toEqual({
      collection: "Choose which collection to show",
      title: "At most 20 characters",
      count: "A whole number from 2 to 12",
      "tiles.0.title": "Fill this in",
      "tiles.0.linkHref": "Add the address for the link",
      "tiles.1.linkHref": "A page of the shop (/shop) or an https address",
      "tiles.1.linkLabel": "Add the words for the link",
    });
  });

  it("sends words trimmed and leaves blanks out", () => {
    expect(
      toSettings(def.fields, {
        source: "featured",
        collection: "",
        title: "  Ours ",
        count: 4,
        carousel: true,
        tiles: [{ image: "", title: "A", linkLabel: "", linkHref: "" }],
      }),
    ).toEqual({
      source: "featured",
      title: "Ours",
      count: 4,
      carousel: true,
      tiles: [{ title: "A" }],
    });
  });

  it("replaces one value deep inside, leaving the rest", () => {
    const v = { title: "a", tiles: [{ title: "x" }, { title: "y" }] };
    const next = setIn(v, ["tiles", 1, "title"], "z");
    expect(next).toEqual({
      title: "a",
      tiles: [{ title: "x" }, { title: "z" }],
    });
    expect(v.tiles[1].title).toBe("y");
    expect(next.tiles).not.toBe(v.tiles);
    expect(setIn(v, ["title"], "b")).toEqual({ ...v, title: "b" });
  });

  it("sums a section up for the list", () => {
    expect(sectionSummary(def, { title: "Our picks" })).toBe("Our picks");
    expect(
      sectionSummary(def, {
        source: "collection",
        collection: "eid",
        tiles: [{}],
      }),
    ).toBe("One collection · 1 × tile · eid");
    expect(sectionSummary(undefined, {})).toBe("");
  });
});

// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  charCount,
  docFromText,
  docToEditorHtml,
  isEmptyDoc,
  linkOk,
  plainText,
  type RichDoc,
} from "./rich-text";
import { colorName, domToDoc, htmlToDoc } from "./rich-text-dom";
import { siteConfig } from "@/site.config";

const gold = siteConfig.brand.richTextColors.gold;

describe("htmlToDoc", () => {
  it("keeps the formatting the format knows", () => {
    expect(
      htmlToDoc(
        `<h1>Eid</h1><p style="text-align:center">A <strong>bold</strong> and <em><u>fine</u></em> <a href="/shop">gift</a></p>`,
      ),
    ).toEqual([
      { type: "heading", level: 2, spans: [{ text: "Eid" }] },
      {
        type: "paragraph",
        align: "center",
        spans: [
          { text: "A " },
          { text: "bold", marks: ["bold"] },
          { text: " and " },
          { text: "fine", marks: ["italic", "underline"] },
          { text: " " },
          { text: "gift", href: "/shop" },
        ],
      },
    ]);
  });

  it("drops scripts, styles, images, unsafe links and foreign colours", () => {
    const doc = htmlToDoc(
      `<p onclick="x()" class="big">Hi <script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">there</a> <span style="color:red">red</span></p><style>p{}</style>`,
    );
    expect(doc).toEqual([
      { type: "paragraph", spans: [{ text: "Hi there red" }] },
    ]);
  });

  it("reads brand colours, from a style or a font tag", () => {
    expect(colorName("rgb(122, 92, 34)")).toBe("gold");
    expect(colorName(gold.toUpperCase())).toBe("gold");
    expect(colorName("#ff0000")).toBeUndefined();
    expect(htmlToDoc(`<p><font color="${gold}">gold</font></p>`)).toEqual([
      { type: "paragraph", spans: [{ text: "gold", color: "gold" }] },
    ]);
  });

  it("flattens nested lists and keeps line breaks", () => {
    expect(
      htmlToDoc(
        "<ol><li>one<ul><li>one a</li></ul></li><li>two</li></ol><p>a<br>b</p>",
      ),
    ).toEqual([
      {
        type: "list",
        ordered: true,
        items: [[{ text: "one" }], [{ text: "one a" }], [{ text: "two" }]],
      },
      { type: "paragraph", spans: [{ text: "a\nb" }] },
    ]);
  });

  it("turns loose text and word-processor wrappers into paragraphs", () => {
    expect(
      htmlToDoc(
        `<div><div><p>first</p></div><div>second</div></div>loose <b>end</b><hr>`,
      ),
    ).toEqual([
      { type: "paragraph", spans: [{ text: "first" }] },
      { type: "paragraph", spans: [{ text: "second" }] },
      {
        type: "paragraph",
        spans: [{ text: "loose " }, { text: "end", marks: ["bold"] }],
      },
      { type: "rule" },
    ]);
  });
});

describe("docToEditorHtml", () => {
  const doc: RichDoc = [
    { type: "heading", level: 3, align: "right", spans: [{ text: "<Title>" }] },
    {
      type: "paragraph",
      spans: [
        { text: "x & y", marks: ["bold", "strike"], color: "gold" },
        { text: "link", href: '/shop?a="b"' },
      ],
    },
    { type: "list", ordered: false, items: [[{ text: "a" }]] },
    { type: "quote", spans: [{ text: "q" }] },
    { type: "rule" },
    { type: "paragraph", spans: [] },
  ];

  it("escapes every piece of text", () => {
    const html = docToEditorHtml(doc);
    expect(html).toContain("&lt;Title&gt;");
    expect(html).toContain("x &amp; y");
    expect(html).toContain('href="/shop?a=&quot;b&quot;"');
    expect(html).not.toContain("<Title>");
  });

  it("reads back to the same document", () => {
    const el = document.createElement("div");
    el.innerHTML = docToEditorHtml(doc);
    expect(domToDoc(el)).toEqual(doc.slice(0, -1));
  });

  it("gives the editor an empty line for an empty document", () => {
    expect(docToEditorHtml([])).toBe("<p><br></p>");
  });
});

describe("plain text helpers", () => {
  const doc = docFromText("Hello\n\nWorld");
  it("reads words and counts characters", () => {
    expect(plainText(doc)).toBe("Hello\nWorld");
    expect(charCount(doc)).toBe(10);
    expect(isEmptyDoc(doc)).toBe(false);
    expect(isEmptyDoc([{ type: "paragraph", spans: [{ text: " " }] }])).toBe(
      true,
    );
    expect(isEmptyDoc([{ type: "rule" }])).toBe(false);
  });

  it("accepts the same links as the API", () => {
    expect(linkOk("/blog/eid")).toBe(true);
    expect(linkOk("https://wa.me/880")).toBe(true);
    expect(linkOk("http://x.com")).toBe(false);
    expect(linkOk("//x.com")).toBe(false);
  });
});

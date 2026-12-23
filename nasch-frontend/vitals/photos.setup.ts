import { expect, test as setup } from "@playwright/test";
import sharp from "sharp";
import { fromServer, toPayload } from "../lib/admin/product-form";
import type { ProductType } from "../lib/admin/types";
import { OWNER } from "../e2e/helpers";

/**
 * The development catalogue has no photos, and on a real shop the largest
 * paint is a product photo. Before measuring, every product gets one the way
 * the owner would add it: uploaded through the API (signature check, storage)
 * and saved through the console editor's own mapping. 1600×1600 JPEG, about
 * 450 KB: a typical web-exported product photo, not a phone original.
 */
const API = "http://localhost:5000/api/v1";

async function photo(seed: number): Promise<Buffer> {
  const tints = [
    { r: 120, g: 70, b: 40 },
    { r: 200, g: 150, b: 110 },
    { r: 90, g: 50, b: 60 },
    { r: 170, g: 120, b: 70 },
  ];
  return sharp({
    create: {
      width: 1600,
      height: 1600,
      channels: 3,
      background: "#000",
      noise: { type: "gaussian", mean: 110, sigma: 50 },
    },
  })
    .blur(1)
    .tint(tints[seed % tints.length])
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}

setup("every product has a real-sized photo", async ({ request }) => {
  const login = await request.post(`${API}/auth/login`, {
    data: { identifier: OWNER.email, password: OWNER.password },
  });
  expect(login.status(), await login.text()).toBe(200);
  const auth = {
    Authorization: `Bearer ${(await login.json()).data.accessToken}`,
  };
  const get = async (path: string) => {
    const res = await request.get(`${API}${path}`, { headers: auth });
    expect(res.status(), await res.text()).toBe(200);
    return (await res.json()).data;
  };

  const types: ProductType[] = await get("/admin/product-types");
  const rows: { id: string }[] = await get(
    "/admin/products?pageNumber=1&pageSize=100",
  );
  expect(rows.length).toBeGreaterThan(0);
  for (const [i, row] of rows.entries()) {
    const detail = await get(`/admin/products/${row.id}`);
    if (detail.images.length) continue; // a rerun against a reused server
    const upload = await request.post(`${API}/uploads/image`, {
      headers: auth,
      multipart: {
        file: {
          name: `${detail.slug}.jpg`,
          mimeType: "image/jpeg",
          buffer: await photo(i),
        },
      },
    });
    expect(upload.status(), await upload.text()).toBe(201);
    const form = fromServer(detail);
    form.images = [
      {
        url: (await upload.json()).data.url,
        altEn: "",
        altBn: "",
        variantSku: "",
      },
    ];
    const type = types.find((t) => t.id === form.productTypeId);
    const save = await request.put(`${API}/admin/products/${row.id}`, {
      headers: auth,
      data: toPayload(form, type, true),
    });
    expect(save.status(), await save.text()).toBe(200);
  }
});

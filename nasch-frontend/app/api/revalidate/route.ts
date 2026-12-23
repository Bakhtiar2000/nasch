import { revalidateTag } from "next/cache";
import { authorised, tagsOf } from "@/lib/revalidate";

/**
 * Called by the API, never by a browser (D-55). Without the shared secret it
 * answers 404, as if it did not exist. `expire: 0`: the next visitor waits for
 * fresh data rather than seeing the old price once more.
 */
export async function POST(request: Request) {
  if (
    !authorised(
      request.headers.get("authorization"),
      process.env.REVALIDATE_SECRET,
    )
  )
    return new Response(null, { status: 404 });
  const tags = tagsOf(await request.json().catch(() => null));
  if (!tags)
    return Response.json(
      { message: "Name one or more known cache tags" },
      { status: 400 },
    );
  for (const tag of tags) revalidateTag(tag, { expire: 0 });
  return Response.json({ revalidated: tags });
}

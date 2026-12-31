import { connection } from "next/server";

/**
 * The IndexNow key file (D-85): search engines fetch it to check that the
 * API's announcements come from this site's owner. The same `INDEXNOW_KEY`
 * is set on the API, which names this address as the key's location. The key
 * is meant to be public. Unset, the file does not exist.
 */
export async function GET() {
  await connection();
  const key = process.env.INDEXNOW_KEY?.trim();
  if (!key || !/^[a-zA-Z0-9-]{8,128}$/.test(key))
    return new Response("Not found", { status: 404 });
  return new Response(key, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}

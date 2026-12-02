import { NextResponse } from "next/server";
import { getEnv, requireAdmin } from "@/lib/admin-auth";

const MAX_BYTES = 25 * 1024 * 1024;

// Pictures and GIFs are served from our own origin (/api/images) so the PDF
// maker can draw them without cross-origin errors. Videos go out through the
// CDN domain because phones need range requests to play them.
export async function POST(request: Request) {
  const env = getEnv() as any;
  if (!(await requireAdmin(env))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const bucket = env.R2 || env.R2_BUCKET;
  if (!bucket) return NextResponse.json({ error: "Storage not configured" }, { status: 500 });

  const form = await request.formData();
  const file = form.get("file") as File | null;
  if (!file) return NextResponse.json({ error: "file required" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "File is over 25 MB — please use a shorter clip." }, { status: 400 });
  const type = file.type || "";
  if (!/^(image|video)\//.test(type)) return NextResponse.json({ error: "Only pictures, GIFs or videos" }, { status: 400 });

  const safe = (file.name || "file").toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/^-+|-+$/g, "").slice(-60);
  const key = `visual-cards/${Date.now()}-${safe}`;
  await bucket.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: type } });

  const kind = type.startsWith("video/") ? "video" : type === "image/gif" ? "gif" : "image";
  const url = kind === "video" ? `https://cdn.visualschedule.app/${key}` : `/api/images/${key}`;
  return NextResponse.json({ ok: true, url, kind });
}

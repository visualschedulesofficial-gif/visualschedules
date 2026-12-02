import { NextResponse } from "next/server";
import { getEnv, requireAdmin } from "@/lib/admin-auth";
import {
  ensureStarter,
  deleteCard,
  deleteCategory,
  listCards,
  listCategories,
  saveCard,
  saveCategory,
  seedStarter,
  translateWord,
} from "@/lib/visual-cards/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const env = getEnv();
  if (!(await requireAdmin(env))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!env.DB) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  await ensureStarter(env.DB).catch(() => false);
  const [categories, cards] = await Promise.all([listCategories(env.DB), listCards(env.DB)]);
  return NextResponse.json({ categories, cards });
}

export async function POST(request: Request) {
  const env = getEnv() as any;
  if (!(await requireAdmin(env))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!env.DB) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  const b = await request.json().catch(() => null);
  try {
    switch (b?.action) {
      case "translate":
        return NextResponse.json(await translateWord(env.DB, env, String(b.word || "")));
      case "saveCategory":
        return NextResponse.json({ id: await saveCategory(env.DB, b.category || {}) });
      case "deleteCategory":
        await deleteCategory(env.DB, String(b.id || ""));
        return NextResponse.json({ ok: true });
      case "saveCard":
        return NextResponse.json({ id: await saveCard(env.DB, b.card || {}) });
      case "deleteCard":
        await deleteCard(env.DB, String(b.id || ""));
        return NextResponse.json({ ok: true });
      case "seed":
        return NextResponse.json(await seedStarter(env.DB));
      default:
        return NextResponse.json({ error: "Unknown action" }, { status: 400 });
    }
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Something went wrong" }, { status: 400 });
  }
}

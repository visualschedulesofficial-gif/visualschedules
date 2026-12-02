import { NextResponse } from "next/server";
import { getEnv, requireAdmin } from "@/lib/admin-auth";
import { loadVisibleCards } from "@/lib/visual-cards/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const env = getEnv();
  if (!env.DB) return NextResponse.json({ categories: [], cards: [], isAdmin: false });
  const isAdmin = await requireAdmin(env);
  try {
    return NextResponse.json({ ...(await loadVisibleCards(env.DB, isAdmin)), isAdmin });
  } catch {
    return NextResponse.json({ categories: [], cards: [], isAdmin });
  }
}

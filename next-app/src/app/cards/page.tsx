import type { Metadata } from "next";
import { SiteTopBar } from "@/components/schedule/BuilderTopBar";
import { getEnv, requireAdmin } from "@/lib/admin-auth";
import { listCards, listCategories } from "@/lib/visual-cards/db";
import { VisualCardsClient } from "@/components/visual-cards/VisualCardsClient";
import type { VcCard, VcCategory } from "@/lib/visual-cards/langs";

export const metadata: Metadata = {
  title: "Visual Cards — Bilingual Picture Flashcards for Kids | Visual Schedules",
  description:
    "Free picture flashcards in English, Hindi, Marathi, Punjabi, Gujarati, Tamil and Telugu. Teach first words in two languages, play full screen or download a phone-sized PDF.",
  alternates: { canonical: "https://visualschedule.app/cards" },
};

export const dynamic = "force-dynamic";

export default async function VisualCardsPage() {
  const env = getEnv();
  let categories: VcCategory[] = [];
  let cards: VcCard[] = [];
  const isAdmin = await requireAdmin(env);
  if (env.DB) {
    try {
      [categories, cards] = await Promise.all([listCategories(env.DB), listCards(env.DB, { withMediaOnly: !isAdmin })]);
      if (!isAdmin) {
        categories = categories.filter((c) => c.withMedia > 0).map((c) => ({ ...c, total: c.withMedia }));
      }
    } catch {}
  }
  return (
    <div className="h-dvh flex flex-col bg-bg">
      <SiteTopBar />
      <VisualCardsClient categories={categories} cards={cards} isAdmin={isAdmin} />
    </div>
  );
}

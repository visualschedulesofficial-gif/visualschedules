import { VC_LANG_CODES, cleanLabels, type VcCard, type VcCategory, type VcLabels } from "./langs";
import { WORD_BANK, bankWords, bankLookup, rowToLabels } from "./words";

const STARTER_PICTURES: [string, string][] = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"].map(
  (w, i) => [`numbers-${w}`, `/visual-cards/numbers/${i + 1}.svg`]
);

// Bump when the word bank grows, so the admin page adds the new words once.
const STARTER_VERSION = "2";

// Tables are created on first use, like leads and the course: this database
// was built from setup-database.sql, so the migration runner can't be relied
// on (see deploy.yml).
export async function ensureVcTables(db: any) {
  await db.batch([
    db.prepare(
      `CREATE TABLE IF NOT EXISTS vc_categories (
         id TEXT PRIMARY KEY,
         labels TEXT NOT NULL,
         emoji TEXT NOT NULL DEFAULT '',
         sort INTEGER NOT NULL DEFAULT 0,
         created_at TEXT NOT NULL DEFAULT (datetime('now'))
       )`
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS vc_cards (
         id TEXT PRIMARY KEY,
         category_id TEXT NOT NULL,
         labels TEXT NOT NULL,
         media_url TEXT,
         media_type TEXT,
         poster_url TEXT,
         sort INTEGER NOT NULL DEFAULT 0,
         created_at TEXT NOT NULL DEFAULT (datetime('now')),
         updated_at TEXT NOT NULL DEFAULT (datetime('now'))
       )`
    ),
    db.prepare(`CREATE INDEX IF NOT EXISTS vc_cards_cat ON vc_cards (category_id, sort)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS vc_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`),
    // Every translation ever made or corrected, keyed by the English word, so
    // the same word is never sent to an AI twice.
    db.prepare(
      `CREATE TABLE IF NOT EXISTS vc_translations (
         en TEXT PRIMARY KEY,
         labels TEXT NOT NULL,
         source TEXT NOT NULL DEFAULT 'manual',
         updated_at TEXT NOT NULL DEFAULT (datetime('now'))
       )`
    ),
  ]);
}

function parse(s: any): VcLabels {
  try {
    return cleanLabels(JSON.parse(s || "{}"));
  } catch {
    return {};
  }
}

export function slug(s: string): string {
  return (s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "item";
}

export async function listCategories(db: any): Promise<VcCategory[]> {
  await ensureVcTables(db);
  const { results } = await db
    .prepare(
      `SELECT c.id, c.labels, c.emoji, c.sort,
         (SELECT COUNT(*) FROM vc_cards k WHERE k.category_id = c.id) AS total,
         (SELECT COUNT(*) FROM vc_cards k WHERE k.category_id = c.id AND k.media_url IS NOT NULL) AS with_media,
         (SELECT COALESCE(k.poster_url, k.media_url) FROM vc_cards k
            WHERE k.category_id = c.id AND k.media_url IS NOT NULL ORDER BY k.sort, k.created_at LIMIT 1) AS cover
       FROM vc_categories c ORDER BY c.sort, c.created_at`
    )
    .all();
  return (results || []).map((r: any) => ({
    id: r.id,
    labels: parse(r.labels),
    emoji: r.emoji || "",
    sort: r.sort || 0,
    total: r.total || 0,
    withMedia: r.with_media || 0,
    cover: r.cover || null,
  }));
}

export async function listCards(db: any, opts: { categoryId?: string; withMediaOnly?: boolean } = {}): Promise<VcCard[]> {
  await ensureVcTables(db);
  const where: string[] = [];
  const binds: any[] = [];
  if (opts.categoryId) {
    where.push("category_id = ?");
    binds.push(opts.categoryId);
  }
  if (opts.withMediaOnly) where.push("media_url IS NOT NULL");
  const sql = `SELECT * FROM vc_cards ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY category_id, sort, created_at`;
  const { results } = await db.prepare(sql).bind(...binds).all();
  return (results || []).map((r: any) => ({
    id: r.id,
    categoryId: r.category_id,
    labels: parse(r.labels),
    mediaUrl: r.media_url || null,
    mediaType: r.media_type || null,
    posterUrl: r.poster_url || null,
    sort: r.sort || 0,
  }));
}

export async function saveCategory(db: any, input: { id?: string; labels: VcLabels; emoji?: string; sort?: number }) {
  await ensureVcTables(db);
  const labels = cleanLabels(input.labels);
  if (!labels.en) throw new Error("English name is required");
  const id = input.id || `${slug(labels.en)}-${Date.now().toString(36)}`;
  const sort = Number.isFinite(input.sort) ? Number(input.sort) : 1000;
  await db
    .prepare(
      `INSERT INTO vc_categories (id, labels, emoji, sort) VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET labels = excluded.labels, emoji = excluded.emoji, sort = excluded.sort`
    )
    .bind(id, JSON.stringify(labels), (input.emoji || "").slice(0, 8), sort)
    .run();
  await remember(db, labels, "manual");
  return id;
}

export async function deleteCategory(db: any, id: string) {
  await ensureVcTables(db);
  await db.batch([
    db.prepare("DELETE FROM vc_cards WHERE category_id = ?").bind(id),
    db.prepare("DELETE FROM vc_categories WHERE id = ?").bind(id),
  ]);
}

export async function saveCard(
  db: any,
  input: { id?: string; categoryId: string; labels: VcLabels; mediaUrl?: string | null; mediaType?: string | null; posterUrl?: string | null; sort?: number }
) {
  await ensureVcTables(db);
  const labels = cleanLabels(input.labels);
  if (!labels.en) throw new Error("English word is required");
  if (!input.categoryId) throw new Error("Category is required");
  const id = input.id || `${input.categoryId.slice(0, 24)}-${slug(labels.en)}-${Date.now().toString(36)}`;
  const mediaType = ["image", "gif", "video"].includes(String(input.mediaType)) ? input.mediaType : null;
  const url = (u: any) => (typeof u === "string" && /^(\/api\/images\/|\/visual-cards\/|https:\/\/)/.test(u) ? u.slice(0, 500) : null);
  const mediaUrl = url(input.mediaUrl);
  let sort = Number(input.sort);
  if (!Number.isFinite(sort)) {
    const row = await db.prepare("SELECT COALESCE(MAX(sort), 0) + 1 AS n FROM vc_cards WHERE category_id = ?").bind(input.categoryId).first();
    sort = row?.n || 1;
  }
  await db
    .prepare(
      `INSERT INTO vc_cards (id, category_id, labels, media_url, media_type, poster_url, sort) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET category_id = excluded.category_id, labels = excluded.labels,
         media_url = excluded.media_url, media_type = excluded.media_type, poster_url = excluded.poster_url,
         sort = excluded.sort, updated_at = datetime('now')`
    )
    .bind(id, input.categoryId, JSON.stringify(labels), mediaUrl, mediaUrl ? mediaType : null, mediaUrl ? url(input.posterUrl) : null, sort)
    .run();
  await remember(db, labels, "manual");
  return id;
}

export async function deleteCard(db: any, id: string) {
  await ensureVcTables(db);
  await db.prepare("DELETE FROM vc_cards WHERE id = ?").bind(id).run();
}

// Adds the starter categories and words. Safe to run again: existing
// categories, cards and pictures are never touched.
export async function seedStarter(db: any): Promise<{ categories: number; cards: number }> {
  await ensureVcTables(db);
  const stmts: any[] = [];
  let cards = 0;
  WORD_BANK.forEach((cat, ci) => {
    stmts.push(
      db.prepare("INSERT OR IGNORE INTO vc_categories (id, labels, emoji, sort) VALUES (?, ?, ?, ?)")
        .bind(cat.id, JSON.stringify(rowToLabels(cat.name)), cat.emoji, ci + 1)
    );
    bankWords(cat).forEach((w, wi) => {
      cards++;
      stmts.push(
        db.prepare("INSERT OR IGNORE INTO vc_cards (id, category_id, labels, sort) VALUES (?, ?, ?, ?)")
          .bind(`${cat.id}-${slug(w.en)}`, cat.id, JSON.stringify(w), wi + 1)
      );
    });
  });
  // Ready-made counting pictures (1 red circle, 2 red circles…). Only fills
  // cards that have no picture, so an admin's own upload always wins.
  STARTER_PICTURES.forEach(([id, url]) => {
    stmts.push(
      db.prepare("UPDATE vc_cards SET media_url = ?, media_type = 'image' WHERE id = ? AND media_url IS NULL").bind(url, id)
    );
  });
  for (let i = 0; i < stmts.length; i += 90) await db.batch(stmts.slice(i, i + 90));
  return { categories: WORD_BANK.length, cards };
}

// Runs from the admin page: the starter set appears by itself, and words added
// to the bank in later versions are added once. Cards that exist are untouched.
export async function ensureStarter(db: any): Promise<boolean> {
  await ensureVcTables(db);
  const row = await db.prepare("SELECT value FROM vc_meta WHERE key = 'starter_version'").first();
  if (row?.value === STARTER_VERSION) return false;
  await seedStarter(db);
  await db
    .prepare("INSERT INTO vc_meta (key, value) VALUES ('starter_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(STARTER_VERSION)
    .run();
  return true;
}

async function remember(db: any, labels: VcLabels, source: string) {
  const en = (labels.en || "").trim().toLowerCase();
  const filled = VC_LANG_CODES.filter((c) => labels[c]).length;
  if (!en || filled < 2) return;
  try {
    await db
      .prepare(
        `INSERT INTO vc_translations (en, labels, source) VALUES (?, ?, ?)
         ON CONFLICT(en) DO UPDATE SET labels = excluded.labels, source = excluded.source, updated_at = datetime('now')`
      )
      .bind(en, JSON.stringify(labels), source)
      .run();
  } catch {}
}

const AI_LANGS: Record<string, string> = { hi: "Hindi", mr: "Marathi", pa: "Punjabi", gu: "Gujarati", ta: "Tamil", te: "Telugu" };

// Cheapest source first. AI runs only for a word nobody has translated
// before, and the result is stored so that word never costs a call again.
export async function translateWord(db: any, env: any, english: string): Promise<{ labels: VcLabels; source: string }> {
  await ensureVcTables(db);
  const en = english.trim().slice(0, 80);
  const key = en.toLowerCase();
  if (!key) return { labels: {}, source: "none" };

  const saved = await db.prepare("SELECT labels FROM vc_translations WHERE en = ?").bind(key).first();
  if (saved?.labels) return { labels: { ...parse(saved.labels), en }, source: "saved" };

  const bank = bankLookup(key);
  if (bank) return { labels: { ...cleanLabels(bank), en }, source: "word bank" };

  try {
    const card = await db
      .prepare("SELECT card_id FROM card_translations WHERE lang = 'en' AND LOWER(label) = ? LIMIT 1")
      .bind(key)
      .first();
    if (card?.card_id) {
      const { results } = await db
        .prepare("SELECT lang, label FROM card_translations WHERE card_id = ?")
        .bind(card.card_id)
        .all();
      const labels: Record<string, string> = { en };
      for (const r of results || []) if (AI_LANGS[r.lang]) labels[r.lang] = r.label;
      if (Object.keys(labels).length >= 4) {
        const clean = cleanLabels(labels);
        await remember(db, clean, "schedule cards");
        return { labels: clean, source: "schedule cards" };
      }
    }
  } catch {}

  const ai = (await claudeOnce(en, env)) || (await workersAi(en, env));
  const labels = cleanLabels({ ...ai, en });
  if (Object.keys(labels).length > 1) await remember(db, labels, "ai");
  return { labels, source: Object.keys(labels).length > 1 ? "ai (saved for next time)" : "none" };
}

async function claudeOnce(en: string, env: any): Promise<Record<string, string> | null> {
  if (!env.ANTHROPIC_API_KEY) return null;
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: "claude-haiku-4-5",
        max_tokens: 400,
        system:
          "You translate flashcard words for parents teaching young children their first words. Give the simplest everyday spoken word a parent says to a small child, in native script, no romanization. Reply with ONLY a JSON object mapping language code to word.",
        messages: [
          {
            role: "user",
            content: `Word (English): "${en}"\nLanguages: ${Object.entries(AI_LANGS).map(([c, n]) => `${c} = ${n}`).join(", ")}`,
          },
        ],
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return null;
    const data: any = await res.json();
    const parsed = JSON.parse((data?.content?.[0]?.text || "").replace(/```json|```/g, "").trim());
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

async function workersAi(en: string, env: any): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  if (!env.AI) return out;
  await Promise.allSettled(
    Object.entries(AI_LANGS).map(async ([code, name]) => {
      const r = await env.AI.run("@cf/meta/llama-3.1-8b-instruct", {
        messages: [
          {
            role: "system",
            content:
              "Translate one word for a child's flashcard into the target language. Use the simplest everyday spoken word, native script only. Reply with ONLY the word.",
          },
          { role: "user", content: `Translate to ${name}: ${en}` },
        ],
        max_tokens: 30,
      });
      const t = String(r?.response || "").trim().replace(/^["'“”]+|["'“”.]+$/g, "");
      if (t && t.length <= 40 && !/translat|sorry|cannot/i.test(t)) out[code] = t;
    })
  );
  return out;
}

// What a viewer may see: families get only cards that have a picture or video;
// admins get everything so they can check the set while it is being built.
export async function loadVisibleCards(db: any, isAdmin: boolean): Promise<{ categories: VcCategory[]; cards: VcCard[] }> {
  let [categories, cards] = await Promise.all([listCategories(db), listCards(db, { withMediaOnly: !isAdmin })]);
  if (!isAdmin) categories = categories.filter((c) => c.withMedia > 0).map((c) => ({ ...c, total: c.withMedia }));
  return { categories, cards };
}

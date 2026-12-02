"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { VC_LANGS, type VcCard, type VcCategory, type VcLabels } from "@/lib/visual-cards/langs";
import { CardMedia, VC_FONT, tintFor, useIndicFonts } from "@/components/visual-cards/vc-shared";
import { shrinkFile } from "@/lib/image-resize";

type Media = { mediaUrl: string | null; mediaType: VcCard["mediaType"]; posterUrl: string | null };

async function api(body: any) {
  const res = await fetch("/api/admin/visual-cards", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d.error || "Something went wrong");
  return d;
}

async function uploadOne(file: File | Blob, name: string): Promise<{ url: string; kind: string }> {
  const fd = new FormData();
  fd.append("file", file, name);
  const res = await fetch("/api/admin/visual-cards/upload", { method: "POST", body: fd });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d.error || "Upload failed");
  return d;
}

// The poster is grabbed from the local file before upload, so it never hits
// cross-origin limits; it is what the grid and the PDF show for a video.
function videoPoster(file: File): Promise<Blob | null> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    const url = URL.createObjectURL(file);
    const done = (b: Blob | null) => {
      URL.revokeObjectURL(url);
      resolve(b);
    };
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.src = url;
    v.onloadeddata = () => {
      v.currentTime = Math.min(0.5, (v.duration || 1) / 2);
    };
    v.onseeked = () => {
      const scale = Math.min(1, 1000 / Math.max(v.videoWidth, v.videoHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(v.videoWidth * scale);
      c.height = Math.round(v.videoHeight * scale);
      c.getContext("2d")?.drawImage(v, 0, 0, c.width, c.height);
      c.toBlob((b) => done(b), "image/webp", 0.85);
    };
    v.onerror = () => done(null);
    setTimeout(() => done(null), 15000);
  });
}

async function uploadMedia(file: File): Promise<Media> {
  if (file.type.startsWith("video/")) {
    const poster = await videoPoster(file);
    const posterUrl = poster ? (await uploadOne(poster, "poster.webp")).url : null;
    const v = await uploadOne(file, file.name);
    return { mediaUrl: v.url, mediaType: "video", posterUrl };
  }
  if (file.type === "image/gif") {
    const g = await uploadOne(file, file.name);
    return { mediaUrl: g.url, mediaType: "gif", posterUrl: null };
  }
  const small = await shrinkFile(file, 1200);
  const r = await uploadOne(small, small.name);
  return { mediaUrl: r.url, mediaType: "image", posterUrl: null };
}

const btn = "h-9 px-3 text-[12px] font-semibold rounded-lg border transition-colors disabled:opacity-50";
const btnDark = `${btn} bg-ink text-white border-ink hover:bg-[#333]`;
const btnLight = `${btn} bg-white text-ink border-border hover:bg-surface-hover`;
const input = "w-full h-10 px-3 rounded-lg border border-input-border bg-white text-[15px] text-ink";

export default function AdminVisualCardsPage() {
  useIndicFonts();
  const [categories, setCategories] = useState<VcCategory[]>([]);
  const [cards, setCards] = useState<VcCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [catId, setCatId] = useState<string | null>(null);
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [editCard, setEditCard] = useState<Partial<VcCard> | null>(null);
  const [editCat, setEditCat] = useState<Partial<VcCategory> | null>(null);
  const quickInput = useRef<HTMLInputElement>(null);
  const quickTarget = useRef<VcCard | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/visual-cards", { cache: "no-store" });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Could not load");
      setCategories(d.categories || []);
      setCards(d.cards || []);
      setCatId((cur) => cur ?? d.categories?.[0]?.id ?? null);
    } catch (e: any) {
      setMsg(e.message);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const cat = categories.find((c) => c.id === catId) || null;
  const catIndex = categories.findIndex((c) => c.id === catId);
  const shown = useMemo(
    () => cards.filter((c) => c.categoryId === catId && (!onlyMissing || !c.mediaUrl)),
    [cards, catId, onlyMissing]
  );

  const seed = async () => {
    setBusy("seed");
    try {
      const r = await api({ action: "seed" });
      setMsg(`Starter set checked: ${r.categories} categories, ${r.cards} words. Anything missing was added; existing cards and pictures were kept.`);
      await load();
    } catch (e: any) {
      setMsg(e.message);
    }
    setBusy(null);
  };

  const quickUpload = async (file: File) => {
    const c = quickTarget.current;
    if (!c) return;
    setBusy(c.id);
    try {
      const m = await uploadMedia(file);
      await api({ action: "saveCard", card: { ...c, ...m } });
      setCards((all) => all.map((x) => (x.id === c.id ? { ...x, ...m } : x)));
      setCategories((all) =>
        all.map((x) => (x.id === c.categoryId && !c.mediaUrl ? { ...x, withMedia: x.withMedia + 1 } : x))
      );
    } catch (e: any) {
      setMsg(e.message);
    }
    setBusy(null);
  };

  return (
    <div className={VC_FONT}>
      <div className="h-[52px] bg-card border-b border-border flex items-center justify-between px-6 shrink-0 sticky top-0 z-10">
        <span className="text-sm text-ink">Visual Cards</span>
        <div className="flex gap-2">
          <button className={btnLight} onClick={seed} disabled={busy === "seed"}>
            {busy === "seed" ? "Adding…" : "Add starter words"}
          </button>
          <a href="/cards" target="_blank" className={`${btnLight} flex items-center no-underline`}>Open Visual Cards ↗</a>
        </div>
      </div>

      {msg && (
        <div className="mx-6 mt-4 px-4 py-2.5 rounded-lg bg-accent-soft text-[13px] text-ink flex justify-between gap-4">
          <span>{msg}</span>
          <button onClick={() => setMsg("")} className="text-ink-2" aria-label="Dismiss">✕</button>
        </div>
      )}

      {loading ? (
        <p className="p-6 text-ink-3 text-sm">Loading…</p>
      ) : !categories.length ? (
        <div className="m-6 p-8 bg-white border border-border rounded-xl text-center">
          <p className="text-[16px] text-ink font-semibold">No categories yet</p>
          <p className="text-[13px] text-ink-2 mt-1 mb-4">
            Add the starter set: 28 categories and about 545 first words, already in all 7 languages. Then add pictures one by one.
          </p>
          <div className="flex gap-2 justify-center">
            <button className={btnDark} onClick={seed} disabled={busy === "seed"}>Add starter words</button>
            <button className={btnLight} onClick={() => setEditCat({ labels: {}, emoji: "" })}>+ New category</button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-[240px_1fr] gap-6 p-6 items-start">
          <div className="bg-white border border-border rounded-xl overflow-hidden">
            <div className="max-h-[calc(100dvh-170px)] overflow-y-auto">
              {categories.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setCatId(c.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-left border-b border-border last:border-0 ${
                    c.id === catId ? "bg-accent-soft" : "hover:bg-surface-hover"
                  }`}
                >
                  <span className="text-[20px] w-7 text-center">{c.emoji || "🗂️"}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[13px] font-semibold text-ink truncate">{c.labels.en}</span>
                    <span className="block text-[11px] text-ink-2">{c.withMedia}/{c.total} with pictures</span>
                  </span>
                </button>
              ))}
            </div>
            <button className="w-full h-11 text-[13px] font-semibold text-accent border-t border-border hover:bg-surface-hover" onClick={() => setEditCat({ labels: {}, emoji: "" })}>
              + New category
            </button>
          </div>

          {cat && (
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3 mb-4">
                <h2 className="text-[22px] font-bold text-ink">{cat.emoji} {cat.labels.en}</h2>
                <span className="text-[14px] text-ink-2">{cat.labels.hi}</span>
                <div className="ml-auto flex flex-wrap gap-2">
                  <label className="flex items-center gap-2 text-[12px] text-ink-2 mr-2 cursor-pointer">
                    <input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} />
                    Only cards without pictures
                  </label>
                  <button className={btnLight} onClick={() => setEditCat(cat)}>Edit category</button>
                  <button className={btnDark} onClick={() => setEditCard({ categoryId: cat.id, labels: {} })}>+ Add card</button>
                </div>
              </div>

              <div className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3">
                {shown.map((c) => (
                  <div key={c.id} className="bg-white border border-border rounded-xl p-2 flex flex-col">
                    {c.mediaUrl ? (
                      <button className="aspect-square rounded-lg overflow-hidden flex items-center justify-center" style={{ background: tintFor(catIndex) }} onClick={() => setEditCard(c)}>
                        <CardMedia card={c} className="w-full h-full p-1" play={false} />
                      </button>
                    ) : (
                      <button
                        className="aspect-square rounded-lg border-2 border-dashed border-input-border flex flex-col items-center justify-center gap-1 text-[12px] font-semibold text-accent hover:bg-accent-soft disabled:opacity-60"
                        disabled={busy === c.id}
                        onClick={() => {
                          quickTarget.current = c;
                          quickInput.current?.click();
                        }}
                      >
                        <span className="text-[26px] leading-none">{busy === c.id ? "⏳" : "＋"}</span>
                        {busy === c.id ? "Uploading…" : "Add picture / video"}
                      </button>
                    )}
                    <button className="text-left mt-2 px-1" onClick={() => setEditCard(c)}>
                      <span className="block text-[14px] font-bold text-ink truncate">{c.labels.en}</span>
                      <span className="block text-[12px] text-ink-2 truncate">
                        {[c.labels.hi, c.labels.mr].filter(Boolean).join(" · ")}
                      </span>
                      <span className="block text-[11px] text-ink-3 mt-0.5">
                        {c.mediaType === "video" ? "Video" : c.mediaType === "gif" ? "GIF" : c.mediaUrl ? "Picture" : "No picture yet"} · Edit
                      </span>
                    </button>
                  </div>
                ))}
                <button
                  className="min-h-[200px] rounded-xl border-2 border-dashed border-border text-[13px] font-semibold text-ink-2 hover:bg-surface-hover"
                  onClick={() => setEditCard({ categoryId: cat.id, labels: {} })}
                >
                  + Add card
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <input
        ref={quickInput}
        type="file"
        accept="image/*,video/mp4,video/webm,video/quicktime"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) quickUpload(f);
        }}
      />

      {editCard && (
        <CardEditor
          initial={editCard}
          categories={categories}
          onClose={() => setEditCard(null)}
          onSaved={async () => {
            setEditCard(null);
            await load();
          }}
        />
      )}
      {editCat && (
        <CategoryEditor
          initial={editCat}
          nextSort={categories.length + 1}
          onClose={() => setEditCat(null)}
          onSaved={async (id) => {
            setEditCat(null);
            if (id) setCatId(id);
            else setCatId(null);
            await load();
          }}
        />
      )}
    </div>
  );
}

function LabelFields({ labels, setLabels, enLabel }: { labels: VcLabels; setLabels: (l: VcLabels) => void; enLabel: string }) {
  const [state, setState] = useState("");
  const fill = async () => {
    if (!labels.en?.trim()) return;
    setState("Looking up…");
    try {
      const r = await api({ action: "translate", word: labels.en });
      // Fill only the empty boxes, so anything already typed by hand is kept.
      const typed = Object.fromEntries(Object.entries(labels).filter(([, v]) => v?.trim()));
      setLabels({ ...r.labels, ...typed });
      setState(r.source === "none" ? "No translation found — please type them." : `Filled from ${r.source}. Check and correct if needed.`);
    } catch (e: any) {
      setState(e.message);
    }
  };
  return (
    <div>
      <label className="block text-[12px] font-semibold text-ink-2 mb-1">{enLabel}</label>
      <div className="flex gap-2">
        <input className={input} value={labels.en || ""} onChange={(e) => setLabels({ ...labels, en: e.target.value })} placeholder="e.g. papaya" />
        <button type="button" className={`${btnDark} h-10 whitespace-nowrap`} onClick={fill} disabled={!labels.en?.trim()}>
          Fill languages
        </button>
      </div>
      <p className="text-[11px] text-ink-3 mt-1 min-h-[16px]">{state || "Word bank and saved words are used first — AI only for brand-new words, once."}</p>
      <div className="grid grid-cols-2 gap-2 mt-2">
        {VC_LANGS.filter((l) => l.code !== "en").map((l) => (
          <div key={l.code}>
            <label className="block text-[11px] text-ink-2 mb-0.5">{l.name} · {l.native}</label>
            <input className={input} value={labels[l.code] || ""} onChange={(e) => setLabels({ ...labels, [l.code]: e.target.value })} />
          </div>
        ))}
      </div>
    </div>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[500] bg-[rgba(28,27,25,0.55)] flex items-center justify-center p-4" onClick={onClose}>
      <div className={`bg-white rounded-2xl w-full max-w-[640px] max-h-[92dvh] overflow-y-auto p-6 ${VC_FONT}`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-[17px] font-bold text-ink">{title}</h3>
          <button onClick={onClose} className="w-9 h-9 rounded-full hover:bg-surface-hover" aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function CardEditor({
  initial,
  categories,
  onClose,
  onSaved,
}: {
  initial: Partial<VcCard>;
  categories: VcCategory[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [labels, setLabels] = useState<VcLabels>(initial.labels || {});
  const [categoryId, setCategoryId] = useState(initial.categoryId || categories[0]?.id || "");
  const [media, setMedia] = useState<Media>({
    mediaUrl: initial.mediaUrl || null,
    mediaType: initial.mediaType || null,
    posterUrl: initial.posterUrl || null,
  });
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const pick = async (f: File) => {
    setBusy(f.type.startsWith("video/") ? "Uploading video…" : "Uploading…");
    setErr("");
    try {
      setMedia(await uploadMedia(f));
    } catch (e: any) {
      setErr(e.message);
    }
    setBusy("");
  };

  const save = async () => {
    setBusy("Saving…");
    setErr("");
    try {
      await api({ action: "saveCard", card: { id: initial.id, categoryId, labels, ...media, sort: initial.sort } });
      onSaved();
    } catch (e: any) {
      setErr(e.message);
      setBusy("");
    }
  };

  const remove = async () => {
    if (!initial.id || !confirm(`Delete the card "${labels.en}"?`)) return;
    setBusy("Deleting…");
    try {
      await api({ action: "deleteCard", id: initial.id });
      onSaved();
    } catch (e: any) {
      setErr(e.message);
      setBusy("");
    }
  };

  return (
    <Modal title={initial.id ? "Edit card" : "New card"} onClose={onClose}>
      <div className="grid grid-cols-[180px_1fr] gap-5 max-sm:grid-cols-1">
        <div>
          <div className="aspect-square rounded-xl bg-bg-muted flex items-center justify-center overflow-hidden">
            {media.mediaUrl ? (
              <CardMedia card={{ id: "p", categoryId, labels, sort: 0, ...media }} className="w-full h-full" />
            ) : (
              <span className="text-[12px] text-ink-3 text-center px-3">Picture, GIF or short video</span>
            )}
          </div>
          <button className={`${btnLight} w-full mt-2`} onClick={() => fileRef.current?.click()} disabled={!!busy}>
            {media.mediaUrl ? "Replace media" : "Add picture or video"}
          </button>
          {media.mediaUrl && (
            <button className="w-full mt-1 text-[12px] text-[#C53030] h-8" onClick={() => setMedia({ mediaUrl: null, mediaType: null, posterUrl: null })}>
              Remove media
            </button>
          )}
          <p className="text-[11px] text-ink-3 mt-1">Videos: keep it short (a few seconds), under 25 MB. They play silently on a loop.</p>
          <input
            ref={fileRef}
            type="file"
            accept="image/*,video/mp4,video/webm,video/quicktime"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) pick(f);
            }}
          />
        </div>
        <div>
          <LabelFields labels={labels} setLabels={setLabels} enLabel="English word" />
          <label className="block text-[12px] font-semibold text-ink-2 mt-3 mb-1">Category</label>
          <select className={input} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.emoji} {c.labels.en}</option>
            ))}
          </select>
        </div>
      </div>
      {err && <p className="text-[13px] text-[#C53030] mt-3">{err}</p>}
      <div className="flex items-center gap-2 mt-5">
        {initial.id && <button className={`${btnLight} text-[#C53030]`} onClick={remove} disabled={!!busy}>Delete</button>}
        <span className="ml-auto text-[12px] text-ink-2">{busy}</span>
        <button className={btnLight} onClick={onClose}>Cancel</button>
        <button className={btnDark} onClick={save} disabled={!!busy || !labels.en?.trim() || !categoryId}>Save card</button>
      </div>
    </Modal>
  );
}

function CategoryEditor({
  initial,
  nextSort,
  onClose,
  onSaved,
}: {
  initial: Partial<VcCategory>;
  nextSort: number;
  onClose: () => void;
  onSaved: (id: string | null) => void;
}) {
  const [labels, setLabels] = useState<VcLabels>(initial.labels || {});
  const [emoji, setEmoji] = useState(initial.emoji || "");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  const save = async () => {
    setBusy("Saving…");
    try {
      const r = await api({ action: "saveCategory", category: { id: initial.id, labels, emoji, sort: initial.sort ?? nextSort } });
      onSaved(r.id);
    } catch (e: any) {
      setErr(e.message);
      setBusy("");
    }
  };

  const remove = async () => {
    if (!initial.id || !confirm(`Delete "${labels.en}" and all ${initial.total ?? 0} of its cards? This can't be undone.`)) return;
    setBusy("Deleting…");
    try {
      await api({ action: "deleteCategory", id: initial.id });
      onSaved(null);
    } catch (e: any) {
      setErr(e.message);
      setBusy("");
    }
  };

  return (
    <Modal title={initial.id ? "Edit category" : "New category"} onClose={onClose}>
      <LabelFields labels={labels} setLabels={setLabels} enLabel="Category name (English)" />
      <label className="block text-[12px] font-semibold text-ink-2 mt-3 mb-1">Emoji (shown until pictures are added)</label>
      <input className={`${input} w-24`} value={emoji} onChange={(e) => setEmoji(e.target.value)} placeholder="🍎" />
      {err && <p className="text-[13px] text-[#C53030] mt-3">{err}</p>}
      <div className="flex items-center gap-2 mt-5">
        {initial.id && <button className={`${btnLight} text-[#C53030]`} onClick={remove} disabled={!!busy}>Delete category</button>}
        <span className="ml-auto text-[12px] text-ink-2">{busy}</span>
        <button className={btnLight} onClick={onClose}>Cancel</button>
        <button className={btnDark} onClick={save} disabled={!!busy || !labels.en?.trim()}>Save</button>
      </div>
    </Modal>
  );
}

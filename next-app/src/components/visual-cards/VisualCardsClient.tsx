"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { VC_LANGS, labelFor, type VcCard, type VcCategory, type VcLang } from "@/lib/visual-cards/langs";
import { CardMedia, LangPicker, VC_FONT, makeCardsPdf, speak, tintFor, useIndicFonts } from "./vc-shared";

const PREF_KEY = "vc_langs";
const HIDE_KEY = "vc_hide";

export function VisualCardsClient({
  categories,
  cards,
  isAdmin,
  embedded = false,
}: {
  categories: VcCategory[];
  cards: VcCard[];
  isAdmin: boolean;
  // Inside the mobile app shell, which already scrolls and pads its tabs.
  embedded?: boolean;
}) {
  useIndicFonts();
  const [lang1, setLang1] = useState<VcLang>("en");
  const [lang2, setLang2] = useState<VcLang | "">("hi");
  const [catId, setCatId] = useState<string | null>(null);
  const [playAt, setPlayAt] = useState<number | null>(null);
  const [pdfState, setPdfState] = useState("");

  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem(PREF_KEY) || "null");
      if (p?.l1) setLang1(p.l1);
      if (p && "l2" in p) setLang2(p.l2);
    } catch {}
    const c = new URLSearchParams(window.location.search).get("c");
    if (c && categories.some((x) => x.id === c)) setCatId(c);
  }, [categories]);

  const setLangs = (l1: VcLang, l2: VcLang | "") => {
    setLang1(l1);
    setLang2(l2);
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify({ l1, l2 }));
    } catch {}
  };

  const openCat = (id: string | null) => {
    setCatId(id);
    setPlayAt(null);
    try {
      const u = new URL(window.location.href);
      if (id) u.searchParams.set("c", id);
      else u.searchParams.delete("c");
      window.history.replaceState(null, "", u);
    } catch {}
    const el = document.getElementById("vc-scroll");
    (embedded ? el?.parentElement : el)?.scrollTo({ top: 0 });
  };

  const catIndex = categories.findIndex((c) => c.id === catId);
  const cat = catIndex >= 0 ? categories[catIndex] : null;
  const catCards = useMemo(() => (cat ? cards.filter((c) => c.categoryId === cat.id) : []), [cards, cat]);

  const downloadPdf = async () => {
    if (!cat || !catCards.length || pdfState) return;
    setPdfState("Getting ready…");
    try {
      await makeCardsPdf(catCards, cat, tintFor(catIndex), lang1, lang2, (d, t) => setPdfState(`Making PDF ${d}/${t}`));
      setPdfState("");
    } catch {
      setPdfState("Couldn't make the PDF — please try again.");
      setTimeout(() => setPdfState(""), 4000);
    }
  };

  return (
    <div id="vc-scroll" className={`${embedded ? "" : "flex-1 min-h-0 overflow-y-auto"} ${VC_FONT}`}>
      <div className={embedded ? "" : "max-w-[1240px] mx-auto px-4 md:px-8 py-6 md:py-10"}>
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-6">
          <div className="min-w-0">
            {cat ? (
              <button onClick={() => openCat(null)} className="h-10 -ml-1 px-2 mb-1 text-[15px] font-semibold text-accent flex items-center gap-1.5 rounded-lg hover:bg-accent-soft">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M15 18l-6-6 6-6" /></svg>
                All categories
              </button>
            ) : (
              <p className="text-[14px] font-semibold text-accent mb-1">Teach first words in two languages</p>
            )}
            <h1 className={`${embedded ? "font-sans font-bold text-[26px]" : "font-serif text-[30px] md:text-[40px]"} leading-[1.1] text-ink`}>
              {cat ? `${cat.emoji} ${labelFor(cat.labels, lang1)}` : "Visual Cards"}
            </h1>
            {cat && lang2 && <p className="text-[18px] font-semibold text-ink-2 mt-1">{labelFor(cat.labels, lang2)}</p>}
          </div>
          <LangPicker lang1={lang1} lang2={lang2} onChange={setLangs} />
        </div>

        {isAdmin && (
          <p className="mb-5 text-[13px] text-ink-2 bg-badge-paid-bg rounded-xl px-4 py-2.5">
            Admin view: cards without a picture are shown here with an emoji. Families only see cards that have a picture or video.{" "}
            <a href="/admin/visual-cards" className="font-semibold text-accent underline">Manage cards</a>
          </p>
        )}

        {!cat && (
          categories.length ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-5">
              {categories.map((c, i) => (
                <button
                  key={c.id}
                  onClick={() => openCat(c.id)}
                  className="group text-left rounded-[22px] p-3 pb-4 transition-transform hover:-translate-y-0.5 focus-visible:outline-3 focus-visible:outline-accent"
                  style={{ background: tintFor(i) }}
                >
                  <div className="aspect-square rounded-[16px] bg-white flex items-center justify-center overflow-hidden">
                    {c.cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.cover} alt="" className="w-full h-full object-contain p-3" loading="lazy" />
                    ) : (
                      <span className="text-[64px] leading-none" aria-hidden>{c.emoji || "🗂️"}</span>
                    )}
                  </div>
                  <p className="mt-3 text-[19px] font-bold text-ink leading-tight">{labelFor(c.labels, lang1)}</p>
                  {lang2 && <p className="text-[15px] font-semibold text-ink-2 leading-tight">{labelFor(c.labels, lang2)}</p>}
                  <p className="text-[13px] text-ink-2 mt-1">{isAdmin ? `${c.withMedia}/${c.total} with pictures` : `${c.total} card${c.total === 1 ? "" : "s"}`}</p>
                </button>
              ))}
            </div>
          ) : (
            <div className="rounded-[22px] bg-white border border-border p-10 text-center">
              <p className="text-[18px] font-semibold text-ink">New cards are on their way.</p>
              <p className="text-[15px] text-ink-2 mt-1">Check back soon for fruits, animals, actions and more.</p>
            </div>
          )
        )}

        {cat && (
          <>
            <div className="flex flex-wrap gap-2 mb-5">
              <button
                onClick={() => setPlayAt(0)}
                disabled={!catCards.length}
                className="h-12 px-6 rounded-full bg-accent-strong text-white font-bold text-[16px] flex items-center gap-2 hover:bg-accent-hover disabled:opacity-40"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
                Play cards
              </button>
              <button
                onClick={downloadPdf}
                disabled={!catCards.length || !!pdfState}
                className="h-12 px-5 rounded-full bg-white border border-input-border text-ink font-bold text-[15px] flex items-center gap-2 hover:bg-surface-hover disabled:opacity-60"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
                {pdfState || "Download PDF (1 card per page)"}
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-5">
              {catCards.map((c, i) => (
                <button
                  key={c.id}
                  onClick={() => setPlayAt(i)}
                  className="text-left rounded-[22px] p-3 pb-4 bg-white border border-border hover:shadow-md transition-shadow focus-visible:outline-3 focus-visible:outline-accent"
                >
                  <div className="aspect-square rounded-[16px] flex items-center justify-center overflow-hidden" style={{ background: tintFor(catIndex) }}>
                    <CardMedia card={c} emoji={cat.emoji} className="w-full h-full p-2" play={false} />
                  </div>
                  <p className="mt-3 text-[20px] font-bold text-ink leading-tight">{labelFor(c.labels, lang1)}</p>
                  {lang2 && <p className="text-[17px] font-semibold text-accent leading-tight">{labelFor(c.labels, lang2)}</p>}
                </button>
              ))}
            </div>
            {!catCards.length && <p className="text-ink-2">No cards in this category yet.</p>}
          </>
        )}
      </div>

      {cat && playAt !== null && catCards.length > 0 && (
        <Player
          cards={catCards}
          start={playAt}
          emoji={cat.emoji}
          tint={tintFor(catIndex)}
          lang1={lang1}
          lang2={lang2}
          onClose={() => setPlayAt(null)}
        />
      )}
    </div>
  );
}

function Player({
  cards,
  start,
  emoji,
  tint,
  lang1,
  lang2,
  onClose,
}: {
  cards: VcCard[];
  start: number;
  emoji: string;
  tint: string;
  lang1: VcLang;
  lang2: VcLang | "";
  onClose: () => void;
}) {
  const [i, setI] = useState(Math.min(start, cards.length - 1));
  // Hidden words turn the cards into a quiz: the child names the picture,
  // then a tap shows the word. Hiding is remembered; showing lasts one card.
  const [hide, setHide] = useState<{ l1: boolean; l2: boolean }>(() => {
    try {
      const h = JSON.parse(localStorage.getItem(HIDE_KEY) || "null");
      return { l1: !!h?.l1, l2: !!h?.l2 };
    } catch {
      return { l1: false, l2: false };
    }
  });
  const [revealed, setRevealed] = useState(false);
  const touchX = useRef<number | null>(null);
  const card = cards[i];
  const w1 = labelFor(card.labels, lang1);
  const w2 = lang2 ? labelFor(card.labels, lang2) : "";
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;
  const show1 = !hide.l1 || revealed;
  const show2 = !hide.l2 || revealed;
  const anyHidden = hide.l1 || (!!lang2 && hide.l2);

  const go = useCallback(
    (d: number) => {
      setRevealed(false);
      setI((x) => Math.max(0, Math.min(cards.length - 1, x + d)));
    },
    [cards.length]
  );

  const toggleHide = (k: "l1" | "l2") => {
    const next = { ...hide, [k]: !hide[k] };
    setHide(next);
    setRevealed(false);
    try {
      localStorage.setItem(HIDE_KEY, JSON.stringify(next));
    } catch {}
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        go(1);
      } else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "Enter" || e.key === "ArrowUp") setRevealed(true);
      else if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [go, onClose]);

  const say = () => {
    try {
      window.speechSynthesis.cancel();
    } catch {}
    speak(w1, lang1);
    if (w2 && lang2) speak(w2, lang2);
  };

  const nav = "w-14 h-14 md:w-16 md:h-16 rounded-full bg-white shadow-md flex items-center justify-center text-ink disabled:opacity-30 hover:scale-105 transition-transform";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Flashcards"
      className={`fixed inset-0 z-[500] flex flex-col ${VC_FONT}`}
      style={{ background: tint }}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
      }}
    >
      <div className="flex items-center justify-between px-4 md:px-8 pt-[max(12px,env(safe-area-inset-top))] h-16 shrink-0">
        <button onClick={onClose} className="w-12 h-12 rounded-full bg-white/80 flex items-center justify-center text-ink" aria-label="Close">
          <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        <span className="text-[16px] font-bold text-ink-2 tabular-nums">{i + 1} / {cards.length}</span>
        {canSpeak ? (
          <button onClick={say} className="w-12 h-12 rounded-full bg-white/80 flex items-center justify-center text-ink" aria-label="Say the word">
            <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 5L6 9H3v6h3l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /></svg>
          </button>
        ) : <span className="w-12" />}
      </div>

      <div className="flex items-center justify-center gap-2 px-4 pb-2 shrink-0 flex-wrap">
        <span className="text-[13px] font-semibold text-ink-2">Show words:</span>
        <WordToggle label={VC_LANGS.find((l) => l.code === lang1)?.native || lang1} on={!hide.l1} onClick={() => toggleHide("l1")} />
        {lang2 && <WordToggle label={VC_LANGS.find((l) => l.code === lang2)?.native || lang2} on={!hide.l2} onClick={() => toggleHide("l2")} />}
      </div>

      <div className="flex-1 min-h-0 flex items-center justify-center gap-3 md:gap-8 px-3 md:px-8 pb-[max(16px,env(safe-area-inset-bottom))]">
        <button className={`${nav} max-md:hidden`} onClick={() => go(-1)} disabled={i === 0} aria-label="Previous card">
          <svg className="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M15 18l-6-6 6-6" /></svg>
        </button>

        <div key={card.id} className="vc-card-in h-full max-h-[880px] w-full max-w-[min(92vw,640px)] bg-white rounded-[32px] shadow-xl flex flex-col items-center p-5 md:p-8 min-h-0">
          <div className="flex-1 min-h-0 w-full flex items-center justify-center">
            <CardMedia card={card} emoji={emoji} className="max-w-full max-h-full w-full h-full" />
          </div>
          <div
            className={`shrink-0 pt-4 text-center w-full ${anyHidden && !revealed ? "cursor-pointer" : ""}`}
            onClick={() => anyHidden && setRevealed(true)}
          >
            {show1 ? (
              <p className="text-[clamp(40px,8vw,76px)] font-bold text-ink leading-[1.1] [text-wrap:balance]">{w1}</p>
            ) : (
              <HiddenWord big />
            )}
            {w2 &&
              (show2 ? (
                <p className="text-[clamp(30px,6vw,56px)] font-bold text-accent leading-[1.15] mt-1 [text-wrap:balance]">{w2}</p>
              ) : (
                <HiddenWord />
              ))}
          </div>
        </div>

        <button className={`${nav} max-md:hidden`} onClick={() => go(1)} disabled={i === cards.length - 1} aria-label="Next card">
          <svg className="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M9 18l6-6-6-6" /></svg>
        </button>
      </div>

      <div className="md:hidden flex justify-center gap-6 pb-[max(18px,env(safe-area-inset-bottom))] shrink-0">
        <button className={nav} onClick={() => go(-1)} disabled={i === 0} aria-label="Previous card">
          <svg className="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <button className={nav} onClick={() => go(1)} disabled={i === cards.length - 1} aria-label="Next card">
          <svg className="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M9 18l6-6-6-6" /></svg>
        </button>
      </div>
    </div>
  );
}

function WordToggle({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`h-10 pl-2.5 pr-3.5 rounded-full text-[14px] font-bold flex items-center gap-1.5 border transition-colors ${
        on ? "bg-white text-ink border-white shadow-sm" : "bg-transparent text-ink-2 border-ink-3/50"
      }`}
    >
      <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {on ? (
          <>
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
            <circle cx="12" cy="12" r="3" />
          </>
        ) : (
          <path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2" />
        )}
      </svg>
      {label}
    </button>
  );
}

function HiddenWord({ big = false }: { big?: boolean }) {
  return (
    <span
      className={`mx-auto flex items-center justify-center rounded-full border-2 border-dashed border-ink-3/60 text-ink-3 font-semibold ${
        big ? "h-[clamp(52px,9vw,84px)] w-[min(80%,360px)] text-[17px]" : "h-[clamp(40px,7vw,64px)] w-[min(70%,300px)] text-[15px] mt-2"
      }`}
    >
      Tap to show
    </span>
  );
}

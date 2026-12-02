"use client";

import { useEffect } from "react";
import { VC_LANGS, VC_TINTS, labelFor, type VcCard, type VcCategory, type VcLang } from "@/lib/visual-cards/langs";

// Inter has no Indic glyphs; without these the labels fall back to whatever
// the device has, which is often thin and hard for a child to read.
const FONT_HREF =
  "https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@600;700&family=Noto+Sans+Gurmukhi:wght@600;700&family=Noto+Sans+Gujarati:wght@600;700&family=Noto+Sans+Tamil:wght@600;700&family=Noto+Sans+Telugu:wght@600;700&display=swap";

export const VC_FONT =
  "font-['Inter','Noto_Sans_Devanagari','Noto_Sans_Gurmukhi','Noto_Sans_Gujarati','Noto_Sans_Tamil','Noto_Sans_Telugu',system-ui,sans-serif]";

export function useIndicFonts() {
  useEffect(() => {
    if (document.querySelector(`link[href="${FONT_HREF}"]`)) return;
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = FONT_HREF;
    document.head.appendChild(l);
  }, []);
}

export function tintFor(index: number) {
  return VC_TINTS[((index % VC_TINTS.length) + VC_TINTS.length) % VC_TINTS.length];
}

export function CardMedia({ card, emoji, className = "", play = true }: { card: VcCard; emoji?: string; className?: string; play?: boolean }) {
  if (!card.mediaUrl) {
    return (
      <div className={`flex items-center justify-center ${className}`}>
        <span className="text-[min(22vw,120px)] leading-none opacity-80" aria-hidden>{emoji || "🖼️"}</span>
      </div>
    );
  }
  if (card.mediaType === "video") {
    if (!play && card.posterUrl) {
      // eslint-disable-next-line @next/next/no-img-element
      return <img src={card.posterUrl} alt="" className={`object-contain ${className}`} loading="lazy" />;
    }
    return (
      <video
        src={card.mediaUrl}
        poster={card.posterUrl || undefined}
        className={`object-contain ${className}`}
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
      />
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={card.mediaUrl} alt={card.labels.en || ""} className={`object-contain ${className}`} loading="lazy" />;
}

export function LangPicker({
  lang1,
  lang2,
  onChange,
}: {
  lang1: VcLang;
  lang2: VcLang | "";
  onChange: (l1: VcLang, l2: VcLang | "") => void;
}) {
  const sel =
    "h-11 pl-3 pr-8 rounded-full border border-input-border bg-white text-[15px] font-semibold text-ink cursor-pointer";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor="vc-l1">First language</label>
      <select id="vc-l1" className={sel} value={lang1} onChange={(e) => onChange(e.target.value as VcLang, lang2 === e.target.value ? "" : lang2)}>
        {VC_LANGS.map((l) => (
          <option key={l.code} value={l.code}>{l.native}{l.code !== "en" ? ` · ${l.name}` : ""}</option>
        ))}
      </select>
      <span className="text-ink-3 text-[14px]">+</span>
      <label className="sr-only" htmlFor="vc-l2">Second language</label>
      <select id="vc-l2" className={sel} value={lang2} onChange={(e) => onChange(lang1, e.target.value as VcLang | "")}>
        <option value="">Only one language</option>
        {VC_LANGS.filter((l) => l.code !== lang1).map((l) => (
          <option key={l.code} value={l.code}>{l.native}{l.code !== "en" ? ` · ${l.name}` : ""}</option>
        ))}
      </select>
    </div>
  );
}

export function speak(text: string, lang: VcLang) {
  try {
    const synth = window.speechSynthesis;
    if (!synth || !text) return;
    const code = VC_LANGS.find((l) => l.code === lang)?.speech || "en-IN";
    const u = new SpeechSynthesisUtterance(text);
    u.lang = code;
    u.rate = 0.8;
    const v = synth.getVoices().find((x) => x.lang?.toLowerCase().startsWith(code.slice(0, 2)));
    if (v) u.voice = v;
    synth.speak(u);
  } catch {}
}

// ── PDF: one card per page, phone-sized (9:16) ──

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(s);
  });
}

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export async function makeCardsPdf(
  cards: VcCard[],
  category: VcCategory,
  tint: string,
  lang1: VcLang,
  lang2: VcLang | "",
  onProgress: (done: number, total: number) => void
) {
  if (!(window as any).html2canvas) await loadScript("https://cdn.jsdelivr.net/npm/html2canvas-pro@1.5.11/dist/html2canvas-pro.min.js");
  if (!(window as any).jspdf) await loadScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js");
  try {
    await (document as any).fonts?.ready;
  } catch {}
  const html2canvas = (window as any).html2canvas;
  const { jsPDF } = (window as any).jspdf;
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: [90, 160], compress: true });

  const stage = document.createElement("div");
  stage.style.cssText = "position:fixed;left:-10000px;top:0;width:540px;height:960px;";
  document.body.appendChild(stage);
  const font = "'Inter','Noto Sans Devanagari','Noto Sans Gurmukhi','Noto Sans Gujarati','Noto Sans Tamil','Noto Sans Telugu',sans-serif";

  try {
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      const pic = c.mediaType === "video" ? c.posterUrl : c.mediaUrl;
      const w1 = esc(labelFor(c.labels, lang1));
      const w2 = lang2 ? esc(labelFor(c.labels, lang2)) : "";
      stage.innerHTML = `
        <div style="width:540px;height:960px;background:${tint};padding:34px;box-sizing:border-box;font-family:${font};display:flex;flex-direction:column">
          <div style="flex:1;background:#fff;border-radius:36px;display:flex;flex-direction:column;align-items:center;padding:30px 26px 34px;box-sizing:border-box">
            <div style="width:100%;height:540px;display:flex;align-items:center;justify-content:center">
              ${pic ? `<img src="${esc(pic)}" crossorigin="anonymous" style="width:100%;height:540px;object-fit:contain" />` : `<span style="font-size:220px;line-height:1">${esc(category.emoji || "🖼️")}</span>`}
            </div>
            <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center">
              <div style="font-size:${w1.length > 14 ? 54 : 72}px;font-weight:700;color:#1E2A24;line-height:1.15">${w1}</div>
              ${w2 ? `<div style="font-size:${w2.length > 16 ? 40 : 52}px;font-weight:700;color:#4A5A3E;line-height:1.15">${w2}</div>` : ""}
            </div>
          </div>
          <div style="text-align:center;font-size:18px;color:#4A5A3E;padding-top:14px">visualschedule.app · ${i + 1}/${cards.length}</div>
        </div>`;
      await Promise.all(
        Array.from(stage.querySelectorAll("img")).map(
          (img) => new Promise<void>((r) => (img.complete ? r() : ((img.onload = () => r()), (img.onerror = () => r()))))
        )
      );
      const canvas = await html2canvas(stage.firstElementChild, { scale: 2, useCORS: true, backgroundColor: null, logging: false });
      if (i > 0) pdf.addPage([90, 160], "portrait");
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.88), "JPEG", 0, 0, 90, 160);
      onProgress(i + 1, cards.length);
    }
  } finally {
    stage.remove();
  }
  pdf.save(`visual-cards-${(category.labels.en || "cards").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pdf`);
}

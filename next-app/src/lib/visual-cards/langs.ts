// Shared by server and browser. Order matters: it is the column order of the
// word bank in words.ts.
export const VC_LANGS = [
  { code: "en", name: "English", native: "English", speech: "en-IN" },
  { code: "hi", name: "Hindi", native: "हिंदी", speech: "hi-IN" },
  { code: "mr", name: "Marathi", native: "मराठी", speech: "mr-IN" },
  { code: "pa", name: "Punjabi", native: "ਪੰਜਾਬੀ", speech: "pa-IN" },
  { code: "gu", name: "Gujarati", native: "ગુજરાતી", speech: "gu-IN" },
  { code: "ta", name: "Tamil", native: "தமிழ்", speech: "ta-IN" },
  { code: "te", name: "Telugu", native: "తెలుగు", speech: "te-IN" },
] as const;

export type VcLang = (typeof VC_LANGS)[number]["code"];
export type VcLabels = Partial<Record<VcLang, string>>;

export const VC_LANG_CODES = VC_LANGS.map((l) => l.code) as VcLang[];

export type VcCategory = {
  id: string;
  labels: VcLabels;
  emoji: string;
  sort: number;
  total: number;
  withMedia: number;
  cover: string | null;
};

export type VcCard = {
  id: string;
  categoryId: string;
  labels: VcLabels;
  mediaUrl: string | null;
  mediaType: "image" | "gif" | "video" | null;
  posterUrl: string | null;
  sort: number;
};

export function cleanLabels(raw: any): VcLabels {
  const out: VcLabels = {};
  for (const code of VC_LANG_CODES) {
    const v = typeof raw?.[code] === "string" ? raw[code].trim().slice(0, 80) : "";
    if (v) out[code] = v;
  }
  return out;
}

export function labelFor(labels: VcLabels, lang: VcLang): string {
  return labels[lang] || labels.en || "";
}

// Soft brand tints, rotated across categories.
export const VC_TINTS = ["#E4F1E3", "#FCE6DA", "#FDF1DA", "#E3ECF5", "#F8DFE4", "#EFE6F7"];

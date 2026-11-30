import { create } from "zustand";
import type {
  ScheduleType,
  Gender,
  CardStyle,
  GridCols,
  Language,
} from "@/lib/constants";
import type { CardRef, PageData, DailyPageData, ColumnPageData } from "@/types/schedule";
import { GRID_SPECS, MAX_WEEKLY_CARDS, MAX_CUSTOM_CARDS, MAX_FT_CARDS, MAX_TIMETABLE_CARDS } from "@/lib/constants";

interface ScheduleState {
  /** Card search typed in the mobile app header */
  uiSearch: string;
  setUiSearch: (s: string) => void;
  /** True while a PDF/JPEG capture runs — canvas zoom snaps to 100% */
  exporting: boolean;
  setExporting: (v: boolean) => void;
  /** Timetable's one free-form column label (page 4, "Sick Day" by default) */
  timetableExtraName: string;
  setTimetableExtraName: (v: string) => void;
  /** Mini Schedule: how many big cards the single centered column holds (2-5) */
  miniCardCount: 2 | 3 | 4 | 5;
  setMiniCardCount: (v: 2 | 3 | 4 | 5) => void;
  /** Per-day header overrides for Timetable (falls back to localized day) */
  timetableDayNames: Record<number, string>;
  setTimetableDayName: (dayIdx: number, name: string) => void;
  /** First/Then board style: 2 boards, 3 boards, or a 4-step sequence */
  ftStyle: "first-then" | "first-then-now" | "sequencing";
  setFtStyle: (v: "first-then" | "first-then-now" | "sequencing") => void;
  /** Card proportions: image-led, balanced, or text-led (canvas behavior TBD) */
  cardType: "visual" | "equal" | "text";
  setCardType: (t: "visual" | "equal" | "text") => void;
  /** Card text: with text (single/multi language) or images only */
  labelMode: "single" | "multi" | "none";
  setLabelMode: (m: "single" | "multi" | "none") => void;
  secondLanguage: Language;
  setSecondLanguage: (l: Language) => void;
  id: string | null;
  title: string;
  scheduleType: ScheduleType;
  language: Language;
  gender: Gender;
  gridCols: GridCols;
  cardStyle: CardStyle;
  customColNames: string[];
  weekMode: "week" | "weekdays";
  pages: PageData[];
  isDirty: boolean;

  // Actions
  setTitle: (title: string) => void;
  /** Set (or clear, with undefined) one page's own title */
  setPageTitle: (pageIdx: number, title: string | undefined) => void;
  setScheduleType: (type: ScheduleType) => void;
  setLanguage: (lang: Language) => void;
  setGender: (gender: Gender) => void;
  setGridCols: (cols: GridCols) => void;
  setCardStyle: (style: CardStyle) => void;
  setCustomColNames: (names: string[]) => void;
  setWeekMode: (mode: "week" | "weekdays") => void;

  placeCard: (pageIdx: number, slotKey: string, card: CardRef) => void;
  removeCard: (pageIdx: number, slotKey: string, cardIdx?: number) => void;
  addPage: () => void;
  removePage: (pageIdx: number) => void;

  loadSchedule: (data: Partial<ScheduleState> & { id: string }) => void;
  reset: () => void;
  markClean: () => void;
}

function createEmptyDailyPage(slots: number): DailyPageData {
  return { slots: Array(slots).fill(null) };
}

function createEmptyColumnPage(): ColumnPageData {
  return { columns: {} };
}

export const useScheduleState = create<ScheduleState>((set, get) => ({
  uiSearch: "",
  setUiSearch: (s: string) => set({ uiSearch: s }),
  exporting: false,
  setExporting: (exporting) => set({ exporting }),
  timetableExtraName: "Sick Day",
  setTimetableExtraName: (timetableExtraName) => set({ timetableExtraName, isDirty: true }),
  miniCardCount: 3,
  setMiniCardCount: (miniCardCount) => set({ miniCardCount, isDirty: true }),
  timetableDayNames: {},
  setTimetableDayName: (dayIdx, name) =>
    set((st) => ({ timetableDayNames: { ...st.timetableDayNames, [dayIdx]: name }, isDirty: true })),
  ftStyle: "first-then",
  setFtStyle: (ftStyle) => set({ ftStyle, isDirty: true }),
  cardType: "visual",
  setCardType: (cardType) => set({ cardType, isDirty: true }),
  labelMode: "single",
  setLabelMode: (labelMode) => set({ labelMode, isDirty: true }),
  secondLanguage: "hi",
  setSecondLanguage: (secondLanguage) => set({ secondLanguage, isDirty: true }),
  id: null,
  title: "My Schedule",
  scheduleType: "mini",
  language: "en",
  gender: "boy",
  gridCols: 3,
  cardStyle: "white",
  customColNames: ["Column 1", "Column 2", "Column 3", "Column 4"],
  weekMode: "week",
  pages: [createEmptyDailyPage(GRID_SPECS[3].slots)],
  isDirty: false,

  setTitle: (title) => set({ title, isDirty: true }),
  setPageTitle: (pageIdx, title) => {
    const pages = [...get().pages];
    if (!pages[pageIdx]) return;
    const page = { ...pages[pageIdx] };
    if (title === undefined) delete page.title;
    else page.title = title;
    pages[pageIdx] = page;
    set({ pages, isDirty: true });
  },
  setScheduleType: (scheduleType) => {
    const TYPE_TITLES: Record<string, string> = {
      daily: "Daily Schedule",
      weekly: "Weekly Schedule",
      custom: "Custom Schedule",
      firstthen: "First/Then Board",
      iwant: "I want",
      timetable: "Timetable",
      mini: "My Schedule",
    };
    const pages =
      scheduleType === "daily"
        ? [createEmptyDailyPage(GRID_SPECS[get().gridCols].slots)]
        : scheduleType === "timetable"
          ? [createEmptyColumnPage(), createEmptyColumnPage(), createEmptyColumnPage(), createEmptyColumnPage()]
          : [createEmptyColumnPage()]; // mini falls in here too — one page, one column
    set({ scheduleType, pages, title: TYPE_TITLES[scheduleType] || "My Schedule", isDirty: true });
  },
  setLanguage: (language) => set({ language, isDirty: true }),
  setGender: (gender) => set({ gender, isDirty: true }),
  setGridCols: (gridCols) => {
    const pages = [createEmptyDailyPage(GRID_SPECS[gridCols].slots)];
    set({ gridCols, pages, isDirty: true });
  },
  setCardStyle: (cardStyle) => set({ cardStyle, isDirty: true }),
  setCustomColNames: (customColNames) => set({ customColNames, isDirty: true }),
  setWeekMode: (weekMode) => set({ weekMode, isDirty: true }),

  placeCard: (pageIdx, slotKey, card) => {
    const { pages, scheduleType, gridCols } = get();
    const newPages = [...pages];

    if (scheduleType === "daily") {
      const page = { ...(newPages[pageIdx] as DailyPageData) };
      const slotIdx = parseInt(slotKey);
      const newSlots = [...page.slots];
      newSlots[slotIdx] = card;
      page.slots = newSlots;
      newPages[pageIdx] = page;
    } else {
      const page = { ...(newPages[pageIdx] as ColumnPageData) };
      const columns = { ...page.columns };
      const existing = columns[slotKey] || [];
      // Cut-out capacity: I-want board holds 9; First/Then holds N×N where
      // N is the number of boards (2→4, 3→9, 4→16).
      const ftBoards =
        get().ftStyle === "sequencing" ? 4 : get().ftStyle === "first-then-now" ? 3 : 2;
      const maxCards =
        scheduleType === "weekly"
          ? MAX_WEEKLY_CARDS
          : scheduleType === "custom"
            ? MAX_CUSTOM_CARDS
            : scheduleType === "timetable"
              ? MAX_TIMETABLE_CARDS
              : scheduleType === "mini"
                ? get().miniCardCount
                : slotKey === "cutout"
                ? scheduleType === "iwant"
                  ? 9
                  : ftBoards === 4
                    ? 16
                    : 9
                : scheduleType === "iwant"
                  ? 1
                  : MAX_FT_CARDS;
      if (existing.length < maxCards) {
        columns[slotKey] = [...existing, card];
      }
      page.columns = columns;
      newPages[pageIdx] = page;
    }

    set({ pages: newPages, isDirty: true });
  },

  removeCard: (pageIdx, slotKey, cardIdx) => {
    const { pages, scheduleType } = get();
    const newPages = [...pages];

    if (scheduleType === "daily") {
      const page = { ...(newPages[pageIdx] as DailyPageData) };
      const slotIdx = parseInt(slotKey);
      const newSlots = [...page.slots];
      newSlots[slotIdx] = null;
      page.slots = newSlots;
      newPages[pageIdx] = page;
    } else {
      const page = { ...(newPages[pageIdx] as ColumnPageData) };
      const columns = { ...page.columns };
      const existing = [...(columns[slotKey] || [])];
      if (cardIdx !== undefined) {
        existing.splice(cardIdx, 1);
      }
      columns[slotKey] = existing;
      page.columns = columns;
      newPages[pageIdx] = page;
    }

    set({ pages: newPages, isDirty: true });
  },

  addPage: () => {
    const { pages, scheduleType, gridCols } = get();
    const newPage =
      scheduleType === "daily"
        ? createEmptyDailyPage(GRID_SPECS[gridCols].slots)
        : createEmptyColumnPage();
    set({ pages: [...pages, newPage], isDirty: true });
  },

  removePage: (pageIdx) => {
    const { pages } = get();
    if (pages.length <= 1) return;
    set({ pages: pages.filter((_, i) => i !== pageIdx), isDirty: true });
  },

  loadSchedule: (data) => {
    set({
      ...data,
      isDirty: false,
    });
  },

  reset: () =>
    set({
      id: null,
      title: "My Schedule",
      scheduleType: "mini",
      language: "en",
      // Match the app's initial state ("boy"). reset() previously dropped to
      // "neutral", so a NEW schedule silently used a different character than
      // a freshly loaded page.
      gender: "boy",
      gridCols: 3,
      cardStyle: "white",
      customColNames: ["Column 1", "Column 2", "Column 3", "Column 4"],
      weekMode: "week",
      pages: [createEmptyColumnPage()],
      isDirty: false,
    }),

  markClean: () => set({ isDirty: false }),
}));

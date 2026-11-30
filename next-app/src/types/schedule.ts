import type {
  ScheduleType,
  Gender,
  CardStyle,
  GridCols,
  Language,
} from "@/lib/constants";

export interface CardRef {
  cardId: string;
  catId: string;
}

export interface DailyPageData {
  slots: (CardRef | null)[];
  /** Per-page title override; falls back to the schedule title when unset */
  title?: string;
}

export interface ColumnPageData {
  columns: Record<string, CardRef[]>;
  /** Per-page title override; falls back to the schedule title when unset */
  title?: string;
}

export type PageData = DailyPageData | ColumnPageData;

export interface ScheduleData {
  pages: PageData[];
}

export interface Schedule {
  id: string;
  userId: string;
  title: string;
  scheduleType: ScheduleType;
  language: Language;
  gender: Gender;
  gridCols: GridCols;
  customColNames: string[] | null;
  weekMode: "week" | "weekdays";
  cardStyle: CardStyle;
  data: ScheduleData;
  createdAt: string;
  updatedAt: string;
}

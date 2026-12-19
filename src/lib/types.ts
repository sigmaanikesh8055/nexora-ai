import type { TurnDetails } from "./intelligence";
export const kinds = [
  "task",
  "note",
  "project",
  "product",
  "sale",
  "expense",
  "customer",
  "workflow",
] as const;
export type Kind = (typeof kinds)[number];
export type Meta = Record<string, string | number | boolean>;
export type Entry = {
  id: string;
  kind: Kind;
  title: string;
  body: string;
  category: string;
  amount: number;
  quantity: number;
  status: string;
  date: string;
  meta: Meta;
};
export type Preferences = {
  theme: "dark" | "light";
  business: boolean;
  learning: boolean;
  personal: boolean;
  showTasks: boolean;
  goal: number;
  memory: string;
  aiContext: boolean;
  notificationsRead: string;
  level: "Beginner" | "Intermediate" | "Advanced";
};
export const defaults: Preferences = {
  theme: "dark",
  business: true,
  learning: true,
  personal: true,
  showTasks: true,
  goal: 2,
  memory: "",
  aiContext: false,
  notificationsRead: "",
  level: "Beginner",
};
export type Profile = {
  id: string;
  name: string;
  email: string;
  role: string;
  profession: string;
  organization: string;
  plan: string;
  prefs: Preferences;
};
export type Lesson = {
  id: string;
  title: string;
  minutes: number;
  explanation: string;
  example: string;
  exercise: string;
  question: string;
  options: string[];
  /** Delivered to a learner only after their accepted completion. */
  answer?: number;
  hint: string;
};
export type Course = {
  id: string;
  title: string;
  category: string;
  description: string;
  color: string;
  icon: string;
  project: string;
  lessons: Lesson[];
};
export type Enrollment = {
  courseId: string;
  completed: string[];
  activity: string[];
};
export type ChatMessage = {
  details?: TurnDetails | null;
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  mode: string;
};
export type Conversation = {
  id: string;
  title: string;
  scope: string;
  createdAt: string;
};
export type Plan = {
  id: string;
  title: string;
  monthly: number;
  limit: number;
  features: string[];
};
export type Workspace = {
  reversals: import("./business").Reversal[];
  profile: Profile;
  entries: Entry[];
  enrollments: Enrollment[];
  conversations: Conversation[];
  courses: Course[];
  plans: Plan[];
  usage: number;
  liveAI: boolean;
};
export const day = (offset = 0) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
export const money = (minor: number, compact = false) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: compact ? 0 : minor % 100 ? 2 : 0,
    ...(compact ? { notation: "compact" as const } : {}),
  }).format(minor / 100);
export const dateLabel = (s: string, short = false) =>
  new Date(s.length === 10 ? s + "T12:00:00Z" : s).toLocaleDateString(
    "en-US",
    short
      ? { month: "short", day: "numeric", timeZone: "UTC" }
      : { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" },
  );
export const progress = (e: Enrollment | undefined, c: Course) =>
  Math.round(
    ((e?.completed.length || 0) / Math.max(c.lessons.length, 1)) * 100,
  );
export const getStreak = (enrollments: Enrollment[]) => {
  const days = new Set(
    enrollments.flatMap((e) => e.activity.map((d) => d.slice(0, 10))),
  );
  let offset = days.has(day()) ? 0 : 1;
  let count = 0;
  while (days.has(day(-offset))) {
    count++;
    offset++;
  }
  return count;
};
export const defaultPlans: Plan[] = [
  {
    id: "free",
    title: "Free",
    monthly: 0,
    limit: 50,
    features: [
      "Inventory, sales, expenses, and customers",
      "Published courses and practical exercises",
      "Tasks, notes, research, and projects",
      "Workspace export and privacy controls",
    ],
  },
];

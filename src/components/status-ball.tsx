import type { CardTone } from "@/domain/job-application/resume-list";
import { cn } from "@/lib/utils";

/** The glowing ball of each status colour (F26, F35, F55, F60, F62). */
const BALL: Record<CardTone, string> = {
  green: "bg-green-500 shadow-[0_0_6px_1px_var(--color-green-500)]",
  red: "bg-red-500 shadow-[0_0_6px_1px_var(--color-red-500)]",
  blue: "bg-blue-500 shadow-[0_0_6px_1px_var(--color-blue-500)]",
  sky: "bg-sky-300 shadow-[0_0_6px_1px_var(--color-sky-300)]",
  neutral: "bg-zinc-400 shadow-[0_0_6px_1px_var(--color-zinc-400)] dark:bg-zinc-500 dark:shadow-[0_0_6px_1px_var(--color-zinc-500)]",
};

/** A resume's status as a glowing ball in its colour; its state says it in words, so screen readers skip it. */
export function StatusBall({ tone, pulse = false, className }: { tone: CardTone; pulse?: boolean; className?: string }) {
  return <span aria-hidden className={cn("block size-2.5 shrink-0 rounded-full", BALL[tone], pulse && "animate-pulse", className)} />;
}

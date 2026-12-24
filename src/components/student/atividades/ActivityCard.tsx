import Link from "next/link";
import { ChevronRight } from "lucide-react";
import {
  SOURCE_LABELS,
  formatActivityDistance,
  formatActivityDuration,
  formatCalories,
  modalityLabel,
  type ActivityDTO,
  type ActivitySource,
} from "@/modules/activities/contracts";
import { ModalityIcon } from "./modalities";

export function formatActivityWhen(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today.getTime() - 24 * 3600 * 1000);
  const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const time = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(d);
  if (sameDay(d, today)) return `hoje ${time}`;
  if (sameDay(d, yesterday)) return `ontem ${time}`;
  return `${new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" }).format(d)} ${time}`;
}

export function activityMetrics(a: Pick<ActivityDTO, "distanceM" | "durationSeconds" | "calories" | "avgHr">): string {
  return [
    a.distanceM ? formatActivityDistance(a.distanceM) : null,
    formatActivityDuration(a.durationSeconds),
    a.calories != null ? formatCalories(a.calories) : null,
    a.avgHr ? `FC ${a.avgHr}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function ActivityCard({ activity }: { activity: ActivityDTO }) {
  return (
    <Link
      href={`/app/atividades/${activity.id}`}
      className="flex items-center gap-3 rounded-[16px] border border-[#2C322E] bg-[#191D1B] p-3.5 transition-colors hover:border-[#CDEF7F]/40"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#CDEF7F]/10 text-[#CDEF7F]">
        <ModalityIcon modality={activity.modality} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-bold text-[#F3F5F1]">
          {activity.title || modalityLabel(activity.modality)}
        </span>
        <span className="block truncate text-[12px] text-[#A7ADA7]">
          {formatActivityWhen(activity.startedAt)} · {SOURCE_LABELS[activity.source as ActivitySource] ?? activity.source}
        </span>
        <span className="mt-0.5 block truncate text-[13px] font-semibold text-[#F3F5F1]">{activityMetrics(activity)}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-[#A7ADA7]" aria-hidden="true" />
    </Link>
  );
}

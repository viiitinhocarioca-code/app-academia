import {
  Activity,
  Bike,
  Dumbbell,
  Flame,
  Flower2,
  Footprints,
  Goal,
  HeartPulse,
  Mountain,
  MountainSnow,
  Music,
  PersonStanding,
  Sailboat,
  Swords,
  Trophy,
  Volleyball,
  Waves,
  Zap,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  BIKE_ROAD: Bike,
  BIKE_INDOOR: Bike,
  BIKE_MTB: Mountain,
  HYROX: Zap,
  SWIM_POOL: Waves,
  SWIM_OPEN: Waves,
  WALK: Footprints,
  HIKE: MountainSnow,
  RUN: Footprints,
  FUNCTIONAL: Flame,
  HIIT: HeartPulse,
  STRENGTH: Dumbbell,
  ROWING: Sailboat,
  ELLIPTICAL: Activity,
  PILATES: PersonStanding,
  YOGA: Flower2,
  MARTIAL_ARTS: Swords,
  DANCE: Music,
  SOCCER: Goal,
  RACKET: Trophy,
  VOLLEYBALL: Volleyball,
  BASKETBALL: Trophy,
  CLIMBING: Mountain,
  OTHER: Activity,
};

export function ModalityIcon({ modality, className = "h-5 w-5" }: { modality: string; className?: string }) {
  const Icon = ICONS[modality] ?? Activity;
  return <Icon className={className} aria-hidden="true" />;
}

import {
  DropletIcon,
  FlameIcon,
  HouseIcon,
  type LucideIcon,
  SailboatIcon,
  ShowerHeadIcon,
  SquareParkingIcon,
  ToiletIcon,
  Trash2Icon,
  UtensilsCrossedIcon,
  WavesIcon,
} from "lucide-react";
import type { AmenityKind } from "@/lib/data/schema";

export const AMENITY_ICONS: Record<AmenityKind, LucideIcon> = {
  washroom: ToiletIcon,
  showers: ShowerHeadIcon,
  picnic: UtensilsCrossedIcon,
  water: DropletIcon,
  fire_pit: FlameIcon,
  garbage: Trash2Icon,
  parking: SquareParkingIcon,
  office: HouseIcon,
  beach: WavesIcon,
  boat_launch: SailboatIcon,
};

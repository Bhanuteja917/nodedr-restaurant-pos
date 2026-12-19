import type { Translate } from "@/lib/i18n/context";
import { ageUnit } from "@/lib/order-token";

type T = Translate;

/** "9 min", "16 h", "2 d" in the staff's language. */
export function ageText(t: T, minutes: number): string {
  const a = ageUnit(minutes);
  if (a.unit === "min") return a.value < 1 ? t("just now") : t("{m} min", { m: a.value });
  if (a.unit === "h") return t("{h} h", { h: a.value });
  return t("{d} d", { d: a.value });
}

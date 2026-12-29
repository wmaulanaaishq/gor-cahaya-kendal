import type { Court, PricingRule } from "@prisma/client";
import { isWeekendDateStr } from "@/shared/utils/format";

export interface ResolvedHourPrice {
  pricePerHour: number;
  isPeak: boolean;
  ruleLabel: string;
}

export function resolveHourPrice(
  court: Pick<Court, "basePrice">,
  rules: PricingRule[],
  playDate: string,
  startHour: number
): ResolvedHourPrice {
  const dayType = isWeekendDateStr(playDate) ? "WEEKEND" : "WEEKDAY";
  const matched = rules.find(
    (r) => r.dayType === dayType && startHour >= r.startHour && startHour < r.endHour
  );

  if (matched) {
    return {
      pricePerHour: matched.pricePerHour,
      isPeak: matched.isPeak,
      ruleLabel: matched.label,
    };
  }

  return {
    pricePerHour: court.basePrice,
    isPeak: startHour >= 18,
    ruleLabel: dayType === "WEEKEND" ? "Tarif Weekend" : "Tarif Normal",
  };
}

import { getScheduleForDate } from "@/modules/courts-schedule/service";
import { listInventory } from "@/modules/pos-inventory/service";
import { getTodayWib } from "@/shared/utils/format";
import { VenueBookingClient } from "@/modules/courts-schedule/components/VenueBookingClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const today = getTodayWib();
  const [schedule, inventory] = await Promise.all([
    getScheduleForDate(today),
    listInventory(true),
  ]);

  return (
    <VenueBookingClient
      initialSchedule={JSON.parse(JSON.stringify(schedule))}
      initialInventory={JSON.parse(JSON.stringify(inventory))}
    />
  );
}

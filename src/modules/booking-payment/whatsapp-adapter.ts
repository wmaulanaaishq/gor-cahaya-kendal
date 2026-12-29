import { prisma } from "@/shared/db/prisma";
import { sanitizePhoneWa } from "@/shared/utils/format";

export type NotificationEvent =
  | "BOOKING_CREATED"
  | "QRIS_PAID"
  | "SLOT_OVERRIDDEN"
  | "RESCHEDULED"
  | "CANCELLED"
  | "REMINDER";

export async function createWhatsAppNotification(params: {
  bookingId?: string | null;
  recipientName: string;
  recipientPhone: string;
  eventType: NotificationEvent;
  message: string;
}) {
  const sanitized = sanitizePhoneWa(params.recipientPhone);
  const waLink = `https://wa.me/${sanitized}?text=${encodeURIComponent(params.message)}`;

  let status: "SIMULATED" | "SENT" | "FAILED" = "SIMULATED";

  // Optional live WhatsApp gateway integration when env vars are provided
  if (process.env.WHATSAPP_API_URL && process.env.WHATSAPP_API_TOKEN) {
    try {
      const res = await fetch(process.env.WHATSAPP_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: process.env.WHATSAPP_API_TOKEN,
        },
        body: JSON.stringify({
          target: sanitized,
          message: params.message,
        }),
      });
      status = res.ok ? "SENT" : "FAILED";
    } catch {
      status = "FAILED";
    }
  }

  return prisma.notificationLog.create({
    data: {
      bookingId: params.bookingId ?? null,
      recipientName: params.recipientName,
      recipientPhone: params.recipientPhone,
      eventType: params.eventType,
      message: params.message,
      channel: "WHATSAPP",
      status,
      waLink,
    },
  });
}

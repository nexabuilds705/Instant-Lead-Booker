import { logger } from "./logger";

const CALCOM_API_KEY = process.env.CALCOM_API_KEY;
const CALCOM_BASE_URL = "https://api.cal.com/v1";

export interface TimeSlot {
  startTime: string;
  endTime: string;
}

export interface BookingResult {
  success: boolean;
  bookingId?: number;
  bookingUid?: string;
  startTime?: string;
  meetLink?: string;
  error?: string;
}

export async function getAvailability(
  eventTypeId: string,
  dateFrom?: string,
  dateTo?: string
): Promise<TimeSlot[]> {
  if (!CALCOM_API_KEY) {
    logger.warn("CALCOM_API_KEY not set");
    return [];
  }

  // Default: check next 7 days
  const today = new Date();
  const from = dateFrom ?? today.toISOString().split("T")[0];
  const toDate = new Date(today);
  toDate.setDate(toDate.getDate() + 7);
  const to = dateTo ?? toDate.toISOString().split("T")[0];

  try {
    const url = new URL(`${CALCOM_BASE_URL}/slots/available`);
    url.searchParams.set("apiKey", CALCOM_API_KEY);
    url.searchParams.set("eventTypeId", eventTypeId);
    url.searchParams.set("startTime", `${from}T00:00:00`);
    url.searchParams.set("endTime", `${to}T23:59:59`);
    url.searchParams.set("timeZone", "Asia/Dubai");

    const response = await fetch(url.toString());
    if (!response.ok) {
      logger.error({ status: response.status }, "Cal.com availability error");
      return [];
    }

    const data = (await response.json()) as { slots: Record<string, { time: string }[]> };
    const slots: TimeSlot[] = [];

    for (const daySlots of Object.values(data.slots ?? {})) {
      for (const slot of daySlots.slice(0, 3)) {
        const start = new Date(slot.time);
        const end = new Date(start.getTime() + 60 * 60 * 1000); // +1 hour
        slots.push({
          startTime: start.toISOString(),
          endTime: end.toISOString(),
        });
        if (slots.length >= 5) break;
      }
      if (slots.length >= 5) break;
    }

    return slots;
  } catch (err) {
    logger.error({ err }, "Cal.com availability request failed");
    return [];
  }
}

export async function createBooking(
  eventTypeId: string,
  startTime: string,
  customerName: string,
  customerEmail: string,
  customerPhone?: string,
  notes?: string
): Promise<BookingResult> {
  if (!CALCOM_API_KEY) {
    return { success: false, error: "Cal.com not configured" };
  }

  try {
    const nameParts = customerName.trim().split(" ");
    const firstName = nameParts[0] ?? customerName;
    const lastName = nameParts.slice(1).join(" ") || "";

    const body = {
      apiKey: CALCOM_API_KEY,
      eventTypeId: parseInt(eventTypeId, 10),
      start: startTime,
      responses: {
        name: customerName,
        email: customerEmail,
        phone: customerPhone ?? "",
        notes: notes ?? "",
      },
      timeZone: "Asia/Dubai",
      language: "en",
      metadata: {},
    };

    const response = await fetch(`${CALCOM_BASE_URL}/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const data = (await response.json()) as {
      id?: number;
      uid?: string;
      startTime?: string;
      videoCallData?: { url?: string };
    };

    if (!response.ok) {
      logger.error({ status: response.status, data }, "Cal.com booking error");
      return { success: false, error: "Failed to create booking" };
    }

    logger.info({ bookingId: data.id, startTime: data.startTime }, "Appointment booked");
    return {
      success: true,
      bookingId: data.id,
      bookingUid: data.uid,
      startTime: data.startTime,
      meetLink: data.videoCallData?.url,
    };
  } catch (err) {
    logger.error({ err }, "Cal.com booking request failed");
    return { success: false, error: "Booking request failed" };
  }
}

export function formatSlotsForSpeech(slots: TimeSlot[]): string {
  if (slots.length === 0) {
    return "I don't see any available slots in the next few days. Let me have our team reach out to you to arrange a time.";
  }

  const parts = slots.slice(0, 3).map((slot) => {
    const date = new Date(slot.startTime);
    const day = date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "Asia/Dubai" });
    const time = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Dubai" });
    return `${day} at ${time}`;
  });

  if (parts.length === 1) {
    return `I have availability on ${parts[0]}. Does that work for you?`;
  }

  const last = parts.pop();
  return `I have openings on ${parts.join(", ")}, or ${last}. Which of those works best for you?`;
}

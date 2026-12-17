import { NextResponse } from "next/server";
import { sweepStaleBookings } from "@/lib/booking-sweep";

// Daily (vercel.json "crons") — expires booking requests nobody answered and
// e-mails the customer, and nudges pros about requests still waiting. The
// same sweep also runs whenever a pro opens their bookings or a new request
// arrives, so most requests are handled well before this runs; seats held by
// a stale request are released at its deadline regardless (see holdsSeats).
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await sweepStaleBookings();
  return NextResponse.json(result);
}

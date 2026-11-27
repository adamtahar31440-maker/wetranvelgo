import { NextResponse } from "next/server";
import { and, eq, isNotNull, lt } from "drizzle-orm";
import { getDb } from "@/db";
import { categories, establishments, professionals } from "@/db/schema";
import { profileCompletion } from "@/lib/profile-completion";
import { sendProfileIncompleteEmail } from "@/lib/email";
import { reminderUnsubscribeUrl } from "@/lib/reminder-unsubscribe";

const DAY = 24 * 60 * 60 * 1000;
const FIRST_REMINDER_AFTER = 2 * DAY; // after the pro's validation
const SECOND_REMINDER_AFTER = 7 * DAY; // after the first reminder
const MAX_REMINDERS = 2;

// Daily (vercel.json "crons") — emails the pro of every validated, live fiche
// that is still missing things: a first nudge 2 days after validation if
// anything essential or recommended is missing, a last one 7 days later only
// if essentials are still missing, then never again.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  const rows = await db
    .select({ e: establishments, pro: professionals, categoryType: categories.type })
    .from(establishments)
    .innerJoin(professionals, eq(professionals.id, establishments.professionalId))
    .leftJoin(categories, eq(categories.id, establishments.categoryId))
    .where(
      and(
        eq(establishments.status, "active"),
        lt(establishments.completionRemindersSent, MAX_REMINDERS),
        eq(professionals.status, "validated"),
        eq(professionals.completionRemindersOptOut, false),
        isNotNull(professionals.validatedAt),
        isNotNull(professionals.email)
      )
    );

  const now = Date.now();
  const sent: string[] = [];
  for (const { e, pro, categoryType } of rows) {
    const completion = profileCompletion(e, categoryType);
    const isFirst = e.completionRemindersSent === 0;
    const due = isFirst
      ? now - pro.validatedAt!.getTime() >= FIRST_REMINDER_AFTER && completion.missing.some((i) => i.level !== "bonus")
      : !!e.lastCompletionReminderAt &&
        now - e.lastCompletionReminderAt.getTime() >= SECOND_REMINDER_AFTER &&
        completion.missingEssential;
    if (!due) continue;

    const ok = await sendProfileIncompleteEmail(pro.email!, {
      contactName: pro.contactName || pro.companyName,
      companyName: e.name.fr || pro.companyName,
      percent: completion.percent,
      items: completion.items,
      unsubscribeUrl: reminderUnsubscribeUrl(pro.id),
      isLastReminder: !isFirst,
    });
    if (!ok) continue;
    await db
      .update(establishments)
      .set({ completionRemindersSent: e.completionRemindersSent + 1, lastCompletionReminderAt: new Date() })
      .where(eq(establishments.id, e.id));
    sent.push(`${e.id} ${e.slug} (#${e.completionRemindersSent + 1})`);
  }

  return NextResponse.json({ checked: rows.length, sent });
}

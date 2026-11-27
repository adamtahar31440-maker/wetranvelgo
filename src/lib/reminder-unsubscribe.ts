import { createHmac, timingSafeEqual } from "node:crypto";

// Signed, non-expiring token for the "Se désinscrire" link of the incomplete-fiche
// reminder emails — lets a pro opt out in one click without signing in, while
// nobody can opt out someone else by guessing ids.
function secret() {
  const key = process.env.CRON_SECRET || process.env.CLERK_SECRET_KEY;
  if (!key) throw new Error("No secret configured for reminder unsubscribe tokens");
  return key;
}

export function reminderUnsubscribeToken(professionalId: number) {
  return createHmac("sha256", secret()).update(`completion-reminders:${professionalId}`).digest("base64url");
}

export function isValidReminderUnsubscribeToken(professionalId: number, token: string) {
  const expected = Buffer.from(reminderUnsubscribeToken(professionalId));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function reminderUnsubscribeUrl(professionalId: number) {
  return `https://wetravelgo.com/api/pro/reminders-unsubscribe?pro=${professionalId}&token=${reminderUnsubscribeToken(professionalId)}`;
}

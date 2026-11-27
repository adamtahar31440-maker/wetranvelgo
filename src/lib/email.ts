import { Resend } from "resend";
import { WelcomeEmail } from "@/components/emails/welcome-email";
import { ActivationEmail } from "@/components/emails/activation-email";
import { BusinessAddedEmail } from "@/components/emails/business-added-email";
import { ProfileIncompleteEmail } from "@/components/emails/profile-incomplete-email";
import type { CompletionItem } from "@/lib/profile-completion";

const FROM = "WeTravelGo <contact@wetravelgo.com>";

let _client: Resend | null = null;
function getClient() {
  if (!_client) _client = new Resend(process.env.RESEND_API_KEY);
  return _client;
}

// Failures are logged, never thrown — a broken email send must not block
// account creation/validation, both of which are the actual source of truth
// (the DB write already succeeded by the time these are called).
export async function sendWelcomeEmail(to: string, contactName: string, companyName: string) {
  try {
    await getClient().emails.send({
      from: FROM,
      to,
      subject: "Bienvenue sur WeTravelGo 🎉",
      react: WelcomeEmail({
        contactName,
        companyName,
        dashboardUrl: "https://wetravelgo.com/fr/pro/dashboard",
      }),
    });
  } catch (err) {
    console.error("Failed to send welcome email to", to, err);
  }
}

// Sent when a pro in good standing adds an additional, independent business
// from their dashboard (see applyAsProfessional's addAnotherBusiness path) —
// distinct from sendWelcomeEmail, which only fires for the very first one.
export async function sendBusinessAddedEmail(
  to: string,
  contactName: string,
  companyName: string,
  listingUrl: string | null
) {
  try {
    await getClient().emails.send({
      from: FROM,
      to,
      subject: `Votre nouveau commerce ${companyName} est en ligne 🎉`,
      react: BusinessAddedEmail({
        contactName,
        companyName,
        listingUrl,
        dashboardUrl: "https://wetravelgo.com/fr/pro/dashboard",
      }),
    });
  } catch (err) {
    console.error("Failed to send business-added email to", to, err);
  }
}

export async function sendActivationEmail(
  to: string,
  contactName: string,
  companyName: string,
  listings: { url: string; name: string }[],
  catalogLabel: string
) {
  try {
    await getClient().emails.send({
      from: FROM,
      to,
      subject: "Votre compte WeTravelGo a été validé ✅",
      react: ActivationEmail({
        contactName,
        companyName,
        dashboardUrl: "https://wetravelgo.com/fr/pro/dashboard",
        listings,
        catalogLabel,
      }),
    });
  } catch (err) {
    console.error("Failed to send activation email to", to, err);
  }
}

// Unlike the others this one returns whether it went out, so the reminder
// cron only counts a reminder as sent when Resend actually accepted it.
export async function sendProfileIncompleteEmail(
  to: string,
  data: {
    contactName: string;
    companyName: string;
    percent: number;
    items: CompletionItem[];
    unsubscribeUrl: string;
    isLastReminder: boolean;
  }
) {
  try {
    const { error } = await getClient().emails.send({
      from: FROM,
      to,
      subject: data.isLastReminder
        ? `Dernier rappel : complétez la fiche de ${data.companyName}`
        : `Votre fiche ${data.companyName} est complète à ${data.percent} % 📸`,
      headers: { "List-Unsubscribe": `<${data.unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      react: ProfileIncompleteEmail({ ...data, dashboardUrl: "https://wetravelgo.com/fr/pro/dashboard" }),
    });
    if (error) throw error;
    return true;
  } catch (err) {
    console.error("Failed to send profile-incomplete email to", to, err);
    return false;
  }
}

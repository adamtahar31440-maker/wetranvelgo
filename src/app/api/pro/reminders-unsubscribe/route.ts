import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { professionals } from "@/db/schema";
import { isValidReminderUnsubscribeToken } from "@/lib/reminder-unsubscribe";

// "Se désinscrire" link of the incomplete-fiche reminders. GET only shows a
// confirm button — mail scanners prefetch links, so the opt-out itself
// happens on POST (and on RFC 8058 one-click POSTs from mail clients).
function page(title: string, body: string, status = 200) {
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} — WeTravelGo</title>
<style>body{margin:0;background:#fdfaf5;font-family:Helvetica,Arial,sans-serif;color:#3a3a3a;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:16px;box-sizing:border-box}
.card{max-width:420px;background:#fff;border:1px solid #eee;border-radius:16px;padding:32px;text-align:center}
h1{color:#17495e;font-size:20px;margin:0 0 12px}p{font-size:15px;line-height:22px;margin:0 0 20px}
button,a.btn{background:#bf6a45;color:#fff;border:0;border-radius:999px;padding:12px 24px;font-size:14px;font-weight:700;cursor:pointer;text-decoration:none;display:inline-block}</style></head>
<body><div class="card"><p style="color:#bf6a45;font-weight:700;letter-spacing:2px;font-size:13px">WETRAVELGO</p><h1>${title}</h1>${body}</div></body></html>`;
  return new Response(html, { status, headers: { "content-type": "text/html; charset=utf-8" } });
}

function readParams(req: Request) {
  const url = new URL(req.url);
  const id = Number(url.searchParams.get("pro"));
  const token = url.searchParams.get("token") ?? "";
  const valid = Number.isInteger(id) && id > 0 && isValidReminderUnsubscribeToken(id, token);
  return { id, token, valid };
}

const invalid = () => page("Lien invalide", "<p>Ce lien de désinscription n'est pas valide.</p>", 400);

export async function GET(req: Request) {
  const { id, token, valid } = readParams(req);
  if (!valid) return invalid();
  return page(
    "Ne plus recevoir les rappels ?",
    `<p>Vous ne recevrez plus nos e-mails de rappel pour compléter votre fiche. Les autres e-mails importants concernant votre compte continueront d'arriver.</p>
<form method="post" action="/api/pro/reminders-unsubscribe?pro=${id}&amp;token=${encodeURIComponent(token)}"><button type="submit">Confirmer la désinscription</button></form>`
  );
}

export async function POST(req: Request) {
  const { id, valid } = readParams(req);
  if (!valid) return invalid();
  await getDb().update(professionals).set({ completionRemindersOptOut: true }).where(eq(professionals.id, id));
  return page(
    "C'est noté !",
    `<p>Vous ne recevrez plus de rappels pour compléter votre fiche.</p><a class="btn" href="https://wetravelgo.com/fr/pro/dashboard">Mon tableau de bord</a>`
  );
}

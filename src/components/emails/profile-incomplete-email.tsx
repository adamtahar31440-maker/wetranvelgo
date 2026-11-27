import { Section, Text } from "@react-email/components";
import { BrandedEmailLayout, emailStyles } from "./branded-layout";
import type { CompletionItem } from "@/lib/profile-completion";
import { profileCompletionStrings } from "@/lib/profile-completion";

const GREEN = "#2f855a";
const RED = "#c53030";

// "Votre fiche est incomplète" — sent at most twice per fiche by the daily
// cron (/api/cron/profile-reminders): a first nudge 2 days after validation,
// a last one 7 days later if essentials are still missing.
export function ProfileIncompleteEmail({
  contactName,
  companyName,
  percent,
  items,
  dashboardUrl,
  unsubscribeUrl,
  isLastReminder,
}: {
  contactName: string;
  companyName: string;
  percent: number;
  items: CompletionItem[];
  dashboardUrl: string;
  unsubscribeUrl: string;
  isLastReminder: boolean;
}) {
  const s = profileCompletionStrings("fr");
  const barColor = percent >= 80 ? GREEN : percent >= 50 ? "#bf6a45" : RED;

  return (
    <BrandedEmailLayout previewText={`Votre fiche ${companyName} est complète à ${percent} % — il ne manque presque rien !`}>
      <Text style={emailStyles.heading}>
        {isLastReminder ? `${contactName}, votre fiche attend encore quelques détails` : `Bonjour ${contactName}, votre fiche est presque prête !`}
      </Text>
      <Text style={emailStyles.paragraph}>
        La fiche de <strong>{companyName}</strong> est en ligne sur WeTravelGo, mais il lui manque encore quelques
        éléments pour donner envie aux voyageurs de venir chez vous.
      </Text>

      <Section style={{ margin: "8px 0 20px" }}>
        <Text style={{ margin: "0 0 6px", fontSize: 14, fontWeight: 700, color: "#17495e" }}>
          Votre fiche est complète à {percent} %
        </Text>
        <table width="100%" cellPadding={0} cellSpacing={0} style={{ borderCollapse: "collapse" }}>
          <tbody>
            <tr>
              <td style={{ backgroundColor: "#eeeeee", borderRadius: 999, height: 10, padding: 0 }}>
                <table width={`${Math.max(percent, 4)}%`} cellPadding={0} cellSpacing={0}>
                  <tbody>
                    <tr>
                      <td style={{ backgroundColor: barColor, borderRadius: 999, height: 10, fontSize: 1, lineHeight: "10px" }}>&nbsp;</td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>
      </Section>

      <Section style={{ backgroundColor: "#fdfaf5", borderRadius: 12, padding: "12px 16px", margin: "0 0 20px" }}>
        {items.map((item) => (
          <Text key={item.key} style={{ margin: "6px 0", fontSize: 14, lineHeight: "20px", color: item.done ? "#999999" : "#3a3a3a" }}>
            <span style={{ color: item.done ? GREEN : RED, fontWeight: 700 }}>{item.done ? "✓" : "✗"}</span>{" "}
            {item.done ? <s>{s.items[item.key]}</s> : <strong>{s.items[item.key]}</strong>}
            {!item.done && (
              <span style={{ color: item.level === "essential" ? RED : "#999999", fontSize: 12 }}> — {s.levels[item.level]}</span>
            )}
          </Text>
        ))}
      </Section>

      <Text style={emailStyles.paragraph}>
        💡 Les fiches avec de belles photos et une vraie description reçoivent beaucoup plus de visites et de
        contacts. Cela ne prend que quelques minutes !
      </Text>

      <Section style={{ textAlign: "center", margin: "24px 0 8px" }}>
        <a href={dashboardUrl} style={emailStyles.button}>
          Compléter ma fiche
        </a>
      </Section>

      <Text style={{ margin: "24px 0 0", fontSize: 11, color: "#aaaaaa", textAlign: "center" }}>
        {isLastReminder ? "C'est notre dernier rappel à ce sujet. " : ""}
        Vous ne souhaitez plus recevoir ces rappels ?{" "}
        <a href={unsubscribeUrl} style={{ color: "#aaaaaa" }}>
          Se désinscrire
        </a>
      </Text>
    </BrandedEmailLayout>
  );
}

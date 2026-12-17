import { Section, Text } from "@react-email/components";
import { BrandedEmailLayout, emailStyles } from "./branded-layout";

// One template for every booking e-mail (to the customer in their language,
// to the pro in French) — only the texts and the detail rows change.
export function BookingEmail({
  previewText,
  heading,
  intro,
  itemTitle,
  details,
  quote,
  buttonLabel,
  buttonUrl,
  footnote,
  dir = "ltr",
}: {
  previewText: string;
  heading: string;
  intro: string;
  itemTitle: string;
  details: [string, string][];
  quote?: { label: string; text: string } | null;
  buttonLabel: string;
  buttonUrl: string;
  footnote?: string;
  dir?: "ltr" | "rtl";
}) {
  return (
    <BrandedEmailLayout previewText={previewText}>
      <div dir={dir}>
        <Text style={emailStyles.heading}>{heading}</Text>
        <Text style={emailStyles.paragraph}>{intro}</Text>
        <Section style={{ backgroundColor: "#fdfaf5", borderRadius: 12, padding: "16px 20px", margin: "0 0 16px" }}>
          <Text style={{ ...emailStyles.paragraph, fontWeight: 700, margin: "0 0 8px" }}>{itemTitle}</Text>
          {details.map(([label, value]) => (
            <Text key={label} style={{ ...emailStyles.paragraph, margin: "0 0 4px", fontSize: 14 }}>
              <span style={{ color: "#888" }}>{label} : </span>
              {value}
            </Text>
          ))}
        </Section>
        {quote && (
          <Section style={{ borderLeft: "3px solid #bf6a45", padding: "4px 0 4px 14px", margin: "0 0 16px" }}>
            <Text style={{ ...emailStyles.paragraph, margin: "0 0 4px", fontSize: 13, color: "#888" }}>{quote.label}</Text>
            <Text style={{ ...emailStyles.paragraph, margin: 0, whiteSpace: "pre-line" }}>{quote.text}</Text>
          </Section>
        )}
        <Section style={{ textAlign: "center", margin: "24px 0 8px" }}>
          <a href={buttonUrl} style={emailStyles.button}>
            {buttonLabel}
          </a>
        </Section>
        {footnote && <Text style={{ ...emailStyles.paragraph, fontSize: 12, color: "#999" }}>{footnote}</Text>}
      </div>
    </BrandedEmailLayout>
  );
}

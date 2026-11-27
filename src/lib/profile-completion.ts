import { hasDigitalCatalog } from "@/lib/digital-menu";
import type { DigitalMenuItem, MenuSection } from "@/lib/menu-types";

// What makes a fiche "complete" — shared by the dashboard gauge, the admin
// list column and the reminder emails (see /api/cron/profile-reminders), so
// all three always agree on what's missing.
export type CompletionLevel = "essential" | "recommended" | "bonus";
export type CompletionKey = "mainPhoto" | "gallery" | "description" | "hours" | "contact" | "location" | "menu" | "links";

export type CompletionItem = { key: CompletionKey; level: CompletionLevel; done: boolean };

type CompletionInput = {
  images?: string[] | null;
  description?: Record<string, string> | null;
  hours?: Record<string, string> | null;
  phone?: string | null;
  whatsapp?: string | null;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
  website?: string | null;
  instagram?: string | null;
  facebook?: string | null;
  digitalMenu?: DigitalMenuItem[] | null;
  menuSections?: MenuSection[] | null;
};

export const MIN_GALLERY_PHOTOS = 3;
export const MIN_DESCRIPTION_CHARS = 80;
const WEIGHT: Record<CompletionLevel, number> = { essential: 3, recommended: 2, bonus: 1 };

// Only businesses whose visitors expect a menu/rate card get nudged about it.
const MENU_CATEGORY_TYPES = new Set(["restaurant", "hebergement"]);

const plainText = (html: string | undefined) => (html ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

export function profileCompletion(e: CompletionInput, categoryType: string | null | undefined) {
  const images = e.images ?? [];
  const items: CompletionItem[] = [
    { key: "mainPhoto", level: "essential", done: images.length >= 1 },
    { key: "gallery", level: "essential", done: images.length >= MIN_GALLERY_PHOTOS },
    { key: "description", level: "essential", done: plainText(e.description?.fr).length >= MIN_DESCRIPTION_CHARS },
    { key: "hours", level: "recommended", done: !!e.hours?.fr?.trim() },
    { key: "contact", level: "recommended", done: !!(e.phone?.trim() || e.whatsapp?.trim()) },
    { key: "location", level: "recommended", done: !!e.address?.trim() && e.lat != null && e.lng != null },
  ];
  if (categoryType && MENU_CATEGORY_TYPES.has(categoryType)) {
    items.push({ key: "menu", level: "recommended", done: hasDigitalCatalog(e) });
  }
  items.push({ key: "links", level: "bonus", done: !!(e.website?.trim() || e.instagram?.trim() || e.facebook?.trim()) });

  const total = items.reduce((sum, i) => sum + WEIGHT[i.level], 0);
  const earned = items.reduce((sum, i) => sum + (i.done ? WEIGHT[i.level] : 0), 0);
  return {
    items,
    percent: Math.round((earned / total) * 100),
    missing: items.filter((i) => !i.done),
    missingEssential: items.some((i) => !i.done && i.level === "essential"),
  };
}

// Whether the fiche may show on the public site — see publiclyListed in
// data.ts (the SQL twin of this rule). Only pro fiches are gated.
export function isPubliclyListed(e: CompletionInput & { professionalId?: number | null }) {
  return e.professionalId == null || !profileCompletion(e, null).missingEssential;
}

type Strings = {
  title: string;
  intro: string;
  complete: string;
  hiddenTitle: string;
  hiddenBody: string;
  levels: Record<CompletionLevel, string>;
  items: Record<CompletionKey, string>;
};

const STRINGS: Record<string, Strings> = {
  fr: {
    hiddenTitle: "Votre fiche n'est pas encore visible sur WeTravelGo",
    hiddenBody: "Pour apparaître sur le site, ajoutez les éléments indispensables marqués en rouge ci-dessous. Votre fiche sera visible automatiquement dès qu'ils seront remplis.",
    title: "Complétion de votre fiche",
    intro: "Une fiche complète inspire confiance et reçoit beaucoup plus de visites. Voici ce qu'il reste à ajouter :",
    complete: "Bravo, votre fiche est complète !",
    levels: { essential: "Indispensable", recommended: "Recommandé", bonus: "Bonus" },
    items: {
      mainPhoto: "Une photo principale",
      gallery: `Au moins ${MIN_GALLERY_PHOTOS} photos dans la galerie`,
      description: "Une description de quelques lignes",
      hours: "Vos horaires d'ouverture",
      contact: "Un téléphone ou WhatsApp",
      location: "Votre adresse et position sur la carte",
      menu: "Votre menu / carte QR code",
      links: "Votre site web ou réseaux sociaux",
    },
  },
  en: {
    hiddenTitle: "Your listing is not visible on WeTravelGo yet",
    hiddenBody: "To appear on the site, add the essential items marked in red below. Your listing becomes visible automatically as soon as they are filled in.",
    title: "Your listing completion",
    intro: "A complete listing builds trust and gets many more visits. Here is what is left to add:",
    complete: "Well done, your listing is complete!",
    levels: { essential: "Essential", recommended: "Recommended", bonus: "Bonus" },
    items: {
      mainPhoto: "A main photo",
      gallery: `At least ${MIN_GALLERY_PHOTOS} photos in the gallery`,
      description: "A description of a few lines",
      hours: "Your opening hours",
      contact: "A phone number or WhatsApp",
      location: "Your address and map location",
      menu: "Your QR code menu / rate card",
      links: "Your website or social media",
    },
  },
  ar: {
    hiddenTitle: "صفحتك غير ظاهرة بعد على WeTravelGo",
    hiddenBody: "للظهور على الموقع، أضف العناصر الضرورية المعلّمة باللون الأحمر أدناه. ستظهر صفحتك تلقائيًا بمجرد إكمالها.",
    title: "اكتمال صفحتك",
    intro: "الصفحة المكتملة تبعث على الثقة وتحصل على زيارات أكثر بكثير. إليك ما تبقى لإضافته:",
    complete: "أحسنت، صفحتك مكتملة!",
    levels: { essential: "ضروري", recommended: "موصى به", bonus: "إضافي" },
    items: {
      mainPhoto: "صورة رئيسية",
      gallery: `${MIN_GALLERY_PHOTOS} صور على الأقل في المعرض`,
      description: "وصف من بضعة أسطر",
      hours: "ساعات العمل",
      contact: "رقم هاتف أو واتساب",
      location: "عنوانك وموقعك على الخريطة",
      menu: "قائمتك / لائحة الأسعار عبر رمز QR",
      links: "موقعك الإلكتروني أو شبكات التواصل",
    },
  },
  es: {
    hiddenTitle: "Tu ficha aún no es visible en WeTravelGo",
    hiddenBody: "Para aparecer en el sitio, añade los elementos imprescindibles marcados en rojo abajo. Tu ficha será visible automáticamente en cuanto estén completos.",
    title: "Completitud de tu ficha",
    intro: "Una ficha completa inspira confianza y recibe muchas más visitas. Esto es lo que falta por añadir:",
    complete: "¡Enhorabuena, tu ficha está completa!",
    levels: { essential: "Imprescindible", recommended: "Recomendado", bonus: "Extra" },
    items: {
      mainPhoto: "Una foto principal",
      gallery: `Al menos ${MIN_GALLERY_PHOTOS} fotos en la galería`,
      description: "Una descripción de unas líneas",
      hours: "Tu horario de apertura",
      contact: "Un teléfono o WhatsApp",
      location: "Tu dirección y ubicación en el mapa",
      menu: "Tu menú / carta con código QR",
      links: "Tu sitio web o redes sociales",
    },
  },
  de: {
    hiddenTitle: "Ihr Eintrag ist auf WeTravelGo noch nicht sichtbar",
    hiddenBody: "Um auf der Website zu erscheinen, ergänzen Sie die unten rot markierten Pflichtangaben. Ihr Eintrag wird automatisch sichtbar, sobald sie ausgefüllt sind.",
    title: "Vollständigkeit Ihres Eintrags",
    intro: "Ein vollständiger Eintrag schafft Vertrauen und erhält viel mehr Besuche. Das fehlt noch:",
    complete: "Glückwunsch, Ihr Eintrag ist vollständig!",
    levels: { essential: "Unverzichtbar", recommended: "Empfohlen", bonus: "Bonus" },
    items: {
      mainPhoto: "Ein Hauptfoto",
      gallery: `Mindestens ${MIN_GALLERY_PHOTOS} Fotos in der Galerie`,
      description: "Eine Beschreibung von einigen Zeilen",
      hours: "Ihre Öffnungszeiten",
      contact: "Eine Telefonnummer oder WhatsApp",
      location: "Ihre Adresse und Position auf der Karte",
      menu: "Ihre Speisekarte / Preisliste per QR-Code",
      links: "Ihre Website oder sozialen Netzwerke",
    },
  },
  it: {
    hiddenTitle: "La tua scheda non è ancora visibile su WeTravelGo",
    hiddenBody: "Per apparire sul sito, aggiungi gli elementi indispensabili segnati in rosso qui sotto. La tua scheda diventerà visibile automaticamente appena completati.",
    title: "Completamento della tua scheda",
    intro: "Una scheda completa ispira fiducia e riceve molte più visite. Ecco cosa resta da aggiungere:",
    complete: "Complimenti, la tua scheda è completa!",
    levels: { essential: "Indispensabile", recommended: "Consigliato", bonus: "Extra" },
    items: {
      mainPhoto: "Una foto principale",
      gallery: `Almeno ${MIN_GALLERY_PHOTOS} foto nella galleria`,
      description: "Una descrizione di qualche riga",
      hours: "I tuoi orari di apertura",
      contact: "Un telefono o WhatsApp",
      location: "Il tuo indirizzo e posizione sulla mappa",
      menu: "Il tuo menu / listino con QR code",
      links: "Il tuo sito web o social network",
    },
  },
  pt: {
    hiddenTitle: "A sua ficha ainda não está visível no WeTravelGo",
    hiddenBody: "Para aparecer no site, adicione os elementos indispensáveis marcados a vermelho abaixo. A sua ficha ficará visível automaticamente assim que estiverem preenchidos.",
    title: "Conclusão da sua ficha",
    intro: "Uma ficha completa inspira confiança e recebe muito mais visitas. Eis o que falta adicionar:",
    complete: "Parabéns, a sua ficha está completa!",
    levels: { essential: "Indispensável", recommended: "Recomendado", bonus: "Bónus" },
    items: {
      mainPhoto: "Uma foto principal",
      gallery: `Pelo menos ${MIN_GALLERY_PHOTOS} fotos na galeria`,
      description: "Uma descrição de algumas linhas",
      hours: "O seu horário de funcionamento",
      contact: "Um telefone ou WhatsApp",
      location: "O seu endereço e localização no mapa",
      menu: "O seu menu / tabela de preços com QR code",
      links: "O seu site ou redes sociais",
    },
  },
  ru: {
    hiddenTitle: "Ваша карточка пока не видна на WeTravelGo",
    hiddenBody: "Чтобы появиться на сайте, добавьте обязательные пункты, отмеченные ниже красным. Карточка станет видна автоматически, как только они будут заполнены.",
    title: "Заполненность вашей карточки",
    intro: "Полная карточка вызывает доверие и получает гораздо больше посещений. Осталось добавить:",
    complete: "Отлично, ваша карточка заполнена!",
    levels: { essential: "Обязательно", recommended: "Рекомендуется", bonus: "Бонус" },
    items: {
      mainPhoto: "Главное фото",
      gallery: `Не менее ${MIN_GALLERY_PHOTOS} фото в галерее`,
      description: "Описание в несколько строк",
      hours: "Часы работы",
      contact: "Телефон или WhatsApp",
      location: "Адрес и место на карте",
      menu: "Меню / прайс-лист по QR-коду",
      links: "Сайт или социальные сети",
    },
  },
  zh: {
    hiddenTitle: "您的页面尚未在 WeTravelGo 上显示",
    hiddenBody: "要在网站上显示,请添加下方标红的必需内容。填写完成后,您的页面将自动显示。",
    title: "您的页面完成度",
    intro: "完整的页面更值得信赖,访问量也会多得多。以下是还需要添加的内容:",
    complete: "太棒了,您的页面已完整!",
    levels: { essential: "必需", recommended: "推荐", bonus: "加分" },
    items: {
      mainPhoto: "一张主图",
      gallery: `图库中至少 ${MIN_GALLERY_PHOTOS} 张照片`,
      description: "几行文字的介绍",
      hours: "营业时间",
      contact: "电话或 WhatsApp",
      location: "地址和地图位置",
      menu: "二维码菜单 / 价目表",
      links: "网站或社交媒体",
    },
  },
  ko: {
    hiddenTitle: "업체 정보가 아직 WeTravelGo에 표시되지 않습니다",
    hiddenBody: "사이트에 표시되려면 아래 빨간색으로 표시된 필수 항목을 추가하세요. 모두 입력하면 자동으로 표시됩니다.",
    title: "업체 정보 완성도",
    intro: "완성된 업체 정보는 신뢰를 주고 훨씬 더 많은 방문을 받습니다. 추가해야 할 항목:",
    complete: "축하합니다, 업체 정보가 완성되었습니다!",
    levels: { essential: "필수", recommended: "권장", bonus: "보너스" },
    items: {
      mainPhoto: "대표 사진",
      gallery: `갤러리 사진 ${MIN_GALLERY_PHOTOS}장 이상`,
      description: "몇 줄의 소개글",
      hours: "영업시간",
      contact: "전화번호 또는 WhatsApp",
      location: "주소 및 지도 위치",
      menu: "QR 코드 메뉴 / 요금표",
      links: "웹사이트 또는 SNS",
    },
  },
  tr: {
    hiddenTitle: "İlanınız henüz WeTravelGo'da görünmüyor",
    hiddenBody: "Sitede görünmek için aşağıda kırmızıyla işaretlenen zorunlu bilgileri ekleyin. Tamamlandığında ilanınız otomatik olarak görünür olur.",
    title: "İlanınızın tamamlanma durumu",
    intro: "Eksiksiz bir ilan güven verir ve çok daha fazla ziyaret alır. Eklemeniz gerekenler:",
    complete: "Tebrikler, ilanınız eksiksiz!",
    levels: { essential: "Zorunlu", recommended: "Önerilen", bonus: "Bonus" },
    items: {
      mainPhoto: "Bir ana fotoğraf",
      gallery: `Galeride en az ${MIN_GALLERY_PHOTOS} fotoğraf`,
      description: "Birkaç satırlık bir açıklama",
      hours: "Çalışma saatleriniz",
      contact: "Telefon veya WhatsApp",
      location: "Adresiniz ve harita konumunuz",
      menu: "QR kodlu menünüz / fiyat listeniz",
      links: "Web siteniz veya sosyal medya hesaplarınız",
    },
  },
  he: {
    hiddenTitle: "הדף שלך עדיין לא מוצג ב-WeTravelGo",
    hiddenBody: "כדי להופיע באתר, הוסף את פריטי החובה המסומנים באדום למטה. הדף יוצג אוטומטית ברגע שימולאו.",
    title: "השלמת הדף שלך",
    intro: "דף מלא משרה אמון ומקבל הרבה יותר ביקורים. זה מה שנותר להוסיף:",
    complete: "כל הכבוד, הדף שלך מלא!",
    levels: { essential: "חובה", recommended: "מומלץ", bonus: "בונוס" },
    items: {
      mainPhoto: "תמונה ראשית",
      gallery: `לפחות ${MIN_GALLERY_PHOTOS} תמונות בגלריה`,
      description: "תיאור של כמה שורות",
      hours: "שעות הפתיחה שלך",
      contact: "טלפון או WhatsApp",
      location: "הכתובת והמיקום שלך במפה",
      menu: "התפריט / מחירון שלך בקוד QR",
      links: "האתר או הרשתות החברתיות שלך",
    },
  },
};

export function profileCompletionStrings(locale: string): Strings {
  return STRINGS[locale] ?? STRINGS.fr;
}

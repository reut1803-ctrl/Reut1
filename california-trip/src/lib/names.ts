import { SPOTS } from "@/content/sfGuide";

// השם הרשמי באנגלית לכל מקום באפליקציה — כדי לזהות שלטים, להקליד בניווט ולחפש במקום.

const HEB = /[֐-׿]/;
export const hasHebrew = (s?: string | null) => !!s && HEB.test(s);

type Named = { name?: string | null; nameEn?: string | null; lat?: number | null; lng?: number | null; address?: string | null };

function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const r = (d: number) => (d * Math.PI) / 180;
  const x = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

const clean = (s: string) => s.replace(/^דוגמה\s*·\s*/, "").trim();

/** השם באנגלית, או null אם השם הראשי כבר באנגלית (אין צורך בשורה שנייה) */
export function englishName(p: Named): string | null {
  const he = p.name ? clean(p.name) : "";
  if (p.nameEn && p.nameEn.trim() && p.nameEn.trim() !== he) return p.nameEn.trim();
  // מקום מהמדריך: לפי שם או לפי קרבה (עד 250 מ׳)
  const byName = SPOTS.find((s) => s.name === he);
  const byPlace = typeof p.lat === "number" && typeof p.lng === "number"
    ? SPOTS.find((s) => km(s, { lat: p.lat!, lng: p.lng! }) < 0.25)
    : undefined;
  const spot = byName ?? byPlace;
  if (spot?.titleEn) return spot.titleEn;
  if (he && !hasHebrew(he)) return null;
  // אחרת: החלק הראשון של הכתובת, אם הוא באנגלית
  const first = p.address?.split(",")[0]?.trim();
  if (first && !hasHebrew(first) && first !== he && !/^\d+$/.test(first)) return first;
  return null;
}

/** לשמירה: השם באנגלית של מקום שנבחר בחיפוש */
export function englishForSave(p: { name: string; nameEn?: string | null; address?: string | null; lat?: number; lng?: number }): string | null {
  return englishName(p) ?? (hasHebrew(p.name) ? null : p.name);
}

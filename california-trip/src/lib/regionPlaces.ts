"use client";

// מקומות בילוי לכל אזור: המדריך האצור + מקומות אמיתיים מ-OpenStreetMap סביב האזור שנבחר.
// כך החיפוש לא "נתקע" על סן פרנסיסקו — פאלו אלטו, סן חוזה, סנטה קרוז או כל כתובת אחרת.

import { useEffect, useState } from "react";
import { CHABAD, SPOTS, type Interest, type KidsMood, type Spot } from "@/content/sfGuide";
import { driveHours, type Origin } from "./context";
import { viaServer } from "./places";
import { KOSHER_FRIENDLY_BRANDS, kosherQuery, nearbyQuery, parseNearby, type KosherMode, type NearbyRaw } from "./nearbyQuery";

/** סוג מקום — לסינון */
export type Kind = "nature" | "beach" | "kids" | "museum" | "views" | "attraction" | "playground" | "kosher" | "shopping" | "library" | "indoorplay" | "farm" | "horses" | "boats";

export const KINDS: { id: Kind | "all"; label: string }[] = [
  { id: "all", label: "הכל" },
  { id: "playground", label: "גני שעשועים" },
  { id: "kosher", label: "כשר" },
  { id: "shopping", label: "קניות ורחובות" },
  { id: "library", label: "ספריות" },
  { id: "indoorplay", label: "משחקיות מקורות" },
  { id: "farm", label: "חוות וחיות משק" },
  { id: "horses", label: "רכיבה על סוסים" },
  { id: "boats", label: "סירות ושייט" },
  { id: "nature", label: "טבע ופארקים" },
  { id: "beach", label: "חופים ומים" },
  { id: "kids", label: "משחק ובעלי חיים" },
  { id: "museum", label: "מוזיאונים" },
  { id: "views", label: "תצפיות" },
  { id: "attraction", label: "אטרקציות" },
];

/** quiet = מקום שירות (סופרמרקט, בית כנסת) — מופיע רק כשבוחרים את הסוג שלו, לא ב"הכל" */
export type RegionPlace = Spot & { kinds: Kind[]; source: "guide" | "osm"; quality: number; quiet?: boolean };

/** אזורים נפוצים — בחירה מהירה */
export const QUICK_REGIONS: { name: string; lat: number; lng: number }[] = [
  { name: "סן פרנסיסקו", lat: 37.7749, lng: -122.4194 },
  { name: "סוסליטו", lat: 37.8591, lng: -122.4853 },
  { name: "ברקלי", lat: 37.8716, lng: -122.2727 },
  { name: "אוקלנד", lat: 37.8044, lng: -122.2712 },
  { name: "סן קרלוס", lat: 37.5072, lng: -122.2605 },
  { name: "פאלו אלטו", lat: 37.4419, lng: -122.143 },
  { name: "האף מון ביי", lat: 37.4636, lng: -122.4286 },
  { name: "סן חוזה", lat: 37.3382, lng: -121.8863 },
  { name: "סנטה קרוז", lat: 36.9741, lng: -122.0308 },
  { name: "מונטריי", lat: 36.6002, lng: -121.8947 },
  { name: "כרמל", lat: 36.5552, lng: -121.9233 },
];

/** טווחי נסיעה — ברירת המחדל: עד חצי שעה */
export const RADII: { h: number; label: string }[] = [
  { h: 0.25, label: "עד 15 דק׳" },
  { h: 0.5, label: "עד 30 דק׳" },
  { h: 1, label: "עד שעה" },
  { h: 2, label: "עד שעתיים" },
];
export const DEFAULT_RADIUS = 0.5;

// ---------- המדריך → סוגים ----------

function guideKinds(s: Spot): Kind[] {
  const k = new Set<Kind>();
  if (s.interests.includes("nature") || s.interests.includes("walks")) k.add("nature");
  if (s.interests.includes("beach")) k.add("beach");
  if (s.interests.includes("museums")) k.add("museum");
  if (s.interests.includes("views")) k.add("views");
  if (s.cat === "kids" || s.interests.includes("animals") || s.interests.includes("rides")) k.add("kids");
  if ((s.cat === "city" || s.cat === "daytrip") && !s.kindsHint) k.add("attraction");
  for (const h of s.kindsHint ?? []) k.add(h as Kind);
  if (s.indoor && s.cat === "kids" && s.kids.includes("play")) k.add("indoorplay");
  return [...k];
}

// ---------- OpenStreetMap → מקום ----------

type Raw = NearbyRaw;

type Profile = { kinds: Kind[]; interests: Interest[]; kids: KidsMood[]; indoor: boolean; best: Spot["best"]; hours: number; why: string; base: number; typeHe?: string; tip?: string; quiet?: boolean };

const KOSHER_TIP = "לוודא תעודת כשרות עדכנית במקום לפני שמזמינים.";

function profileOf(t: Record<string, string>, name = ""): Profile | null {
  const tour = t.tourism, lei = t.leisure, nat = t.natural, hist = t.historic, am = t.amenity, shop = t.shop;
  // כשר — קודם לכל השאר (מסעדה, בית קפה, מאפייה או חנות)
  if (t["diet:kosher"] === "yes" || t["diet:kosher"] === "only" || /kosher/i.test(t.cuisine ?? "")) {
    const type = am === "cafe" ? "בית קפה כשר" : shop === "bakery" ? "מאפייה כשרה" : /sushi/i.test(t.cuisine ?? "") ? "סושי כשר" : shop === "supermarket" || shop === "convenience" || shop === "deli" ? "חנות מוצרים כשרים" : am === "fast_food" ? "אוכל מהיר כשר" : "מסעדה כשרה";
    return { kinds: ["kosher"], interests: ["food"], kids: ["calm"], indoor: true, best: "any", hours: 0.75, why: `${type} באזור — לפי המידע במפה הפתוחה.`, base: 7, typeHe: type, tip: KOSHER_TIP };
  }
  const chabadName = /chabad|lubavitch|חב"ד|חב״ד/i.test(`${name} ${t.denomination ?? ""}`);
  if ((am === "place_of_worship" && t.religion === "jewish") || chabadName) {
    const chabad = chabadName;
    return { kinds: ["kosher"], interests: [], kids: [], indoor: true, best: "any", hours: 0.5, why: chabad ? "בית חב״ד — אפשר לשאול שם על אוכל כשר, מניין ושבת באזור." : "בית כנסת — אפשר לשאול שם על אוכל כשר ומניין באזור.", base: 4, typeHe: chabad ? "בית חב״ד" : "בית כנסת", quiet: true };
  }
  if (shop === "supermarket" && t.brand && KOSHER_FRIENDLY_BRANDS.includes(t.brand)) {
    return { kinds: ["kosher", "shopping"], interests: ["food"], kids: [], indoor: true, best: "any", hours: 0.5, why: "סופרמרקט גדול עם הרבה מוצרים בהשגחה (סימוני OU, OK, Kof-K ועוד).", base: 3, typeHe: "סופרמרקט — מוצרים כשרים", tip: "לבדוק את סימון הכשרות על כל מוצר — לא כל המוצרים כשרים.", quiet: true };
  }
  if (t.zoo === "petting_zoo") return { kinds: ["farm", "kids"], interests: ["animals"], kids: ["animals", "play"], indoor: false, best: "morning", hours: 1.5, why: "פינת ליטוף — חיות משק מקרוב.", base: 6, typeHe: "פינת ליטוף" };
  if (shop === "farm") return { kinds: ["farm"], interests: ["food", "nature"], kids: ["calm"], indoor: false, best: "morning", hours: 0.75, why: "חווה עם דוכן תוצרת טרייה" + (t.produce ? ` (${t.produce.replace(/;/g, ", ")})` : "") + ".", base: 4, typeHe: "חווה / דוכן חקלאי", tip: "קטיף עצמי רק בעונה — לבדוק לפני היציאה." };
  if (lei === "horse_riding") return { kinds: ["horses"], interests: ["animals", "rides"], kids: ["animals"], indoor: false, best: "morning", hours: 1.5, why: "חוות סוסים — לבדוק אם יש רכיבה למבקרים ומאיזה גיל.", base: 3, typeHe: "חוות סוסים", tip: "חלק מהחוות פרטיות או לתלמידים בלבד — להתקשר לפני." };
  if (am === "boat_rental") return { kinds: ["boats"], interests: ["rides", "beach"], kids: ["water", "play"], indoor: false, best: "afternoon", hours: 1.5, why: "השכרת סירות / קיאקים.", base: 6, typeHe: "השכרת סירות" };
  if (am === "library") return { kinds: ["library", "kids"], interests: [], kids: ["calm"], indoor: true, best: "any", hours: 1, why: "ספרייה ציבורית עם פינת ילדים — מקום שקט וחמים, גם ביום גשום.", base: 5, typeHe: "ספרייה ציבורית", tip: "בהרבה ספריות יש שעת סיפור (Storytime) לילדים — לבדוק בלוח באתר הספרייה." };
  if (lei === "indoor_play" || lei === "trampoline_park") return { kinds: ["indoorplay", "kids"], interests: ["rides"], kids: ["play"], indoor: true, best: "any", hours: 1.5, why: lei === "trampoline_park" ? "פארק טרמפולינות מקורה — לפרוק אנרגיה ביום קר או גשום." : "משחקייה מקורה — מושלמת ליום קר או גשום.", base: 6, typeHe: lei === "trampoline_park" ? "פארק טרמפולינות" : "משחקייה מקורה" };
  if (shop === "mall" || shop === "department_store") return { kinds: ["shopping"], interests: ["city"], kids: ["calm"], indoor: shop === "department_store", best: "any", hours: 1.5, why: shop === "mall" ? "מרכז קניות באזור." : "חנות כלבו גדולה.", base: shop === "mall" ? 5 : 2, typeHe: shop === "mall" ? "מרכז קניות" : "חנות כלבו" };
  if (tour === "aquarium") return { kinds: ["kids", "museum"], interests: ["animals", "museums"], kids: ["animals", "science", "water"], indoor: true, best: "any", hours: 2.5, why: "אקווריום — דגים ויצורי ים מקרוב, גם ביום גשום.", base: 5 };
  if (tour === "zoo") return { kinds: ["kids"], interests: ["animals"], kids: ["animals", "play"], indoor: false, best: "morning", hours: 2.5, why: "גן חיות — מקום מעולה לבנות.", base: 5 };
  if (tour === "theme_park" || lei === "water_park") return { kinds: ["kids", "attraction"], interests: ["rides"], kids: ["play", ...(lei === "water_park" ? (["water"] as KidsMood[]) : [])], indoor: false, best: "any", hours: 3, why: lei === "water_park" ? "פארק מים — משחקי מים לכל המשפחה." : "פארק שעשועים עם מתקנים.", base: 5 };
  if (tour === "museum") return { kinds: ["museum"], interests: ["museums"], kids: ["science"], indoor: true, best: "any", hours: 2, why: "מוזיאון באזור — טוב גם ליום גשום.", base: 4 };
  if (tour === "gallery") return { kinds: ["museum"], interests: ["museums"], kids: [], indoor: true, best: "any", hours: 1, why: "גלריה לאמנות.", base: 2 };
  if (nat === "beach") return { kinds: ["beach"], interests: ["beach"], kids: ["water", "play"], indoor: false, best: "afternoon", hours: 1.5, why: "חוף באזור — חול, ים ושקיעה.", base: 4 };
  if (tour === "viewpoint") return { kinds: ["views"], interests: ["views"], kids: [], indoor: false, best: "sunset", hours: 0.5, why: "נקודת תצפית.", base: 3 };
  if (nat === "peak") return { kinds: ["views", "nature"], interests: ["views", "nature"], kids: [], indoor: false, best: "sunset", hours: 1.5, why: "פסגה עם נוף.", base: 2 };
  if (t.man_made === "lighthouse" || hist === "lighthouse") return { kinds: ["views", "attraction"], interests: ["views"], kids: ["calm"], indoor: false, best: "afternoon", hours: 0.75, why: "מגדלור — נוף לים.", base: 3 };
  if (lei === "nature_reserve") return { kinds: ["nature"], interests: ["nature", "walks"], kids: ["calm"], indoor: false, best: "morning", hours: 2, why: "שמורת טבע — שבילי הליכה בטבע.", base: 3 };
  if (lei === "garden") return { kinds: ["nature"], interests: ["nature", "walks"], kids: ["calm"], indoor: false, best: "any", hours: 1, why: "גן — מקום רגוע לטייל.", base: 2 };
  if (lei === "playground") return { kinds: ["playground", "kids"], interests: [], kids: ["play"], indoor: (t.indoor === "yes"), best: "any", hours: 1, why: (t.indoor === "yes") ? "משחקייה מקורה." : "גן שעשועים שכונתי — מגלשות, נדנדות ומקום לרוץ.", base: 3, typeHe: (t.indoor === "yes") ? "משחקייה מקורה" : "גן שעשועים" };
  if (lei === "park") return { kinds: ["nature"], interests: ["nature", "walks"], kids: ["play", "calm"], indoor: false, best: "any", hours: 1.5, why: "פארק — מקום לרוץ, לשחק ולנוח.", base: 1 };
  if (lei === "marina") return { kinds: ["beach", "views"], interests: ["walks", "views"], kids: ["calm"], indoor: false, best: "afternoon", hours: 1, why: "מרינה וטיילת ליד המים.", base: 2 };
  if (hist === "fort" || hist === "monument") return { kinds: ["attraction"], interests: ["city"], kids: [], indoor: false, best: "any", hours: 0.75, why: "אתר היסטורי.", base: 2 };
  if (tour === "attraction") return { kinds: ["attraction"], interests: ["city"], kids: [], indoor: false, best: "any", hours: 1, why: "אטרקציה מקומית.", base: 3 };
  return null;
}

const TYPE_HE: [(t: Record<string, string>) => boolean, string][] = [
  [(t) => t.tourism === "aquarium", "אקווריום"], [(t) => t.tourism === "zoo", "גן חיות"], [(t) => t.leisure === "water_park", "פארק מים"],
  [(t) => t.tourism === "theme_park", "פארק שעשועים"], [(t) => t.tourism === "museum", "מוזיאון"], [(t) => t.tourism === "gallery", "גלריה"],
  [(t) => t.natural === "beach", "חוף"], [(t) => t.tourism === "viewpoint", "תצפית"], [(t) => t.natural === "peak", "פסגה"],
  [(t) => t.man_made === "lighthouse" || t.historic === "lighthouse", "מגדלור"], [(t) => t.leisure === "nature_reserve", "שמורת טבע"],
  [(t) => t.leisure === "garden", "גן"], [(t) => t.leisure === "playground", "גן שעשועים"], [(t) => t.leisure === "park", "פארק"],
  [(t) => t.leisure === "marina", "מרינה"], [(t) => !!t.historic, "אתר היסטורי"], [(t) => t.tourism === "attraction", "אטרקציה"],
];

function addressOf(t: Record<string, string>): string | undefined {
  const street = [t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" ");
  const full = [street, t["addr:city"]].filter(Boolean).join(", ");
  return street ? full : undefined;
}

function toPlace(r: Raw): RegionPlace | null {
  // מקומות פרטיים / סגורים לציבור — לא מציגים (בשני המסלולים: דרך השרת ובגיבוי הישיר)
  if (r.tags.access === "private" || r.tags.access === "no") return null;
  const p = profileOf(r.tags, `${r.name} ${r.nameEn ?? ""}`);
  if (!p) return null;
  const typeHe = p.typeHe ?? TYPE_HE.find(([test]) => test(r.tags))?.[1];
  const wiki = r.tags.wikipedia?.startsWith("en:") ? r.tags.wikipedia.slice(3) : undefined;
  // איכות: מקומות מוכרים (ויקיפדיה/אתר) עולים למעלה, פארקים שכונתיים קטנים יורדים
  const quality = p.base + (r.tags.wikipedia || r.tags.wikidata ? 3 : 0) + (r.tags.website ? 1 : 0) + (r.tags.opening_hours ? 1 : 0);
  const entry = r.tags.fee === "no" ? "free" : r.tags.fee === "yes" ? "paid" : undefined;
  return {
    id: `osm-${r.id}`,
    name: r.name,
    en: r.nameEn ?? r.name,
    // השם באנגלית מוצג כשורה שנייה רק כשהשם הראשי בעברית
    titleEn: r.nameEn && r.nameEn !== r.name ? r.nameEn : undefined,
    lat: r.lat,
    lng: r.lng,
    cat: p.kinds.includes("kids") ? "kids" : p.kinds.includes("beach") ? "beach" : p.kinds.includes("nature") ? "nature" : "city",
    interests: p.interests,
    kids: p.kids,
    indoor: p.indoor || r.tags.indoor === "yes",
    best: p.best,
    hours: p.hours,
    why: p.why,
    wiki,
    entry,
    tip: p.tip,
    typeHe,
    addr: addressOf(r.tags),
    hoursRaw: r.tags.opening_hours,
    kinds: p.kinds,
    source: "osm",
    quality,
    quiet: p.quiet,
  };
}

// ---------- טעינה ----------

async function fetchNearby(lat: number, lng: number, radiusKm: number): Promise<Raw[]> {
  const key = `nb2:${lat.toFixed(2)},${lng.toFixed(2)},${Math.round(radiusKm)}`;
  try { const c = sessionStorage.getItem(key); if (c) return JSON.parse(c); } catch { /* */ }
  let v: Raw[] | null = null;
  try { v = await viaServer<Raw[]>({ action: "nearby", lat, lng, radiusKm }); } catch { v = null; }
  if (!v) {
    // גיבוי (למשל בתצוגה מקדימה, בלי שרת): ישירות מ-OpenStreetMap
    const r = Math.round(Math.min(30, Math.max(3, radiusKm)) * 1000);
    const res = await fetch("https://overpass-api.de/api/interpreter", { method: "POST", body: "data=" + encodeURIComponent(nearbyQuery(lat, lng, r)), headers: { "Content-Type": "application/x-www-form-urlencoded" } });
    if (!res.ok) throw new Error("overpass");
    const d = (await res.json()) as { elements: Parameters<typeof parseNearby>[0] };
    v = parseNearby(d.elements);
  }
  try { sessionStorage.setItem(key, JSON.stringify(v)); } catch { /* */ }
  return v;
}

export type RegionState = "loading" | "ok" | "guide-only" | "empty";

/**
 * כל המקומות באזור שנבחר ובטווח הנסיעה: מהמדריך (שבטווח) + מ-OpenStreetMap.
 * guide-only = לא הצלחנו להביא מקומות מהאזור (אין רשת) — מציגים רק את המדריך.
 */
export function useRegionPlaces(origin: Origin, radiusH: number): { places: RegionPlace[]; state: RegionState } {
  const [osm, setOsm] = useState<RegionPlace[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let off = false;
    setOsm(null);
    setFailed(false);
    // רדיוס החיפוש בק״מ לפי זמן הנסיעה (עם תקרה, כדי שהבקשה תישאר קלה)
    const km = Math.min(30, Math.max(5, radiusH * 40));
    fetchNearby(origin.lat, origin.lng, km)
      .then((raw) => {
        if (off) return;
        const all = raw.map(toPlace).filter((x): x is RegionPlace => !!x)
          .sort((a, b) => b.quality - a.quality);
        // מכסה לכל סוג — כדי שפארקים לא ידחקו החוצה ספריות, כשר וקניות
        const pick = new Map<string, RegionPlace>();
        for (const k of KINDS) {
          if (k.id === "all") continue;
          all.filter((p) => p.kinds[0] === k.id || p.kinds.includes(k.id as Kind)).slice(0, 14).forEach((p) => pick.set(p.id, p));
        }
        setOsm([...pick.values()].sort((a, b) => b.quality - a.quality));
      })
      .catch(() => { if (!off) { setFailed(true); setOsm([]); } });
    return () => { off = true; };
  }, [origin.lat, origin.lng, radiusH]);

  const guide: RegionPlace[] = SPOTS.map((s) => ({ ...s, kinds: guideKinds(s), source: "guide" as const, quality: 8 }));
  const inRange = (p: { lat: number; lng: number }) => driveHours(origin, p) <= radiusH + 0.05;
  const guideIn = guide.filter(inRange);
  // מקום מ-OSM שכבר קיים במדריך (באותו מקום) — לא מציגים פעמיים
  // (צמוד ממש — או קרוב ועם מילה משותפת בשם; כך מקום שכן ושונה לא נבלע)
  const words = (x: string) => new Set(x.toLowerCase().split(/[^a-z0-9\u0590-\u05ff]+/).filter((w) => w.length > 3));
  const same = (g: RegionPlace, p: RegionPlace) => {
    const dLat = Math.abs(g.lat - p.lat), dLng = Math.abs(g.lng - p.lng);
    if (dLat < 0.0008 && dLng < 0.0008) return true;
    if (dLat > 0.004 || dLng > 0.004) return false;
    const gw = words(`${g.en} ${g.titleEn ?? ""}`);
    return [...words(`${p.name} ${p.en}`)].some((w) => gw.has(w));
  };
  const osmIn = (osm ?? []).filter(inRange).filter((p) => !guideIn.some((g) => same(g, p)));
  const places = [...guideIn, ...osmIn];

  const state: RegionState = osm === null ? "loading" : failed ? "guide-only" : places.length === 0 ? "empty" : "ok";
  return { places, state };
}

// ---------- שמירה בלב: "צילום" של המקום, כדי שגם מקום מכל אזור יופיע ביומן ----------

export type SpotSnap = Pick<Spot, "name" | "en" | "lat" | "lng" | "cat" | "interests" | "kids" | "indoor" | "best" | "hours" | "why"> & Partial<Pick<Spot, "titleEn" | "wiki" | "entry" | "addr" | "hoursRaw" | "typeHe" | "tip">>;

export function snapshotOf(s: Spot): SpotSnap {
  const snap: SpotSnap = { name: s.name, en: s.en, lat: s.lat, lng: s.lng, cat: s.cat, interests: s.interests, kids: s.kids, indoor: s.indoor, best: s.best, hours: s.hours, why: s.why };
  if (s.titleEn) snap.titleEn = s.titleEn;
  if (s.wiki) snap.wiki = s.wiki;
  if (s.entry) snap.entry = s.entry;
  if (s.addr) snap.addr = s.addr;
  if (s.hoursRaw) snap.hoursRaw = s.hoursRaw;
  if (s.typeHe) snap.typeHe = s.typeHe;
  if (s.tip) snap.tip = s.tip;
  return snap;
}

/** מקום שמור: מהמדריך לפי מזהה, ואם לא — מה"צילום" שנשמר איתו */
export function savedSpot(id: string, snap?: SpotSnap | null): Spot | null {
  const g = SPOTS.find((s) => s.id === id) ?? CHABAD.find((s) => s.id === id);
  if (g) return g;
  if (!snap || typeof snap.lat !== "number") return null;
  return { id, ...snap, interests: snap.interests ?? [], kids: snap.kids ?? [] };
}

// ---------- כשר / חב״ד ברדיוס רחב (למסך "מסעדות כשרות" ו"בית חב״ד") ----------

export type { KosherMode };

/** הרשימה הקבועה שלנו (מיידית, בלי רשת), ממוינת לפי קרבה */
export function kosherCurated(lat: number, lng: number, mode: KosherMode): RegionPlace[] {
  const base = mode === "food" ? SPOTS.filter((g) => g.kindsHint?.includes("kosher")) : CHABAD;
  return sortNear(base.map((g) => ({ ...g, kinds: ["kosher" as Kind], source: "guide" as const, quality: 8 })), lat, lng);
}

function sortNear<T extends { lat: number; lng: number }>(list: T[], lat: number, lng: number): T[] {
  const d2 = (p: { lat: number; lng: number }) => (p.lat - lat) ** 2 + ((p.lng - lng) * Math.cos((lat * Math.PI) / 180)) ** 2;
  return [...list].sort((a, b) => d2(a) - d2(b));
}

/** מקומות נוספים מהמפה החיה (בלי הרשימה הקבועה) */
export async function fetchKosher(lat: number, lng: number, mode: KosherMode): Promise<RegionPlace[]> {
  const key = `ks2:${mode}:${lat.toFixed(2)},${lng.toFixed(2)}`;
  let raw: Raw[] | null = null;
  try { const c = sessionStorage.getItem(key); if (c) raw = JSON.parse(c); } catch { /* */ }
  if (!raw) {
    try { raw = await viaServer<Raw[]>({ action: "kosher", lat, lng, mode }); } catch { raw = null; }
    if (!raw) {
      const ac = new AbortController();
      const t = setTimeout(() => ac.abort(), 15000);
      try {
        const res = await fetch("https://overpass-api.de/api/interpreter", { method: "POST", signal: ac.signal, body: "data=" + encodeURIComponent(kosherQuery(lat, lng, 60000, mode)), headers: { "Content-Type": "application/x-www-form-urlencoded" } });
        if (!res.ok) throw new Error("overpass");
        const d = (await res.json()) as { elements: Parameters<typeof parseNearby>[0] };
        raw = parseNearby(d.elements);
      } finally { clearTimeout(t); }
    }
    try { sessionStorage.setItem(key, JSON.stringify(raw)); } catch { /* */ }
  }
  return raw.map(toPlace).filter((p): p is RegionPlace => !!p && p.kinds.includes("kosher"))
    .filter((p) => (mode === "chabad" ? p.typeHe === "בית חב״ד" : !p.quiet));
}

/** מאחד: הרשימה הקבועה + המפה החיה, בלי כפילויות, לפי קרבה */
export function mergeKosher(curated: RegionPlace[], live: RegionPlace[], lat: number, lng: number): RegionPlace[] {
  const words = (x: string) => new Set(x.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3 && w !== "chabad" && w !== "kosher"));
  const dup = (g: RegionPlace, p: RegionPlace) => {
    if (Math.abs(g.lat - p.lat) < 0.002 && Math.abs(g.lng - p.lng) < 0.002) return true;
    const gw = words(`${g.en} ${g.titleEn ?? ""}`);
    return Math.abs(g.lat - p.lat) < 0.05 && Math.abs(g.lng - p.lng) < 0.05 && [...words(`${p.name} ${p.en}`)].some((w) => gw.has(w));
  };
  return sortNear([...curated, ...live.filter((p) => !curated.some((g) => dup(g, p)))], lat, lng);
}

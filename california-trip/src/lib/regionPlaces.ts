"use client";

// מקומות בילוי לכל אזור: המדריך האצור + מקומות אמיתיים מ-OpenStreetMap סביב האזור שנבחר.
// כך החיפוש לא "נתקע" על סן פרנסיסקו — פאלו אלטו, סן חוזה, סנטה קרוז או כל כתובת אחרת.

import { useEffect, useState } from "react";
import { SPOTS, type Interest, type KidsMood, type Spot } from "@/content/sfGuide";
import { driveHours, type Origin } from "./context";
import { viaServer } from "./places";

/** סוג מקום — לסינון */
export type Kind = "nature" | "beach" | "kids" | "museum" | "views" | "attraction";

export const KINDS: { id: Kind | "all"; label: string }[] = [
  { id: "all", label: "הכל" },
  { id: "nature", label: "טבע ופארקים" },
  { id: "beach", label: "חופים ומים" },
  { id: "kids", label: "משחק ובעלי חיים" },
  { id: "museum", label: "מוזיאונים" },
  { id: "views", label: "תצפיות" },
  { id: "attraction", label: "אטרקציות" },
];

export type RegionPlace = Spot & { kinds: Kind[]; source: "guide" | "osm"; quality: number };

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
  if (s.cat === "city" || s.cat === "daytrip") k.add("attraction");
  return [...k];
}

// ---------- OpenStreetMap → מקום ----------

type Raw = { id: string; name: string; nameEn: string | null; lat: number; lng: number; tags: Record<string, string> };

type Profile = { kinds: Kind[]; interests: Interest[]; kids: KidsMood[]; indoor: boolean; best: Spot["best"]; hours: number; why: string; base: number };

function profileOf(t: Record<string, string>): Profile | null {
  const tour = t.tourism, lei = t.leisure, nat = t.natural, hist = t.historic;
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
  if (lei === "playground") return { kinds: ["kids"], interests: [], kids: ["play"], indoor: false, best: "any", hours: 1, why: "מגרש משחקים.", base: 2 };
  if (lei === "park") return { kinds: ["nature"], interests: ["nature", "walks"], kids: ["play", "calm"], indoor: false, best: "any", hours: 1.5, why: "פארק — מקום לרוץ, לשחק ולנוח.", base: 1 };
  if (lei === "marina") return { kinds: ["beach", "views"], interests: ["walks", "views"], kids: ["calm"], indoor: false, best: "afternoon", hours: 1, why: "מרינה וטיילת ליד המים.", base: 2 };
  if (hist === "fort" || hist === "monument") return { kinds: ["attraction"], interests: ["city"], kids: [], indoor: false, best: "any", hours: 0.75, why: "אתר היסטורי.", base: 2 };
  if (tour === "attraction") return { kinds: ["attraction"], interests: ["city"], kids: [], indoor: false, best: "any", hours: 1, why: "אטרקציה מקומית.", base: 3 };
  return null;
}

function toPlace(r: Raw): RegionPlace | null {
  // מקומות פרטיים / סגורים לציבור — לא מציגים (בשני המסלולים: דרך השרת ובגיבוי הישיר)
  if (r.tags.access === "private" || r.tags.access === "no") return null;
  const p = profileOf(r.tags);
  if (!p) return null;
  const wiki = r.tags.wikipedia?.startsWith("en:") ? r.tags.wikipedia.slice(3) : undefined;
  // איכות: מקומות מוכרים (ויקיפדיה/אתר) עולים למעלה, פארקים שכונתיים קטנים יורדים
  const quality = p.base + (r.tags.wikipedia || r.tags.wikidata ? 3 : 0) + (r.tags.website ? 1 : 0);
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
    kinds: p.kinds,
    source: "osm",
    quality,
  };
}

// ---------- טעינה ----------

async function fetchNearby(lat: number, lng: number, radiusKm: number): Promise<Raw[]> {
  const key = `nb:${lat.toFixed(2)},${lng.toFixed(2)},${Math.round(radiusKm)}`;
  try { const c = sessionStorage.getItem(key); if (c) return JSON.parse(c); } catch { /* */ }
  let v: Raw[] | null = null;
  try { v = await viaServer<Raw[]>({ action: "nearby", lat, lng, radiusKm }); } catch { v = null; }
  if (!v) {
    // גיבוי (למשל בתצוגה מקדימה, בלי שרת): ישירות מ-OpenStreetMap
    const r = Math.round(Math.min(30, Math.max(3, radiusKm)) * 1000);
    const A = `(around:${r},${lat.toFixed(5)},${lng.toFixed(5)})`;
    const q = `[out:json][timeout:25];(nwr${A}["tourism"~"^(attraction|museum|zoo|aquarium|viewpoint|theme_park|gallery)$"]["name"];nwr${A}["leisure"~"^(park|playground|nature_reserve|garden|water_park|marina)$"]["name"];nwr${A}["natural"~"^(beach|peak)$"]["name"];nwr${A}["man_made"="lighthouse"]["name"];);out center tags 250;`;
    const res = await fetch("https://overpass-api.de/api/interpreter", { method: "POST", body: "data=" + encodeURIComponent(q), headers: { "Content-Type": "application/x-www-form-urlencoded" } });
    if (!res.ok) throw new Error("overpass");
    const d = (await res.json()) as { elements: { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }[] };
    v = d.elements.flatMap((el) => {
      const la = el.lat ?? el.center?.lat, lo = el.lon ?? el.center?.lon, t = el.tags ?? {};
      return typeof la === "number" && typeof lo === "number" && t.name ? [{ id: `${el.type}/${el.id}`, name: t["name:he"] || t.name, nameEn: t["name:en"] || t.name, lat: la, lng: lo, tags: t }] : [];
    });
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
        const list = raw.map(toPlace).filter((x): x is RegionPlace => !!x)
          .sort((a, b) => b.quality - a.quality)
          .slice(0, 60);
        setOsm(list);
      })
      .catch(() => { if (!off) { setFailed(true); setOsm([]); } });
    return () => { off = true; };
  }, [origin.lat, origin.lng, radiusH]);

  const guide: RegionPlace[] = SPOTS.map((s) => ({ ...s, kinds: guideKinds(s), source: "guide" as const, quality: 8 }));
  const inRange = (p: { lat: number; lng: number }) => driveHours(origin, p) <= radiusH + 0.05;
  const guideIn = guide.filter(inRange);
  // מקום מ-OSM שכבר קיים במדריך (באותו מקום) — לא מציגים פעמיים
  const osmIn = (osm ?? []).filter(inRange).filter((p) => !guideIn.some((g) => Math.abs(g.lat - p.lat) < 0.003 && Math.abs(g.lng - p.lng) < 0.003));
  const places = [...guideIn, ...osmIn];

  const state: RegionState = osm === null ? "loading" : failed ? "guide-only" : places.length === 0 ? "empty" : "ok";
  return { places, state };
}

// ---------- שמירה בלב: "צילום" של המקום, כדי שגם מקום מכל אזור יופיע ביומן ----------

export type SpotSnap = Pick<Spot, "name" | "en" | "lat" | "lng" | "cat" | "interests" | "kids" | "indoor" | "best" | "hours" | "why"> & Partial<Pick<Spot, "titleEn" | "wiki" | "entry">>;

export function snapshotOf(s: Spot): SpotSnap {
  const snap: SpotSnap = { name: s.name, en: s.en, lat: s.lat, lng: s.lng, cat: s.cat, interests: s.interests, kids: s.kids, indoor: s.indoor, best: s.best, hours: s.hours, why: s.why };
  if (s.titleEn) snap.titleEn = s.titleEn;
  if (s.wiki) snap.wiki = s.wiki;
  if (s.entry) snap.entry = s.entry;
  return snap;
}

/** מקום שמור: מהמדריך לפי מזהה, ואם לא — מה"צילום" שנשמר איתו */
export function savedSpot(id: string, snap?: SpotSnap | null): Spot | null {
  const g = SPOTS.find((s) => s.id === id);
  if (g) return g;
  if (!snap || typeof snap.lat !== "number") return null;
  return { id, ...snap, interests: snap.interests ?? [], kids: snap.kids ?? [] };
}

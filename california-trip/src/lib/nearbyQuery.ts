// שאילתת OpenStreetMap (Overpass) למקומות באזור — משותפת לשרת ולגיבוי בדפדפן.
// שני חלקים, כל אחד עם מכסה משלו, כדי שמקומות יומיומיים (כשר, ספריות, קניונים, משחקיות)
// לא "ייבלעו" בין מאות פארקים.

/** סופרמרקטים גדולים עם מבחר מוצרים בהשגחה (לבדוק את הסימון על כל מוצר) */
export const KOSHER_FRIENDLY_BRANDS = ["Trader Joe's", "Whole Foods Market", "Safeway", "Sprouts Farmers Market", "Costco", "Target", "Lucky", "Nob Hill Foods", "Mollie Stone's Markets", "Draeger's Market"];

export function nearbyQuery(lat: number, lng: number, radiusM: number): string {
  const A = `(around:${radiusM},${lat.toFixed(5)},${lng.toFixed(5)})`;
  // מקומות יומיומיים — ברדיוס של עד 12 ק״מ (מספיק לסביבה הקרובה, והבקשה נשארת קלה)
  const B = `(around:${Math.min(radiusM, 12000)},${lat.toFixed(5)},${lng.toFixed(5)})`;
  const brands = KOSHER_FRIENDLY_BRANDS.map((b) => b.replace(/'/g, "\\'")).join("|");
  return `[out:json][timeout:25];(
nwr${A}["tourism"~"^(attraction|museum|zoo|aquarium|viewpoint|theme_park|gallery)$"]["name"];
nwr${A}["leisure"~"^(park|playground|nature_reserve|garden|water_park|marina)$"]["name"];
nwr${A}["natural"~"^(beach|peak)$"]["name"];
nwr${A}["man_made"="lighthouse"]["name"];
nwr${A}["historic"~"^(lighthouse|fort|monument)$"]["name"];
);out center tags 250;(
nwr${B}["diet:kosher"~"^(yes|only)$"]["name"];
nwr${B}["cuisine"~"kosher"]["name"];
nwr${B}["amenity"="place_of_worship"]["religion"="jewish"]["name"];
nwr${B}["amenity"="library"]["name"];
nwr${B}["shop"~"^(mall|department_store)$"]["name"];
nwr${B}["leisure"~"^(indoor_play|trampoline_park)$"]["name"];
nwr${B}["shop"="supermarket"]["brand"~"^(${brands})$"];
);out center tags 200;(
nwr${A}["zoo"="petting_zoo"]["name"];
nwr${A}["shop"="farm"]["name"];
nwr${A}["leisure"="horse_riding"]["name"];
nwr${A}["amenity"="boat_rental"]["name"];
);out center tags 120;`;
}

/** התגיות שצריך מכל מקום — כדי שהתשובה תהיה קלה */
export const NEARBY_KEEP = ["tourism", "leisure", "natural", "man_made", "historic", "wikipedia", "wikidata", "website", "fee", "opening_hours", "indoor", "building", "access", "name:he", "name:en",
  "shop", "amenity", "office", "zoo", "produce", "diet:kosher", "cuisine", "brand", "religion", "denomination", "addr:housenumber", "addr:street", "addr:city"];

type El = { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };
export type NearbyRaw = { id: string; name: string; nameEn: string | null; lat: number; lng: number; tags: Record<string, string> };

/** תשובת Overpass → רשימה נקייה (בלי כפילויות, בלי מקומות פרטיים) */
export function parseNearby(elements: El[]): NearbyRaw[] {
  const seen = new Set<string>();
  return elements.flatMap((el) => {
    const la = el.lat ?? el.center?.lat;
    const lo = el.lon ?? el.center?.lon;
    const t = el.tags ?? {};
    const name = t.name || t.brand;
    if (typeof la !== "number" || typeof lo !== "number" || !name) return [];
    if (t.access === "private" || t.access === "no") return [];
    // אותו שם באותה סביבה = אותו מקום (אבל שני סניפים רחוקים של אותה רשת — שניהם נשארים)
    const k = `${name.toLowerCase()}|${la.toFixed(2)},${lo.toFixed(2)}`;
    if (seen.has(k)) return [];
    seen.add(k);
    const tags = Object.fromEntries(Object.entries(t).filter(([key]) => NEARBY_KEEP.includes(key) || key.startsWith("contact:") || key === "phone"));
    return [{ id: `${el.type}/${el.id}`, name: t["name:he"] || name, nameEn: t["name:en"] || name, lat: la, lng: lo, tags }];
  });
}

/** כשר / חב״ד ברדיוס רחב (עד ~60 ק״מ — מכסה גם את סן פרנסיסקו מחצי האי) */
export type KosherMode = "food" | "chabad";
export function kosherQuery(lat: number, lng: number, radiusM: number, mode: KosherMode): string {
  const A = `(around:${radiusM},${lat.toFixed(5)},${lng.toFixed(5)})`;
  return mode === "food"
    ? `[out:json][timeout:10];(
nwr${A}["diet:kosher"~"^(yes|only)$"]["name"];
nwr${A}["cuisine"~"kosher"]["name"];
);out center tags 150;`
    : `[out:json][timeout:10];(
nwr${A}["name"~"chabad|lubavitch",i];
nwr${A}["amenity"="place_of_worship"]["religion"="jewish"]["denomination"~"chabad|lubavitch|hasidic",i];
);out center tags 100;`;
}

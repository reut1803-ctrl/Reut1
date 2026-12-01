"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { prefsOf, useRows, useTripCtx } from "@/lib/tripContext";
import { formatDrive, fromText, jewishCalendar, driveHours, useOrigin, useShabbat, useWeather, type JewishDay, type Origin } from "@/lib/context";
import LocationBar from "../app/LocationBar";
import { hasHebrew } from "@/lib/names";
import { hoursLines } from "@/lib/details";
import type { Place } from "@/lib/places";
import { rank, freeHours, isShabbatNow, type Prefs, type Rec } from "@/lib/recommend";
import { CATS, INTERESTS, KIDS, type Spot } from "@/content/sfGuide";
import { DEFAULT_RADIUS, KINDS, QUICK_REGIONS, RADII, fetchKosher, kosherCurated, mergeKosher, savedSpot, snapshotOf, useRegionPlaces, type Kind, type KosherMode, type RegionPlace } from "@/lib/regionPlaces";
import type { SavedRow } from "./SavedPlaces";
import { mapsSearchUrl, spotWaze } from "@/lib/places";
import { addDays, heDate, caNow } from "@/lib/time";
import Icon from "../app/Icon";
import { useAuth } from "@/lib/auth";
import Link from "next/link";
import PlaceSheet, { SpotImage, type SheetPlace } from "../app/PlaceSheet";
import EnName from "../app/EnName";
import HoursText from "../app/HoursText";
import { gsap, ScrollTrigger } from "@/lib/gsap";

const ORIGIN_KEY = "ct-discover-origin";

const PACES: { id: Prefs["pace"]; label: string }[] = [
  { id: "calm", label: "רגוע" },
  { id: "balanced", label: "מאוזן" },
  { id: "active", label: "הרבה חוויות" },
];

/** טיפ, עם מספר טלפון לחיץ */
function TipText({ text }: { text: string }) {
  const m = text.match(/(\d{3}-\d{3}-\d{4})/);
  if (!m) return <>{text}</>;
  const [before, after] = [text.slice(0, m.index), text.slice((m.index ?? 0) + m[1].length)];
  return <>{before}<a href={`tel:+1${m[1].replace(/-/g, "")}`} dir="ltr">{m[1]}</a>{after}</>;
}

/** שעות קצרות לכרטיס: היום הנוכחי אם אפשר, אחרת השורה הראשונה */
function shortHours(raw?: string) {
  if (!raw) return null;
  const lines = hoursLines(raw);
  if (lines.length === 0) return null;
  const shown = lines.slice(0, 2);
  return <>{shown.map((l, i) => <span key={i}>{i > 0 && " · "}<HoursText text={l} /></span>)}{lines.length > 2 && " …"}</>;
}

function SpotCard({ spot, drive, reasons, saved, rank: n, onOpen, from, km }: { spot: Spot; drive: number; reasons?: string[]; saved: boolean; rank?: number; onOpen: (s: Spot, plan?: boolean) => void; from: string; km?: number }) {
  const { store } = useTripCtx();
  const { user } = useAuth();
  const w = spotWaze(spot);
  return (
    <article className={`spot ${n === 1 ? "spot--top" : ""}`}>
      <button type="button" className="spot-open" onClick={() => onOpen(spot)} aria-label={`פרטים מלאים: ${spot.name}`}>
        <SpotImage spot={spot} />
        {n ? <span className="spot-n">{n}</span> : null}
        {spot.entry === "free" && <span className="spot-free">חינם</span>}
      </button>
      <div className="spot-content">
        <div className="spot-head">
          <button type="button" className="spot-title" onClick={() => onOpen(spot)}>
            {spot.typeHe && <span className="spot-type">{spot.typeHe}</span>}
            <h3 dir="auto">{spot.name}</h3>
            <EnName en={spot.titleEn} />
          </button>
          <button
            type="button"
            className={`heart ${saved ? "heart--on" : ""}`}
            aria-pressed={saved}
            aria-label={saved ? "הסרה מהשמורים" : "שמירה"}
            onClick={() => (saved ? store.remove("saved", spot.id) : store.set("saved", spot.id, { savedAt: Date.now(), by: user?.name ?? "", snap: snapshotOf(spot) }))}
          >
            <Icon name="heart" />
          </button>
        </div>
        <span className="spot-meta">{km != null && `${km < 10 ? km.toFixed(1) : Math.round(km)} ק״מ · `}{formatDrive(drive)} נסיעה {from} · כ-{spot.hours >= 1 ? `${spot.hours} שע׳` : `${Math.round(spot.hours * 60)} דק׳`} במקום{spot.indoor ? " · מקורה" : ""}</span>
        <p className="spot-why">{spot.why}</p>
        {(spot.addr || spot.hoursRaw || spot.hoursNote) && (
          <dl className="spot-facts">
            {spot.addr && <div><dt aria-label="כתובת"><Icon name="pin" /></dt><dd dir="ltr">{spot.addr}</dd></div>}
            {(spot.hoursRaw || spot.hoursNote) && <div><dt>שעות</dt><dd>{shortHours(spot.hoursRaw) ?? spot.hoursNote}</dd></div>}
          </dl>
        )}
        {spot.tip && /כשרות|כשרים|טלפון|chabadnp/.test(spot.tip) && <p className="spot-warn"><TipText text={spot.tip} /></p>}
        {spot.typeHe !== "בית חב״ד" && (
          <div className="spot-fit">
            {spot.kids.length > 0 && <span>מתאים לבנות</span>}
            <span>{spot.indoor ? "מקורה — טוב גם בגשם" : "בחוץ — ליום יבש"}</span>
          </div>
        )}
        {spot.season && <p className="spot-season">{spot.season}</p>}
        {reasons && reasons.length > 0 && (
          <div className="reasons">{reasons.filter((r) => !r.startsWith("נסיעה")).slice(0, 3).map((r) => <span key={r} className="reason">{r}</span>)}</div>
        )}
        <div className="act-actions">
          <button type="button" className="chip-btn chip-btn--dark" onClick={() => onOpen(spot)}>כל הפרטים</button>
          {w && <a className="chip-btn chip-btn--waze" href={w} target="_blank" rel="noopener noreferrer"><Icon name="waze" />Waze</a>}
          <button type="button" className="chip-btn" onClick={() => onOpen(spot, true)} aria-label={`הוספה למסלול: ${spot.name}`}><Icon name="plus" />למסלול</button>
        </div>
      </div>
    </article>
  );
}

/** מרחק בקו אווירי (ק״מ) */
function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const DRAWER_TEXT: Record<KosherMode, { title: string; sub: string; empty: string; ext: string }> = {
  food: { title: "מסעדות ובתי קפה כשרים", sub: "מסעדות, בתי קפה, מאפיות וסושי כשר — הקרובים ביותר למעלה", empty: "לא מצאנו מקומות כשרים במפה באזור הזה.", ext: "kosher restaurant" },
  chabad: { title: "בתי חב״ד באזור", sub: "בתי חב״ד — הקרובים ביותר למעלה", empty: "לא מצאנו בתי חב״ד במפה באזור הזה.", ext: "Chabad" },
};

/** מסך פנימי (בתוך האתר) — רשימת מקומות כשרים או בתי חב״ד, ממוינת לפי קרבה */
function KosherDrawer({ mode, origin, from, saved, onOpen, onClose }: { mode: KosherMode | null; origin: Origin; from: string; saved: Set<string>; onOpen: (s: Spot, plan?: boolean) => void; onClose: () => void }) {
  const [list, setList] = useState<RegionPlace[]>([]);
  // מצב המפה החיה: טוען / הסתיים / איטי (עבר זמן קצוב) / נכשל
  const [live, setLive] = useState<"loading" | "done" | "slow" | "failed">("loading");
  const [tries, setTries] = useState(0);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // טעינת הרשימה
  useEffect(() => {
    if (!mode) return;
    let off = false;
    // 1) מיד: הרשימה הקבועה שלנו, ממוינת לפי קרבה
    const curated = kosherCurated(origin.lat, origin.lng, mode);
    setList(curated);
    setLive("loading");
    // 2) אחרי 2.5 שניות בלי תשובה — מפסיקים להציג "מחפשים" (התוצאות יתווספו אם יגיעו)
    const slow = setTimeout(() => { if (!off) setLive((v) => (v === "loading" ? "slow" : v)); }, 2500);
    // 3) ברקע: מקומות נוספים מהמפה החיה
    fetchKosher(origin.lat, origin.lng, mode)
      .then((v) => { if (!off) { setList(mergeKosher(curated, v, origin.lat, origin.lng)); setLive("done"); } })
      .catch(() => { if (!off) setLive("failed"); })
      .finally(() => clearTimeout(slow));
    return () => { off = true; clearTimeout(slow); };
  }, [mode, origin.lat, origin.lng, tries]);

  // פתיחה: נעילת גלילת הדף, כפתור "חזרה" של הטלפון סוגר, ושמירה על נקודת הגלילה
  useEffect(() => {
    if (!mode) return;
    const y = window.scrollY;
    const root = document.documentElement;
    root.classList.add("drawer-open");
    try { history.pushState({ ...(history.state ?? {}), ctDrawer: 1 }, ""); } catch { /* */ }
    const onPop = () => onCloseRef.current();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !root.classList.contains("sheet-open")) close(); };
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    closeBtn.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
      root.classList.remove("drawer-open");
      window.scrollTo(0, y);
    };
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  function close() {
    // אם פתחנו רשומת היסטוריה — חוזרים אחורה (וזה יסגור את המסך); אחרת סוגרים ישירות
    if (history.state?.ctDrawer) history.back(); else onCloseRef.current();
  }

  if (!mode) return null;
  const t = DRAWER_TEXT[mode];
  // מוצג מעל הדף (portal) — כדי שאנימציות הגלילה של הדף לא ישפיעו על הכרטיסים בתוכו
  return createPortal(
    <div className="drawer-root" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
      <div className="sheet-back" onClick={close} />
      <div className="sheet drawer">
        <header className="drawer-head">
          <div>
            <h2 id="drawer-title">{mode === "chabad" ? "✡ " : ""}{t.title}</h2>
            <p className="hint">{t.sub} · {from}</p>
          </div>
          <button ref={closeBtn} type="button" className="drawer-x" onClick={close} aria-label="סגירה">×</button>
        </header>
        <div className="sheet-body drawer-body">
          {list.length === 0 && live === "loading" ? (
            <p className="hint center" role="status"><span className="spinner" aria-hidden="true" /> מחפשים באזור…</p>
          ) : list.length === 0 ? (
            <div className="empty glass region-empty">
              <p><strong>{live === "done" ? t.empty : "הרשת איטית כרגע ולא הצלחנו להביא תוצאות."}</strong></p>
              <div className="act-actions">
                {live !== "done" && <button type="button" className="chip-btn chip-btn--dark" onClick={() => setTries((n) => n + 1)}>לנסות שוב</button>}
                <a className="chip-btn" href={mapsSearchUrl(t.ext, origin.lat, origin.lng)} target="_blank" rel="noopener noreferrer">חיפוש נוסף בגוגל מפות ↗</a>
              </div>
            </div>
          ) : (
            <>
              <p className="hint" role="status">
                {list.length === 1 ? "מקום אחד" : `${list.length} מקומות`}{mode === "food" ? " · לוודא תעודת כשרות עדכנית בכל מקום" : " · כדאי להתקשר לפני שמגיעים"}
              </p>
              {live === "loading" && <p className="drawer-live"><span className="spinner" aria-hidden="true" /> בודקים במפה אם יש עוד מקומות…</p>}
              {(live === "slow" || live === "failed") && (
                <p className="drawer-live">המפה החיה לא עונה כרגע — מוצגת הרשימה שלנו.{" "}
                  <button type="button" className="text-btn" onClick={() => setTries((n) => n + 1)}>לנסות שוב</button>
                </p>
              )}
              {list.map((p) => <SpotCard key={p.id} spot={p} drive={driveHours(origin, p)} km={kmBetween(origin, p)} saved={saved.has(p.id)} onOpen={onOpen} from={from} />)}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function PrefsPanel({ prefs, onChange }: { prefs: Prefs; onChange: (p: Prefs) => void }) {
  const toggle = <T extends string>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  return (
    <div className="stack-sm">
      <div className="fld"><span>מה אנחנו אוהבים</span>
        <div className="chips-row">
          {INTERESTS.map((i) => (
            <button key={i.id} type="button" aria-pressed={prefs.interests.includes(i.id)} className={`chip-btn ${prefs.interests.includes(i.id) ? "chip-btn--on" : ""}`}
              onClick={() => onChange({ ...prefs, interests: toggle(prefs.interests, i.id) })}>{i.label}</button>
          ))}
        </div>
      </div>
      <div className="fld"><span>מה הבנות מחפשות עכשיו</span>
        <div className="chips-row">
          {KIDS.map((k) => (
            <button key={k.id} type="button" aria-pressed={prefs.kids.includes(k.id)} className={`chip-btn ${prefs.kids.includes(k.id) ? "chip-btn--on" : ""}`}
              onClick={() => onChange({ ...prefs, kids: toggle(prefs.kids, k.id) })}>{k.label}</button>
          ))}
        </div>
      </div>
      <div className="fld"><span>הקצב שלנו</span>
        <div className="seg" role="radiogroup" aria-label="קצב">
          {PACES.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={prefs.pace === p.id} className={`seg-btn ${prefs.pace === p.id ? "seg-btn--on" : ""}`} onClick={() => onChange({ ...prefs, pace: p.id })}>{p.label}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Events() {
  const { tripDoc } = useTripCtx();
  const start = tripDoc.startDate ?? caNow().date;
  const end = tripDoc.endDate ?? addDays(start, 14);
  const [items, setItems] = useState<JewishDay[] | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let off = false;
    setItems(null);
    jewishCalendar(start, end).then((v) => { if (!off) setItems(v); }).catch(() => { if (!off) setErr(true); });
    return () => { off = true; };
  }, [start, end]);
  const holidays = (items ?? []).filter((i) => i.kind === "holiday");
  const candles = (items ?? []).filter((i) => i.kind === "candles");
  const range = `${heDate(start, { day: "numeric", month: "long" })} – ${heDate(end, { day: "numeric", month: "long" })}`;
  const q = (t: string) => `https://www.google.com/search?q=${encodeURIComponent(`${t} ${start} ${end}`)}`;
  return (
    <section className="panel glass">
      <h2 className="panel-title">מה קורה בימים שלנו</h2>
      <p className="hint">{range}{tripDoc.startDate ? "" : " · כשתקבעו תאריכים בעמוד המסלול, הרשימה תתעדכן לפיהם"}</p>
      {err && <p className="hint">לוח השנה העברי לא זמין כרגע.</p>}
      {items === null && !err && <p className="hint">טוען…</p>}
      {holidays.length > 0 && (
        <ul className="ev-list">
          {holidays.map((h) => <li key={h.date + h.title}><span className="ev-date">{heDate(h.date, { weekday: "short", day: "numeric", month: "numeric" })}</span><strong>{h.title}</strong></li>)}
        </ul>
      )}
      {candles.length > 0 && (
        <ul className="ev-list">
          {candles.map((c) => <li key={c.date}><span className="ev-date">{heDate(c.date, { weekday: "short", day: "numeric", month: "numeric" })}</span><span>הדלקת נרות בסן פרנסיסקו</span><strong className="ev-time">{c.time}</strong></li>)}
        </ul>
      )}
      {items && holidays.length === 0 && <p className="hint">אין חגים בימים האלה.</p>}
      <div className="act-actions">
        <a className="chip-btn" href={q("events festivals San Francisco")} target="_blank" rel="noopener noreferrer">אירועים ופסטיבלים בעיר</a>
        <a className="chip-btn" href={q("family kids events San Francisco Bay Area")} target="_blank" rel="noopener noreferrer">אירועים לילדים</a>
        <a className="chip-btn" href={q("Chabad San Francisco events")} target="_blank" rel="noopener noreferrer">אירועי חב״ד</a>
        <a className="chip-btn" href="https://sf.funcheap.com/" target="_blank" rel="noopener noreferrer">אירועים בחינם (Funcheap)</a>
      </div>
    </section>
  );
}

export default function DiscoverView() {
  const { tripDoc, store } = useTripCtx();
  const savedRows = useRows<SavedRow>("saved");
  const saved = useMemo(() => new Set((savedRows ?? []).map((r) => r.id)), [savedRows]);
  const { origin: deviceOrigin, locate } = useOrigin();
  // כתובת שהוקלדה ידנית / אזור שנבחר גוברים על המיקום של הטלפון (נשמר במכשיר הזה)
  const [custom, setCustom] = useState<Origin | null>(null);
  useEffect(() => {
    try { const raw = localStorage.getItem(ORIGIN_KEY); if (raw) setCustom(JSON.parse(raw)); } catch { /* */ }
  }, []);
  const origin: Origin = custom ?? deviceOrigin;
  const from = fromText(origin);
  function pickOrigin(p: Place) {
    const label = p.nameEn && !hasHebrew(p.name) ? p.nameEn : p.name;
    const o: Origin = { lat: p.lat, lng: p.lng, source: "custom", label };
    setCustom(o);
    try { localStorage.setItem(ORIGIN_KEY, JSON.stringify(o)); } catch { /* */ }
  }
  function backToGps() {
    setCustom(null);
    try { localStorage.removeItem(ORIGIN_KEY); } catch { /* */ }
    locate();
  }
  const { weather, failed } = useWeather(origin.lat, origin.lng);
  const shabbat = useShabbat(origin.lat, origin.lng);
  const [prefs, setPrefs] = useState<Prefs>(prefsOf(tripDoc));
  const [showPrefs, setShowPrefs] = useState(!tripDoc.prefs);
  const [kind, setKind] = useState<Kind | "all" | "saved">("all");
  const [kidsOnly, setKidsOnly] = useState(false);
  const [indoorOnly, setIndoorOnly] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [now, setNow] = useState(Date.now());
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [sheet, setSheet] = useState<SheetPlace | null>(null);
  const [drawer, setDrawer] = useState<KosherMode | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const openSpot = (sp: Spot, plan?: boolean) => setSheet({ name: sp.name, enName: sp.titleEn, lat: sp.lat, lng: sp.lng, spot: sp, label: sp.typeHe ?? CATS.find((c) => c.id === sp.cat)?.label, address: sp.addr, plan });

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(t); }, []);
  useEffect(() => { setPrefs(prefsOf(tripDoc)); }, [tripDoc.prefs]); // eslint-disable-line react-hooks/exhaustive-deps

  // שמירה אוטומטית של ההעדפות, חצי שנייה אחרי השינוי האחרון
  function changePrefs(p: Prefs) {
    setPrefs(p);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => { void store.updateTrip({ prefs: p }); }, 600);
  }

  // טווח הנסיעה מהאזור (ברירת מחדל: עד חצי שעה)
  const radius = prefs.radius ?? DEFAULT_RADIUS;
  const { places, state } = useRegionPlaces(origin, radius);
  useEffect(() => { setShowAll(false); }, [origin.lat, origin.lng, radius, kind]);

  // סינון לפי סוג / מתאים לבנות / מקורה
  const filtered = places.filter((p) =>
    (kind === "all" || kind === "saved" ? !p.quiet : p.kinds.includes(kind)) &&
    (!kidsOnly || p.kids.length > 0) &&
    (!indoorOnly || p.indoor));

  // כניסה רכה של הכרטיסים בגלילה (GSAP)
  useEffect(() => {
    const root = listRef.current;
    if (!root) return;
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const cards = root.querySelectorAll(".spot:not([data-in])");
      cards.forEach((c) => c.setAttribute("data-in", "1"));
      gsap.set(cards, { opacity: 0, y: 36 });
      ScrollTrigger.batch(Array.from(cards), {
        start: "top 92%",
        onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, duration: 0.8, ease: "expo.out", stagger: 0.08, overwrite: true }),
      });
      ScrollTrigger.refresh();
    }, root);
    return () => mm.revert();
  });

  const situation = { now, origin, weather, shabbat };
  const ranked: Rec[] = rank({ ...prefs, maxDrive: radius }, situation, saved, filtered);
  const recs = ranked.slice(0, 4);
  const rest = ranked.slice(4);
  const free = freeHours(situation);
  const shabbatNow = isShabbatNow(situation);
  const regionName = origin.source === "custom" && origin.label ? origin.label.split(",")[0] : origin.source === "gps" ? "המיקום שלכם" : "סן פרנסיסקו";
  const radiusLabel = RADII.find((r) => r.h === radius)?.label ?? `עד ${formatDrive(radius)}`;
  const nextRadius = RADII.find((r) => r.h > radius);
  const savedList = (savedRows ?? [])
    .map((r) => savedSpot(r.id, r.snap))
    .filter((x): x is Spot => !!x)
    .map((s) => ({ s, d: driveHours(origin, s) }))
    .sort((a, b) => a.d - b.d);

  return (
    <div className="stack" ref={listRef}>
      <KosherDrawer mode={drawer} origin={origin} from={from} saved={saved} onOpen={openSpot} onClose={() => setDrawer(null)} />
      <PlaceSheet place={sheet} origin={origin} onClose={() => setSheet(null)} />
      <Link className="ask-card glass" href="/assistant">
        <span className="chat-avatar"><Icon name="spark" /></span>
        <span className="ask-text"><strong>שאלו את העוזרת</strong><small>למשל: ״מה עושים היום עם הבנות בגשם?״</small></span>
        <span aria-hidden="true">←</span>
      </Link>
      <div className="ctx-strip glass">
        <span className="ctx-item">{weather ? <><strong>{weather.temp}°</strong> {weather.label}{weather.rainSoon && weather.kind !== "rain" ? " · גשם בקרוב" : ""}</> : failed ? "מזג אוויר לא זמין" : "בודקים מזג אוויר…"}</span>
        <span className="ctx-item">{free.limit === "shabbat" ? `עד שבת: ${formatDrive(free.hours)}` : `זמן פנוי היום: ${formatDrive(free.hours)}`}</span>
      </div>

      {/* האזור הפעיל: חיפוש חופשי, אזורים נפוצים וטווח נסיעה */}
      <LocationBar origin={origin} onPick={pickOrigin} onGps={backToGps} />
      <div className="chips-row chips-row--scroll" aria-label="אזורים נפוצים">
        {QUICK_REGIONS.map((r) => {
          const on = origin.source === "custom" && origin.label === r.name;
          return (
            <button key={r.name} type="button" aria-pressed={on} className={`chip-btn ${on ? "chip-btn--on" : ""}`}
              onClick={() => pickOrigin({ name: r.name, address: r.name, lat: r.lat, lng: r.lng })}>{r.name}</button>
          );
        })}
      </div>
      <div className="region-bar">
        <div className="region-title">
          <span className="label">האזור הפעיל</span>
          <strong dir="auto">{regionName}</strong>
          <span className="region-count" role="status" aria-live="polite">
            {state === "loading" ? <><span className="spinner" aria-hidden="true" /> מעדכנים את המקומות באזור…</> : `${places.length} מקומות ${radiusLabel.replace("עד", "בטווח")} נסיעה`}
          </span>
        </div>
        <div className="seg" role="radiogroup" aria-label="טווח נסיעה">
          {RADII.map((r) => (
            <button key={r.h} type="button" role="radio" aria-checked={radius === r.h} className={`seg-btn ${radius === r.h ? "seg-btn--on" : ""}`}
              onClick={() => changePrefs({ ...prefs, radius: r.h })}>{r.label}</button>
          ))}
        </div>
      </div>

      {/* סינון */}
      <div className="filters">
        <div className="chips-row chips-row--scroll" role="tablist" aria-label="סוג מקום">
          {KINDS.map((k) => (
            <button key={k.id} type="button" role="tab" aria-selected={kind === k.id} className={`chip-btn ${kind === k.id ? "chip-btn--on" : ""}`} onClick={() => setKind(k.id)}>{k.label}</button>
          ))}
          <button type="button" role="tab" aria-selected={kind === "saved"} className={`chip-btn ${kind === "saved" ? "chip-btn--on" : ""}`} onClick={() => setKind("saved")}>♥ שמורים ({saved.size})</button>
        </div>
        {kind !== "saved" && (
          <div className="chips-row">
            <button type="button" aria-pressed={kidsOnly} className={`chip-btn chip-btn--soft ${kidsOnly ? "chip-btn--on" : ""}`} onClick={() => setKidsOnly((v) => !v)}>מתאים לבנות</button>
            <button type="button" aria-pressed={indoorOnly} className={`chip-btn chip-btn--soft ${indoorOnly ? "chip-btn--on" : ""}`} onClick={() => setIndoorOnly((v) => !v)}>מקורה</button>
          </div>
        )}
      </div>

      {state === "guide-only" && (
        <p className="region-note">לא הצלחנו לטעון עכשיו מקומות נוספים לאזור הזה (בדקו את החיבור לאינטרנט). מוצגים בינתיים מקומות מהמדריך שבטווח.</p>
      )}

      {kind === "saved" ? (
        <section className="stack-sm" aria-labelledby="saved-list-title">
          <h2 id="saved-list-title" className="panel-title big-title">המקומות ששמרנו</h2>
          {savedList.length === 0
            ? <div className="empty glass"><p>עוד לא שמרתם מקומות. לחצו על הלב בכל מקום שאהבתם — הוא יופיע כאן וביומן.</p></div>
            : savedList.map(({ s, d }) => <SpotCard key={s.id} spot={s} drive={d} saved onOpen={openSpot} from={from} />)}
        </section>
      ) : (
        <>
          <section className="stack-sm" aria-labelledby="now-title">
            <div className="row-between">
              <h2 id="now-title" className="panel-title big-title">{shabbatNow ? "שבת שלום" : `בשבילכם, ב${regionName === "המיקום שלכם" ? "סביבה" : regionName}`}</h2>
              <button type="button" className="text-btn" onClick={() => setShowPrefs((v) => !v)}>{showPrefs ? "סגירת ההעדפות" : "כיוון ההמלצות"}</button>
            </div>
            {showPrefs && <div className="panel glass"><PrefsPanel prefs={prefs} onChange={changePrefs} /></div>}
            {shabbatNow ? (
              <div className="empty glass"><p>ההמלצות יחזרו במוצאי שבת. שבת של מנוחה.</p></div>
            ) : state === "loading" && recs.length === 0 ? (
              <div className="skeletons" aria-hidden="true"><div className="skel" /><div className="skel" /></div>
            ) : recs.length === 0 ? (
              <div className="empty glass region-empty">
                <p><strong>לא מצאנו מקומות {kind !== "all" || kidsOnly || indoorOnly ? "שמתאימים לסינון " : ""}ב{regionName} {radiusLabel.replace("עד", "בטווח של עד")} נסיעה.</strong></p>
                <div className="act-actions">
                  {nextRadius && <button type="button" className="chip-btn chip-btn--dark" onClick={() => changePrefs({ ...prefs, radius: nextRadius.h })}>להרחיב ל{nextRadius.label.replace("עד ", "")}</button>}
                  {(kind !== "all" || kidsOnly || indoorOnly) && <button type="button" className="chip-btn" onClick={() => { setKind("all"); setKidsOnly(false); setIndoorOnly(false); }}>לנקות את הסינון</button>}
                </div>
              </div>
            ) : (
              recs.map((r, i) => <SpotCard key={r.spot.id} spot={r.spot} drive={r.drive} reasons={r.reasons} saved={saved.has(r.spot.id)} rank={i + 1} onOpen={openSpot} from={from} />)
            )}
          </section>

          {!shabbatNow && rest.length > 0 && (
            <section className="stack-sm" aria-labelledby="area-title">
              <h2 id="area-title" className="panel-title big-title">עוד באזור</h2>
              {(showAll ? rest : rest.slice(0, 6)).map((r) => <SpotCard key={r.spot.id} spot={r.spot} drive={r.drive} saved={saved.has(r.spot.id)} onOpen={openSpot} from={from} />)}
              {!showAll && rest.length > 6 && (
                <button type="button" className="add-btn glass" onClick={() => setShowAll(true)}>להציג עוד {rest.length - 6} מקומות</button>
              )}
              {state === "loading" && <p className="hint center"><span className="spinner" aria-hidden="true" /> טוענים עוד מקומות מהאזור…</p>}
            </section>
          )}
        </>
      )}

      <div className="act-actions">
        <button type="button" className="chip-btn" aria-haspopup="dialog" onClick={() => setDrawer("food")}>מסעדות כשרות באזור</button>
        <button type="button" className="chip-btn" aria-haspopup="dialog" onClick={() => setDrawer("chabad")}>✡ בית חב״ד באזור</button>
      </div>

      <Events />
    </div>
  );
}

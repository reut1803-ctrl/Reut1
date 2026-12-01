"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { searchPlacesNear, suggestPlaces, type Place } from "@/lib/places";
import type { Origin } from "@/lib/context";
import { SPOTS } from "@/content/sfGuide";
import { hasHebrew } from "@/lib/names";
import Icon from "./Icon";
import EnName from "./EnName";

type Sug = Place & { key: string; guide?: boolean };

/**
 * "מאיפה מחפשים": המיקום הנוכחי (GPS), או כתובת / רחוב / שכונה שמקלידים ידנית.
 * ההשלמה האוטומטית מגיעה מהשרת שלנו (Photon), ובנוסף מהמקומות במדריך — מיד, בלי לחכות.
 */
export default function LocationBar({ origin, onPick, onGps }: {
  origin: Origin;
  onPick: (p: Place) => void;
  onGps: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [remote, setRemote] = useState<Sug[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const reqId = useRef(0);

  // השלמה אוטומטית: חצי שנייה אחרי שמפסיקים להקליד, מ-3 תווים
  useEffect(() => {
    if (!open) return;
    const term = q.trim();
    setErr(null);
    if (term.length < 3) { setRemote([]); return; }
    const id = ++reqId.current;
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const r = await suggestPlaces(term, origin);
        if (id === reqId.current) setRemote(r.map((p, i) => ({ ...p, key: `s${i}-${p.lat.toFixed(4)}` })));
      } catch {
        if (id === reqId.current) setRemote([]);
      } finally {
        if (id === reqId.current) setBusy(false);
      }
    }, 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, open]);

  // מקומות מהמדריך — מיידי
  const norm = (x: string) => x.toLowerCase().replace(/["״׳'`]/g, "");
  const local: Sug[] = q.trim().length >= 2
    ? SPOTS.filter((s) => norm(`${s.name} ${s.titleEn ?? ""} ${s.en}`).includes(norm(q.trim())))
      .slice(0, 3)
      .map((s) => ({ key: `g-${s.id}`, name: s.name, nameEn: s.titleEn, address: s.en, lat: s.lat, lng: s.lng, guide: true }))
    : [];
  const list = [...local, ...remote.filter((r) => !local.some((l) => Math.abs(l.lat - r.lat) < 1e-3 && Math.abs(l.lng - r.lng) < 1e-3))];

  function openBar() {
    setOpen(true);
    setQ("");
    setTimeout(() => {
      inputRef.current?.focus();
      // שהשדה לא יסתתר מאחורי המקלדת בטלפון
      wrapRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  }

  function choose(p: Place) {
    onPick(p);
    setOpen(false);
    setQ("");
    setRemote([]);
    inputRef.current?.blur();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (list[0]) { choose(list[0]); return; }
    const term = q.trim();
    if (!term) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await searchPlacesNear(term);
      if (r[0]) choose(r[0]);
      else setErr("לא מצאנו את הכתובת. נסו באנגלית, למשל: 1200 Geary Blvd או Mission District.");
    } catch {
      setErr("החיפוש לא זמין כרגע. בדקו את החיבור לאינטרנט ונסו שוב.");
    } finally {
      setBusy(false);
    }
  }

  const current = origin.source === "custom" && origin.label
    ? origin.label
    : origin.source === "gps" ? "המיקום הנוכחי שלכם" : "מרכז סן פרנסיסקו";

  return (
    <div className="locbar" ref={wrapRef}>
      {!open ? (
        <button type="button" className="locbar-current" onClick={openBar} aria-label={`מאיפה מחפשים: ${current}. לחצו כדי לשנות`}>
          <span className={`locbar-ic ${origin.source === "custom" ? "locbar-ic--custom" : ""}`}><Icon name={origin.source === "gps" ? "pin" : "search"} /></span>
          <span className="locbar-text">
            <small>{origin.source === "custom" ? "מחפשים סביב" : origin.source === "gps" ? "לפי המיקום שלכם" : "סביב"}</small>
            <strong dir="auto">{current}</strong>
          </span>
          <span className="locbar-change">שינוי</span>
        </button>
      ) : (
        <div className="locbar-open">
          <form className="locbar-form" onSubmit={submit} role="search">
            <Icon name="search" />
            <input
              ref={inputRef}
              id="locbar-q"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="כתובת, רחוב או שכונה…"
              aria-label="כתובת, רחוב או שכונה"
              enterKeyHint="search"
              autoComplete="street-address"
              dir={q && !hasHebrew(q) ? "ltr" : "rtl"}
            />
            {busy && <span className="spinner" aria-hidden="true" />}
            {q && (
              <button type="button" className="locbar-x" onClick={() => { setQ(""); setRemote([]); inputRef.current?.focus(); }} aria-label="ניקוי">×</button>
            )}
          </form>

          <div className="locbar-actions">
            <button type="button" className="chip-btn" onClick={() => { onGps(); setOpen(false); }}>
              <Icon name="pin" />המיקום הנוכחי שלי (GPS)
            </button>
            <button type="button" className="text-btn" onClick={() => setOpen(false)}>ביטול</button>
          </div>

          {err && <p className="hint">{err}</p>}
          {list.length > 0 && (
            <ul className="locbar-list" role="listbox" aria-label="הצעות לכתובת">
              {list.map((s) => (
                <li key={s.key}>
                  <button type="button" role="option" aria-selected={false} onClick={() => choose(s)}>
                    <span className="locbar-li-ic">{s.guide ? "★" : <Icon name="pin" />}</span>
                    <span className="locbar-li-text">
                      <strong dir="auto">{s.name}</strong>
                      {s.guide ? <EnName en={s.nameEn} className="en-name--sm" /> : <span dir="ltr">{s.address.split(",").slice(1, 4).join(",").trim()}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!err && q.trim().length > 0 && q.trim().length < 3 && <p className="hint">המשיכו להקליד…</p>}
        </div>
      )}
    </div>
  );
}

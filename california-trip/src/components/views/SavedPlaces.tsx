"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRows, useTripCtx } from "@/lib/tripContext";
import { useOrigin, formatDrive, driveHours } from "@/lib/context";
import { wazeUrl } from "@/lib/places";
import { heDate } from "@/lib/time";
import { CATS, type Spot } from "@/content/sfGuide";
import { savedSpot, type SpotSnap } from "@/lib/regionPlaces";
import Icon from "../app/Icon";
import EnName from "../app/EnName";
import PlaceSheet, { SpotImage, type SheetPlace } from "../app/PlaceSheet";

export type SavedRow = { id: string; savedAt?: number; by?: string; note?: string; visited?: boolean; visitedDate?: string | null; snap?: SpotSnap | null };

function SavedCard({ row, spot, day, onOpen }: { row: SavedRow; spot: Spot; day: string; onOpen: (s: Spot) => void }) {
  const { store, canEdit } = useTripCtx();
  const { origin } = useOrigin();
  const [note, setNote] = useState(row.note ?? "");
  const [noteState, setNoteState] = useState<"idle" | "saving" | "saved">("idle");
  const [confirm, setConfirm] = useState(false);
  const focused = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // עדכון מהשני/ה (בזמן אמת) — רק כשלא כותבים כרגע
  useEffect(() => { if (!focused.current) setNote(row.note ?? ""); }, [row.note]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function onNote(v: string) {
    setNote(v);
    setNoteState("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      await store.set("saved", spot.id, { note: v.trim() });
      setNoteState("saved");
    }, 700);
  }

  const w = wazeUrl({ lat: spot.lat, lng: spot.lng });
  return (
    <article className={`saved-card ${row.visited ? "saved-card--visited" : ""}`}>
      <button type="button" className="saved-thumb" onClick={() => onOpen(spot)} aria-label={`פרטים: ${spot.name}`}>
        <SpotImage spot={spot} />
      </button>
      <div className="saved-body">
        <div className="saved-head">
          <button type="button" className="spot-title" onClick={() => onOpen(spot)}>
            <h3>{spot.name}</h3>
            <EnName en={spot.titleEn} className="en-name--sm" />
          </button>
          {row.visited && <span className="visited-chip">ביקרנו ✓{row.visitedDate ? ` · ${heDate(row.visitedDate, { day: "numeric", month: "numeric" })}` : ""}</span>}
        </div>
        <span className="spot-meta">
          {CATS.find((c) => c.id === spot.cat)?.label} · {formatDrive(driveHours(origin, spot))} נסיעה{row.by ? ` · סימן/ה: ${row.by}` : ""}
        </span>
        <label className="fld saved-note">
          <span>הערות שלנו {noteState === "saving" ? <em className="note-state">שומר…</em> : noteState === "saved" ? <em className="note-state note-state--ok">נשמר ✓</em> : null}</span>
          <textarea
            id={`note-${spot.id}`}
            className="field area"
            rows={2}
            value={note}
            placeholder="מה לזכור? כרטיסים, שעה מומלצת, מה לקחת…"
            onFocus={() => { focused.current = true; }}
            onBlur={() => { focused.current = false; }}
            onChange={(e) => onNote(e.target.value)}
            readOnly={!canEdit}
            maxLength={600}
          />
        </label>
        <div className="act-actions">
          <button type="button" className={`chip-btn ${row.visited ? "chip-btn--on" : ""}`} aria-pressed={!!row.visited}
            onClick={() => store.set("saved", spot.id, { visited: !row.visited, visitedDate: !row.visited ? day : null })}>
            <Icon name="check" />{row.visited ? "ביקרנו" : "סימון: ביקרנו"}
          </button>
          <button type="button" className="chip-btn chip-btn--dark" onClick={() => onOpen(spot)}>פרטים ולמסלול</button>
          {w && <a className="chip-btn chip-btn--waze" href={w} target="_blank" rel="noopener noreferrer"><Icon name="waze" />Waze</a>}
          {confirm ? (
            <span className="confirm">
              <button type="button" className="chip-btn chip-btn--danger" onClick={() => store.remove("saved", spot.id)}>כן, להסיר</button>
              <button type="button" className="text-btn" onClick={() => setConfirm(false)}>ביטול</button>
            </span>
          ) : (
            <button type="button" className="icon-btn icon-btn--ghost" onClick={() => setConfirm(true)} aria-label={`הסרת ${spot.name} מהמסומנים`}><Icon name="trash" /></button>
          )}
        </div>
      </div>
    </article>
  );
}

/** "המקומות שסימנו": כל מקום שסומן בלב (בגילוי, במפה או במגירת הפרטים) מופיע כאן אוטומטית */
export default function SavedPlaces({ day }: { day: string }) {
  const rows = useRows<SavedRow>("saved");
  const { origin } = useOrigin();
  const [open, setOpen] = useState(true);
  const [sheet, setSheet] = useState<SheetPlace | null>(null);

  const list = (rows ?? [])
    .map((r) => ({ r, spot: savedSpot(r.id, r.snap) }))
    .filter((x): x is { r: SavedRow; spot: Spot } => !!x.spot)
    .sort((a, b) => Number(!!a.r.visited) - Number(!!b.r.visited) || (b.r.savedAt ?? 0) - (a.r.savedAt ?? 0));

  return (
    <section className="panel glass saved-section" aria-labelledby="saved-title">
      <PlaceSheet place={sheet} origin={origin} onClose={() => setSheet(null)} />
      <button type="button" className="saved-toggle" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <h2 id="saved-title" className="panel-title"><span className="heart-mark">♥</span> המקומות שסימנו <span className="count">{list.length}</span></h2>
        <span aria-hidden="true">{open ? "−" : "+"}</span>
      </button>
      {open && (
        rows === null ? <p className="hint">טוען…</p> : list.length === 0 ? (
          <p className="hint">לחצו על ♥ בכל מקום ב<Link href="/discover">גילוי</Link>, והוא יופיע כאן — עם מקום להערות ולסימון ״ביקרנו״.</p>
        ) : (
          <div className="saved-list">
            {list.map(({ r, spot }) => (
              <SavedCard key={spot.id} row={r} spot={spot} day={day}
                onOpen={(s) => setSheet({ name: s.name, enName: s.titleEn, lat: s.lat, lng: s.lng, spot: s, label: "שמרנו ♥" })} />
            ))}
          </div>
        )
      )}
    </section>
  );
}

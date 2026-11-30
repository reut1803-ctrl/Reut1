"use client";

import { useMemo, useState } from "react";
import Modal from "./Modal";
import { DEFAULT_REFLECTION_FORM, monthKey } from "../lib/store";
import { ArrowRight, MessageCircleHeart, NotebookPen, Search, ChevronLeft, UserRound, CalendarDays, Inbox, AlertTriangle } from "lucide-react";

// ============================================================================
// מרכז דיווחי שגרירים — תצוגה מרוכזת (קריאה בלבד) של שני סוגי הדיווח:
//   1. עדכוני שיחה ("מה שלומו/ה?")  ← אוסף contactUpdates
//      { candidateId, candidateName, repId, repName, text, createdAt }
//   2. סיכומים חודשיים ("איך עבר החודש?") ← אוסף reflections, מסמך {repId}_{YYYY-MM}
//      { repId, repName, month, answers:{qid:text}, questions:[{id,label}], createdAt, updatedAt }
// לא כותב דבר למסד. שמות השגריר/המועמד נשלפים מהנתונים העדכניים, עם נפילה לשם
// שנשמר בדיווח עצמו (למקרה שהשגריר/המועמד נמחקו מאז).
// ============================================================================

const PAGE = 20;
const MONTHS_HE = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
const monthLabel = (key) => {
  const [y, m] = (key || "").split("-");
  return m ? `${MONTHS_HE[Number(m) - 1]} ${y}` : "—";
};
const monthOf = (iso) => (iso ? iso.slice(0, 7) : "");
function when(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const days = Math.floor((Date.now() - d.getTime()) / 86400000);
  const time = d.toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" });
  if (days <= 0 && new Date().toDateString() === d.toDateString()) return `היום · ${time}`;
  if (days <= 1) return `אתמול · ${time}`;
  if (days < 7) return `לפני ${days} ימים`;
  return d.toLocaleDateString("he-IL", { day: "numeric", month: "numeric", year: "2-digit" });
}

function Skeleton() {
  return (
    <div className="space-y-2.5" aria-busy="true" aria-label="טוען דיווחים">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="animate-pulse rounded-2xl bg-white/80 p-4 ring-1 ring-rose/10">
          <div className="h-4 w-1/3 rounded-full bg-[#F3E2DF]" />
          <div className="mt-2 h-3 w-1/4 rounded-full bg-[#F7ECE8]" />
          <div className="mt-3 h-3 w-full rounded-full bg-[#F7ECE8]" />
          <div className="mt-1.5 h-3 w-2/3 rounded-full bg-[#F7ECE8]" />
        </div>
      ))}
    </div>
  );
}

function Empty({ filtered, kind }) {
  return (
    <div className="rounded-3xl bg-white/80 px-5 py-8 text-center ring-1 ring-rose/10">
      <Inbox className="mx-auto h-9 w-9 text-[#CBB089]" strokeWidth={1.4} />
      <p className="mt-2 font-bold text-[#7a2e3b]">{filtered ? "אין דיווחים שמתאימים לסינון" : kind === "calls" ? "עדיין אין עדכוני שיחה" : "עדיין אין סיכומים חודשיים"}</p>
      <p className="mt-1 text-sm leading-relaxed text-ink/55">
        {filtered
          ? "נסי לבחור \"כל השגרירים\" או \"כל התקופות\", או לנקות את החיפוש."
          : kind === "calls"
            ? "השגרירים מעדכנים במסך \"המועמדים שלי\" ← \"עדכון אחרי שיחה — מה שלומו/ה?\"."
            : "השגרירים ממלאים במסך \"המועמדים שלי\" ← \"אני כשגריר\" ← \"איך עבר החודש?\"."}
      </p>
    </div>
  );
}

export default function ReportsCenter({ data, onBack }) {
  const [kind, setKind] = useState("calls"); // calls | monthly
  const [rep, setRep] = useState("all");
  const [period, setPeriod] = useState("all");
  const [term, setTerm] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState(null); // { type, item }

  const reps = data.reps || [];
  const candidates = data.candidates || [];
  const state = data.collectionState || {};
  const repName = (id, fallback) => reps.find((r) => r.id === id)?.name || fallback || (id ? "שגריר/ה" : "מנהלת");
  const candName = (u) => candidates.find((c) => c.id === u.candidateId)?.fullName || u.candidateName || "מועמד/ת";

  const calls = useMemo(() => [...(data.contactUpdates || [])].sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || "")), [data.contactUpdates]);
  const monthly = useMemo(() => [...(data.reflections || [])].sort((a, b) => (b.month || "").localeCompare(a.month || "") || (b.updatedAt || "").localeCompare(a.updatedAt || "")), [data.reflections]);

  const list = kind === "calls" ? calls : monthly;
  const loading = kind === "calls" ? state.contactUpdates === undefined && calls.length === 0 : state.reflections === undefined && monthly.length === 0;
  const failed = (kind === "calls" ? state.contactUpdates : state.reflections) === "error";

  // אפשרויות סינון — רק שגרירים/חודשים שיש להם דיווחים בקטגוריה הנוכחית
  const repOptions = [...new Map(list.map((x) => [x.repId || "", repName(x.repId, x.repName)])).entries()].sort((a, b) => a[1].localeCompare(b[1], "he"));
  const periodOptions = [...new Set(list.map((x) => (kind === "calls" ? monthOf(x.createdAt) : x.month)).filter(Boolean))].sort().reverse();

  const t = term.trim();
  const filtered = list.filter((x) => {
    if (rep !== "all" && (x.repId || "") !== rep) return false;
    const p = kind === "calls" ? monthOf(x.createdAt) : x.month;
    if (period !== "all" && p !== period) return false;
    if (!t) return true;
    if (kind === "calls") return candName(x).includes(t) || (x.text || "").includes(t) || repName(x.repId, x.repName).includes(t);
    return repName(x.repId, x.repName).includes(t) || Object.values(x.answers || {}).some((v) => (v || "").includes(t));
  });
  const isFiltered = rep !== "all" || period !== "all" || !!t;

  // מי עוד לא מילא את הסיכום של החודש הנבחר (או של החודש הנוכחי)
  const focusMonth = period !== "all" ? period : monthKey();
  const missing = kind === "monthly"
    ? reps.filter((r) => !r.readOnly && !monthly.some((x) => x.repId === r.id && x.month === focusMonth))
    : [];

  const switchKind = (k) => { setKind(k); setRep("all"); setPeriod("all"); setTerm(""); setShown(PAGE); };
  const questionsOf = (r) => {
    const snap = Array.isArray(r.questions) && r.questions.length ? r.questions : (data.reflectionForm?.questions || DEFAULT_REFLECTION_FORM.questions || []);
    const known = new Set(snap.map((q) => q.id));
    // תשובה לשאלה שכבר לא בטופס — עדיין מוצגת, כדי ששום תוכן לא ייעלם
    const extra = Object.keys(r.answers || {}).filter((k) => !known.has(k)).map((k) => ({ id: k, label: "שאלה נוספת" }));
    return [...snap, ...extra];
  };
  const firstAnswer = (r) => questionsOf(r).map((q) => (r.answers || {})[q.id]).find((v) => (v || "").trim()) || "";

  return (
    <div className="space-y-3">
      {/* כותרת + חזרה */}
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/90 text-[#7a2e3b] ring-1 ring-rose/15 active:scale-95" aria-label="חזרה לניהול">
          <ArrowRight className="h-5 w-5" strokeWidth={1.75} />
        </button>
        <div className="min-w-0">
          <h2 className="text-xl font-bold"><span className="title-skew">דיווחי שגרירים</span></h2>
          <p className="text-xs text-ink/50">כל מה שהשגרירים מדווחים — במקום אחד</p>
        </div>
      </div>

      {/* בחירת סוג דיווח */}
      <div className="flex rounded-full bg-white/95 p-1 ring-1 ring-[#CBB089]/35" role="tablist">
        {[["calls", "עדכוני שיחה", MessageCircleHeart, calls.length], ["monthly", "סיכומים חודשיים", NotebookPen, monthly.length]].map(([k, label, Icon, n]) => (
          <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => switchKind(k)}
            className={`flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full px-2 text-sm font-bold transition ${kind === k ? "bg-[#7a2e3b] text-[#FBF3E6] shadow" : "text-[#7a2e3b]/70"}`}>
            <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} /> <span className="truncate">{label}</span>
            <span className={`rounded-full px-1.5 text-[11px] ${kind === k ? "bg-white/20" : "bg-[#F3E2DF]"}`}>{n}</span>
          </button>
        ))}
      </div>

      {/* סינון וחיפוש */}
      <div className="grid grid-cols-2 gap-2">
        <select className="field-input min-h-[44px] text-sm" value={rep} onChange={(e) => { setRep(e.target.value); setShown(PAGE); }} aria-label="סינון לפי שגריר/ה">
          <option value="all">כל השגרירים</option>
          {repOptions.map(([id, name]) => <option key={id || "admin"} value={id}>{name}</option>)}
        </select>
        <select className="field-input min-h-[44px] text-sm" value={period} onChange={(e) => { setPeriod(e.target.value); setShown(PAGE); }} aria-label="סינון לפי חודש">
          <option value="all">כל התקופות</option>
          {periodOptions.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
        </select>
        <div className="relative col-span-2">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/40" strokeWidth={1.75} />
          <input className="field-input min-h-[44px] !pr-9 text-sm" value={term} onChange={(e) => { setTerm(e.target.value); setShown(PAGE); }}
            placeholder={kind === "calls" ? "חיפוש לפי שם מועמד/ת או תוכן" : "חיפוש לפי שגריר/ה או תוכן"} />
        </div>
      </div>

      {failed && (
        <p className="flex items-start gap-1.5 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} /> לא הצלחתי לטעון את הדיווחים מהשרת. בדקי חיבור לאינטרנט ורענני את הדף.
        </p>
      )}

      {/* מי עוד לא מילא החודש */}
      {kind === "monthly" && !loading && missing.length > 0 && (
        <div className="rounded-2xl bg-[#FBF3E6] px-3.5 py-2.5 ring-1 ring-[#CBB089]/40">
          <p className="text-xs font-bold text-[#a8865a]">טרם מילאו את הסיכום של {monthLabel(focusMonth)} ({missing.length})</p>
          <p className="mt-0.5 break-words text-sm text-ink/70">{missing.map((r) => r.name).join(" · ")}</p>
        </div>
      )}

      {/* רשימה */}
      {loading ? <Skeleton /> : filtered.length === 0 ? <Empty filtered={isFiltered} kind={kind} /> : (
        <div className="space-y-2.5">
          {kind === "calls" && filtered.slice(0, shown).map((u) => (
            <button key={u.id} type="button" onClick={() => setOpen({ type: "call", item: u })}
              className="block w-full rounded-2xl bg-white/90 p-4 text-right ring-1 ring-rose/10 transition active:scale-[0.99]">
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 break-words text-base font-bold text-ink">{candName(u)}</p>
                <span className="shrink-0 text-[11px] text-ink/45">{when(u.createdAt)}</span>
              </div>
              <p className="mt-0.5 flex items-center gap-1 text-xs text-[#a8865a]"><UserRound className="h-3.5 w-3.5" strokeWidth={1.75} /> {repName(u.repId, u.repName)}</p>
              <p className="mt-1.5 line-clamp-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink/75">{u.text}</p>
              <span className="mt-1 flex items-center gap-0.5 text-xs font-semibold text-[#7a2e3b]">לפתיחה <ChevronLeft className="h-3.5 w-3.5" /></span>
            </button>
          ))}
          {kind === "monthly" && filtered.slice(0, shown).map((r) => (
            <button key={r.id} type="button" onClick={() => setOpen({ type: "month", item: r })}
              className="block w-full rounded-2xl bg-white/90 p-4 text-right ring-1 ring-rose/10 transition active:scale-[0.99]">
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 break-words text-base font-bold text-ink">{repName(r.repId, r.repName)}</p>
                <span className="flex shrink-0 items-center gap-1 rounded-full bg-[#F3E2DF] px-2 py-0.5 text-[11px] font-bold text-[#7a2e3b]"><CalendarDays className="h-3 w-3" strokeWidth={2} /> {monthLabel(r.month)}</span>
              </div>
              <p className="mt-1.5 line-clamp-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink/75">{firstAnswer(r) || "—"}</p>
              <span className="mt-1 flex items-center gap-0.5 text-xs font-semibold text-[#7a2e3b]">לכל התשובות <ChevronLeft className="h-3.5 w-3.5" /></span>
            </button>
          ))}
          {filtered.length > shown && (
            <button type="button" className="btn-soft min-h-[44px] w-full" onClick={() => setShown((n) => n + PAGE)}>הצגת עוד ({filtered.length - shown})</button>
          )}
        </div>
      )}

      {/* פתיחת דיווח מלא — חלון קופץ; הרשימה נשארת באותו מקום */}
      {open?.type === "call" && (() => {
        const u = open.item;
        const history = calls.filter((x) => x.candidateId && x.candidateId === u.candidateId && x.id !== u.id);
        return (
          <Modal title={`עדכון שיחה · ${candName(u)}`} onClose={() => setOpen(null)}>
            <div className="space-y-3">
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink/55">
                <span className="flex items-center gap-1"><UserRound className="h-3.5 w-3.5" strokeWidth={1.75} /> {repName(u.repId, u.repName)}</span>
                <span>{u.createdAt ? new Date(u.createdAt).toLocaleString("he-IL", { dateStyle: "short", timeStyle: "short" }) : ""}</span>
              </div>
              <p className="whitespace-pre-wrap break-words rounded-2xl bg-[#FBF5F3] p-4 text-[15px] leading-relaxed text-ink/85">{u.text}</p>
              {history.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-[#7a2e3b]">עדכונים קודמים על {candName(u)} ({history.length})</p>
                  {history.map((h) => (
                    <div key={h.id} className="rounded-xl bg-white/80 px-3 py-2 ring-1 ring-rose/10">
                      <p className="text-[11px] text-ink/45">{when(h.createdAt)} · {repName(h.repId, h.repName)}</p>
                      <p className="whitespace-pre-wrap break-words text-sm text-ink/75">{h.text}</p>
                    </div>
                  ))}
                </div>
              )}
              <div className="modal-footer"><button type="button" className="btn-soft min-h-[44px] w-full" onClick={() => setOpen(null)}>סגירה</button></div>
            </div>
          </Modal>
        );
      })()}
      {open?.type === "month" && (() => {
        const r = open.item;
        return (
          <Modal title={`${repName(r.repId, r.repName)} · ${monthLabel(r.month)}`} onClose={() => setOpen(null)}>
            <div className="space-y-3">
              {r.updatedAt && <p className="text-xs text-ink/50">עודכן לאחרונה: {new Date(r.updatedAt).toLocaleString("he-IL", { dateStyle: "short", timeStyle: "short" })}</p>}
              {questionsOf(r).map((q) => (
                <div key={q.id} className="rounded-2xl bg-[#FBF5F3] p-3.5">
                  <p className="text-xs font-bold text-[#7a2e3b]">{q.label}</p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-ink/85">{((r.answers || {})[q.id] || "").trim() || <span className="text-ink/35">לא נענה</span>}</p>
                </div>
              ))}
              <div className="modal-footer"><button type="button" className="btn-soft min-h-[44px] w-full" onClick={() => setOpen(null)}>סגירה</button></div>
            </div>
          </Modal>
        );
      })()}
    </div>
  );
}

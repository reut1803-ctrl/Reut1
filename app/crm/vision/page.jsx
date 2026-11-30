"use client";

// חלומות ותוכן - הרצאות, ריטריטים וכנסים. מנהלת בלבד.
//
// הוספה מהירה של רעיון (כותרת + קהל יעד + סוג), סינון לפי קהל, סוג וסטטוס,
// ומגירת פיתוח לכל רעיון: מהות ומטרה, נקודות למחשבה, וצעדים הבאים - עם
// שמירה אוטומטית בזמן הקלדה. הנתונים באוסף נפרד (lib/crm/visionStore.js).

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Sparkles, Plus, X, Check, Trash2, ChevronRight, CloudOff, Loader2, ListChecks } from "lucide-react";
import { useCrmStore } from "@/lib/crm/store";
import { useBackToClose } from "@/lib/crm/useBackToClose";
import { useVisionIdeas, AUDIENCES, FORMATS, STATUSES } from "@/lib/crm/visionStore";

const STATUS_STYLE = {
  "רעיון ראשוני": "bg-[#F6F5F4] text-[#8A8285]",
  "בפיתוח ומחשבה": "bg-[#FFF8E7] text-[#946200]",
  "מוכן להפקה": "bg-[#E9F6EF] text-[#178A57]",
};

function Chips({ options, value, onChange, all = false }) {
  const list = all ? ["הכל", ...options] : options;
  return (
    <div className="flex flex-wrap gap-1.5">
      {list.map((o) => {
        const active = value === o || (all && o === "הכל" && !value);
        return (
          <button
            key={o}
            type="button"
            onClick={() => onChange(all && o === "הכל" ? "" : o)}
            className={`rounded-full px-3 py-1.5 text-[12px] font-semibold transition active:scale-95 ${
              active ? "bg-[#8C4A55] text-white" : "border border-[#EAE5E3] bg-white text-[#3A3335]"
            }`}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

const shortDate = (ms) => (ms ? new Date(ms).toLocaleDateString("he-IL", { day: "numeric", month: "numeric" }) : "");

// מגירת הפיתוח של רעיון אחד. השדות נערכים במקום, ונשמרים אוטומטית אחרי
// הפסקה קצרה בהקלדה. הטיוטה מאותחלת רק בפתיחה, כדי שעדכון מהשרת לא ידרוס
// טקסט שבאמצע הקלדה.
function IdeaDrawer({ idea, onClose, save, remove }) {
  useBackToClose(true, onClose);
  const [draft, setDraft] = useState(() => ({ ...idea }));
  const [saveState, setSaveState] = useState("idle"); // idle | saving | saved | error
  const [newStep, setNewStep] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const timer = useRef(null);
  const pending = useRef({});

  const flush = async () => {
    clearTimeout(timer.current);
    const partial = pending.current;
    pending.current = {};
    if (!Object.keys(partial).length) return;
    setSaveState("saving");
    const ok = await save(idea.id, partial);
    setSaveState(ok ? "saved" : "error");
  };
  // שמירה מושהית לשדות טקסט; שינויים בלחיצה נשמרים מיד
  const change = (partial, { now = false } = {}) => {
    setDraft((d) => ({ ...d, ...partial }));
    pending.current = { ...pending.current, ...partial };
    setSaveState("saving");
    clearTimeout(timer.current);
    if (now) flush();
    else timer.current = setTimeout(flush, 800);
  };
  // סגירה או יציאה באמצע הקלדה - שומרים את מה שנשאר
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      if (Object.keys(pending.current).length) save(idea.id, pending.current);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const steps = draft.steps || [];
  const setSteps = (next) => change({ steps: next }, { now: true });
  const addStep = () => {
    const text = newStep.trim();
    if (!text) return;
    setSteps([...steps, { id: `s${Date.now().toString(36)}`, text, done: false }]);
    setNewStep("");
  };

  const field = "w-full rounded-2xl border border-[#EAE5E3] bg-white px-3 py-2.5 text-[13px] leading-relaxed outline-none focus:border-[#8C4A55]";

  return (
    <div className="fixed inset-0 z-[140] flex items-end justify-center sm:items-center" dir="rtl">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto overflow-x-hidden rounded-t-3xl bg-[#F6F5F4] p-4 shadow-2xl sm:rounded-3xl">
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="text-[11.5px] font-semibold">
            {saveState === "saving" && <span className="text-[#8A8285]">שומר...</span>}
            {saveState === "saved" && (
              <span className="flex items-center gap-1 text-[#178A57]">
                <Check size={13} /> נשמר
              </span>
            )}
            {saveState === "error" && <span className="text-[#C24545]">השמירה נכשלה - נסי שוב</span>}
          </span>
          <button onClick={onClose} aria-label="סגירה" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white shadow">
            <X size={18} />
          </button>
        </div>

        <input
          value={draft.title}
          onChange={(e) => change({ title: e.target.value })}
          placeholder="כותרת הרעיון"
          className="w-full rounded-2xl border border-[#EAE5E3] bg-white px-3 py-2.5 text-[16px] font-bold outline-none focus:border-[#8C4A55]"
        />

        <div className="mt-3 space-y-2.5">
          <div>
            <p className="mb-1 text-[11.5px] font-semibold text-[#8A8285]">קהל יעד</p>
            <Chips options={AUDIENCES} value={draft.audience} onChange={(v) => change({ audience: v }, { now: true })} />
          </div>
          <div>
            <p className="mb-1 text-[11.5px] font-semibold text-[#8A8285]">סוג</p>
            <Chips options={FORMATS} value={draft.format} onChange={(v) => change({ format: v }, { now: true })} />
          </div>
          <div>
            <p className="mb-1 text-[11.5px] font-semibold text-[#8A8285]">סטטוס</p>
            <Chips options={STATUSES} value={draft.status} onChange={(v) => change({ status: v }, { now: true })} />
          </div>
        </div>

        <label className="mt-4 block">
          <span className="mb-1 block text-[13px] font-bold text-[#3A3335]">המהות והמטרה</span>
          <span className="mb-1.5 block text-[11px] text-[#8A8285]">מה הלב של הרעיון, ומה רוצים שיקרה שם</span>
          <textarea value={draft.essence} onChange={(e) => change({ essence: e.target.value })} rows={4} className={field} />
        </label>

        <label className="mt-3 block">
          <span className="mb-1 block text-[13px] font-bold text-[#3A3335]">נקודות למחשבה ותוכן</span>
          <span className="mb-1.5 block text-[11px] text-[#8A8285]">ראשי פרקים, שאלות, מרצים או מנחים אפשריים, דגשים</span>
          <textarea value={draft.points} onChange={(e) => change({ points: e.target.value })} rows={5} className={field} />
        </label>

        <div className="mt-3">
          <p className="mb-1 text-[13px] font-bold text-[#3A3335]">צעד הבא / משימות לפיתוח</p>
          <div className="space-y-1.5">
            {steps.map((s) => (
              <div key={s.id} className="flex items-start gap-2 rounded-xl bg-white px-2.5 py-2">
                <button
                  type="button"
                  onClick={() => setSteps(steps.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)))}
                  aria-label={s.done ? "סימון כלא בוצע" : "סימון כבוצע"}
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                    s.done ? "border-[#20A66B] bg-[#20A66B] text-white" : "border-[#C9C2C4] bg-white"
                  }`}
                >
                  {s.done && <Check size={13} />}
                </button>
                <span className={`flex-1 break-words text-[13px] leading-relaxed ${s.done ? "text-[#B5AEB0] line-through" : "text-[#3A3335]"}`}>
                  {s.text}
                </span>
                <button
                  type="button"
                  onClick={() => setSteps(steps.filter((x) => x.id !== s.id))}
                  aria-label="מחיקת המשימה"
                  className="shrink-0 text-[#B5AEB0]"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <input
              value={newStep}
              onChange={(e) => setNewStep(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addStep();
                }
              }}
              placeholder="למשל: לדבר עם מרצה אפשרי"
              className="min-w-0 flex-1 rounded-2xl border border-[#EAE5E3] bg-white px-3 py-2 text-[13px] outline-none focus:border-[#8C4A55]"
            />
            <button
              type="button"
              onClick={addStep}
              disabled={!newStep.trim()}
              aria-label="הוספת משימה"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#8C4A55] text-white disabled:opacity-40"
            >
              <Plus size={18} />
            </button>
          </div>
        </div>

        <div className="mt-5 border-t border-[#EAE5E3] pt-3">
          {confirmDelete ? (
            <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#FBEDED] p-2.5 text-[12px] text-[#C24545]">
              <span>למחוק את הרעיון לצמיתות?</span>
              <span className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    clearTimeout(timer.current);
                    pending.current = {};
                    if (await remove(idea.id)) onClose();
                  }}
                  className="rounded-xl bg-[#C24545] px-3 py-1.5 font-semibold text-white"
                >
                  מחיקה
                </button>
                <button type="button" onClick={() => setConfirmDelete(false)} className="font-semibold">
                  ביטול
                </button>
              </span>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmDelete(true)} className="flex items-center gap-1 text-[12px] font-semibold text-[#B5AEB0]">
              <Trash2 size={13} /> מחיקת הרעיון
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function VisionPage() {
  const role = useCrmStore((s) => s.role);
  const isAdmin = role === "admin";
  const { ideas, mode, save, add, remove, localCount, migrateLocal } = useVisionIdeas(isAdmin);

  // הוספה מהירה
  const [title, setTitle] = useState("");
  const [audience, setAudience] = useState(AUDIENCES[2]);
  const [format, setFormat] = useState(FORMATS[0]);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState("");

  // סינון
  const [fAudience, setFAudience] = useState("");
  const [fFormat, setFFormat] = useState("");
  const [fStatus, setFStatus] = useState("");

  const [openId, setOpenId] = useState(null);
  const [migrated, setMigrated] = useState(null);

  const shown = useMemo(
    () =>
      ideas
        .filter((i) => (!fAudience || i.audience === fAudience) && (!fFormat || i.format === fFormat) && (!fStatus || i.status === fStatus))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs),
    [ideas, fAudience, fFormat, fStatus]
  );
  const openIdea = openId ? ideas.find((i) => i.id === openId) : null;

  if (!isAdmin) {
    return <p className="px-4 py-10 text-center text-sm text-[#8A8285]">אזור זה זמין למנהלת בלבד</p>;
  }

  const handleAdd = async () => {
    if (!title.trim() || adding) return;
    setAdding(true);
    setAddError("");
    const id = await add({ title, audience, format });
    setAdding(false);
    if (id) setTitle("");
    else setAddError("השמירה נכשלה. נסי שוב.");
  };

  const filtered = fAudience || fFormat || fStatus;

  return (
    <div className="overflow-x-hidden px-4 py-6" dir="rtl">
      <Link href="/crm/dashboard" className="mb-2 inline-flex items-center gap-1 text-[12px] font-semibold text-[#8C4A55]">
        <ChevronRight size={14} /> ללוח הבקרה
      </Link>
      <h1 className="flex items-center gap-2 text-xl font-bold text-[#3A3335]">
        <Sparkles size={22} /> חלומות ותוכן
      </h1>
      <p className="mt-1 text-[13px] text-[#8A8285]">הרצאות, ריטריטים וכנסים - מהרעיון הראשון ועד ההפקה</p>

      {mode === "local" && (
        <p className="mt-3 flex items-start gap-1.5 rounded-2xl bg-[#FFF8E7] p-2.5 text-[11.5px] leading-relaxed text-[#946200]">
          <CloudOff size={13} className="mt-0.5 shrink-0" />
          כלל הגישה לאזור הזה עוד לא פורסם ב-Firebase, ולכן הרעיונות נשמרים כרגע במכשיר הזה בלבד.
        </p>
      )}
      {mode === "cloud" && localCount > 0 && migrated === null && (
        <button
          type="button"
          onClick={async () => setMigrated(await migrateLocal())}
          className="mt-3 w-full rounded-2xl border border-[#20A66B] py-2 text-[12.5px] font-semibold text-[#178A57]"
        >
          העברת {localCount} רעיונות שנשמרו במכשיר אל הענן
        </button>
      )}
      {migrated !== null && <p className="mt-2 text-[12px] text-[#178A57]">הועברו {migrated} רעיונות.</p>}

      {/* ---------- הוספה מהירה ---------- */}
      <div className="mt-4 rounded-3xl border border-[#EAE5E3] bg-white p-4 shadow-[0_4px_18px_rgba(58,51,53,0.06)]">
        <div className="flex gap-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAdd();
              }
            }}
            placeholder="חלום, מחשבה או נושא חדש..."
            className="min-w-0 flex-1 rounded-2xl border border-[#EAE5E3] bg-white px-3 py-2.5 text-[14px] outline-none focus:border-[#8C4A55]"
          />
          <button
            type="button"
            onClick={handleAdd}
            disabled={!title.trim() || adding}
            className="flex shrink-0 items-center gap-1 rounded-2xl bg-[#8C4A55] px-3.5 text-[13px] font-bold text-white transition active:scale-95 disabled:opacity-40"
          >
            {adding ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} הוספה
          </button>
        </div>
        <div className="mt-2.5 space-y-2">
          <Chips options={AUDIENCES} value={audience} onChange={setAudience} />
          <Chips options={FORMATS} value={format} onChange={setFormat} />
        </div>
        {addError && <p className="mt-2 text-[12px] text-[#C24545]">{addError}</p>}
      </div>

      {/* ---------- סינון ---------- */}
      <p className="mt-5 text-[12px] font-bold text-[#8A8285]">סינון</p>
      <div className="mt-1.5 space-y-2">
        <Chips options={AUDIENCES} value={fAudience} onChange={setFAudience} all />
        <Chips options={FORMATS} value={fFormat} onChange={setFFormat} all />
        <Chips options={STATUSES} value={fStatus} onChange={setFStatus} all />
      </div>

      {/* ---------- הרשימה ---------- */}
      <div className="mt-4 space-y-2.5">
        {mode === "loading" &&
          [0, 1, 2].map((i) => <div key={i} className="h-20 animate-pulse rounded-3xl border border-[#EAE5E3] bg-white" />)}

        {mode !== "loading" && shown.length === 0 && (
          <div className="rounded-3xl border border-dashed border-[#C98894] bg-white p-6 text-center">
            <Sparkles size={22} className="mx-auto text-[#C98894]" />
            <p className="mt-2 text-[14px] font-bold text-[#3A3335]">{filtered ? "אין עדיין רעיונות בקטגוריה הזו" : "כאן יתחילו החלומות"}</p>
            <p className="mt-1 text-[12px] leading-relaxed text-[#8A8285]">
              {filtered ? "אפשר להוסיף אחד למעלה, או לנקות את הסינון." : "כתבי למעלה רעיון ראשון - הרצאה, ריטריט, כנס או חלום גדול - והוא יישמר מיד."}
            </p>
            {filtered && (
              <button
                type="button"
                onClick={() => {
                  setFAudience("");
                  setFFormat("");
                  setFStatus("");
                }}
                className="mt-3 text-[12px] font-semibold text-[#8C4A55] underline underline-offset-2"
              >
                ניקוי הסינון
              </button>
            )}
          </div>
        )}

        {mode !== "loading" &&
          shown.map((i) => {
            const done = i.steps.filter((s) => s.done).length;
            return (
              <button
                key={i.id}
                type="button"
                onClick={() => setOpenId(i.id)}
                className="block w-full rounded-3xl border border-[#EAE5E3] bg-white p-4 text-right shadow-[0_4px_18px_rgba(58,51,53,0.06)] transition active:scale-[0.99]"
              >
                <p className="break-words text-[15px] font-bold leading-snug text-[#3A3335]">{i.title || "ללא כותרת"}</p>
                {i.essence && <p className="mt-1 line-clamp-2 break-words text-[12.5px] leading-relaxed text-[#8A8285]">{i.essence}</p>}
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                  <span className={`rounded-full px-2 py-0.5 ${STATUS_STYLE[i.status]}`}>{i.status}</span>
                  <span className="rounded-full bg-[#F6E4E6] px-2 py-0.5 text-[#6E3540]">{i.format}</span>
                  <span className="rounded-full bg-[#F6F5F4] px-2 py-0.5 text-[#3A3335]">{i.audience}</span>
                  {i.steps.length > 0 && (
                    <span className="flex items-center gap-1 text-[#8A8285]">
                      <ListChecks size={12} /> {done}/{i.steps.length}
                    </span>
                  )}
                  {i.updatedAtMs > 0 && <span className="text-[#B5AEB0]">· {shortDate(i.updatedAtMs)}</span>}
                </div>
              </button>
            );
          })}
      </div>

      {openIdea && <IdeaDrawer key={openIdea.id} idea={openIdea} onClose={() => setOpenId(null)} save={save} remove={remove} />}
    </div>
  );
}

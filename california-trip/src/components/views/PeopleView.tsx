"use client";

import { useState, type FormEvent } from "react";
import { ROLE_LABEL, useTripCtx, type MyRole, type Role } from "@/lib/tripContext";
import { useAuth } from "@/lib/auth";
import Icon from "../app/Icon";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SITE = "https://reut1-k5zj.vercel.app";

const ROLES: { id: Role; label: string; text: string }[] = [
  { id: "admin", label: "מנהל/ת", text: "עורך/ת הכול, וגם מוסיף/ה ומסיר/ה אנשים." },
  { id: "editor", label: "עורך/ת", text: "עורך/ת את כל הטיול: מסלול, ציוד, יומן, תקציב ומפה." },
  { id: "viewer", label: "צפייה בלבד", text: "רואה הכול, בלי אפשרות לשנות." },
];

type Row = { email: string; uid?: string; name?: string; avatarUrl?: string | null; role: MyRole; joined: boolean };

export default function PeopleView() {
  const { trip, tripDoc, store, myRole, canManage } = useTripCtx();
  const { user } = useAuth();
  const me = (user?.email ?? "").toLowerCase();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("editor");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const roles = tripDoc.roles ?? {};
  const ownerEmail = (tripDoc.ownerEmail ?? trip.members.find((m) => m.uid === tripDoc.ownerUid)?.email ?? "").toLowerCase();
  const emails = (tripDoc.memberEmails ?? trip.members.map((m) => m.email)).map((e) => e.toLowerCase()).filter(Boolean);

  const rows: Row[] = [
    ...emails.map((e) => {
      const m = trip.members.find((x) => x.email.toLowerCase() === e);
      const r: MyRole = e === ownerEmail || (m && m.uid === tripDoc.ownerUid) ? "owner" : roles[e] ?? "editor";
      return { email: e, uid: m?.uid, name: m?.name, avatarUrl: m?.avatarUrl, role: r, joined: !!m };
    }),
    // בתצוגה המקדימה: מטיילים בלי מייל
    ...trip.members.filter((m) => !m.email).map((m) => ({ email: "", uid: m.uid, name: m.name, avatarUrl: m.avatarUrl, role: (m.uid === user?.uid ? "owner" : "editor") as MyRole, joined: true })),
  ].sort((a, b) => (a.role === "owner" ? -1 : b.role === "owner" ? 1 : 0));

  async function run(fn: () => Promise<void>, ok: string) {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: ok });
    } catch {
      setMsg({ ok: false, text: "השינוי לא נשמר. בדקו את החיבור לאינטרנט ונסו שוב." });
    } finally {
      setBusy(false);
    }
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    const v = email.trim().toLowerCase();
    if (!EMAIL_RE.test(v)) { setMsg({ ok: false, text: "כתובת המייל לא נראית תקינה." }); return; }
    if (emails.includes(v)) { setMsg({ ok: false, text: "המייל הזה כבר ברשימה." }); return; }
    await run(async () => {
      await store.updateTrip({ memberEmails: [...emails, v], roles: { ...roles, [v]: role } });
      setEmail("");
    }, `${v} נוסף/ה בתור ${ROLE_LABEL[role]}. עכשיו אפשר להיכנס לאתר עם חשבון הגוגל הזה.`);
  }

  async function changeRole(e: string, r: Role) {
    await run(() => store.updateTrip({ roles: { ...roles, [e]: r } }), `ההרשאה של ${e} עודכנה ל${ROLE_LABEL[r]}.`);
  }

  async function remove(row: Row) {
    setConfirmRemove(null);
    await run(async () => {
      const nextRoles = { ...roles };
      delete nextRoles[row.email];
      await store.updateTrip({ memberEmails: emails.filter((x) => x !== row.email), roles: nextRoles });
      if (row.uid) await store.remove("members", row.uid).catch(() => {});
    }, `${row.name || row.email} הוסר/ה מהטיול.`);
  }

  async function copySite() {
    try { await navigator.clipboard.writeText(SITE); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); }
  }

  return (
    <div className="stack">
      <div className="panel glass">
        <div className="pack-head">
          <h2 className="panel-title">מי בטיול</h2>
          <span className="role-chip role-chip--me">ההרשאה שלך: {ROLE_LABEL[myRole]}</span>
        </div>
        <ul className="people-list">
          {rows.map((r) => {
            const isSelf = r.email === me || (!r.email && r.uid === user?.uid);
            const editable = canManage && r.role !== "owner" && !isSelf && !!r.email;
            return (
              <li key={r.email || r.uid} className="person-row">
                <span className="person-face person-face--sm" style={r.avatarUrl ? { backgroundImage: `url("${r.avatarUrl}")` } : undefined} aria-hidden="true">
                  {!r.avatarUrl && (r.name || r.email || "?").slice(0, 1).toUpperCase()}
                </span>
                <div className="person-info">
                  <strong>{r.name || "עוד לא נכנס/ה"}{isSelf ? " (אני)" : ""}</strong>
                  {r.email && <span className="person-mail" dir="ltr">{r.email}</span>}
                  {!r.joined && <span className="hint">הוזמן/ה — יופיע/תופיע כאן אחרי הכניסה הראשונה</span>}
                </div>
                {editable ? (
                  <div className="person-ctl">
                    <select
                      id={`role-${r.email}`}
                      className="field field--narrow role-select"
                      value={r.role}
                      onChange={(ev) => changeRole(r.email, ev.target.value as Role)}
                      disabled={busy}
                      aria-label={`הרשאה של ${r.name || r.email}`}
                    >
                      {ROLES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                    </select>
                    {confirmRemove === r.email ? (
                      <span className="confirm">
                        <button type="button" className="chip-btn chip-btn--danger" onClick={() => remove(r)} disabled={busy}>כן, להסיר</button>
                        <button type="button" className="text-btn" onClick={() => setConfirmRemove(null)}>ביטול</button>
                      </span>
                    ) : (
                      <button type="button" className="icon-btn icon-btn--ghost" onClick={() => setConfirmRemove(r.email)} aria-label={`הסרת ${r.name || r.email}`}><Icon name="trash" /></button>
                    )}
                  </div>
                ) : (
                  <span className={`role-chip role-chip--${r.role}`}>{ROLE_LABEL[r.role]}</span>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {canManage ? (
        <form className="panel glass" onSubmit={add}>
          <h2 className="panel-title">הוספת אדם</h2>
          <input id="people-email" className="field" type="email" inputMode="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@gmail.com" aria-label="המייל (חשבון גוגל)" required />
          <div className="role-pick" role="radiogroup" aria-label="רמת הרשאה">
            {ROLES.map((x) => (
              <button key={x.id} type="button" role="radio" aria-checked={role === x.id} className={`role-opt ${role === x.id ? "role-opt--on" : ""}`} onClick={() => setRole(x.id)}>
                <strong>{x.label}</strong>
                <span>{x.text}</span>
              </button>
            ))}
          </div>
          <button className="pill-btn pill-btn--dark pill-btn--block" type="submit" disabled={busy}>{busy ? "שומרים…" : "הוספה לטיול"}</button>
          <p className="hint">אחרי ההוספה, שלחו לו/ה את כתובת האתר. הכניסה היא עם חשבון הגוגל של המייל הזה.</p>
          <button type="button" className="chip-btn" onClick={copySite}>{copied ? "הכתובת הועתקה ✓" : "העתקת כתובת האתר"}</button>
        </form>
      ) : (
        <div className="panel glass">
          <p className="hint">רק בעלת הטיול, או מי שקיבל/ה הרשאת ניהול, יכולים להוסיף ולהסיר אנשים.</p>
        </div>
      )}

      {msg && <p className={msg.ok ? "save-msg" : "gate-error"} role="status">{msg.text}</p>}

      <div className="panel glass">
        <h2 className="panel-title">מה כל הרשאה מאפשרת</h2>
        <ul className="roles-help">
          <li><strong>בעלת הטיול</strong> — הכול, כולל ניהול אנשים. אי אפשר להסיר אותה.</li>
          {ROLES.map((x) => <li key={x.id}><strong>{x.label}</strong> — {x.text}</li>)}
        </ul>
        <p className="hint">ההרשאות נאכפות גם בשרת (בכללי האבטחה של Firebase), ולא רק במסך.</p>
      </div>
    </div>
  );
}

"use client";

import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import Header from "../../components/Header";
import Modal from "../../components/Modal";
import CandidateCard from "../../components/CandidateCard";
import CandidateEditor from "../../components/CandidateEditor";
import MazalTovPopup from "../../components/MazalTovPopup";
import TipBanner from "../../components/TipBanner";
import ContactRoulette from "../../components/ContactRoulette";
import GuidedTour from "../../components/GuidedTour";
import Logo from "../../components/Logo";
import Accordion from "../../components/Accordion";
import { useData, useUser } from "../../lib/useData";
import { setCurrentUser, addCandidate, updateCandidate, deleteCandidate, displayRep, teamRepIds, ensureFullData, getConnectionError, isDataReady, storageAvailable, monthKey } from "../../lib/store";
import { Users, HeartHandshake, ClipboardList, ClipboardCheck, Settings, Crown, Eye, Lock, Search, Plus, Sparkles, Download, UserRound, BarChart3, Megaphone, FileText, ScrollText, PartyPopper, CalendarHeart, Images, Bell, HelpCircle, NotebookPen, MessageCircleHeart, ScanText, ChevronLeft } from "lucide-react";

// פיצול קוד (Code Splitting): הפאנלים הכבדים של לוח הבקרה נטענים לפי דרישה,
// רק כשנכנסים ללשונית/אקורדיון שלהם — כך מסך ההתחברות ולשונית המועמדים עולים קלים ומהר.
const dyn = (loader) => dynamic(loader, { ssr: false, loading: () => <div className="p-6 text-center text-sm text-ink/40">טוען…</div> });
const MatchesPanel = dyn(() => import("../../components/MatchesPanel"));
const TasksPanel = dyn(() => import("../../components/TasksPanel"));
const QuestionsEditor = dyn(() => import("../../components/QuestionsEditor"));
const RepsManager = dyn(() => import("../../components/RepsManager"));
const AdminsManager = dyn(() => import("../../components/AdminsManager"));
const EngagementPanel = dyn(() => import("../../components/EngagementPanel"));
const SheetImport = dyn(() => import("../../components/SheetImport"));
const LogViewer = dyn(() => import("../../components/LogViewer"));
const PopupEditor = dyn(() => import("../../components/PopupEditor"));
const MazalTovEditor = dyn(() => import("../../components/MazalTovEditor"));
const IntakePanel = dyn(() => import("../../components/IntakePanel"));
const EventsEditor = dyn(() => import("../../components/EventsEditor"));
const TestimonialsManager = dyn(() => import("../../components/TestimonialsManager"));
const MyCandidatesPanel = dyn(() => import("../../components/MyCandidatesPanel"));
const FaqManager = dyn(() => import("../../components/FaqManager"));
const ReflectionsViewer = dyn(() => import("../../components/ReflectionsViewer"));
const ContactUpdatesViewer = dyn(() => import("../../components/ContactUpdatesViewer"));
const ContactExtractor = dyn(() => import("../../components/ContactExtractor"));
const ReportsCenter = dyn(() => import("../../components/ReportsCenter"));
const ReflectionFormEditor = dyn(() => import("../../components/ReflectionFormEditor"));
const VisionBoardEditor = dyn(() => import("../../components/VisionBoardEditor"));

function Login({ data }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  // ניקוי ערכים לפני השוואה - הסרת רווחים נסתרים בהתחלה/בסוף (טעות נפוצה במקלדת נייד).
  const norm = (s) => (s || "").toString().trim();

  // חיווי מצב חיבור/אחסון - מוצג עוד לפני ניסיון ההתחברות אם יש בעיה.
  const storageOk = storageAvailable();
  const conn = getConnectionError();

  function tryLogin(e) {
    e.preventDefault();
    const pw = norm(password);
    if (!pw) return;
    if (pw === norm(data.adminPassword)) {
      setCurrentUser({ role: "admin", supervisor: true }); // מנהלת ראשית + בקרה עליונה
      return;
    }
    if (data.admin2Password && pw === norm(data.admin2Password)) {
      setCurrentUser({ role: "admin", supervisor: false }); // מנהלת נוספת - גישת ניהול מלאה
      return;
    }
    if (data.founderPassword && pw === norm(data.founderPassword)) {
      setCurrentUser({ role: "admin", supervisor: false, founder: true }); // יזמית - גישה מלאה לכל הנתונים
      return;
    }
    const rep = data.reps.find((r) => r.password && norm(r.password) === pw);
    if (rep) {
      setCurrentUser({ role: "rep", repId: rep.id });
      return;
    }
    if (data.viewerPassword && pw === norm(data.viewerPassword)) {
      setCurrentUser({ role: "viewer" });
      return;
    }

    // ההתחברות נכשלה - נבדוק אם מדובר בבעיה טכנית (אחסון/חיבור/טעינה) ולא בסיסמה שגויה.
    const ready = isDataReady();
    const noData = !ready || data.reps.length === 0;
    if (!storageOk || conn || noData) {
      const lines = ["לא הצלחנו לאמת את הסיסמה במכשיר הזה 😟", ""];
      if (!storageOk) lines.push("• הדפדפן במכשיר חוסם עוגיות/אחסון — קורה כשפותחים את האתר מתוך אפליקציה (וואטסאפ/פייסבוק/אינסטגרם) או בגלישה פרטית.");
      if (noData) lines.push("• נתוני המערכת לא נטענו במכשיר הזה (ייתכן שאין חיבור לשרת).");
      if (conn) lines.push("• פרטי שגיאה: " + conn);
      lines.push("");
      lines.push("✅ פתרון: פתחי את הקישור ישירות בדפדפן Chrome או Safari (לא מתוך אפליקציה), ונסי שוב.");
      setError(lines.join("\n"));
    } else {
      setError("סיסמה שגויה, נסי שוב.");
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6">
      <form onSubmit={tryLogin} className="w-full max-w-sm space-y-4 text-center">
        <div className="mb-2 flex justify-center">
          <Logo className="h-24 w-auto" />
        </div>
        <h1 className="text-2xl font-bold text-roseDark">כניסת צוות</h1>
        <p className="text-sm text-ink/60">הקלד/י את הסיסמה שלך</p>

        {/* אזהרה מוקדמת אם יש בעיית אחסון/חיבור במכשיר */}
        {(!storageOk || conn) && (
          <div className="whitespace-pre-line rounded-2xl bg-amber-100 px-4 py-3 text-right text-sm font-medium text-amber-800">
            ⚠️ נראה שהמכשיר הזה חוסם אחסון או חיבור לשרת.{"\n"}כדאי לפתוח את האתר בדפדפן Chrome/Safari ולא מתוך אפליקציה.
          </div>
        )}

        {error && (
          <div className="whitespace-pre-line rounded-2xl bg-rose/10 px-4 py-3 text-right text-sm font-medium text-roseDark">{error}</div>
        )}

        <input
          className="field-input text-center"
          type="password"
          inputMode="text"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="current-password"
          placeholder="הקלד/י את הסיסמה שלך"
          value={password}
          onChange={(e) => { setPassword(e.target.value); setError(""); }}
        />
        <button type="submit" className="btn-primary w-full">כניסה</button>
      </form>
    </main>
  );
}

export default function AdminPage() {
  const data = useData();
  const user = useUser();
  // רק כאן מתחילים להאזין לנתונים הכבדים (מועמדים/משימות/התאמות…),
  // כך שהעמודים הציבוריים ומסך ההתחברות נשארים קלים ומהירים.
  useEffect(() => { ensureFullData(); }, []);
  const [tab, setTab] = useState("candidates");
  const [addingCand, setAddingCand] = useState(false);
  const [search, setSearch] = useState("");
  // לשונית משנה במסך המועמדים: "new" = 5 החדשים; "previous" = השאר. ברירת מחדל - חדשים.
  const [candView, setCandView] = useState("new");
  // מתג סינון מגדרי - חל אך ורק על "מועמדים קודמים". "all" | "male" | "female".
  const [genderFilter, setGenderFilter] = useState("all");
  // "המועמדים שלי" - נציג רואה רק את המשויכים אליו (בלחיצה אחת).
  const [mineOnly, setMineOnly] = useState(false);
  // טעינה הדרגתית (Pagination): כמה כרטיסים להציג בכל מדור, עם "הצג עוד".
  const [shownPer, setShownPer] = useState({});
  const CARD_PAGE = 12;
  // מעבר לשונית בסרגל התחתון — הלשונית החדשה נפתחת מלמעלה (ולא באמצע, איפה שהקודמת נעצרה).
  useEffect(() => { window.scrollTo(0, 0); }, [tab]);

  if (!data) return <main className="p-8 text-center text-ink/50">טוען…</main>;
  if (!user) return <Login data={data} />;

  const isAdmin = user.role === "admin";
  // בקרה עליונה: המנהלת הראשית. רק מנהלת נוספת מסומנת במפורש supervisor:false אינה בקרה.
  const isSupervisor = isAdmin && user.supervisor !== false;
  const isViewer = user.role === "viewer";
  const isRep = user.role === "rep";
  // "המועמדים שלי" - פעיל רק לנציג ורק כשהמתג דלוק.
  const mineActive = isRep && mineOnly;
  const mineOk = (c) => !mineActive || managedByMe(c);
  const myRep = data.reps.find((r) => r.id === user.repId);
  // נציג בחופשה / קריאה בלבד - יכול לצפות אך לא לבצע פעולות
  const myReadOnly = !!myRep?.readOnly;

  // נציגים בחופשה (readOnly) "נקברים" - לא מוצגים כמדור נפרד, והמועמדים שלהם עוברים למחליף/ה.
  const visibleReps = data.reps.filter((r) => !r.readOnly);
  const visibleRepIds = new Set(visibleReps.map((r) => r.id));

  // מרחב עבודה משותף לצוות: המזהים ש"נחשבים אני" — הנציג/ה וכל חברי הצוות (agency_name).
  // בלי שם צוות זה בדיוק { user.repId } — כלומר ההתנהגות הקיימת, ללא שינוי.
  const myTeamIds = teamRepIds(user.repId, data.reps);
  // מועמד "מנוהל על ידי" - משויך אליי או לחבר/ת צוות שלי (agency_name),
  // או נציג/ה שמכסה אותי אישית (Co-Management — נשאר אישי, כפי שהיה).
  const managedByMe = (c) => {
    if (!user.repId) return false;
    if (myTeamIds.has(c.assignedRep)) return true;
    const owner = data.reps.find((r) => r.id === c.assignedRep);
    return !!(owner && (owner.coveredBy || []).includes(user.repId));
  };
  // צפייה במידע רגיש/הקלטות: מנהלת, צופה, או מי שמנהל את המועמד (כולל מחליף/ה)
  const canSeeSensitiveOf = (c) => isAdmin || isViewer || managedByMe(c);
  // עריכה/כתיבה: מנהלת, או מי שמנהל את המועמד ואינו במצב קריאה בלבד
  const canEditOf = (c) => isAdmin || (managedByMe(c) && !myReadOnly);

  // הסתרה נקודתית - כרטיס שהמנהלת הסתירה מנציג/ה מסוים/ת (חל על נציגים בלבד).
  // חוק ברזל: זה גובר על הכל - עבור אותו/ה נציג/ה המועמד פשוט לא קיים (גם לא השם, גם לא עם מנעול).
  const hiddenFromMe = (c) =>
    !isAdmin && !isViewer && !!user.repId && (c.hiddenFrom || []).includes(user.repId);
  // כרטיס מוגבל מופיע לכלל הצוות (חוץ ממי שהוסתר נקודתית), אך למי שאינו מורשה - בתצוגה נעולה בלבד.
  const canViewCandidate = (c) => !hiddenFromMe(c);
  // מי שאינו מנהלת/צופה/נציג מטפל רואה כרטיס מוגבל בתצוגה חלקית (נעולה).
  const lockedFor = (c) => !!c.restricted && !(isAdmin || isViewer || managedByMe(c));

  // חיפוש מועמדים לפי שם, מקום, עדה, עיסוק או טלפון.
  const term = search.trim().toLowerCase();
  const matchSearch = (c) =>
    !term ||
    [c.fullName, c.location, c.community, c.work, c.degree, c.phone]
      .some((v) => (v || "").toString().toLowerCase().includes(term));

  // סינון מגדרי - חל רק על "מועמדים קודמים" (לא על "חדשים").
  const genderOk = (c) => genderFilter === "all" || c.gender === genderFilter;

  // 5 המועמדים האחרונים שהצטרפו (מבין אלה שהמשתמש/ת רשאי/ת לראות) - לפי מועד ההוספה.
  const viewableSorted = data.candidates
    .filter((c) => canViewCandidate(c) && mineOk(c))
    .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  const newIds = new Set(viewableSorted.slice(0, 5).map((c) => c.id));
  const newCands = viewableSorted.filter((c) => newIds.has(c.id) && matchSearch(c));

  // "ללא שיוך" כולל מועמדים ללא נציג, נציג שנמחק, או נציג בחופשה ללא מחליף/ה (כדי שלא ייעלמו לעולם).
  // בתצוגת "קודמים" מחריגים את 5 החדשים (הם מופיעים בלשונית "חדשים").
  const unassigned = data.candidates.filter((c) => {
    const dr = displayRep(c, data.reps);
    return (!dr || !visibleRepIds.has(dr.id)) && (term || !newIds.has(c.id)) && matchSearch(c) && canViewCandidate(c) && genderOk(c) && mineOk(c);
  });

  async function handleAdd(form) {
    // נציג שמוסיף מועמד - משויך אליו אוטומטית אם לא נבחר אחרת.
    const payload = { ...form };
    if (!isAdmin && !payload.assignedRep) payload.assignedRep = user.repId;
    await addCandidate(payload); // נזרק שגיאה אם נכשל - העורך יציג הודעה והמידע יישמר
    setAddingCand(false);
  }

  // צופה רואה רק את המועמדים (קריאה בלבד); שאר הלשוניות מוסתרות ממנו.
  const pendingCount = isAdmin ? (data.intake || []).length : 0;
  const tabs = [{ id: "candidates", icon: Users, label: "מועמדים" }];
  if (!isViewer) {
    tabs.push({ id: "follow", icon: Bell, label: "המועמדים שלי" });
    tabs.push({ id: "matches", icon: HeartHandshake, label: "התאמות" });
    tabs.push({ id: "tasks", icon: ClipboardList, label: "משימות" });
  }
  // הקליטה מוטמעת בתוך לשונית הניהול (גלויה למנהלת בלבד); המונה מופיע על הלשונית.
  if (isAdmin) tabs.push({ id: "manage", icon: Settings, label: "ניהול", badge: pendingCount });

  return (
    <div>
      <MazalTovPopup mazalTov={data.mazalTov} />
      <Header>
        <span className="flex items-center gap-1.5 text-sm text-ink/70">
          {isAdmin ? (
            isSupervisor ? (<><Crown className="h-4 w-4 text-rose" strokeWidth={1.75} /> מנהלת · בקרה</>) : user.founder ? (<><Crown className="h-4 w-4 text-rose" strokeWidth={1.75} /> {data.founderName ? `${data.founderName} · יזמית` : "יזמית"}</>) : (data.admin2Name || "מנהלת")
          ) : isViewer ? (
            <><Eye className="h-4 w-4" strokeWidth={1.75} /> צפייה בלבד</>
          ) : (
            `${myRep?.name} · ${myRep?.institution}`
          )}
        </span>
        <button className="btn-soft !px-3 !py-1.5 text-sm" onClick={() => setCurrentUser(null)}>יציאה</button>
      </Header>

      <main className="mx-auto max-w-3xl px-4 py-5 pb-[calc(8.5rem+env(safe-area-inset-bottom))]">
        {tab === "candidates" && (
          <div className="space-y-4">
            {/* טיפ בשידוכים - קבוע בראש עמוד המועמדים */}
            <TipBanner popup={data.popup} />
            {/* רולטת אנשי קשר / אתגר יומי - ווידג'ט מתקפל, מבודד (LocalStorage בלבד) */}
            {!isViewer && <ContactRoulette ownerId={user.repId || user.role} />}
            {isViewer && (
              <div className="flex items-center justify-center gap-2 rounded-2xl bg-amber-100 px-4 py-3 text-center text-sm font-semibold text-amber-800">
                <Eye className="h-4 w-4 shrink-0" strokeWidth={1.75} /> מצב צפייה בלבד — ניתן לצפות במועמדים אך לא לערוך, להוסיף או למחוק.
              </div>
            )}
            {myReadOnly && (
              <div className="flex items-center justify-center gap-2 rounded-2xl bg-amber-100 px-4 py-3 text-center text-sm font-semibold text-amber-800">
                <Lock className="h-4 w-4 shrink-0" strokeWidth={1.75} /> את/ה במצב חופשה / קריאה בלבד — אפשר לצפות אך לא לבצע פעולות.
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[150px] flex-1">
                <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/40" strokeWidth={1.75} />
                <input
                  data-tour="search"
                  className="field-input w-full pr-9"
                  type="search"
                  placeholder="חיפוש מועמד (שם, מקום, עדה...)"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              {/* מתג סינון מגדרי (Segmented Control) - משפיע רק על "מועמדים קודמים" */}
              <div data-tour="gender" className="flex shrink-0 rounded-full border border-sand bg-white p-0.5 text-sm">
                <button
                  onClick={() => setGenderFilter("all")}
                  className={`rounded-full px-3 py-1.5 font-medium transition ${genderFilter === "all" ? "bg-sand text-ink" : "text-ink/50"}`}
                >הכל</button>
                <button
                  onClick={() => setGenderFilter("male")}
                  className={`rounded-full px-3 py-1.5 font-medium transition ${genderFilter === "male" ? "bg-blue-100 text-blue-700" : "text-ink/50"}`}
                >בנים</button>
                <button
                  onClick={() => setGenderFilter("female")}
                  className={`rounded-full px-3 py-1.5 font-medium transition ${genderFilter === "female" ? "bg-blush text-roseDark" : "text-ink/50"}`}
                >בנות</button>
              </div>
              {isRep && (
                <button
                  onClick={() => setMineOnly((v) => !v)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold transition ${mineOnly ? "bg-rose text-white" : "bg-blush text-roseDark"}`}
                ><UserRound className="h-4 w-4" strokeWidth={1.75} /> {mineOnly ? "המועמדים שלי ✓" : "המועמדים שלי"}</button>
              )}
              {!isViewer && !myReadOnly && (
                <button data-tour="add" className="btn-primary whitespace-nowrap" onClick={() => setAddingCand(true)}><Plus className="h-5 w-5" strokeWidth={2} /> הוספת מועמד</button>
              )}
            </div>

            {/* לשוניות משנה: מועמדים חדשים / מועמדים קודמים */}
            <div data-tour="candviews" className="flex gap-2">
              <button
                onClick={() => setCandView("new")}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-2xl px-4 py-2.5 text-sm font-bold transition ${candView === "new" ? "bg-rose text-white" : "bg-blush text-roseDark"}`}
              ><Sparkles className="h-4 w-4" strokeWidth={1.75} /> מועמדים חדשים</button>
              <button
                onClick={() => setCandView("previous")}
                className={`flex-1 rounded-2xl px-4 py-2.5 text-sm font-bold transition ${candView === "previous" ? "bg-rose text-white" : "bg-blush text-roseDark"}`}
              >מועמדים קודמים</button>
            </div>

            {/* מועמדים חדשים - 5 האחרונים שהצטרפו (בחיפוש מציגים את כל התוצאות) */}
            {candView === "new" && !term && (
              <section className="space-y-3">
                <div className="rounded-2xl bg-blush px-4 py-2">
                  <p className="flex items-center gap-1.5 font-bold text-roseDark"><Sparkles className="h-4 w-4" strokeWidth={1.75} /> המצטרפים החדשים</p>
                  <p className="text-xs text-ink/60">חמשת המועמדים האחרונים שהצטרפו למאגר.</p>
                </div>
                {newCands.length === 0 && <p className="text-sm text-ink/40">אין מועמדים חדשים.</p>}
                <div className="flex snap-x gap-3 overflow-x-auto overscroll-x-contain pb-2">
                  {newCands.map((c) => (
                    <div key={c.id} className="w-64 shrink-0 snap-start">
                    <CandidateCard
                      candidate={c}
                      openQuestions={data.openQuestions}
                      reps={data.reps}
                      canEdit={canEditOf(c)}
                      canSeeSensitive={canSeeSensitiveOf(c)}
                      currentRepId={user.repId || "admin"}
                      isAdmin={isAdmin}
                      locked={lockedFor(c)}
                      onUpdate={updateCandidate}
                      onDelete={isAdmin ? deleteCandidate : undefined}
                    />
                    </div>
                  ))}
                </div>
              </section>
            )}

            {(candView === "previous" || term) && (() => {
              // המועמדים של נציג/ה — לוגיקת השיוך (displayRep לפי rep.id) נשמרת בדיוק כפי שהיתה.
              const candsForRep = (rep) => data.candidates.filter((c) => displayRep(c, data.reps)?.id === rep.id && (term || !newIds.has(c.id)) && matchSearch(c) && canViewCandidate(c) && genderOk(c) && mineOk(c));

              // רצועת כרטיסים עם טעינה הדרגתית: מציג CARD_PAGE כרטיסים, עם כפתור "הצג עוד".
              const renderCards = (cands, key) => {
                const limit = shownPer[key] || CARD_PAGE;
                return (
                  <>
                    <div className="flex snap-x gap-3 overflow-x-auto overscroll-x-contain pb-2">
                      {cands.slice(0, limit).map((c) => (
                        <div key={c.id} className="w-64 shrink-0 snap-start">
                          <CandidateCard
                            candidate={c}
                            openQuestions={data.openQuestions}
                            reps={data.reps}
                            canEdit={canEditOf(c)}
                            canSeeSensitive={canSeeSensitiveOf(c)}
                            currentRepId={user.repId || "admin"}
                            isAdmin={isAdmin}
                            locked={lockedFor(c)}
                            onUpdate={updateCandidate}
                            onDelete={isAdmin ? deleteCandidate : undefined}
                          />
                        </div>
                      ))}
                    </div>
                    {cands.length > limit && (
                      <button className="btn-soft mx-auto !px-4 !py-1.5 text-xs text-roseDark" onClick={() => setShownPer((s) => ({ ...s, [key]: limit + CARD_PAGE }))}>
                        הצג עוד {Math.min(CARD_PAGE, cands.length - limit)} (מתוך {cands.length})
                      </button>
                    )}
                  </>
                );
              };

              // קיבוץ הנציגים ליחידות לפי שם צוות (agency_name), בסדר ההופעה הראשונה.
              const units = [];
              const teamIndex = {};
              visibleReps.forEach((rep) => {
                const team = (rep.agency_name || "").trim();
                if (team) {
                  if (teamIndex[team] === undefined) { teamIndex[team] = units.length; units.push({ type: "team", name: team, reps: [rep] }); }
                  else { units[teamIndex[team]].reps.push(rep); }
                } else {
                  units.push({ type: "solo", rep });
                }
              });

              return units.map((u) => {
                if (u.type === "solo") {
                  const cands = candsForRep(u.rep);
                  if (cands.length === 0) return null;
                  return (
                    <section key={`solo-${u.rep.id}`} className="space-y-2">
                      <div className="rounded-2xl bg-blush px-4 py-2">
                        <p className="font-bold text-roseDark">{u.rep.name}</p>
                        <p className="text-xs text-ink/60">{u.rep.institution}</p>
                      </div>
                      {renderCards(cands, `solo-${u.rep.id}`)}
                    </section>
                  );
                }
                // צוות — כותרת משותפת אחת (שמות הנציגים מחוברים ב-"&"), וכל המועמדים של
                // כולם יחד ללא תת-חלוקה. חוק ברזל: כל כרטיס עדיין משתמש ב-assignedRep המקורי
                // שלו (agent_code) לכל פעולה/קשר — הקרדיט לא מתערבב.
                const teamCands = u.reps.flatMap((rep) => candsForRep(rep));
                if (teamCands.length === 0) return null;
                const title = u.reps.map((r) => r.name).join(" & ");
                const institutions = [...new Set(u.reps.map((r) => (r.institution || "").trim()).filter(Boolean))].join(" · ");
                return (
                  <section key={`team-${u.name}`} className="space-y-2">
                    <div className="rounded-2xl bg-blush px-4 py-2">
                      <p className="flex items-center gap-1.5 font-bold text-roseDark"><Users className="h-4 w-4 shrink-0" strokeWidth={1.75} /> {title}</p>
                      <p className="text-xs text-ink/60">{institutions ? `${institutions} · ` : ""}צוות {u.name}</p>
                    </div>
                    {renderCards(teamCands, `team-${u.name}`)}
                  </section>
                );
              });
            })()}

            {/* מועמדים ללא שיוך נציג (בתצוגת קודמים או בחיפוש) */}
            {(candView === "previous" || term) && unassigned.length > 0 && (
              <section className="space-y-3">
                <div className="rounded-2xl bg-sand px-4 py-2">
                  <p className="font-bold text-ink">ללא שיוך נציג</p>
                </div>
                <div className="flex snap-x gap-3 overflow-x-auto overscroll-x-contain pb-2">
                  {unassigned.map((c) => (
                    <div key={c.id} className="w-64 shrink-0 snap-start">
                    <CandidateCard
                      candidate={c}
                      openQuestions={data.openQuestions}
                      reps={data.reps}
                      canEdit={isAdmin}
                      canSeeSensitive={isAdmin}
                      currentRepId={user.repId || "admin"}
                      isAdmin={isAdmin}
                      locked={lockedFor(c)}
                      onUpdate={updateCandidate}
                      onDelete={isAdmin ? deleteCandidate : undefined}
                    />
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {tab === "follow" && <MyCandidatesPanel data={data} user={user} />}
        {tab === "matches" && <MatchesPanel data={data} user={user} readOnly={myReadOnly} />}
        {tab === "tasks" && <TasksPanel data={data} user={user} readOnly={myReadOnly} />}
        {/* מרכז דיווחי שגרירים — מסך משנה של "ניהול" (נפתח מהכרטיס שבראש לשונית הניהול) */}
        {tab === "reports" && isAdmin && <ReportsCenter data={data} onBack={() => setTab("manage")} />}

        {tab === "manage" && isAdmin && (
          <div className="space-y-3">
            {/* כניסה בלחיצה אחת למרכז הדיווחים */}
            <button type="button" onClick={() => setTab("reports")}
              className="flex w-full items-center gap-3 rounded-3xl p-4 text-right shadow-[0_18px_40px_-20px_rgba(60,15,25,0.6)] transition active:scale-[0.99]"
              style={{ background: "linear-gradient(150deg,#7d2a3b,#551828)" }}>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#CBB089]/60 bg-[#FBF3E6]/10">
                <MessageCircleHeart className="h-6 w-6 text-[#E6CF9F]" strokeWidth={1.5} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-bold text-[#FBF3E6]">דיווחי שגרירים</span>
                <span className="block text-xs text-[#E6CF9F]">
                  {(data.contactUpdates || []).filter((u) => Date.now() - new Date(u.createdAt).getTime() < 7 * 86400000).length} עדכוני שיחה השבוע · {(data.reflections || []).filter((r) => r.month === monthKey()).length} סיכומים החודש
                </span>
              </span>
              <ChevronLeft className="h-5 w-5 shrink-0 text-[#E6CF9F]" strokeWidth={1.75} />
            </button>
            {/* קליטת נרשמים - מוטמעת בראש לוח הבקרה (מנהלת בלבד) */}
            <div className="space-y-2 rounded-3xl border-2 border-rose/40 bg-rose/5 p-4">
              <p className="flex items-center gap-2 text-base font-bold text-roseDark">
                <ClipboardCheck className="h-5 w-5" strokeWidth={1.75} /> פניות ממתינות לאישור{pendingCount ? ` (${pendingCount})` : ""}
              </p>
              <p className="text-xs text-ink/60">הרשמות חדשות מהטופס הציבורי — יצירת קשר, שיוך לנציג/ה, פתיחת משימה, סיווג ואישור למאגר.</p>
              <IntakePanel data={data} />
            </div>

            {isSupervisor && (
              <Accordion icon={Crown} title="מנהלות וסיסמאות" summary="בקרה" storageKey="admins">
                <AdminsManager data={data} />
              </Accordion>
            )}
            <Accordion icon={Users} title="ניהול נציגים" summary={`${data.reps.length} נציגים`} storageKey="reps">
              <RepsManager data={data} />
            </Accordion>
            <Accordion icon={Sparkles} title="עמוד השער — לוח החזון" summary={`${(data.visionBoard?.items || []).length} כרטיסים`} storageKey="visionboard">
              <VisionBoardEditor data={data} />
            </Accordion>
            <Accordion icon={Images} title="ניהול המלצות" summary={`${(data.testimonials || []).length} תמונות`} storageKey="testimonials">
              <TestimonialsManager data={data} />
            </Accordion>
            <Accordion icon={HelpCircle} title="שאלות ותשובות (FAQ לשגרירים)" summary={`${(data.faq || []).length} שאלות`} storageKey="faq">
              <FaqManager data={data} />
            </Accordion>
            <Accordion icon={ScanText} title="מחלץ אנשי קשר מדפי קשר" summary="כלי עזר" storageKey="contactextractor">
              <ContactExtractor />
            </Accordion>
            <Accordion icon={MessageCircleHeart} title="עדכוני שגרירים אחרי שיחה" summary={`${(data.contactUpdates || []).filter((u) => Date.now() - new Date(u.createdAt).getTime() < 7 * 86400000).length} השבוע`} storageKey="contactupdates">
              <ContactUpdatesViewer data={data} />
            </Accordion>
            <Accordion icon={NotebookPen} title="סיכומים חודשיים של השגרירים" summary={`${(data.reflections || []).length} סיכומים`} storageKey="reflections">
              <ReflectionsViewer data={data} />
            </Accordion>
            <Accordion icon={NotebookPen} title='טופס "איך עבר החודש?" — עריכת שאלות' summary={`${(data.reflectionForm?.questions || []).length} שאלות`} storageKey="reflectionform">
              <ReflectionFormEditor data={data} />
            </Accordion>
            <Accordion icon={BarChart3} title="מעורבות צוות" summary="השבוע" storageKey="engagement">
              <EngagementPanel data={data} />
            </Accordion>
            <Accordion icon={Download} title="ייבוא מרוכז" storageKey="import">
              <div className="card space-y-2">
                <p className="text-xs text-ink/60">ייבוא מועמדים מגיליון Google Sheets (מפורסם לצפייה) עם מיפוי עמודות וזיהוי כפילויות.</p>
                <SheetImport data={data} />
              </div>
            </Accordion>
            <Accordion icon={CalendarHeart} title="אירועים" summary={`${(data.events || []).length} מפורסמים`} storageKey="events">
              <EventsEditor data={data} />
            </Accordion>
            <Accordion icon={PartyPopper} title="פופ-אפ מזל טוב" summary={data.mazalTov?.enabled ? "מופעל" : "כבוי"} storageKey="mazaltov">
              <MazalTovEditor data={data} />
            </Accordion>
            <Accordion icon={Megaphone} title="חלונית הודעות וטיפים" summary={`${(data.popup?.tips || []).filter((t) => t && t.trim()).length} טיפים`} storageKey="popup">
              <PopupEditor data={data} />
            </Accordion>
            <Accordion icon={FileText} title="הקדמה ושאלות השאלון" summary={`${(data.openQuestions || []).length} שאלות`} storageKey="questions">
              <QuestionsEditor data={data} />
            </Accordion>
            <Accordion icon={ScrollText} title="יומן פעילות" storageKey="logs">
              <LogViewer data={data} />
            </Accordion>
          </div>
        )}
      </main>

      {addingCand && (
        <Modal title="הוספת מועמד" onClose={() => setAddingCand(false)}>
          <CandidateEditor
            openQuestions={data.openQuestions}
            reps={data.reps}
            isAdmin={isAdmin}
            onSave={handleAdd}
            onCancel={() => setAddingCand(false)}
          />
        </Modal>
      )}

      {/* סיור מודרך - כפתור עזרה צף; קופץ אוטומטית לנציגים בכניסה הראשונה בלבד (לא למנהלת/צופה) */}
      {!isViewer && <GuidedTour role={user.role} onBeforeStart={() => setTab("candidates")} />}

      {/* ניווט קבוע בתחתית העמוד - קטגוריות הפעולה */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-sand bg-cream/[0.97] pb-[env(safe-area-inset-bottom)]">
        {(() => {
          // "התאמות" — הכפתור המרכזי והבולט: עגול, חוצה את הגבול העליון של הסרגל.
          // שאר הלשוניות מתחלקות שווה לשני צדדיו (מימין המועמדים, כמו קודם).
          const center = tabs.find((t) => t.id === "matches");
          const others = tabs.filter((t) => t.id !== "matches");
          const half = Math.ceil(others.length / 2);
          const tabBtn = (t) => (
            <button
              key={t.id}
              data-tour={`nav-${t.id}`}
              onClick={() => setTab(t.id)}
              className={`relative flex flex-1 flex-col items-center gap-1 py-3 text-xs font-medium transition ${tab === t.id || (t.id === "manage" && tab === "reports") ? "text-rose" : "text-ink/50"}`}
            >
              <span className="relative">
                <t.icon className="h-6 w-6" strokeWidth={1.75} />
                {t.badge > 0 && (
                  <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose px-1 text-[10px] font-bold text-white">{t.badge}</span>
                )}
              </span>
              <span className="leading-tight">{t.label}</span>
            </button>
          );
          if (!center) {
            return <div className="mx-auto flex max-w-3xl items-stretch justify-around">{tabs.map(tabBtn)}</div>;
          }
          const on = tab === "matches";
          return (
            <div className="mx-auto flex max-w-3xl items-stretch">
              <div className="flex flex-1">{others.slice(0, half).map(tabBtn)}</div>
              <button
                data-tour="nav-matches"
                onClick={() => setTab("matches")}
                aria-label="התאמות"
                className="relative flex w-20 shrink-0 flex-col items-center justify-end pb-3"
              >
                <span
                  className={`absolute -top-5 left-1/2 flex h-[52px] w-[52px] -translate-x-1/2 items-center justify-center rounded-full ring-4 transition active:scale-95 ${on ? "ring-[#E6CF9F]" : "ring-cream"} shadow-[0_10px_20px_-8px_rgba(85,24,40,0.65),0_3px_8px_rgba(85,24,40,0.2)]`}
                  style={{ background: "linear-gradient(155deg,#8a3344,#551828)" }}
                >
                  <center.icon className="h-6 w-6 text-[#FBF3E6]" strokeWidth={1.7} />
                </span>
                <span className={`text-xs font-bold ${on ? "text-rose" : "text-[#7a2e3b]"}`}>{center.label}</span>
              </button>
              <div className="flex flex-1">{others.slice(half).map(tabBtn)}</div>
            </div>
          );
        })()}
      </nav>
    </div>
  );
}

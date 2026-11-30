"use client";

// חלומות ותוכן - הרצאות, ריטריטים וכנסים. אזור ניהול בלבד.
//
// הנתונים נשמרים באוסף נפרד ב-Firestore: visionIdeas. האוסף לא קשור למועמדים,
// להצעות או לשום אוסף קיים, ושום קוד קיים לא קורא או כותב אליו.
//
// מנגנון הגנה: אם השרת מסרב (כלל הגישה עוד לא פורסם ב-Firebase) או לא עונה,
// הרעיונות נשמרים במכשיר (localStorage) והמסך אומר זאת. כלום לא נשבר, ואחרי
// פרסום הכלל אפשר להעביר את מה שנשמר במכשיר לענן בלחיצה.

import { useEffect, useRef, useState } from "react";
import { collection, doc, onSnapshot, setDoc, deleteDoc, serverTimestamp } from "firebase/firestore";
import { crmDb } from "@/lib/crm/firebaseClient";

export const VISION_COLLECTION = "visionIdeas";
const LOCAL_KEY = "visionIdeas:v1";

export const AUDIENCES = ["מועמדים", "שגרירים", "משולב"];
export const FORMATS = ["חלום / חזון כללי", "הרצאה", "ריטריט", "כנס / מפגש"];
export const STATUSES = ["רעיון ראשוני", "בפיתוח ומחשבה", "מוכן להפקה"];

const readLocal = () => {
  try {
    const v = JSON.parse(window.localStorage.getItem(LOCAL_KEY) || "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
};
const writeLocal = (map) => {
  try {
    window.localStorage.setItem(LOCAL_KEY, JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
};

const newId = () => `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

// רעיון תקין לתצוגה, גם אם חסרים בו שדות (מסמך ישן או חלקי)
export function normalizeIdea(id, d) {
  return {
    id,
    title: String(d?.title || ""),
    audience: AUDIENCES.includes(d?.audience) ? d.audience : AUDIENCES[2],
    format: FORMATS.includes(d?.format) ? d.format : FORMATS[0],
    status: STATUSES.includes(d?.status) ? d.status : STATUSES[0],
    essence: String(d?.essence || ""),
    points: String(d?.points || ""),
    steps: Array.isArray(d?.steps) ? d.steps.filter((s) => s && typeof s.text === "string") : [],
    createdAtMs: Number(d?.createdAtMs) || 0,
    updatedAtMs: Number(d?.updatedAtMs) || Number(d?.createdAtMs) || 0,
  };
}

// mode: "loading" | "cloud" (מסונכרן) | "local" (במכשיר בלבד)
export function useVisionIdeas(enabled = true) {
  const [ideas, setIdeas] = useState([]);
  const [mode, setMode] = useState("loading");
  const modeRef = useRef("loading");

  const fromLocal = () => {
    const map = readLocal();
    setIdeas(Object.entries(map).map(([id, d]) => normalizeIdea(id, d)));
  };

  useEffect(() => {
    if (!enabled) return undefined;
    let unsub = () => {};
    const goLocal = () => {
      modeRef.current = "local";
      setMode("local");
      fromLocal();
    };
    try {
      unsub = onSnapshot(
        collection(crmDb, VISION_COLLECTION),
        (snap) => {
          // תשובה מהזיכרון המקומי של Firestore עוד אינה אישור שהשרת זמין
          if (snap.metadata.fromCache && modeRef.current !== "cloud") return;
          const list = [];
          snap.forEach((d) => list.push(normalizeIdea(d.id, d.data())));
          modeRef.current = "cloud";
          setMode("cloud");
          setIdeas(list);
        },
        goLocal
      );
    } catch {
      goLocal();
    }
    // השרת לא ענה תוך 15 שניות - עובדים מהמכשיר בינתיים
    const timer = setTimeout(() => {
      if (modeRef.current === "loading") goLocal();
    }, 15_000);
    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, [enabled]);

  // שמירה (מיזוג) של רעיון. מחזיר true/false - לחיווי "נשמר".
  // אם השרת לא מאשר תוך 10 שניות (קליטה חלשה) - נשמר גם במכשיר, כדי שכלום
  // לא ילך לאיבוד והכפתור לא ייתקע.
  const save = async (id, partial) => {
    const data = { ...partial, updatedAtMs: Date.now() };
    if (modeRef.current === "cloud") {
      try {
        await Promise.race([
          setDoc(doc(crmDb, VISION_COLLECTION, id), { ...data, updatedAt: serverTimestamp() }, { merge: true }),
          new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 10_000)),
        ]);
        return true;
      } catch {
        modeRef.current = "local";
        setMode("local");
      }
    }
    const map = readLocal();
    map[id] = { ...(map[id] || {}), ...data };
    const ok = writeLocal(map);
    fromLocal();
    return ok;
  };

  const add = async ({ title, audience, format }) => {
    const id = newId();
    const now = Date.now();
    const ok = await save(id, { title: title.trim(), audience, format, status: STATUSES[0], essence: "", points: "", steps: [], createdAtMs: now });
    return ok ? id : null;
  };

  const remove = async (id) => {
    if (modeRef.current === "cloud") {
      try {
        await deleteDoc(doc(crmDb, VISION_COLLECTION, id));
        return true;
      } catch {
        return false;
      }
    }
    const map = readLocal();
    delete map[id];
    const ok = writeLocal(map);
    fromLocal();
    return ok;
  };

  // העברת מה שנשמר במכשיר לענן, אחרי שהכלל פורסם
  const localCount = typeof window === "undefined" ? 0 : Object.keys(readLocal()).length;
  const migrateLocal = async () => {
    if (modeRef.current !== "cloud") return 0;
    let n = 0;
    for (const [id, d] of Object.entries(readLocal())) {
      try {
        await setDoc(doc(crmDb, VISION_COLLECTION, id), { ...d, updatedAt: serverTimestamp() }, { merge: true });
        n += 1;
      } catch {
        return n;
      }
    }
    try {
      window.localStorage.removeItem(LOCAL_KEY);
    } catch {
      /* לא קריטי */
    }
    return n;
  };

  return { ideas, mode, save, add, remove, localCount, migrateLocal };
}

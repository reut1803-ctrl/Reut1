"use client";

import { useEffect, useState } from "react";
import { useTripCtx } from "@/lib/tripContext";

// מי שיש לו הרשאת צפייה בלבד רואה שורה קבועה, והודעה קופצת כשהוא מנסה לשנות משהו
export default function ViewOnlyNotice() {
  const { canEdit } = useTripCtx();
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const on = () => { setFlash(true); clearTimeout(t); t = setTimeout(() => setFlash(false), 2600); };
    window.addEventListener("ct-view-only", on);
    return () => { window.removeEventListener("ct-view-only", on); clearTimeout(t); };
  }, []);
  if (canEdit) return null;
  return (
    <>
      <div className="viewonly-bar" role="note">מצב צפייה: אפשר לראות את כל הטיול, בלי לשנות.</div>
      {flash && <div className="toast glass" role="alert"><div className="toast-body"><strong>צפייה בלבד</strong><span>אין לך הרשאה לשנות. אפשר לבקש מבעלת הטיול.</span></div></div>}
    </>
  );
}

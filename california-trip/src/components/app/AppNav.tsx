"use client";

import Link from "next/link";
import OrigamiPlane from "../home/OrigamiPlane";
import SaveStatus from "./SaveStatus";
import { useAuth } from "@/lib/auth";
import { useTripCtx } from "@/lib/tripContext";

export default function AppNav({ night, onNightOff }: { night?: boolean; onNightOff?: () => void }) {
  const { signOut, demo } = useAuth();
  const { trip } = useTripCtx();
  const names = trip.members.map((m) => m.name).filter(Boolean);
  return (
    <header className="nav">
      <div className="nav-inner">
        <Link className="nav-brand" href="/">
          <OrigamiPlane tone="yellow" className="nav-plane" />
          קליפורניה שלנו
        </Link>
        <div className="nav-side">
          <SaveStatus />
          {night && <button type="button" className="nav-night" onClick={onNightOff} aria-label="כיבוי מצב חיסכון סוללה">☾ כיבוי</button>}
          {demo && !night && <span className="nav-demo">מצב תצוגה</span>}
          <Link className="nav-faces" href="/people" aria-label={`המטיילים וההרשאות: ${names.join(", ")}`} title="המטיילים וההרשאות">
            {trip.members.slice(0, 3).map((m) => (
              <span key={m.uid} className="nav-face" style={m.avatarUrl ? { backgroundImage: `url("${m.avatarUrl}")` } : undefined}>
                {!m.avatarUrl && m.name.slice(0, 1)}
              </span>
            ))}
            <span className="nav-face nav-face--add" aria-hidden="true">+</span>
          </Link>
          <button type="button" className="nav-link" onClick={signOut}>יציאה</button>
        </div>
      </div>
    </header>
  );
}

"use client";

import AppShell from "@/components/app/AppShell";
import PeopleView from "@/components/views/PeopleView";

export default function Page() {
  return (
    <AppShell eyebrow="ניהול" title="המטיילים וההרשאות">
      <PeopleView />
    </AppShell>
  );
}

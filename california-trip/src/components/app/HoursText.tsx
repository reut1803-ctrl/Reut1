// שורת שעות פתיחה בעברית, כשהשעות עצמן נשארות משמאל לימין (כדי ש-11:00–21:00 לא יתהפך)
export default function HoursText({ text }: { text: string }) {
  const parts = text.split(/(\d{1,2}:\d{2}\s*[–-]\s*\d{1,2}:\d{2}(?:\+)?)/g);
  return <>{parts.map((p, i) => (i % 2 === 1 ? <bdi key={i} dir="ltr">{p}</bdi> : <span key={i}>{p}</span>))}</>;
}

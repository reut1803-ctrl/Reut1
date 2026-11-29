import { englishName } from "@/lib/names";

/** שורה עדינה עם השם הרשמי באנגלית, מתחת לשם בעברית */
export default function EnName({ en, place, className = "" }: {
  en?: string | null;
  place?: { name?: string | null; nameEn?: string | null; lat?: number | null; lng?: number | null; address?: string | null };
  className?: string;
}) {
  const text = en ?? (place ? englishName(place) : null);
  if (!text) return null;
  return <span className={`en-name ${className}`} dir="ltr" lang="en" translate="no">{text}</span>;
}

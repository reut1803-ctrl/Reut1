// העוזרת דרך Gemini של גוגל (שכבה חינמית). רץ רק בשרת — המפתח GEMINI_API_KEY לא מגיע לטלפון.
// עמיד לשינויים אצל גוגל: אם שם המודל השתנה — בוחרים לבד מודל Flash זמין מהרשימה של החשבון,
// ואם החיפוש בגוגל לא זמין בשכבה החינמית — עונים בלי חיפוש.

const BASE = "https://generativelanguage.googleapis.com/v1beta";
const PREFERRED = ["gemini-flash-latest", "gemini-flash-lite-latest"];

export type GeminiTurn = { role: "user" | "assistant"; text: string };
export type GeminiError = "key" | "busy" | "other";

type Fetch = typeof fetch;
let cachedModel: { name: string; at: number } | null = null;
let searchOffUntil = 0; // אם החיפוש בגוגל לא זמין — לא מנסים אותו שוב לשעה

/** בוחר מודל Flash זמין מהחשבון (למקרה ששמות המודלים אצל גוגל השתנו) */
async function discoverModel(key: string, f: Fetch): Promise<string | null> {
  const r = await f(`${BASE}/models?pageSize=200`, { headers: { "x-goog-api-key": key }, cache: "no-store" });
  if (!r.ok) return null;
  const d = (await r.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
  const names = (d.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
    .map((m) => m.name.replace(/^models\//, ""))
    .filter((n) => /flash/.test(n) && !/image|tts|audio|live|embed|thinking|exp/.test(n));
  const ver = (n: string) => Number(n.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] ?? 0);
  // קודם יציבים (בלי preview), ואז הגרסה החדשה ביותר; Flash לפני Flash-Lite
  names.sort((a, b) => Number(/preview/.test(a)) - Number(/preview/.test(b)) || ver(b) - ver(a) || Number(/lite/.test(a)) - Number(/lite/.test(b)));
  return names[0] ?? null;
}

function errorOf(status: number, body: string): GeminiError {
  if (status === 400 && /API_KEY_INVALID|API key not valid/i.test(body)) return "key";
  if (status === 401 || status === 403) return "key";
  if (status === 429 || status === 503) return "busy";
  return "other";
}

/**
 * מזרים תשובה. onText נקרא עם כל חתיכת טקסט; onSearch כשגוגל מחפש ברשת.
 * מחזיר null בהצלחה, או קוד שגיאה.
 */
export async function geminiStream(opts: {
  key: string; system: string; history: GeminiTurn[]; prompt: string;
  onText: (t: string) => void; onSearch?: () => void; fetchImpl?: Fetch;
}): Promise<GeminiError | null> {
  const f = opts.fetchImpl ?? fetch;
  const contents = [
    ...opts.history.map((t) => ({ role: t.role === "assistant" ? "model" : "user", parts: [{ text: t.text }] })),
    { role: "user", parts: [{ text: opts.prompt }] },
  ];

  const cached = cachedModel && Date.now() - cachedModel.at < 6 * 3600_000 ? cachedModel.name : null;
  const models = cached ? [cached, ...PREFERRED.filter((m) => m !== cached)] : [...PREFERRED];
  let discovered = false;
  let withSearch = Date.now() > searchOffUntil;

  for (let attempt = 0; attempt < 5; attempt++) {
    const model = models[0];
    if (!model) return "other";
    const body = {
      systemInstruction: { parts: [{ text: opts.system }] },
      contents,
      ...(withSearch ? { tools: [{ google_search: {} }] } : {}),
      generationConfig: { maxOutputTokens: 2048, temperature: 0.6 },
    };
    const res = await f(`${BASE}/models/${model}:streamGenerateContent?alt=sse`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": opts.key },
      body: JSON.stringify(body),
      cache: "no-store",
    });

    if (!res.ok || !res.body) {
      const txt = await res.text().catch(() => "");
      // המודל לא קיים / לא זמין לחשבון → מחפשים מודל אחר
      if (res.status === 404 || (res.status === 400 && /model/i.test(txt) && !/API_KEY/i.test(txt))) {
        models.shift();
        cachedModel = null;
        if (!models.length && !discovered) {
          discovered = true;
          const m = await discoverModel(opts.key, f).catch(() => null);
          if (m) models.push(m);
        }
        continue;
      }
      // חיפוש בגוגל לא זמין / נגמרה מכסת החיפוש → מנסים שוב בלי חיפוש
      if (withSearch && (res.status === 429 || (res.status === 400 && /search|grounding|tool/i.test(txt)))) {
        withSearch = false;
        searchOffUntil = Date.now() + 3600_000;
        continue;
      }
      return errorOf(res.status, txt);
    }

    cachedModel = { name: model, at: Date.now() };
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    let searched = false;
    let wrote = false;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line.startsWith("data:")) continue;
        try {
          const d = JSON.parse(line.slice(5)) as {
            candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; groundingMetadata?: unknown; finishReason?: string }[];
            error?: { code?: number; message?: string };
          };
          if (d.error) return errorOf(d.error.code ?? 500, d.error.message ?? "");
          const c = d.candidates?.[0];
          if (c?.groundingMetadata && !searched) { searched = true; opts.onSearch?.(); }
          for (const p of c?.content?.parts ?? []) {
            if (p.text && !p.thought) { opts.onText(p.text); wrote = true; }
          }
          if (c?.finishReason === "SAFETY" && !wrote) { opts.onText("על השאלה הזאת אני לא יכולה לעזור. אפשר לנסח אחרת?"); wrote = true; }
        } catch { /* שורה חלקית — מתעלמים */ }
      }
    }
    if (!wrote) opts.onText("לא קיבלתי תשובה הפעם. נסו לשאול שוב.");
    return null;
  }
  return "other";
}

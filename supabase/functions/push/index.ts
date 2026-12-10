// Treues Stück: Mitteilungen (Web Push).
// Aktionen: key, subscribe, unsubscribe, test, rest (alle nur angemeldet) und cron (alle 15 Minuten vom Zeitplan).
// Der geheime Push-Schlüssel wird beim ersten Aufruf hier erzeugt und liegt nur in der Tabelle push_config.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

const SB_URL = Deno.env.get("SUPABASE_URL") ?? "https://kxsukevninvpyvkynxmy.supabase.co";
const SB_PUBLIC_KEY = "sb_publishable_qSY_N_ar6cGW2_TIF1NkPA_zT8UpGNJ"; // öffentlicher Schlüssel
const APP_URL = "https://pinkpatrik067.github.io/treues_st-ck/";
// Uhrzeiten in Ortszeit des Nutzers, als Minuten seit Mitternacht. Der Zeitplan ruft alle 15 Minuten auf.
const ESSEN_ZEIT = 20 * 60, KI_ZEIT = 17 * 60 + 45;
const faellig = (jetzt: number, ziel: number) => jetzt >= ziel && jetzt < ziel + 60; // eine Stunde Spielraum, falls ein Aufruf ausfällt
const STANDARD_ZIELE = { kcal: 3000, p: 130 };

function serviceKey(): string {
  try { const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}"); if (k.default) return k.default; } catch (_e) { /* altes Format */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}
const db = createClient(SB_URL, serviceKey() || SB_PUBLIC_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { ...cors, "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const num = (v: unknown) => { const x = parseFloat(String(v ?? "").replace(",", ".")); return isFinite(x) ? x : 0; };

// ---------- Push-Schlüssel und Versand ----------
async function vapid(): Promise<{ public_key: string; private_key: string }> {
  const got = await db.from("push_config").select("public_key,private_key").eq("id", 1).maybeSingle();
  if (got.data) return got.data;
  const k = webpush.generateVAPIDKeys();
  await db.from("push_config").insert({ id: 1, public_key: k.publicKey, private_key: k.privateKey });
  const again = await db.from("push_config").select("public_key,private_key").eq("id", 1).maybeSingle();
  if (!again.data) throw new Error("push_config nicht lesbar. SQL-Einrichtung ausgeführt? Dienstschlüssel vorhanden: " + (serviceKey() ? "ja" : "nein"));
  return again.data;
}
let lastErrors: string[] = []; // Fehler des letzten Versands, für die Testmitteilung
async function send(userId: string, payload: { title: string; body: string; tag: string; tab: string }): Promise<number> {
  lastErrors = [];
  const v = await vapid();
  const subs = await db.from("push_subs").select("id,endpoint,p256dh,auth").eq("user_id", userId);
  let sent = 0;
  for (const s of subs.data ?? []) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), {
        vapidDetails: { subject: APP_URL, publicKey: v.public_key, privateKey: v.private_key }, TTL: 900, urgency: "high",
      });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.from("push_subs").delete().eq("id", s.id); // Gerät hat die Mitteilungen abgeschaltet
      else console.error("push fehlgeschlagen", code, String(e).slice(0, 200));
      lastErrors.push(`Status ${code ?? "?"}: ${String((e as { body?: string }).body ?? e).slice(0, 160)}`);
    }
  }
  return sent;
}

// ---------- Daten des Nutzers ----------
type Meal = { date: string; text?: string; kcal?: unknown; p?: unknown; c?: unknown; f?: unknown };
type Core = { workouts?: { name: string; start: number; dur: number; ex: { n: string; sets: { w?: unknown; r?: unknown; warm?: boolean }[] }[] }[]; activities?: { date: string; sport: string; min: number }[]; goals?: { kcal?: number; p?: number }; coachNote?: string; unit?: string; supps?: Record<string, string[]> };
async function load(userId: string): Promise<{ core: Core; meals: Meal[] }> {
  const r = await db.from("app_state").select("core,meals").eq("user_id", userId).maybeSingle();
  return { core: (r.data?.core ?? {}) as Core, meals: (r.data?.meals ?? []) as Meal[] };
}
function localNow(tz: string): { day: string; hour: number; min: number } {
  let parts: Intl.DateTimeFormatPart[];
  try { parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()); }
  catch (_e) { return localNow("America/New_York"); }
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const hour = Number(g("hour")) % 24;
  return { day: `${g("year")}-${g("month")}-${g("day")}`, hour, min: hour * 60 + Number(g("minute")) };
}
const dayOf = (ms: number, tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
const volume = (w: { ex: { sets: { w?: unknown; r?: unknown; warm?: boolean }[] }[] }) => w.ex.reduce((a, e) => a + e.sets.reduce((b, s) => b + (s.warm ? 0 : num(s.w) * num(s.r)), 0), 0);

// ---------- Essens-Erinnerung um 20:00 Uhr ----------
function mealMessage(core: Core, meals: Meal[], day: string): { title: string; body: string } | null {
  const goal = { kcal: num(core.goals?.kcal) || STANDARD_ZIELE.kcal, p: num(core.goals?.p) || STANDARD_ZIELE.p };
  const today = meals.filter((m) => m.date === day);
  if (!today.length) return { title: "Essen noch nicht eingetragen", body: "Für heute steht noch nichts in der App. Trag dein Essen nach, dann siehst du, was bis zum Ziel fehlt." };
  const open = today.filter((m) => !num(m.kcal)).length;
  const kcal = today.reduce((a, m) => a + num(m.kcal), 0), p = today.reduce((a, m) => a + num(m.p), 0);
  if (open === today.length) return { title: "Nährwerte fehlen noch", body: "Deine Mahlzeiten von heute haben noch keine Werte. Lass sie in der App von der KI schätzen." };
  const share = Math.min(kcal / goal.kcal, p / goal.p);
  if (share >= 0.9) return null; // Ziel praktisch erreicht: keine Erinnerung
  const missK = Math.max(0, Math.round((goal.kcal - kcal) / 50) * 50), missP = Math.max(0, Math.round(goal.p - p));
  const miss = [missK > 0 ? `${missK} kcal` : "", missP > 0 ? `${missP} g Eiweiß` : ""].filter(Boolean).join(" und ");
  const tail = open ? ` ${open} Mahlzeit${open > 1 ? "en sind" : " ist"} noch ohne Werte.` : "";
  if (share < 0.5) return { title: "Dringend: Du hast heute deutlich zu wenig gegessen", body: `Dir fehlen noch ${miss}. Iss heute Abend noch eine richtige Mahlzeit mit viel Eiweiß.${tail}` };
  if (share < 0.75) return { title: "Wichtig: Da fehlt heute noch etwas", body: `Dir fehlen noch ${miss}. Eine kleine Mahlzeit oder ein großer Snack mit Eiweiß schließt die Lücke.${tail}` };
  return { title: "Fast geschafft", body: `Dir fehlen noch ${miss}. Ein Snack reicht, zum Beispiel Quark, Eier oder ein Shake.${tail}` };
}

// ---------- KI-Überblick um 17:45 Uhr ----------
async function kiMessage(userId: string, core: Core, meals: Meal[], day: string, tz: string): Promise<{ title: string; body: string }> {
  const weekAgo = Date.now() - 7 * 864e5, U = core.unit || "lbs";
  const ws = (core.workouts ?? []).filter((w) => w.start >= weekAgo).sort((a, b) => a.start - b.start);
  const as = (core.activities ?? []).filter((a) => new Date(a.date + "T12:00:00Z").getTime() >= weekAgo - 864e5);
  const today = meals.filter((m) => m.date === day);
  const kcal = Math.round(today.reduce((a, m) => a + num(m.kcal), 0)), p = Math.round(today.reduce((a, m) => a + num(m.p), 0));
  const plain = `Letzte 7 Tage: ${ws.length} Training${ws.length === 1 ? "" : "s"}, ${Math.round(ws.reduce((a, w) => a + volume(w), 0)).toLocaleString("de-DE")} ${U} bewegt, ${Math.round(as.reduce((a, x) => a + num(x.min), 0))} Min. anderer Sport. Heute bisher ${kcal} kcal und ${p} g Eiweiß.`;
  try {
    const key = Deno.env.get("ANTHROPIC_API_KEY");
    const allowed = (Deno.env.get("KI_EMAIL") ?? "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
    const u = await db.auth.admin.getUserById(userId);
    if (!key || !allowed.includes(String(u.data.user?.email ?? "").toLowerCase())) return { title: "Dein Tagesüberblick", body: plain };
    const goal = { kcal: num(core.goals?.kcal) || STANDARD_ZIELE.kcal, p: num(core.goals?.p) || STANDARD_ZIELE.p };
    const lines = [
      `Heute ist ${day}. Tagesziele: ${goal.kcal} kcal, ${goal.p} g Eiweiß. Gewichte in ${U}.`,
      "TRAININGS der letzten 7 Tage:", ...ws.map((w) => `${dayOf(w.start, tz)} ${w.name}, ${Math.round(w.dur / 60)} Min, ${Math.round(volume(w))} ${U}: ${w.ex.map((e) => e.n + " " + e.sets.map((s) => (num(s.w) ? s.w + "x" : "") + (s.r ?? 0)).join("/")).join("; ")}`),
      "ANDERE AKTIVITÄTEN:", ...as.map((a) => `${a.date} ${a.sport} ${a.min} Min`),
      `ESSEN heute: ${kcal} kcal, ${p} g Eiweiß. ${today.map((m) => m.text ?? "").join(" | ")}`,
      core.coachNote ? `NOTIZ DES NUTZERS (unbedingt beachten, bei Verletzung keine Belastung des betroffenen Bereichs vorschlagen und nichts diagnostizieren): ${String(core.coachNote).slice(0, 500)}` : "",
    ];
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: "claude-sonnet-5-5", max_tokens: 2000, messages: [{ role: "user", content: "Du bist der Trainings-Assistent der App Treues Stück. Schreibe eine Handy-Mitteilung auf Deutsch: höchstens zwei Sätze, zusammen höchstens 170 Zeichen, reiner Text. Nenne das Wichtigste aus Training und Essen und einen konkreten nächsten Schritt für heute. Kein Druck, keine Diät-Tipps.\n\nDATEN:\n" + lines.join("\n") }] }),
    });
    const d = await r.json();
    const text = (d.content ?? []).filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("").trim();
    return { title: "Dein Tagesüberblick", body: r.ok && text ? text.slice(0, 240) : plain };
  } catch (_e) { return { title: "Dein Tagesüberblick", body: plain }; }
}

// Jede Art von Mitteilung höchstens einmal pro Nutzer und Tag.
async function once(userId: string, kind: string, day: string, run: () => Promise<void>) {
  const ins = await db.from("push_log").insert({ user_id: userId, kind, day });
  if (!ins.error) await run();
}
async function cron() {
  const subs = await db.from("push_subs").select("user_id,tz");
  const users = new Map<string, string>();
  for (const s of subs.data ?? []) users.set(s.user_id, s.tz || "America/New_York");
  for (const [userId, tz] of users) {
    const now = localNow(tz);
    if (faellig(now.min, ESSEN_ZEIT)) await once(userId, "essen", now.day, async () => { const d = await load(userId), m = mealMessage(d.core, d.meals, now.day); if (m) await send(userId, { ...m, tag: "essen", tab: "essen" }); });
    if (faellig(now.min, KI_ZEIT)) await once(userId, "ki", now.day, async () => { const d = await load(userId), m = await kiMessage(userId, d.core, d.meals, now.day, tz); await send(userId, { ...m, tag: "ki", tab: "ki" }); });
  }
  return users.size;
}

// ---------- Pausentimer: wartet bis zum Ende der Pause und schickt dann die Mitteilung ----------
async function restJob(userId: string, end: number, text: string, authHeader: string) {
  const wait = end - Date.now();
  await sleep(Math.max(0, Math.min(wait, 120000)));
  const row = await db.from("push_rest").select("end_ts").eq("user_id", userId).maybeSingle();
  if (!row.data || Number(row.data.end_ts) !== end) return; // Pause wurde geändert oder beendet
  if (Date.now() >= end - 1500) { await send(userId, { title: "Pause vorbei", body: text || "Weiter mit dem nächsten Satz.", tag: "pause", tab: "training" }); return; }
  // Sehr lange Pause: mit einem neuen Aufruf weiterwarten
  await fetch(SB_URL + "/functions/v1/push", { method: "POST", headers: { Authorization: authHeader, apikey: SB_PUBLIC_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ action: "rest", end, text, weiter: true }) }).catch(() => {});
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const action = String(body.action ?? "");
    if (action === "cron") return json({ ok: true, users: await cron() });

    const authHeader = req.headers.get("Authorization") ?? "";
    const who = await fetch(SB_URL + "/auth/v1/user", { headers: { Authorization: authHeader, apikey: SB_PUBLIC_KEY } });
    if (!who.ok) return json({ error: "not_signed_in" });
    const user = await who.json();

    if (action === "key") return json({ key: (await vapid()).public_key });
    if (action === "subscribe") {
      const s = body.sub ?? {};
      if (!s.endpoint || !s.keys?.p256dh || !s.keys?.auth) return json({ error: "bad_subscription" });
      const up = await db.from("push_subs").upsert({ user_id: user.id, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth, tz: String(body.tz ?? "") }, { onConflict: "endpoint" });
      if (up.error) return json({ error: "failed", detail: up.error.message });
      return json({ ok: true });
    }
    if (action === "unsubscribe") { await db.from("push_subs").delete().eq("user_id", user.id).eq("endpoint", String(body.endpoint ?? "")); return json({ ok: true }); }
    if (action === "test") { const sent = await send(user.id, { title: "Treues Stück", body: "Mitteilungen funktionieren.", tag: "test", tab: "profil" }); return json({ ok: true, sent, fehler: lastErrors }); }
    if (action === "rest") {
      const end = Number(body.end) || 0;
      if (!body.weiter) await db.from("push_rest").upsert({ user_id: user.id, end_ts: end });
      if (end > Date.now()) {
        const job = restJob(user.id, end, String(body.text ?? "").slice(0, 120), authHeader);
        if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(job); else await job;
      }
      return json({ ok: true });
    }
    return json({ error: "unknown_action" });
  } catch (e) {
    return json({ error: "failed", detail: String(e).slice(0, 200) });
  }
});

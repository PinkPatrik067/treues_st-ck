// Treues Stück: Zwischenstation für die KI.
// Die App schickt ihre Frage hierher, diese Funktion fragt Claude und gibt die Antwort zurück.
// Der geheime Schlüssel liegt nur in den Supabase-Secrets und nie in der App.
//
// Nötige Secrets (Supabase > Edge Functions > Secrets):
//   ANTHROPIC_API_KEY  der Schlüssel aus der Claude Console
//   KI_EMAIL           die E-Mail, mit der du dich in der App anmeldest (mehrere mit Komma trennen)

const SB_URL = Deno.env.get("SUPABASE_URL") ?? "https://kxsukevninvpyvkynxmy.supabase.co";
const SB_PUBLIC_KEY = "sb_publishable_qSY_N_ar6cGW2_TIF1NkPA_zT8UpGNJ"; // öffentlicher Schlüssel
const MODELS: Record<string, string> = { quick: "claude-haiku-5-5", default: "claude-sonnet-5-5", best: "claude-opus-5-5" };

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
// Immer Status 200: Fehler stehen im Feld "error". Fehlercodes wie 502 ersetzt die Infrastruktur vor Supabase
// durch eigene Seiten ohne CORS-Kopfzeilen, und die App sieht dann nur "Anfrage fehlgeschlagen".
const json = (body: unknown, _status = 200) =>
  new Response(JSON.stringify(body), { status: 200, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    // 1. Wer fragt? Nur angemeldete Nutzer, deren E-Mail freigegeben ist.
    const who = await fetch(SB_URL + "/auth/v1/user", {
      headers: { Authorization: req.headers.get("Authorization") ?? "", apikey: SB_PUBLIC_KEY },
    });
    if (!who.ok) return json({ error: "not_signed_in" }, 401);
    const user = await who.json();
    const allowed = (Deno.env.get("KI_EMAIL") ?? "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
    if (!allowed.length) return json({ error: "no_email_set" }, 500);
    if (!allowed.includes(String(user.email ?? "").toLowerCase())) return json({ error: "not_allowed" }, 403);

    const key = Deno.env.get("ANTHROPIC_API_KEY");
    if (!key) return json({ error: "no_key" }, 500);

    // 2. Anfrage begrenzen, damit nichts aus dem Ruder läuft.
    const body = await req.json();
    const messages = Array.isArray(body.messages) ? body.messages : [];
    if (!messages.length) return json({ error: "empty" }, 400);
    if (messages.length > 60) return json({ error: "too_long" }, 400);
    const model = MODELS[body.tier] ?? MODELS.default;
    const max_tokens = Math.max(300, Math.min(Number(body.max_tokens) || 1500, 4000));
    // Das schnelle Modell denkt sonst erst nach und verbraucht dabei die erlaubte Antwortlänge.
    const request: Record<string, unknown> = { model, max_tokens, messages };
    if (body.tier === "quick") request.thinking = { type: "disabled" };
    // Für den Coach: Rollenbeschreibung und Werkzeuge, die die App selbst ausführt
    if (typeof body.system === "string" && body.system) request.system = body.system.slice(0, 6000);
    if (Array.isArray(body.tools) && body.tools.length) request.tools = body.tools.slice(0, 12);

    // 3. Claude fragen.
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify(request),
    });
    const d = await r.json();
    if (!r.ok) return json({ error: r.status === 429 ? "rate_limited" : "ai_error", detail: d?.error?.message ?? "" }, 502);
    const text = (d.content ?? []).filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("");
    if (!text && d.stop_reason !== "tool_use") return json({ error: "empty_answer", detail: String(d.stop_reason ?? "") });
    return json({ text, model, content: d.content ?? [], stop_reason: d.stop_reason ?? "" });
  } catch (e) {
    return json({ error: "failed", detail: String(e) }, 500);
  }
});

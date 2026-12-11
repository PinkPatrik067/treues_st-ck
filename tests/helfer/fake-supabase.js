// Ersatz für vendor/supabase.js in den Tests. Spricht nie mit dem echten Supabase.
// Zustand (Sitzung, Konten, gespeicherte Zeile) liegt unter "__fake_sb" im localStorage, damit er ein Neuladen übersteht.
// Die KI wird simuliert: Coach mit Werkzeugaufrufen, Essens-Schätzung als JSON, Überblick als Text.
(function () {
  "use strict";
  const KEY = "__fake_sb";
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const store = (f) => localStorage.setItem(KEY, JSON.stringify(f));
  const log = (window.__sbLog = window.__sbLog || []);
  const kiLog = (window.__kiLog = window.__kiLog || []);

  function simKi(body) {
    kiLog.push(JSON.parse(JSON.stringify(body)));
    const f = load();
    if (f.kiError) return { data: { error: f.kiError, detail: "simuliert" } };
    const msgs = body.messages || [];
    const last = msgs[msgs.length - 1] || {};
    const lastText = typeof last.content === "string" ? last.content : (Array.isArray(last.content) ? last.content.filter((b) => b.type === "text").map((b) => b.text).join("") : "");
    if (Array.isArray(body.tools) && body.tools.length) {
      const rounds = msgs.filter((m) => m.role === "assistant" && Array.isArray(m.content)).length;
      if (rounds === 0) return { data: { text: "", model: "sim", stop_reason: "tool_use", content: [
        { type: "tool_use", id: "t1", name: "uebersicht", input: {} },
        { type: "tool_use", id: "t2", name: "uebung_verlauf", input: { name: "Bankdrücken (Langhantel)" } }] } };
      if (rounds === 1) return { data: { text: "", model: "sim", stop_reason: "tool_use", content: [
        { type: "tool_use", id: "t3", name: "vorschlag_zielgewicht", input: { uebung: "Bankdrücken (Langhantel)", gewicht: 140, wiederholungen: 8, begruendung: "Zuletzt 135 lbs sauber für 10 Wiederholungen." } },
        { type: "tool_use", id: "t4", name: "vorschlag_tagesziele", input: { kcal: 3200, eiweiss_g: 150, begruendung: "Mehr Eiweiß für den Aufbau." } }] } };
      const t = "Simulierter Coach: Bankdrücken steigt gut. Nimm beim nächsten A-Day 140 lbs.";
      return { data: { text: t, model: "sim", stop_reason: "end_turn", content: [{ type: "text", text: t }] } };
    }
    if (/Schätze die Nährwerte/.test(lastText)) {
      const v = { beschreibung: "Simuliert: Hähnchen mit Reis, etwa 450 g", kcal: 650, eiweiss_g: 48, kohlenhydrate_g: 70, fett_g: 15 };
      return { data: { text: "Hier die Schätzung: " + JSON.stringify(v), model: "sim-" + (body.tier || "default") } };
    }
    return { data: { text: "Simulierter Überblick: Ein Training, Essen im Ziel.", model: "sim" } };
  }

  function createClient(url, key) {
    log.push(["createClient", url]);
    const auth = {
      async getSession() { return { data: { session: load().session || null } }; },
      async signInWithPassword({ email, password }) {
        const f = load(); log.push(["signIn", email]);
        if (f.accounts && f.accounts[email] === password) { f.session = { user: { id: f.userId || "nutzer-1", email } }; store(f); return { data: { session: f.session }, error: null }; }
        return { data: { session: null }, error: { message: "Invalid login credentials" } };
      },
      async signUp({ email }) { log.push(["signUp", email]); return { data: { session: null, user: { email } }, error: null }; },
      async signOut() { const f = load(); delete f.session; store(f); log.push(["signOut"]); return { error: null }; }
    };
    function from(table) {
      const filters = {};
      const b = {
        select() { return b; },
        eq(k, v) { filters[k] = v; return b; },
        async maybeSingle() { const f = load(); log.push(["select", table, filters.user_id]); return { data: (f.rows || {})[filters.user_id] || null, error: null }; },
        async upsert(row) { const f = load(); f.rows = f.rows || {}; f.rows[row.user_id] = Object.assign({}, f.rows[row.user_id], row); f.upserts = (f.upserts || 0) + 1; store(f); log.push(["upsert", table]); return { error: null }; }
      };
      return b;
    }
    const functions = {
      async invoke(name, opts) {
        const body = (opts && opts.body) || {};
        log.push(["invoke", name, body.action || body.tier || ""]);
        if (name === "ki") { await new Promise((r) => setTimeout(r, 50)); return Object.assign({ error: null }, simKi(body)); }
        if (name === "push") return { data: body.action === "key" ? { key: "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U" } : { ok: true, sent: 1 }, error: null };
        return { data: null, error: { message: "unbekannte Funktion", context: { status: 404 } } };
      }
    };
    return { auth, from, functions };
  }
  window.supabase = { createClient };
})();

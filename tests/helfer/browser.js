// Startet Chromium im iPhone-Format (390 x 844) mit der App, ohne echte Netzverbindung zu Supabase.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const { startServer } = require("./server");

const FAKE = fs.readFileSync(path.join(__dirname, "fake-supabase.js"), "utf8");
const IPHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "de-DE", timezoneId: "America/New_York",
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" };

// fake: Anfangszustand von Supabase (session, accounts, rows, userId, kiError); app: Anfangszustand der App im localStorage
async function openApp({ fake = {}, app = null, clock = null, hash = "" } = {}) {
  const server = await startServer();
  const browser = await chromium.launch();
  const context = await browser.newContext(Object.assign({ serviceWorkers: "block" }, IPHONE));
  const external = [], errors = [];
  await context.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === "127.0.0.1") {
      if (u.pathname.endsWith("/vendor/supabase.js")) return route.fulfill({ contentType: "text/javascript", body: FAKE });
      return route.continue();
    }
    // Schriften von Google sind nur Optik; mit SCHRIFTEN=1 werden sie geladen (für Bildschirmfotos)
    if (/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return process.env.SCHRIFTEN === "1" ? route.continue() : route.abort();
    external.push(u.hostname); // alles andere, vor allem das echte Supabase, ist im Test gesperrt
    return route.abort();
  });
  await context.addInitScript(([f, a]) => {
    if (localStorage.getItem("__init")) return;
    localStorage.setItem("__init", "1");
    localStorage.setItem("__fake_sb", JSON.stringify(f));
    if (a) localStorage.setItem("treues-stueck-v1", JSON.stringify(a));
  }, [fake, app]);
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/net::ERR_FAILED|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  if (clock) await page.clock.install({ time: clock });
  await page.goto(server.url + (hash ? "#" + hash : ""));
  return { page, context, browser, server, external, errors,
    async close() { await browser.close(); await server.close(); } };
}

// Ein angemeldeter Nutzer mit leerer Datenbank-Zeile
const LOGGED_IN = { session: { user: { id: "nutzer-1", email: "test@example.org" } }, userId: "nutzer-1", accounts: { "test@example.org": "geheim1234" } };

module.exports = { openApp, LOGGED_IN, IPHONE };

// Static source checks and a small sandboxed behavior test for the API-token
// Settings UI and the app-update reload prompt. No server or live data needed.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");
const read = (name) => fs.readFileSync(path.join(ROOT, name), "utf8");

const appJs = read("public/app.js");
const indexHtml = read("public/index.html");
const stylesCss = read("public/styles.css");
const swJs = read("public/sw.js");

test("API tokens Settings UI: loading/retry states, compact rows, optimistic revoke/delete and local generate", () => {
  assert.match(indexHtml, /id="settings-tokens-loading"[^>]*>Loading…<\/p>/);
  assert.match(indexHtml, /id="settings-tokens-error"[\s\S]*?id="settings-tokens-retry"[^>]*>Retry<\/button>/);
  assert.match(indexHtml, /id="settings-tokens-list"/);
  assert.match(indexHtml, /id="settings-token-create-block"/);
  assert.doesNotMatch(indexHtml, /settings-tokens-cards|token-table/);

  // Token fetch starts immediately in parallel with app init (never awaited).
  assert.match(appJs, /loadApiTokens\(\);\s*initApp\(\);/);
  assert.doesNotMatch(appJs, /await\s+loadApiTokens/);

  // Two-step inline confirm resets after ~4s.
  assert.match(appJs, /const TOKEN_CONFIRM_MS = 4000;/);
  assert.match(appJs, /btn\.textContent = "Confirm"/);
  assert.match(appJs, /setTimeout\(\(\) => resetTokenRowConfirm\(row\), TOKEN_CONFIRM_MS\)/);

  // Revoke / delete endpoints + optimistic update helpers.
  assert.match(appJs, /async function revokeTokenRow\(row, token\)/);
  assert.match(appJs, /safeFetch\(`\/api\/tokens\/\$\{id\}\/revoke`, \{ method: "POST" \}\)/);
  assert.match(appJs, /async function deleteTokenRow\(row, token\)/);
  assert.match(appJs, /safeFetch\(`\/api\/tokens\/\$\{id\}`, \{ method: "DELETE" \}\)/);
  assert.match(appJs, /function restoreTokenRowPosition\(row, token, prev, next\)/);
  assert.match(appJs, /function addTokenLocally\(token\)/);
  assert.match(appJs, /row\.remove\(\);\s*syncTokenEmptyState\(\);/);
  assert.match(appJs, /data\.revoked_at/);
  assert.match(appJs, /btn\.textContent = revoked \? "Delete permanently" : "Revoke"/);
  assert.match(appJs, /token\.last_used_at \? formatTokenDate\(token\.last_used_at\) : "Never"/);

  // Stale async list responses are ignored.
  assert.match(appJs, /const seq = \+\+tokenState\.loadSeq;/);
  assert.match(appJs, /if \(seq !== tokenState\.loadSeq\) return;/);

  // Revoked rows are grouped after active rows and muted via existing class.
  assert.match(appJs, /const active = tokenState\.tokens\.filter\(\(t\) => !t\.revoked_at\);/);
  assert.match(appJs, /const revoked = tokenState\.tokens\.filter\(\(t\) => !!t\.revoked_at\);/);
  assert.match(appJs, /tokenState\.tokens = active\.concat\(revoked\);/);
  assert.ok(stylesCss.includes(".token-card.is-revoked"), "revoked row style preserved");
});

test("app update prompt: 5s watchdog, cache-busted hard reload, pill Reloading feedback, SW SKIP_WAITING", () => {
  const start = appJs.indexOf("const UPDATE_RELOAD_WATCHDOG_MS = 5000;");
  assert.ok(start >= 0, "watchdog constant present");
  const end = appJs.indexOf("// ===== FORECAST TAB =====", start);
  assert.ok(end > start, "update prompt section bounded");
  const section = appJs.slice(start, end);

  assert.match(section, /const UPDATE_RELOAD_WATCHDOG_MS = 5000;/);
  assert.match(section, /const UPDATE_RELOAD_PARAM = "_spendless_reload";/);
  assert.match(section, /const UPDATE_READY_LABEL = "Update ready — Reload";/);
  assert.match(section, /const UPDATE_RELOADING_LABEL = "Reloading…";/);
  assert.match(section, /function clearReloadParamFromUrl\(\)/);
  assert.match(section, /\(function initAppUpdatePrompt\(\) \{\s*clearReloadParamFromUrl\(\);/);
  assert.match(section, /function resetUpdateReloadState\(\)/);
  assert.match(section, /next\.searchParams\.set\(UPDATE_RELOAD_PARAM, String\(Date\.now\(\)\)\);/);
  assert.match(section, /window\.location\.replace\(target\)/);

  const hardReload = /function hardReload\(\) \{([\s\S]*?)\n  \}/.exec(section);
  assert.ok(hardReload, "hardReload body found");
  assert.match(hardReload[1], /reloadButton\.textContent = UPDATE_RELOADING_LABEL/);
  assert.match(hardReload[1], /updateState\.ready\.textContent = UPDATE_RELOADING_LABEL/);
  assert.match(hardReload[1], /navigator\.serviceWorker\.register\(swUrl, \{ scope: "\/" \}\)/);
  assert.match(hardReload[1], /controllerchange/);
  assert.match(hardReload[1], /registration\.update\(\)\.then\(\(\) => activateRegistration\(registration\)\)/);
  assert.match(hardReload[1], /updateState\.reloadWatchdog = window\.setTimeout/);
  assert.match(hardReload[1], /resetUpdateReloadState\(\);/);
  assert.match(hardReload[1], /navigateForReload\(\);/);
  assert.doesNotMatch(hardReload[1], /window\.location\.reload\(/);

  const reset = /function resetUpdateReloadState\(\) \{([\s\S]*?)\n  \}/.exec(section);
  assert.ok(reset, "resetUpdateReloadState body found");
  assert.match(reset[1], /reloadButton\.disabled = false;\s*reloadButton\.textContent = "Reload now";/);
  assert.match(reset[1], /updateState\.ready\.disabled = false;\s*updateState\.ready\.textContent = UPDATE_READY_LABEL;/);
  assert.match(reset[1], /clearReloadParamFromUrl\(\);/);

  assert.match(section, /activateRegistration\(registration\)/);
  assert.match(section, /worker\.postMessage\(\{ type: "SKIP_WAITING" \}\)/);
  assert.match(swJs, /addEventListener\("message"[\s\S]*?type === "SKIP_WAITING"[\s\S]*?self\.skipWaiting\(\)/);

  // Existing modal copy and Escape/Later behavior stay intact.
  assert.match(section, /Spend Less updated/);
  assert.match(section, /A new version is ready\. Reload to get the latest features and fixes\. If you are typing unsaved text, finish it first — reloading clears it\./);
  assert.match(section, /class="app-update-later">Later<\/button>/);
  assert.match(section, /class="app-update-reload">Reload now<\/button>/);
  assert.match(section, /event\.key === "Escape"/);
});

test("app update prompt behavior in a minimal DOM sandbox", async () => {
  const start = appJs.indexOf("const UPDATE_RELOAD_WATCHDOG_MS = 5000;");
  const end = appJs.indexOf("// ===== FORECAST TAB =====", start);
  const section = appJs.slice(start, end);

  class FakeElement {
    constructor(tagName) {
      this.tagName = String(tagName).toUpperCase();
      this.className = "";
      this.hidden = false;
      this.disabled = false;
      this.textContent = "";
      this._innerHTML = "";
      this.children = [];
      this.listeners = {};
      this.attrs = {};
    }
    set innerHTML(html) {
      this._innerHTML = html;
      if (html.includes("app-update-later")) {
        const later = new FakeElement("button");
        later.className = "app-update-later";
        const reload = new FakeElement("button");
        reload.className = "app-update-reload";
        this.appendChild(later);
        this.appendChild(reload);
      }
    }
    get innerHTML() { return this._innerHTML; }
    appendChild(child) {
      this.children.push(child);
      child.parentNode = this;
      return child;
    }
    querySelector(selector) {
      const cls = selector.startsWith(".") ? selector.slice(1) : null;
      const find = (el) => {
        for (const child of el.children) {
          if (cls && child.className.split(/\s+/).includes(cls)) return child;
          const nested = find(child);
          if (nested) return nested;
        }
        return null;
      };
      return find(this);
    }
    addEventListener(type, fn) {
      (this.listeners[type] = this.listeners[type] || []).push(fn);
    }
    click() {
      for (const fn of (this.listeners.click || []).slice()) fn({ target: this, preventDefault() {} });
    }
    focus() { document.activeElement = this; }
    setAttribute(name, value) { this.attrs[name] = String(value); }
    getAttribute(name) { return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null; }
    removeAttribute(name) { delete this.attrs[name]; }
  }

  const document = {
    body: new FakeElement("body"),
    activeElement: null,
    hidden: false,
    listeners: {},
    createElement(tag) { return new FakeElement(tag); },
    querySelector(selector) {
      if (selector === 'meta[name="app-version"]') {
        return { getAttribute: (name) => (name === "content" ? "1.0.0" : null) };
      }
      return null;
    },
    addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); },
  };

  let fakeNow = 0;
  let timerId = 0;
  const timeouts = new Map();
  const fakeSetTimeout = (fn, ms) => {
    const id = ++timerId;
    timeouts.set(id, { fn, at: fakeNow + ms });
    return id;
  };
  const fakeClearTimeout = (id) => { timeouts.delete(id); };
  const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
  const advance = async (ms) => {
    fakeNow += ms;
    for (const [id, timer] of [...timeouts]) {
      if (timer.at <= fakeNow) {
        timeouts.delete(id);
        timer.fn();
      }
    }
    await flush();
  };

  const location = {
    href: "https://example.test/?year=2026&_spendless_reload=old#tracker",
    replaceCalls: [],
    reloadCalls: 0,
    replace(url) { this.replaceCalls.push(url); this.href = url; },
    reload() { this.reloadCalls++; },
  };
  const history = {
    state: null,
    replaceState(state, title, url) {
      this.state = state;
      location.href = new URL(url, location.href).href;
    },
  };
  const windowListeners = {};
  const window = {
    location,
    history,
    setTimeout: fakeSetTimeout,
    clearTimeout: fakeClearTimeout,
    setInterval: () => 1,
    addEventListener(type, fn) { (windowListeners[type] = windowListeners[type] || []).push(fn); },
  };

  let serverVersion = "1.0.0";
  const fetchStub = () => Promise.resolve({
    ok: true,
    json: () => Promise.resolve({ version: serverVersion }),
  });

  const registerCalls = [];
  const swMessages = [];
  const swListeners = {};
  const registration = {
    waiting: { postMessage(message) { swMessages.push(message); } },
    installing: null,
    updateCalls: 0,
    update() { this.updateCalls++; return Promise.resolve(); },
  };
  const navigator = {
    serviceWorker: {
      controller: null,
      register(url, options) {
        registerCalls.push({ url, options });
        return Promise.resolve(registration);
      },
      addEventListener(type, fn, options) {
        (swListeners[type] = swListeners[type] || []).push({ fn, once: !!(options && options.once) });
      },
      removeEventListener(type, fn) {
        swListeners[type] = (swListeners[type] || []).filter((entry) => entry.fn !== fn);
      },
    },
  };
  const dispatchSw = (type) => {
    const entries = (swListeners[type] || []).slice();
    for (const entry of entries) {
      if (entry.once) navigator.serviceWorker.removeEventListener(type, entry.fn);
      entry.fn({ type });
    }
  };
  const dispatchWindow = (type) => {
    for (const fn of (windowListeners[type] || []).slice()) fn({ type });
  };
  const dispatchKeydown = (key) => {
    const event = { key, preventDefault() {}, stopPropagation() {} };
    for (const fn of (document.listeners.keydown || []).slice()) fn(event);
  };

  const sandbox = {
    window,
    document,
    navigator,
    URL,
    fetch: fetchStub,
    console,
    setTimeout: fakeSetTimeout,
    clearTimeout: fakeClearTimeout,
  };
  vm.runInNewContext(section, sandbox, { filename: "app-update-prompt.js" });
  await flush();

  // Boot clears the cache-busting reload param without losing other query/hash.
  assert.equal(location.href, "https://example.test/?year=2026#tracker");

  // A newer server version opens the existing modal with the Reload button focused.
  serverVersion = "1.0.1";
  dispatchWindow("focus");
  await flush();
  const overlay = document.body.children.find((el) => el.className === "app-update-overlay");
  const ready = document.body.children.find((el) => el.className === "app-update-ready");
  assert.ok(overlay && ready, "update UI created");
  assert.equal(overlay.hidden, false);
  assert.equal(ready.hidden, true);
  assert.equal(ready.textContent, "Update ready — Reload");
  const reloadButton = overlay.querySelector(".app-update-reload");
  assert.equal(document.activeElement, reloadButton);

  // Escape dismisses to the floating pill (existing behavior).
  dispatchKeydown("Escape");
  assert.equal(overlay.hidden, true);
  assert.equal(ready.hidden, false);

  // Clicking the pill shows Reloading… feedback, sends SKIP_WAITING, and navigates
  // with a fresh cache-busting param.
  ready.click();
  await flush();
  assert.equal(ready.disabled, true);
  assert.equal(ready.textContent, "Reloading…");
  assert.equal(ready.getAttribute("aria-busy"), "true");
  assert.equal(reloadButton.disabled, true);
  assert.equal(reloadButton.textContent, "Reloading…");
  assert.equal(location.reloadCalls, 0);
  assert.equal(location.replaceCalls.length, 1);
  assert.match(location.replaceCalls[0], /[?&]_spendless_reload=\d+/);
  assert.ok(registerCalls.some((call) => call.url === "/sw.js?v=1.0.1" && call.options && call.options.scope === "/"));
  assert.ok(swMessages.some((message) => message.type === "SKIP_WAITING"));
  assert.equal(registration.updateCalls, 1);

  // Controller handling re-issues the cache-busted navigation if the page is still alive.
  dispatchSw("controllerchange");
  assert.equal(location.replaceCalls.length, 2);
  assert.match(location.replaceCalls[1], /[?&]_spendless_reload=\d+/);

  // If navigation stalls, the 5s watchdog restores modal, pill, button and URL without
  // losing update readiness.
  assert.equal(timeouts.size >= 1, true);
  await advance(5000);
  assert.equal(overlay.hidden, false, "modal restored after watchdog");
  assert.equal(ready.hidden, true);
  assert.equal(ready.disabled, false);
  assert.equal(ready.textContent, "Update ready — Reload");
  assert.equal(ready.getAttribute("aria-busy"), null);
  assert.equal(reloadButton.disabled, false);
  assert.equal(reloadButton.textContent, "Reload now");
  assert.equal(location.href, "https://example.test/?year=2026#tracker");

  // Dismissing and reloading from the pill again resets back to the modal if stalled.
  dispatchKeydown("Escape");
  assert.equal(ready.hidden, false);
  ready.click();
  await flush();
  assert.equal(ready.textContent, "Reloading…");
  await advance(5000);
  assert.equal(overlay.hidden, false, "update readiness retained");
  assert.equal(ready.textContent, "Update ready — Reload");
  assert.equal(reloadButton.textContent, "Reload now");
});

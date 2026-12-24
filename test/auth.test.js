// Account authentication tests for Spend Less. Run with: npm test
// Every test starts the real server on a throwaway port and data folder, so
// the live database is never touched.
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const sqlite3 = require("sqlite3");

const ROOT = path.join(__dirname, "..");
const dirs = [];
const procs = new Set();

const USER = "owner";
const PASS = "correct horse battery";

function tmpDir() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "spend-less-auth-test-"));
  dirs.push(d);
  return d;
}

async function startServer({ dataDir, port, env = {} }) {
  const child = spawn(process.execPath, ["server.js"], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, ...env },
    stdio: "ignore",
  });
  procs.add(child);
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/api/session`);
      if (r.ok) return child;
    } catch (_) { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  child.kill();
  throw new Error("server did not start");
}

async function stopServer(child) {
  if (!child || child.killed || child.exitCode !== null || child.signalCode !== null) return;
  procs.delete(child);
  await new Promise((resolve) => { child.once("exit", resolve); child.kill("SIGTERM"); });
}

class Client {
  constructor(port, headers = {}) { this.base = `http://127.0.0.1:${port}`; this.cookie = ""; this.csrf = ""; this.headers = headers; }
  async req(method, url, body) {
    const headers = { ...this.headers };
    if (this.cookie) headers.Cookie = this.cookie;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (method !== "GET" && this.csrf) headers["X-CSRF-Token"] = this.csrf;
    const res = await fetch(this.base + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const c of set) {
      const pair = c.split(";")[0];
      if (pair.startsWith("connect.sid=")) this.cookie = pair;
    }
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch (_) { /* not json */ }
    return { status: res.status, json, text, headers: res.headers };
  }
  async init() {
    const r = await this.req("GET", "/api/csrf-token");
    this.csrf = (r.json && (r.json.token || r.json.csrfToken)) || "";
    return this;
  }
  async refreshCsrf() {
    const r = await this.req("GET", "/api/csrf-token");
    this.csrf = (r.json && (r.json.token || r.json.csrfToken)) || "";
    return this;
  }
}

let nextPort = 4600 + Math.floor(Math.random() * 400);
const port = () => nextPort++;

after(async () => {
  for (const p of procs) p.kill();
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
});

function openDb(dataDir) {
  return new sqlite3.Database(path.join(dataDir, "expenses.db"));
}
function dbRun(db, sql, params = []) {
  return new Promise((resolve, reject) => db.run(sql, params, function (err) { err ? reject(err) : resolve(this); }));
}
function dbGet(db, sql, params = []) {
  return new Promise((resolve, reject) => db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row))));
}
function dbAll(db, sql, params = []) {
  return new Promise((resolve, reject) => db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows))));
}
function dbClose(db) {
  return new Promise((resolve, reject) => db.close((err) => (err ? reject(err) : resolve())));
}

async function setupAccount(client, { username = USER, password = PASS } = {}) {
  await client.init();
  const r = await client.req("POST", "/api/setup", { username, password, confirm: password });
  assert.equal(r.status, 200, r.text);
  await client.refreshCsrf();
  return r.json.recoveryCode;
}

function pbkdf2(value, salt) {
  return crypto.pbkdf2Sync(value, salt, 100000, 32, "sha256").toString("hex");
}
function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

// Seed a legacy app_lock row (and optionally tokens/sessions) into a fresh DB.
async function seedLegacy(dataDir, opts) {
  const db = openDb(dataDir);
  try {
    await dbRun(db, "CREATE TABLE IF NOT EXISTS sessions (sid_hash TEXT PRIMARY KEY, sess TEXT NOT NULL, expires INTEGER NOT NULL)");
    await dbRun(db, "DELETE FROM users");
    await dbRun(db, "DELETE FROM app_lock");
    await dbRun(db,
      "INSERT INTO app_lock (id, pin_hash, pin_salt, recovery_hash, recovery_salt, locked) VALUES (1, ?, ?, ?, ?, 1)",
      [opts.pinHash, opts.pinSalt || "", opts.recoveryHash, opts.recoverySalt || ""]);
    for (const t of opts.tokens || []) {
      await dbRun(db, "INSERT INTO personal_access_tokens (name, profile, token_hash, created_at) VALUES (?, ?, ?, ?)",
        [t.name, t.profile, sha256(t.raw), new Date().toISOString()]);
    }
    for (const s of opts.sessions || []) {
      await dbRun(db, "INSERT OR REPLACE INTO sessions (sid_hash, sess, expires) VALUES (?, ?, ?)",
        [sha256(s.sid), JSON.stringify(s.sess), s.expires]);
    }
  } finally {
    await dbClose(db);
  }
}

function signedSessionCookie(dataDir, sid) {
  const secret = fs.readFileSync(path.join(dataDir, ".session-secret"), "utf8").trim();
  const sig = crypto.createHmac("sha256", secret).update(sid).digest("base64").replace(/=+$/, "");
  return "connect.sid=" + encodeURIComponent("s:" + sid + "." + sig);
}
function legacySessionRow() {
  const sid = crypto.randomBytes(16).toString("hex");
  const expires = Date.now() + 24 * 60 * 60 * 1000;
  const sess = {
    cookie: { originalMaxAge: 7 * 24 * 60 * 60 * 1000, expires: new Date(expires).toISOString(), httpOnly: true, path: "/", sameSite: "strict", secure: false },
    authenticated: true,
  };
  return { sid, sess, expires };
}

test("fresh install: session reports needsSetup, data routes blocked, setup validates and signs in once", async () => {
  const p = port();
  const dataDir = tmpDir();
  const srv = await startServer({ dataDir, port: p });
  try {
    const c = await new Client(p).init();
    const session = await c.req("GET", "/api/session");
    assert.equal(session.status, 200);
    assert.equal(session.json.needsSetup, true);
    assert.equal(session.json.needsMigration, false);
    assert.equal(session.json.authenticated, false);
    assert.equal(session.json.username, null);
    assert.equal(session.json.csrfToken, null);
    assert.ok(!JSON.stringify(session.json).includes(PASS));

    assert.equal((await c.req("GET", "/api/expenses")).status, 401);
    const page = await c.req("GET", "/");
    assert.equal(page.status, 200);
    assert.ok(page.text.includes("Create your account"));
    assert.ok(page.text.includes('autocomplete="username"'));
    assert.ok(page.text.includes('autocomplete="new-password"'));
    assert.equal((await c.req("GET", "/manifest.json")).status, 200);
    assert.equal((await c.req("GET", "/sw.js")).status, 200);

    // validation
    const weak = await c.req("POST", "/api/setup", { username: USER, password: "short", confirm: "short" });
    assert.equal(weak.status, 400);
    const mismatch = await c.req("POST", "/api/setup", { username: USER, password: PASS, confirm: PASS + "x" });
    assert.equal(mismatch.status, 400);
    const emptyName = await c.req("POST", "/api/setup", { username: "   ", password: PASS, confirm: PASS });
    assert.equal(emptyName.status, 400);
    const longName = await c.req("POST", "/api/setup", { username: "u".repeat(51), password: PASS, confirm: PASS });
    assert.equal(longName.status, 400);
    const longPw = await c.req("POST", "/api/setup", { username: USER, password: "é".repeat(40), confirm: "é".repeat(40) });
    assert.equal(longPw.status, 400, "over 72 UTF-8 bytes is rejected");
    assert.equal((await c.req("GET", "/api/session")).json.needsSetup, true);

    const created = await c.req("POST", "/api/setup", { username: USER, password: PASS, confirm: PASS });
    assert.equal(created.status, 200, created.text);
    assert.match(created.json.recoveryCode, /^[0-9A-F]{16}$/);
    await c.refreshCsrf();

    const after = await c.req("GET", "/api/session");
    assert.equal(after.json.needsSetup, false);
    assert.equal(after.json.needsMigration, false);
    assert.equal(after.json.authenticated, true);
    assert.equal(after.json.username, USER);
    assert.ok(after.json.csrfToken);
    assert.equal((await c.req("GET", "/api/expenses")).status, 200);
    const again = await new Client(p).req("POST", "/api/setup", { username: "other", password: PASS, confirm: PASS });
    assert.equal(again.status, 409);

    const db = openDb(dataDir);
    try {
      const users = await dbAll(db, "SELECT * FROM users");
      assert.equal(users.length, 1);
      assert.equal(users[0].username, USER);
      assert.ok(users[0].password_hash.startsWith("$2b$12$"));
      assert.ok(users[0].password_hash !== PASS);
      assert.ok(users[0].recovery_hash && users[0].recovery_hash !== created.json.recoveryCode);
      assert.ok(users[0].recovery_hash.startsWith("$2b$12$"));
      const locks = await dbAll(db, "SELECT * FROM app_lock");
      assert.equal(locks.length, 0);
    } finally { await dbClose(db); }
  } finally { await stopServer(srv); }
});

test("login: wrong username and wrong password are indistinguishable; login before setup is generic", async () => {
  const p = port();
  const srv = await startServer({ dataDir: tmpDir(), port: p });
  try {
    const before = await new Client(p).req("POST", "/api/login", { username: USER, password: PASS });
    assert.equal(before.status, 401);
    assert.equal(before.json.error, "Incorrect username or password");

    const owner = await new Client(p).init();
    await setupAccount(owner);
    await owner.req("POST", "/api/logout");

    const c1 = await new Client(p).init();
    const wrongPw = await c1.req("POST", "/api/login", { username: USER, password: "wrong password" });
    const c2 = await new Client(p).init();
    const wrongUser = await c2.req("POST", "/api/login", { username: "nobody", password: PASS });
    assert.equal(wrongPw.status, 401);
    assert.equal(wrongUser.status, 401);
    assert.deepEqual(wrongPw.json, wrongUser.json);
    assert.equal(wrongPw.json.error, "Incorrect username or password");
  } finally { await stopServer(srv); }
});

test("login regenerates the session id and accepts case-insensitive trimmed usernames", async () => {
  const p = port();
  const srv = await startServer({ dataDir: tmpDir(), port: p });
  try {
    const owner = await new Client(p).init();
    await setupAccount(owner);
    await owner.req("POST", "/api/logout");

    const c = await new Client(p).init();
    const beforeCookie = c.cookie;
    const login = await c.req("POST", "/api/login", { username: `  ${USER.toUpperCase()}  `, password: PASS });
    assert.equal(login.status, 200, login.text);
    assert.ok(c.cookie && c.cookie !== beforeCookie, "session cookie/id changed on login");
    assert.equal((await c.req("GET", "/api/expenses")).status, 200);

    await c.refreshCsrf();
    assert.equal((await c.req("POST", "/api/logout")).status, 200);
    assert.equal((await c.req("GET", "/api/expenses")).status, 401);
  } finally { await stopServer(srv); }
});

test("login rate limiter blocks one client after 10 attempts and leaves other clients alone", async () => {
  const p = port();
  const srv = await startServer({ dataDir: tmpDir(), port: p, env: { TRUST_PROXY: "1" } });
  try {
    const owner = await new Client(p, { "X-Forwarded-For": "198.51.100.10" }).init();
    await setupAccount(owner);
    const attacker = new Client(p, { "X-Forwarded-For": "203.0.113.9" });
    let blocked = false;
    for (let i = 0; i < 15; i++) {
      const r = await attacker.req("POST", "/api/login", { username: USER, password: "wrong password" });
      if (r.status === 429) { blocked = true; break; }
      assert.equal(r.status, 401);
    }
    assert.ok(blocked, "repeated bad logins get 429");
    const other = new Client(p, { "X-Forwarded-For": "198.51.100.7" });
    assert.equal((await other.req("POST", "/api/login", { username: USER, password: PASS })).status, 200);
  } finally { await stopServer(srv); }
});

test("migration: PBKDF2 PIN migrates atomically, old PIN endpoints and PIN stop working", async () => {
  const p = port();
  const dataDir = tmpDir();
  let srv = await startServer({ dataDir, port: p });
  await stopServer(srv);
  const pinSalt = crypto.randomBytes(16).toString("hex");
  const recSalt = crypto.randomBytes(16).toString("hex");
  const oldRecovery = "ABCD1234";
  await seedLegacy(dataDir, {
    pinHash: pbkdf2("123456", pinSalt), pinSalt,
    recoveryHash: pbkdf2(oldRecovery, recSalt), recoverySalt: recSalt,
  });
  srv = await startServer({ dataDir, port: p });
  try {
    const c = await new Client(p).init();
    const session = await c.req("GET", "/api/session");
    assert.equal(session.json.needsSetup, false);
    assert.equal(session.json.needsMigration, true);
    assert.equal(session.json.authenticated, false);
    assert.equal(session.json.username, null);
    assert.equal((await c.req("GET", "/api/expenses")).status, 401);
    const page = await c.req("GET", "/");
    assert.ok(page.text.includes("now uses a username and password instead of a PIN"));
    assert.ok(page.text.includes("Migrate account"));
    assert.notEqual((await c.req("POST", "/api/lock/unlock", { pin: "123456" })).status, 200);

    const wrong = await c.req("POST", "/api/auth/migrate", { pin: "000000", username: USER, password: PASS, confirm: PASS });
    assert.equal(wrong.status, 401);
    assert.equal(wrong.json.error, "Incorrect PIN or recovery code.");
    let db = openDb(dataDir);
    try {
      assert.equal((await dbAll(db, "SELECT * FROM users")).length, 0);
      assert.equal((await dbAll(db, "SELECT * FROM app_lock")).length, 1, "wrong PIN leaves the lock intact");
    } finally { await dbClose(db); }

    const migrated = await c.req("POST", "/api/auth/migrate", { pin: "123456", username: USER, password: PASS, confirm: PASS });
    assert.equal(migrated.status, 200, migrated.text);
    assert.match(migrated.json.recoveryCode, /^[0-9A-F]{16}$/);
    assert.notEqual(migrated.json.recoveryCode, oldRecovery);
    await c.refreshCsrf();
    const after = await c.req("GET", "/api/session");
    assert.equal(after.json.needsMigration, false);
    assert.equal(after.json.authenticated, true);
    assert.equal(after.json.username, USER);
    assert.equal((await c.req("GET", "/api/expenses")).status, 200);
    assert.equal((await c.req("POST", "/api/lock/unlock", { pin: "123456" })).status, 404);
    assert.equal((await c.req("GET", "/api/lock/status")).status, 404);
    assert.equal((await c.req("POST", "/api/lock/setup", { pin: "123456" })).status, 404);

    db = openDb(dataDir);
    try {
      const users = await dbAll(db, "SELECT * FROM users");
      assert.equal(users.length, 1);
      assert.ok(users[0].password_hash.startsWith("$2b$12$"));
      assert.equal((await dbAll(db, "SELECT * FROM app_lock")).length, 0, "lock row is deleted after migration");
    } finally { await dbClose(db); }

    // A second migration attempt is refused and changes nothing.
    assert.equal((await c.req("POST", "/api/auth/migrate", { pin: "123456", username: "two", password: PASS, confirm: PASS })).status, 409);
    assert.equal((await c.req("POST", "/api/auth/migrate", { pin: "123456", username: "two", password: PASS, confirm: PASS })).status, 409);

    // New credentials work; the old PIN does not.
    const fresh = await new Client(p).init();
    assert.equal((await fresh.req("POST", "/api/login", { username: USER, password: "123456" })).status, 401);
    assert.equal((await fresh.req("POST", "/api/login", { username: USER, password: PASS })).status, 200);
    assert.equal((await fresh.req("GET", "/api/expenses")).status, 200);
  } finally { await stopServer(srv); }
});

test("migration: legacy SHA-256 PIN and recovery-code paths both work", async () => {
  const p = port();
  const dataDir = tmpDir();
  let srv = await startServer({ dataDir, port: p });
  await stopServer(srv);
  const oldRecovery = "BEEFCAFE";
  await seedLegacy(dataDir, {
    pinHash: sha256("654321"), pinSalt: "",
    recoveryHash: sha256(oldRecovery), recoverySalt: "",
  });
  srv = await startServer({ dataDir, port: p });
  try {
    const byPin = await new Client(p);
    const wrongRecovery = await byPin.req("POST", "/api/auth/migrate", { recoveryCode: "WRONGCODE", username: USER, password: PASS, confirm: PASS });
    assert.equal(wrongRecovery.status, 401);
    assert.equal(wrongRecovery.json.error, "Incorrect PIN or recovery code.");

    // Recovery-code path in a separate seeded DB too.
  } finally { await stopServer(srv); }

  const p2 = port();
  const dir2 = tmpDir();
  let srv2 = await startServer({ dataDir: dir2, port: p2 });
  await stopServer(srv2);
  await seedLegacy(dir2, {
    pinHash: sha256("654321"), pinSalt: "",
    recoveryHash: sha256(oldRecovery), recoverySalt: "",
  });
  srv2 = await startServer({ dataDir: dir2, port: p2 });
  try {
    const c = await new Client(p2);
    const migrated = await c.req("POST", "/api/auth/migrate", { recoveryCode: oldRecovery.toLowerCase(), username: USER, password: PASS, confirm: PASS });
    assert.equal(migrated.status, 200, migrated.text);
    assert.match(migrated.json.recoveryCode, /^[0-9A-F]{16}$/);
    assert.notEqual(migrated.json.recoveryCode, oldRecovery);
    const db = openDb(dir2);
    try {
      assert.equal((await dbAll(db, "SELECT * FROM users")).length, 1);
      assert.equal((await dbAll(db, "SELECT * FROM app_lock")).length, 0);
    } finally { await dbClose(db); }
  } finally { await stopServer(srv2); }

  const p3 = port();
  const dir3 = tmpDir();
  let srv3 = await startServer({ dataDir: dir3, port: p3 });
  await stopServer(srv3);
  await seedLegacy(dir3, { pinHash: sha256("654321"), pinSalt: "", recoveryHash: sha256(oldRecovery), recoverySalt: "" });
  srv3 = await startServer({ dataDir: dir3, port: p3 });
  try {
    const c = await new Client(p3);
    const migrated = await c.req("POST", "/api/auth/migrate", { pin: "654321", username: USER, password: PASS, confirm: PASS });
    assert.equal(migrated.status, 200, migrated.text);
  } finally { await stopServer(srv3); }
});

test("migration: concurrent submits create exactly one account and one 409", async () => {
  const p = port();
  const dataDir = tmpDir();
  let srv = await startServer({ dataDir, port: p });
  await stopServer(srv);
  const salt = crypto.randomBytes(16).toString("hex");
  await seedLegacy(dataDir, { pinHash: pbkdf2("123456", salt), pinSalt: salt, recoveryHash: sha256("AAAA1111") });
  srv = await startServer({ dataDir, port: p });
  try {
    const a = new Client(p);
    const b = new Client(p);
    const body = { pin: "123456", username: USER, password: PASS, confirm: PASS };
    const results = await Promise.all([a.req("POST", "/api/auth/migrate", body), b.req("POST", "/api/auth/migrate", body)]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    const db = openDb(dataDir);
    try {
      assert.equal((await dbAll(db, "SELECT * FROM users")).length, 1);
      assert.equal((await dbAll(db, "SELECT * FROM app_lock")).length, 0);
    } finally { await dbClose(db); }
  } finally { await stopServer(srv); }
});

test("legacy authenticated PIN sessions stay valid through migration and are upgraded", async () => {
  const p = port();
  const dataDir = tmpDir();
  let srv = await startServer({ dataDir, port: p });
  const s1 = legacySessionRow();
  const s2 = legacySessionRow();
  await stopServer(srv);
  const salt = crypto.randomBytes(16).toString("hex");
  await seedLegacy(dataDir, {
    pinHash: pbkdf2("123456", salt), pinSalt: salt,
    recoveryHash: sha256("AAAA1111"),
    sessions: [s1, s2],
  });
  srv = await startServer({ dataDir, port: p });
  try {
    const oldBrowser = new Client(p);
    oldBrowser.cookie = signedSessionCookie(dataDir, s1.sid);
    assert.equal((await oldBrowser.req("GET", "/api/expenses")).status, 200, "legacy PIN session works before migration");

    const migrating = new Client(p);
    const r = await migrating.req("POST", "/api/auth/migrate", { pin: "123456", username: USER, password: PASS, confirm: PASS });
    assert.equal(r.status, 200, r.text);

    assert.equal((await oldBrowser.req("GET", "/api/expenses")).status, 200, "other legacy session survives migration");
    const session = await oldBrowser.req("GET", "/api/session");
    assert.equal(session.json.authenticated, true);
    assert.equal(session.json.username, USER);

    const oldBrowser2 = new Client(p);
    oldBrowser2.cookie = signedSessionCookie(dataDir, s2.sid);
    assert.equal((await oldBrowser2.req("GET", "/api/expenses")).status, 200);
  } finally { await stopServer(srv); }
});

test("recovery: resets password, rotates code, invalidates other sessions, generic errors", async () => {
  const p = port();
  const srv = await startServer({ dataDir: tmpDir(), port: p });
  try {
    const owner = await new Client(p).init();
    const oldCode = await setupAccount(owner);
    const other = await new Client(p).init();
    assert.equal((await other.req("POST", "/api/login", { username: USER, password: PASS })).status, 200);
    assert.equal((await other.req("GET", "/api/expenses")).status, 200);

    const anon = new Client(p);
    const badUser = await anon.req("POST", "/api/auth/recovery", { username: "nobody", recoveryCode: oldCode, password: "new password 1", confirm: "new password 1" });
    const badCode = await anon.req("POST", "/api/auth/recovery", { username: USER, recoveryCode: "0000000000000000", password: "new password 1", confirm: "new password 1" });
    assert.equal(badUser.status, 401);
    assert.equal(badCode.status, 401);
    assert.deepEqual(badUser.json, badCode.json);

    const short = await anon.req("POST", "/api/auth/recovery", { username: USER, recoveryCode: oldCode, password: "short", confirm: "short" });
    assert.equal(short.status, 400);
    const mismatch = await anon.req("POST", "/api/auth/recovery", { username: USER, recoveryCode: oldCode, password: "new password 1", confirm: "new password 2" });
    assert.equal(mismatch.status, 400);

    const recovered = await anon.req("POST", "/api/auth/recovery", { username: ` ${USER.toUpperCase()} `, recoveryCode: oldCode.toLowerCase(), password: "new password 1", confirm: "new password 1" });
    assert.equal(recovered.status, 200, recovered.text);
    const newCode = recovered.json.recoveryCode;
    assert.match(newCode, /^[0-9A-F]{16}$/);
    assert.notEqual(newCode, oldCode);
    assert.equal((await anon.req("GET", "/api/expenses")).status, 200, "recovery browser is signed in");
    assert.equal((await other.req("GET", "/api/expenses")).status, 401, "other sessions were invalidated");

    const oldCodeAgain = await new Client(p).req("POST", "/api/auth/recovery", { username: USER, recoveryCode: oldCode, password: "new password 2", confirm: "new password 2" });
    assert.equal(oldCodeAgain.status, 401, "old recovery code no longer works");

    const loginOld = await new Client(p).req("POST", "/api/login", { username: USER, password: PASS });
    assert.equal(loginOld.status, 401);
    const loginNew = await new Client(p).req("POST", "/api/login", { username: USER, password: "new password 1" });
    assert.equal(loginNew.status, 200);

    const rotated = await new Client(p).req("POST", "/api/auth/recovery", { username: USER, recoveryCode: newCode, password: "new password 2", confirm: "new password 2" });
    assert.equal(rotated.status, 200, rotated.text);
    assert.notEqual(rotated.json.recoveryCode, newCode);
  } finally { await stopServer(srv); }
});

test("password, username and recovery-code changes require the current password and protect other sessions", async () => {
  const p = port();
  const srv = await startServer({ dataDir: tmpDir(), port: p });
  try {
    const owner = await new Client(p).init();
    const originalCode = await setupAccount(owner);
    const other = await new Client(p).init();
    assert.equal((await other.req("POST", "/api/login", { username: USER, password: PASS })).status, 200);

    // password change
    assert.equal((await owner.req("POST", "/api/password", { current_password: "wrong password", new_password: "new password 1", confirm_password: "new password 1" })).status, 400);
    assert.equal((await owner.req("POST", "/api/password", { current_password: PASS, new_password: "short", confirm_password: "short" })).status, 400);
    assert.equal((await owner.req("POST", "/api/password", { current_password: PASS, new_password: "new password 1", confirm_password: "new password 2" })).status, 400);
    const pwChanged = await owner.req("POST", "/api/password", { current_password: PASS, new_password: "new password 1", confirm_password: "new password 1" });
    assert.equal(pwChanged.status, 200, pwChanged.text);
    assert.equal((await owner.req("GET", "/api/expenses")).status, 200, "current session kept");
    assert.equal((await other.req("GET", "/api/expenses")).status, 401, "other session signed out");
    assert.equal((await new Client(p).req("POST", "/api/login", { username: USER, password: PASS })).status, 401);
    assert.equal((await new Client(p).req("POST", "/api/login", { username: USER, password: "new password 1" })).status, 200);

    // username change
    assert.equal((await owner.req("POST", "/api/account/username", { username: "newname", currentPassword: "wrong password" })).status, 400);
    assert.equal((await owner.req("POST", "/api/account/username", { username: "   ", currentPassword: "new password 1" })).status, 400);
    assert.equal((await owner.req("POST", "/api/account/username", { username: "x".repeat(51), currentPassword: "new password 1" })).status, 400);
    const renamed = await owner.req("POST", "/api/account/username", { username: "  NewOwner  ", currentPassword: "new password 1" });
    assert.equal(renamed.status, 200, renamed.text);
    assert.equal(renamed.json.username, "NewOwner");
    assert.equal((await owner.req("GET", "/api/session")).json.username, "NewOwner");
    assert.equal((await new Client(p).req("POST", "/api/login", { username: "owner", password: "new password 1" })).status, 401);
    assert.equal((await new Client(p).req("POST", "/api/login", { username: "newowner", password: "new password 1" })).status, 200);

    // recovery code rotation
    assert.equal((await owner.req("POST", "/api/account/recovery-code", { currentPassword: "wrong password" })).status, 400);
    const rotated = await owner.req("POST", "/api/account/recovery-code", { currentPassword: "new password 1" });
    assert.equal(rotated.status, 200, rotated.text);
    assert.match(rotated.json.recoveryCode, /^[0-9A-F]{16}$/);
    assert.notEqual(rotated.json.recoveryCode, originalCode);
    const oldCode = await new Client(p).req("POST", "/api/auth/recovery", { username: "NewOwner", recoveryCode: originalCode, password: "new password 2", confirm: "new password 2" });
    assert.equal(oldCode.status, 401);
    const newCode = await new Client(p).req("POST", "/api/auth/recovery", { username: "NewOwner", recoveryCode: rotated.json.recoveryCode, password: "new password 2", confirm: "new password 2" });
    assert.equal(newCode.status, 200, newCode.text);
  } finally { await stopServer(srv); }
});

test("protection matrix: unauth API 401, browser gets sign-in page, tokens keep scopes and are denied auth/account/token routes", async () => {
  const p = port();
  const dataDir = tmpDir();
  const srv = await startServer({ dataDir, port: p });
  try {
    const anon = await new Client(p).init();
    assert.equal((await anon.req("GET", "/api/expenses")).status, 401);
    assert.equal((await anon.req("GET", "/api/tokens")).status, 403, "no account configured yet");
    assert.equal((await anon.req("GET", "/api/expenses")).json.error.length > 0, true);
    const signInPage = await anon.req("GET", "/");
    assert.equal(signInPage.status, 200);
    assert.ok(signInPage.text.includes("Sign in"));
    assert.ok(signInPage.text.includes("Forgot password?"));

    const owner = await new Client(p).init();
    assert.equal((await owner.req("POST", "/api/setup", { username: USER, password: PASS, confirm: PASS })).status, 200);
    await owner.refreshCsrf();
    assert.equal((await anon.req("GET", "/api/tokens")).status, 401, "account configured but signed out");
    const created = await owner.req("POST", "/api/tokens", { name: "read-agent", profile: "read" });
    assert.equal(created.status, 201, created.text);
    const raw = created.json.token;

    const token = (method, url, body) => fetch(`http://127.0.0.1:${p}${url}`, {
      method,
      headers: { Authorization: `Bearer ${raw}`, ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));

    assert.equal((await token("GET", "/api/expenses")).status, 200);
    assert.equal((await token("GET", "/api/settings")).status, 200);
    assert.equal((await token("POST", "/api/expenses", {})).status, 403, "read token cannot write");
    for (const [method, url, body] of [
      ["GET", "/api/session"],
      ["POST", "/api/setup", { username: "x", password: PASS, confirm: PASS }],
      ["POST", "/api/login", { username: USER, password: PASS }],
      ["POST", "/api/auth/migrate", { pin: "123456", username: USER, password: PASS, confirm: PASS }],
      ["POST", "/api/auth/recovery", { username: USER, recoveryCode: "x", password: PASS, confirm: PASS }],
      ["POST", "/api/password", { current_password: PASS, new_password: "another pass 1", confirm_password: "another pass 1" }],
      ["POST", "/api/account/username", { username: "x", currentPassword: PASS }],
      ["POST", "/api/account/recovery-code", { currentPassword: PASS }],
      ["GET", "/api/tokens"],
      ["POST", "/api/tokens", { name: "nope" }],
      ["POST", "/api/logout"],
      ["GET", "/manifest.json"],
    ]) {
      const r = await token(method, url, body);
      assert.equal(r.status, 403, `${method} ${url} should be token-forbidden, got ${r.status}`);
    }
    const invalid = await fetch(`http://127.0.0.1:${p}/api/expenses`, { headers: { Authorization: "Bearer not-a-real-token" } });
    assert.equal(invalid.status, 401);

    // Logout is CSRF-protected and clears the session.
    assert.equal((await owner.req("POST", "/api/logout")).status, 200);
    assert.equal((await owner.req("GET", "/api/expenses")).status, 401);

    // Token existing before an account is configured cannot be managed yet (fresh DB path).
    const p2 = port();
    const srv2 = await startServer({ dataDir: tmpDir(), port: p2 });
    try {
      const c2 = await new Client(p2).init();
      assert.equal((await c2.req("GET", "/api/tokens")).status, 403);
    } finally { await stopServer(srv2); }
  } finally { await stopServer(srv); }
});

test("token revoke returns revoked_at and DELETE permanently removes only revoked tokens (session + CSRF only)", async () => {
  const p = port();
  const dataDir = tmpDir();
  const srv = await startServer({ dataDir, port: p });
  try {
    const owner = new Client(p);
    await setupAccount(owner);
    const cats = (await owner.req("GET", "/api/categories")).json;
    const readTok = await owner.req("POST", "/api/tokens", { name: "read-agent", profile: "read" });
    assert.equal(readTok.status, 201, readTok.text);
    const writeTok = await owner.req("POST", "/api/tokens", { name: "write-agent", profile: "write" });
    assert.equal(writeTok.status, 201, writeTok.text);

    const tokenReq = (raw, method, url, body, extraHeaders = {}) => fetch(`http://127.0.0.1:${p}${url}`, {
      method,
      headers: {
        Authorization: `Bearer ${raw}`,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...extraHeaders,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));

    // Seed an idempotency key for the write token so DELETE cleanup can be verified.
    const created = await tokenReq(writeTok.json.token, "POST", "/api/expenses",
      { date: "2026-03-05", details: "Token cleanup check", category: cats[0].name, amount: 42 },
      { "Idempotency-Key": "cleanup-key-1" });
    assert.equal(created.status, 201, JSON.stringify(created));
    let db = openDb(dataDir);
    try {
      assert.equal((await dbAll(db, "SELECT token_id FROM idempotency_keys WHERE token_id = ?", [writeTok.json.id])).length, 1);
    } finally { await dbClose(db); }

    // Active tokens cannot be deleted; missing and non-numeric ids are 404.
    const activeDelete = await owner.req("DELETE", `/api/tokens/${writeTok.json.id}`);
    assert.equal(activeDelete.status, 409, activeDelete.text);
    assert.match(activeDelete.json.error, /Revoke the token first/i);
    assert.equal((await owner.req("DELETE", "/api/tokens/999999")).status, 404);
    assert.equal((await owner.req("DELETE", "/api/tokens/not-a-number")).status, 404);

    // Session + CSRF only: no session -> 401, missing CSRF -> 403, bearer -> 403.
    assert.equal((await new Client(p).req("DELETE", `/api/tokens/${writeTok.json.id}`)).status, 401);
    const noCsrf = await fetch(`http://127.0.0.1:${p}/api/tokens/${writeTok.json.id}`, {
      method: "DELETE",
      headers: { Cookie: owner.cookie },
    });
    assert.equal(noCsrf.status, 403);
    const bearerDelete = await tokenReq(writeTok.json.token, "DELETE", `/api/tokens/${readTok.json.id}`);
    assert.equal(bearerDelete.status, 403, JSON.stringify(bearerDelete));
    assert.equal((await tokenReq(readTok.json.token, "DELETE", `/api/tokens/${writeTok.json.id}`)).status, 403);

    // Revoke returns the server timestamp and is reflected in the list.
    const revokeRead = await owner.req("POST", `/api/tokens/${readTok.json.id}/revoke`);
    assert.equal(revokeRead.status, 200, revokeRead.text);
    assert.equal(revokeRead.json.success, true);
    assert.equal(typeof revokeRead.json.revoked_at, "string");
    assert.ok(!Number.isNaN(Date.parse(revokeRead.json.revoked_at)));
    assert.equal((await owner.req("POST", `/api/tokens/${readTok.json.id}/revoke`)).status, 404);
    const listed = (await owner.req("GET", "/api/tokens")).json.tokens;
    assert.equal(listed.find((t) => t.id === readTok.json.id).revoked_at, revokeRead.json.revoked_at);

    // Revoked write token can no longer authenticate; then delete removes row + idempotency keys.
    const revokeWrite = await owner.req("POST", `/api/tokens/${writeTok.json.id}/revoke`);
    assert.equal(revokeWrite.status, 200, revokeWrite.text);
    assert.ok(!Number.isNaN(Date.parse(revokeWrite.json.revoked_at)));
    assert.equal((await tokenReq(writeTok.json.token, "GET", "/api/expenses")).status, 401);
    const deleted = await owner.req("DELETE", `/api/tokens/${writeTok.json.id}`);
    assert.equal(deleted.status, 200, deleted.text);
    assert.equal(deleted.json.ok, true);
    assert.equal(deleted.json.id, writeTok.json.id);
    assert.equal((await owner.req("DELETE", `/api/tokens/${writeTok.json.id}`)).status, 404);
    assert.ok(!(await owner.req("GET", "/api/tokens")).json.tokens.some((t) => t.id === writeTok.json.id));
    db = openDb(dataDir);
    try {
      assert.equal((await dbAll(db, "SELECT id FROM personal_access_tokens WHERE id = ?", [writeTok.json.id])).length, 0);
      assert.equal((await dbAll(db, "SELECT token_id FROM idempotency_keys WHERE token_id = ?", [writeTok.json.id])).length, 0);
    } finally { await dbClose(db); }

    // Deleting the revoked read token also succeeds.
    const deletedRead = await owner.req("DELETE", `/api/tokens/${readTok.json.id}`);
    assert.equal(deletedRead.status, 200, deletedRead.text);
    assert.equal(deletedRead.json.id, readTok.json.id);
  } finally { await stopServer(srv); }
});

test("token scope audit: read stays read-only, opt-in write keeps expense create/edit/delete, management stays session-only", async () => {
  const p = port();
  const srv = await startServer({ dataDir: tmpDir(), port: p });
  try {
    const owner = new Client(p);
    await setupAccount(owner);
    const cats = (await owner.req("GET", "/api/categories")).json;
    const readTok = await owner.req("POST", "/api/tokens", { name: "read-only", profile: "read" });
    const writeTok = await owner.req("POST", "/api/tokens", { name: "writer", profile: "write" });
    assert.equal(readTok.status, 201, readTok.text);
    assert.equal(writeTok.status, 201, writeTok.text);
    assert.equal(readTok.json.profile, "read");
    assert.equal(writeTok.json.profile, "write");

    const tokenReq = (raw, method, url, body, extraHeaders = {}) => fetch(`http://127.0.0.1:${p}${url}`, {
      method,
      headers: {
        Authorization: `Bearer ${raw}`,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...extraHeaders,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));

    // Read profile: reads work, every expense write/delete is denied.
    const created = await tokenReq(writeTok.json.token, "POST", "/api/expenses",
      { date: "2026-03-05", details: "Scope CRUD", category: cats[0].name, amount: 19.5 },
      { "Idempotency-Key": "scope-crud-1" });
    assert.equal(created.status, 201, JSON.stringify(created));
    const expenseId = created.json.id;
    const list = await tokenReq(readTok.json.token, "GET", "/api/expenses?year=all");
    assert.equal(list.status, 200);
    assert.ok(list.json.some((e) => e.id === expenseId));
    assert.equal((await tokenReq(readTok.json.token, "GET", `/api/expenses/${expenseId}`)).status, 200);
    assert.equal((await tokenReq(readTok.json.token, "POST", "/api/expenses",
      { date: "2026-03-05", details: "Denied", category: cats[0].name, amount: 1 },
      { "Idempotency-Key": "read-write-deny" })).status, 403);
    assert.equal((await tokenReq(readTok.json.token, "PUT", `/api/expenses/${expenseId}`,
      { date: "2026-03-05", details: "Denied", category: cats[0].name, amount: 1 })).status, 403);
    assert.equal((await tokenReq(readTok.json.token, "DELETE", `/api/expenses/${expenseId}`)).status, 403);

    // Write profile: edit + delete still work (existing behavior unchanged).
    const edited = await tokenReq(writeTok.json.token, "PUT", `/api/expenses/${expenseId}`,
      { date: "2026-03-05", details: "Scope CRUD edited", category: cats[0].name, amount: 21 });
    assert.equal(edited.status, 200, JSON.stringify(edited));
    assert.equal((await tokenReq(readTok.json.token, "GET", `/api/expenses/${expenseId}`)).json.details, "Scope CRUD edited");
    const deleted = await tokenReq(writeTok.json.token, "DELETE", `/api/expenses/${expenseId}`);
    assert.equal(deleted.status, 200, JSON.stringify(deleted));
    assert.equal((await tokenReq(writeTok.json.token, "GET", `/api/expenses/${expenseId}`)).status, 404);

    // Neither profile can reach token management or other session-only writes.
    for (const raw of [readTok.json.token, writeTok.json.token]) {
      for (const [method, url, body] of [
        ["POST", "/api/tokens", { name: "nope", profile: "write" }],
        ["POST", `/api/tokens/${writeTok.json.id}/revoke`],
        ["DELETE", `/api/tokens/${writeTok.json.id}`],
        ["PUT", "/api/settings", { base_currency: "USD" }],
        ["POST", "/api/categories", { name: "hack", color: "#000000" }],
        ["POST", "/api/import/csv", { csv: "Date,Details,Category,Amount\n" }],
        ["PATCH", "/api/expenses/batch", { oldDetails: "a", newDetails: "b" }],
      ]) {
        const r = await tokenReq(raw, method, url, body);
        assert.equal(r.status, 403, `${method} ${url} should be 403 for token, got ${r.status}`);
      }
    }
    const after = (await owner.req("GET", "/api/tokens")).json.tokens;
    assert.ok(after.find((t) => t.id === writeTok.json.id && !t.revoked_at), "write token stayed active");
    // Profile validation is still read/write only (no new permission widening).
    assert.equal((await owner.req("POST", "/api/tokens", { name: "bad", profile: "admin" })).status, 400);
  } finally { await stopServer(srv); }
});

test("personal access tokens keep working through PIN-to-account migration", async () => {
  const p = port();
  const dataDir = tmpDir();
  let srv = await startServer({ dataDir, port: p });
  await stopServer(srv);
  const salt = crypto.randomBytes(16).toString("hex");
  const rawToken = "existing-live-agent-token-1234567890";
  await seedLegacy(dataDir, {
    pinHash: pbkdf2("123456", salt), pinSalt: salt,
    recoveryHash: sha256("AAAA1111"),
    tokens: [{ name: "existing-agent", profile: "read", raw: rawToken }],
  });
  srv = await startServer({ dataDir, port: p });
  try {
    const getWithToken = () => fetch(`http://127.0.0.1:${p}/api/expenses`, { headers: { Authorization: `Bearer ${rawToken}` } }).then((r) => r.status);
    assert.equal(await getWithToken(), 200, "token works before migration");
    const c = new Client(p);
    assert.equal((await c.req("POST", "/api/auth/migrate", { pin: "123456", username: USER, password: PASS, confirm: PASS })).status, 200);
    assert.equal(await getWithToken(), 200, "same token works after migration without reissue");
    const owner = new Client(p);
    assert.equal((await owner.req("POST", "/api/login", { username: USER, password: PASS })).status, 200);
    await owner.refreshCsrf();
    const list = await owner.req("GET", "/api/tokens");
    assert.equal(list.status, 200);
    assert.equal(list.json.tokens.length, 1);
    assert.equal(list.json.tokens[0].name, "existing-agent");
  } finally { await stopServer(srv); }
});

test("CSV export contains no password, recovery, PIN or session secrets", async () => {
  const p = port();
  const dataDir = tmpDir();
  const srv = await startServer({ dataDir, port: p });
  try {
    const c = await new Client(p).init();
    const recoveryCode = await setupAccount(c);
    const cats = (await c.req("GET", "/api/categories")).json;
    await c.req("POST", "/api/expenses", { date: "2026-03-05", details: "Export check", category: cats[0].name, amount: 123 });
    const csv = await c.req("GET", "/api/export/csv?year=2026&month=3");
    assert.equal(csv.status, 200);
    assert.ok(csv.text.includes("Export check"));
    assert.ok(!csv.text.includes("$2b$"));
    assert.ok(!csv.text.includes(PASS));
    assert.ok(!csv.text.includes(recoveryCode));
    assert.ok(!/password|recovery_hash|pin_hash|sid_hash/i.test(csv.text));
    const db = openDb(dataDir);
    try {
      const user = (await dbAll(db, "SELECT * FROM users"))[0];
      assert.ok(csv.text.indexOf(user.password_hash) === -1);
      assert.ok(csv.text.indexOf(user.recovery_hash) === -1);
    } finally { await dbClose(db); }
  } finally { await stopServer(srv); }
});

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const session = require("express-session");
const compression = require("compression");
const sqlite3 = require("sqlite3").verbose();
const bcrypt = require("bcryptjs");
const auth = require("./auth");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const VERSION = require("./package.json").version;
const INDEX_HTML = fs.readFileSync(path.join(__dirname, "public", "index.html"), "utf8").replace(/__APP_VERSION__/g, VERSION);

// --- Rate Limiting (in-memory) ---
const rateLimitMap = new Map(); // key -> { count, resetAt }
const RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute
const RATE_LIMIT_MAX = 10; // 10 attempts per window

function rateLimit(key, max = RATE_LIMIT_MAX, windowMs = RATE_LIMIT_WINDOW) {
  const now = Date.now();
  let entry = rateLimitMap.get(key);
  if (!entry || now > entry.resetAt) {
    entry = { count: 1, resetAt: now + windowMs };
    rateLimitMap.set(key, entry);
    return true;
  }
  entry.count++;
  if (entry.count > max) {
    return false;
  }
  return true;
}

// Periodic cleanup of expired rate limit entries
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateLimitMap) {
    if (now > entry.resetAt) rateLimitMap.delete(key);
  }
}, 5 * 60 * 1000);

const dataDir = process.env.DATA_DIR || path.join(__dirname, "data");
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
const dbPath = path.join(dataDir, "expenses.db");
const db = new sqlite3.Database(dbPath);
// Wait up to 5s for a lock instead of failing at once with SQLITE_BUSY.
db.configure("busyTimeout", 5000);
// Dedicated connection used ONLY by the token idempotent-create transaction
// (Work item 4). Keeps BEGIN IMMEDIATE..COMMIT isolated from the shared
// connection so no foreign statement can interleave mid-transaction.
const idemDb = new sqlite3.Database(dbPath);
idemDb.configure("busyTimeout", 5000);
// Dedicated connection for account/migration transactions (same isolation
// reason as idemDb: no other statement can interleave mid-transaction).
const authTxDb = new sqlite3.Database(dbPath);
authTxDb.configure("busyTimeout", 5000);

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      color TEXT NOT NULL DEFAULT '#6b7280',
      sort_order INTEGER NOT NULL DEFAULT 0
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    )
  `);

  // Seed default date_format setting
  db.get("SELECT value FROM settings WHERE key = 'date_format'", (err, row) => {
    if (!err && !row) {
      db.run("INSERT INTO settings (key, value) VALUES ('date_format', 'MM/DD/YYYY')");
    }
  });

  // Seed default base_currency setting
  db.get("SELECT value FROM settings WHERE key = 'base_currency'", (err, row) => {
    if (!err && !row) {
      db.run("INSERT INTO settings (key, value) VALUES ('base_currency', 'INR')");
    }
  });

  // Seed default abroad_mode setting (JSON: { active: false, currency: "" })
  db.get("SELECT value FROM settings WHERE key = 'abroad_mode'", (err, row) => {
    if (!err && !row) {
      db.run("INSERT INTO settings (key, value) VALUES ('abroad_mode', ?)", [JSON.stringify({ active: false, currency: "" })]);
    }
  });

  // Seed default forecast_visible setting (Forecast tab shown)
  db.get("SELECT value FROM settings WHERE key = 'forecast_visible'", (err, row) => {
    if (!err && !row) {
      db.run("INSERT INTO settings (key, value) VALUES ('forecast_visible', 'true')");
    }
  });

  // Currency rates table
  db.run(`
    CREATE TABLE IF NOT EXISTS currency_rates (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      rate REAL NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  // Create/migrate the expenses table, then ensure all columns exist — all in
  // one callback chain so a fresh DB can't race its own ALTER statements.
  db.get("SELECT sql FROM sqlite_master WHERE type='table' AND name='expenses'", (err, row) => {
    if (err) return;

    const addMissingColumns = () => {
      db.all("PRAGMA table_info(expenses)", (pragmaErr, cols) => {
        if (pragmaErr) return;
        const colNames = cols.map(c => c.name);
        if (!colNames.includes("original_amount")) {
          db.run("ALTER TABLE expenses ADD COLUMN original_amount REAL");
        }
        if (!colNames.includes("original_currency")) {
          db.run("ALTER TABLE expenses ADD COLUMN original_currency TEXT");
        }
        if (!colNames.includes("exchange_rate")) {
          db.run("ALTER TABLE expenses ADD COLUMN exchange_rate REAL");
        }
        if (!colNames.includes("note")) {
          db.run("ALTER TABLE expenses ADD COLUMN note TEXT DEFAULT ''");
        }
        // Indexes for the date and category filters used by the tracker and reports.
        db.run("CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date)");
        db.run("CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category)");
      });
    };

    const fullSchema = `
      CREATE TABLE expenses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        date TEXT NOT NULL,
        details TEXT NOT NULL,
        category TEXT NOT NULL,
        amount REAL NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        original_amount REAL,
        original_currency TEXT,
        exchange_rate REAL,
        note TEXT DEFAULT ''
      )
    `;

    if (row && row.sql && row.sql.includes("CHECK")) {
      // Migrate: remove the old CHECK constraint (ordered callbacks)
      db.run("ALTER TABLE expenses RENAME TO expenses_old", () => {
        db.run(fullSchema, () => {
          db.run("INSERT INTO expenses (id, date, details, category, amount, created_at) SELECT id, date, details, category, amount, created_at FROM expenses_old", () => {
            db.run("DROP TABLE expenses_old", addMissingColumns);
          });
        });
      });
    } else if (!row) {
      db.run(fullSchema, addMissingColumns);
    } else {
      addMissingColumns();
    }
  });

  // Legacy PIN lock table. Kept so existing installs can migrate in the
  // browser; the single row is deleted after a successful migration.
  db.run(`
    CREATE TABLE IF NOT EXISTS app_lock (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      pin_hash TEXT NOT NULL,
      pin_salt TEXT NOT NULL DEFAULT '',
      recovery_hash TEXT NOT NULL,
      recovery_salt TEXT NOT NULL DEFAULT '',
      locked INTEGER NOT NULL DEFAULT 1
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT,
      password_hash TEXT NOT NULL,
      recovery_hash TEXT,
      created_at TEXT NOT NULL
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS personal_access_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      profile TEXT NOT NULL DEFAULT 'read' CHECK (profile IN ('read','write')),
      token_hash TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      last_used_at TEXT,
      revoked_at TEXT
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS idempotency_keys (
      token_id INTEGER NOT NULL,
      key TEXT NOT NULL,
      method TEXT NOT NULL,
      route TEXT NOT NULL,
      payload_hash TEXT NOT NULL,
      expense_id INTEGER,
      created_at TEXT NOT NULL,
      PRIMARY KEY (token_id, key)
    )
  `);

  // Migrate: add salt columns if missing (for existing DBs)
  db.all("PRAGMA table_info(app_lock)", (err, cols) => {
    if (err) return;
    const colNames = cols.map(c => c.name);
    if (!colNames.includes("pin_salt")) {
      db.run("ALTER TABLE app_lock ADD COLUMN pin_salt TEXT NOT NULL DEFAULT ''");
    }
    if (!colNames.includes("recovery_salt")) {
      db.run("ALTER TABLE app_lock ADD COLUMN recovery_salt TEXT NOT NULL DEFAULT ''");
    }
  });
  // Seed default categories if table is empty
  db.get("SELECT COUNT(*) AS cnt FROM categories", (err, row) => {
    if (!err && row && row.cnt === 0) {
      const defaults = [
        { name: "needs", color: "#10b981", sort_order: 1 },
        { name: "wants", color: "#f59e0b", sort_order: 2 },
        { name: "other", color: "#8b5cf6", sort_order: 3 },
      ];
      const stmt = db.prepare("INSERT INTO categories (name, color, sort_order) VALUES (?, ?, ?)");
      for (const c of defaults) stmt.run(c.name, c.color, c.sort_order);
      stmt.finalize();
    }
  });
});

// --- Legacy PIN hashing (PBKDF2 + salt, or old unsalted SHA-256) ---
// Kept only to verify existing app_lock rows during in-browser migration.
function hashPinSecure(pin, salt) {
  if (!salt) salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(pin, salt, 100000, 32, "sha256").toString("hex");
  return { hash, salt };
}

// Legacy fallback for old unsalted SHA-256 hashes (migration path)
function hashPinLegacy(pin) {
  return crypto.createHash("sha256").update(pin).digest("hex");
}

function safeTimingEqual(a, b) {
  const ab = Buffer.from(String(a), "utf8");
  const bb = Buffer.from(String(b), "utf8");
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

function verifyLegacySecret(value, storedHash, storedSalt) {
  if (typeof storedHash !== "string" || !storedHash) return false;
  try {
    if (storedSalt) {
      const { hash } = hashPinSecure(String(value), storedSalt);
      return safeTimingEqual(hash, storedHash);
    }
    return safeTimingEqual(hashPinLegacy(String(value)), storedHash);
  } catch (e) {
    return false;
  }
}

// --- Account credential hashing (bcryptjs, same cost as Workspace) ---
const BCRYPT_ROUNDS = 12;
// Fixed valid bcrypt hash used to equalize timing when no account exists.
// Not a credential and never matches a real password.
const DUMMY_HASH = "$2b$12$DuIFr3rU1QqnBqoGD7yHCOH2puMuj.6VaAXVGk97Y3wOwbKikCfcq";

async function hashPassword(value) {
  return bcrypt.hash(value, BCRYPT_ROUNDS);
}

async function comparePassword(value, hash) {
  try {
    return await bcrypt.compare(String(value), String(hash));
  } catch (e) {
    return false;
  }
}

function generateRecoveryCode() {
  // 16 uppercase hex characters (64 bits) — shown once, stored as a bcrypt hash.
  return crypto.randomBytes(8).toString("hex").toUpperCase();
}

function sessionIsAuthenticated(req, user, legacyLock) {
  if (!req.session) return false;
  if (user) {
    if (req.session.userId && Number(req.session.userId) === Number(user.id)) return true;
    // Sessions that proved the PIN before this upgrade stay valid and are
    // upgraded to an account session on their next request.
    if (req.session.authenticated === true) {
      req.session.userId = user.id;
      delete req.session.authenticated;
      return true;
    }
    return false;
  }
  return req.session.authenticated === true && !!legacyLock;
}

function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => (err ? reject(err) : resolve()));
  });
}

function saveSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((err) => (err ? reject(err) : resolve()));
  });
}

function credentialBlocked(req, res, action) {
  // Same in-memory 10 attempts/minute/IP policy as the old PIN endpoints,
  // applied separately to each credential action. Resets on server restart.
  if (!rateLimit(`${action}:${req.ip}`)) {
    res.status(429).json({ error: "Too many attempts. Please wait a minute." });
    return true;
  }
  return false;
}

// --- Personal access tokens (Work items 2-4) ---
function hashToken(raw) {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function bearerToken(req) {
  const h = req.headers["authorization"];
  if (typeof h !== "string") return null;
  const m = h.match(/^Bearer\s+(.+)$/i);
  if (!m) return null;
  const t = m[1].trim();
  if (!t) return null;
  return t;
}

function denyToken(res) {
  res.setHeader("Cache-Control", "no-store");
  return res.status(403).json({ error: "This token is not allowed to use this endpoint" });
}

function dbGetAsync(conn, sql, params) {
  return new Promise((resolve, reject) => {
    conn.get(sql, params, (err, row) => (err ? reject(err) : resolve(row)));
  });
}

function dbRunAsync(conn, sql, params) {
  return new Promise((resolve, reject) => {
    conn.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch((err) => {
      console.error("Request error:", err && err.message ? err.message : err);
      if (!res.headersSent) res.status(500).json({ error: "Server error." });
      else next(err);
    });
  };
}

const asyncMiddleware = asyncHandler;

async function getAccountUser() {
  return dbGetAsync(db, "SELECT id, username, password_hash, recovery_hash, created_at FROM users ORDER BY id LIMIT 1");
}

async function hasLegacyLock() {
  const row = await dbGetAsync(db, "SELECT id FROM app_lock WHERE id = 1");
  return !!row;
}

// Run a write transaction on the dedicated auth connection. Transactions are
// queued so two concurrent auth requests never interleave on one connection.
// Any error rolls the whole transaction back, so a failed migration leaves
// the PIN intact.
let authTxQueue = Promise.resolve();
function withAuthTransaction(work) {
  const run = authTxQueue.then(async () => {
    // Wait for the shared connection's startup schema queue before using the
    // separate transaction connection on a freshly created database.
    await dbGetAsync(db, "SELECT id FROM users LIMIT 1");
    await dbRunAsync(authTxDb, "BEGIN IMMEDIATE");
    try {
      const result = await work(authTxDb);
      await dbRunAsync(authTxDb, "COMMIT");
      return result;
    } catch (err) {
      try { await dbRunAsync(authTxDb, "ROLLBACK"); } catch (_) {}
      throw err;
    }
  });
  authTxQueue = run.catch(() => {});
  return run;
}

async function busyRetry(fn, attempts = 5) {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
      if (e && e.code === "SQLITE_BUSY") {
        await sleep(20 * (i + 1));
        continue;
      }
      throw e;
    }
  }
  throw lastErr;
}

// Fail-safe bearer auth. Runs before every route handler including
// /api/csrf-token, /api/session and the auth routes.
function tokenAuth(req, res, next) {
  const authHeader = req.headers["authorization"];
  if (authHeader === undefined || authHeader === null || authHeader === "") {
    return next();
  }
  const raw = bearerToken(req);
  if (!raw) {
    res.setHeader("Cache-Control", "no-store");
    const ip = req.ip || "unknown";
    rateLimit(`tokenfail:${ip}`, 60, 60 * 60 * 1000);
    return res.status(401).json({ error: "Invalid or revoked token" });
  }
  const tokenHash = hashToken(raw);
  db.get(
    "SELECT id, name, profile FROM personal_access_tokens WHERE token_hash = ? AND revoked_at IS NULL",
    [tokenHash],
    (err, row) => {
      res.setHeader("Cache-Control", "no-store");
      if (err || !row) {
        const ip = req.ip || "unknown";
        if (!rateLimit(`tokenfail:${ip}`, 60, 60 * 60 * 1000)) {
          return res.status(429).json({ error: "Too many invalid token attempts. Try again later." });
        }
        return res.status(401).json({ error: "Invalid or revoked token" });
      }
      if (!rateLimit(`token:${tokenHash}`, 300, 60 * 60 * 1000)) {
        return res.status(429).json({ error: "Token rate limit reached. Slow down and try again later." });
      }
      req.token = { id: row.id, name: row.name, profile: row.profile };
      req.tokenHash = tokenHash;
      // Fire-and-forget last-used update (never log raw token/hash material beyond hash lookup)
      db.run("UPDATE personal_access_tokens SET last_used_at = ? WHERE id = ?", [new Date().toISOString(), row.id], () => {});
      return next();
    }
  );
}

// Default-deny scope gate for token requests. Mounted at app root so
// req.path is the full pathname.
function tokenScopeGate(req, res, next) {
  if (!req.token) return next();
  const method = req.method;
  const p = req.path;
  const expenseId = /^\/api\/expenses\/\d+$/;

  if (method === "GET") {
    if (
      p === "/api/expenses" ||
      expenseId.test(p) ||
      p === "/api/reports" ||
      p === "/api/reports/cumulative" ||
      p === "/api/categories" ||
      p === "/api/suggestions" ||
      p === "/api/details" ||
      p === "/api/settings" ||
      p === "/api/currency-rates" ||
      p === "/api/charts" ||
      p === "/api/charts/average" ||
      p === "/api/export/csv"
    ) {
      return next();
    }
    return denyToken(res);
  }
  if (method === "POST") {
    if (p === "/api/expenses/check-duplicate") return next();
    if (p === "/api/expenses" && req.token.profile === "write") return next();
    return denyToken(res);
  }
  if (method === "PUT" || method === "DELETE") {
    if (expenseId.test(p) && req.token.profile === "write") return next();
    return denyToken(res);
  }
  return denyToken(res);
}

// Ensure token + token-management responses are never cached.
function tokenCacheHeaders(req, res, next) {
  if (req.token || (req.headers && req.headers["authorization"]) || req.path.startsWith("/api/tokens")) {
    res.setHeader("Cache-Control", "no-store");
  }
  return next();
}

app.use(express.json());

// --- Session & Auth middleware ---
// Persist session secret across restarts
const secretPath = path.join(dataDir, ".session-secret");
let SESSION_SECRET;
if (fs.existsSync(secretPath)) {
  SESSION_SECRET = fs.readFileSync(secretPath, "utf8").trim();
} else {
  SESSION_SECRET = crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(secretPath, SESSION_SECRET, "utf8");
}

// --- Persistent session store (survives restarts and deploys) ---
// Sessions are kept in the app database. Only a SHA-256 of the session id is stored,
// so a copied database file cannot be used to hijack a login.
class SqliteSessionStore extends session.Store {
  constructor(database) {
    super();
    this.db = database;
    // Chain the statements: sqlite3 may otherwise run them in parallel on one connection.
    this.db.run("CREATE TABLE IF NOT EXISTS sessions (sid_hash TEXT PRIMARY KEY, sess TEXT NOT NULL, expires INTEGER NOT NULL)", (err) => {
      if (err) return console.error("session table:", err.message);
      this.db.run("CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires)", (err2) => {
        if (err2) return console.error("session index:", err2.message);
        this.purge();
      });
    });
    this.timer = setInterval(() => this.purge(), 15 * 60 * 1000);
    this.timer.unref();
  }
  static key(sid) { return crypto.createHash("sha256").update(String(sid)).digest("hex"); }
  static expiry(sess) {
    const e = sess && sess.cookie && sess.cookie.expires ? new Date(sess.cookie.expires).getTime() : NaN;
    return Number.isFinite(e) ? e : Date.now() + 7 * 24 * 60 * 60 * 1000;
  }
  purge() {
    this.db.run("DELETE FROM sessions WHERE expires < ?", [Date.now()], (err) => {
      if (err) console.error("session purge:", err.message);
    });
  }
  get(sid, cb) {
    this.db.get("SELECT sess, expires FROM sessions WHERE sid_hash = ?", [SqliteSessionStore.key(sid)], (err, row) => {
      if (err) return cb(err);
      if (!row) return cb(null, null);
      if (row.expires < Date.now()) return this.destroy(sid, () => cb(null, null));
      try { cb(null, JSON.parse(row.sess)); } catch (e) { cb(e); }
    });
  }
  set(sid, sess, cb) {
    this.db.run("INSERT OR REPLACE INTO sessions (sid_hash, sess, expires) VALUES (?, ?, ?)",
      [SqliteSessionStore.key(sid), JSON.stringify(sess), SqliteSessionStore.expiry(sess)], (err) => { if (cb) cb(err || null); });
  }
  touch(sid, sess, cb) {
    this.db.run("UPDATE sessions SET expires = ? WHERE sid_hash = ?",
      [SqliteSessionStore.expiry(sess), SqliteSessionStore.key(sid)], (err) => { if (cb) cb(err || null); });
  }
  destroy(sid, cb) {
    this.db.run("DELETE FROM sessions WHERE sid_hash = ?", [SqliteSessionStore.key(sid)], (err) => { if (cb) cb(err || null); });
  }
}

// Optional reverse-proxy settings, off unless set in the environment:
//   TRUST_PROXY=1        trust one proxy hop (nginx) so req.ip is the real client address
//   COOKIE_SECURE=auto   mark the session cookie Secure when the request arrived over HTTPS
//                        (needs TRUST_PROXY and nginx sending X-Forwarded-Proto); "true" forces it
if (process.env.TRUST_PROXY) {
  const tp = process.env.TRUST_PROXY;
  app.set("trust proxy", /^\d+$/.test(tp) ? Number(tp) : tp === "true" ? true : tp);
}
const cookieSecure = process.env.COOKIE_SECURE === "auto" ? "auto" : process.env.COOKIE_SECURE === "true";

// Express-session writes only Expires for connect.sid. iOS Home Screen web
// apps have intermittently dropped/reverted Expires-only session cookies;
// append Max-Age (computed from Expires) so the cookie is explicitly persistent
// and matches the working apps. Also covers clearCookie (Max-Age=0).
function sessionCookieMaxAge(value) {
  const add = (header) => {
    if (typeof header !== "string" || !/^connect\.sid=/.test(header)) return header;
    if (/;\s*Max-Age=/i.test(header)) return header;
    const match = /;\s*Expires=([^;]+)/i.exec(header);
    const expires = match ? Date.parse(match[1]) : NaN;
    if (!Number.isFinite(expires)) return header;
    return `${header}; Max-Age=${Math.max(0, Math.floor((expires - Date.now()) / 1000))}`;
  };
  return Array.isArray(value) ? value.map(add) : add(value);
}
app.use((req, res, next) => {
  const original = res.setHeader;
  res.setHeader = function setHeaderWithSessionAge(name, value) {
    if (String(name).toLowerCase() === "set-cookie") value = sessionCookieMaxAge(value);
    return original.call(this, name, value);
  };
  next();
});

app.use(session({
  store: new SqliteSessionStore(db),
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: cookieSecure,
    sameSite: "strict",
    maxAge: 7 * 24 * 60 * 60 * 1000 // 1 week
  }
}));

// --- CSRF Protection ---
// Exempt paths that need to work before auth or before the frontend has a token
const CSRF_EXEMPT_PATHS = [
  "/api/setup",
  "/api/login",
  "/api/auth/migrate",
  "/api/auth/recovery",
  "/api/csrf-token"
];

// Initialize CSRF only for authenticated sessions. Unauthenticated/static
// requests must not create anonymous sessions or emit Set-Cookie: asset and
// manifest fetches without cookies were creating hundreds of junk rows and
// noisy Set-Cookie headers on iOS web apps.
function csrfTokenMiddleware(req, res, next) {
  if (req.session && (req.session.userId || req.session.authenticated === true) && !req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString("hex");
  }
  next();
}

// Validate CSRF token on state-changing requests
function csrfProtectionMiddleware(req, res, next) {
  // Token clients carry the bearer secret instead of a session CSRF token
  if (req.token) return next();
  // Only check POST, PUT, PATCH, DELETE
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) return next();

  // Exempt certain paths
  if (CSRF_EXEMPT_PATHS.includes(req.path)) return next();

  // Token-management routes decide auth themselves (401 when signed out,
  // 403 when no account). Let unauthenticated requests through so they get
  // the correct auth status instead of a CSRF 403.
  if (req.path.startsWith("/api/tokens") && (!req.session || (req.session.authenticated !== true && !req.session.userId))) {
    return next();
  }

  // For requests with Content-Type: application/json, check X-CSRF-Token header
  const token = req.headers["x-csrf-token"];
  if (!token || token !== req.session.csrfToken) {
    return res.status(403).json({ error: "Invalid CSRF token. Please refresh and try again." });
  }
  next();
}

function authMiddleware(req, res, next) {
  // Token requests: scope gate already decided. Never serve HTML/auth page.
  if (req.token) {
    if (req.path.startsWith("/api/")) return next();
    return denyToken(res);
  }
  const openPaths = [
    "/api/session",
    "/api/version",
    "/api/setup",
    "/api/login",
    "/api/auth/migrate",
    "/api/auth/recovery",
    "/api/csrf-token",
    "/manifest.json",
    "/sw.js",
    "/styles.css",
    "/app.js",
    "/shortcuts.js",
    "/chart.min.js",
    "/favicon.svg",
    "/favicon-32.png",
    "/favicon-16.png",
    "/favicon-32x32.png",
    "/favicon-16x16.png",
    "/apple-touch-icon.png",
    "/icon-192.png",
    "/icon-512.png"
  ];

  if (openPaths.includes(req.path)) {
    return next();
  }
  // Self-hosted fonts must load on the sign-in page itself
  if (req.path.startsWith("/fonts/")) {
    return next();
  }
  // Token management decides its own 401/403 (requires session + configured account).
  if (req.path === "/api/tokens" || req.path.startsWith("/api/tokens/")) {
    return next();
  }

  return Promise.resolve().then(async () => {
    const user = await getAccountUser();
    const legacyLock = user ? false : await hasLegacyLock();
    if (sessionIsAuthenticated(req, user, legacyLock)) {
      return next();
    }
    if (req.path.startsWith("/api/")) {
      return res.status(401).json({ error: "Unauthorized. Please sign in first." });
    }
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Auth-Page", "1");
    return res.send(getAuthPage());
  }).catch((err) => {
    console.error("Auth middleware error:", err && err.message ? err.message : err);
    if (req.path.startsWith("/api/")) return res.status(500).json({ error: "DB error" });
    return res.status(500).send("Server error");
  });
}

function getAuthPage() {
  const APP_NAME = "Spend Less";
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<title>${APP_NAME} — Sign in</title>
<link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
<link rel="icon" href="/favicon-16.png" sizes="16x16" type="image/png">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="manifest" href="/manifest.json">
<meta name="theme-color" content="#f5efe6">
<link rel="preload" href="/fonts/fraunces-latin-var.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/outfit-latin-var.woff2" as="font" type="font/woff2" crossorigin>
<script>
(function(){
  try {
    var s = localStorage.getItem("theme-preference");
    var theme = s === "dark" ? "dark" : s === "light" ? "light" : (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    document.documentElement.setAttribute("data-theme", theme);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute("content", theme === "dark" ? "#000000" : "#f5efe6");
  } catch (e) {}
})();
</script>
<style>
  @font-face { font-family: 'Fraunces'; font-style: normal; font-weight: 100 900; font-display: swap; src: url('/fonts/fraunces-latin-var.woff2') format('woff2'); }
  @font-face { font-family: 'Outfit'; font-style: normal; font-weight: 300 700; font-display: swap; src: url('/fonts/outfit-latin-var.woff2') format('woff2'); }
  :root {
    --bg: #f5efe6; --surface: #fdfbf7; --elevated: #fcfcfc; --text: #2c241b;
    --text-secondary: #6b5c4c; --text-faint: #9a8a7a; --border: #e8ddd0;
    --accent: #111111; --accent-glow: rgba(44,36,27,0.11); --red: #c53030;
  }
  [data-theme="dark"] {
    --bg: #000000; --surface: #141414; --elevated: #1c1c1c; --text: #e4e4e4;
    --text-secondary: #a0a0a0; --text-faint: #737373; --border: #2a2a2a;
    --accent: #f5f5f5; --accent-glow: rgba(255,255,255,0.10); --red: #f87171;
  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) {
      --bg: #000000; --surface: #141414; --elevated: #1c1c1c; --text: #e4e4e4;
      --text-secondary: #a0a0a0; --text-faint: #737373; --border: #2a2a2a;
      --accent: #f5f5f5; --accent-glow: rgba(255,255,255,0.10); --red: #f87171;
    }
  }
  *, *::before, *::after { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    font-family: 'Outfit', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    background: var(--bg); color: var(--text); min-height: 100vh; min-height: 100dvh;
    display: flex; align-items: center; justify-content: center; padding: 16px;
    -webkit-font-smoothing: antialiased; overflow-x: hidden;
  }
  [hidden] { display: none !important; }
  .auth-card {
    width: 100%; max-width: 380px; background: var(--surface);
    border: 1px solid var(--border); border-radius: 14px; padding: 30px 26px;
    box-shadow: var(--shadow-card, 0 1px 2px rgba(0,0,0,0.05));
  }
  h1 {
    font-family: 'Fraunces', Georgia, serif; font-size: 1.25rem; font-weight: 700;
    margin: 0 0 8px; color: var(--text); text-align: center; letter-spacing: -0.01em;
  }
  .subtitle {
    color: var(--text-faint); font-size: 0.78rem; line-height: 1.45;
    margin: 0 0 18px; text-align: center;
  }
  label {
    display: block; font-size: 0.72rem; color: var(--text-secondary);
    margin: 12px 0 4px; text-align: left;
  }
  input[type="text"], input[type="password"] {
    display: block; width: 100%; min-height: 42px; padding: 10px 12px;
    border: 1px solid var(--border); border-radius: 6px; background: var(--elevated);
    color: var(--text); font-family: inherit; font-size: 1rem; outline: none;
    transition: border-color 0.15s, box-shadow 0.15s;
  }
  input:focus { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent-glow); }
  .pw-wrap { position: relative; }
  .pw-wrap input { padding-right: 62px; }
  .pw-toggle {
    position: absolute; right: 4px; top: 50%; transform: translateY(-50%);
    background: transparent; border: none; color: var(--text-secondary);
    font-family: inherit; font-size: 0.7rem; font-weight: 600; cursor: pointer;
    padding: 8px 8px; min-height: 36px; min-width: 48px;
  }
  .pw-toggle:hover { color: var(--text); }
  .primary {
    width: 100%; margin-top: 18px; padding: 10px 16px; min-height: 42px;
    background: var(--accent); color: var(--surface); border: none; border-radius: 6px;
    font-family: inherit; font-size: 0.82rem; font-weight: 600; cursor: pointer;
    transition: opacity 0.15s;
  }
  .primary:hover { opacity: 0.85; }
  .primary:disabled { opacity: 0.5; cursor: not-allowed; }
  .secondary {
    width: 100%; margin-top: 8px; padding: 9px 16px; min-height: 40px;
    background: transparent; color: var(--text-secondary); border: 1px solid var(--border);
    border-radius: 6px; font-family: inherit; font-size: 0.78rem; font-weight: 600; cursor: pointer;
  }
  .secondary:hover { color: var(--text); border-color: var(--accent); }
  .error { color: var(--red); font-size: 0.74rem; margin: 10px 0 0; min-height: 1.1em; text-align: center; }
  .hint { color: var(--text-faint); font-size: 0.68rem; margin: 6px 0 0; }
  .link-row { font-size: 0.74rem; margin: 12px 0 0; text-align: center; }
  .link-row a { color: var(--accent); font-weight: 600; text-decoration: none; }
  .link-row a:hover { text-decoration: underline; }
  .recovery-code {
    display: block; font-family: 'SF Mono', 'Fira Code', monospace; font-size: 1.05rem;
    font-weight: 700; letter-spacing: 0.08em; word-break: break-all; text-align: center;
    background: var(--elevated); border: 1px dashed var(--border); border-radius: 6px;
    padding: 12px; margin: 14px 0; color: var(--accent); user-select: all;
  }
  .loading { text-align: center; color: var(--text-faint); font-size: 0.82rem; padding: 12px 0; }
  @media (max-width: 420px) { .auth-card { padding: 24px 18px; } }
</style>
</head>
<body>
<main class="auth-card">
  <div id="loading-view" class="loading">Loading…</div>

  <form id="setup-form" class="view" hidden novalidate>
    <h1>Create your account</h1>
    <p class="subtitle">Set up the username and password you'll use to sign in to ${APP_NAME}.</p>
    <label for="setup-username">Username</label>
    <input type="text" id="setup-username" name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="50" required />
    <label for="setup-password">Password</label>
    <div class="pw-wrap">
      <input type="password" id="setup-password" name="password" autocomplete="new-password" maxlength="200" required />
      <button type="button" class="pw-toggle" data-target="setup-password" aria-label="Show password">Show</button>
    </div>
    <label for="setup-confirm">Confirm password</label>
    <div class="pw-wrap">
      <input type="password" id="setup-confirm" name="confirm" autocomplete="new-password" maxlength="200" required />
      <button type="button" class="pw-toggle" data-target="setup-confirm" aria-label="Show password">Show</button>
    </div>
    <p class="hint">At least 8 characters.</p>
    <button type="submit" class="primary" id="setup-submit">Create account</button>
    <p class="error" role="alert" aria-live="assertive" id="setup-error"></p>
  </form>

  <form id="migrate-form" class="view" hidden novalidate>
    <h1>Migrate your account</h1>
    <p class="subtitle">${APP_NAME} now uses a username and password instead of a PIN. Enter your current PIN and choose your new sign-in.</p>
    <div id="migrate-pin-group">
      <label for="migrate-pin">Current PIN</label>
      <input type="password" id="migrate-pin" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" />
    </div>
    <div id="migrate-recovery-group" hidden>
      <label for="migrate-recovery">Recovery code</label>
      <input type="text" id="migrate-recovery" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" />
    </div>
    <p class="link-row"><a href="#" id="migrate-toggle">Forgot PIN? Use recovery code</a></p>
    <label for="migrate-username">Username</label>
    <input type="text" id="migrate-username" name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="50" required />
    <label for="migrate-password">New password</label>
    <div class="pw-wrap">
      <input type="password" id="migrate-password" name="password" autocomplete="new-password" maxlength="200" required />
      <button type="button" class="pw-toggle" data-target="migrate-password" aria-label="Show password">Show</button>
    </div>
    <label for="migrate-confirm">Confirm password</label>
    <div class="pw-wrap">
      <input type="password" id="migrate-confirm" name="confirm" autocomplete="new-password" maxlength="200" required />
      <button type="button" class="pw-toggle" data-target="migrate-confirm" aria-label="Show password">Show</button>
    </div>
    <p class="hint">At least 8 characters.</p>
    <button type="submit" class="primary" id="migrate-submit">Migrate account</button>
    <p class="error" role="alert" aria-live="assertive" id="migrate-error"></p>
  </form>

  <form id="login-form" class="view" hidden novalidate>
    <h1>Sign in</h1>
    <p class="subtitle">Sign in to ${APP_NAME}.</p>
    <label for="login-username">Username</label>
    <input type="text" id="login-username" name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="50" required />
    <label for="login-password">Password</label>
    <div class="pw-wrap">
      <input type="password" id="login-password" name="password" autocomplete="current-password" maxlength="200" required />
      <button type="button" class="pw-toggle" data-target="login-password" aria-label="Show password">Show</button>
    </div>
    <button type="submit" class="primary" id="login-submit">Sign in</button>
    <p class="error" role="alert" aria-live="assertive" id="login-error"></p>
    <p class="link-row"><a href="#" id="login-forgot">Forgot password?</a></p>
  </form>

  <form id="recovery-form" class="view" hidden novalidate>
    <h1>Reset password</h1>
    <p class="subtitle">Enter your username and recovery code, then choose a new password.</p>
    <label for="recovery-username">Username</label>
    <input type="text" id="recovery-username" name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="50" required />
    <label for="recovery-code-input">Recovery code</label>
    <input type="text" id="recovery-code-input" name="recoveryCode" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" required />
    <label for="recovery-password">New password</label>
    <div class="pw-wrap">
      <input type="password" id="recovery-password" name="password" autocomplete="new-password" maxlength="200" required />
      <button type="button" class="pw-toggle" data-target="recovery-password" aria-label="Show password">Show</button>
    </div>
    <label for="recovery-confirm">Confirm password</label>
    <div class="pw-wrap">
      <input type="password" id="recovery-confirm" name="confirm" autocomplete="new-password" maxlength="200" required />
      <button type="button" class="pw-toggle" data-target="recovery-confirm" aria-label="Show password">Show</button>
    </div>
    <p class="hint">At least 8 characters.</p>
    <button type="submit" class="primary" id="recovery-submit">Reset password</button>
    <p class="error" role="alert" aria-live="assertive" id="recovery-error"></p>
    <p class="link-row"><a href="#" id="recovery-back">Back to sign in</a></p>
  </form>

  <div id="result-view" class="view" hidden>
    <h1>Save your recovery code</h1>
    <p class="subtitle">This is the only time this code will be shown. You won't see it again — save it somewhere safe. You'll need it if you forget your password.</p>
    <code id="recovery-code" class="recovery-code"></code>
    <button type="button" class="secondary" id="copy-recovery">Copy code</button>
    <p class="hint" id="copy-status" role="status"></p>
    <button type="button" class="primary" id="continue-btn">I've saved it — continue</button>
  </div>
</main>
<script>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  function show(id) {
    var views = document.querySelectorAll(".view");
    for (var i = 0; i < views.length; i++) views[i].hidden = views[i].id !== id;
    $("loading-view").hidden = true;
  }
  function setError(id, msg) { $(id).textContent = msg || ""; }
  function setBusy(btn, busy, busyLabel) {
    if (busy) {
      btn.dataset.label = btn.textContent;
      btn.textContent = busyLabel;
      btn.disabled = true;
    } else {
      if (btn.dataset.label) btn.textContent = btn.dataset.label;
      btn.disabled = false;
    }
  }
  async function postJson(url, body) {
    try {
      var res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body || {})
      });
      var data = {};
      try { data = await res.json(); } catch (e) {}
      return { ok: res.ok, status: res.status, data: data };
    } catch (e) {
      return { ok: false, status: 0, data: { error: "Network error. Check your connection and try again." } };
    }
  }
  function showRecovery(code) {
    $("recovery-code").textContent = code || "";
    $("copy-status").textContent = "";
    $("continue-btn").textContent = "I've saved it — continue";
    show("result-view");
  }

  // Show/hide password toggles
  var toggles = document.querySelectorAll(".pw-toggle");
  for (var t = 0; t < toggles.length; t++) {
    toggles[t].addEventListener("click", function () {
      var input = $(this.getAttribute("data-target"));
      if (!input) return;
      var showPw = input.type === "password";
      input.type = showPw ? "text" : "password";
      this.textContent = showPw ? "Hide" : "Show";
      this.setAttribute("aria-label", showPw ? "Hide password" : "Show password");
    });
  }

  // Migration: PIN vs recovery code
  var migrationUsesRecovery = false;
  $("migrate-toggle").addEventListener("click", function (e) {
    e.preventDefault();
    migrationUsesRecovery = !migrationUsesRecovery;
    $("migrate-pin-group").hidden = migrationUsesRecovery;
    $("migrate-recovery-group").hidden = !migrationUsesRecovery;
    $("migrate-toggle").textContent = migrationUsesRecovery ? "Use PIN instead" : "Forgot PIN? Use recovery code";
    setError("migrate-error", "");
    (migrationUsesRecovery ? $("migrate-recovery") : $("migrate-pin")).focus();
  });

  $("login-forgot").addEventListener("click", function (e) {
    e.preventDefault();
    setError("login-error", "");
    setError("recovery-error", "");
    show("recovery-form");
    $("recovery-username").focus();
  });
  $("recovery-back").addEventListener("click", function (e) {
    e.preventDefault();
    setError("recovery-error", "");
    show("login-form");
    $("login-username").focus();
  });

  $("setup-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    var btn = $("setup-submit");
    setError("setup-error", "");
    setBusy(btn, true, "Creating account…");
    var r = await postJson("/api/setup", {
      username: $("setup-username").value,
      password: $("setup-password").value,
      confirm: $("setup-confirm").value
    });
    setBusy(btn, false);
    if (r.ok) showRecovery(r.data.recoveryCode);
    else setError("setup-error", r.data.error || "Could not create account.");
  });

  $("migrate-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    var btn = $("migrate-submit");
    setError("migrate-error", "");
    var body = {
      username: $("migrate-username").value,
      password: $("migrate-password").value,
      confirm: $("migrate-confirm").value
    };
    if (migrationUsesRecovery) body.recoveryCode = $("migrate-recovery").value;
    else body.pin = $("migrate-pin").value;
    setBusy(btn, true, "Migrating…");
    var r = await postJson("/api/auth/migrate", body);
    setBusy(btn, false);
    if (r.ok) showRecovery(r.data.recoveryCode);
    else setError("migrate-error", r.data.error || "Incorrect PIN or recovery code.");
  });

  $("login-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    var btn = $("login-submit");
    setError("login-error", "");
    setBusy(btn, true, "Signing in…");
    var r = await postJson("/api/login", {
      username: $("login-username").value,
      password: $("login-password").value
    });
    if (r.ok) { window.location.reload(); return; }
    setBusy(btn, false);
    setError("login-error", r.data.error || "Incorrect username or password.");
  });

  $("recovery-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    var btn = $("recovery-submit");
    setError("recovery-error", "");
    setBusy(btn, true, "Resetting…");
    var r = await postJson("/api/auth/recovery", {
      username: $("recovery-username").value,
      recoveryCode: $("recovery-code-input").value,
      password: $("recovery-password").value,
      confirm: $("recovery-confirm").value
    });
    if (r.ok) { showRecovery(r.data.recoveryCode); setBusy(btn, false); return; }
    setBusy(btn, false);
    setError("recovery-error", r.data.error || "Invalid username or recovery code.");
  });

  $("copy-recovery").addEventListener("click", async function () {
    var code = $("recovery-code").textContent || "";
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        var range = document.createRange();
        range.selectNodeContents($("recovery-code"));
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        document.execCommand("copy");
      }
      $("copy-status").textContent = "Copied.";
    } catch (e) {
      $("copy-status").textContent = "Could not copy automatically — select the code and copy it manually.";
    }
  });
  $("continue-btn").addEventListener("click", function () { window.location.reload(); });

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(function () {});
  }

  (async function init() {
    let session = null;
    try {
      var res = await fetch("/api/session");
      if (res.ok) session = await res.json();
    } catch (e) {}
    if (!session) {
      show("login-form");
      setError("login-error", "Could not reach the server. Reload to try again.");
      return;
    }
    if (session.authenticated && !session.needsMigration) { window.location.reload(); return; }
    if (session.needsSetup) {
      show("setup-form");
      $("setup-username").focus();
    } else if (session.needsMigration) {
      show("migrate-form");
      $("migrate-pin").focus();
    } else {
      show("login-form");
      $("login-username").focus();
    }
  })();
})();
</script>
</body>
</html>`;
}


app.use(tokenAuth);
app.use(tokenCacheHeaders);
app.use(tokenScopeGate);
app.use(csrfTokenMiddleware);

// CSRF token endpoint — returns the current session's CSRF token
// Must be registered after csrfTokenMiddleware so the token is initialized.
// The token scope gate runs before this handler so bearer requests are denied here.
app.get("/api/csrf-token", (req, res) => {
  return res.json({ token: req.session.csrfToken || "" });
});

app.use(csrfProtectionMiddleware);
app.use(authMiddleware);
app.use(compression());
app.get("/api/version", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ version: VERSION });
});

app.get(["/", "/index.html"], (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.type("html").send(INDEX_HTML);
});

app.use(express.static(path.join(__dirname, "public"), {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith(".html")) {
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    } else if (filePath.endsWith(".js") || filePath.endsWith(".css")) {
      res.setHeader("Cache-Control", "public, no-cache");
    } else if (filePath.endsWith(".woff2") || filePath.endsWith(".woff")) {
      res.setHeader("Cache-Control", "public, max-age=604800");
    } else if (/\.(png|svg|ico|webp)$/i.test(filePath) || filePath.endsWith("manifest.json")) {
      res.setHeader("Cache-Control", "public, max-age=86400");
    }
  }
}));

function isValidDate(v) {
  return /^\d{4}-\d{2}-\d{2}$/.test(v);
}

function isValidCategory(v, callback) {
  db.get("SELECT id FROM categories WHERE name = ?", [v], (err, row) => {
    callback(!err && !!row);
  });
}

// --- Categories API ---

app.get("/api/categories", (req, res) => {
  db.all("SELECT id, name, color, sort_order FROM categories ORDER BY sort_order ASC, id ASC", (err, rows) => {
    if (err) return res.status(500).json({ error: "Failed to fetch categories." });
    return res.json(rows);
  });
});

app.post("/api/categories", (req, res) => {
  const { name, color } = req.body;
  if (!name || typeof name !== "string" || !name.trim()) {
    return res.status(400).json({ error: "Category name is required." });
  }
  const cleanName = name.trim().toLowerCase();
  if (cleanName.length > 30) {
    return res.status(400).json({ error: "Category name too long (max 30 chars)." });
  }

  db.get("SELECT COUNT(*) AS cnt FROM categories", (err, row) => {
    if (err) return res.status(500).json({ error: "DB error." });
    if (row.cnt >= 15) return res.status(400).json({ error: "Maximum 15 categories allowed." });

    const sortOrder = row.cnt + 1;
    db.run("INSERT INTO categories (name, color, sort_order) VALUES (?, ?, ?)", [cleanName, color || "#6b7280", sortOrder], function(insertErr) {
      if (insertErr) {
        if (insertErr.message.includes("UNIQUE")) return res.status(400).json({ error: "Category already exists." });
        return res.status(500).json({ error: "Failed to add category." });
      }
      return res.json({ id: this.lastID, name: cleanName, color: color || "#6b7280", sort_order: sortOrder });
    });
  });
});

app.put("/api/categories/:id", (req, res) => {
  const { id } = req.params;
  const { name, color } = req.body;
  if (!name || typeof name !== "string" || !name.trim()) {
    return res.status(400).json({ error: "Category name is required." });
  }
  const cleanName = name.trim().toLowerCase();

  // Get old name to update expenses
  db.get("SELECT name FROM categories WHERE id = ?", [id], (err, row) => {
    if (err) return res.status(500).json({ error: "DB error." });
    if (!row) return res.status(404).json({ error: "Category not found." });

    const oldName = row.name;
    db.serialize(() => {
      db.run("BEGIN TRANSACTION");
      db.run("UPDATE categories SET name = ?, color = ? WHERE id = ?", [cleanName, color || "#6b7280", id], function(updateErr) {
        if (updateErr) {
          db.run("ROLLBACK");
          if (updateErr.message.includes("UNIQUE")) return res.status(400).json({ error: "Category name already exists." });
          return res.status(500).json({ error: "Failed to update category." });
        }
        // Update all expenses with old category name
        if (oldName !== cleanName) {
          db.run("UPDATE expenses SET category = ? WHERE category = ?", [cleanName, oldName], (expErr) => {
            if (expErr) {
              db.run("ROLLBACK");
              return res.status(500).json({ error: "Failed to update expenses." });
            }
            db.run("COMMIT");
            return res.json({ success: true });
          });
        } else {
          db.run("COMMIT");
          return res.json({ success: true });
        }
      });
    });
  });
});

app.delete("/api/categories/:id", (req, res) => {
  const { id } = req.params;
  db.get("SELECT name FROM categories WHERE id = ?", [id], (err, row) => {
    if (err) return res.status(500).json({ error: "DB error." });
    if (!row) return res.status(404).json({ error: "Category not found." });

    // Check if expenses use this category
    db.get("SELECT COUNT(*) AS cnt FROM expenses WHERE category = ?", [row.name], (cntErr, cntRow) => {
      if (cntErr) return res.status(500).json({ error: "DB error." });
      if (cntRow.cnt > 0) return res.status(400).json({ error: `Cannot delete: ${cntRow.cnt} expense(s) are using this category. Reassign them first using the "Batch Category" option under "Filters & Batch Actions" on the Tracker tab.` });

      db.run("DELETE FROM categories WHERE id = ?", [id], function(delErr) {
        if (delErr) return res.status(500).json({ error: "Failed to delete category." });
        return res.json({ success: true });
      });
    });
  });
});

app.patch("/api/categories/reorder", (req, res) => {
  const { order } = req.body; // array of category ids in desired order
  if (!Array.isArray(order)) return res.status(400).json({ error: "order must be an array of ids." });

  db.serialize(() => {
    const stmt = db.prepare("UPDATE categories SET sort_order = ? WHERE id = ?");
    for (let i = 0; i < order.length; i++) {
      stmt.run(i + 1, order[i]);
    }
    stmt.finalize((err) => {
      if (err) return res.status(500).json({ error: "Failed to reorder categories." });
      return res.json({ success: true });
    });
  });
});
// --- Suggestions API (dominant category + amount for a given item) ---
app.get("/api/suggestions", (req, res) => {
  const { item } = req.query;

  if (!item || typeof item !== "string" || !item.trim()) {
    return res.json({ category: null, amount: null });
  }

  const q = item.trim().toLowerCase();
  const likeTerm = `%${q}%`;

  // Category: fuzzy match (LIKE) since items stay in the same category
  const catSql = `
    SELECT category, COUNT(*) AS freq
    FROM expenses
    WHERE LOWER(details) LIKE ?
    GROUP BY category
    ORDER BY freq DESC
    LIMIT 1
  `;

  // Amount: exact match only
  const amtSql = `
    SELECT amount, COUNT(*) AS freq
    FROM expenses
    WHERE LOWER(details) = ?
    GROUP BY amount
    ORDER BY freq DESC
    LIMIT 1
  `;

  db.get(catSql, [likeTerm], (catErr, catRow) => {
    if (catErr) {
      return res.json({ category: null, amount: null });
    }

    db.get(amtSql, [q], (amtErr, amtRow) => {
      if (amtErr) {
        return res.json({
          category: catRow ? catRow.category : null,
          amount: null
        });
      }

      return res.json({
        category: catRow ? catRow.category : null,
        amount: amtRow ? amtRow.amount : null
      });
    });
  });
});

// --- Idempotent create helpers (tokens only, Work item 4) ---
let idemMutex = Promise.resolve();
function runIdemExclusive(fn) {
  const p = idemMutex.then(fn, fn);
  idemMutex = p.catch(() => {});
  return p;
}

function getIdempotencyKey(req) {
  const h = req.headers["idempotency-key"];
  const b = req.body && req.body.idempotency_key;
  const raw = h !== undefined ? h : b;
  if (raw === undefined || raw === null) {
    return { missing: true };
  }
  if (typeof raw !== "string" || !raw.trim() || raw.trim().length > 200) return { invalid: true };
  return { key: raw.trim() };
}

function fingerprintCreatePayload(body) {
  // Strict numeric validation first: garbage/null must never collapse.
  const num = (v, field) => {
    if (v === undefined || v === null) return null;
    // Empty-string behaves like the existing route (Number('') === 0); keep parity.
    const n = Number(v);
    if (!Number.isFinite(n)) {
      const e = new Error(field);
      e.status = 400;
      throw e;
    }
    return n;
  };
  const amount = num(body.amount, "amount");
  if (amount === null || !Number.isFinite(amount)) {
    const e = new Error("amount");
    e.status = 400;
    throw e;
  }
  const original_amount = body.original_amount === undefined ? null : num(body.original_amount, "original_amount");
  const exchange_rate = body.exchange_rate === undefined ? undefined : num(body.exchange_rate, "exchange_rate");
  // Note: exchange_rate missing -> null for canonical stability
  const canon = {
    amount,
    category: body.category !== undefined ? body.category : null,
    date: body.date !== undefined ? body.date : null,
    details: body.details !== undefined ? body.details : null,
    exchange_rate: exchange_rate === undefined ? null : exchange_rate,
    note: body.note !== undefined ? body.note : null,
    original_amount,
    original_currency: body.original_currency !== undefined ? body.original_currency : null,
  };
  const sorted = {};
  for (const k of Object.keys(canon).sort()) sorted[k] = canon[k];
  return crypto.createHash("sha256").update(JSON.stringify(sorted)).digest("hex");
}

async function idemGet(sql, params) {
  return busyRetry(() => dbGetAsync(idemDb, sql, params));
}
async function idemRun(sql, params) {
  return busyRetry(() => dbRunAsync(idemDb, sql, params));
}

app.post("/api/expenses", (req, res) => {
  // Token path: atomic + idempotent (key required)
  if (req.token) {
    const k = getIdempotencyKey(req);
    if (k.missing) {
      return res.status(400).json({ error: "Idempotency-Key header is required for API creates" });
    }
    if (k.invalid) {
      return res.status(400).json({ error: "Invalid idempotency key" });
    }
    const idemKey = k.key;
    let payloadHash;
    try {
      payloadHash = fingerprintCreatePayload(req.body || {});
    } catch (e) {
      const field = e && e.status === 400 && e.message ? e.message : null;
      if (field) return res.status(400).json({ error: `Invalid numeric field: ${field}. Must be a finite number.` });
      return res.status(400).json({ error: "Amount must be a valid number." });
    }
    const { date, details, category, amount, original_amount, original_currency, exchange_rate, note } = req.body || {};

    runIdemExclusive(async () => {
      try {
        await idemRun("BEGIN IMMEDIATE", []);
      } catch (e) {
        if (e && e.code === "SQLITE_BUSY") {
          res.status(503).json({ error: "Database busy, retry" });
          return;
        }
        res.status(500).json({ error: "Failed to save expense." });
        return;
      }
      try {
        const claim = await idemGet("SELECT token_id, key, method, route, payload_hash, expense_id FROM idempotency_keys WHERE token_id = ? AND key = ?", [req.token.id, idemKey]);
        if (claim) {
          if (claim.method !== "POST" || claim.route !== "/api/expenses" || claim.payload_hash !== payloadHash) {
            await idemRun("ROLLBACK", []).catch(() => {});
            res.status(409).json({ error: "Idempotency key reused with a different payload" });
            return;
          }
          if (claim.expense_id == null) {
            // Should not persist (claim+expense commit atomically); clean up and retry as new.
            await idemRun("DELETE FROM idempotency_keys WHERE token_id = ? AND key = ?", [req.token.id, idemKey]).catch(() => {});
            await idemRun("ROLLBACK", []).catch(() => {});
            // Fall through to fresh create in a new transaction
          } else {
            const existing = await idemGet("SELECT id FROM expenses WHERE id = ?", [claim.expense_id]).catch(() => null);
            await idemRun("ROLLBACK", []).catch(() => {});
            if (existing) {
              res.json({ id: claim.expense_id, deduplicated: true });
              return;
            }
            res.json({ id: claim.expense_id, deduplicated: true, deleted: true });
            return;
          }
          // Fresh create after stale-null cleanup: new transaction
          try {
            await idemRun("BEGIN IMMEDIATE", []);
          } catch (e) {
            res.status(503).json({ error: "Database busy, retry" });
            return;
          }
        }
        // Not found (or cleaned): claim + validate + insert atomically
        const nowIso = new Date().toISOString();
        try {
          await idemRun(
            "INSERT INTO idempotency_keys (token_id, key, method, route, payload_hash, expense_id, created_at) VALUES (?, ?, ?, ?, ?, NULL, ?)",
            [req.token.id, idemKey, "POST", "/api/expenses", payloadHash, nowIso]
          );
        } catch (e) {
          if (e && e.code === "SQLITE_BUSY") {
            await idemRun("ROLLBACK", []).catch(() => {});
            res.status(503).json({ error: "Database busy, retry" });
            return;
          }
          // Race lost (claim appeared): reload and return deduplicated path
          const raced = await idemGet("SELECT token_id, key, method, route, payload_hash, expense_id FROM idempotency_keys WHERE token_id = ? AND key = ?", [req.token.id, idemKey]).catch(() => null);
          await idemRun("ROLLBACK", []).catch(() => {});
          if (raced && raced.payload_hash === payloadHash && raced.expense_id != null) {
            const ex = await dbGetAsync(db, "SELECT id FROM expenses WHERE id = ?", [raced.expense_id]).catch(() => null);
            if (ex) {
              res.json({ id: raced.expense_id, deduplicated: true });
              return;
            }
            res.json({ id: raced.expense_id, deduplicated: true, deleted: true });
            return;
          }
          if (raced) {
            res.status(409).json({ error: "Idempotency key reused with a different payload" });
            return;
          }
          res.status(500).json({ error: "Failed to save expense." });
          return;
        }

        // Existing validation (same messages as session path)
        if (!isValidDate(date)) {
          await idemRun("ROLLBACK", []).catch(() => {});
          res.status(400).json({ error: "Invalid date format. Use YYYY-MM-DD." });
          return;
        }
        if (typeof details !== "string" || !details.trim()) {
          await idemRun("ROLLBACK", []).catch(() => {});
          res.status(400).json({ error: "Details are required." });
          return;
        }
        if (!category || typeof category !== "string") {
          await idemRun("ROLLBACK", []).catch(() => {});
          res.status(400).json({ error: "Category is required." });
          return;
        }
        const amt = Number(amount);
        if (!Number.isFinite(amt)) {
          await idemRun("ROLLBACK", []).catch(() => {});
          res.status(400).json({ error: "Amount must be a valid number." });
          return;
        }
        const origAmt = original_amount != null ? Number(original_amount) : null;
        const origCurr = original_currency || null;
        const exRate = exchange_rate != null ? Number(exchange_rate) : null;
        if (origAmt !== null && !Number.isFinite(origAmt)) {
          await idemRun("ROLLBACK", []).catch(() => {});
          res.status(400).json({ error: "Amount must be a valid number." });
          return;
        }
        if (exRate !== null && !Number.isFinite(exRate)) {
          await idemRun("ROLLBACK", []).catch(() => {});
          res.status(400).json({ error: "Amount must be a valid number." });
          return;
        }
        const cleanNote = (typeof note === "string" ? note.trim() : "") || "";
        const catRow = await idemGet("SELECT id FROM categories WHERE name = ?", [category]).catch(() => null);
        if (!catRow) {
          await idemRun("ROLLBACK", []).catch(() => {});
          res.status(400).json({ error: "Invalid category." });
          return;
        }
        let insertResult;
        try {
          insertResult = await idemRun(
            "INSERT INTO expenses (date, details, category, amount, original_amount, original_currency, exchange_rate, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            [date, details.trim(), category, amt, origAmt, origCurr, exRate, cleanNote]
          );
        } catch (e) {
          await idemRun("ROLLBACK", []).catch(() => {});
          if (e && e.code === "SQLITE_BUSY") {
            res.status(503).json({ error: "Database busy, retry" });
          } else {
            res.status(500).json({ error: "Failed to save expense." });
          }
          return;
        }
        const newId = insertResult.lastID;
        try {
          await idemRun("UPDATE idempotency_keys SET expense_id = ? WHERE token_id = ? AND key = ?", [newId, req.token.id, idemKey]);
          await idemRun("COMMIT", []);
        } catch (e) {
          await idemRun("ROLLBACK", []).catch(() => {});
          res.status(500).json({ error: "Failed to save expense." });
          return;
        }
        res.status(201).json({ id: newId });
        return;
      } catch (e) {
        try {
          await dbRunAsync(idemDb, "ROLLBACK", []);
        } catch {}
        if (e && e.code === "SQLITE_BUSY") {
          res.status(503).json({ error: "Database busy, retry" });
          return;
        }
        res.status(500).json({ error: "Failed to save expense." });
        return;
      }
    }).catch(() => {
      // runIdemExclusive itself should not reject; handler already responded
    });
    return;
  }

  const { date, details, category, amount, original_amount, original_currency, exchange_rate, note } = req.body;
  if (!isValidDate(date)) {
    return res.status(400).json({ error: "Invalid date format. Use YYYY-MM-DD." });
  }
  if (typeof details !== "string" || !details.trim()) {
    return res.status(400).json({ error: "Details are required." });
  }
  if (!category || typeof category !== "string") {
    return res.status(400).json({ error: "Category is required." });
  }
  const amt = Number(amount);
  if (!Number.isFinite(amt)) {
    return res.status(400).json({ error: "Amount must be a valid number." });
  }

  // Validate optional currency fields
  const origAmt = original_amount != null ? Number(original_amount) : null;
  const origCurr = original_currency || null;
  const exRate = exchange_rate != null ? Number(exchange_rate) : null;
  const cleanNote = (typeof note === "string" ? note.trim() : "") || "";

  isValidCategory(category, (valid) => {
    if (!valid) return res.status(400).json({ error: "Invalid category." });
    const sql = "INSERT INTO expenses (date, details, category, amount, original_amount, original_currency, exchange_rate, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)";
    db.run(sql, [date, details.trim(), category, amt, origAmt, origCurr, exRate, cleanNote], function onInsert(err) {
      if (err) return res.status(500).json({ error: "Failed to save expense." });
      return res.json({ id: this.lastID });
    });
  });
});

app.get("/api/expenses", (req, res) => {
  const { year, month, category, search, through } = req.query;

  const where = [];
  const params = [];
  const trimmedSearch = typeof search === "string" ? search.trim() : "";
  const useGlobalSearch = Boolean(trimmedSearch);

  if (!useGlobalSearch) {
  if (year && year !== "all") {
    where.push("substr(date, 1, 4) = ?");
    params.push(String(year));

    if (month) {
      where.push("substr(date, 6, 2) = ?");
      params.push(String(month).padStart(2, "0"));

      // Hide future dates on the Tracker tab
      if (through) {
        where.push("date <= ?");
        params.push(through);
      }
    }
  } else if (!year) {
    // No year specified — default to current month
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");

    where.push("substr(date, 1, 7) = ?");
    params.push(`${y}-${m}`);

    if (through) {
      where.push("date <= ?");
      params.push(through);
    }
  }

  // year === "all" — no date filter
}

  if (category && category !== "all") {
    where.push("category = ?");
    params.push(category);
  }

  if (trimmedSearch) {
    where.push("lower(details) LIKE ?");
    params.push(`%${trimmedSearch.toLowerCase()}%`);
  }

  const sql = `
    SELECT id, date, details, category, amount, original_amount, original_currency, exchange_rate, COALESCE(note, '') as note
    FROM expenses
    ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
    ORDER BY date DESC, id DESC
  `;

  db.all(sql, params, (err, rows) => {
    if (err) return res.status(500).json({ error: "Failed to fetch expenses." });
    return res.json(rows);
  });
});

app.get("/api/details", (req, res) => {
  // Order by most recent first so the latest casing/form of a phrase wins
  const sql = "SELECT details FROM expenses ORDER BY date DESC, id DESC";
  db.all(sql, (err, rows) => {
    if (err) return res.status(500).json({ error: "Failed to fetch details." });
    // Split comma-separated entries into individual phrases
    // Deduplicate case-insensitively, keeping the most recent form (first seen)
    const seen = new Map(); // lowercase -> original form
    for (const row of rows) {
      const parts = row.details.split(",");
      for (const part of parts) {
        const trimmed = part.trim();
        if (!trimmed) continue;
        const key = trimmed.toLowerCase();
        if (!seen.has(key)) seen.set(key, trimmed);
      }
    }
    // Return in recency order (Map preserves insertion order = most recent first)
    return res.json([...seen.values()]);
  });
});

app.put("/api/expenses/:id", (req, res) => {
  const { id } = req.params;
  const { date, details, category, amount, original_amount, original_currency, exchange_rate, note } = req.body;
  if (!isValidDate(date)) {
    return res.status(400).json({ error: "Invalid date format. Use YYYY-MM-DD." });
  }
  if (typeof details !== "string" || !details.trim()) {
    return res.status(400).json({ error: "Details are required." });
  }
  if (!category || typeof category !== "string") {
    return res.status(400).json({ error: "Category is required." });
  }
  const amt = Number(amount);
  if (!Number.isFinite(amt)) {
    return res.status(400).json({ error: "Amount must be a valid number." });
  }

  const origAmt = original_amount != null ? Number(original_amount) : null;
  const origCurr = original_currency || null;
  const exRate = exchange_rate != null ? Number(exchange_rate) : null;
  const cleanNote = (typeof note === "string" ? note.trim() : "") || "";

  isValidCategory(category, (valid) => {
    if (!valid) return res.status(400).json({ error: "Invalid category." });
    const sql = "UPDATE expenses SET date = ?, details = ?, category = ?, amount = ?, original_amount = ?, original_currency = ?, exchange_rate = ?, note = ? WHERE id = ?";
    db.run(sql, [date, details.trim(), category, amt, origAmt, origCurr, exRate, cleanNote, id], function onUpdate(err) {
      if (err) return res.status(500).json({ error: "Failed to update expense." });
      if (this.changes === 0) return res.status(404).json({ error: "Expense not found." });
      return res.json({ success: true });
    });
  });
});

app.get("/api/expenses/:id", (req, res) => {
  const { id } = req.params;
  db.get("SELECT id, date, details, category, amount, original_amount, original_currency, exchange_rate, COALESCE(note, '') as note FROM expenses WHERE id = ?", [id], (err, row) => {
    if (err) return res.status(500).json({ error: "Failed to fetch expense." });
    if (!row) return res.status(404).json({ error: "Expense not found." });
    return res.json(row);
  });
});

app.delete("/api/expenses/:id", (req, res) => {
  const { id } = req.params;
  const sql = "DELETE FROM expenses WHERE id = ?";
  db.run(sql, [id], function onDelete(err) {
    if (err) return res.status(500).json({ error: "Failed to delete expense." });
    if (this.changes === 0) return res.status(404).json({ error: "Expense not found." });
    return res.json({ success: true });
  });
});

app.patch("/api/expenses/batch", (req, res) => {
  const { oldDetails, newDetails } = req.body;
  if (typeof oldDetails !== "string" || !oldDetails.trim()) {
    return res.status(400).json({ error: "oldDetails is required." });
  }
  if (typeof newDetails !== "string" || !newDetails.trim()) {
    return res.status(400).json({ error: "newDetails is required." });
  }

  const sql = "UPDATE expenses SET details = ? WHERE details = ?";
  db.run(sql, [newDetails.trim(), oldDetails.trim()], function onBatch(err) {
    if (err) return res.status(500).json({ error: "Failed to batch update." });
    return res.json({ updated: this.changes });
  });
});

// --- Batch Category Reassignment ---
app.patch("/api/expenses/batch-category", (req, res) => {
  const { oldCategory, newCategory } = req.body;
  if (typeof oldCategory !== "string" || !oldCategory.trim()) {
    return res.status(400).json({ error: "oldCategory is required." });
  }
  if (typeof newCategory !== "string" || !newCategory.trim()) {
    return res.status(400).json({ error: "newCategory is required." });
  }

  isValidCategory(newCategory.trim(), (valid) => {
    if (!valid) return res.status(400).json({ error: "Target category does not exist." });
    const sql = "UPDATE expenses SET category = ? WHERE category = ?";
    db.run(sql, [newCategory.trim(), oldCategory.trim()], function(err) {
      if (err) return res.status(500).json({ error: "Failed to batch reassign." });
      return res.json({ updated: this.changes });
    });
  });
});

// --- Batch update selected report rows ---
app.patch("/api/expenses/batch-selected", (req, res) => {
  const { ids, category, details } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ error: "Select at least one expense." });
  }

  const cleanIds = [...new Set(ids.map(id => Number(id)).filter(Number.isInteger))];
  if (cleanIds.length === 0 || cleanIds.length > 500) {
    return res.status(400).json({ error: "Invalid selection." });
  }

  const updates = [];
  const params = [];

  if (typeof category === "string" && category.trim()) {
    updates.push("category = ?");
    params.push(category.trim());
  }

  if (typeof details === "string" && details.trim()) {
    updates.push("details = ?");
    params.push(details.trim());
  }

  if (updates.length === 0) {
    return res.status(400).json({ error: "Choose a batch action." });
  }

  const runUpdate = () => {
    const placeholders = cleanIds.map(() => "?").join(",");
    const sql = `UPDATE expenses SET ${updates.join(", ")} WHERE id IN (${placeholders})`;
    db.run(sql, [...params, ...cleanIds], function(err) {
      if (err) return res.status(500).json({ error: "Failed to update selected expenses." });
      return res.json({ updated: this.changes });
    });
  };

  if (updates.includes("category = ?")) {
    isValidCategory(category.trim(), (valid) => {
      if (!valid) return res.status(400).json({ error: "Target category does not exist." });
      runUpdate();
    });
  } else {
    runUpdate();
  }
});

// --- Duplicate Check ---
app.post("/api/expenses/check-duplicate", (req, res) => {
  const { date, details, amount } = req.body;
  if (!date || !details) return res.json({ duplicate: false });
  const sql = "SELECT COUNT(*) AS cnt FROM expenses WHERE date = ? AND lower(details) = ? AND amount = ?";
  db.get(sql, [date, details.trim().toLowerCase(), Number(amount)], (err, row) => {
    if (err) return res.json({ duplicate: false });
    return res.json({ duplicate: row.cnt > 0 });
  });
});

app.get("/api/charts", (req, res) => {
  const month = Number(req.query.month);
  const year = Number(req.query.year);
  const through = req.query.through;
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    return res.status(400).json({ error: "Invalid month." });
  }
  if (!Number.isInteger(year) || year < 1900 || year > 3000) {
    return res.status(400).json({ error: "Invalid year." });
  }
  if (through && !isValidDate(through)) {
    return res.status(400).json({ error: "Invalid through date." });
  }

  const monthStr = String(month).padStart(2, "0");
  const ym = `${year}-${monthStr}`;

  const pieSql = `
    SELECT category, COALESCE(SUM(amount), 0) AS total
    FROM expenses
    WHERE substr(date, 1, 7) = ?
    ${through ? "AND date <= ?" : ""}
    GROUP BY category
  `;
  const pieParams = through ? [ym, through] : [ym];

  const barSql = `
    SELECT substr(date, 1, 7) AS year_month, COALESCE(SUM(amount), 0) AS total
    FROM expenses
    WHERE substr(date, 1, 4) = ?
    GROUP BY year_month
    ORDER BY year_month ASC
  `;

  db.all(pieSql, pieParams, (pieErr, pieRows) => {
    if (pieErr) return res.status(500).json({ error: "Failed to fetch pie data." });
    db.all(barSql, [String(year)], (barErr, barRows) => {
      if (barErr) return res.status(500).json({ error: "Failed to fetch bar data." });

      // Build pie data dynamically from actual categories in data
      const pie = {};
      for (const row of pieRows) {
        pie[row.category] = Number(row.total) || 0;
      }

      const barMap = {};
      for (let i = 1; i <= 12; i += 1) {
        const k = `${year}-${String(i).padStart(2, "0")}`;
        barMap[k] = 0;
      }
      for (const row of barRows) {
        barMap[row.year_month] = Number(row.total) || 0;
      }

      return res.json({
        pie,
        bar: barMap
      });
    });
  });
});

// Returns per-category baseline pies for the summary comparison:
// lastMonth (1mo), avg3 (average of last 3 months), avg6 (average of last 6 months)
app.get("/api/charts/average", (req, res) => {
  const year = Number(req.query.year);
  const month = Number(req.query.month);
  const through = req.query.through;
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    return res.status(400).json({ error: "Invalid month." });
  }
  if (!Number.isInteger(year) || year < 1900 || year > 3000) {
    return res.status(400).json({ error: "Invalid year." });
  }

  // Day-of-month of "today", used for a fair same-day cutoff on past months
  // (e.g. today is the 20th → each past month only counts up to the 20th)
  let day = 28;
  if (through && isValidDate(through)) {
    day = Number(through.split("-")[2]);
  }

  // Build the 6 months immediately before the current month
  const months = [];
  for (let i = 1; i <= 6; i += 1) {
    const d = new Date(year, month - 1 - i, 1);
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    const ym = `${y}-${String(m).padStart(2, "0")}`;
    const lastDay = new Date(y, m, 0).getDate();
    const cutoff = `${ym}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
    months.push({ ym, cutoff, pie: null, grandTotal: 0 });
  }

  const pieSql = `
    SELECT category, COALESCE(SUM(amount), 0) AS total
    FROM expenses
    WHERE substr(date, 1, 7) = ?
    AND date <= ?
    GROUP BY category
  `;

  let pending = months.length;
  let sent = false;

  for (const mm of months) {
    db.all(pieSql, [mm.ym, mm.cutoff], (err, rows) => {
      if (err) {
        if (!sent) {
          sent = true;
          return res.status(500).json({ error: "Failed to fetch chart data." });
        }
        return;
      }
      const pie = {};
      for (const row of rows) pie[row.category] = Number(row.total) || 0;
      mm.pie = pie;
      mm.grandTotal = Object.values(pie).reduce((s, v) => s + v, 0);

      pending -= 1;
      if (pending === 0 && !sent) {
        sent = true;

        // Only months that actually had any spending count toward the average,
        // so a brand-new account averages over what truly exists.
        const valid = new Set(months.filter((m) => m.grandTotal > 0));

        const averagePie = (count) => {
          const included = months.slice(0, count).filter((m) => valid.has(m));
          if (!included.length) return {};
          const sum = {};
          for (const m of included) {
            for (const [cat, val] of Object.entries(m.pie)) {
              sum[cat] = (sum[cat] || 0) + val;
            }
          }
          const avg = {};
          for (const [cat, val] of Object.entries(sum)) avg[cat] = val / included.length;
          return avg;
        };

        return res.json({
          lastMonth: months[0] ? months[0].pie : {},
          avg3: averagePie(3),
          avg6: averagePie(6)
        });
      }
    });
  }
});

// --- Reports API ---

app.get("/api/reports", (req, res) => {
  const { year, month, day, startDay, endDay, category, search } = req.query;
  const where = [];
  const params = [];
  const trimmedSearch = typeof search === "string" ? search.trim() : "";
  const dayNumber = Number.parseInt(day, 10);
  const startDayNumber = Number.parseInt(startDay, 10);
  const endDayNumber = Number.parseInt(endDay, 10);

  if (trimmedSearch) {
    // Search text filter (combinable with year/month)
    where.push("lower(details) LIKE ?");
    params.push(`%${trimmedSearch.toLowerCase()}%`);
  }

  if (year && year !== "all") {
    where.push("substr(date, 1, 4) = ?");
    params.push(String(year));
    if (month) {
      where.push("substr(date, 6, 2) = ?");
      params.push(String(month).padStart(2, "0"));
      if (dayNumber >= 1 && dayNumber <= 31) {
        where.push("substr(date, 9, 2) = ?");
        params.push(String(dayNumber).padStart(2, "0"));
      } else if (startDayNumber >= 1 && startDayNumber <= 31 && endDayNumber >= 1 && endDayNumber <= 31) {
        const rangeStart = Math.min(startDayNumber, endDayNumber);
        const rangeEnd = Math.max(startDayNumber, endDayNumber);
        where.push("substr(date, 9, 2) BETWEEN ? AND ?");
        params.push(String(rangeStart).padStart(2, "0"), String(rangeEnd).padStart(2, "0"));
      }
    }
  } else if (year === "all" && month) {
    // All years but specific month selected
    where.push("substr(date, 6, 2) = ?");
    params.push(String(month).padStart(2, "0"));
  } else if (!year && !trimmedSearch) {
    // No year specified at all and no search — default to current month
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    where.push("substr(date, 1, 7) = ?");
    params.push(`${y}-${m}`);
  }
  // year === "all" with no month — no date filter, return everything

  if (category && category !== "all") {
    where.push("category = ?");
    params.push(category);
  }

  const sql = `SELECT id, date, details, category, amount, original_amount, original_currency, exchange_rate, COALESCE(note, '') as note FROM expenses
${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY date DESC, id DESC`;

  db.all(sql, params, (err, rows) => {
    if (err) return res.status(500).json({ error: "Failed to fetch report data." });
    return res.json(rows);
  });
});

// --- Cumulative Spend API (mountain graph) ---
app.get("/api/reports/cumulative", (req, res) => {
  let year = parseInt(req.query.year, 10);
  const now = new Date();
  if (!Number.isInteger(year) || req.query.year === "all") {
    year = now.getFullYear();
  }
  if (year < 1900 || year > 3000) {
    return res.status(400).json({ error: "Invalid year." });
  }
  const sql = `
    SELECT date, COALESCE(SUM(amount), 0) AS daily
    FROM expenses
    WHERE substr(date, 1, 4) = ?
    GROUP BY date
    ORDER BY date ASC
  `;
  db.all(sql, [String(year)], (err, rows) => {
    if (err) return res.status(500).json({ error: "Failed to fetch cumulative data." });
    const dailyMap = {};
    for (const r of rows) dailyMap[r.date] = Number(r.daily) || 0;
    // For stacked mountain: also fetch per-category daily
    const catSql = `
      SELECT date, category, COALESCE(SUM(amount), 0) AS daily
      FROM expenses
      WHERE substr(date, 1, 4) = ?
      GROUP BY date, category
      ORDER BY date ASC
    `;
    db.all(catSql, [String(year)], (catErr, catRows) => {
      if (catErr) return res.status(500).json({ error: "Failed to fetch category cumulative." });
      const catDailyMap = {}; // date -> category -> daily
      const catSet = new Set();
      for (const r of catRows) {
        const c = r.category;
        catSet.add(c);
        if (!catDailyMap[r.date]) catDailyMap[r.date] = {};
        catDailyMap[r.date][c] = Number(r.daily) || 0;
      }
      const categories = Array.from(catSet);
      // Need category colors ordering from categories table? Use as-is; frontend will map via getCategoryColor
      const isCurrentYear = year === now.getFullYear();
      const endDate = isCurrentYear ? new Date(now.getFullYear(), now.getMonth(), now.getDate()) : new Date(year, 11, 31);
      const startDate = new Date(year, 0, 1);
      const points = [];
      const perCategoryCumulative = {};
      for (const c of categories) perCategoryCumulative[c] = [];
      const perCategoryRunning = {};
      for (const c of categories) perCategoryRunning[c] = 0;
      let running = 0;
      const dates = [];
      for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        const daily = dailyMap[iso] || 0;
        running += daily;
        points.push({ date: iso, daily, cumulative: running });
        dates.push(iso);
        const dayCats = catDailyMap[iso] || {};
        for (const c of categories) {
          perCategoryRunning[c] += dayCats[c] || 0;
          perCategoryCumulative[c].push(perCategoryRunning[c]);
        }
      }
      let futureTotal = 0;
      let fullYearTotal = running;
      if (isCurrentYear) {
        fullYearTotal = Object.values(dailyMap).reduce((a,b)=>a+b,0);
        futureTotal = fullYearTotal - running;
        if (futureTotal < 0.005) futureTotal = 0;
      }
      return res.json({ year, points, dates, categories, perCategoryCumulative, fullYearTotal, futureTotal, isCurrentYear });
    });
  });
});

// --- CSV Export API ---

app.get("/api/export/csv", (req, res) => {
  const { year, month, day, startDay, endDay, category, all, search } = req.query;
  const where = [];
  const params = [];
  const trimmedSearch = typeof search === "string" ? search.trim() : "";
  const dayNumber = Number.parseInt(day, 10);
  const startDayNumber = Number.parseInt(startDay, 10);
  const endDayNumber = Number.parseInt(endDay, 10);

  if (trimmedSearch) {
    where.push("lower(details) LIKE ?");
    params.push(`%${trimmedSearch.toLowerCase()}%`);
  }

  if (year && year !== "all") {
    where.push("substr(date, 1, 4) = ?");
    params.push(String(year));
    if (month) {
      where.push("substr(date, 6, 2) = ?");
      params.push(String(month).padStart(2, "0"));
      if (dayNumber >= 1 && dayNumber <= 31) {
        where.push("substr(date, 9, 2) = ?");
        params.push(String(dayNumber).padStart(2, "0"));
      } else if (startDayNumber >= 1 && startDayNumber <= 31 && endDayNumber >= 1 && endDayNumber <= 31) {
        const rangeStart = Math.min(startDayNumber, endDayNumber);
        const rangeEnd = Math.max(startDayNumber, endDayNumber);
        where.push("substr(date, 9, 2) BETWEEN ? AND ?");
        params.push(String(rangeStart).padStart(2, "0"), String(rangeEnd).padStart(2, "0"));
      }
    }
  } else if ((all === "true" || year === "all") && month) {
    // All years but specific month
    where.push("substr(date, 6, 2) = ?");
    params.push(String(month).padStart(2, "0"));
  } else if (!year && !trimmedSearch) {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    where.push("substr(date, 1, 7) = ?");
    params.push(`${y}-${m}`);
  }

  if (category && category !== "all") {
    where.push("category = ?");
    params.push(category);
  }

  const sql = `SELECT date, details, category, amount, COALESCE(note, '') as note FROM expenses ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY date ASC, id ASC`;

  db.all(sql, params, (err, rows) => {
    if (err) return res.status(500).json({ error: "Failed to export." });

    let csv = "Date,Details,Category,Amount,Note\n";
    for (const r of rows) {
      // Proper CSV escaping: wrap in quotes if contains comma, quote, or newline
      // Escape double quotes by doubling them
      // Prefix with single quote to prevent CSV injection (formulas starting with =, +, -, @)
      let details = r.details;
      if (/[,"\r\n]/.test(details) || /^[=+\-@\t\r]/.test(details)) {
        details = '"' + details.replace(/"/g, '""') + '"';
      }
      let catName = r.category.charAt(0).toUpperCase() + r.category.slice(1);
      let noteVal = r.note || "";
      if (/[,"\r\n]/.test(noteVal) || /^[=+\-@\t\r]/.test(noteVal)) {
        noteVal = '"' + noteVal.replace(/"/g, '""') + '"';
      }
      csv += `${r.date},${details},${catName},${r.amount},${noteVal}\n`;
    }

    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", "attachment; filename=expenses.csv");
    return res.send(csv);
  });
});

// --- CSV Import API ---

// Simple CSV parser that handles quoted fields, commas inside quotes,
// escaped quotes (doubled ""), and newlines inside quoted fields.
function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        // Check for escaped quote (doubled "")
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field);
        field = "";
      } else if (ch === "\n" || ch === "\r") {
        // Handle \r\n and \n line endings
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(field);
        field = "";
        // Skip empty rows (e.g. trailing newline)
        if (row.length > 1 || row[0].trim() !== "") {
          rows.push(row);
        }
        row = [];
      } else {
        field += ch;
      }
    }
  }

  // Last field/row (no trailing newline)
  row.push(field);
  if (row.length > 1 || row[0].trim() !== "") {
    rows.push(row);
  }

  return rows;
}

// Strip CSV injection protection prefix (leading single quote) added by export
function stripInjectionPrefix(value) {
  if (typeof value !== "string") return value;
  return value.replace(/^'/, "");
}

app.post("/api/import/csv", (req, res) => {
  const { csv } = req.body;
  if (typeof csv !== "string" || !csv.trim()) {
    return res.status(400).json({ error: "CSV content is required." });
  }
  if (csv.length > 1024 * 1024) {
    return res.status(400).json({ error: "CSV file too large (max 1MB)." });
  }

  const rows = parseCSV(csv);
  if (rows.length === 0) {
    return res.status(400).json({ error: "No data found in CSV." });
  }

  // Check for header row
  let startIndex = 0;
  const firstRow = rows[0].map(c => c.trim().toLowerCase());
  if (firstRow.includes("date") && firstRow.includes("details") && firstRow.includes("amount")) {
    startIndex = 1;
  }

  const dataRows = rows.slice(startIndex);
  if (dataRows.length === 0) {
    return res.status(400).json({ error: "No data rows found in CSV." });
  }
  if (dataRows.length > 5000) {
    return res.status(400).json({ error: "Too many rows (max 5,000)." });
  }

  // Load existing categories for case-insensitive matching
  db.all("SELECT name FROM categories", (catErr, catRows) => {
    if (catErr) return res.status(500).json({ error: "DB error." });

    const existingCategories = new Set(catRows.map(r => r.name.toLowerCase()));
    const categoriesToCreate = new Map(); // lowercase name -> original name

    // First pass: validate all rows and collect categories to create
    const validRows = [];
    const errors = [];
    let skippedDuplicates = 0;

    for (let i = 0; i < dataRows.length; i++) {
      const raw = dataRows[i];
      const rowNum = i + 1 + startIndex;

      // Skip completely empty rows
      if (raw.every(c => !c || !c.trim())) continue;

      // Pad short rows
      while (raw.length < 4) raw.push("");

      const date = (raw[0] || "").trim();
      const details = stripInjectionPrefix((raw[1] || "").trim());
      const categoryRaw = stripInjectionPrefix((raw[2] || "").trim());
      const amountRaw = stripInjectionPrefix((raw[3] || "").trim());
      const note = raw.length > 4 ? stripInjectionPrefix((raw[4] || "").trim()) : "";

      // Validate date
      if (!isValidDate(date)) {
        errors.push(`Row ${rowNum}: invalid date "${date}" (use YYYY-MM-DD).`);
        continue;
      }

      // Validate details
      if (!details) {
        errors.push(`Row ${rowNum}: details are required.`);
        continue;
      }

      // Validate amount
      const amount = Number(amountRaw);
      if (!Number.isFinite(amount) || amount <= 0) {
        errors.push(`Row ${rowNum}: invalid amount "${amountRaw}".`);
        continue;
      }

      // Validate category
      if (!categoryRaw) {
        errors.push(`Row ${rowNum}: category is required.`);
        continue;
      }
      if (categoryRaw.length > 30) {
        errors.push(`Row ${rowNum}: category name too long (max 30 chars).`);
        continue;
      }
      const catLower = categoryRaw.toLowerCase();
      if (!existingCategories.has(catLower)) {
        categoriesToCreate.set(catLower, categoryRaw);
      }

      validRows.push({ date, details, category: catLower, amount, note, rowNum });
    }

    // Check category limit
    const totalCategoriesAfter = existingCategories.size + categoriesToCreate.size;
    if (totalCategoriesAfter > 15) {
      const overflow = totalCategoriesAfter - 15;
      return res.status(400).json({
        error: `Import would create ${categoriesToCreate.size} new categor${categoriesToCreate.size === 1 ? "y" : "ies"}, exceeding the 15-category limit by ${overflow}. Please merge or rename categories first.`
      });
    }

    // Create missing categories
    const createCategory = (name, callback) => {
      db.run("INSERT INTO categories (name, color, sort_order) VALUES (?, ?, ?)", [name, "#6b7280", 0], callback);
    };

    const createAllCategories = (names, callback) => {
      if (names.length === 0) return callback();
      const [first, ...rest] = names;
      createCategory(first, (err) => {
        if (err) return callback(err);
        createAllCategories(rest, callback);
      });
    };

    createAllCategories([...categoriesToCreate.keys()], (createErr) => {
      if (createErr) return res.status(500).json({ error: "Failed to create categories." });

      // Insert valid rows, skipping exact duplicates
      const insertRow = (row, callback) => {
        db.get(
          "SELECT COUNT(*) AS cnt FROM expenses WHERE date = ? AND lower(details) = ? AND amount = ?",
          [row.date, row.details.toLowerCase(), row.amount],
          (dupErr, dupRow) => {
            if (dupErr) return callback(dupErr);
            if (dupRow.cnt > 0) {
              skippedDuplicates++;
              return callback();
            }
            db.run(
              "INSERT INTO expenses (date, details, category, amount, note) VALUES (?, ?, ?, ?, ?)",
              [row.date, row.details, row.category, row.amount, row.note],
              (insErr) => callback(insErr)
            );
          }
        );
      };

      const insertAll = (rows, callback) => {
        if (rows.length === 0) return callback();
        const [first, ...rest] = rows;
        insertRow(first, (err) => {
          if (err) return callback(err);
          insertAll(rest, callback);
        });
      };

      insertAll(validRows, (insErr) => {
        if (insErr) return res.status(500).json({ error: "Failed to import expenses." });

        const imported = validRows.length - skippedDuplicates;
        return res.json({
          imported,
          skipped: skippedDuplicates,
          errors,
          createdCategories: categoriesToCreate.size
        });
      });
    });
  });
});

// --- Account & auth APIs (Workspace-style username + password) ---
app.get("/api/session", asyncHandler(async (req, res) => {
  const user = await getAccountUser();
  const legacyLock = user ? false : await hasLegacyLock();
  const authenticated = sessionIsAuthenticated(req, user, legacyLock);
  res.setHeader("Cache-Control", "no-store");
  res.json({
    needsSetup: !user && !legacyLock,
    needsMigration: !user && legacyLock,
    authenticated,
    username: authenticated && user ? (user.username || null) : null,
    // Public hint only; the username itself is never exposed before sign-in.
    usernameRequired: Boolean(user && user.username),
    csrfToken: authenticated ? (req.session.csrfToken || null) : null,
    version: VERSION
  });
}));

app.post("/api/setup", asyncHandler(async (req, res) => {
  if (credentialBlocked(req, res, "setup")) return;
  if (await getAccountUser()) return res.status(409).json({ error: "This app is already set up" });
  if (await hasLegacyLock()) {
    return res.status(409).json({ error: "This app has a legacy PIN lock. Migrate it to a username and password instead." });
  }
  const nameCheck = auth.validateUsername(req.body.username);
  if (!nameCheck.ok) return res.status(400).json({ error: nameCheck.error });
  const pwCheck = auth.validatePassword(String(req.body.password || ""));
  if (!pwCheck.ok) return res.status(400).json({ error: pwCheck.error });
  const confirm = String(req.body.confirm || "");
  if (pwCheck.password !== confirm) return res.status(400).json({ error: "Passwords do not match" });

  const passwordHash = await hashPassword(pwCheck.password);
  const recoveryCode = generateRecoveryCode();
  const recoveryHash = await hashPassword(recoveryCode);
  const now = new Date().toISOString();
  try {
    await withAuthTransaction(async (tx) => {
      const existingUser = await dbGetAsync(tx, "SELECT id FROM users LIMIT 1");
      if (existingUser) { const err = new Error("exists"); err.code = "AUTH_EXISTS"; throw err; }
      const lock = await dbGetAsync(tx, "SELECT id FROM app_lock WHERE id = 1");
      if (lock) { const err = new Error("legacy"); err.code = "AUTH_LEGACY"; throw err; }
      await dbRunAsync(tx, "INSERT INTO users (username, password_hash, recovery_hash, created_at) VALUES (?, ?, ?, ?)",
        [nameCheck.username, passwordHash, recoveryHash, now]);
    });
  } catch (e) {
    if (e.code === "AUTH_EXISTS") return res.status(409).json({ error: "This app is already set up" });
    if (e.code === "AUTH_LEGACY") return res.status(409).json({ error: "This app has a legacy PIN lock. Migrate it to a username and password instead." });
    throw e;
  }
  const user = await getAccountUser();
  await regenerateSession(req);
  req.session.userId = user.id;
  await saveSession(req);
  res.json({ ok: true, recoveryCode });
}));

app.post("/api/login", asyncHandler(async (req, res) => {
  if (credentialBlocked(req, res, "login")) return;
  const user = await getAccountUser();
  const password = String(req.body.password || "");
  // Always run bcrypt (dummy hash when no account exists) and username
  // comparison so setup state and wrong-field timing do not leak.
  const passwordOk = await comparePassword(password, user ? user.password_hash : DUMMY_HASH);
  const withinLimit = auth.passwordWithinBcryptLimit(password);
  const usernameOk = user && user.username
    ? auth.usernameMatches(req.body.username, user.username)
    : (auth.usernameMatches(req.body.username, "not-a-real-user"), false);
  if (!user || !passwordOk || !withinLimit || !usernameOk) {
    return res.status(401).json({ error: "Incorrect username or password" });
  }
  await regenerateSession(req);
  req.session.userId = user.id;
  await saveSession(req);
  res.json({ ok: true });
}));

app.post("/api/logout", (req, res) => {
  req.session.destroy((err) => {
    if (err) return res.status(500).json({ error: "Failed to logout." });
    res.clearCookie("connect.sid");
    return res.json({ ok: true });
  });
});

app.post("/api/password", asyncHandler(async (req, res) => {
  if (credentialBlocked(req, res, "password")) return;
  const user = await getAccountUser();
  const current = String(req.body.current_password !== undefined ? req.body.current_password : (req.body.currentPassword || ""));
  const nextRaw = String(req.body.new_password !== undefined ? req.body.new_password : (req.body.newPassword || ""));
  const nextCheck = auth.validatePassword(nextRaw);
  if (!nextCheck.ok) return res.status(400).json({ error: nextCheck.error });
  const confirm = String(req.body.confirm_password !== undefined ? req.body.confirm_password : (req.body.confirmPassword || ""));
  if (nextCheck.password !== confirm) return res.status(400).json({ error: "Passwords do not match" });
  const currentOk = auth.passwordWithinBcryptLimit(current)
    && await comparePassword(current, user ? user.password_hash : DUMMY_HASH);
  if (!user || !currentOk) return res.status(400).json({ error: "Current password is incorrect" });
  const hash = await hashPassword(nextCheck.password);
  await withAuthTransaction(async (tx) => {
    await dbRunAsync(tx, "UPDATE users SET password_hash = ? WHERE id = ?", [hash, user.id]);
    // A password change signs out every other browser; the current session stays.
    await dbRunAsync(tx, "DELETE FROM sessions WHERE sid_hash <> ?", [SqliteSessionStore.key(req.sessionID)]);
  });
  res.json({ ok: true });
}));

app.post("/api/account/username", asyncHandler(async (req, res) => {
  if (credentialBlocked(req, res, "username")) return;
  const nameCheck = auth.validateUsername(req.body.username);
  if (!nameCheck.ok) return res.status(400).json({ error: nameCheck.error });
  const current = String(req.body.currentPassword !== undefined ? req.body.currentPassword : (req.body.current_password || ""));
  const user = await getAccountUser();
  const currentOk = auth.passwordWithinBcryptLimit(current)
    && await comparePassword(current, user ? user.password_hash : DUMMY_HASH);
  if (!user || !currentOk) return res.status(400).json({ error: "Current password is incorrect" });
  await dbRunAsync(db, "UPDATE users SET username = ? WHERE id = ?", [nameCheck.username, user.id]);
  res.json({ ok: true, username: nameCheck.username });
}));

app.post("/api/account/recovery-code", asyncHandler(async (req, res) => {
  if (credentialBlocked(req, res, "recovery-code")) return;
  const current = String(req.body.currentPassword !== undefined ? req.body.currentPassword : (req.body.current_password || ""));
  const user = await getAccountUser();
  const currentOk = auth.passwordWithinBcryptLimit(current)
    && await comparePassword(current, user ? user.password_hash : DUMMY_HASH);
  if (!user || !currentOk) return res.status(400).json({ error: "Current password is incorrect" });
  const recoveryCode = generateRecoveryCode();
  const recoveryHash = await hashPassword(recoveryCode);
  await dbRunAsync(db, "UPDATE users SET recovery_hash = ? WHERE id = ?", [recoveryHash, user.id]);
  res.json({ ok: true, recoveryCode });
}));

// One-time in-browser migration from the legacy PIN lock to an account.
// PIN/recovery verification uses the old app_lock hashes (PBKDF2 or legacy
// SHA-256). The user row and deletion of the lock row commit atomically.
app.post("/api/auth/migrate", asyncHandler(async (req, res) => {
  if (credentialBlocked(req, res, "migrate")) return;
  if (await getAccountUser()) return res.status(409).json({ error: "This app is already migrated" });
  const lockRow = await dbGetAsync(db, "SELECT pin_hash, pin_salt, recovery_hash, recovery_salt FROM app_lock WHERE id = 1");
  if (!lockRow) return res.status(409).json({ error: "No legacy PIN lock found to migrate." });
  const pin = typeof req.body.pin === "string" ? req.body.pin : "";
  const recoveryCode = auth.normalizeRecoveryCode(req.body.recoveryCode !== undefined ? req.body.recoveryCode : (req.body.code || ""));
  if (!pin && !recoveryCode) return res.status(400).json({ error: "Enter your current PIN or recovery code." });
  let credentialOk = false;
  if (pin) credentialOk = verifyLegacySecret(pin, lockRow.pin_hash, lockRow.pin_salt);
  else credentialOk = verifyLegacySecret(recoveryCode, lockRow.recovery_hash, lockRow.recovery_salt);
  if (!credentialOk) return res.status(401).json({ error: "Incorrect PIN or recovery code." });

  const nameCheck = auth.validateUsername(req.body.username);
  if (!nameCheck.ok) return res.status(400).json({ error: nameCheck.error });
  const pwCheck = auth.validatePassword(String(req.body.password || ""));
  if (!pwCheck.ok) return res.status(400).json({ error: pwCheck.error });
  const confirm = String(req.body.confirm || "");
  if (pwCheck.password !== confirm) return res.status(400).json({ error: "Passwords do not match" });

  const passwordHash = await hashPassword(pwCheck.password);
  const newRecoveryCode = generateRecoveryCode();
  const recoveryHash = await hashPassword(newRecoveryCode);
  const now = new Date().toISOString();
  try {
    await withAuthTransaction(async (tx) => {
      const existingUser = await dbGetAsync(tx, "SELECT id FROM users LIMIT 1");
      if (existingUser) { const err = new Error("exists"); err.code = "AUTH_EXISTS"; throw err; }
      const currentLock = await dbGetAsync(tx, "SELECT id FROM app_lock WHERE id = 1");
      if (!currentLock) { const err = new Error("gone"); err.code = "AUTH_GONE"; throw err; }
      await dbRunAsync(tx, "INSERT INTO users (username, password_hash, recovery_hash, created_at) VALUES (?, ?, ?, ?)",
        [nameCheck.username, passwordHash, recoveryHash, now]);
      await dbRunAsync(tx, "DELETE FROM app_lock WHERE id = 1");
    });
  } catch (e) {
    if (e.code === "AUTH_EXISTS") return res.status(409).json({ error: "This app is already migrated" });
    if (e.code === "AUTH_GONE") return res.status(401).json({ error: "Incorrect PIN or recovery code." });
    throw e;
  }
  const user = await getAccountUser();
  await regenerateSession(req);
  req.session.userId = user.id;
  await saveSession(req);
  res.json({ ok: true, recoveryCode: newRecoveryCode });
}));

// Forgot password: username + recovery code + new password. Rotates the
// recovery code, invalidates other sessions, and signs this browser in.
app.post("/api/auth/recovery", asyncHandler(async (req, res) => {
  if (credentialBlocked(req, res, "recovery")) return;
  const user = await getAccountUser();
  const username = String(req.body.username || "");
  const recoveryCode = auth.normalizeRecoveryCode(req.body.recoveryCode !== undefined ? req.body.recoveryCode : (req.body.code || ""));
  const pwRaw = String(req.body.password !== undefined ? req.body.password : (req.body.new_password || ""));
  const pwCheck = auth.validatePassword(pwRaw);
  if (!pwCheck.ok) return res.status(400).json({ error: pwCheck.error });
  const confirm = String(req.body.confirm !== undefined ? req.body.confirm : (req.body.confirm_password || ""));
  if (pwCheck.password !== confirm) return res.status(400).json({ error: "Passwords do not match" });

  if (!user) {
    await comparePassword(recoveryCode || "x", DUMMY_HASH);
    auth.usernameMatches(username, "not-a-real-user");
    return res.status(401).json({ error: "Invalid username or recovery code." });
  }
  const codeOk = user.recovery_hash
    ? await comparePassword(recoveryCode, user.recovery_hash)
    : (await comparePassword(recoveryCode, DUMMY_HASH), false);
  const usernameOk = auth.usernameMatches(username, user.username || "");
  if (!codeOk || !usernameOk) return res.status(401).json({ error: "Invalid username or recovery code." });

  const passwordHash = await hashPassword(pwCheck.password);
  const newRecoveryCode = generateRecoveryCode();
  const newRecoveryHash = await hashPassword(newRecoveryCode);
  let updated = false;
  await withAuthTransaction(async (tx) => {
    const result = await dbRunAsync(tx, "UPDATE users SET password_hash = ?, recovery_hash = ? WHERE id = ? AND recovery_hash = ?",
      [passwordHash, newRecoveryHash, user.id, user.recovery_hash]);
    if (!result.changes) return;
    updated = true;
    // Invalidate every other browser; this browser gets a fresh session below.
    await dbRunAsync(tx, "DELETE FROM sessions WHERE sid_hash <> ?", [SqliteSessionStore.key(req.sessionID)]);
  });
  if (!updated) return res.status(401).json({ error: "Invalid username or recovery code." });
  await regenerateSession(req);
  req.session.userId = user.id;
  await saveSession(req);
  res.json({ ok: true, recoveryCode: newRecoveryCode });
}));

// --- Personal access token management (session-only, Work item 5) ---
function requireTokenManager(req, res, cb) {
  getAccountUser().then((user) => {
    if (!user) {
      return res.status(403).json({ error: "Set up your account before managing API tokens." });
    }
    if (!sessionIsAuthenticated(req, user, false)) {
      return res.status(401).json({ error: "Unauthorized. Please sign in first." });
    }
    cb();
  }).catch(() => res.status(500).json({ error: "DB error" }));
}

app.get("/api/tokens", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  requireTokenManager(req, res, () => {
    db.all("SELECT id, name, profile, created_at, last_used_at, revoked_at FROM personal_access_tokens ORDER BY id ASC", (err, rows) => {
      if (err) return res.status(500).json({ error: "DB error" });
      return res.json({ tokens: rows || [] });
    });
  });
});

app.post("/api/tokens", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  requireTokenManager(req, res, () => {
    let { name, profile } = req.body || {};
    if (name === undefined || name === null || String(name).trim() === "") name = "agent";
    name = String(name).trim();
    if (name.length > 80) {
      return res.status(400).json({ error: "Token name must be 80 characters or fewer." });
    }
    if (profile === undefined || profile === null || profile === "") profile = "read";
    if (profile !== "read" && profile !== "write") {
      return res.status(400).json({ error: "Profile must be 'read' or 'write'." });
    }
    const raw = crypto.randomBytes(48).toString("base64url");
    const tokenHash = hashToken(raw);
    const createdAt = new Date().toISOString();
    db.run(
      "INSERT INTO personal_access_tokens (name, profile, token_hash, created_at) VALUES (?, ?, ?, ?)",
      [name, profile, tokenHash, createdAt],
      function (err) {
        if (err) return res.status(500).json({ error: "Failed to create token." });
        return res.status(201).json({ id: this.lastID, name, profile, token: raw, created_at: createdAt });
      }
    );
  });
});

app.post("/api/tokens/:id/revoke", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  requireTokenManager(req, res, () => {
    const idStr = req.params.id;
    if (!/^\d+$/.test(idStr)) return res.status(404).json({ error: "Token not found." });
    const id = Number(idStr);
    const revokedAt = new Date().toISOString();
    db.run("UPDATE personal_access_tokens SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL", [revokedAt, id], function (uErr) {
      if (uErr) return res.status(500).json({ error: "Failed to revoke token." });
      if (!this.changes) return res.status(404).json({ error: "Token not found." });
      return res.json({ success: true, ok: true, revoked_at: revokedAt });
    });
  });
});

// Permanently delete a token that has already been revoked. Active tokens
// must be revoked first so a live bearer secret can never be erased while it
// still works. Session + CSRF only; bearer-scoped clients are denied earlier.
app.delete("/api/tokens/:id", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  requireTokenManager(req, res, () => {
    const idStr = req.params.id;
    if (!/^\d+$/.test(idStr)) return res.status(404).json({ error: "Token not found." });
    const id = Number(idStr);
    db.get("SELECT id, revoked_at FROM personal_access_tokens WHERE id = ?", [id], (err, row) => {
      if (err) return res.status(500).json({ error: "DB error" });
      if (!row) return res.status(404).json({ error: "Token not found." });
      if (!row.revoked_at) return res.status(409).json({ error: "Revoke the token first." });
      // idempotency_keys has no FK, so clear its rows for this token explicitly.
      db.run("DELETE FROM idempotency_keys WHERE token_id = ?", [id], (kErr) => {
        if (kErr) return res.status(500).json({ error: "Failed to delete token." });
        db.run("DELETE FROM personal_access_tokens WHERE id = ? AND revoked_at IS NOT NULL", [id], function (dErr) {
          if (dErr) return res.status(500).json({ error: "Failed to delete token." });
          if (!this.changes) return res.status(404).json({ error: "Token not found." });
          return res.json({ ok: true, id });
        });
      });
    });
  });
});

// --- Settings APIs ---

app.get("/api/settings", (req, res) => {
  db.all("SELECT key, value FROM settings", (err, rows) => {
    if (err) return res.status(500).json({ error: "DB error" });
    const result = {};
    for (const row of rows) {
      result[row.key] = row.value;
    }
    // Defaults
    if (!result.date_format) result.date_format = "MM/DD/YYYY";
    if (!result.base_currency) result.base_currency = "INR";
    if (!result.abroad_mode) result.abroad_mode = JSON.stringify({ active: false, currency: "" });
    if (result.forecast_visible === undefined) result.forecast_visible = "true";
    res.json(result);
  });
});

app.put("/api/settings", (req, res) => {
  const { date_format, base_currency, abroad_mode, forecast_visible } = req.body;
  const updates = [];

  if (date_format !== undefined) {
    const allowed = ["MM/DD/YYYY", "DD/MM/YYYY", "YYYY-MM-DD"];
    if (!allowed.includes(date_format)) {
      return res.status(400).json({ error: "Invalid date format." });
    }
    updates.push(["date_format", date_format]);
  }

  if (base_currency !== undefined) {
    if (typeof base_currency !== "string" || !base_currency.trim()) {
      return res.status(400).json({ error: "Invalid base currency." });
    }
    const ALLOWED_CURRENCIES = [
      "INR","USD","EUR","GBP","JPY","CNY","AUD","CAD","CHF","SGD","HKD","NZD",
      "KRW","THB","VND","MYR","PHP","IDR","TWD","AED","SAR","BDT","LKR","NPR",
      "PKR","BRL","MXN","ZAR","RUB","TRY","PLN","SEK","NOK","DKK","HUF","CZK"
    ];
    const code = base_currency.trim().toUpperCase();
    if (!ALLOWED_CURRENCIES.includes(code)) {
      return res.status(400).json({ error: "Unsupported currency." });
    }
    updates.push(["base_currency", code]);
  }

  if (abroad_mode !== undefined) {
    // Validate it's a proper object with active and currency
    if (typeof abroad_mode !== "object" || abroad_mode === null) {
      return res.status(400).json({ error: "Invalid abroad_mode." });
    }
    updates.push(["abroad_mode", JSON.stringify(abroad_mode)]);
  }

  if (forecast_visible !== undefined) {
    if (typeof forecast_visible !== "boolean" && forecast_visible !== "true" && forecast_visible !== "false") {
      return res.status(400).json({ error: "Invalid forecast_visible." });
    }
    updates.push(["forecast_visible", String(forecast_visible)]);
  }

  if (updates.length === 0) {
    return res.status(400).json({ error: "No settings provided." });
  }

  const stmt = db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)");
  for (const [key, value] of updates) {
    stmt.run(key, value);
  }
  stmt.finalize((err) => {
    if (err) return res.status(500).json({ error: "Failed to save settings." });
    res.json({ success: true });
  });
});

// --- Currency Rates API ---

// The Quick Notes scratchpad was removed. Its text stays in settings (key 'scratchpad'); nothing deletes it.
app.get("/api/currency-rates", (req, res) => {
  db.all("SELECT code, name, rate, updated_at FROM currency_rates ORDER BY code ASC", (err, rows) => {
    if (err) return res.status(500).json({ error: "Failed to fetch currency rates." });
    return res.json(rows);
  });
});

app.post("/api/currency-rates", (req, res) => {
  const { code, name, rate } = req.body;
  if (!code || typeof code !== "string" || !code.trim()) {
    return res.status(400).json({ error: "Currency code is required." });
  }
  if (!name || typeof name !== "string" || !name.trim()) {
    return res.status(400).json({ error: "Currency name is required." });
  }
  const rateNum = Number(rate);
  if (!Number.isFinite(rateNum) || rateNum <= 0) {
    return res.status(400).json({ error: "Rate must be a positive number." });
  }
  const cleanCode = code.trim().toUpperCase();
  if (cleanCode.length > 5) {
    return res.status(400).json({ error: "Currency code too long (max 5 chars)." });
  }

  db.run(
    "INSERT OR REPLACE INTO currency_rates (code, name, rate, updated_at) VALUES (?, ?, ?, datetime('now'))",
    [cleanCode, name.trim(), rateNum],
    function(err) {
      if (err) return res.status(500).json({ error: "Failed to save currency rate." });
      return res.json({ success: true, code: cleanCode, name: name.trim(), rate: rateNum });
    }
  );
});

app.delete("/api/currency-rates/:code", (req, res) => {
  const { code } = req.params;
  db.run("DELETE FROM currency_rates WHERE code = ?", [code.toUpperCase()], function(err) {
    if (err) return res.status(500).json({ error: "Failed to delete currency rate." });
    if (this.changes === 0) return res.status(404).json({ error: "Currency not found." });
    return res.json({ success: true });
  });
});

// --- Extrapolate Tables ---
db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS extrap_income (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      month TEXT NOT NULL,
      label TEXT NOT NULL,
      amount REAL NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      UNIQUE(month, label)
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS extrap_oneoff (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      month TEXT NOT NULL,
      label TEXT NOT NULL,
      amount REAL NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      UNIQUE(month, label)
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS extrap_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      start_month TEXT NOT NULL,
      num_months INTEGER NOT NULL DEFAULT 6,
      starting_balance REAL NOT NULL DEFAULT 0
    )
  `);

  // Migrate: add starting_balance if missing
  db.all("PRAGMA table_info(extrap_settings)", (err, cols) => {
    if (err || !cols) return;
    const colNames = cols.map(c => c.name);
    if (!colNames.includes("starting_balance")) {
      db.run("ALTER TABLE extrap_settings ADD COLUMN starting_balance REAL NOT NULL DEFAULT 0");
    }
  });

  // Migrate: add sort_order if missing
  db.all("PRAGMA table_info(extrap_income)", (err, cols) => {
    if (err || !cols) return;
    const colNames = cols.map(c => c.name);
    if (!colNames.includes("sort_order")) {
      db.run("ALTER TABLE extrap_income ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0");
    }
    if (!colNames.includes("note")) {
      db.run("ALTER TABLE extrap_income ADD COLUMN note TEXT DEFAULT ''");
    }
  });
  db.all("PRAGMA table_info(extrap_oneoff)", (err, cols) => {
    if (err || !cols) return;
    const colNames = cols.map(c => c.name);
    if (!colNames.includes("sort_order")) {
      db.run("ALTER TABLE extrap_oneoff ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0");
    }
    if (!colNames.includes("note")) {
      db.run("ALTER TABLE extrap_oneoff ADD COLUMN note TEXT DEFAULT ''");
    }
  });

  // Migrate existing tables to add UNIQUE constraint if missing
  db.get("SELECT sql FROM sqlite_master WHERE type='table' AND name='extrap_income'", (err, row) => {
    if (err) return;
    if (row && row.sql && !row.sql.includes("UNIQUE")) {
      db.serialize(() => {
        db.run("ALTER TABLE extrap_income RENAME TO extrap_income_old");
        db.run(`CREATE TABLE extrap_income (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          month TEXT NOT NULL,
          label TEXT NOT NULL,
          amount REAL NOT NULL,
          sort_order INTEGER NOT NULL DEFAULT 0,
          UNIQUE(month, label)
        )`);
        db.run("INSERT OR IGNORE INTO extrap_income (id, month, label, amount, sort_order) SELECT id, month, label, amount, COALESCE(sort_order, 0) FROM extrap_income_old");
        db.run("DROP TABLE extrap_income_old");
      });
    }
  });
  db.get("SELECT sql FROM sqlite_master WHERE type='table' AND name='extrap_oneoff'", (err, row) => {
    if (err) return;
    if (row && row.sql && !row.sql.includes("UNIQUE")) {
      db.serialize(() => {
        db.run("ALTER TABLE extrap_oneoff RENAME TO extrap_oneoff_old");
        db.run(`CREATE TABLE extrap_oneoff (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          month TEXT NOT NULL,
          label TEXT NOT NULL,
          amount REAL NOT NULL,
          sort_order INTEGER NOT NULL DEFAULT 0,
          UNIQUE(month, label)
        )`);
        db.run("INSERT OR IGNORE INTO extrap_oneoff (id, month, label, amount, sort_order) SELECT id, month, label, amount, COALESCE(sort_order, 0) FROM extrap_oneoff_old");
        db.run("DROP TABLE extrap_oneoff_old");
      });
    }
  });
});

// --- Extrapolate API ---

// Get extrapolation settings
app.get("/api/extrapolate/settings", (req, res) => {
  db.get("SELECT start_month, num_months, starting_balance FROM extrap_settings WHERE id = 1", (err, row) => {
    if (err) return res.status(500).json({ error: "DB error" });
    if (!row) {
      // Default: current month, 6 months, 0 starting balance
      const now = new Date();
      const def = { start_month: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`, num_months: 6, starting_balance: 0 };
      return res.json(def);
    }
    return res.json(row);
  });
});

// Save extrapolation settings
app.put("/api/extrapolate/settings", (req, res) => {
  const { start_month, num_months, starting_balance } = req.body;
  if (!start_month || !/^\d{4}-\d{2}$/.test(start_month)) {
    return res.status(400).json({ error: "Invalid start_month (use YYYY-MM)." });
  }
  const n = Number(num_months);
  if (!Number.isInteger(n) || n < 1 || n > 24) {
    return res.status(400).json({ error: "num_months must be 1-24." });
  }
  const bal = Number.isFinite(Number(starting_balance)) ? Number(starting_balance) : 0;
  db.run("INSERT OR REPLACE INTO extrap_settings (id, start_month, num_months, starting_balance) VALUES (1, ?, ?, ?)", [start_month, n, bal], (err) => {
    if (err) return res.status(500).json({ error: "Failed to save settings." });
    return res.json({ success: true });
  });
});

// Purge forecast data for months before a given month
app.post("/api/extrapolate/purge", (req, res) => {
  const { before_month } = req.body;
  if (!before_month || !/^\d{4}-\d{2}$/.test(before_month)) {
    return res.status(400).json({ error: "Invalid before_month." });
  }
  db.serialize(() => {
    db.run("DELETE FROM extrap_income WHERE month < ?", [before_month]);
    db.run("DELETE FROM extrap_oneoff WHERE month < ?", [before_month], function(err) {
      if (err) return res.status(500).json({ error: "Failed to purge." });
      return res.json({ success: true });
    });
  });
});

// Get all income entries
app.get("/api/extrapolate/income", (req, res) => {
  db.all("SELECT id, month, label, amount, sort_order, COALESCE(note, '') as note FROM extrap_income ORDER BY sort_order ASC, id ASC", (err, rows) => {
    if (err) return res.status(500).json({ error: "DB error" });
    return res.json(rows);
  });
});

// Add income entry (upsert: same label+month replaces)
app.post("/api/extrapolate/income", (req, res) => {
  const { month, label, amount } = req.body;
  if (!month || !/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ error: "Invalid month." });
  if (!label || typeof label !== "string" || !label.trim()) return res.status(400).json({ error: "Label required." });
  const amt = Number(amount);
  if (!Number.isFinite(amt)) return res.status(400).json({ error: "Valid amount required." });
  // Get sort_order and note: use existing row's values if updating, otherwise next available
  db.get("SELECT sort_order, COALESCE(note, '') as note FROM extrap_income WHERE month = ? AND label = ?", [month, label.trim()], (err, existing) => {
    if (existing) {
      db.run("INSERT OR REPLACE INTO extrap_income (month, label, amount, sort_order, note) VALUES (?, ?, ?, ?, ?)", [month, label.trim(), amt, existing.sort_order, existing.note], function(err2) {
        if (err2) return res.status(500).json({ error: "Failed to add income." });
        return res.json({ id: this.lastID });
      });
    } else {
      db.get("SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM extrap_income", (err2, row) => {
        const order = row ? row.next_order : 1;
        db.run("INSERT OR REPLACE INTO extrap_income (month, label, amount, sort_order, note) VALUES (?, ?, ?, ?, '')", [month, label.trim(), amt, order], function(err3) {
          if (err3) return res.status(500).json({ error: "Failed to add income." });
          return res.json({ id: this.lastID });
        });
      });
    }
  });
});

// Update income entry
app.put("/api/extrapolate/income/:id", (req, res) => {
  const { id } = req.params;
  const { month, label, amount, note } = req.body;
  if (!month || !/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ error: "Invalid month." });
  if (!label || typeof label !== "string" || !label.trim()) return res.status(400).json({ error: "Label required." });
  const amt = Number(amount);
  if (!Number.isFinite(amt)) return res.status(400).json({ error: "Valid amount required." });
  const noteVal = typeof note === "string" ? note.trim() : "";
  db.run("UPDATE extrap_income SET month = ?, label = ?, amount = ?, note = ? WHERE id = ?", [month, label.trim(), amt, noteVal, id], function(err) {
    if (err) return res.status(500).json({ error: "Failed to update." });
    if (this.changes === 0) return res.status(404).json({ error: "Not found." });
    return res.json({ success: true });
  });
});

// Delete income entry
app.delete("/api/extrapolate/income/:id", (req, res) => {
  const { id } = req.params;
  db.run("DELETE FROM extrap_income WHERE id = ?", [id], function(err) {
    if (err) return res.status(500).json({ error: "Failed to delete." });
    if (this.changes === 0) return res.status(404).json({ error: "Not found." });
    return res.json({ success: true });
  });
});

// Update note on an income or oneoff entry
app.patch("/api/extrapolate/note/:type/:id", (req, res) => {
  const { type, id } = req.params;
  const { note } = req.body;
  if (!["income", "oneoff"].includes(type)) return res.status(400).json({ error: "Invalid type." });
  const table = type === "income" ? "extrap_income" : "extrap_oneoff";
  const noteVal = typeof note === "string" ? note.trim() : "";
  db.run(`UPDATE ${table} SET note = ? WHERE id = ?`, [noteVal, id], function(err) {
    if (err) return res.status(500).json({ error: "Failed to update note." });
    if (this.changes === 0) return res.status(404).json({ error: "Not found." });
    return res.json({ success: true });
  });
});

// Get all one-off entries
app.get("/api/extrapolate/oneoff", (req, res) => {
  db.all("SELECT id, month, label, amount, sort_order, COALESCE(note, '') as note FROM extrap_oneoff ORDER BY sort_order ASC, id ASC", (err, rows) => {
    if (err) return res.status(500).json({ error: "DB error" });
    return res.json(rows);
  });
});

// Add one-off entry (upsert: same label+month replaces)
app.post("/api/extrapolate/oneoff", (req, res) => {
  const { month, label, amount } = req.body;
  if (!month || !/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ error: "Invalid month." });
  if (!label || typeof label !== "string" || !label.trim()) return res.status(400).json({ error: "Label required." });
  const amt = Number(amount);
  if (!Number.isFinite(amt)) return res.status(400).json({ error: "Valid amount required." });
  db.get("SELECT sort_order, COALESCE(note, '') as note FROM extrap_oneoff WHERE month = ? AND label = ?", [month, label.trim()], (err, existing) => {
    if (existing) {
      db.run("INSERT OR REPLACE INTO extrap_oneoff (month, label, amount, sort_order, note) VALUES (?, ?, ?, ?, ?)", [month, label.trim(), amt, existing.sort_order, existing.note], function(err2) {
        if (err2) return res.status(500).json({ error: "Failed to add one-off." });
        return res.json({ id: this.lastID });
      });
    } else {
      db.get("SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM extrap_oneoff", (err2, row) => {
        const order = row ? row.next_order : 1;
        db.run("INSERT OR REPLACE INTO extrap_oneoff (month, label, amount, sort_order, note) VALUES (?, ?, ?, ?, '')", [month, label.trim(), amt, order], function(err3) {
          if (err3) return res.status(500).json({ error: "Failed to add one-off." });
          return res.json({ id: this.lastID });
        });
      });
    }
  });
});

// Update one-off entry
app.put("/api/extrapolate/oneoff/:id", (req, res) => {
  const { id } = req.params;
  const { month, label, amount, note } = req.body;
  if (!month || !/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ error: "Invalid month." });
  if (!label || typeof label !== "string" || !label.trim()) return res.status(400).json({ error: "Label required." });
  const amt = Number(amount);
  if (!Number.isFinite(amt)) return res.status(400).json({ error: "Valid amount required." });
  const noteVal = typeof note === "string" ? note.trim() : "";
  db.run("UPDATE extrap_oneoff SET month = ?, label = ?, amount = ?, note = ? WHERE id = ?", [month, label.trim(), amt, noteVal, id], function(err) {
    if (err) return res.status(500).json({ error: "Failed to update." });
    if (this.changes === 0) return res.status(404).json({ error: "Not found." });
    return res.json({ success: true });
  });
});

// Delete one-off entry
app.delete("/api/extrapolate/oneoff/:id", (req, res) => {
  const { id } = req.params;
  db.run("DELETE FROM extrap_oneoff WHERE id = ?", [id], function(err) {
    if (err) return res.status(500).json({ error: "Failed to delete." });
    if (this.changes === 0) return res.status(404).json({ error: "Not found." });
    return res.json({ success: true });
  });
});

// Get recurring expenses — disabled, tab is fully self-contained
app.get("/api/extrapolate/recurring", (req, res) => {
  return res.json([]);
});

// Reset all forecast data
app.post("/api/extrapolate/reset", (req, res) => {
  db.serialize(() => {
    db.run("DELETE FROM extrap_income");
    db.run("DELETE FROM extrap_oneoff");
    db.run("DELETE FROM extrap_settings WHERE id = 1", (err) => {
      if (err) return res.status(500).json({ error: "Failed to reset." });
      return res.json({ success: true });
    });
  });
});

// Reorder rows
app.patch("/api/extrapolate/reorder", (req, res) => {
  const { type, labels } = req.body;
  if (!type || !["income", "oneoff"].includes(type)) return res.status(400).json({ error: "Invalid type." });
  if (!Array.isArray(labels) || labels.length === 0) return res.status(400).json({ error: "labels required." });
  const table = type === "income" ? "extrap_income" : "extrap_oneoff";
  db.serialize(() => {
    const stmt = db.prepare(`UPDATE ${table} SET sort_order = ? WHERE label = ?`);
    for (let i = 0; i < labels.length; i++) {
      stmt.run(i + 1, labels[i]);
    }
    stmt.finalize((err) => {
      if (err) return res.status(500).json({ error: "Failed to reorder." });
      return res.json({ success: true });
    });
  });
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`Spend Less running at http://localhost:${PORT}`);
  console.log(`Database path: ${dbPath}`);
});

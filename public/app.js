// ===== GLOBALS & CONSTANTS =====
const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];

// SVG Icons (14x14, stroke-based)
const ICON = {
  edit: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
  delete: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
  note: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
  noteEmpty: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
  save: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
};

let categories = []; // loaded from server
let dateFormat = "MM/DD/YYYY"; // configurable date display format
let baseCurrency = "INR"; // configurable base currency
let forecastVisible = true; // whether the Forecast tab is shown in navigation
let currencyRates = []; // loaded from server
let abroadMode = { active: false, currency: "" }; // loaded from server
let entryCurrency = "abroad"; // per-entry override for the Add form: "abroad" | "home"

// Whether the expense currently being added should be converted from a foreign
// currency. Abroad mode must be on AND the per-entry pill left on "Abroad".
function entryIsAbroad() {
  return !!(abroadMode.active && abroadMode.currency && entryCurrency === "abroad");
}

// Currency symbol map (common currencies)
const CURRENCY_SYMBOLS = {
  INR: "₹", USD: "$", EUR: "€", GBP: "£", JPY: "¥", CNY: "¥",
  VND: "₫", THB: "฿", KRW: "₩", AUD: "A$", CAD: "C$", SGD: "S$",
  MYR: "RM", PHP: "₱", IDR: "Rp", AED: "د.إ", SAR: "﷼", BDT: "৳",
  LKR: "Rs", NPR: "Rs", PKR: "Rs", CHF: "CHF", SEK: "kr", NOK: "kr",
  DKK: "kr", NZD: "NZ$", ZAR: "R", BRL: "R$", MXN: "Mex$", RUB: "₽",
  TRY: "₺", PLN: "zł", HUF: "Ft", CZK: "Kč", TWD: "NT$", HKD: "HK$"
};

const SUPPORTED_CURRENCIES = [
  { code: "INR", name: "Indian Rupee" },
  { code: "USD", name: "US Dollar" },
  { code: "EUR", name: "Euro" },
  { code: "GBP", name: "British Pound" },
  { code: "JPY", name: "Japanese Yen" },
  { code: "CNY", name: "Chinese Yuan" },
  { code: "AUD", name: "Australian Dollar" },
  { code: "CAD", name: "Canadian Dollar" },
  { code: "CHF", name: "Swiss Franc" },
  { code: "SGD", name: "Singapore Dollar" },
  { code: "HKD", name: "Hong Kong Dollar" },
  { code: "NZD", name: "New Zealand Dollar" },
  { code: "KRW", name: "South Korean Won" },
  { code: "THB", name: "Thai Baht" },
  { code: "VND", name: "Vietnamese Dong" },
  { code: "MYR", name: "Malaysian Ringgit" },
  { code: "PHP", name: "Philippine Peso" },
  { code: "IDR", name: "Indonesian Rupiah" },
  { code: "TWD", name: "Taiwan Dollar" },
  { code: "AED", name: "UAE Dirham" },
  { code: "SAR", name: "Saudi Riyal" },
  { code: "BDT", name: "Bangladeshi Taka" },
  { code: "LKR", name: "Sri Lankan Rupee" },
  { code: "NPR", name: "Nepalese Rupee" },
  { code: "PKR", name: "Pakistani Rupee" },
  { code: "BRL", name: "Brazilian Real" },
  { code: "MXN", name: "Mexican Peso" },
  { code: "ZAR", name: "South African Rand" },
  { code: "RUB", name: "Russian Ruble" },
  { code: "TRY", name: "Turkish Lira" },
  { code: "PLN", name: "Polish Zloty" },
  { code: "SEK", name: "Swedish Krona" },
  { code: "NOK", name: "Norwegian Krone" },
  { code: "DKK", name: "Danish Krone" },
  { code: "HUF", name: "Hungarian Forint" },
  { code: "CZK", name: "Czech Koruna" }
];

function getCurrencySymbol(code) {
  return CURRENCY_SYMBOLS[code] || code;
}

function getCurrencyLocale(currency) {
  const locales = {
    INR: "en-IN",

    USD: "en-US",
    CAD: "en-CA",
    AUD: "en-AU",
    NZD: "en-NZ",
    SGD: "en-SG",
    HKD: "zh-HK",

    GBP: "en-GB",
    EUR: "de-DE",
    CHF: "de-CH",

    JPY: "ja-JP",
    CNY: "zh-CN",
    KRW: "ko-KR",
    TWD: "zh-TW",

    THB: "th-TH",
    VND: "vi-VN",
    MYR: "ms-MY",
    PHP: "en-PH",
    IDR: "id-ID",

    AED: "ar-AE",
    SAR: "ar-SA",

    BDT: "bn-BD",
    LKR: "en-LK",
    NPR: "ne-NP",
    PKR: "en-PK",

    BRL: "pt-BR",
    MXN: "es-MX",
    ZAR: "en-ZA",

    RUB: "ru-RU",
    TRY: "tr-TR",

    PLN: "pl-PL",
    SEK: "sv-SE",
    NOK: "nb-NO",
    DKK: "da-DK",
    HUF: "hu-HU",
    CZK: "cs-CZ"
  };

  return locales[currency] || "en-US";
}

// ===== HTML ESCAPE (XSS prevention) =====
function escapeHtml(str) {
  if (!str) return "";
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}

// ===== TOAST NOTIFICATIONS =====
function showToast(message, type, duration) {
  type = type || "info";
  duration = duration || 3000;
  const container = document.getElementById("toast-container");
  if (!container) return;
  const div = document.createElement("div");
  div.className = "toast toast-" + type;
  div.textContent = message;
  container.appendChild(div);
  setTimeout(() => { div.remove(); }, duration);
}
function showErrorToast(message, duration) {
  showToast(message, "error", duration || 4000);
}

// ===== CONFIRM MODAL (replaces native confirm()) =====
function showConfirm(title, message) {
  return new Promise((resolve) => {
    const overlay = document.getElementById("confirm-modal");
    document.getElementById("confirm-modal-title").textContent = title || "Confirm";
    document.getElementById("confirm-modal-message").textContent = message || "";
    overlay.classList.add("open");
    const yesBtn = document.getElementById("confirm-modal-yes");
    const noBtn = document.getElementById("confirm-modal-no");
    function onKey(e) { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cleanup(); resolve(false); } }
    function cleanup() { overlay.classList.remove("open"); yesBtn.removeEventListener("click", onYes); noBtn.removeEventListener("click", onNo); overlay.removeEventListener("click", onOverlay); document.removeEventListener("keydown", onKey, true); }
    function onYes() { cleanup(); resolve(true); }
    function onNo() { cleanup(); resolve(false); }
    function onOverlay(e) { if (e.target === overlay) { cleanup(); resolve(false); } }
    yesBtn.addEventListener("click", onYes);
    noBtn.addEventListener("click", onNo);
    overlay.addEventListener("click", onOverlay);
    document.addEventListener("keydown", onKey, true);
  });
}

// ===== THEME (auto-detect system preference, with user override) =====
function updateThemeColor() {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  const dark = document.documentElement.getAttribute("data-theme") === "dark";
  meta.setAttribute("content", dark ? "#000000" : "#f5efe6");
}
function applyTheme() {
  const saved = localStorage.getItem("theme-preference");
  if (saved === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
  } else if (saved === "light") {
    document.documentElement.setAttribute("data-theme", "light");
  } else {
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.setAttribute("data-theme", prefersDark ? "dark" : "light");
  }
  updateThemeColor();
}
applyTheme();
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if (!localStorage.getItem("theme-preference") || localStorage.getItem("theme-preference") === "auto") applyTheme();
});

// Theme toggle buttons
document.addEventListener("DOMContentLoaded", () => {
  const btns = document.querySelectorAll("[data-theme-choice]");
  const saved = localStorage.getItem("theme-preference") || "auto";
  btns.forEach(btn => {
    if (btn.dataset.themeChoice === saved) btn.classList.add("active");
    else btn.classList.remove("active");
    btn.addEventListener("click", () => {
      btns.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      const choice = btn.dataset.themeChoice;
      if (choice === "auto") {
        localStorage.removeItem("theme-preference");
      } else {
        localStorage.setItem("theme-preference", choice);
      }
      applyTheme();
    });
  });
});
if ("scrollRestoration" in history) {
  history.scrollRestoration = "manual";
}

// ===== HELPERS =====

// ---- Date-optional inputs: toggle "is-empty" class for cross-browser consistency ----
function syncDateOptionalClass(input) {
  if (input.value) {
    input.classList.remove("is-empty");
  } else {
    input.classList.add("is-empty");
  }
}
document.querySelectorAll("input.date-optional").forEach(input => {
  syncDateOptionalClass(input);
  input.addEventListener("change", () => syncDateOptionalClass(input));
  input.addEventListener("input", () => syncDateOptionalClass(input));
});

function localDateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
function todayStr() { return localDateStr(new Date()); }
function formatDate(isoStr) {
  if (!isoStr) return "";
  const [y,m,d] = isoStr.split("-");
  if (dateFormat === "DD/MM/YYYY") return `${d}/${m}/${y}`;
  if (dateFormat === "YYYY-MM-DD") return isoStr;
  return `${m}/${d}/${y}`; // MM/DD/YYYY default
}
function formatAmount(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return getCurrencySymbol(baseCurrency) + " 0";

  return getCurrencySymbol(baseCurrency) + " " +
    new Intl.NumberFormat(getCurrencyLocale(baseCurrency), {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    }).format(num);
}
function formatAmountRounded(value) {
  const num = Math.round(Number(value) || 0);

  return getCurrencySymbol(baseCurrency) + " " +
    new Intl.NumberFormat(getCurrencyLocale(baseCurrency), {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(num);
}
function parseAmount(value) {
  if (value == null) return NaN;
  let s = String(value).trim().replace(/\s/g, "");
  if (!s) return NaN;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > -1 && lastDot > -1) {
    // Both separators present — the rightmost one is the decimal separator
    if (lastComma > lastDot) {
      s = s.replace(/\./g, "").replace(",", "."); // 1.234,56 (EU)
    } else {
      s = s.replace(/,/g, ""); // 1,234.56 (US)
    }
  } else if (lastComma > -1) {
    s = s.replace(",", "."); // 10,50 -> 10.50
  }
  return parseFloat(s);
}
function formatCategory(value) {
  if (!value) return "";
  return value.charAt(0).toUpperCase() + value.slice(1);
}
function lastDayOfMonth(year, month) { return new Date(year, month, 0); }
function populateGenericYearPicker(sel, includeAll) {
  const cur = new Date().getFullYear();
  const start = 2020, end = Math.max(cur + 2, 2032);
  sel.innerHTML = "";
  if (includeAll) {
    const o = document.createElement("option");
    o.value = "all"; o.textContent = "All Years";
    sel.appendChild(o);
  }
  for (let y = start; y <= end; y++) {
    const o = document.createElement("option");
    o.value = y; o.textContent = y;
    if (y === cur) o.selected = true;
    sel.appendChild(o);
  }
}
function getCategoryColor(name) {
  const cat = categories.find(c => c.name === name);
  return cat ? cat.color : "#6b7280";
}
function hexToRgba(hex, alpha) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!m) return hex;
  const r = parseInt(m[1], 16), g = parseInt(m[2], 16), b = parseInt(m[3], 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
function populateCategorySelect(sel, includeAll) {
  const current = sel.value;
  sel.innerHTML = "";
  if (includeAll) {
    const o = document.createElement("option");
    o.value = "all"; o.textContent = "All";
    sel.appendChild(o);
  }
  for (const cat of categories) {
    const o = document.createElement("option");
    o.value = cat.name; o.textContent = formatCategory(cat.name);
    sel.appendChild(o);
  }
  if (current && [...sel.options].some(o => o.value === current)) sel.value = current;
}

// ===== CSRF TOKEN =====
let csrfToken = null;

async function getCsrfToken() {
  try {
    const res = await fetch("/api/csrf-token");
    if (res.ok) {
      const data = await res.json();
      csrfToken = data.token;
    }
  } catch {}
}

// Fetch CSRF token on load
getCsrfToken();

// ===== SAFE FETCH WRAPPER =====
async function safeFetch(url, options) {
  options = options || {};
  // Auto-include CSRF token on state-changing requests
  if (csrfToken && options.method && ["POST", "PUT", "PATCH", "DELETE"].includes(options.method.toUpperCase())) {
    options.headers = options.headers || {};
    options.headers["X-CSRF-Token"] = csrfToken;
  }
  try {
    const res = await fetch(url, options);
    if (!res.ok && res.status === 429) {
      showErrorToast("Too many attempts. Please wait a moment.");
    }
    return res;
  } catch (err) {
    showErrorToast("Network error. Check your connection.");
    throw err;
  }
}

// ===== FOCUS TRAPPING FOR MODALS =====
function trapFocus(modalEl) {
  const focusable = modalEl.querySelectorAll(
    'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
  );
  if (focusable.length === 0) return null;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];

  function handler(e) {
    if (e.key !== "Tab") return;
    if (e.shiftKey) {
      if (document.activeElement === first) {
        e.preventDefault();
        last.focus();
      }
    } else {
      if (document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }
  modalEl.addEventListener("keydown", handler);
  first.focus();
  return () => modalEl.removeEventListener("keydown", handler);
}

let activeModalTrap = null;

// ===== TAB NAVIGATION =====
const tabBtns = document.querySelectorAll(".bottom-nav-btn");
const tabContents = document.querySelectorAll(".tab-content");
const TAB_ORDER = ["tracker", "reports", "forecast", "settings"];

function switchToTab(tabId) {
  const btn = document.querySelector(`.bottom-nav-btn[data-tab="${tabId}"]`);
  if (!btn) return;
  tabBtns.forEach(b => b.classList.remove("active"));
  tabContents.forEach(c => c.classList.remove("active"));
  btn.classList.add("active");
  const tabEl = document.getElementById(`tab-${tabId}`);
  tabEl.classList.add("active");
  if (tabId === "tracker") refreshAll();
  if (tabId === "reports") {
    loadReports();
    // Day pills render at init while this tab is hidden (zero width),
    // so refresh nav state now that the tab is visible.
    renderReportDayLinks();
    requestAnimationFrame(() => updateReportDaysNav());
  }
  if (tabId === "forecast") loadExtrapolateData();
}

tabBtns.forEach(btn => {
  btn.addEventListener("click", () => switchToTab(btn.dataset.tab));
});



// ===== TRACKER TAB =====
const expenseForm = document.getElementById("expense-form");
const dateInput = document.getElementById("date");
const detailsInput = document.getElementById("details");
const categoryInput = document.getElementById("category");
const amountInput = document.getElementById("amount");
window.addEventListener("load", () => {
  document.activeElement?.blur();
  requestAnimationFrame(() => {
    window.scrollTo(0, 0);
  });
});
const rowsEl = document.getElementById("expense-list");
const summaryGrid = document.getElementById("summary-grid");
const summaryMonthLabel = document.getElementById("summary-month-label");
const summaryTotalAmount = document.getElementById("summary-total-amount");
const summaryTotalCompare = document.getElementById("summary-total-compare");
const comparisonCtx = document.getElementById("comparison-chart");
const cumulativeCtx = document.getElementById("cumulative-chart");
const detailsList = document.getElementById("details-list");

const editModal = document.getElementById("edit-modal");
const editForm = document.getElementById("edit-form");
const editId = document.getElementById("edit-id");
const editDate = document.getElementById("edit-date");
const editDetails = document.getElementById("edit-details");
const editCategory = document.getElementById("edit-category");
const editAmount = document.getElementById("edit-amount");
const editAmountLabel = document.getElementById("edit-amount-label-text");
const editCancel = document.getElementById("edit-cancel");
let editOriginal = null;

let currentRows = [];
let comparisonChart;
let cumulativeChart;
let chartView = "amounts";
let allDetails = [];

// ===== CUSTOM AUTOCOMPLETE =====
let autocompleteDropdown = null;
let autocompleteActiveIndex = -1;

function setupAutocomplete(input, getItems) {
  // Wrap the input in a relative container
  const wrapper = document.createElement("div");
  wrapper.className = "autocomplete-wrap";
  input.parentNode.insertBefore(wrapper, input);
  wrapper.appendChild(input);

  const dropdown = document.createElement("div");
  dropdown.className = "autocomplete-dropdown";
  dropdown.setAttribute("role", "listbox");
  wrapper.appendChild(dropdown);

  function show(items, query) {
    dropdown.innerHTML = "";
    autocompleteActiveIndex = -1;
    if (!items.length) { dropdown.classList.remove("open"); return; }
    const lq = query.toLowerCase();
    for (let i = 0; i < Math.min(items.length, 8); i++) {
      const opt = document.createElement("div");
      opt.className = "autocomplete-option";
      opt.setAttribute("role", "option");
      opt.dataset.value = items[i];
      // Highlight matching text
      const idx = items[i].toLowerCase().indexOf(lq);
      if (idx >= 0 && lq.length > 0) {
        opt.innerHTML = escapeHtml(items[i].slice(0, idx)) +
          "<mark>" + escapeHtml(items[i].slice(idx, idx + lq.length)) + "</mark>" +
          escapeHtml(items[i].slice(idx + lq.length));
      } else {
        opt.textContent = items[i];
      }
      opt.addEventListener("mousedown", e => {
        e.preventDefault();
        input.value = items[i];
        hide();
        input.dispatchEvent(new Event("change", { bubbles: true }));
      });
      dropdown.appendChild(opt);
    }
    dropdown.classList.add("open");
  }

  function hide() {
    dropdown.classList.remove("open");
    autocompleteActiveIndex = -1;
  }

  function navigate(dir) {
    const opts = dropdown.querySelectorAll(".autocomplete-option");
    if (!opts.length) return;
    autocompleteActiveIndex += dir;
    if (autocompleteActiveIndex < 0) autocompleteActiveIndex = opts.length - 1;
    if (autocompleteActiveIndex >= opts.length) autocompleteActiveIndex = 0;
    opts.forEach((o, i) => o.classList.toggle("active", i === autocompleteActiveIndex));
  }

  input.addEventListener("input", () => {
    const q = input.value.trim();
    if (q.length < 2) { hide(); return; }
    const items = getItems(q);
    // Don't show if value exactly matches an item
    if (items.some(d => d.toLowerCase() === q.toLowerCase())) { hide(); return; }
    show(items, q);
  });

  input.addEventListener("keydown", e => {
    if (!dropdown.classList.contains("open")) return;
    if (e.key === "ArrowDown") { e.preventDefault(); navigate(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); navigate(-1); }
    else if (e.key === "Enter" && autocompleteActiveIndex >= 0) {
      e.preventDefault();
      const opts = dropdown.querySelectorAll(".autocomplete-option");
      if (opts[autocompleteActiveIndex]) {
        input.value = opts[autocompleteActiveIndex].dataset.value;
        hide();
        input.dispatchEvent(new Event("change", { bubbles: true }));
      }
    } else if (e.key === "Escape") {
      hide();
    }
  });

  input.addEventListener("blur", () => {
    setTimeout(hide, 150);
  });

  return { show, hide, dropdown };
}

// Setup autocomplete on details input (replaces datalist on all platforms)
const detailsAutocomplete = setupAutocomplete(detailsInput, q => {
  const lq = q.toLowerCase();
  return allDetails.filter(d => d.toLowerCase().includes(lq)).slice(0, 8);
});

// Remove native datalist — custom dropdown handles it
if (detailsList) {
  detailsList.remove();
  detailsInput.removeAttribute("list");
}

async function fetchExpenses() {
  const params = new URLSearchParams();

  // Default Tracker view: current month up to today only
  const now = new Date();

  params.set("year", now.getFullYear());
  params.set("month", now.getMonth() + 1);
  const today =
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  params.set("through", today);

  const res = await safeFetch(`/api/expenses?${params}`, { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to fetch expenses");
  return res.json();
}

function buildExpenseCard(row) {
  const card = document.createElement("div");
  card.className = "expense-card";

  const hasNote = Boolean(row.note && String(row.note).trim());
  const noteBtn = hasNote
    ? `<button class="action-btn btn-note" data-id="${row.id}" title="View note" aria-label="View note" aria-expanded="false">${ICON.note}</button>`
    : `<button class="action-btn btn-note notes-empty" data-id="${row.id}" title="No note" aria-label="No note" disabled>${ICON.noteEmpty}</button>`;

  const abroadMeta = (row.original_currency && row.original_amount)
    ? ` · ${getCurrencySymbol(row.original_currency)} ${new Intl.NumberFormat(getCurrencyLocale(row.original_currency), { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(row.original_amount)}`
    : '';

  card.innerHTML = `
    <div class="expense-card-row compact-row">
      <span class="card-dot" style="background:${getCategoryColor(row.category)}"></span>
      <span class="card-details">${escapeHtml(row.details)}</span>
      <span class="card-amount">${formatAmount(row.amount)}</span>
    </div>
    <div class="expense-card-row compact-row">
      <span class="card-meta">${escapeHtml(formatCategory(row.category))} · ${escapeHtml(formatDate(row.date))}${abroadMeta}</span>
      <span class="card-actions">${noteBtn}<button class="action-btn btn-edit" data-id="${row.id}" title="Edit" aria-label="Edit expense">${ICON.edit}</button><button class="action-btn delete btn-delete" data-id="${row.id}" title="Delete" aria-label="Delete expense">${ICON.delete}</button></span>
    </div>
    ${hasNote ? `<div class="note-expand" data-note-for="${row.id}" hidden><div class="note-expand-text">${escapeHtml(row.note)}</div><button type="button" class="note-edit-btn" data-id="${row.id}">Edit note</button></div>` : ""}`;
  return card;
}

// Return a local "YYYY-MM-DD" offset by `days` from a base date string.
function shiftDate(isoStr, days) {
  const [y, m, d] = isoStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d + days);
  return localDateStr(dt);
}

// Bucket key for a row's date (today/yesterday/lastweek/earlier).
function dateBucket(dateStr, today) {
  const yesterday = shiftDate(today, -1);
  const lastWeekStart = shiftDate(today, -7);
  if (dateStr === today) return "today";
  if (dateStr === yesterday) return "yesterday";
  if (dateStr >= lastWeekStart && dateStr < yesterday) return "lastweek";
  return "earlier";
}

function renderRows(rows) {
  currentRows = rows;
  rowsEl.innerHTML = "";
  const fragment = document.createDocumentFragment();

  // Group labels in display order; rows already arrive newest-first (date DESC).
  const groups = [
    { key: "today", label: "Today" },
    { key: "yesterday", label: "Yesterday" },
    { key: "lastweek", label: "Last Week" },
    { key: "earlier", label: "Earlier This Month" }
  ];

  const today = localDateStr(new Date());
  const buckets = { today: [], yesterday: [], lastweek: [], earlier: [] };
  for (const row of rows) buckets[dateBucket(row.date, today)].push(row);

  for (const group of groups) {
    const bucket = buckets[group.key];
    if (!bucket.length) continue;

    const subtotal = bucket.reduce((s, r) => s + (Number(r.amount) || 0), 0);

    const header = document.createElement("div");
    header.className = "group-header";
    header.innerHTML = `
      <span class="group-header-label">
        ${group.label}
      </span>
      <span class="group-header-meta">
        <span class="group-count">${bucket.length}</span>
        <span class="group-subtotal">${formatAmountRounded(subtotal)}</span>
      </span>`;
    fragment.appendChild(header);

    for (const row of bucket) fragment.appendChild(buildExpenseCard(row));
  }

  rowsEl.appendChild(fragment);
}

// Build one comparison segment: arrow + % (or New/—)
function compareSegment(current, baseline) {
  // No previous data → "New" if there's spending now, "—" otherwise
  if (baseline <= 0) {
    const cls = current > 0 ? "new" : "";
    return `<span class="summary-seg ${cls}">${current > 0 ? "New" : "—"}</span>`;
  }
  // No current spending but had a baseline → full decrease
  if (current <= 0) {
    return `<span class="summary-seg down">▼ 100%</span>`;
  }
  const pct = Math.round(((current - baseline) / baseline) * 100);
  if (pct === 0) return `<span class="summary-seg">—</span>`;
  const cls = pct > 0 ? "up" : "down";
  const arrow = pct > 0 ? "▲" : "▼";
  return `<span class="summary-seg ${cls}">${arrow} ${Math.abs(pct)}%</span>`;
}

// Combined line: three percentages with subtle dot separators
function comparisonLine(current, lastMonth, avg3, avg6) {
  const segs = [
    compareSegment(current, lastMonth),
    compareSegment(current, avg3),
    compareSegment(current, avg6)
  ];
  return `<div class="summary-compare">${segs.join('<span class="summary-sep">·</span>')}</div>`;
}

function pieTotal(pie) {
  return pie ? Object.values(pie).reduce((s, v) => s + (Number(v) || 0), 0) : 0;
}

function renderSummary(pieData, lastMonthPie, avg3Pie, avg6Pie) {
  const total = pieTotal(pieData);
  summaryTotalAmount.textContent = formatAmountRounded(total);
  // Hero total trend: same 1mo / 3mo / 6mo logic as categories.
  // Totals are sums of the pies (averaging is linear, so sum of avg pie = avg of totals).
  if (summaryTotalCompare) {
    summaryTotalCompare.innerHTML = comparisonLine(total, pieTotal(lastMonthPie), pieTotal(avg3Pie), pieTotal(avg6Pie));
  }
  summaryGrid.innerHTML = "";
  // Category items
  for (const cat of categories) {
    const val = pieData[cat.name] || 0;
    const lastMonthVal = lastMonthPie ? (lastMonthPie[cat.name] || 0) : 0;
    const avg3Val = avg3Pie ? (avg3Pie[cat.name] || 0) : 0;
    const avg6Val = avg6Pie ? (avg6Pie[cat.name] || 0) : 0;
    const div = document.createElement("div");
    div.className = "summary-item";
    div.innerHTML = `<span class="summary-dot" style="background:${cat.color}"></span><div class="summary-info"><span class="summary-label">${escapeHtml(formatCategory(cat.name))}</span><span class="summary-amount">${formatAmountRounded(val)}</span>${comparisonLine(val, lastMonthVal, avg3Val, avg6Val)}</div>`;
    summaryGrid.appendChild(div);
  }
}

async function refreshAll() {
  try {
    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();
    const today = localDateStr(now);

    // Previous month (handles January → December of previous year)
    const prevDate = new Date(year, month - 2, 1);
    const prevMonth = prevDate.getMonth() + 1;
    const prevYear = prevDate.getFullYear();

    // Same-day cutoff for previous month, clamped to month length
    // (e.g. today is Mar 31, last month Feb has 28 days → cutoff Feb 28)
    const lastDayPrev = new Date(prevYear, prevMonth, 0).getDate();
    const prevDay = Math.min(now.getDate(), lastDayPrev);
    const prevThrough = `${prevYear}-${String(prevMonth).padStart(2, "0")}-${String(prevDay).padStart(2, "0")}`;

    const [rows, summaryRes, avgRes] = await Promise.all([
      fetchExpenses(),
      fetch(`/api/charts?month=${month}&year=${year}&through=${today}`, { cache: "no-store" }).then(r => r.ok ? r.json() : null).catch(() => null),
      fetch(`/api/charts/average?month=${month}&year=${year}&through=${today}`, { cache: "no-store" }).then(r => r.ok ? r.json() : null).catch(() => null)
    ]);

    renderRows(rows);

    if (summaryRes) {
      const mn = MONTH_NAMES[month - 1];
      summaryMonthLabel.textContent = `${mn} ${year}`.toUpperCase();
      renderSummary(
        summaryRes.pie,
        avgRes ? avgRes.lastMonth : null,
        avgRes ? avgRes.avg3 : null,
        avgRes ? avgRes.avg6 : null
      );
    }
  } catch (err) {
    // Error toast already shown by safeFetch if network fails
  }
}

// ===== REFRESH =====
// Re-pull data for whichever tab is currently visible. Reuses the same
// loaders used on first paint / after edits, so nothing new to maintain.
async function refreshActiveTab() {
  const tab = document.querySelector(".bottom-nav-btn.active")?.dataset.tab || "tracker";
  if (tab === "reports") { await loadReports(); updateReportDaysNav(); return; }
  if (tab === "forecast") { await loadExtrapolateData(); return; }
  await refreshAll();
}

// True when a dialog/sheet is open — avoid yanking the list out from
// under an in-progress edit or form entry.
function anyOverlayOpen() {
  return !!document.querySelector(".modal-overlay.open, .mobile-form-overlay.open");
}

// Keyboard shortcuts use public/shortcuts.js as their single source of truth
// for matching and for the shortcuts sheet.
const SpendLessShortcutState = { returnFocus: null };

function spendLessShortcutItems() {
  const source = window.SpendLessShortcuts && Array.isArray(window.SpendLessShortcuts.groups)
    ? window.SpendLessShortcuts.groups : [];
  const items = [];
  source.forEach((group) => {
    (group.items || []).forEach((item) => { if (item && item.match) items.push(item); });
  });
  return items;
}

function spendLessShortcutMatches(item, event) {
  const match = item.match;
  if (!match || match.context) return false;
  const mod = event.metaKey || event.ctrlKey;
  if (match.mod) {
    if (!mod || event.altKey || event.shiftKey) return false;
  } else {
    if (mod || event.altKey) return false;
    if (event.shiftKey && match.key !== "?") return false;
  }
  if (match.code && event.code) return event.code === match.code;
  if (match.key === "Escape") return event.key === "Escape";
  return String(event.key || "").toLowerCase() === String(match.key || "").toLowerCase();
}

function spendingShortcutTextTarget(target) {
  return target instanceof Element
    && Boolean(target.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]'));
}

function spendLessShortcutsOpen() {
  const modal = document.getElementById("shortcuts-modal");
  return !!(modal && modal.classList.contains("open"));
}

function renderSpendLessShortcuts() {
  const list = document.getElementById("shortcuts-list");
  const source = window.SpendLessShortcuts && Array.isArray(window.SpendLessShortcuts.groups)
    ? window.SpendLessShortcuts.groups : [];
  if (!list) return;
  const isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent || "");
  list.textContent = "";
  source.forEach((group) => {
    const section = document.createElement("section");
    section.className = "shortcuts-group";
    const title = document.createElement("h3");
    title.className = "shortcuts-group-title";
    title.textContent = group.title || "";
    section.appendChild(title);
    (group.items || []).forEach((item) => {
      const row = document.createElement("div");
      row.className = "shortcuts-row";
      const keys = document.createElement("kbd");
      keys.className = "shortcuts-keys";
      keys.textContent = isMac ? item.mac : item.other;
      const action = document.createElement("span");
      action.className = "shortcuts-action";
      action.textContent = item.action || "";
      row.appendChild(keys);
      row.appendChild(action);
      section.appendChild(row);
    });
    list.appendChild(section);
  });
}

function openSpendLessShortcuts() {
  if (spendLessShortcutsOpen()) return;
  SpendLessShortcutState.returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  renderSpendLessShortcuts();
  const modal = document.getElementById("shortcuts-modal");
  if (!modal) return;
  modal.classList.add("open");
  document.body.style.overflow = "hidden";
  const close = document.getElementById("shortcuts-close");
  if (close) close.focus({ preventScroll: true });
}

function closeSpendLessShortcuts(restoreFocus) {
  if (!spendLessShortcutsOpen()) return false;
  const modal = document.getElementById("shortcuts-modal");
  modal.classList.remove("open");
  document.body.style.overflow = "";
  const target = SpendLessShortcutState.returnFocus;
  SpendLessShortcutState.returnFocus = null;
  if (restoreFocus && target && target.isConnected && typeof target.focus === "function") {
    target.focus({ preventScroll: true });
  }
  return true;
}

function focusSpendLessSearch() {
  if (!document.getElementById("tab-reports").classList.contains("active")) {
    switchToTab("reports");
  }
  const desktop = document.getElementById("report-search");
  const mobile = document.getElementById("mobile-report-search");
  const visible = (el) => !!(el && el.offsetParent !== null);
  const target = (visible(desktop) && desktop) || (visible(mobile) && mobile) || desktop || mobile;
  if (!target) return;
  target.focus({ preventScroll: true });
  if (typeof target.select === "function") target.select();
}

function startSpendLessExpense() {
  if (!document.getElementById("tab-tracker").classList.contains("active")) {
    switchToTab("tracker");
  }
  const isMobile = window.matchMedia("(max-width: 768px)").matches;
  const overlay = document.getElementById("mobile-form-overlay");
  if (isMobile && overlay && !overlay.classList.contains("open")) {
    const fab = document.getElementById("mobile-add-fab");
    if (fab) fab.click();
  }
  const details = document.getElementById("details");
  if (details) {
    details.focus({ preventScroll: true });
    if (typeof details.select === "function" && !details.value) details.select();
  }
}

function saveSpendLessOpenModal() {
  const editModalEl = document.getElementById("edit-modal");
  if (editModalEl && editModalEl.classList.contains("open")) {
    const form = document.getElementById("edit-form");
    const saveBtn = form && form.querySelector(".save-btn");
    if (saveBtn && saveBtn.disabled) return true;
    if (form) {
      if (typeof form.requestSubmit === "function") form.requestSubmit();
      else form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
    }
    return true;
  }
  const notesModalEl = document.getElementById("notes-modal");
  if (notesModalEl && notesModalEl.classList.contains("open")) {
    const btn = document.getElementById("notes-save-btn");
    if (btn && !btn.disabled) btn.click();
    return true;
  }
  const addOverlay = document.getElementById("mobile-form-overlay");
  const active = document.activeElement;
  const inExpenseForm = active instanceof Element && !!active.closest("#expense-form");
  if ((addOverlay && addOverlay.classList.contains("open")) || inExpenseForm) {
    const form = document.getElementById("expense-form");
    if (form) {
      if (typeof form.requestSubmit === "function") form.requestSubmit();
      else form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
    }
    return true;
  }
  return false;
}

function closeSpendLessTopLayer() {
  const confirmModal = document.getElementById("confirm-modal");
  if (confirmModal && confirmModal.classList.contains("open")) {
    const no = document.getElementById("confirm-modal-no");
    if (no) no.click();
    return true;
  }
  if (closeSpendLessShortcuts(true)) return true;
  const mobileForm = document.getElementById("mobile-form-overlay");
  if (mobileForm && mobileForm.classList.contains("open")) {
    const close = document.getElementById("mobile-form-close");
    if (close) close.click();
    return true;
  }
  const reportFilter = document.getElementById("mobile-report-filter-overlay");
  if (reportFilter && reportFilter.classList.contains("open")) {
    const close = document.getElementById("mobile-report-filter-close");
    if (close) close.click();
    return true;
  }
  const editModalEl = document.getElementById("edit-modal");
  if (editModalEl && editModalEl.classList.contains("open")) {
    closeEditModal();
    return true;
  }
  const notesModalEl = document.getElementById("notes-modal");
  if (notesModalEl && notesModalEl.classList.contains("open")) {
    closeNotesModal();
    return true;
  }
  return false;
}

document.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || event.isComposing || event.repeat) return;

  if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key === "Enter") {
    if (spendLessShortcutsOpen()) return;
    if (document.querySelector(".modal-overlay.open, .mobile-form-overlay.open")) {
      if (saveSpendLessOpenModal()) event.preventDefault();
    }
    return;
  }

  const items = spendLessShortcutItems();
  const active = document.activeElement;
  const inField = spendingShortcutTextTarget(event.target) || spendingShortcutTextTarget(active);
  for (const item of items) {
    if (!spendLessShortcutMatches(item, event)) continue;
    if (inField && !item.match.allowInField) continue;
    if (anyOverlayOpen() && item.id !== "escape") continue;

    if (item.id === "search") {
      event.preventDefault();
      closeSpendLessShortcuts(false);
      focusSpendLessSearch();
      return;
    }
    if (item.id === "shortcuts") {
      event.preventDefault();
      openSpendLessShortcuts();
      return;
    }
    if (item.id === "new-expense") {
      event.preventDefault();
      startSpendLessExpense();
      return;
    }
    if (item.id === "escape") {
      if (closeSpendLessTopLayer()) event.preventDefault();
      return;
    }
  }
});

document.getElementById("shortcuts-close")?.addEventListener("click", () => closeSpendLessShortcuts(true));
document.getElementById("shortcuts-modal")?.addEventListener("click", (event) => {
  if (event.target === document.getElementById("shortcuts-modal")) closeSpendLessShortcuts(true);
});

let lastAutoRefresh = Date.now();
const AUTO_REFRESH_MIN_MS = 30000;
let refreshing = false;

async function manualRefresh() {
  if (refreshing) return false;
  const btn = document.getElementById("refresh-btn");
  refreshing = true;
  if (btn) {
    btn.disabled = true;
    btn.classList.add("spinning");
  }
  try {
    await refreshActiveTab();
    populateDetailsList();
    showToast("Updated", "success");
    return true;
  } catch (err) {
    showToast(err.message || "Refresh failed", "error");
    return false;
  } finally {
    refreshing = false;
    if (btn) {
      btn.disabled = false;
      btn.classList.remove("spinning");
    }
  }
}

async function autoRefresh() {
  if (document.hidden || anyOverlayOpen()) return;
  const now = Date.now();
  if (now - lastAutoRefresh < AUTO_REFRESH_MIN_MS) return;
  lastAutoRefresh = now;
  await refreshActiveTab();
}

document.getElementById("refresh-btn")?.addEventListener("click", manualRefresh);
// Returning to the app/PWA (or the browser tab) re-pulls data, so edits
// made elsewhere (e.g. an AI agent hitting the API) show up automatically.
document.addEventListener("visibilitychange", () => { if (!document.hidden) autoRefresh(); });
window.addEventListener("focus", autoRefresh);

// ===== PULL TO REFRESH (touch phones) =====
// Desktop/web keeps the header refresh icon. Touch devices in the mobile layout
// pull down at the top of the page; the same manualRefresh() runs. The pill is
// fixed and the page itself is never transformed.
const PULL_MEDIA = window.matchMedia("(max-width: 899px) and (pointer: coarse)");
const PULL_THRESHOLD = 56;
const PULL_MAX = 90;
const PULL_RESISTANCE = 0.7;
const PULL_MIN_SPIN = 500;
const PULL_START_OFFSET = -36;

let pullGesture = null;
let pullBusy = false;

function pullElements() {
  return {
    pill: document.getElementById("pull-refresh"),
    label: document.getElementById("pull-refresh-label"),
  };
}

function hidePullIndicator() {
  const { pill, label } = pullElements();
  if (!pill) return;
  pill.classList.remove("pulling", "armed", "refreshing");
  pill.style.opacity = "0";
  pill.style.transform = `translate(-50%, ${PULL_START_OFFSET}px)`;
  if (label) label.textContent = "Pull to refresh";
}

function paintPullIndicator(distance, gesture) {
  const { pill, label } = pullElements();
  if (!pill) return;
  const armed = distance >= PULL_THRESHOLD;
  pill.classList.add("pulling");
  pill.classList.remove("refreshing");
  pill.classList.toggle("armed", armed);
  pill.style.opacity = String(Math.min(1, distance / 48));
  pill.style.transform = `translate(-50%, ${PULL_START_OFFSET + distance}px)`;
  if (label && label.textContent !== (armed ? "Release to refresh" : "Pull to refresh")) {
    label.textContent = armed ? "Release to refresh" : "Pull to refresh";
  }
  if (gesture) gesture.armed = armed;
}

function pullPageTop() {
  return (window.scrollY || document.documentElement.scrollTop || 0) <= 0;
}

function pullAllowed() {
  if (!PULL_MEDIA.matches) return false;
  if (refreshing || pullBusy) return false;
  if (!pullPageTop()) return false;
  if (anyOverlayOpen()) return false;
  return true;
}

function onPullStart(event) {
  if (event.touches.length !== 1) return;
  if (!pullAllowed()) return;
  const touch = event.touches[0];
  pullGesture = {
    id: touch.identifier,
    startX: touch.clientX,
    startY: touch.clientY,
    distance: 0,
    armed: false,
    mode: null,
  };
}

function onPullMove(event) {
  const gesture = pullGesture;
  if (!gesture) return;
  if (event.touches.length > 1) {
    pullGesture = null;
    hidePullIndicator();
    return;
  }
  const touch = Array.from(event.touches).find((item) => item.identifier === gesture.id);
  if (!touch) return;

  const dx = touch.clientX - gesture.startX;
  const dy = touch.clientY - gesture.startY;

  if (!gesture.mode) {
    // Let horizontal swipes and upward scrolls behave normally.
    if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) {
      pullGesture = null;
      return;
    }
    if (dy < -6) {
      pullGesture = null;
      return;
    }
    if (dy <= 6) return;
    gesture.mode = "pull";
  }

  if (!pullPageTop()) {
    pullGesture = null;
    hidePullIndicator();
    return;
  }

  if (event.cancelable) event.preventDefault();
  gesture.distance = Math.max(0, Math.min(PULL_MAX, dy * PULL_RESISTANCE));
  paintPullIndicator(gesture.distance, gesture);
}

function onPullEnd() {
  const gesture = pullGesture;
  if (!gesture) return;
  pullGesture = null;
  if (gesture.mode !== "pull") return;
  if (gesture.distance >= PULL_THRESHOLD) {
    runPullRefresh();
  } else {
    hidePullIndicator();
  }
}

function onPullCancel() {
  if (!pullGesture) return;
  pullGesture = null;
  hidePullIndicator();
}

async function runPullRefresh() {
  const { pill, label } = pullElements();
  if (!pill) return;
  pullBusy = true;
  pill.classList.remove("pulling");
  pill.classList.add("armed", "refreshing");
  pill.style.opacity = "1";
  pill.style.transform = `translate(-50%, ${PULL_START_OFFSET + PULL_THRESHOLD}px)`;
  if (label) label.textContent = "Refreshing\u2026";

  const startedAt = Date.now();
  await manualRefresh();
  const remaining = PULL_MIN_SPIN - (Date.now() - startedAt);
  if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));

  hidePullIndicator();
  pullBusy = false;
}

document.addEventListener("touchstart", onPullStart, { passive: true });
document.addEventListener("touchmove", onPullMove, { passive: false });
document.addEventListener("touchend", onPullEnd, { passive: true });
document.addEventListener("touchcancel", onPullCancel, { passive: true });
PULL_MEDIA.addEventListener("change", () => {
  if (PULL_MEDIA.matches) return;
  pullGesture = null;
  hidePullIndicator();
});

async function populateDetailsList() {
  try {
    const res = await fetch("/api/details");
    if (res.ok) allDetails = await res.json();
  } catch {}
}

// Details input: trigger autocomplete + suggestion lookup
let suggestionDebounce = null;
let lastSuggestionQuery = "";
let suggestionReqId = 0;

detailsInput.addEventListener("input", () => {
  clearTimeout(suggestionDebounce);
  suggestionDebounce = setTimeout(fetchSuggestions, 400);
});

detailsInput.addEventListener("change", () => {
  clearTimeout(suggestionDebounce);
  fetchSuggestions();
});

// ===== SMART SUGGESTIONS (auto-fill category + amount for item) =====
async function fetchSuggestions() {
  const q = detailsInput.value.trim();

  if (!q || q.length < 2) {
    lastSuggestionQuery = "";
    return;
  }

  if (q.toLowerCase() === lastSuggestionQuery) return;
  lastSuggestionQuery = q.toLowerCase();
  const reqId = ++suggestionReqId;

  try {
    const res = await fetch(`/api/suggestions?item=${encodeURIComponent(q)}`);
    if (!res.ok) return;
    const data = await res.json();
    if (reqId !== suggestionReqId) return;
    applySuggestions(data);
  } catch {}
}

function applySuggestions({ category, amount }) {
  if (category && category !== categoryInput.value) {
    categoryInput.value = category;
    flashAutofill(categoryInput);
  }

  if (amount != null && !amountInput.value) {
    amountInput.value = amount;
    flashAutofill(amountInput);
  }
}

function flashAutofill(el) {
  el.classList.remove("autofilled");
  void el.offsetWidth; // Force reflow
  el.classList.add("autofilled");
}

function hideSuggestions() {
  lastSuggestionQuery = "";
}

// ===== EDIT MODAL =====
function openEditModal(row) {
  editId.value = row.id; editDate.value = row.date; editDetails.value = row.details;
  populateCategorySelect(editCategory, false);
  editCategory.value = row.category;
  if (row.original_currency && row.original_amount) {
    const rate = row.exchange_rate || (currencyRates.find(r => r.code === row.original_currency) || {}).rate || null;
    editOriginal = { currency: row.original_currency, rate };
    editAmount.value = row.original_amount;
    if (editAmountLabel) editAmountLabel.textContent = `Amount (${getCurrencySymbol(row.original_currency)})`;
  } else {
    editOriginal = null;
    editAmount.value = row.amount;
    if (editAmountLabel) editAmountLabel.textContent = `Amount (${getCurrencySymbol(baseCurrency)})`;
  }
  document.getElementById("edit-note").value = row.note || "";
  editModal.classList.add("open");
  document.body.style.overflow = "hidden";
  if (activeModalTrap) activeModalTrap();
  activeModalTrap = trapFocus(editModal.querySelector(".modal-content"));
}
function closeEditModal() {
  editModal.classList.remove("open");
  document.body.style.overflow = "";
  if (activeModalTrap) { activeModalTrap(); activeModalTrap = null; }
}

// ===== TRACKER TABLE CLICK HANDLERS =====
rowsEl.addEventListener("click", async e => {
  const btn = e.target.closest("button"); if (!btn) return;
  const id = parseInt(btn.dataset.id, 10);
  const row = currentRows.find(r => r.id === id); if (!row) return;
  if (btn.classList.contains("btn-note")) { toggleNoteExpand(id); }
  else if (btn.classList.contains("note-edit-btn")) { openNotesModal(row); }
  else if (btn.classList.contains("btn-edit")) { openEditModal(row); }
  else if (btn.classList.contains("btn-delete")) {
    if (!await showConfirm("Delete Expense", `${formatDate(row.date)} — ${row.details} — ${formatAmount(row.amount)}`)) return;
    btn.disabled = true;
    btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg>';
    btn.style.opacity = "0.5";
    btn.style.pointerEvents = "none";
    const siblings = btn.parentElement.querySelectorAll("button");
    siblings.forEach(s => { s.disabled = true; s.style.pointerEvents = "none"; });
    try {
      const res = await safeFetch(`/api/expenses/${id}`, { method: "DELETE" });
      if (res.ok) { await refreshAll(); populateDetailsList(); }
      else { alert("Failed to delete"); siblings.forEach(s => { s.disabled = false; s.style.pointerEvents = ""; }); btn.innerHTML = ICON.delete; btn.style.opacity = ""; }
    } catch {
      siblings.forEach(s => { s.disabled = false; s.style.pointerEvents = ""; }); btn.innerHTML = ICON.delete; btn.style.opacity = "";
    }
  }
});

editForm.addEventListener("submit", async e => {
  e.preventDefault();
  const id = parseInt(editId.value, 10);
  const amountVal = editAmount.value.trim();
  const amountNum = parseAmount(amountVal);
  if (isNaN(amountNum) || amountNum <= 0) { alert("Please enter a valid amount."); return; }
  if (editOriginal && !editOriginal.rate) { alert(`No exchange rate found for ${editOriginal.currency}. Please set a rate in Settings.`); return; }
  const saveBtn = editForm.querySelector(".save-btn");
  saveBtn.disabled = true;
  saveBtn.textContent = "Saving...";
  try {
    const editNoteVal = document.getElementById("edit-note").value.trim();
    const body = { date: editDate.value, details: editDetails.value.trim(), category: editCategory.value, amount: amountNum, note: editNoteVal };
    if (editOriginal) {
      body.original_amount = amountNum;
      body.original_currency = editOriginal.currency;
      body.exchange_rate = editOriginal.rate;
      body.amount = Math.round(amountNum * editOriginal.rate * 100) / 100;
    }
    const res = await safeFetch(`/api/expenses/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (res.ok) { closeEditModal(); await refreshAll(); await loadReports(); populateDetailsList(); }
    else { const err = await res.json(); alert(err.error || "Failed to update"); }
  } catch {}
  saveBtn.disabled = false;
  saveBtn.textContent = "Save";
});
editCancel.addEventListener("click", closeEditModal);

// ===== ADD EXPENSE =====
const addExpenseMsg = document.getElementById("add-expense-msg");
const addBtn = document.getElementById("add-btn");
let isSubmitting = false;

expenseForm.addEventListener("submit", async e => {
  e.preventDefault();
  if (isSubmitting) return;

  isSubmitting = true;
  addBtn.disabled = true;
  addBtn.textContent = "Adding...";

  const date = dateInput.value;
  const details = detailsInput.value.trim();
  const category = categoryInput.value;
  const amount = amountInput.value.trim();

  if (!date || !details || !category || !amount) {
    isSubmitting = false;
    addBtn.disabled = false;
    addBtn.textContent = "Add expense";
    return;
  }
  const amountNum = parseAmount(amount);
  if (isNaN(amountNum) || amountNum <= 0) {
    addExpenseMsg.textContent = "Please enter a valid amount (e.g. 10.50).";
    addExpenseMsg.className = "form-msg error";
    isSubmitting = false;
    addBtn.disabled = false;
    addBtn.textContent = "Add expense";
    return;
  }

  // Abroad mode requires a saved rate — block rather than silently store the
  // foreign amount as if it were base currency. (A "Home" entry skips this.)
  if (entryCurrency === "abroad" && abroadMode.active && abroadMode.currency && !currencyRates.find(r => r.code === abroadMode.currency)) {
    addExpenseMsg.textContent = `No exchange rate set for ${abroadMode.currency}. Add one in Settings before logging a foreign expense.`;
    addExpenseMsg.className = "form-msg error";
    isSubmitting = false;
    addBtn.disabled = false;
    addBtn.textContent = "Add expense";
    return;
  }

  // Duplicate check (skip if offline — not critical)
  if (navigator.onLine) {
    try {
      // Use the final base-currency amount for duplicate check
      let dupAmount = amountNum;
      if (entryIsAbroad()) {
        const rate = currencyRates.find(r => r.code === abroadMode.currency);
        if (rate) dupAmount = Math.round(amountNum * rate.rate * 100) / 100;
      }
      const dupRes = await safeFetch("/api/expenses/check-duplicate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, details, amount: dupAmount })
      });
      if (dupRes.ok) {
        const { duplicate } = await dupRes.json();
        if (duplicate) {
          if (!await showConfirm("Possible Duplicate", `A similar entry already exists:\n${formatDate(date)} — ${details} — ${amount}\n\nAdd anyway?`)) {
            isSubmitting = false;
            addBtn.disabled = false;
            addBtn.textContent = "Add expense";
            return;
          }
        }
      }
    } catch {}
  }

  // Block submission if offline
  if (!navigator.onLine) {
    addExpenseMsg.textContent = "You're offline. Connect to the internet to add expenses.";
    addExpenseMsg.className = "form-msg error";
    isSubmitting = false;
    addBtn.disabled = false;
    addBtn.textContent = "Add expense";
    return;
  }

  let addSuccess = false;
  try {
    // Build request body — handle abroad mode conversion
    const body = { date, details, category, amount: amountNum };
    const noteVal = document.getElementById("note").value.trim();
    if (noteVal) body.note = noteVal;

    if (entryIsAbroad()) {
      const rate = currencyRates.find(r => r.code === abroadMode.currency);
      if (rate) {
        body.original_amount = amountNum;
        body.original_currency = abroadMode.currency;
        body.exchange_rate = rate.rate;
        body.amount = Math.round(amountNum * rate.rate * 100) / 100; // Convert to base currency
      }
    }

    const res = await safeFetch("/api/expenses", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (res.ok) {
      addSuccess = true;
      addExpenseMsg.textContent = "Expense added successfully.";
      addExpenseMsg.className = "form-msg success";
      entryCurrency = "abroad"; // reset the per-entry pill to the global default
      updateAbroadModeInfo();
      detailsInput.value = ""; amountInput.value = "";
      document.getElementById("note").value = "";
      document.getElementById("note-field-wrap").style.display = "none";
      document.getElementById("note-toggle-link").textContent = "Add note";
      hideSuggestions();
      detailsAutocomplete.hide();
      await refreshAll(); populateDetailsList();
      setTimeout(() => { addExpenseMsg.textContent = ""; addExpenseMsg.className = "form-msg"; }, 3000);
    } else {
      const err = await res.json().catch(() => ({}));
      addExpenseMsg.textContent = err.error || "Failed to add expense. Please try again.";
      addExpenseMsg.className = "form-msg error";
    }
  } catch {
    addExpenseMsg.textContent = "Could not add expense. Check your internet connection.";
    addExpenseMsg.className = "form-msg error";
  }
  isSubmitting = false;
  addBtn.disabled = false;
  addBtn.textContent = "Add expense";

  // Close mobile form only on success
  if (addSuccess) {
    const mobileOverlay = document.getElementById("mobile-form-overlay");
    if (mobileOverlay && mobileOverlay.classList.contains("open") && window.matchMedia("(max-width: 768px)").matches) {
      document.getElementById("mobile-form-close").click();
    }
  }
});

document.getElementById("date-today-btn").addEventListener("click", () => {
  dateInput.value = todayStr();
});

document.getElementById("clear-form-btn").addEventListener("click", () => {
  dateInput.value = todayStr();
  detailsInput.value = "";
  amountInput.value = "";
  document.getElementById("note").value = "";
  document.getElementById("note-field-wrap").style.display = "none";
  document.getElementById("note-toggle-link").textContent = "Add note";
  if (categories.length) categoryInput.value = categories[0].name;
  entryCurrency = "abroad";
  updateAbroadModeInfo();
  detailsAutocomplete.hide();
  hideSuggestions();
  addExpenseMsg.textContent = "";
  addExpenseMsg.className = "form-msg";
});

// ===== NOTE TOGGLE =====
document.getElementById("note-toggle-link").addEventListener("click", e => {
  e.preventDefault();
  const wrap = document.getElementById("note-field-wrap");
  const link = document.getElementById("note-toggle-link");
  if (wrap.style.display === "none") {
    wrap.style.display = "block";
    link.textContent = "Hide note";
    document.getElementById("note").focus();
  } else {
    wrap.style.display = "none";
    link.textContent = "Add note";
  }
});

// ===== NOTES MODAL =====
let notesCurrentExpenseId = null;

function toggleNoteExpand(id) {
  const panels = document.querySelectorAll(`[data-note-for="${id}"]`);
  if (!panels.length) return;
  const expand = panels[0].hidden;
  panels.forEach(panel => { panel.hidden = !expand; });
  document.querySelectorAll(`.btn-note[data-id="${id}"], .rpt-note-btn[data-id="${id}"]`).forEach(btn => {
    if (!btn.disabled) btn.setAttribute("aria-expanded", String(expand));
  });
}

function openNotesModal(row) {
  notesCurrentExpenseId = row.id;
  document.getElementById("notes-modal-details").textContent = `${formatDate(row.date)} — ${row.details} — ${formatAmount(row.amount)}`;
  document.getElementById("notes-modal-text").value = row.note || "";
  const modal = document.getElementById("notes-modal");
  modal.classList.add("open");
  document.body.style.overflow = "hidden";
  if (activeModalTrap) activeModalTrap();
  activeModalTrap = trapFocus(modal.querySelector(".modal-content"));
  document.getElementById("notes-modal-text").focus();
}

function closeNotesModal() {
  document.getElementById("notes-modal").classList.remove("open");
  document.body.style.overflow = "";
  notesCurrentExpenseId = null;
  if (activeModalTrap) { activeModalTrap(); activeModalTrap = null; }
}

document.getElementById("notes-cancel-btn").addEventListener("click", closeNotesModal);

document.getElementById("notes-save-btn").addEventListener("click", async () => {
  if (!notesCurrentExpenseId) return;
  const noteText = document.getElementById("notes-modal-text").value.trim();
  const row = currentRows.find(r => r.id === notesCurrentExpenseId) || reportRows.find(r => r.id === notesCurrentExpenseId);
  if (!row) { closeNotesModal(); return; }

  const saveBtn = document.getElementById("notes-save-btn");
  saveBtn.disabled = true;
  saveBtn.textContent = "Saving...";
  try {
    const res = await safeFetch(`/api/expenses/${notesCurrentExpenseId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date: row.date,
        details: row.details,
        category: row.category,
        amount: row.amount,
        original_amount: row.original_amount || null,
        original_currency: row.original_currency || null,
        exchange_rate: row.exchange_rate || null,
        note: noteText
      })
    });
    if (res.ok) {
      closeNotesModal();
      showToast("Note saved", "success");
      await refreshAll();
      await loadReports();
    } else {
      const err = await res.json();
      showErrorToast(err.error || "Failed to save note");
    }
  } catch {}
  saveBtn.disabled = false;
  saveBtn.textContent = "Save";
});

// ===== REPORTS TAB =====
const reportYear = document.getElementById("report-year");
const reportMonth = document.getElementById("report-month");
const reportCategory = document.getElementById("report-category");
const reportSearch = document.getElementById("report-search");
const reportWrap = document.getElementById("report-table-wrap");
const chartsContent = document.getElementById("charts-content");
const reportBatchBar = document.getElementById("report-batch-bar");
const reportSelectedCount = document.getElementById("report-selected-count");
const reportBatchCategory = document.getElementById("report-batch-category");
const reportBatchDetails = document.getElementById("report-batch-details");
const reportApplyCategory = document.getElementById("report-apply-category");
const reportApplyDetails = document.getElementById("report-apply-details");
const reportClearSelection = document.getElementById("report-clear-selection");
const reportDayLinks = document.getElementById("report-day-links");
const reportDaysPrev = document.getElementById("report-days-prev");
const reportDaysNext = document.getElementById("report-days-next");
let reportRows = [];
let selectedReportIds = new Set();
let selectedReportStartDay = "";
let selectedReportEndDay = "";
// Tracks the search box's previous value (empty → non-empty transition auto-enables
// "Search All"). Declared up here because setReportDefaults() runs at page init
// (line ~1101) and resets it — a later declaration would throw a temporal-dead-zone
// ReferenceError and kill the whole script before data loads.
let prevReportSearch = "";

populateGenericYearPicker(reportYear, true);
// Build cumulative year chips after picker is ready
setTimeout(() => { try { populateCumulativeYearToggle(); } catch(e){} }, 100);
setReportDefaults();
renderReportDayLinks();

document.addEventListener("click", e => {
  if (e.target.id === "chart-view-amounts") {
    chartView = "amounts";

    document.getElementById("chart-view-amounts")
      .classList.add("active");

    document.getElementById("chart-view-percentages")
      .classList.remove("active");

    loadReports();
  }

  if (e.target.id === "chart-view-percentages") {
    chartView = "percentages";

    document.getElementById("chart-view-percentages")
      .classList.add("active");

    document.getElementById("chart-view-amounts")
      .classList.remove("active");

    loadReports();
  }
});

async function fetchCharts() {
  try {
  let month, year;

  if (reportMonth.value) {
    month = parseInt(reportMonth.value, 10);
    year = (reportYear.value && reportYear.value !== "all") ? parseInt(reportYear.value, 10) : new Date().getFullYear();
  } else {
    month = (new Date().getMonth() + 1);
    year = (reportYear.value && reportYear.value !== "all") ? parseInt(reportYear.value, 10) : new Date().getFullYear();
  }

  const months = [];

    for (let i = 11; i >= 0; i--) {
    let m = month - i;
    let y = year;

    while (m <= 0) {
      m += 12;
      y--;
    }

    months.push({ month: m, year: y });
  }

  const responses = await Promise.all(
  months.map(({ month, year }) =>
    fetch(`/api/charts?month=${month}&year=${year}`)
      .then(r => r.ok ? r.json() : null)
      .catch(() => null)
  )
);

return {
  months,
  data: responses.map(r => r ? r.pie : {})
};
  } catch (err) {
    console.error("fetchCharts error:", err);
    return null;
  }
}

function renderCharts(chartData) {
  if (typeof Chart === "undefined") {
    console.warn("Chart.js not loaded yet");
    return;
  }
  if (!chartData || !chartData.months || !chartData.data) return;

  const { months, data } = chartData;

  const categoriesSet = new Set();

  data.forEach(monthData => {
    Object.keys(monthData).forEach(cat => {
      categoriesSet.add(cat);
    });
  });

  const chartCategories = categories
  .map(c => c.name)
  .filter(name => categoriesSet.has(name));

const labels = months.map(
  m => `${MONTH_NAMES[m.month - 1].slice(0, 3)} '${String(m.year).slice(-2)}`
);

let datasets;

if (chartView === "amounts") {

  datasets = chartCategories.map(category => ({
    label: formatCategory(category),
    data: months.map((_, monthIndex) =>
      data[monthIndex][category] || 0
    ),
    backgroundColor: hexToRgba(getCategoryColor(category), 0.8),
    borderRadius: 0
  }));

} else {

  datasets = chartCategories.map(category => ({
    label: formatCategory(category),
    data: months.map((_, monthIndex) => {

      const monthTotal = Object.values(
        data[monthIndex]
      ).reduce((s, v) => s + v, 0);

      return monthTotal
        ? ((data[monthIndex][category] || 0) / monthTotal) * 100
        : 0;

    }),
    borderColor: getCategoryColor(category),
    backgroundColor: getCategoryColor(category),
    tension: 0.3,
    fill: false
  }));

}



  if (comparisonChart) {
    comparisonChart.destroy();
  }

  // Create/update a custom tooltip element for the chart
  let chartTooltipEl = document.getElementById("chart-tooltip");
  if (!chartTooltipEl) {
    chartTooltipEl = document.createElement("div");
    chartTooltipEl.id = "chart-tooltip";
    chartTooltipEl.style.position = "fixed";
    chartTooltipEl.style.pointerEvents = "none";
    chartTooltipEl.style.background = "var(--surface)";
    chartTooltipEl.style.border = "1px solid var(--border)";
    chartTooltipEl.style.borderRadius = "8px";
    chartTooltipEl.style.padding = "8px 12px";
    chartTooltipEl.style.fontSize = "0.75rem";
    chartTooltipEl.style.fontFamily = "inherit";
    chartTooltipEl.style.boxShadow = "0 4px 12px rgba(0,0,0,0.15)";
    chartTooltipEl.style.zIndex = "1200";
    chartTooltipEl.style.opacity = "0";
    chartTooltipEl.style.transition = "opacity 0.15s";
    chartTooltipEl.style.maxWidth = "240px";
    chartTooltipEl.style.color = "var(--text)";
    document.body.appendChild(chartTooltipEl);
  }

  comparisonChart = new Chart(comparisonCtx, {
    type: chartView === "amounts" ? "bar" : "line",
    data: {
      labels,
      datasets
    },
    options: {
  responsive: true,
  maintainAspectRatio: false,

  elements: {
    bar: {
      borderRadius: 8
    }
  },
  plugins: {
    legend: {
      display: false
    },
    tooltip: {
      enabled: false,
      external: function(context) {
        const { chart, tooltip } = context;
        const el = document.getElementById("chart-tooltip");
        if (!el) return;
        if (tooltip.opacity === 0 || !tooltip.dataPoints || !tooltip.dataPoints.length) {
          el.style.opacity = "0";
          return;
        }
        const dataIndex = tooltip.dataPoints[0].dataIndex;
        const m = months[dataIndex];
        const shortLabel = `${MONTH_NAMES[m.month - 1].slice(0, 3).toUpperCase()} '${String(m.year).slice(-2)}`;

        // In percentages view the dataset values are already 0–100, so show them with a % sign.
        const isPctView = chartView === "percentages";
        const fmtTooltipVal = (v) => isPctView ? (Math.round(v) + "%") : formatAmountRounded(v);

        let total = 0;
        let rows = "";
        for (let i = 0; i < chart.data.datasets.length; i++) {
          const ds = chart.data.datasets[i];
          const value = Number(ds.data[dataIndex]) || 0;
          if (value <= 0) continue;
          total += value;
          rows += `<div style="display:flex;justify-content:space-between;align-items:center;gap:16px;">
              <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${escapeHtml(ds.backgroundColor)};margin-right:6px;"></span><span style="color:var(--text-secondary);">${escapeHtml(ds.label)}</span></span>
              <span style="font-weight:600;">${fmtTooltipVal(value)}</span>
            </div>`;
        }

        el.innerHTML = `
          <div style="font-weight:600;text-transform:uppercase;letter-spacing:0.4px;margin-bottom:5px;">${shortLabel}</div>
          ${rows}
          <div style="display:flex;justify-content:space-between;align-items:center;gap:16px;border-top:1px solid var(--border-subtle);margin-top:6px;padding-top:5px;">
            <span style="color:var(--text-secondary);">Total</span>
            <span style="font-weight:700;">${fmtTooltipVal(total)}</span>
          </div>`;

        el.style.opacity = "1";
        const pos = chart.canvas.getBoundingClientRect();
        const elW = el.offsetWidth;
        const elH = el.offsetHeight;
        let left = pos.left + tooltip.caretX + 12;
        let top = pos.top + tooltip.caretY + 8;
        if (left + elW > window.innerWidth - 8) left = pos.left + tooltip.caretX - elW - 12;
        if (top + elH > window.innerHeight - 8) top = pos.top + tooltip.caretY - elH - 8;
        el.style.left = left + "px";
        el.style.top = top + "px";
      }
    }
  },
scales: {
  x: {
    stacked: chartView === "amounts",
    ticks: {
      autoSkip: false,
      maxRotation: 0,
      callback: function(value, index) {
        // Mobile: keep existing skipping. Desktop side-by-side halves width,
        // so also skip when the chart itself is narrow to avoid overlap.
        const w = window.innerWidth;
        const chartW = this.chart ? this.chart.width : w;
        let step = 1;
        if (w <= 480) step = 3;
        else if (w <= 768) step = 2;
        else if (w > 768) {
          if (chartW < 380) step = 3;
          else if (chartW < 520) step = 2;
        }
        if (index % step !== 0) return "";
        return labels[index];
      }
    }
  },
  y: {
    stacked: chartView === "amounts",
    beginAtZero: true,
    max: chartView === "percentages" ? 100 : undefined,

    ticks: {
      callback: value =>
        chartView === "percentages"
          ? value + "%"
          : formatAmount(value)
    }
  }
}
}
});


}

function syncCumulativeYearToggle(activeYear) {
  const wrap = document.getElementById("cumulative-year-toggle");
  if (!wrap) return;
  wrap.querySelectorAll(".chart-toggle-btn").forEach(btn => {
    const isActive = btn.dataset.year === String(activeYear);
    btn.classList.toggle("active", isActive);
    if (isActive) {
      // Center active chip in view (3 visible ~180px)
      setTimeout(() => {
        try { btn.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" }); } catch(e) { wrap.scrollLeft = btn.offsetLeft - wrap.offsetWidth/2 + btn.offsetWidth/2; }
      }, 50);
    }
  });
}
function populateCumulativeYearToggle() {
  const wrap = document.getElementById("cumulative-year-toggle");
  const sel = document.getElementById("report-year");
  if (!wrap || !sel) return;
  wrap.innerHTML = "";
  wrap.style.scrollbarWidth = "none";
  // Build chips from report-year options (All + 2020..), but show ~3 at a time via max-width 180px (~60px per chip)
  [...sel.options].forEach(opt => {
    const btn = document.createElement("button");
    btn.className = "chart-toggle-btn";
    btn.dataset.year = opt.value;
    btn.textContent = opt.value === "all" ? "All" : opt.value;
    btn.style.flexShrink = "0";
    btn.addEventListener("click", () => {
      sel.value = opt.value;
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    });
    wrap.appendChild(btn);
  });
  // sel -> wrap sync
  sel.addEventListener("change", () => syncCumulativeYearToggle(sel.value));
  syncCumulativeYearToggle(sel.value || String(new Date().getFullYear()));
}
async function fetchCumulative(year) {
  try {
    const y = (year && year !== "all") ? year : new Date().getFullYear();
    const res = await fetch(`/api/reports/cumulative?year=${encodeURIComponent(y)}`);
    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    console.error("fetchCumulative error:", err);
    return null;
  }
}
function renderCumulativeChart(payload) {
  if (typeof Chart === "undefined" || !cumulativeCtx) return;
  if (!payload || !payload.points || !payload.points.length) {
    if (cumulativeChart) { cumulativeChart.destroy(); cumulativeChart = null; }
    return;
  }
  const points = payload.points;
  const year = payload.year;
  // title no longer shows year - chip indicates the actual plotted year
  syncCumulativeYearToggle(String(year));
  // Caption for current year: show future-dated gap so table total matches expectation
  const cap = document.getElementById("cumulative-caption");
  if (cap) {
    if (payload.isCurrentYear && payload.futureTotal > 0.005) {
      const endLabel = new Date(payload.points[payload.points.length-1]?.date + "T12:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" });
      cap.textContent = `Showing Jan 1 → ${endLabel} (future-dated ${formatAmount(payload.futureTotal)} not yet plotted)`;
      cap.style.display = "block";
    } else if (payload.isCurrentYear) {
      const endLabel = new Date(payload.points[payload.points.length-1]?.date + "T12:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" });
      cap.textContent = `Showing Jan 1 → ${endLabel}`;
      cap.style.display = "block";
    } else {
      cap.style.display = "none";
      cap.textContent = "";
    }
  }
  const labels = points.map(p => p.date);
  let datasets;
  if (payload.perCategoryCumulative && payload.categories && payload.categories.length) {
    const totals = payload.categories.map(c => {
      const arr = payload.perCategoryCumulative[c] || [];
      return { c, total: arr.length ? arr[arr.length-1] : 0 };
    });
    totals.sort((a,b) => b.total - a.total);
    const orderedCats = totals.map(t => t.c);
    datasets = orderedCats.map((cat, idx) => {
      const data = payload.perCategoryCumulative[cat] || [];
      const col = getCategoryColor(cat);
      return {
        label: formatCategory(cat),
        data,
        borderColor: hexToRgba(col, 0.8),
        backgroundColor: hexToRgba(col, 0.8),
        fill: idx === 0 ? "origin" : "-1",
        tension: 0.35,
        borderWidth: 0,
        pointRadius: 0,
        pointHoverRadius: 3,
        stack: "cum",
      };
    });
  } else {
    const data = points.map(p => p.cumulative);
    const ctx = cumulativeCtx.getContext("2d");
    const grad = ctx.createLinearGradient(0, 0, 0, 220);
    grad.addColorStop(0, "rgba(16, 185, 129, 0.35)");
    grad.addColorStop(1, "rgba(16, 185, 129, 0.02)");
    datasets = [{
      label: "Cumulative",
      data,
      borderColor: "#10b981",
      backgroundColor: grad,
      fill: true,
      tension: 0.35,
      borderWidth: 2,
      pointRadius: 0,
      pointHoverRadius: 4,
      pointHoverBackgroundColor: "#10b981",
    }];
  }
  if (cumulativeChart) cumulativeChart.destroy();
  cumulativeChart = new Chart(cumulativeCtx, {
    type: "line",
    data: {
      labels,
      datasets
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          enabled: false,
          external: function(context) {
            const { chart, tooltip } = context;
            let el = document.getElementById("chart-tooltip");
            if (!el) return;
            if (tooltip.opacity === 0 || !tooltip.dataPoints || !tooltip.dataPoints.length) {
              el.style.opacity = "0";
              return;
            }
            const idx = tooltip.dataPoints[0].dataIndex;
            const pt = points[idx];
            if (!pt) return;
            const d = new Date(pt.date + "T12:00:00");
            const dateLabel = d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
            // Stacked: show per-category cumulatives
            if (payload.perCategoryCumulative && payload.categories && payload.categories.length) {
              let rows = "";
              let total = 0;
              // Use same order as datasets (largest first)
              const totals = payload.categories.map(c => ({ c, total: (payload.perCategoryCumulative[c]||[])[payload.perCategoryCumulative[c].length-1] || 0 }));
              totals.sort((a,b)=>b.total-a.total);
              for (const {c} of totals) {
                const val = (payload.perCategoryCumulative[c]||[])[idx] || 0;
                if (val <= 0 && idx > 10) continue; // hide zero early? keep if >0
                total += val;
                const col = getCategoryColor(c);
                rows += `<div style="display:flex;justify-content:space-between;gap:16px;"><span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${col};margin-right:6px;"></span><span style="color:var(--text-secondary);">${escapeHtml(formatCategory(c))}</span></span><span style="font-weight:600;">${escapeHtml(formatAmount(val))}</span></div>`;
              }
              el.innerHTML = `<div style="font-weight:600;margin-bottom:4px;">${escapeHtml(dateLabel)}</div>${rows}<div style="display:flex;justify-content:space-between;gap:16px;border-top:1px solid var(--border-subtle);margin-top:6px;padding-top:5px;"><span style="color:var(--text-secondary);">Total</span><span style="font-weight:700;">${escapeHtml(formatAmount(total))}</span></div>`;
            } else {
              const dailyStr = formatAmount(pt.daily);
              const cumStr = formatAmount(pt.cumulative);
              el.innerHTML = `
              <div style="font-weight:600;margin-bottom:4px;">${escapeHtml(dateLabel)}</div>
              <div style="display:flex;justify-content:space-between;gap:16px;"><span style="color:var(--text-secondary);">Today</span><span style="font-weight:600;">${escapeHtml(dailyStr)}</span></div>
              <div style="display:flex;justify-content:space-between;gap:16px;"><span style="color:var(--text-secondary);">Total</span><span style="font-weight:700;">${escapeHtml(cumStr)}</span></div>`;
            }
            el.style.opacity = "1";
            const pos = chart.canvas.getBoundingClientRect();
            const elW = el.offsetWidth;
            const elH = el.offsetHeight;
            let left = pos.left + tooltip.caretX + 12;
            let top = pos.top + tooltip.caretY + 8;
            if (left + elW > window.innerWidth - 8) left = pos.left + tooltip.caretX - elW - 12;
            if (top + elH > window.innerHeight - 8) top = pos.top + tooltip.caretY - elH - 8;
            el.style.left = left + "px";
            el.style.top = top + "px";
          }
        }
      },
      scales: {
        y: { beginAtZero: true, stacked: !!(payload.perCategoryCumulative && payload.categories && payload.categories.length), ticks: { callback: value => formatAmount(value) } },
        x: {
          stacked: !!(payload.perCategoryCumulative && payload.categories && payload.categories.length),
          grid: { display: false },
          ticks: {
            autoSkip: false,
            maxRotation: 0,
            callback: function(value, index) {
              const iso = labels[index];
              if (!iso) return "";
              const day = iso.slice(8,10);
              if (day !== "01") return "";
              // Side-by-side on desktop halves the width — skip every other
              // month when the chart is narrow to avoid overlap (same as spending trends)
              const w = window.innerWidth;
              if (w > 768) {
                const chartW = this.chart ? this.chart.width : w;
                const monthIdx = parseInt(iso.slice(5,7), 10) - 1;
                if (chartW < 380 && (monthIdx % 3) !== 0) return "";
                if (chartW < 520 && (monthIdx % 2) !== 0) return "";
              }
              const month = parseInt(iso.slice(5,7), 10);
              return MONTH_NAMES[month-1].slice(0,3);
            }
          }
        }
      }
    }
  });
}

let reportsReqId = 0;

async function loadReports() {
  const reqId = ++reportsReqId;
  const params = new URLSearchParams();
  const search = reportSearch.value.trim();

  if (search) {
    params.set("search", search);
  }

  if (search && reportSearchAll) {
    // "Search All" active — skip year/month filters
    params.set("year", "all");
  } else if (reportYear.value === "all") {
    params.set("year", "all");
    if (reportMonth.value) params.set("month", reportMonth.value);
  } else if (reportYear.value) {
    params.set("year", reportYear.value);
    if (reportMonth.value) params.set("month", reportMonth.value);
  }

  if (!search && reportYear.value !== "all" && reportYear.value && reportMonth.value) {
    applyReportDayParams(params);
  }
  if (reportCategory.value && reportCategory.value !== "all") {
    params.set("category", reportCategory.value);
  }

  try {
    const res = await safeFetch(`/api/reports?${params}`);
    if (!res.ok) { reportWrap.innerHTML = `<p class="report-empty">Failed to load reports.</p>`; return; }
    const data = await res.json();
    if (reqId !== reportsReqId) return;
    renderReportTable(data);

    // Don't update charts when searching — charts show broad trends
    if (!search) {
      try {
        const charts = await fetchCharts();
        if (reqId !== reportsReqId) return;
        if (charts) renderCharts(charts);
      } catch (chartErr) {
        console.error("Chart loading failed:", chartErr);
      }
      try {
        const cumYear = (reportYear.value && reportYear.value !== "all") ? reportYear.value : String(new Date().getFullYear());
        const cum = await fetchCumulative(cumYear);
        if (reqId !== reportsReqId) return;
        if (cum) renderCumulativeChart(cum);
        // Ensure year chip exists (first load)
        if (!document.getElementById("cumulative-year-toggle")?.hasChildNodes()) populateCumulativeYearToggle();
        else syncCumulativeYearToggle(cumYear);
      } catch (cumErr) {
        console.error("Cumulative chart failed:", cumErr);
      }
    }
  } catch {
    reportWrap.innerHTML = `<p class="report-empty">Failed to load reports.</p>`;
  }
}

function renderReportTotals(data) {
  const totalsBar = document.getElementById("report-totals-bar");
  if (!totalsBar) return;

  if (!data.length) {
    totalsBar.innerHTML = "";
    return;
  }

  const categoryTotals = {};
  let grandTotal = 0;

  for (const row of data) {
    const amount = Number(row.amount) || 0;

    categoryTotals[row.category] =
      (categoryTotals[row.category] || 0) + amount;

    grandTotal += amount;
  }

  const sortedCategories = Object.entries(categoryTotals)
    .sort((a, b) => b[1] - a[1]);

  let html = `${data.length} entr${data.length === 1 ? "y" : "ies"}`;

  for (const [category, amount] of sortedCategories) {
  const percentage = grandTotal
    ? Math.round((amount / grandTotal) * 100)
    : 0;

  html += ` | ${escapeHtml(formatCategory(category))}: ${formatAmountRounded(amount)} (${percentage}%)`;
}

html += ` | Total: ${formatAmountRounded(grandTotal)}`;

  totalsBar.innerHTML = html;
}

function buildCompactReportCardHTML(exp) {
  const hasNote = Boolean(exp.note && String(exp.note).trim());
  const noteBtn = hasNote
    ? `<button class="action-btn rpt-note-btn" data-id="${exp.id}" title="View note" aria-label="View note" aria-expanded="false">${ICON.note}</button>`
    : `<button class="action-btn rpt-note-btn notes-empty" data-id="${exp.id}" title="No note" aria-label="No note" disabled>${ICON.noteEmpty}</button>`;

  const abroadMeta = (exp.original_currency && exp.original_amount)
    ? ` · ${getCurrencySymbol(exp.original_currency)} ${new Intl.NumberFormat(getCurrencyLocale(exp.original_currency), { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(exp.original_amount)}`
    : '';

  return `<div class="rpt-compact-card" data-id="${exp.id}">
    <div class="compact-row">
      <span class="card-dot" style="background:${getCategoryColor(exp.category)}"></span>
      <span class="card-details">${escapeHtml(exp.details)}</span>
      <span class="card-amount">${formatAmount(exp.amount)}</span>
    </div>
    <div class="compact-row">
      <span class="card-meta">${escapeHtml(formatCategory(exp.category))} · ${escapeHtml(formatDate(exp.date))}${abroadMeta}</span>
      <span class="card-actions">${noteBtn}<button class="action-btn rpt-edit-btn" data-id="${exp.id}" title="Edit" aria-label="Edit expense">${ICON.edit}</button><button class="action-btn delete rpt-delete-btn" data-id="${exp.id}" title="Delete" aria-label="Delete expense">${ICON.delete}</button></span>
    </div>
    ${hasNote ? `<div class="note-expand" data-note-for="${exp.id}" hidden><div class="note-expand-text">${escapeHtml(exp.note)}</div><button type="button" class="note-edit-btn" data-id="${exp.id}">Edit note</button></div>` : ""}
  </div>`;
}

function renderReportTable(data) {
  reportRows = data;
  selectedReportIds = new Set([...selectedReportIds].filter(id => data.some(row => row.id === id)));
  updateReportSelectionUI();

  if (!data.length) {
  const search = reportSearch.value.trim();
  const msg = search ? "No results found." : "No data for selected period.";
  reportWrap.innerHTML = `<p class="report-empty">${msg}</p>`;

  renderReportTotals([]);

  return;
}

  let html = `<div class="report-desktop-view">`;
  html += `<div class="rpt">`;
  html += `<div class="rpt-row rpt-header rpt-flat-row">
    <span class="rpt-select"><input type="checkbox" id="report-select-all" aria-label="Select all visible expenses"></span>
    <span class="rpt-date">Date</span>
    <span class="rpt-label">Details</span>
    <span class="rpt-cat">Category</span>
    <span class="rpt-amt">Amount</span>
    <span class="rpt-actions">Actions</span>
  </div>`;

  for (const exp of data) {
    const hasNote = Boolean(exp.note && String(exp.note).trim());
    let amountDisplay = formatAmount(exp.amount);
    if (exp.original_currency && exp.original_amount) {
      amountDisplay += `<br><span class="original-amt">${getCurrencySymbol(exp.original_currency)} ${new Intl.NumberFormat(getCurrencyLocale(exp.original_currency), { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(exp.original_amount)}</span>`;
    }
    html += `<div class="rpt-row rpt-expense rpt-flat-row" data-id="${exp.id}">`;
    html += `  <span class="rpt-select"><input type="checkbox" class="report-row-check" data-id="${exp.id}" aria-label="Select expense" ${selectedReportIds.has(exp.id) ? "checked" : ""}></span>`;
    html += `  <span class="rpt-date">${escapeHtml(formatDate(exp.date))}</span>`;
    html += `  <span class="rpt-label">${escapeHtml(exp.details)}</span>`;
    html += `  <span class="rpt-cat"><span class="cat-badge" style="background:${getCategoryColor(exp.category)}20;color:${getCategoryColor(exp.category)}">${escapeHtml(formatCategory(exp.category))}</span></span>`;
    html += `  <span class="rpt-amt">${amountDisplay}</span>`;
    html += `  <span class="rpt-actions">${hasNote ? `<button class="action-btn rpt-note-btn" data-id="${exp.id}" title="View note" aria-label="View note" aria-expanded="false">${ICON.note}</button>` : `<button class="action-btn rpt-note-btn notes-empty" data-id="${exp.id}" title="No note" aria-label="No note" disabled>${ICON.noteEmpty}</button>`}<button class="action-btn rpt-edit-btn" data-id="${exp.id}" title="Edit" aria-label="Edit expense">${ICON.edit}</button><button class="action-btn delete rpt-delete-btn" data-id="${exp.id}" title="Delete" aria-label="Delete expense">${ICON.delete}</button></span>`;
    html += `</div>`;
    if (hasNote) {
      html += `<div class="note-expand rpt-note-expand" data-note-for="${exp.id}" hidden><div class="note-expand-text">${escapeHtml(exp.note)}</div><button type="button" class="note-edit-btn" data-id="${exp.id}">Edit note</button></div>`;
    }
  }
  html += `</div></div>`;

  // Mobile compact cards
  html += `<div class="report-mobile-cards">`;
  for (const exp of data) {
    html += buildCompactReportCardHTML(exp);
  }
  html += `</div>`;
  reportWrap.innerHTML = html;

  renderReportTotals(data);

  updateReportSelectionUI();
  }

function updateReportSelectionUI() {
  const visibleIds = reportRows.map(row => row.id);
  const selectedVisibleCount = visibleIds.filter(id => selectedReportIds.has(id)).length;
  const hasSelection = selectedReportIds.size > 0;

  if (reportBatchBar) reportBatchBar.hidden = !hasSelection;
  if (reportSelectedCount) reportSelectedCount.textContent = `${selectedReportIds.size} selected`;

  const selectAll = document.getElementById("report-select-all");
  if (selectAll) {
    selectAll.checked = visibleIds.length > 0 && selectedVisibleCount === visibleIds.length;
    selectAll.indeterminate = selectedVisibleCount > 0 && selectedVisibleCount < visibleIds.length;
  }

  reportWrap.querySelectorAll(".report-row-check").forEach(input => {
    input.checked = selectedReportIds.has(parseInt(input.dataset.id, 10));
  });
}

function clearReportSelection() {
  selectedReportIds.clear();
  updateReportSelectionUI();
  // Remove mobile selected highlighting (desktop rows + compact cards)
  document.querySelectorAll(".rpt-flat-row.rpt-selected, .rpt-compact-card.rpt-selected").forEach(function(row) {
    row.classList.remove("rpt-selected");
  });
}

async function batchUpdateSelected(payload, confirmMessage) {
  const ids = [...selectedReportIds];
  if (!ids.length) return;
  if (!await showConfirm("Update Selected", confirmMessage)) return;

  try {
    const res = await safeFetch("/api/expenses/batch-selected", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids, ...payload })
    });

    if (res.ok) {
      const result = await res.json();
      clearReportSelection();
      if (reportBatchDetails) reportBatchDetails.value = "";
      await loadReports();
      await refreshAll();
      populateDetailsList();
      showToast(`Updated ${result.updated} expense${result.updated === 1 ? "" : "s"}.`, "success");
    } else {
      const err = await res.json();
      showErrorToast(err.error || "Failed to update selected expenses.");
    }
  } catch {
    showErrorToast("Could not update selected expenses. Check your connection.");
  }
}

// Report table click handlers (select + edit/delete)
reportWrap.addEventListener("click", async e => {
  // Handle note button click in report
  const noteBtn = e.target.closest(".rpt-note-btn");
  if (noteBtn) {
    toggleNoteExpand(parseInt(noteBtn.dataset.id, 10));
    return;
  }

  const noteEditBtn = e.target.closest(".note-edit-btn");
  if (noteEditBtn) {
    const exp = reportRows.find(r => r.id === parseInt(noteEditBtn.dataset.id, 10));
    if (exp) openNotesModal(exp);
    return;
  }

  const selectAll = e.target.closest("#report-select-all");
  if (selectAll) {
    const checked = selectAll.checked;
    reportRows.forEach(row => {
      if (checked) selectedReportIds.add(row.id);
      else selectedReportIds.delete(row.id);
    });
    updateReportSelectionUI();
    return;
  }

  const check = e.target.closest(".report-row-check");
  if (check) {
    const id = parseInt(check.dataset.id, 10);
    if (check.checked) selectedReportIds.add(id);
    else selectedReportIds.delete(id);
    updateReportSelectionUI();
    return;
  }

  const editBtn = e.target.closest(".rpt-edit-btn");
  if (editBtn) {
    const id = parseInt(editBtn.dataset.id, 10);
    try {
      const res = await safeFetch(`/api/expenses/${id}`);
      if (res.ok) { const row = await res.json(); openEditModal(row); }
    } catch {}
    return;
  }

  const delBtn = e.target.closest(".rpt-delete-btn");
  if (delBtn) {
    const id = parseInt(delBtn.dataset.id, 10);
    if (!await showConfirm("Delete Expense", "Delete this expense?")) return;
    delBtn.disabled = true;
    delBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg>';
    delBtn.style.opacity = "0.5";
    delBtn.style.pointerEvents = "none";
    const siblings = delBtn.parentElement.querySelectorAll("button");
    siblings.forEach(s => { s.disabled = true; s.style.pointerEvents = "none"; });
    try {
      const res = await safeFetch(`/api/expenses/${id}`, { method: "DELETE" });
      if (res.ok) { await loadReports(); await refreshAll(); populateDetailsList(); }
      else { alert("Failed to delete"); siblings.forEach(s => { s.disabled = false; s.style.pointerEvents = ""; }); delBtn.innerHTML = ICON.delete; delBtn.style.opacity = ""; }
    } catch { siblings.forEach(s => { s.disabled = false; s.style.pointerEvents = ""; }); delBtn.innerHTML = ICON.delete; delBtn.style.opacity = ""; }
    return;
  }
});

reportApplyCategory.addEventListener("click", () => {
  const category = reportBatchCategory.value;
  if (!category) return;
  batchUpdateSelected({ category }, `Change ${selectedReportIds.size} selected expense${selectedReportIds.size === 1 ? "" : "s"} to "${formatCategory(category)}"?`);
});

reportApplyDetails.addEventListener("click", () => {
  const details = reportBatchDetails.value.trim();
  if (!details) {
    showErrorToast("Enter new details first.");
    return;
  }
  batchUpdateSelected({ details }, `Rename ${selectedReportIds.size} selected expense${selectedReportIds.size === 1 ? "" : "s"} to "${details}"?`);
});

reportClearSelection.addEventListener("click", clearReportSelection);

reportBatchDetails.addEventListener("keydown", e => {
  if (e.key === "Enter") {
    e.preventDefault();
    reportApplyDetails.click();
  }
  });

// Dynamic filter listeners (no Apply button — filters trigger immediately)
let reportFilterDebounce = null;
function debouncedLoadReports() {
  clearTimeout(reportFilterDebounce);
  reportFilterDebounce = setTimeout(loadReports, 300);
}

function clearReportDaySelection() {
  selectedReportStartDay = "";
  selectedReportEndDay = "";
}

function getReportDayRange() {
  const start = parseInt(selectedReportStartDay, 10);
  const end = parseInt(selectedReportEndDay || selectedReportStartDay, 10);
  if (!start || !end) return null;

  return {
    start: Math.min(start, end),
    end: Math.max(start, end)
  };
}

function applyReportDayParams(params) {
  const range = getReportDayRange();
  if (!range) return;

  if (range.start === range.end) {
    params.set("day", range.start);
  } else {
    params.set("startDay", range.start);
    params.set("endDay", range.end);
  }
}

function renderReportDayLinks() {
  if (!reportDayLinks) return;

  const search = reportSearch.value.trim();
  const year = parseInt(reportYear.value, 10);
  const month = parseInt(reportMonth.value, 10);

  if (search || reportYear.value === "all" || !year || !month) {
    reportDayLinks.innerHTML = "";
    updateReportDaysNav();
    return;
  }

  const daysInMonth = new Date(year, month, 0).getDate();
  if (Number(selectedReportStartDay) > daysInMonth || Number(selectedReportEndDay) > daysInMonth) {
    clearReportDaySelection();
  }
  const selectedRange = getReportDayRange();

  const links = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const isInRange = selectedRange && day >= selectedRange.start && day <= selectedRange.end;
    const isEndpoint = selectedRange && (day === selectedRange.start || day === selectedRange.end);
    const classes = [
      "report-day-link",
      isInRange ? "in-range" : "",
      isEndpoint ? "active" : ""
    ].filter(Boolean).join(" ");
    links.push(`<button type="button" class="${classes}" data-day="${day}" aria-pressed="${isInRange ? "true" : "false"}">${day}</button>`);
  }

  reportDayLinks.innerHTML = links.join("");
  updateReportDaysNav();
}

function selectReportDay(day, extendRange) {
  if (!selectedReportStartDay) {
    selectedReportStartDay = day;
    selectedReportEndDay = "";
    return;
  }

  const isSingleDay = !selectedReportEndDay || selectedReportStartDay === selectedReportEndDay;

  if (isSingleDay && selectedReportStartDay === day && !extendRange) {
    clearReportDaySelection();
    return;
  }

  if (isSingleDay && (extendRange || selectedReportStartDay !== day)) {
    selectedReportEndDay = day;
    return;
  }

  selectedReportStartDay = day;
  selectedReportEndDay = "";
}

// When user changes year/month/category, reload with current filters (including search).
// An explicit filter pick while searching scopes the search: turn "Search All" off.
function onReportFilterChange(e) {
  if (e && (e.currentTarget === reportYear || e.currentTarget === reportMonth)) {
    clearReportDaySelection();
  }
  if (reportSearch.value.trim() !== "" && reportSearchAll) {
    reportSearchAll = false;
    reportSearchAllToggle.classList.remove("active");
  }
  updateReportFilterState();
  renderReportDayLinks();
  debouncedLoadReports();
}

reportYear.addEventListener("change", onReportFilterChange);
reportMonth.addEventListener("change", onReportFilterChange);
reportCategory.addEventListener("change", onReportFilterChange);

reportDayLinks.addEventListener("click", e => {
  const btn = e.target.closest(".report-day-link");
  if (!btn) return;

  reportSearch.value = "";
  prevReportSearch = "";
  selectReportDay(btn.dataset.day, e.shiftKey);
  updateReportFilterState();
  renderReportDayLinks();
  loadReports();
});

function updateReportDaysNav(deferred) {
  if (!reportDayLinks || !reportDaysPrev || !reportDaysNext) return;
  const hasDays = reportDayLinks.children.length > 0;
  // Hidden tab (or pre-layout): measurements read 0. Retry once on next
  // frame if the Reports tab is visible; otherwise leave buttons hidden.
  if (hasDays && reportDayLinks.clientWidth === 0) {
    if (!deferred && document.getElementById("tab-reports")?.classList.contains("active")) {
      requestAnimationFrame(() => updateReportDaysNav(true));
    }
    return;
  }
  const maxScroll = reportDayLinks.scrollWidth - reportDayLinks.clientWidth;
  const canScroll = hasDays && maxScroll > 1;
  reportDaysPrev.hidden = !canScroll;
  reportDaysNext.hidden = !canScroll;
  if (!canScroll) return;
  reportDaysPrev.disabled = reportDayLinks.scrollLeft <= 0;
  reportDaysNext.disabled = reportDayLinks.scrollLeft >= maxScroll - 1;
}

if (reportDaysPrev && reportDaysNext) {
  reportDaysPrev.addEventListener("click", () => {
    reportDayLinks.scrollBy({ left: -240, behavior: "smooth" });
  });
  reportDaysNext.addEventListener("click", () => {
    reportDayLinks.scrollBy({ left: 240, behavior: "smooth" });
  });
}

if (reportDayLinks) {
  reportDayLinks.addEventListener("scroll", () => updateReportDaysNav(), { passive: true });
  window.addEventListener("resize", () => updateReportDaysNav());
  window.addEventListener("load", () => updateReportDaysNav());
}

// Report search — as-you-type, min 2 chars. Typing the first character into an
// empty box auto-enables "Search All" (results span all history); picking a
// filter re-scopes. prev-value tracking keeps a manual toggle-off sticky
// while text remains (clearing + retyping re-arms auto-All).
reportSearch.addEventListener("input", () => {
  const q = reportSearch.value.trim();
  if (prevReportSearch === "" && q !== "") {
    reportSearchAll = true;
    reportSearchAllToggle.classList.add("active");
  }
  prevReportSearch = q;
  clearReportDaySelection();
  updateReportFilterState();
  renderReportDayLinks();
  clearTimeout(reportFilterDebounce);
  if (q.length === 1) return; // wait for at least 2 chars
  reportFilterDebounce = setTimeout(loadReports, 400);
});

// "Search All" toggle — when active, search ignores year/month filters
const reportSearchAllToggle = document.getElementById("report-search-all-toggle");
let reportSearchAll = false;

reportSearchAllToggle.addEventListener("click", () => {
  reportSearchAll = !reportSearchAll;
  reportSearchAllToggle.classList.toggle("active", reportSearchAll);
  updateReportFilterState();
  if (reportSearch.value.trim().length >= 2) {
    debouncedLoadReports();
  }
});

// Visual feedback: dim year/month when "Search All" is active and there's a search term
function updateReportFilterState() {
  const dimFilters = reportSearchAll && reportSearch.value.trim().length >= 2;
  reportYear.style.opacity = dimFilters ? "0.5" : "";
  reportMonth.style.opacity = dimFilters ? "0.5" : "";
  reportYear.closest("label").style.opacity = dimFilters ? "0.5" : "";
  reportMonth.closest("label").style.opacity = dimFilters ? "0.5" : "";
}

document.getElementById("report-reset").addEventListener("click", () => {
  reportSearch.value = "";
  prevReportSearch = "";
  // The mobile bar is a separate visible input that mirrors into reportSearch —
  // clear it too, otherwise the term stays on screen on mobile.
  const mobileReportSearch = document.getElementById("mobile-report-search");
  if (mobileReportSearch) mobileReportSearch.value = "";
  reportCategory.value = "all";
  reportSearchAll = false;
  reportSearchAllToggle.classList.remove("active");
  clearReportDaySelection();
  setReportDefaults();
  updateReportFilterState();
  renderReportDayLinks();
  loadReports();
});

function setReportDefaults() {
  const now = new Date();
  reportYear.value = now.getFullYear();
  reportMonth.value = String(now.getMonth() + 1);
  reportSearch.value = "";
  prevReportSearch = "";
  clearReportDaySelection();
}

// ===== CSV DOWNLOAD (uses report filters) =====
document.getElementById("report-csv-btn").addEventListener("click", async () => {
  const params = new URLSearchParams();
  const search = reportSearch.value.trim();

  if (search) {
    params.set("search", search);
  }

  if (search && reportSearchAll) {
    params.set("year", "all");
  } else if (reportYear.value === "all") {
    params.set("year", "all");
    if (reportMonth.value) params.set("month", reportMonth.value);
  } else if (reportYear.value) {
    params.set("year", reportYear.value);
    if (reportMonth.value) params.set("month", reportMonth.value);
  }
  if (!search && reportYear.value !== "all" && reportYear.value && reportMonth.value) {
    applyReportDayParams(params);
  }
  if (reportCategory.value && reportCategory.value !== "all") {
    params.set("category", reportCategory.value);
  }

  try {
    const res = await safeFetch(`/api/export/csv?${params}`);
    if (!res.ok) { alert("Failed to download CSV"); return; }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "expenses.csv"; a.click();
    URL.revokeObjectURL(url);
  } catch {}
});

// ===== SETTINGS TAB =====

// Categories management
const categoriesList = document.getElementById("categories-list");
const newCategoryName = document.getElementById("new-category-name");
const newCategoryColor = document.getElementById("new-category-color");
const addCategoryBtn = document.getElementById("add-category-btn");
const categoryMessage = document.getElementById("category-message");

// Show/hide the add category form
const showAddCategoryBtn = document.getElementById("show-add-category-btn");
const categoryAddRow = document.getElementById("category-add-row");
const cancelAddCategoryBtn = document.getElementById("cancel-add-category-btn");

showAddCategoryBtn.addEventListener("click", () => {
  categoryAddRow.style.display = "flex";
  showAddCategoryBtn.style.display = "none";
  newCategoryName.focus();
});

cancelAddCategoryBtn.addEventListener("click", () => {
  categoryAddRow.style.display = "none";
  showAddCategoryBtn.style.display = "";
  newCategoryName.value = "";
  categoryMessage.textContent = "";
  categoryMessage.className = "form-msg";
});

async function loadCategories() {
  try {
    const res = await fetch("/api/categories");
    if (res.ok) categories = await res.json();
  } catch {}
  renderCategoriesList();
  populateCategorySelect(categoryInput, false);
  populateCategorySelect(reportCategory, true);
  populateCategorySelect(reportBatchCategory, false);
  if (reportCategory.options[0]) reportCategory.options[0].textContent = "All Categories";
  if (newCategoryColor && categories[0]) newCategoryColor.value = categories[0].color;
}

function renderCategoriesList() {
  categoriesList.innerHTML = "";
  categories.forEach((cat, index) => {
    const div = document.createElement("div");
    div.className = "category-item";
    div.dataset.id = cat.id;
    div.innerHTML = `
      <div class="category-reorder-controls" aria-label="Reorder ${escapeHtml(formatCategory(cat.name))}">
        <button class="cat-move-btn cat-move-up" data-id="${cat.id}" ${index === 0 ? "disabled" : ""} title="Move up" aria-label="Move ${escapeHtml(formatCategory(cat.name))} up">↑</button>
        <button class="cat-move-btn cat-move-down" data-id="${cat.id}" ${index === categories.length - 1 ? "disabled" : ""} title="Move down" aria-label="Move ${escapeHtml(formatCategory(cat.name))} down">↓</button>
      </div>
      <span class="category-color-dot" style="background:${cat.color}" data-id="${cat.id}" title="Change color" role="button" tabindex="0" aria-label="Change color for ${escapeHtml(formatCategory(cat.name))}"></span>
      <input type="color" class="category-color-input" value="${cat.color}" data-id="${cat.id}" style="position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;" />
      <span class="category-name">${escapeHtml(formatCategory(cat.name))}</span>
      <button class="cat-rename-btn" data-id="${cat.id}" title="Rename category" aria-label="Rename ${escapeHtml(formatCategory(cat.name))}">${ICON.edit}</button>
      <button class="cat-delete-btn" data-id="${cat.id}" title="Delete category" aria-label="Delete ${escapeHtml(formatCategory(cat.name))}">${ICON.delete}</button>
    `;
    categoriesList.appendChild(div);

    const colorDot = div.querySelector(".category-color-dot");
    const picker = div.querySelector(".category-color-input");
    if (colorDot && picker) {
      picker.addEventListener("input", () => {
        colorDot.style.background = picker.value;
      });
      picker.addEventListener("change", async () => {
        const color = picker.value;
        if (color === cat.color) return;
        try {
          const res = await safeFetch(`/api/categories/${cat.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: cat.name, color }) });
          if (res.ok) {
            categoryMessage.textContent = `Color updated for "${formatCategory(cat.name)}".`;
            categoryMessage.className = "form-msg success";
            await loadCategories();
            await refreshAll();
            await loadReports();
          } else {
            const data = await res.json();
            categoryMessage.textContent = data.error || "Failed to update color.";
            categoryMessage.className = "form-msg error";
          }
        } catch {}
      });
    }
  });
}

addCategoryBtn.addEventListener("click", async () => {
  const name = newCategoryName.value.trim();
  if (!name) { categoryMessage.textContent = "Enter a name."; categoryMessage.className = "form-msg error"; return; }

  try {
    const res = await safeFetch("/api/categories", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, color: newCategoryColor.value }) });
    const data = await res.json();
    if (res.ok) {
      categoryMessage.textContent = `Added "${formatCategory(data.name)}".`;
      categoryMessage.className = "form-msg success";
      newCategoryName.value = "";
      categoryAddRow.style.display = "none";
      showAddCategoryBtn.style.display = "";
      await loadCategories();
    } else {
      categoryMessage.textContent = data.error || "Failed to add.";
      categoryMessage.className = "form-msg error";
    }
  } catch {}
});

async function saveCategoryOrder() {
  const order = categories.map(cat => cat.id);
  try {
    const res = await safeFetch("/api/categories/reorder", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order })
    });

    if (res.ok) {
      await loadCategories();
      await refreshAll();
      await loadReports();
      categoryMessage.textContent = "Category order saved.";
      categoryMessage.className = "form-msg success";
      setTimeout(() => { categoryMessage.textContent = ""; categoryMessage.className = "form-msg"; }, 2000);
    } else {
      categoryMessage.textContent = "Failed to save category order.";
      categoryMessage.className = "form-msg error";
    }
  } catch {
    categoryMessage.textContent = "Could not save category order. Check your connection.";
    categoryMessage.className = "form-msg error";
  }
}

async function moveCategory(id, direction) {
  const index = categories.findIndex(cat => cat.id === id);
  const nextIndex = index + direction;
  if (index < 0 || nextIndex < 0 || nextIndex >= categories.length) return;
  [categories[index], categories[nextIndex]] = [categories[nextIndex], categories[index]];
  renderCategoriesList();
  await saveCategoryOrder();
}

categoriesList.addEventListener("click", async e => {
  const moveUpBtn = e.target.closest(".cat-move-up");
  if (moveUpBtn) {
    await moveCategory(parseInt(moveUpBtn.dataset.id, 10), -1);
    return;
  }

  const moveDownBtn = e.target.closest(".cat-move-down");
  if (moveDownBtn) {
    await moveCategory(parseInt(moveDownBtn.dataset.id, 10), 1);
    return;
  }

  // Color change
  const colorDot = e.target.closest(".category-color-dot");
  if (colorDot) {
    const item = colorDot.closest(".category-item");
    const picker = item.querySelector(".category-color-input");
    if (picker) picker.click();
    return;
  }

  // Rename
  const renameBtn = e.target.closest(".cat-rename-btn");
  if (renameBtn) {
    const id = parseInt(renameBtn.dataset.id, 10);
    const cat = categories.find(c => c.id === id);
    const item = renameBtn.closest(".category-item");
    const nameSpan = item.querySelector(".category-name");
    const deleteBtn = item.querySelector(".cat-delete-btn");

    const input = document.createElement("input");
    input.type = "text";
    input.className = "category-name-input";
    input.value = formatCategory(cat.name);
    input.maxLength = 30;

    const saveBtn = document.createElement("button");
    saveBtn.className = "cat-save-btn";
    saveBtn.title = "Save";
    saveBtn.innerHTML = ICON.save;
    saveBtn.setAttribute("aria-label", "Save rename");

    const cancelBtn = document.createElement("button");
    cancelBtn.className = "cat-cancel-btn";
    cancelBtn.title = "Cancel";
    cancelBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
    cancelBtn.setAttribute("aria-label", "Cancel rename");

    nameSpan.replaceWith(input);
    renameBtn.style.display = "none";
    deleteBtn.style.display = "none";
    item.insertBefore(saveBtn, item.querySelector(".cat-rename-btn") || null);
    item.insertBefore(cancelBtn, saveBtn.nextSibling);

    input.focus();
    input.select();

    let resolved = false;

    const revert = () => {
      if (resolved) return;
      resolved = true;
      const span = document.createElement("span");
      span.className = "category-name";
      span.textContent = formatCategory(cat.name);
      input.replaceWith(span);
      saveBtn.remove();
      cancelBtn.remove();
      renameBtn.style.display = "";
      deleteBtn.style.display = "";
    };

    const doRename = async () => {
      if (resolved) return;
      resolved = true;
      const newName = input.value.trim();
      if (!newName || newName.toLowerCase() === cat.name) {
        revert();
        return;
      }
      try {
        const res = await safeFetch(`/api/categories/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: newName, color: cat.color }) });
        const data = await res.json();
        if (res.ok) {
          categoryMessage.textContent = `Renamed "${formatCategory(cat.name)}" → "${formatCategory(newName)}".`;
          categoryMessage.className = "form-msg success";
          await loadCategories();
          await refreshAll();
        } else {
          categoryMessage.textContent = data.error || "Failed to rename.";
          categoryMessage.className = "form-msg error";
          revert();
        }
      } catch { revert(); }
    };

    saveBtn.addEventListener("click", e => { e.stopPropagation(); doRename(); });
    cancelBtn.addEventListener("click", e => { e.stopPropagation(); revert(); });
    input.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); doRename(); } if (e.key === "Escape") { revert(); } });
    return;
  }

  // Delete
  const delBtn = e.target.closest(".cat-delete-btn");
  if (!delBtn) return;
  const id = parseInt(delBtn.dataset.id, 10);
  const cat = categories.find(c => c.id === id);
  if (!await showConfirm("Delete Category", `Delete category "${formatCategory(cat.name)}"?\n\nThis will permanently remove the category. Any historical expenses using it will lose their category assignment.\n\nConsider renaming instead.`)) return;
  try {
    const res = await safeFetch(`/api/categories/${id}`, { method: "DELETE" });
    const data = await res.json();
    if (res.ok) {
      categoryMessage.textContent = "Deleted.";
      categoryMessage.className = "form-msg success";
      await loadCategories();
    } else {
      categoryMessage.textContent = data.error || "Failed to delete.";
      categoryMessage.className = "form-msg error";
    }
  } catch {}
});

// ===== DATE FORMAT SETTINGS =====
async function loadDateFormatSetting() {
  populateBaseCurrencySelect(); // Ensure dropdown is populated even before API responds
  try {
    const res = await fetch("/api/settings");
    if (res.ok) {
      const data = await res.json();
      if (data.date_format) {
        dateFormat = data.date_format;
        const sel = document.getElementById("settings-date-format");
        if (sel) sel.value = data.date_format;
      }
      if (data.base_currency) {
        baseCurrency = data.base_currency;
        populateBaseCurrencySelect();
      }
      if (data.abroad_mode) {
        try { abroadMode = JSON.parse(data.abroad_mode); } catch { abroadMode = { active: false, currency: "" }; }
        updateAbroadUI();
      }
      if (data.forecast_visible !== undefined) {
        forecastVisible = data.forecast_visible !== "false";
        applyForecastVisibility();
      }
    }
  } catch {}
}

// ===== FORECAST TAB VISIBILITY =====
function applyForecastVisibility() {
  const btn = document.querySelector('.bottom-nav-btn[data-tab="forecast"]');
  const tab = document.getElementById("tab-forecast");
  if (btn) btn.classList.toggle("tab-hidden", !forecastVisible);
  if (tab) tab.classList.toggle("tab-hidden", !forecastVisible);
  document.querySelectorAll("#forecast-visibility-toggle-row .theme-option-btn").forEach(b => {
    b.classList.toggle("active", (b.dataset.forecastVisible === "true") === forecastVisible);
  });
  if (!forecastVisible && btn && btn.classList.contains("active")) {
    switchToTab("tracker");
  }
}

document.querySelectorAll("#forecast-visibility-toggle-row .theme-option-btn").forEach(btn => {
  btn.addEventListener("click", async function() {
    const show = this.dataset.forecastVisible === "true";
    const msg = document.getElementById("forecast-visibility-message");
    try {
      const res = await safeFetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ forecast_visible: show })
      });
      if (res.ok) {
        forecastVisible = show;
        applyForecastVisibility();
        msg.textContent = show ? "Forecast tab shown." : "Forecast tab hidden.";
        msg.className = "form-msg success";
        setTimeout(() => { msg.textContent = ""; msg.className = "form-msg"; }, 3000);
      } else {
        const err = await res.json().catch(() => ({}));
        msg.textContent = err.error || "Failed to save.";
        msg.className = "form-msg error";
      }
    } catch {
      msg.textContent = "Failed to save.";
      msg.className = "form-msg error";
    }
  });
});

document.getElementById("settings-date-format-save").addEventListener("click", async function() {
  const btn = this;
  const sel = document.getElementById("settings-date-format");
  const msg = document.getElementById("date-format-message");
  const selectedFormat = sel.value;
  btn.disabled = true;
  btn.textContent = "Saving...";
  try {
    const res = await safeFetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date_format: selectedFormat })
    });
    if (res.ok) {
      dateFormat = selectedFormat;
      msg.textContent = "Date format saved.";
      msg.className = "form-msg success";
      renderRows(currentRows);
      await loadReports();
    } else {
      const err = await res.json();
      msg.textContent = err.error || "Failed to save.";
      msg.className = "form-msg error";
    }
  } catch {
    msg.textContent = "Failed to save.";
    msg.className = "form-msg error";
  }
  btn.disabled = false;
  btn.textContent = "Save";
  setTimeout(() => { msg.textContent = ""; msg.className = "form-msg"; }, 3000);
});

// ===== BASE CURRENCY SETTINGS =====
function populateBaseCurrencySelect() {
  const sel = document.getElementById("settings-base-currency");
  if (!sel) return;
  sel.innerHTML = "";
  for (const curr of SUPPORTED_CURRENCIES) {
    const o = document.createElement("option");
    o.value = curr.code;
    o.textContent = `${getCurrencySymbol(curr.code)} ${curr.code} — ${curr.name}`;
    sel.appendChild(o);
  }
  sel.value = baseCurrency;
}

document.getElementById("settings-base-currency-save").addEventListener("click", async function() {
  const btn = this;
  const sel = document.getElementById("settings-base-currency");
  const msg = document.getElementById("base-currency-message");
  const val = sel.value;
  if (!val) { msg.textContent = "Select a currency."; msg.className = "form-msg error"; return; }
  btn.disabled = true;
  btn.textContent = "Saving...";
  try {
    const res = await safeFetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ base_currency: val })
    });
    if (res.ok) {
      baseCurrency = val;
      msg.textContent = "Base currency saved.";
      msg.className = "form-msg success";
      renderRows(currentRows);
      await refreshAll();
      await loadReports();
      updateAbroadModeInfo();
    } else {
      const err = await res.json();
      msg.textContent = err.error || "Failed to save.";
      msg.className = "form-msg error";
    }
  } catch {
    msg.textContent = "Failed to save.";
    msg.className = "form-msg error";
  }
  btn.disabled = false;
  btn.textContent = "Save";
  setTimeout(() => { msg.textContent = ""; msg.className = "form-msg"; }, 3000);
});

// ===== CURRENCY RATES SETTINGS =====
async function loadCurrencyRates() {
  try {
    const res = await fetch("/api/currency-rates");
    if (res.ok) currencyRates = await res.json();
  } catch {}
  renderCurrencyRatesList();
  populateAbroadCurrencySelect();
}

function renderCurrencyRatesList() {
  const list = document.getElementById("currency-rates-list");
  list.innerHTML = "";
  if (currencyRates.length === 0) {
    list.innerHTML = '<p style="font-size:0.8rem;color:var(--text-secondary);">No currency rates defined yet.</p>';
    return;
  }
  for (const rate of currencyRates) {
    const div = document.createElement("div");
    div.className = "currency-rate-item";
    div.dataset.code = rate.code;
    div.innerHTML = `
      <span class="rate-code">${escapeHtml(rate.code)}</span>
      <span class="rate-name">${escapeHtml(rate.name)}</span>
      <span class="rate-value">${rate.rate}</span>
      <button class="cat-rename-btn rate-edit-btn" data-code="${escapeHtml(rate.code)}" title="Edit rate" aria-label="Edit ${escapeHtml(rate.code)} rate">${ICON.edit}</button>
      <button class="cat-delete-btn rate-delete-btn" data-code="${escapeHtml(rate.code)}" title="Delete rate" aria-label="Delete ${escapeHtml(rate.code)} rate">${ICON.delete}</button>
    `;
    list.appendChild(div);
  }
}

function populateAbroadCurrencySelect() {
  const sel = document.getElementById("abroad-currency-select");
  if (!sel) return;
  sel.innerHTML = "";
  // Always add placeholder
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "— Select currency —";
  placeholder.disabled = true;
  placeholder.selected = true;
  sel.appendChild(placeholder);

  if (currencyRates.length === 0) {
    const o = document.createElement("option");
    o.value = "";
    o.textContent = "No currencies defined";
    o.disabled = true;
    sel.appendChild(o);
  } else {
    for (const rate of currencyRates) {
      const o = document.createElement("option");
      o.value = rate.code;
      o.textContent = `${rate.code} — ${rate.name}`;
      sel.appendChild(o);
    }
  }
  // Set current abroad currency if active
  if (abroadMode.currency && [...sel.options].some(o => o.value === abroadMode.currency)) {
    sel.value = abroadMode.currency;
  }
}

document.getElementById("show-add-rate-btn").addEventListener("click", () => {
  document.getElementById("rate-add-row").style.display = "flex";
  document.getElementById("show-add-rate-btn").style.display = "none";
  document.getElementById("new-rate-code").focus();
});

document.getElementById("cancel-add-rate-btn").addEventListener("click", () => {
  document.getElementById("rate-add-row").style.display = "none";
  document.getElementById("show-add-rate-btn").style.display = "";
  document.getElementById("new-rate-code").value = "";
  document.getElementById("new-rate-name").value = "";
  document.getElementById("new-rate-value").value = "";
});

document.getElementById("add-rate-btn").addEventListener("click", async () => {
  const code = document.getElementById("new-rate-code").value.trim().toUpperCase();
  const name = document.getElementById("new-rate-name").value.trim();
  const rate = document.getElementById("new-rate-value").value.trim();
  const msg = document.getElementById("rate-message");

  if (!code) { msg.textContent = "Enter a currency code."; msg.className = "form-msg error"; return; }
  if (!name) { msg.textContent = "Enter a currency name."; msg.className = "form-msg error"; return; }
  const rateNum = parseAmount(rate);
  if (!rate || isNaN(rateNum) || rateNum <= 0) { msg.textContent = "Enter a valid rate."; msg.className = "form-msg error"; return; }

  try {
    const res = await safeFetch("/api/currency-rates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, name, rate: rateNum })
    });
    if (res.ok) {
      msg.textContent = `Added ${code}.`;
      msg.className = "form-msg success";
      document.getElementById("new-rate-code").value = "";
      document.getElementById("new-rate-name").value = "";
      document.getElementById("new-rate-value").value = "";
      document.getElementById("rate-add-row").style.display = "none";
      document.getElementById("show-add-rate-btn").style.display = "";
      await loadCurrencyRates();
      updateAbroadModeInfo();
    } else {
      const err = await res.json();
      msg.textContent = err.error || "Failed to add.";
      msg.className = "form-msg error";
    }
  } catch {}
  setTimeout(() => { msg.textContent = ""; msg.className = "form-msg"; }, 3000);
});

document.getElementById("currency-rates-list").addEventListener("click", async e => {
  // Edit
  const editBtn = e.target.closest(".rate-edit-btn");
  if (editBtn) {
    const code = editBtn.dataset.code;
    const rate = currencyRates.find(r => r.code === code);
    if (!rate) return;
    const item = editBtn.closest(".currency-rate-item");

    // Prevent double edit
    if (item.querySelector(".rate-name-input")) return;

    const codeSpan = item.querySelector(".rate-code");
    const nameSpan = item.querySelector(".rate-name");
    const valueSpan = item.querySelector(".rate-value");
    const deleteBtn = item.querySelector(".rate-delete-btn");

    // Replace with inputs
    const codeInput = document.createElement("input");
    codeInput.type = "text";
    codeInput.className = "category-name-input";
    codeInput.value = rate.code;
    codeInput.maxLength = 5;
    codeInput.style.cssText = "max-width:70px; text-transform:uppercase;";

    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.className = "category-name-input rate-name-input";
    nameInput.value = rate.name;
    nameInput.style.cssText = "flex:1;";

    const valueInput = document.createElement("input");
    valueInput.type = "text";
    valueInput.className = "category-name-input";
    valueInput.value = rate.rate;
    valueInput.inputMode = "decimal";
    valueInput.style.cssText = "max-width:100px;";

    const saveBtn = document.createElement("button");
    saveBtn.className = "cat-save-btn";
    saveBtn.title = "Save";
    saveBtn.innerHTML = ICON.save;
    saveBtn.setAttribute("aria-label", "Save changes");

    const cancelBtn = document.createElement("button");
    cancelBtn.className = "cat-cancel-btn";
    cancelBtn.title = "Cancel";
    cancelBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
    cancelBtn.setAttribute("aria-label", "Cancel edit");

    codeSpan.replaceWith(codeInput);
    nameSpan.replaceWith(nameInput);
    valueSpan.replaceWith(valueInput);
    editBtn.style.display = "none";
    deleteBtn.style.display = "none";
    item.appendChild(saveBtn);
    item.appendChild(cancelBtn);

    nameInput.focus();
    nameInput.select();

    let resolved = false;

    const revert = () => {
      if (resolved) return;
      resolved = true;
      renderCurrencyRatesList();
    };

    const doSave = async () => {
      if (resolved) return;
      resolved = true;
      const newCode = codeInput.value.trim().toUpperCase();
      const newName = nameInput.value.trim();
      const newRate = parseAmount(valueInput.value.trim());
      const msg = document.getElementById("rate-message");

      if (!newCode || !newName || isNaN(newRate) || newRate <= 0) {
        msg.textContent = "All fields are required with a valid rate.";
        msg.className = "form-msg error";
        setTimeout(() => { msg.textContent = ""; msg.className = "form-msg"; }, 3000);
        revert();
        return;
      }

      try {
        // Create/overwrite the new rate first, then remove the old code if it
        // changed — so a failed save never loses the existing rate.
        const res = await safeFetch("/api/currency-rates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: newCode, name: newName, rate: newRate })
        });
        if (res.ok) {
          if (newCode !== rate.code) {
            await safeFetch(`/api/currency-rates/${rate.code}`, { method: "DELETE" });
          }
          msg.textContent = `Updated ${newCode}.`;
          msg.className = "form-msg success";
          await loadCurrencyRates();
          updateAbroadModeInfo();
        } else {
          const err = await res.json();
          msg.textContent = err.error || "Failed to update.";
          msg.className = "form-msg error";
          renderCurrencyRatesList();
        }
      } catch { renderCurrencyRatesList(); }
      setTimeout(() => { const msg2 = document.getElementById("rate-message"); msg2.textContent = ""; msg2.className = "form-msg"; }, 3000);
    };

    saveBtn.addEventListener("click", e2 => { e2.stopPropagation(); doSave(); });
    cancelBtn.addEventListener("click", e2 => { e2.stopPropagation(); revert(); });
    nameInput.addEventListener("keydown", e2 => { if (e2.key === "Enter") { e2.preventDefault(); doSave(); } if (e2.key === "Escape") revert(); });
    valueInput.addEventListener("keydown", e2 => { if (e2.key === "Enter") { e2.preventDefault(); doSave(); } if (e2.key === "Escape") revert(); });
    codeInput.addEventListener("keydown", e2 => { if (e2.key === "Enter") { e2.preventDefault(); doSave(); } if (e2.key === "Escape") revert(); });
    return;
  }

  // Delete
  const btn = e.target.closest(".rate-delete-btn");
  if (!btn) return;
  const code = btn.dataset.code;
  if (!await showConfirm("Delete Currency Rate", `Remove exchange rate for ${code}?`)) return;
  try {
    const res = await safeFetch(`/api/currency-rates/${code}`, { method: "DELETE" });
    if (res.ok) {
      await loadCurrencyRates();
      // If abroad mode was using this currency, deactivate abroad mode
      if (abroadMode.active && abroadMode.currency === code) {
        abroadMode = { active: false, currency: "" };
        await safeFetch("/api/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ abroad_mode: abroadMode })
        });
        updateAbroadUI();
        updateAbroadModeInfo();
      }
    }
  } catch {}
});

// ===== ABROAD MODE SETTINGS =====
function updateAbroadUI() {
  const btns = document.querySelectorAll("#abroad-mode-toggle-row .theme-option-btn");
  const currLabel = document.getElementById("abroad-currency-label");
  const currSel = document.getElementById("abroad-currency-select");
  btns.forEach(btn => {
    if ((abroadMode.active && btn.dataset.abroad === "abroad") || (!abroadMode.active && btn.dataset.abroad === "home")) {
      btn.classList.add("active");
    } else {
      btn.classList.remove("active");
    }
  });
  if (currLabel) currLabel.style.display = abroadMode.active ? "" : "none";
  if (currSel && abroadMode.currency) currSel.value = abroadMode.currency;
  updateAbroadModeInfo();
}

function updateAbroadModeInfo() {
  const infoEl = document.getElementById("abroad-mode-info");
  const amountLabel = document.getElementById("amount-label-text");
  const pillRow = document.getElementById("entry-currency-row");
  if (!infoEl) return;
  if (abroadMode.active && abroadMode.currency) {
    // Abroad mode is on — offer a per-entry Home/Abroad choice so domestic
    // bills (still in base currency) can be logged without toggling the mode.
    if (pillRow) pillRow.style.display = "";
    const homeBtn = document.querySelector('#entry-currency-toggle [data-entry-currency="home"]');
    const abroadBtn = document.querySelector('#entry-currency-toggle [data-entry-currency="abroad"]');
    if (homeBtn) homeBtn.textContent = `Home (${getCurrencySymbol(baseCurrency)})`;
    if (abroadBtn) abroadBtn.textContent = `Abroad (${getCurrencySymbol(abroadMode.currency)})`;
    document.querySelectorAll("#entry-currency-toggle .theme-option-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.entryCurrency === entryCurrency);
    });
    const rate = currencyRates.find(r => r.code === abroadMode.currency);
    if (entryCurrency === "home") {
      infoEl.textContent = `This entry will be saved in ${getCurrencySymbol(baseCurrency)} — no conversion.`;
      infoEl.style.display = "block";
      if (amountLabel) amountLabel.textContent = `Amount (${getCurrencySymbol(baseCurrency)})`;
    } else if (rate) {
      infoEl.textContent = `Abroad mode · ${getCurrencySymbol(abroadMode.currency)} converts at ${rate.rate} to ${getCurrencySymbol(baseCurrency)}`;
      infoEl.style.display = "block";
      if (amountLabel) amountLabel.textContent = `Amount (${getCurrencySymbol(abroadMode.currency)})`;
    } else {
      infoEl.textContent = `Abroad mode is on but no rate found for ${abroadMode.currency}. Please set a rate in Settings.`;
      infoEl.style.display = "block";
      if (amountLabel) amountLabel.textContent = "Amount";
    }
  } else {
    if (pillRow) pillRow.style.display = "none";
    infoEl.style.display = "none";
    if (amountLabel) amountLabel.textContent = `Amount (${getCurrencySymbol(baseCurrency)})`;
  }
}

// Abroad mode segmented control
document.querySelectorAll("#abroad-mode-toggle-row .theme-option-btn").forEach(btn => {
  btn.addEventListener("click", async function() {
    const isAbroad = this.dataset.abroad === "abroad";
    const currLabel = document.getElementById("abroad-currency-label");
    const currSel = document.getElementById("abroad-currency-select");
    const msg = document.getElementById("abroad-message");

    if (isAbroad) {
      // Show currency selector and reset to placeholder
      currLabel.style.display = "";
      currSel.value = "";
      document.querySelectorAll("#abroad-mode-toggle-row .theme-option-btn").forEach(b => b.classList.remove("active"));
      this.classList.add("active");
      // Don't save yet — wait for currency selection
    } else {
      // Switching to Home — save immediately
      document.querySelectorAll("#abroad-mode-toggle-row .theme-option-btn").forEach(b => b.classList.remove("active"));
      this.classList.add("active");
      currLabel.style.display = "none";
      try {
        await safeFetch("/api/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ abroad_mode: { active: false, currency: "" } })
        });
        abroadMode = { active: false, currency: "" };
        msg.textContent = "Abroad mode OFF.";
        msg.className = "form-msg";
        updateAbroadModeInfo();
        setTimeout(() => { msg.textContent = ""; msg.className = "form-msg"; }, 3000);
      } catch {
        msg.textContent = "Failed to save.";
        msg.className = "form-msg error";
      }
    }
  });
});

// Auto-save when currency is selected while in Abroad mode
document.getElementById("abroad-currency-select").addEventListener("change", async function() {
  const currency = this.value;
  const msg = document.getElementById("abroad-message");
  if (!currency) return;
  if (!currencyRates.find(r => r.code === currency)) {
    msg.textContent = "Selected currency has no rate defined.";
    msg.className = "form-msg error";
    return;
  }
  try {
    await safeFetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ abroad_mode: { active: true, currency } })
    });
    abroadMode = { active: true, currency };
    entryCurrency = "abroad"; // new foreign currency — reset the per-entry pill
    msg.textContent = `Abroad mode ON (${currency}).`;
    msg.className = "form-msg";
    updateAbroadModeInfo();
    setTimeout(() => { msg.textContent = ""; msg.className = "form-msg"; }, 3000);
  } catch {
    msg.textContent = "Failed to save.";
    msg.className = "form-msg error";
  }
});

// Per-entry Home/Abroad pill — lets a single expense be logged in the base
// currency while abroad mode (and therefore the default) stays on.
document.querySelectorAll("#entry-currency-toggle .theme-option-btn").forEach(btn => {
  btn.addEventListener("click", function() {
    entryCurrency = this.dataset.entryCurrency;
    updateAbroadModeInfo();
  });
});

// ===== CSV IMPORT =====
(function() {
  const fileInput = document.getElementById("import-csv-file");
  const importBtn = document.getElementById("import-csv-btn");
  const importMsg = document.getElementById("import-message");
  const importErrors = document.getElementById("import-errors");
  const templateBtn = document.getElementById("import-template-btn");

  if (!fileInput || !importBtn || !importMsg || !importErrors) return;

  // Download CSV template with the exact accepted format
  if (templateBtn) {
    templateBtn.addEventListener("click", () => {
      const csv = "Date,Details,Category,Amount,Note\n2026-08-01,Example Expense,needs,100.00,Optional note\n";
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "expenses-template.csv";
      a.click();
      URL.revokeObjectURL(url);
      showToast("Template downloaded.", "success");
    });
  }

  importBtn.addEventListener("click", async () => {
    const file = fileInput.files[0];
    if (!file) {
      importMsg.textContent = "Choose a CSV file first.";
      importMsg.className = "form-msg error";
      return;
    }

    // Read file as text
    let text;
    try {
      text = await file.text();
    } catch {
      importMsg.textContent = "Could not read the file.";
      importMsg.className = "form-msg error";
      return;
    }

    if (!text.trim()) {
      importMsg.textContent = "The file is empty.";
      importMsg.className = "form-msg error";
      return;
    }

    importBtn.disabled = true;
    importBtn.textContent = "Importing...";
    importMsg.textContent = "";
    importMsg.className = "form-msg";
    importErrors.style.display = "none";
    importErrors.innerHTML = "";

    try {
      const res = await safeFetch("/api/import/csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv: text })
      });
      const data = await res.json();

      if (!res.ok) {
        importMsg.textContent = data.error || "Import failed.";
        importMsg.className = "form-msg error";
        return;
      }

      // Success message
      let msg = `Imported ${data.imported} expense${data.imported === 1 ? "" : "s"}.`;
      if (data.skipped > 0) msg += ` Skipped ${data.skipped} duplicate${data.skipped === 1 ? "" : "s"}.`;
      if (data.createdCategories > 0) msg += ` Created ${data.createdCategories} new categor${data.createdCategories === 1 ? "y" : "ies"}.`;
      importMsg.textContent = msg;
      importMsg.className = "form-msg success";

      // Show per-row errors if any
      if (data.errors && data.errors.length > 0) {
        importErrors.innerHTML = data.errors.map(e => `<div>${escapeHtml(e)}</div>`).join("");
        importErrors.style.display = "block";
      }

      // Refresh data
      fileInput.value = "";
      await loadCategories();
      await refreshAll();
      await loadReports();
      populateDetailsList();
    } catch {
      importMsg.textContent = "Import failed. Check your connection.";
      importMsg.className = "form-msg error";
    } finally {
      importBtn.disabled = false;
      importBtn.textContent = "Import";
    }
  });
})();

// ===== ACCOUNT SETTINGS =====
async function accountRequest(url, options) {
  options = options || {};
  const headers = Object.assign({}, options.headers || {});
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (csrfToken && options.method && ["POST", "PUT", "PATCH", "DELETE"].includes(options.method.toUpperCase())) {
    headers["X-CSRF-Token"] = csrfToken;
  }
  const res = await fetch(url, Object.assign({}, options, { headers }));
  let data = {};
  try { data = await res.json(); } catch (e) {}
  if (!res.ok) throw new Error(data.error || "Request failed.");
  return data;
}
function accountMsg(id, text, type) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = text || "";
  el.className = "form-msg" + (type ? " " + type : "");
}
async function loadAccountSettings() {
  ["account-username-message", "account-password-message", "account-recovery-message", "account-signout-message"].forEach((id) => accountMsg(id, "", ""));
  ["account-username-password", "account-current-password", "account-new-password", "account-confirm-password", "account-recovery-password"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });
  const resultEl = document.getElementById("account-recovery-result");
  if (resultEl) resultEl.style.display = "none";
  const codeEl = document.getElementById("account-recovery-code");
  if (codeEl) codeEl.textContent = "";
  try {
    const res = await fetch("/api/session");
    if (!res.ok) return;
    const data = await res.json();
    const usernameEl = document.getElementById("account-username");
    if (usernameEl) usernameEl.textContent = data.username || "—";
    const needsMigration = !!data.needsMigration && !data.username;
    const note = document.getElementById("account-migration-note");
    if (note) note.style.display = needsMigration ? "block" : "none";
    ["account-username-form", "account-password-form", "account-recovery-form"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.style.display = needsMigration ? "none" : "";
    });
    const newUser = document.getElementById("account-new-username");
    if (newUser) newUser.value = needsMigration ? "" : (data.username || "");
  } catch (e) {}
}
(function bindAccountSettings() {
  const usernameForm = document.getElementById("account-username-form");
  if (usernameForm) usernameForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    accountMsg("account-username-message", "", "");
    try {
      const data = await accountRequest("/api/account/username", {
        method: "POST",
        body: JSON.stringify({
          username: document.getElementById("account-new-username").value,
          currentPassword: document.getElementById("account-username-password").value
        })
      });
      const usernameEl = document.getElementById("account-username");
      if (usernameEl) usernameEl.textContent = data.username || "—";
      document.getElementById("account-username-password").value = "";
      const newUser = document.getElementById("account-new-username");
      if (newUser) newUser.value = data.username || newUser.value;
      accountMsg("account-username-message", "Username updated.", "success");
    } catch (err) {
      accountMsg("account-username-message", err.message || "Failed to update username.", "error");
    }
  });

  const passwordForm = document.getElementById("account-password-form");
  if (passwordForm) passwordForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    accountMsg("account-password-message", "", "");
    const currentEl = document.getElementById("account-current-password");
    const newEl = document.getElementById("account-new-password");
    const confirmEl = document.getElementById("account-confirm-password");
    try {
      await accountRequest("/api/password", {
        method: "POST",
        body: JSON.stringify({
          current_password: currentEl.value,
          new_password: newEl.value,
          confirm_password: confirmEl.value
        })
      });
      currentEl.value = "";
      newEl.value = "";
      confirmEl.value = "";
      accountMsg("account-password-message", "Password changed. Other devices were signed out.", "success");
    } catch (err) {
      accountMsg("account-password-message", err.message || "Failed to change password.", "error");
    }
  });

  const recoveryForm = document.getElementById("account-recovery-form");
  if (recoveryForm) recoveryForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    accountMsg("account-recovery-message", "", "");
    const resultEl = document.getElementById("account-recovery-result");
    if (resultEl) resultEl.style.display = "none";
    const pwEl = document.getElementById("account-recovery-password");
    try {
      const data = await accountRequest("/api/account/recovery-code", {
        method: "POST",
        body: JSON.stringify({ currentPassword: pwEl.value })
      });
      const codeEl = document.getElementById("account-recovery-code");
      if (codeEl) codeEl.textContent = data.recoveryCode || "";
      if (resultEl) resultEl.style.display = "block";
      pwEl.value = "";
      accountMsg("account-recovery-message", "New recovery code generated. Save it now — it won't be shown again.", "success");
    } catch (err) {
      accountMsg("account-recovery-message", err.message || "Failed to generate recovery code.", "error");
    }
  });

  const copyBtn = document.getElementById("account-recovery-copy");
  if (copyBtn) copyBtn.addEventListener("click", async () => {
    const codeEl = document.getElementById("account-recovery-code");
    if (!codeEl) return;
    const code = codeEl.textContent || "";
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        const range = document.createRange();
        range.selectNodeContents(codeEl);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        document.execCommand("copy");
      }
      copyBtn.textContent = "Copied";
      setTimeout(() => { copyBtn.textContent = "Copy code"; }, 1500);
    } catch (e) {
      copyBtn.textContent = "Select and copy";
    }
  });

  const signoutBtn = document.getElementById("account-signout-btn");
  if (signoutBtn) signoutBtn.addEventListener("click", async () => {
    accountMsg("account-signout-message", "", "");
    try {
      await accountRequest("/api/logout", { method: "POST" });
      window.location.reload();
    } catch (err) {
      accountMsg("account-signout-message", err.message || "Failed to sign out.", "error");
    }
  });
})();

// ===== API TOKENS SETTINGS =====
const TOKEN_CONFIRM_MS = 4000;
const tokenState = {
  tokens: [],
  byId: new Map(),
  loaded: false,
  loadSeq: 0,
  pending: new Set()
};
let tokenBlockMessageTimer = null;

function formatTokenDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function showTokensBlockMessage(text, type) {
  const el = document.getElementById("settings-tokens-message");
  if (!el) return;
  el.textContent = text || "";
  el.className = "form-msg token-block-msg" + (type ? " " + type : "");
  if (tokenBlockMessageTimer) clearTimeout(tokenBlockMessageTimer);
  tokenBlockMessageTimer = null;
  if (text) {
    tokenBlockMessageTimer = setTimeout(() => {
      if (el.textContent === text) {
        el.textContent = "";
        el.className = "form-msg token-block-msg";
      }
    }, type === "error" ? 6000 : 3000);
  }
}

function syncTokenEmptyState() {
  const list = document.getElementById("settings-tokens-list");
  const empty = document.getElementById("settings-tokens-empty");
  if (!list || !empty) return;
  const hasRows = !!list.querySelector(".token-card");
  empty.hidden = !(tokenState.loaded && !hasRows);
}

function paintTokenRow(row, token, busyAction) {
  if (!row || !token) return;
  const revoked = !!token.revoked_at;
  row.dataset.tokenId = String(token.id);
  row.dataset.tokenStatus = revoked ? "revoked" : "active";
  row.classList.toggle("is-revoked", revoked);
  const nameEl = row.querySelector(".token-card-name");
  if (nameEl) nameEl.textContent = token.name || "token";
  const badge = row.querySelector(".token-card-badge");
  if (badge) {
    const write = token.profile === "write";
    badge.textContent = write ? "Read + write" : "Read only";
    badge.classList.toggle("is-write", write);
  }
  const createdEl = row.querySelector(".token-created");
  if (createdEl) {
    createdEl.textContent = formatTokenDate(token.created_at);
    createdEl.title = token.created_at || "";
  }
  const lastEl = row.querySelector(".token-last-used");
  if (lastEl) {
    lastEl.textContent = token.last_used_at ? formatTokenDate(token.last_used_at) : "Never";
    lastEl.title = token.last_used_at || "";
  }
  const revokedEl = row.querySelector(".token-revoked");
  if (revokedEl) {
    revokedEl.textContent = revoked ? `Revoked ${formatTokenDate(token.revoked_at)}` : "";
    revokedEl.title = token.revoked_at || "";
  }
  const btn = row.querySelector(".token-action-btn");
  if (btn) {
    const name = token.name || "token";
    btn.disabled = busyAction === "revoke" || busyAction === "delete";
    btn.dataset.tokenAction = revoked ? "delete" : "revoke";
    if (busyAction === "revoke") btn.textContent = "Revoking…";
    else if (busyAction === "delete") btn.textContent = "Deleting…";
    else btn.textContent = revoked ? "Delete permanently" : "Revoke";
    let label;
    if (revoked) {
      label = busyAction === "delete" ? `Deleting token ${name}` : `Delete token ${name} permanently`;
    } else {
      label = busyAction === "revoke" ? `Revoking token ${name}` : `Revoke token ${name}`;
    }
    btn.setAttribute("aria-label", label);
  }
}

function createTokenRow(token) {
  const row = document.createElement("div");
  row.className = "token-card";
  row.setAttribute("role", "listitem");
  row.innerHTML =
    '<div class="token-card-head">' +
      '<span class="token-card-name"></span>' +
      '<span class="token-card-badge"></span>' +
    '</div>' +
    '<div class="token-card-meta">' +
      '<div class="token-card-field"><span class="token-card-label">Created</span><span class="token-card-value token-created"></span></div>' +
      '<div class="token-card-field"><span class="token-card-label">Last used</span><span class="token-card-value token-last-used"></span></div>' +
      '<div class="token-card-field token-revoked-field"><span class="token-card-label">Status</span><span class="token-card-value token-card-revoked token-revoked"></span></div>' +
    '</div>' +
    '<div class="token-card-actions"><button type="button" class="cancel-btn token-action-btn"></button></div>';
  const btn = row.querySelector(".token-action-btn");
  btn.addEventListener("click", () => handleTokenRowAction(row));
  paintTokenRow(row, token);
  return row;
}

function renderTokenList() {
  const list = document.getElementById("settings-tokens-list");
  const loading = document.getElementById("settings-tokens-loading");
  const error = document.getElementById("settings-tokens-error");
  if (!list) return;
  if (loading) loading.hidden = true;
  if (error) error.hidden = true;
  list.hidden = false;
  list.replaceChildren();
  tokenState.byId = new Map();
  const active = tokenState.tokens.filter((t) => !t.revoked_at);
  const revoked = tokenState.tokens.filter((t) => !!t.revoked_at);
  tokenState.tokens = active.concat(revoked);
  for (const token of tokenState.tokens) {
    tokenState.byId.set(Number(token.id), token);
    list.appendChild(createTokenRow(token));
  }
  syncTokenEmptyState();
}

async function loadApiTokens() {
  const list = document.getElementById("settings-tokens-list");
  if (!list) return;
  const seq = ++tokenState.loadSeq;
  const loading = document.getElementById("settings-tokens-loading");
  const error = document.getElementById("settings-tokens-error");
  const empty = document.getElementById("settings-tokens-empty");
  if (loading) { loading.hidden = false; loading.textContent = "Loading…"; }
  if (error) error.hidden = true;
  if (empty) empty.hidden = true;
  list.hidden = true;
  showTokensBlockMessage("", "");
  try {
    const res = await safeFetch("/api/tokens", { cache: "no-store" });
    let data = null;
    try { data = await res.json(); } catch (e) {}
    if (seq !== tokenState.loadSeq) return;
    if (!res.ok) {
      const message = (data && data.error) || (res.status === 403 ? "Token management needs an account set up first." : "Couldn't load API tokens.");
      tokenState.loaded = false;
      if (loading) loading.hidden = true;
      if (list) list.hidden = true;
      if (empty) empty.hidden = true;
      const errorText = document.getElementById("settings-tokens-error-text");
      if (errorText) errorText.textContent = message;
      if (error) error.hidden = false;
      return;
    }
    tokenState.tokens = Array.isArray(data && data.tokens) ? data.tokens.slice() : [];
    tokenState.loaded = true;
    renderTokenList();
  } catch (err) {
    if (seq !== tokenState.loadSeq) return;
    tokenState.loaded = false;
    if (loading) loading.hidden = true;
    if (list) list.hidden = true;
    if (empty) empty.hidden = true;
    const errorText = document.getElementById("settings-tokens-error-text");
    if (errorText) errorText.textContent = "Couldn't load API tokens. Check your connection and try again.";
    if (error) error.hidden = false;
  }
}

function resetTokenRowConfirm(row) {
  if (!row) return;
  row._armed = false;
  row._armedAction = "";
  if (row._confirmTimer) {
    clearTimeout(row._confirmTimer);
    row._confirmTimer = null;
  }
  if (row.dataset.busy === "1") return;
  const token = tokenState.byId.get(Number(row.dataset.tokenId));
  if (token) paintTokenRow(row, token);
}

function restoreTokenRowPosition(row, token, prev, next) {
  const list = document.getElementById("settings-tokens-list");
  if (!list) return;
  if (next && next.parentElement === list && next !== row) {
    list.insertBefore(row, next);
    return;
  }
  if (prev && prev.parentElement === list && prev !== row) {
    list.insertBefore(row, prev.nextSibling);
    return;
  }
  if (token && token.revoked_at) {
    list.appendChild(row);
    return;
  }
  const firstRevoked = list.querySelector('.token-card[data-token-status="revoked"]');
  if (firstRevoked) list.insertBefore(row, firstRevoked);
  else list.appendChild(row);
}

async function handleTokenRowAction(row) {
  const id = Number(row.dataset.tokenId);
  const token = tokenState.byId.get(id);
  if (!token) return;
  if (row.dataset.busy === "1" || tokenState.pending.has(id)) return;
  const revoked = !!token.revoked_at;
  const action = revoked ? "delete" : "revoke";
  const btn = row.querySelector(".token-action-btn");
  if (!row._armed || row._armedAction !== action) {
    row._armed = true;
    row._armedAction = action;
    if (btn) {
      btn.textContent = "Confirm";
      btn.setAttribute("aria-label", (action === "delete" ? "Confirm delete token " : "Confirm revoke token ") + (token.name || "token") + (action === "delete" ? " permanently" : ""));
    }
    if (row._confirmTimer) clearTimeout(row._confirmTimer);
    row._confirmTimer = setTimeout(() => resetTokenRowConfirm(row), TOKEN_CONFIRM_MS);
    return;
  }
  resetTokenRowConfirm(row);
  if (action === "delete") await deleteTokenRow(row, token);
  else await revokeTokenRow(row, token);
}

async function revokeTokenRow(row, token) {
  const id = Number(token.id);
  if (tokenState.pending.has(id)) return;
  tokenState.pending.add(id);
  const list = document.getElementById("settings-tokens-list");
  const prev = row.previousElementSibling;
  const next = row.nextElementSibling;
  const hadFocus = row.contains(document.activeElement);
  const previousRevokedAt = token.revoked_at;
  const optimisticAt = new Date().toISOString();
  token.revoked_at = optimisticAt;
  row.dataset.busy = "1";
  paintTokenRow(row, token, "revoke");
  if (list) list.appendChild(row);
  showTokensBlockMessage("", "");
  try {
    const res = await safeFetch(`/api/tokens/${id}/revoke`, { method: "POST" });
    let data = null;
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) throw new Error((data && data.error) || "Failed to revoke token.");
    token.revoked_at = (data && data.revoked_at) || optimisticAt;
    delete row.dataset.busy;
    paintTokenRow(row, token);
    showTokensBlockMessage("Token revoked.", "success");
  } catch (err) {
    token.revoked_at = previousRevokedAt;
    delete row.dataset.busy;
    paintTokenRow(row, token);
    restoreTokenRowPosition(row, token, prev, next);
    showTokensBlockMessage((err && err.message) || "Failed to revoke token.", "error");
  } finally {
    tokenState.pending.delete(id);
    if (hadFocus && row.parentElement) {
      const btn = row.querySelector(".token-action-btn");
      if (btn) btn.focus({ preventScroll: true });
    }
  }
}

async function deleteTokenRow(row, token) {
  const id = Number(token.id);
  if (tokenState.pending.has(id)) return;
  const list = document.getElementById("settings-tokens-list");
  if (!list) return;
  tokenState.pending.add(id);
  const prev = row.previousElementSibling;
  const next = row.nextElementSibling;
  const hadFocus = row.contains(document.activeElement);
  row.dataset.busy = "1";
  paintTokenRow(row, token, "delete");
  row.remove();
  syncTokenEmptyState();
  showTokensBlockMessage("", "");
  try {
    const res = await safeFetch(`/api/tokens/${id}`, { method: "DELETE" });
    let data = null;
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) throw new Error((data && data.error) || "Failed to delete token.");
    tokenState.tokens = tokenState.tokens.filter((t) => Number(t.id) !== id);
    tokenState.byId.delete(id);
    delete row.dataset.busy;
    syncTokenEmptyState();
    showTokensBlockMessage("Token deleted.", "success");
  } catch (err) {
    delete row.dataset.busy;
    paintTokenRow(row, token);
    restoreTokenRowPosition(row, token, prev, next);
    syncTokenEmptyState();
    showTokensBlockMessage((err && err.message) || "Failed to delete token.", "error");
    if (hadFocus) {
      const btn = row.querySelector(".token-action-btn");
      if (btn) btn.focus({ preventScroll: true });
    }
  } finally {
    tokenState.pending.delete(id);
  }
}

function addTokenLocally(token) {
  if (!token || token.id === undefined || token.id === null) return;
  const id = Number(token.id);
  if (!Number.isFinite(id) || tokenState.byId.has(id)) return;
  // Invalidate any in-flight list snapshot so a stale response cannot overwrite this row.
  tokenState.loadSeq++;
  tokenState.loaded = true;
  tokenState.tokens.push(token);
  tokenState.byId.set(id, token);
  const loading = document.getElementById("settings-tokens-loading");
  const error = document.getElementById("settings-tokens-error");
  const list = document.getElementById("settings-tokens-list");
  if (loading) loading.hidden = true;
  if (error) error.hidden = true;
  if (list) {
    list.hidden = false;
    const row = createTokenRow(token);
    const firstRevoked = list.querySelector('.token-card[data-token-status="revoked"]');
    if (firstRevoked) list.insertBefore(row, firstRevoked);
    else list.appendChild(row);
  }
  syncTokenEmptyState();
}

(function initApiTokensUI() {
  const retryBtn = document.getElementById("settings-tokens-retry");
  if (retryBtn) retryBtn.addEventListener("click", () => loadApiTokens());
  const selectTokenText = () => {
    const textEl = document.getElementById("settings-token-once-text");
    if (textEl && textEl.offsetParent !== null) {
      const range = document.createRange();
      range.selectNodeContents(textEl);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      return;
    }
    const input = document.getElementById("settings-token-once-value");
    if (input) input.select();
  };
  const profileSel = document.getElementById("settings-token-profile");
  const warningEl = document.getElementById("settings-token-profile-warning");
  if (profileSel && warningEl) {
    const syncWarning = () => {
      warningEl.style.display = profileSel.value === "write" ? "block" : "none";
    };
    profileSel.addEventListener("change", syncWarning);
    syncWarning();
  }
  const createBtn = document.getElementById("settings-token-add-btn");
  if (createBtn) {
    createBtn.addEventListener("click", async () => {
      if (createBtn.disabled) return;
      const nameEl = document.getElementById("settings-token-name");
      const msgEl = document.getElementById("settings-token-message");
      const resultEl = document.getElementById("settings-token-once");
      const valueEl = document.getElementById("settings-token-once-value");
      if (msgEl) { msgEl.textContent = ""; msgEl.className = "form-msg"; }
      if (resultEl) resultEl.style.display = "none";
      createBtn.disabled = true;
      try {
        const res = await safeFetch("/api/tokens", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: nameEl ? nameEl.value : "", profile: profileSel ? profileSel.value : "read" })
        });
        let data = null;
        try { data = await res.json(); } catch (e) {}
        if (!res.ok) {
          if (msgEl) { msgEl.textContent = (data && data.error) || "Failed to create token."; msgEl.className = "form-msg error"; }
          return;
        }
        if (valueEl) valueEl.value = (data && data.token) || "";
        const textEl = document.getElementById("settings-token-once-text");
        if (textEl) textEl.textContent = (data && data.token) || "";
        if (resultEl) resultEl.style.display = "block";
        if (nameEl) nameEl.value = "";
        if (msgEl) { msgEl.textContent = "Token created. Copy it now — it will never be shown again."; msgEl.className = "form-msg success"; }
        if (data) {
          addTokenLocally({
            id: data.id,
            name: data.name,
            profile: data.profile,
            created_at: data.created_at,
            last_used_at: null,
            revoked_at: null
          });
        }
      } catch (err) {
        if (msgEl) { msgEl.textContent = "Failed to create token. Check your connection."; msgEl.className = "form-msg error"; }
      } finally {
        createBtn.disabled = false;
      }
    });
  }
  const copyBtn = document.getElementById("settings-token-copy-btn");
  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      const input = document.getElementById("settings-token-once-value");
      if (!input) return;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(input.value);
        else { selectTokenText(); document.execCommand("copy"); }
        copyBtn.textContent = "Copied";
        setTimeout(() => { copyBtn.textContent = "Copy"; }, 1500);
      } catch (e) { selectTokenText(); }
    });
  }
})();

// ===== APP INIT =====
async function initApp() {
  dateInput.value = todayStr();

  // Load independent data in parallel
  await Promise.all([
    loadCategories(),
    loadDateFormatSetting(),
    loadCurrencyRates(),
    populateDetailsList()
  ]);

  // These depend on categories/settings being loaded
  await refreshAll();

  loadAccountSettings();
  updateAbroadModeInfo();

  window.scrollTo(0, 0);
}

// Start the token fetch immediately in parallel with the rest of app init so
// Settings (and its token block) never waits on other cards to finish loading.
loadApiTokens();
initApp();

// ===== SERVICE WORKER REGISTRATION + APP UPDATE PROMPT =====
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
}

const UPDATE_RELOAD_WATCHDOG_MS = 5000;
const UPDATE_RELOAD_PARAM = "_spendless_reload";
const UPDATE_READY_LABEL = "Update ready — Reload";
const UPDATE_RELOADING_LABEL = "Reloading…";

(function initAppUpdatePrompt() {
  clearReloadParamFromUrl();
  const meta = document.querySelector('meta[name="app-version"]');
  const loadedVersion = meta ? String(meta.getAttribute("content") || "").trim() : "";
  if (!loadedVersion) return;
  const updateState = { version: "", dismissed: false, checking: false, reloading: false, reloadWatchdog: null, overlay: null, ready: null };
  function ensureUi() {
    if (updateState.overlay) return;
    const overlay = document.createElement("div");
    overlay.className = "app-update-overlay";
    overlay.hidden = true;
    overlay.innerHTML = '<div class="app-update-card" role="alertdialog" aria-modal="true" aria-labelledby="app-update-title" aria-describedby="app-update-desc">' +
      '<h2 id="app-update-title">Spend Less updated</h2>' +
      '<p id="app-update-desc">A new version is ready. Reload to get the latest features and fixes. If you are typing unsaved text, finish it first — reloading clears it.</p>' +
      '<div class="app-update-actions"><button type="button" class="app-update-later">Later</button><button type="button" class="app-update-reload">Reload now</button></div></div>';
    document.body.appendChild(overlay);
    const ready = document.createElement("button");
    ready.type = "button";
    ready.className = "app-update-ready";
    ready.hidden = true;
    ready.textContent = UPDATE_READY_LABEL;
    document.body.appendChild(ready);
    overlay.querySelector(".app-update-later").addEventListener("click", dismissPrompt);
    overlay.querySelector(".app-update-reload").addEventListener("click", hardReload);
    ready.addEventListener("click", hardReload);
    updateState.overlay = overlay;
    updateState.ready = ready;
  }
  function typingNow() {
    const active = document.activeElement;
    if (!active) return false;
    const tag = active.tagName ? active.tagName.toLowerCase() : "";
    return tag === "input" || tag === "textarea" || tag === "select" || active.isContentEditable === true;
  }
  function showPrompt(version) {
    if (!version || String(version) === loadedVersion) return;
    if (updateState.version && updateState.version !== String(version)) updateState.dismissed = false;
    updateState.version = String(version);
    ensureUi();
    if (updateState.reloading) return;
    if (updateState.dismissed) { updateState.ready.hidden = false; return; }
    updateState.overlay.hidden = false;
    updateState.ready.hidden = true;
    if (!typingNow()) {
      const button = updateState.overlay.querySelector(".app-update-reload");
      if (button) button.focus({ preventScroll: true });
    }
  }
  function dismissPrompt() {
    if (!updateState.overlay || updateState.overlay.hidden) return;
    updateState.dismissed = true;
    updateState.overlay.hidden = true;
    updateState.ready.hidden = false;
  }
  function clearReloadParamFromUrl() {
    try {
      const url = new URL(window.location.href);
      if (!url.searchParams.has(UPDATE_RELOAD_PARAM)) return;
      url.searchParams.delete(UPDATE_RELOAD_PARAM);
      const clean = url.pathname + (url.search || "") + url.hash;
      if (window.history && typeof window.history.replaceState === "function") {
        window.history.replaceState(window.history.state, "", clean);
      }
    } catch (error) {
      /* keep the URL if history is unavailable */
    }
  }
  function activateRegistration(registration) {
    const skipWaiting = (worker) => {
      if (!worker || typeof worker.postMessage !== "function") return;
      try { worker.postMessage({ type: "SKIP_WAITING" }); } catch (error) {}
    };
    if (registration.waiting) skipWaiting(registration.waiting);
    const installing = registration.installing;
    if (installing) {
      if (installing.state === "installed") skipWaiting(installing);
      else if (typeof installing.addEventListener === "function") {
        installing.addEventListener("statechange", () => {
          if (installing.state === "installed") skipWaiting(installing);
        });
      }
    }
  }
  function navigateForReload() {
    let target = window.location.href;
    try {
      const next = new URL(window.location.href);
      next.searchParams.set(UPDATE_RELOAD_PARAM, String(Date.now()));
      target = next.href;
    } catch (error) {
      /* fall back to the current URL */
    }
    try {
      window.location.replace(target);
    } catch (error) {
      window.location.href = target;
    }
  }
  function resetUpdateReloadState() {
    updateState.reloading = false;
    if (updateState.reloadWatchdog) {
      window.clearTimeout(updateState.reloadWatchdog);
      updateState.reloadWatchdog = null;
    }
    clearReloadParamFromUrl();
    if (!updateState.overlay) return;
    const reloadButton = updateState.overlay.querySelector(".app-update-reload");
    if (reloadButton) {
      reloadButton.disabled = false;
      reloadButton.textContent = "Reload now";
    }
    if (updateState.ready) {
      updateState.ready.disabled = false;
      updateState.ready.textContent = UPDATE_READY_LABEL;
      updateState.ready.removeAttribute("aria-busy");
    }
    if (updateState.overlay.hidden) {
      updateState.dismissed = false;
      showPrompt(updateState.version);
    }
  }
  function hardReload() {
    if (updateState.reloading) return;
    updateState.reloading = true;
    ensureUi();
    const reloadButton = updateState.overlay.querySelector(".app-update-reload");
    if (reloadButton) { reloadButton.disabled = true; reloadButton.textContent = UPDATE_RELOADING_LABEL; }
    if (updateState.ready) {
      updateState.ready.disabled = true;
      updateState.ready.textContent = UPDATE_RELOADING_LABEL;
      updateState.ready.setAttribute("aria-busy", "true");
    }
    if ("serviceWorker" in navigator) {
      const targetVersion = updateState.version || loadedVersion;
      const swUrl = "/sw.js" + (targetVersion ? "?v=" + encodeURIComponent(targetVersion) : "");
      const onControllerChange = () => {
        // A newly activated worker now controls the page. If the hard
        // navigation has not unloaded the page yet, re-issue it (cache-busted).
        if (updateState.reloading && updateState.reloadWatchdog !== null) navigateForReload();
      };
      try {
        if (typeof navigator.serviceWorker.addEventListener === "function") {
          navigator.serviceWorker.addEventListener("controllerchange", onControllerChange, { once: true });
        }
        navigator.serviceWorker.register(swUrl, { scope: "/" }).then((registration) => {
          activateRegistration(registration);
          if (typeof registration.update === "function") {
            return registration.update().then(() => activateRegistration(registration)).catch(() => {});
          }
        }).catch(() => {});
      } catch (error) {
        /* navigation still works if service workers are unavailable */
      }
    }
    if (updateState.reloadWatchdog) {
      window.clearTimeout(updateState.reloadWatchdog);
      updateState.reloadWatchdog = null;
    }
    updateState.reloadWatchdog = window.setTimeout(() => {
      updateState.reloadWatchdog = null;
      if (!updateState.reloading) return;
      resetUpdateReloadState();
    }, UPDATE_RELOAD_WATCHDOG_MS);
    navigateForReload();
  }
  function checkVersion() {
    if (updateState.checking || updateState.reloading) return;
    updateState.checking = true;
    fetch("/api/version", { credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" } })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => { if (data && data.version) showPrompt(data.version); })
      .catch(() => {})
      .finally(() => { updateState.checking = false; });
  }
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && updateState.overlay && !updateState.overlay.hidden) {
      event.preventDefault();
      dismissPrompt();
    }
  }, true);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) checkVersion(); });
  window.addEventListener("focus", checkVersion);
  window.addEventListener("pageshow", checkVersion);
  window.addEventListener("online", checkVersion);
  window.setInterval(() => { if (!document.hidden && !updateState.reloading) checkVersion(); }, 60000);
  checkVersion();
})();

// ===== FORECAST TAB =====
let extrapSettings = { start_month: "", num_months: 6, starting_balance: 0 };
let extrapIncome = [];
let extrapOneoff = [];

function getExtrapMonths() {
  let [y, m] = (extrapSettings.start_month || "").split("-").map(Number);
  if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) {
    const now = new Date();
    y = now.getFullYear();
    m = now.getMonth() + 1;
  }
  const months = [];
  for (let i = 0; i < extrapSettings.num_months; i++) {
    let month = m + i;
    let year = y;
    while (month > 12) { month -= 12; year++; }
    months.push(`${year}-${String(month).padStart(2, "0")}`);
  }
  return months;
}

function formatMonthLabel(ym) {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTH_NAMES[m - 1].slice(0, 3)} ${y}`;
}

function populateStartMonthDropdown() {
  const sel = document.getElementById("extrap-start-month");
  if (!sel) return;
  const current = sel.value;
  sel.innerHTML = "";
  const now = new Date();
  const startYear = now.getFullYear();
  // From Jan of current year to Dec of next year (24 months)
  for (let i = 0; i < 24; i++) {
    let month = 1 + i;
    let year = startYear;
    while (month > 12) { month -= 12; year++; }
    const ym = `${year}-${String(month).padStart(2, "0")}`;
    const o = document.createElement("option");
    o.value = ym;
    o.textContent = formatMonthLabel(ym);
    sel.appendChild(o);
  }
  if (current && [...sel.options].some(o => o.value === current)) {
    sel.value = current;
  } else {
    // Default to current month
    const def = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    if ([...sel.options].some(o => o.value === def)) sel.value = def;
  }
}

function formatExtrapAmount(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "0";

  const sym = getCurrencySymbol(baseCurrency);

  const formatted = new Intl.NumberFormat(
    getCurrencyLocale(baseCurrency),
    {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }
  ).format(Math.abs(num));

  if (num < 0) return `-${sym} ${formatted}`;
  return `${sym} ${formatted}`;
}

async function saveExtrapCell(type, month, label, amount) {
  const res = await safeFetch(`/api/extrapolate/${type}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ month, label, amount })
  });
  return res.ok;
}

async function deleteExtrapEntry(type, id) {
  const res = await safeFetch(`/api/extrapolate/${type}/${id}`, { method: "DELETE" });
  return res.ok;
}

async function deleteExtrapRow(type, label) {
  const list = type === "income" ? extrapIncome : extrapOneoff;
  const entries = list.filter(e => e.label === label);
  try {
    for (const entry of entries) {
      await safeFetch(`/api/extrapolate/${type}/${entry.id}`, { method: "DELETE" });
    }
  } catch {
    showErrorToast("Could not delete the row. Check your connection.");
  }
}

function startInlineEdit(cell, currentValue, onSave) {
  if (cell.querySelector("input")) return;
  const input = document.createElement("input");
  input.type = "text";
  input.inputMode = "decimal";
  input.className = "extrap-inline-input";
  input.value = currentValue || "";
  cell.textContent = "";
  cell.appendChild(input);
  input.focus();
  input.select();

  const finish = async () => {
    const val = input.value.trim();
    input.remove();
    try {
      await onSave(val);
    } catch {
      showErrorToast("Could not save. Check your connection.");
    }
  };

  input.addEventListener("blur", finish);
  input.addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); input.blur(); }
    if (e.key === "Escape") { input.value = currentValue || ""; input.blur(); }
  });
}

function startLabelEdit(cell, currentLabel, type, onSave) {
  if (cell.querySelector("input")) return;
  const deleteBtn = cell.querySelector(".extrap-row-delete-btn");
  const input = document.createElement("input");
  input.type = "text";
  input.className = "extrap-inline-input extrap-inline-label";
  input.value = currentLabel;
  cell.textContent = "";
  cell.appendChild(input);
  input.focus();
  input.select();

  const finish = async () => {
    const val = input.value.trim();
    input.remove();
    try {
      await onSave(val);
    } catch {
      showErrorToast("Could not save. Check your connection.");
    }
  };

  input.addEventListener("blur", finish);
  input.addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); input.blur(); }
    if (e.key === "Escape") { input.value = currentLabel; input.blur(); }
  });
}

function computeMonthlyBalances(months) {
  // Compute the starting balance for each month (balance at the end of the previous month)
  // For the first month, it's the manually set starting_balance
  const balances = [];
  let running = extrapSettings.starting_balance || 0;
  for (let i = 0; i < months.length; i++) {
    balances.push(running);
    const ym = months[i];
    const incomeTotal = extrapIncome.filter(item => item.month === ym).reduce((s, item) => s + item.amount, 0);
    const expenseTotal = extrapOneoff.filter(item => item.month === ym).reduce((s, item) => s + item.amount, 0);
    running += incomeTotal - expenseTotal;
  }
  return balances;
}

function renderExtrapGrid() {
  const grid = document.getElementById("extrap-grid");
  if (!grid) return;

  const months = getExtrapMonths();
  if (months.length === 0) {
    grid.innerHTML = '<div class="extrap-empty">Configure start month and apply to see forecast.</div>';
    return;
  }

  grid.style.gridTemplateColumns = `40px 150px repeat(${months.length}, minmax(100px, 1fr))`;
  grid.style.minWidth = "";
  grid.innerHTML = "";

  // Header row
  const headerDel = document.createElement("div");
  headerDel.className = "extrap-cell extrap-cell-header";
  grid.appendChild(headerDel);
  const headerLabel = document.createElement("div");
  headerLabel.className = "extrap-cell extrap-cell-label extrap-cell-header";
  grid.appendChild(headerLabel);
  for (const ym of months) {
    const h = document.createElement("div");
    h.className = "extrap-cell extrap-cell-header extrap-cell-amount";
    h.textContent = formatMonthLabel(ym);
    grid.appendChild(h);
  }

  // Starting balance row (shows computed starting balance for each month)
  renderStartingBalanceRow(grid, months);

  // Income section
  renderSectionHeader(grid, "Income", months.length);
  const incomeLabels = getOrderedLabels(extrapIncome);
  for (let i = 0; i < incomeLabels.length; i++) {
    renderDataRow(grid, "income", incomeLabels[i], months, i, incomeLabels.length);
  }
  renderAddRowButton(grid, "income", months.length);

  // Expenses section
  renderSectionHeader(grid, "Expenses", months.length);
  const oneoffLabels = getOrderedLabels(extrapOneoff);
  for (let i = 0; i < oneoffLabels.length; i++) {
    renderDataRow(grid, "oneoff", oneoffLabels[i], months, i, oneoffLabels.length);
  }
  renderAddRowButton(grid, "oneoff", months.length);

  // Balance row
  renderBalanceRow(grid, months);
}

function renderStartingBalanceRow(grid, months) {
  const balances = computeMonthlyBalances(months);

  // Empty del col
  const delCell = document.createElement("div");
  delCell.className = "extrap-cell";
  grid.appendChild(delCell);

  // Label
  const labelCell = document.createElement("div");
  labelCell.className = "extrap-cell extrap-cell-label";
  labelCell.style.fontWeight = "600";
  labelCell.textContent = "Starting balance";
  grid.appendChild(labelCell);

  // First month: editable starting balance
  const firstCell = document.createElement("div");
  firstCell.className = "extrap-cell extrap-cell-amount";
  firstCell.style.fontWeight = "600";
  firstCell.style.cursor = "pointer";
  firstCell.title = "Click to set starting balance";
  const bal = extrapSettings.starting_balance;
  firstCell.textContent = bal !== 0 ? formatExtrapAmount(bal) : "Click to set";
  if (bal === 0) firstCell.style.color = "var(--text-secondary)";
  firstCell.addEventListener("click", () => {
    startInlineEdit(firstCell, String(extrapSettings.starting_balance || ""), async (val) => {
      const num = parseAmount(val);
      const newBal = Number.isFinite(num) ? num : 0;
      extrapSettings.starting_balance = newBal;
      await safeFetch("/api/extrapolate/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(extrapSettings)
      });
      await loadExtrapolateData();
    });
  });
  grid.appendChild(firstCell);

  // Remaining months: show computed starting balance (read-only)
  for (let i = 1; i < months.length; i++) {
    const cell = document.createElement("div");
    cell.className = "extrap-cell extrap-cell-amount";
    cell.style.fontWeight = "600";
    cell.style.color = "var(--text-secondary)";
    cell.textContent = formatExtrapAmount(balances[i]);
    cell.title = "Computed from previous month's balance";
    grid.appendChild(cell);
  }
}

function renderSectionHeader(grid, title, numMonths) {
  const header = document.createElement("div");
  header.className = "extrap-cell extrap-section-header";
  header.style.gridColumn = "1 / -1";
  header.textContent = title;
  grid.appendChild(header);
}

// Get labels ordered by sort_order (use min sort_order per label)
function getOrderedLabels(list) {
  const labelMap = new Map();
  for (const item of list) {
    if (!labelMap.has(item.label) || item.sort_order < labelMap.get(item.label)) {
      labelMap.set(item.label, item.sort_order);
    }
  }
  return [...labelMap.entries()].sort((a, b) => a[1] - b[1]).map(e => e[0]);
}

async function reorderRows(type, labels) {
  try {
    await safeFetch("/api/extrapolate/reorder", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, labels })
    });
  } catch {
    showErrorToast("Could not reorder rows. Check your connection.");
  }
}

function renderDataRow(grid, type, label, months, index, total) {
  const list = type === "income" ? extrapIncome : extrapOneoff;
  const entries = list.filter(e => e.label === label);

  // Delete row button (first column) — drag handle via the label cell
  const delCell = document.createElement("div");
  delCell.className = "extrap-cell extrap-cell-del";

  const delBtn = document.createElement("button");
  delBtn.className = "extrap-row-delete-btn";
  delBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  delBtn.title = "Remove row";
  delBtn.addEventListener("click", async () => {
    if (!await showConfirm("Remove Row", `Remove "${label}" from all months?`)) return;
    await deleteExtrapRow(type, label);
    await loadExtrapolateData();
  });
  delCell.appendChild(delBtn);
  grid.appendChild(delCell);

  // Label cell (drag handle)
  const labelCell = document.createElement("div");
  labelCell.className = "extrap-cell extrap-cell-label extrap-draggable-row";
  labelCell.setAttribute("draggable", "true");
  labelCell.dataset.rowType = type;
  labelCell.dataset.rowIndex = index;
  labelCell.dataset.rowLabel = label;
  labelCell.innerHTML = `<span class="extrap-drag-handle" title="Drag to reorder"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><circle cx="8" cy="4" r="2"/><circle cx="16" cy="4" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="20" r="2"/><circle cx="16" cy="20" r="2"/></svg></span><span class="extrap-label-text">${escapeHtml(label)}</span>`;
  labelCell.style.cursor = "grab";
  labelCell.title = "Drag to reorder, or click label to rename";

  // Drag events
  labelCell.addEventListener("dragstart", (e) => {
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", JSON.stringify({ type, index, label }));
    labelCell.classList.add("extrap-dragging");
    // Store drag source info globally for drop target identification
    grid.dataset.dragType = type;
    grid.dataset.dragIndex = index;
  });
  labelCell.addEventListener("dragend", () => {
    labelCell.classList.remove("extrap-dragging");
    delete grid.dataset.dragType;
    delete grid.dataset.dragIndex;
    // Remove all drop indicators
    grid.querySelectorAll(".extrap-drop-above, .extrap-drop-below").forEach(el => {
      el.classList.remove("extrap-drop-above", "extrap-drop-below");
    });
  });
  labelCell.addEventListener("dragover", (e) => {
    if (grid.dataset.dragType !== type) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const rect = labelCell.getBoundingClientRect();
    const midY = rect.top + rect.height / 2;
    if (e.clientY < midY) {
      labelCell.classList.add("extrap-drop-above");
      labelCell.classList.remove("extrap-drop-below");
    } else {
      labelCell.classList.add("extrap-drop-below");
      labelCell.classList.remove("extrap-drop-above");
    }
  });
  labelCell.addEventListener("dragleave", () => {
    labelCell.classList.remove("extrap-drop-above", "extrap-drop-below");
  });
  labelCell.addEventListener("drop", async (e) => {
    e.preventDefault();
    labelCell.classList.remove("extrap-drop-above", "extrap-drop-below");
    try {
      const data = JSON.parse(e.dataTransfer.getData("text/plain"));
      if (data.type !== type) return;
      const fromIndex = data.index;
      const toIndex = index;
      if (fromIndex === toIndex) return;

      const labels = getOrderedLabels(type === "income" ? extrapIncome : extrapOneoff);
      const [moved] = labels.splice(fromIndex, 1);
      labels.splice(toIndex, 0, moved);
      await reorderRows(type, labels);
      await loadExtrapolateData();
    } catch {}
  });

  // Click on label text to rename
  const labelText = labelCell.querySelector(".extrap-label-text");
  labelText.addEventListener("click", (e) => {
    e.stopPropagation();
    startLabelEdit(labelCell, label, type, async (newLabel) => {
      if (!newLabel || newLabel === label) {
        await loadExtrapolateData();
        return;
      }
      for (const entry of entries) {
        await safeFetch(`/api/extrapolate/${type}/${entry.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ month: entry.month, label: newLabel, amount: entry.amount })
        });
      }
      await loadExtrapolateData();
    });
  });
  grid.appendChild(labelCell);

  // Amount cells
  for (const ym of months) {
    const entry = entries.find(e => e.month === ym);
    const cell = document.createElement("div");
    cell.className = "extrap-cell extrap-cell-amount";
    cell.classList.add(type === "income" ? "extrap-cell-income" : "extrap-cell-expense");
    cell.style.cursor = "pointer";
    cell.style.position = "relative";

    if (entry && entry.amount !== 0) {
      cell.textContent = type === "income" ? formatExtrapAmount(entry.amount) : `-${formatExtrapAmount(entry.amount)}`;
    } else {
      cell.textContent = "—";
      cell.classList.remove("extrap-cell-income", "extrap-cell-expense");
    }

    // Note indicator — dotted underline
    if (entry && entry.note) {
      cell.classList.add("extrap-cell-has-note");
    }

    cell.title = entry && entry.note ? entry.note : "Click to edit, right-click for note";

    // Click to edit amount
    cell.addEventListener("click", () => {
      const currentVal = entry && entry.amount !== 0 ? String(entry.amount) : "";
      startInlineEdit(cell, currentVal, async (newVal) => {
        const num = parseAmount(newVal);
        if (!newVal || newVal === "0") {
          // Set amount to 0 but keep the entry (preserves note and row)
          await saveExtrapCell(type, ym, label, 0);
        } else if (Number.isFinite(num) && num !== 0) {
          await saveExtrapCell(type, ym, label, Math.abs(num));
        }
        await loadExtrapolateData();
      });
    });

    // Right-click / long-press to edit note
    cell.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      if (!entry || !entry.id) {
        showErrorToast("Set an amount first before adding a note.");
        return;
      }
      openNotePopover(cell, entry, type);
    });

    // Long-press for mobile
    let longPressTimer = null;
    cell.addEventListener("touchstart", (e) => {
      longPressTimer = setTimeout(() => {
        e.preventDefault();
        if (!entry || !entry.id) {
          showErrorToast("Set an amount first before adding a note.");
          return;
        }
        openNotePopover(cell, entry, type);
      }, 600);
    }, { passive: false });
    cell.addEventListener("touchend", () => clearTimeout(longPressTimer));
    cell.addEventListener("touchmove", () => clearTimeout(longPressTimer));

    grid.appendChild(cell);
  }
}

// ===== NOTE POPOVER =====
function openNotePopover(anchorCell, entry, type) {
  // Close any existing popover
  closeNotePopover();

  const popover = document.createElement("div");
  popover.className = "extrap-note-popover";
  popover.id = "extrap-note-popover";

  const textarea = document.createElement("textarea");
  textarea.className = "extrap-note-textarea";
  textarea.placeholder = "Add a note...";
  textarea.value = entry.note || "";
  textarea.rows = 3;

  const btnRow = document.createElement("div");
  btnRow.className = "extrap-note-btn-row";

  const saveBtn = document.createElement("button");
  saveBtn.className = "add-btn";
  saveBtn.textContent = "Save";
  saveBtn.style.fontSize = "0.75rem";
  saveBtn.style.padding = "5px 12px";
  saveBtn.style.minHeight = "auto";

  const cancelBtn = document.createElement("button");
  cancelBtn.className = "cancel-btn";
  cancelBtn.textContent = "Cancel";
  cancelBtn.style.fontSize = "0.75rem";
  cancelBtn.style.padding = "5px 12px";
  cancelBtn.style.minHeight = "auto";

  const clearBtn = document.createElement("button");
  clearBtn.className = "btn-secondary";
  clearBtn.textContent = "Clear";
  clearBtn.style.fontSize = "0.75rem";
  clearBtn.style.padding = "5px 12px";
  clearBtn.style.minHeight = "auto";

  btnRow.appendChild(saveBtn);
  btnRow.appendChild(clearBtn);
  btnRow.appendChild(cancelBtn);
  popover.appendChild(textarea);
  popover.appendChild(btnRow);

  document.body.appendChild(popover);

  // Position popover near the cell
  const rect = anchorCell.getBoundingClientRect();
  const popW = 220;
  let left = rect.left + window.scrollX;
  let top = rect.bottom + window.scrollY + 4;
  if (left + popW > window.innerWidth) left = window.innerWidth - popW - 10;
  if (left < 5) left = 5;
  popover.style.left = left + "px";
  popover.style.top = top + "px";

  textarea.focus();

  saveBtn.addEventListener("click", async () => {
    const note = textarea.value.trim();
    await safeFetch(`/api/extrapolate/note/${type}/${entry.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note })
    });
    closeNotePopover();
    await loadExtrapolateData();
  });

  clearBtn.addEventListener("click", async () => {
    await safeFetch(`/api/extrapolate/note/${type}/${entry.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note: "" })
    });
    closeNotePopover();
    await loadExtrapolateData();
  });

  cancelBtn.addEventListener("click", () => {
    closeNotePopover();
  });

  // Close on outside click
  setTimeout(() => {
    document.addEventListener("mousedown", notePopoverOutsideClick);
  }, 50);
}

function notePopoverOutsideClick(e) {
  const popover = document.getElementById("extrap-note-popover");
  if (popover && !popover.contains(e.target)) {
    closeNotePopover();
  }
}

function closeNotePopover() {
  const popover = document.getElementById("extrap-note-popover");
  if (popover) popover.remove();
  document.removeEventListener("mousedown", notePopoverOutsideClick);
}

function renderAddRowButton(grid, type, numMonths) {
  const addCell = document.createElement("div");
  addCell.className = "extrap-cell";
  addCell.style.gridColumn = "1 / 3";
  addCell.style.borderBottom = "none";
  const addBtn = document.createElement("button");
  addBtn.className = "extrap-add-row-btn";
  addBtn.textContent = `+ Add ${type === "income" ? "income" : "expense"} row`;
  addBtn.addEventListener("click", () => {
    const input = document.createElement("input");
    input.type = "text";
    input.className = "extrap-inline-input extrap-inline-label";
    input.placeholder = type === "income" ? "e.g. Salary" : "e.g. Rent";
    addCell.textContent = "";
    addCell.appendChild(input);
    input.focus();

    const finish = async () => {
      const label = input.value.trim();
      input.remove();
      addCell.appendChild(addBtn);
      if (!label) return;
      const list = type === "income" ? extrapIncome : extrapOneoff;
      if (list.some(e => e.label.toLowerCase() === label.toLowerCase())) {
        showErrorToast(`"${label}" already exists.`);
        return;
      }
      const months = getExtrapMonths();
      if (months.length === 0) return;
      await saveExtrapCell(type, months[0], label, 0);
      await loadExtrapolateData();
      showToast(`"${label}" added. Click cells to set amounts.`, "info");
    };

    input.addEventListener("blur", finish);
    input.addEventListener("keydown", e => {
      if (e.key === "Enter") { e.preventDefault(); input.blur(); }
      if (e.key === "Escape") { input.value = ""; input.blur(); }
    });
  });
  addCell.appendChild(addBtn);
  grid.appendChild(addCell);

  // Fill remaining columns with empty cells to maintain grid
  const filler = document.createElement("div");
  filler.className = "extrap-cell";
  filler.style.gridColumn = `3 / -1`;
  filler.style.borderBottom = "none";
  grid.appendChild(filler);
}

function renderBalanceRow(grid, months) {
  const sep = document.createElement("div");
  sep.className = "extrap-cell extrap-section-header";
  sep.style.gridColumn = "1 / -1";
  grid.appendChild(sep);

  // Empty delete col
  const delCell = document.createElement("div");
  delCell.className = "extrap-cell extrap-cell-balance";
  grid.appendChild(delCell);

  // Label
  const labelCell = document.createElement("div");
  labelCell.className = "extrap-cell extrap-cell-label extrap-cell-balance";
  labelCell.textContent = "Ending balance";
  grid.appendChild(labelCell);

  // Running balance (starts from starting_balance)
  let runningBalance = extrapSettings.starting_balance || 0;
  for (const ym of months) {
    const incomeTotal = extrapIncome.filter(i => i.month === ym).reduce((s, i) => s + i.amount, 0);
    const oneoffTotal = extrapOneoff.filter(o => o.month === ym).reduce((s, o) => s + o.amount, 0);
    runningBalance += incomeTotal - oneoffTotal;

    const cell = document.createElement("div");
    cell.className = "extrap-cell extrap-cell-amount extrap-cell-balance";
    cell.textContent = formatExtrapAmount(runningBalance);
    grid.appendChild(cell);
  }
}

// ===== FORECAST CSV DOWNLOAD =====
function downloadForecastCSV() {
  const months = getExtrapMonths();
  if (months.length === 0) {
    showErrorToast("No forecast data to download.");
    return;
  }

  const balances = computeMonthlyBalances(months);
  const incomeLabels = getOrderedLabels(extrapIncome);
  const oneoffLabels = getOrderedLabels(extrapOneoff);

  // Build CSV rows
  const csvRows = [];

  // Header row
  const header = ["", "Type", ...months.map(ym => formatMonthLabel(ym))];
  csvRows.push(header);

  // Starting Balance row
  const startBalRow = ["Starting balance", ""];
  for (let i = 0; i < months.length; i++) {
    startBalRow.push(balances[i]);
  }
  csvRows.push(startBalRow);

  // Income rows
  for (const label of incomeLabels) {
    const row = [label, "Income"];
    for (const ym of months) {
      const entry = extrapIncome.find(e => e.label === label && e.month === ym);
      row.push(entry && entry.amount !== 0 ? entry.amount : 0);
    }
    csvRows.push(row);
  }

  // Expense rows (negative amounts)
  for (const label of oneoffLabels) {
    const row = [label, "Expense"];
    for (const ym of months) {
      const entry = extrapOneoff.find(e => e.label === label && e.month === ym);
      row.push(entry && entry.amount !== 0 ? -entry.amount : 0);
    }
    csvRows.push(row);
  }

  // Balance row
  const balanceRow = ["Balance", ""];
  let running = extrapSettings.starting_balance || 0;
  for (const ym of months) {
    const incomeTotal = extrapIncome.filter(i => i.month === ym).reduce((s, i) => s + i.amount, 0);
    const expenseTotal = extrapOneoff.filter(o => o.month === ym).reduce((s, o) => s + o.amount, 0);
    running += incomeTotal - expenseTotal;
    balanceRow.push(running);
  }
  csvRows.push(balanceRow);

  // Notes section — collect all notes
  const allNotes = [];
  for (const label of incomeLabels) {
    for (const ym of months) {
      const entry = extrapIncome.find(e => e.label === label && e.month === ym);
      if (entry && entry.note) {
        allNotes.push([label, formatMonthLabel(ym), entry.note]);
      }
    }
  }
  for (const label of oneoffLabels) {
    for (const ym of months) {
      const entry = extrapOneoff.find(e => e.label === label && e.month === ym);
      if (entry && entry.note) {
        allNotes.push([label, formatMonthLabel(ym), entry.note]);
      }
    }
  }
  if (allNotes.length > 0) {
    csvRows.push([]); // blank row separator
    csvRows.push(["Notes", "Month", "Note"]);
    for (const [lbl, mo, note] of allNotes) {
      csvRows.push([lbl, mo, note]);
    }
  }

  // Convert to CSV string
  const csvContent = csvRows.map(row =>
    row.map(cell => {
      const str = String(cell);
      if (str.includes(",") || str.includes('"') || str.includes("\n")) {
        return '"' + str.replace(/"/g, '""') + '"';
      }
      return str;
    }).join(",")
  ).join("\n");

  // Download
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `forecast_${extrapSettings.start_month || "export"}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast("Forecast CSV downloaded.", "success");
}

async function loadExtrapolateData() {
  populateStartMonthDropdown();
  try {
    const [settingsRes, incomeRes, oneoffRes] = await Promise.all([
      fetch("/api/extrapolate/settings"),
      fetch("/api/extrapolate/income"),
      fetch("/api/extrapolate/oneoff")
    ]);

    if (settingsRes.ok) {
      extrapSettings = await settingsRes.json();
      const startInput = document.getElementById("extrap-start-month");
      const numInput = document.getElementById("extrap-num-months");
      if (startInput) startInput.value = extrapSettings.start_month;
      if (numInput) numInput.value = extrapSettings.num_months;
    }
    if (incomeRes.ok) extrapIncome = await incomeRes.json();
    if (oneoffRes.ok) extrapOneoff = await oneoffRes.json();
  } catch {}

  renderExtrapGrid();
}

// Apply button
document.getElementById("extrap-apply-btn")?.addEventListener("click", async () => {
  const startMonth = document.getElementById("extrap-start-month").value;
  const numMonths = parseInt(document.getElementById("extrap-num-months").value, 10);

  if (!startMonth) {
    showErrorToast("Please select a start month.");
    return;
  }
  if (!numMonths || numMonths < 1 || numMonths > 24) {
    showErrorToast("Months must be between 1 and 24.");
    return;
  }

  const oldStartMonth = extrapSettings.start_month;

  // If sliding forward, warn about purge
  if (oldStartMonth && startMonth > oldStartMonth) {
    // Check if there's data in months that would be purged
    const hasPurgeData = extrapIncome.some(i => i.month < startMonth) || extrapOneoff.some(o => o.month < startMonth);
    if (hasPurgeData) {
      const confirmed = await showConfirm(
        "Slide Forecast Window",
        `Moving the start to ${formatMonthLabel(startMonth)} will delete all income and expense data before that month. You will need to manually set the Starting balance for the new first month. Continue?`
      );
      if (!confirmed) return;
      // Purge old data
      await safeFetch("/api/extrapolate/purge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ before_month: startMonth })
      });
    }
  }

  try {
    const res = await safeFetch("/api/extrapolate/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ start_month: startMonth, num_months: numMonths, starting_balance: extrapSettings.starting_balance || 0 })
    });
    if (res.ok) {
      extrapSettings = { start_month: startMonth, num_months: numMonths, starting_balance: extrapSettings.starting_balance || 0 };
      await loadExtrapolateData();
      showToast("Forecast updated.", "success");
    }
  } catch {}
});

// Reset forecast
document.getElementById("extrap-reset-btn")?.addEventListener("click", async () => {
  if (!await showConfirm("Reset Forecast", "This will delete all income and expense rows, reset the starting balance, and clear the forecast completely. This cannot be undone. Continue?")) return;
  try {
    const res = await safeFetch("/api/extrapolate/reset", { method: "POST" });
    if (res.ok) {
      extrapIncome = [];
      extrapOneoff = [];
      extrapSettings = { start_month: "", num_months: 6, starting_balance: 0 };
      await loadExtrapolateData();
      showToast("Forecast reset.", "success");
    }
  } catch {}
});

// CSV download
document.getElementById("extrap-csv-btn")?.addEventListener("click", downloadForecastCSV);

// ===== MOBILE FORM (Bottom Sheet) =====
(function() {
  const fab = document.getElementById("mobile-add-fab");
  const overlay = document.getElementById("mobile-form-overlay");
  const sheet = document.getElementById("mobile-form-sheet");
  const closeBtn = document.getElementById("mobile-form-close");
  const formCard = document.getElementById("add-expense-card");

  if (!fab || !overlay || !sheet || !formCard) return;

  const formCardParent = formCard.parentElement;
  const formCardNextSibling = formCard.nextElementSibling;

  function isMobile() {
    return window.matchMedia("(max-width: 768px)").matches;
  }

  let scrollY = 0;

  function openMobileForm() {
    // Lock background scroll
    scrollY = window.scrollY;
    document.body.style.position = "fixed";
    document.body.style.top = `-${scrollY}px`;
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.overflow = "hidden";
    document.body.style.overscrollBehavior = "none";
    document.documentElement.style.overscrollBehavior = "none";
    // Move form card into the bottom sheet
    sheet.appendChild(formCard);
    formCard.style.display = "block";
    // Hide the h2 inside (sheet header has the title)
    var heading = formCard.querySelector("h2");
    if (heading) heading.style.display = "none";
    // Remove card styling inside the sheet
    formCard.style.border = "none";
    formCard.style.boxShadow = "none";
    formCard.style.padding = "0";
    formCard.style.margin = "0";
    overlay.classList.add("open");
    fab.style.display = "none";
  }

  function closeMobileForm() {
    overlay.classList.remove("open");
    // Restore background scroll
    document.body.style.position = "";
    document.body.style.top = "";
    document.body.style.left = "";
    document.body.style.right = "";
    document.body.style.overflow = "";
    document.body.style.overscrollBehavior = "";
    document.documentElement.style.overscrollBehavior = "";
    window.scrollTo(0, scrollY);
    // Move form card back
    if (formCardNextSibling) {
      formCardParent.insertBefore(formCard, formCardNextSibling);
    } else {
      formCardParent.appendChild(formCard);
    }
    // Restore card styling
    formCard.style.display = "";
    formCard.style.border = "";
    formCard.style.boxShadow = "";
    formCard.style.padding = "";
    formCard.style.margin = "";
    var heading = formCard.querySelector("h2");
    if (heading) heading.style.display = "";
    if (isMobile()) fab.style.display = "flex";
  }

  fab.addEventListener("click", openMobileForm);
  closeBtn.addEventListener("click", closeMobileForm);
  overlay.addEventListener("click", function(e) {
    if (e.target === overlay) closeMobileForm();
  });

  // Close bottom sheet is now handled by the form submit handler itself (only on success)

  // Handle resize: if goes desktop while sheet is open, close it
  window.addEventListener("resize", function() {
    if (!isMobile() && overlay.classList.contains("open")) {
      closeMobileForm();
    }
    // Toggle FAB visibility based on screen and active tab
    const trackerActive = document.getElementById("tab-tracker").classList.contains("active");
    if (isMobile() && trackerActive && !overlay.classList.contains("open")) {
      fab.style.display = "flex";
    } else if (!isMobile()) {
      fab.style.display = "none";
    }
  });

  // Only show FAB when on Tracker tab
  const tabBtnsAll = document.querySelectorAll(".bottom-nav-btn");
  tabBtnsAll.forEach(btn => {
    btn.addEventListener("click", () => {
      if (isMobile()) {
        fab.style.display = btn.dataset.tab === "tracker" ? "flex" : "none";
      }
    });
  });
})();


// ===== MOBILE REPORT FILTER (Inline Search + Filter Chip → Bottom Sheet) =====
(function() {
  const filterOverlay = document.getElementById("mobile-report-filter-overlay");
  const filterBody = document.getElementById("mobile-report-filter-body");
  const filterCloseBtn = document.getElementById("mobile-report-filter-close");
  const filtersDiv = document.getElementById("report-filters-content");
  const filterChip = document.getElementById("mobile-report-filter-chip");
  const mobileSearch = document.getElementById("mobile-report-search");
  const desktopSearch = document.getElementById("report-search");

  if (!filterOverlay || !filterBody || !filtersDiv || !filterChip) return;

  let scrollY = 0;
  const filtersParent = filtersDiv.parentElement;
  const filtersNextSibling = filtersDiv.nextSibling;

  function isMobile() {
    return window.matchMedia("(max-width: 768px)").matches;
  }

  // Sync mobile search input with the desktop search input
  if (mobileSearch && desktopSearch) {
    mobileSearch.addEventListener("input", function() {
      desktopSearch.value = mobileSearch.value;
      desktopSearch.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }

  function openFilterSheet() {
    scrollY = window.scrollY;
    document.body.style.position = "fixed";
    document.body.style.top = `-${scrollY}px`;
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.overflow = "hidden";
    document.body.style.overscrollBehavior = "none";
    document.documentElement.style.overscrollBehavior = "none";

    // Move filters into the sheet
    filterBody.appendChild(filtersDiv);
    filtersDiv.style.display = "block";

    filterOverlay.classList.add("open");
  }

  function closeFilterSheet() {
    filterOverlay.classList.remove("open");

    document.body.style.position = "";
    document.body.style.top = "";
    document.body.style.left = "";
    document.body.style.right = "";
    document.body.style.overflow = "";
    document.body.style.overscrollBehavior = "";
    document.documentElement.style.overscrollBehavior = "";
    window.scrollTo(0, scrollY);

    // Move filters back to original position
    if (filtersNextSibling) {
      filtersParent.insertBefore(filtersDiv, filtersNextSibling);
    } else {
      filtersParent.appendChild(filtersDiv);
    }
    filtersDiv.style.display = "";
  }

  filterChip.addEventListener("click", openFilterSheet);
  filterCloseBtn.addEventListener("click", closeFilterSheet);
  filterOverlay.addEventListener("click", function(e) {
    if (e.target === filterOverlay) closeFilterSheet();
  });

  // Handle resize
  window.addEventListener("resize", function() {
    if (!isMobile() && filterOverlay.classList.contains("open")) {
      closeFilterSheet();
    }
  });
})();


// ===== MOBILE REPORT: Long-press to select rows =====
(function() {
  const reportWrap = document.getElementById("report-table-wrap");
  const batchBar = document.getElementById("report-batch-bar");
  const selectAllBtn = document.getElementById("report-select-all-mobile");

  if (!reportWrap || !selectAllBtn) return;

  function isMobile() {
    return window.matchMedia("(max-width: 768px)").matches;
  }

  let longPressTimer = null;
  let longPressTarget = null;
  let longPressFired = false;
  let longPressStartX = 0;
  let longPressStartY = 0;
  const LONG_PRESS_DURATION = 500; // ms
  const MOVE_THRESHOLD = 10; // px of finger movement allowed before cancel

  const REPORT_ROW_SELECTOR = ".rpt-flat-row.rpt-expense, .rpt-compact-card";

  // Long-press start
  reportWrap.addEventListener("touchstart", function(e) {
    if (!isMobile()) return;
    const row = e.target.closest(REPORT_ROW_SELECTOR);
    if (!row) return;
    // Don't trigger on button/link taps
    if (e.target.closest("button, a, input")) return;

    const t = e.touches[0];
    longPressStartX = t.clientX;
    longPressStartY = t.clientY;
    longPressFired = false;
    longPressTarget = row;
    longPressTimer = setTimeout(function() {
      // Trigger selection
      const id = parseInt(row.dataset.id, 10);
      if (!id) return;
      longPressFired = true;
      toggleReportSelection(id, row);
      // Haptic feedback if available
      if (navigator.vibrate) navigator.vibrate(30);
    }, LONG_PRESS_DURATION);
  }, { passive: true });

  // Cancel long-press only if the finger moves noticeably (not tiny jitter)
  reportWrap.addEventListener("touchmove", function(e) {
    if (longPressTimer == null) return;
    const t = e.touches[0];
    if (Math.abs(t.clientX - longPressStartX) > MOVE_THRESHOLD ||
        Math.abs(t.clientY - longPressStartY) > MOVE_THRESHOLD) {
      cancelLongPress();
    }
  }, { passive: true });
  reportWrap.addEventListener("touchend", cancelLongPress, { passive: true });
  reportWrap.addEventListener("touchcancel", cancelLongPress, { passive: true });

  // Suppress the native long-press context menu (Android/iOS) on report cards
  reportWrap.addEventListener("contextmenu", function(e) {
    if (!isMobile()) return;
    if (e.target.closest(REPORT_ROW_SELECTOR)) {
      e.preventDefault();
    }
  });

  function cancelLongPress() {
    if (longPressTimer) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
    longPressTarget = null;
  }

  // Once in selection mode, taps toggle selection
  reportWrap.addEventListener("click", function(e) {
    if (!isMobile()) return;
    // Suppress the synthetic click that fires right after a long-press,
    // otherwise it would instantly toggle the selection back off.
    if (longPressFired) { longPressFired = false; return; }
    // Only if we're already in selection mode (batch bar visible)
    if (batchBar.hidden) return;
    // Don't interfere with action buttons
    if (e.target.closest("button, a, input")) return;

    const row = e.target.closest(REPORT_ROW_SELECTOR);
    if (!row) return;

    const id = parseInt(row.dataset.id, 10);
    if (!id) return;
    toggleReportSelection(id, row);
  });

  function toggleReportSelection(id, row) {
    if (typeof selectedReportIds === "undefined") return;

    if (selectedReportIds.has(id)) {
      selectedReportIds.delete(id);
      row.classList.remove("rpt-selected");
    } else {
      selectedReportIds.add(id);
      row.classList.add("rpt-selected");
    }
    updateReportSelectionUI();
    updateMobileSelectedClasses();
  }

  function updateMobileSelectedClasses() {
    if (!isMobile()) return;
    reportWrap.querySelectorAll(REPORT_ROW_SELECTOR).forEach(function(row) {
      const id = parseInt(row.dataset.id, 10);
      if (selectedReportIds.has(id)) {
        row.classList.add("rpt-selected");
      } else {
        row.classList.remove("rpt-selected");
      }
    });
  }

  // Select All button
  selectAllBtn.addEventListener("click", function() {
    if (typeof selectedReportIds === "undefined" || typeof reportRows === "undefined") return;

    const visibleIds = reportRows.map(function(r) { return r.id; });
    const allSelected = visibleIds.every(function(id) { return selectedReportIds.has(id); });

    if (allSelected) {
      // Deselect all
      visibleIds.forEach(function(id) { selectedReportIds.delete(id); });
      selectAllBtn.textContent = "Select All";
    } else {
      // Select all
      visibleIds.forEach(function(id) { selectedReportIds.add(id); });
      selectAllBtn.textContent = "Deselect All";
    }
    updateReportSelectionUI();
    updateMobileSelectedClasses();
  });

  // Update select all button text when selection changes
  const origUpdateUI = window.updateReportSelectionUI;
  const observer = new MutationObserver(function() {
    if (!isMobile()) return;
    if (typeof selectedReportIds === "undefined" || typeof reportRows === "undefined") return;
    const visibleIds = reportRows.map(function(r) { return r.id; });
    const allSelected = visibleIds.length > 0 && visibleIds.every(function(id) { return selectedReportIds.has(id); });
    selectAllBtn.textContent = allSelected ? "Deselect All" : "Select All";
  });
  if (batchBar) observer.observe(batchBar, { attributes: true, attributeFilter: ["hidden"] });
})();


// ===== SWIPE TO DISMISS BOTTOM SHEETS =====
(function() {
  const DISMISS_THRESHOLD = 80;

  function setupSwipeDismiss(overlay, sheet, onDismiss) {
    if (!overlay || !sheet) return;

    let startY = 0;
    let currentY = 0;
    let isDragging = false;

    function getHeader() {
      return sheet.querySelector(".mobile-form-header");
    }

    sheet.addEventListener("touchstart", function(e) {
      // Only start drag from the header area or when sheet is scrolled to top
      const header = getHeader();
      const touchedHeader = header && header.contains(e.target);
      const scrolledToTop = sheet.scrollTop <= 0;

      if (!touchedHeader && !scrolledToTop) return;
      if (e.target.closest("button, input, select, textarea, a")) return;

      startY = e.touches[0].clientY;
      isDragging = false;
    }, { passive: true });

    sheet.addEventListener("touchmove", function(e) {
      if (startY === 0) return;
      currentY = e.touches[0].clientY;
      const deltaY = currentY - startY;

      // Only drag downward
      if (deltaY < 0) {
        if (isDragging) {
          sheet.style.transform = "";
          sheet.classList.remove("dragging");
          isDragging = false;
        }
        return;
      }

      // Start dragging after 10px threshold
      if (deltaY > 10) {
        isDragging = true;
        sheet.classList.add("dragging");
        sheet.style.transform = "translateY(" + deltaY + "px)";
      }
    }, { passive: true });

    sheet.addEventListener("touchend", function() {
      if (!isDragging) {
        startY = 0;
        return;
      }

      const deltaY = currentY - startY;
      sheet.classList.remove("dragging");

      if (deltaY > DISMISS_THRESHOLD) {
        // Reset inline transform before dismissing (fixes Safari/iOS not re-animating on next open)
        sheet.style.transition = "none";
        sheet.style.transform = "";
        void sheet.offsetHeight; // Force reflow so Safari registers the clean state
        sheet.style.transition = "";
        onDismiss();
      } else {
        // Snap back
        sheet.style.transition = "transform 0.15s ease";
        sheet.style.transform = "";
        setTimeout(function() {
          sheet.style.transition = "";
        }, 150);
      }

      startY = 0;
      currentY = 0;
      isDragging = false;
    }, { passive: true });
  }

  // Setup for Add Expense sheet
  var formOverlay = document.getElementById("mobile-form-overlay");
  var formSheet = document.getElementById("mobile-form-sheet");
  if (formOverlay && formSheet) {
    setupSwipeDismiss(formOverlay, formSheet, function() {
      var closeBtn = document.getElementById("mobile-form-close");
      if (closeBtn) closeBtn.click();
    });
  }

  // Setup for Report Filter sheet
  var filterOverlay = document.getElementById("mobile-report-filter-overlay");
  if (filterOverlay) {
    var filterSheet = filterOverlay.querySelector(".mobile-form-sheet");
    if (filterSheet) {
      setupSwipeDismiss(filterOverlay, filterSheet, function() {
        var closeBtn = document.getElementById("mobile-report-filter-close");
        if (closeBtn) closeBtn.click();
      });
    }
  }
})();

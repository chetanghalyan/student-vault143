// =============================================
// CONSTANTS & STANDARD DOCUMENT SLOTS
// =============================================
const DOC_SLOTS = [
  { key: "student_aadhaar_front", label: "Student Aadhaar (Front)", group: "Student" },
  { key: "student_aadhaar_back", label: "Student Aadhaar (Back)", group: "Student" },
  { key: "student_pan", label: "Student PAN Card", group: "Student" },
  { key: "birth_certificate", label: "Birth Certificate", group: "Student" },
  { key: "domicile_certificate", label: "Domicile Certificate", group: "Student" },
  { key: "marksheet_tc", label: "Marksheet / TC", group: "Academic" },
  { key: "father_aadhaar", label: "Father's Aadhaar / ID", group: "Father" },
  { key: "father_pan", label: "Father's PAN Card", group: "Father" },
  { key: "mother_aadhaar", label: "Mother's Aadhaar / ID", group: "Mother" },
  { key: "mother_pan", label: "Mother's PAN Card", group: "Mother" }
];

const TAB_ORDER = ["basic", "parents", "documents"];

const STORAGE_KEYS = {
  pin: "sv_pin_hash_v1",
  session: "sv_active_session_v1",
  config: "sv_cloud_config_v1",
  studentsFallback: "sv_students_fallback_v1",
  accountsFallback: "sv_accounts_fallback_v1",
  attendanceFallback: "sv_attendance_fallback_v1",
  adjustmentsFallback: "sv_adjustments_fallback_v1",
  trash: "sv_trash_bin_v1",
  seedPoanma: "sv_seed_10th_poanma_v1"
};

const TRASH_RETENTION_MS = 2 * 24 * 60 * 60 * 1000; // 2 days auto-delete

function loadTrash() {
  try {
    const raw = lsGet(STORAGE_KEYS.trash);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch (e) { return []; }
}

function saveTrash(list) {
  try { lsSet(STORAGE_KEYS.trash, JSON.stringify(list)); } catch (e) {}
}

function purgeExpiredTrash() {
  const now = Date.now();
  const all = loadTrash();
  const kept = all.filter(item => item && item.deletedAt && (now - item.deletedAt) < TRASH_RETENTION_MS);
  if (kept.length !== all.length) saveTrash(kept);
  return kept;
}

function moveToTrash(itemType, label, detail, data) {
  const list = purgeExpiredTrash();
  list.unshift({
    id: "tr_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
    itemType,
    label: label || itemType,
    detail: detail || "",
    data,
    deletedAt: Date.now()
  });
  saveTrash(list);
  updateTrashBadge();
}

function updateTrashBadge() {
  const badge = document.getElementById("trashCountBadge");
  if (!badge) return;
  const count = purgeExpiredTrash().length;
  badge.textContent = count;
  badge.classList.toggle("hidden", count === 0);
}

function formatTrashRemaining(deletedAt) {
  const remMs = Math.max(0, TRASH_RETENTION_MS - (Date.now() - deletedAt));
  const hrs = Math.floor(remMs / (60 * 60 * 1000));
  const days = Math.floor(hrs / 24);
  const remHrs = hrs % 24;
  if (days > 0) return `Deletes in ${days}d ${remHrs}h`;
  if (hrs > 0) return `Deletes in ${hrs}h`;
  const mins = Math.max(1, Math.floor(remMs / 60000));
  return `Deletes in ${mins}m`;
}

function openTrashModal() {
  if (!isPrincipal()) { showToast("Only Principal can access Trash Box", "error"); return; }
  renderTrashList();
  document.getElementById("trashModal").classList.remove("hidden");
  if (window.lucide) lucide.createIcons({ root: document.getElementById("trashModal") });
}

function renderTrashList() {
  const list = purgeExpiredTrash();
  updateTrashBadge();
  const box = document.getElementById("trashList");
  const summary = document.getElementById("trashSummaryText");
  if (summary) summary.textContent = `${list.length} item(s) in Trash`;
  if (!box) return;
  if (list.length === 0) {
    box.innerHTML = `<div class="ios-card p-8 text-center text-xs font-semibold text-slate-400">Trash Box is empty. Deleted students, classes, accounts &amp; adjustments stay here for 2 days.</div>`;
    return;
  }
  const typeMeta = (t) => {
    if (t === "student") return { tag: "Student", cls: "bg-blue-50 text-[#0A66FF]" };
    if (t === "class_group") return { tag: "Class", cls: "bg-indigo-50 text-indigo-700" };
    if (t === "account") return { tag: "Account", cls: "bg-violet-50 text-violet-700" };
    return { tag: "Adjustment", cls: "bg-amber-50 text-amber-800" };
  };
  box.innerHTML = list.map(item => {
    const meta = typeMeta(item.itemType);
    return `
      <div class="ios-card p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${meta.cls}">${meta.tag}</span>
            <span class="text-xs font-extrabold text-[#0F172A] truncate">${escapeHtml(item.label)}</span>
          </div>
          <div class="text-[11px] text-[#64748B] mt-0.5">${escapeHtml(item.detail)}</div>
          <div class="text-[10px] font-bold text-[#E11D48] mt-0.5">${formatTrashRemaining(item.deletedAt)}</div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" class="trash-restore-btn px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold transition" data-tr-id="${escapeHtml(item.id)}">Restore</button>
          <button type="button" class="trash-perm-del-btn px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-[#E11D48] text-xs font-bold transition" data-tr-id="${escapeHtml(item.id)}">Delete</button>
        </div>
      </div>
    `;
  }).join("");

  box.querySelectorAll(".trash-restore-btn").forEach(btn => {
    btn.addEventListener("click", () => restoreTrashItem(btn.dataset.trId));
  });
  box.querySelectorAll(".trash-perm-del-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.trId;
      openConfirm("Delete Forever?", "This item will be permanently removed and cannot be restored.", "Delete Forever", () => {
        const next = purgeExpiredTrash().filter(x => x.id !== id);
        saveTrash(next);
        renderTrashList();
        showToast("Permanently deleted", "info");
      });
    });
  });
  if (window.lucide) lucide.createIcons({ root: box });
}

async function restoreTrashItem(trId) {
  const list = purgeExpiredTrash();
  const item = list.find(x => x.id === trId);
  if (!item) return;
  if (item.itemType === "student" && item.data) {
    const idx = students.findIndex(s => s.id === item.data.id);
    if (idx >= 0) students[idx] = item.data;
    else students.unshift(item.data);
    await persistStudent(item.data);
  } else if (item.itemType === "class_group" && Array.isArray(item.data)) {
    for (const stu of item.data) {
      if (stu && stu.id) {
        const idx = students.findIndex(s => s.id === stu.id);
        if (idx >= 0) students[idx] = stu;
        else students.push(stu);
        await persistStudent(stu);
      }
    }
  } else if (item.itemType === "account" && item.data) {
    const idx = accounts.findIndex(a => a.id === item.data.id);
    if (idx >= 0) accounts[idx] = item.data;
    else accounts.push(item.data);
    await persistAccount(item.data);
    renderAccountsList();
  } else if (item.itemType === "adjustment" && item.data) {
    const idx = adjustments.findIndex(a => a.id === item.data.id);
    if (idx >= 0) adjustments[idx] = item.data;
    else adjustments.unshift(item.data);
    await persistAdjustment(item.data);
    renderAdjustmentsList();
  }
  saveTrash(list.filter(x => x.id !== trId));
  renderTrashList();
  renderAll();
  renderLiveAdjustmentBanner();
  showToast(`Restored: ${item.label}`, "success");
}

function renderLiveAdjustmentBanner() {
  const banner = document.getElementById("liveAdjustmentBanner");
  const listBox = document.getElementById("liveAdjustmentBannerList");
  if (!banner || !listBox) return;
  const todayIso = getTodayLocalIso();
  const todayAdj = adjustments.filter(ad => ad && ad.date === todayIso);
  if (todayAdj.length === 0) {
    banner.classList.add("hidden");
    listBox.innerHTML = "";
    return;
  }
  banner.classList.remove("hidden");
  listBox.innerHTML = todayAdj.map(ad => `
    <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
      <span class="px-2 py-0.5 rounded-full bg-amber-200/80 text-amber-900 text-[10px] font-extrabold">${escapeHtml(ad.classLabel)}</span>
      <span><b>${escapeHtml(ad.substituteTeacher)}</b> covering for <b>${escapeHtml(ad.originalTeacher)}</b>${ad.note ? ` <span class="text-amber-800/80 font-medium">(${escapeHtml(ad.note)})</span>` : ""}</span>
    </div>
  `).join("");
}

function formatMarkedTime(iso) {
  if (!iso) return "—";
  try {
    const dt = new Date(iso);
    if (isNaN(dt.getTime())) return "—";
    return dt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
  } catch (e) { return "—"; }
}

let liveClockTimer = null;
function startLiveClock() {
  const update = () => {
    const el = document.getElementById("liveDateTimeText");
    if (!el) return;
    const now = new Date();
    const datePart = now.toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
    const timePart = now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true });
    el.textContent = `${datePart} • ${timePart}`;
  };
  update();
  if (liveClockTimer) clearInterval(liveClockTimer);
  liveClockTimer = setInterval(update, 1000);
}

function getTodayLocalIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function safeImgSrc(url) {
  const s = String(url || "").trim();
  if (/^(data:image\/[a-zA-Z0-9.+-]+;base64,|https?:\/\/|blob:)/i.test(s)) {
    return escapeHtml(s);
  }
  return "";
}

function saveSession(accountId) {
  try {
    lsSet(STORAGE_KEYS.session, JSON.stringify({
      accountId: accountId || "acc_principal",
      unlocked: true,
      at: new Date().toISOString()
    }));
  } catch (e) {}
}

function getSavedSession() {
  try {
    const raw = lsGet(STORAGE_KEYS.session);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    return (obj && obj.unlocked) ? obj : null;
  } catch (e) { return null; }
}

function clearSession() {
  try {
    lsSet(STORAGE_KEYS.session, JSON.stringify({ unlocked: false, lockedManually: true, at: new Date().toISOString() }));
  } catch (e) {}
}

function isManuallyLocked() {
  try {
    const raw = lsGet(STORAGE_KEYS.session);
    if (!raw) return false;
    const obj = JSON.parse(raw);
    return Boolean(obj && obj.lockedManually === true);
  } catch (e) { return false; }
}

function sanitizeTableName(name) {
  const cleaned = (name || "students").trim().toLowerCase().replace(/[^a-z0-9_]/g, "_");
  return cleaned || "students";
}

function buildSupabaseSqlSchema(tableName = "students") {
  const t = sanitizeTableName(tableName);
  return `-- Student Vault Full Auto-Setup Schema (safe to re-run)
create table if not exists public.${t} (
  id text primary key,
  full_name text not null,
  class_name text,
  section text,
  roll_no text,
  dob text,
  gender text,
  blood_group text,
  admission_no text,
  admission_date text,
  phone text,
  email text,
  aadhaar text,
  pan text,
  birth_cert_no text,
  domicile_no text,
  apaar_id text,
  address text,
  city text,
  state text,
  pincode text,
  prev_school text,
  father_name text,
  father_phone text,
  father_occupation text,
  father_dob text,
  father_aadhaar text,
  father_pan text,
  mother_name text,
  mother_phone text,
  mother_occupation text,
  mother_dob text,
  mother_aadhaar text,
  mother_pan text,
  guardian_name text,
  guardian_phone text,
  documents_count integer default 0,
  face_photo text,
  documents jsonb default '{}'::jsonb,
  notes text,
  payload jsonb not null,
  updated_at timestamptz default now()
);

-- Ensure all columns exist on previously created tables
alter table public.${t} add column if not exists section text;
alter table public.${t} add column if not exists roll_no text;
alter table public.${t} add column if not exists dob text;
alter table public.${t} add column if not exists gender text;
alter table public.${t} add column if not exists blood_group text;
alter table public.${t} add column if not exists admission_no text;
alter table public.${t} add column if not exists admission_date text;
alter table public.${t} add column if not exists phone text;
alter table public.${t} add column if not exists email text;
alter table public.${t} add column if not exists aadhaar text;
alter table public.${t} add column if not exists pan text;
alter table public.${t} add column if not exists birth_cert_no text;
alter table public.${t} add column if not exists domicile_no text;
alter table public.${t} add column if not exists apaar_id text;
alter table public.${t} add column if not exists address text;
alter table public.${t} add column if not exists city text;
alter table public.${t} add column if not exists state text;
alter table public.${t} add column if not exists pincode text;
alter table public.${t} add column if not exists prev_school text;
alter table public.${t} add column if not exists father_name text;
alter table public.${t} add column if not exists father_phone text;
alter table public.${t} add column if not exists father_occupation text;
alter table public.${t} add column if not exists father_dob text;
alter table public.${t} add column if not exists father_aadhaar text;
alter table public.${t} add column if not exists father_pan text;
alter table public.${t} add column if not exists mother_name text;
alter table public.${t} add column if not exists mother_phone text;
alter table public.${t} add column if not exists mother_occupation text;
alter table public.${t} add column if not exists mother_dob text;
alter table public.${t} add column if not exists mother_aadhaar text;
alter table public.${t} add column if not exists mother_pan text;
alter table public.${t} add column if not exists guardian_name text;
alter table public.${t} add column if not exists guardian_phone text;
alter table public.${t} add column if not exists documents_count integer default 0;
alter table public.${t} add column if not exists face_photo text;
alter table public.${t} add column if not exists documents jsonb default '{}'::jsonb;
alter table public.${t} add column if not exists notes text;

create index if not exists idx_${t}_full_name on public.${t} (full_name);
create index if not exists idx_${t}_class_name on public.${t} (class_name);

alter table public.${t} enable row level security;

drop policy if exists "Allow vault access" on public.${t};
create policy "Allow vault access"
  on public.${t}
  for all
  using (true)
  with check (true);

-- Staff Accounts (Principal & Class Incharges)
create table if not exists public.staff_accounts (
  id text primary key,
  role text not null,
  name text not null,
  username text not null,
  pin_hash text not null,
  class_name text,
  section text,
  updated_at timestamptz default now()
);

-- Daily Attendance Records
create table if not exists public.attendance_records (
  id text primary key,
  att_date text not null,
  records jsonb default '{}'::jsonb,
  updated_at timestamptz default now()
);`;
}

const SUPABASE_SQL_SCHEMA = buildSupabaseSqlSchema("students");

// =============================================
// STATE
// =============================================
let students = [];
let accounts = [];
let adjustments = []; // Teacher substitute duty adjustments
let currentUser = null; // { id, role: 'principal'|'incharge', name, username, pinHash, className, section }
let attendanceByDate = {}; // { 'YYYY-MM-DD': { id: 'YYYY-MM-DD', records: { [studentId]: { status, markedBy, markedByName, markedAt } } } }
let activeMainView = "students"; // 'students' | 'attendance'
let attSelectedDate = getTodayLocalIso();
let attSelectedClass = "ALL";
let attSelectedSection = "ALL";
let activeClassFilter = "ALL";
let searchQuery = "";
let selectedStudentId = null;
let activeDetailTab = "overview";
let currentFormTab = "basic";
let formFacePhoto = "";
let formDocs = {}; // key -> { label, dataUrl }
let activeDocTarget = null; // { key, label }
let supabaseClient = null;
let db = null;

// Camera state
let cameraStream = null;
let cameraFacing = "user";
let cameraTargetMode = "face"; // 'face' | 'doc'

// PIN state
let pinMode = "setup";
let pinBuffer = "";
let pinTempFirst = "";
let pendingStudentUnlockId = null;
let confirmCallback = null;

// =============================================
// SAFE STORAGE
// =============================================
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

function hashPin(pin) {
  let h = 2166136261;
  const salted = "SV_SALT_2026::" + pin;
  for (let i = 0; i < salted.length; i++) {
    h ^= salted.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return "v1_" + (h >>> 0).toString(16);
}

function getCloudConfig() {
  try {
    const raw = lsGet(STORAGE_KEYS.config);
    return raw ? JSON.parse(raw) : { url: "", key: "", table: "students", ghUser: "", ghSignedIn: false };
  } catch (e) {
    return { url: "", key: "", table: "students", ghUser: "", ghSignedIn: false };
  }
}
function saveCloudConfig(cfg) { lsSet(STORAGE_KEYS.config, JSON.stringify(cfg)); }

function initIndexedDB() {
  return new Promise((resolve) => {
    let settled = false;
    const done = (val) => {
      if (!settled) { settled = true; resolve(val); }
    };
    const timer = setTimeout(() => {
      console.warn("IndexedDB open timed out — using localStorage fallback.");
      done(null);
    }, 1200);
    try {
      if (!window.indexedDB) { clearTimeout(timer); done(null); return; }
      const req = indexedDB.open("StudentVaultDB", 3);
      req.onupgradeneeded = (e) => {
        try {
          const database = e.target.result;
          if (!database.objectStoreNames.contains("students")) {
            database.createObjectStore("students", { keyPath: "id" });
          }
          if (!database.objectStoreNames.contains("accounts")) {
            database.createObjectStore("accounts", { keyPath: "id" });
          }
          if (!database.objectStoreNames.contains("attendance")) {
            database.createObjectStore("attendance", { keyPath: "id" });
          }
          if (!database.objectStoreNames.contains("adjustments")) {
            database.createObjectStore("adjustments", { keyPath: "id" });
          }
        } catch (err) {
          console.warn("IndexedDB upgrade error:", err);
        }
      };
      req.onsuccess = (e) => {
        clearTimeout(timer);
        const database = e.target.result;
        database.onversionchange = () => {
          try { database.close(); } catch (err) {}
          db = null;
        };
        db = database;
        done(db);
      };
      req.onerror = () => { clearTimeout(timer); done(null); };
      req.onblocked = () => {
        clearTimeout(timer);
        console.warn("IndexedDB upgrade blocked by another tab — using fallback.");
        done(null);
      };
    } catch (e) { clearTimeout(timer); done(null); }
  });
}

async function loadAllAdjustments() {
  if (db && db.objectStoreNames.contains("adjustments")) {
    return new Promise((resolve) => {
      try {
        const req = db.transaction("adjustments", "readonly").objectStore("adjustments").getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      } catch (e) { resolve([]); }
    });
  }
  try {
    const raw = lsGet(STORAGE_KEYS.adjustmentsFallback);
    return raw ? JSON.parse(raw) : [];
  } catch (e) { return []; }
}

async function persistAdjustment(adj) {
  if (db && db.objectStoreNames.contains("adjustments")) {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction("adjustments", "readwrite");
        tx.objectStore("adjustments").put(adj);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (e) { resolve(false); }
    });
  }
  try { lsSet(STORAGE_KEYS.adjustmentsFallback, JSON.stringify(adjustments)); } catch (e) {}
  return true;
}

async function removeAdjustmentRecord(id) {
  if (db && db.objectStoreNames.contains("adjustments")) {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction("adjustments", "readwrite");
        tx.objectStore("adjustments").delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (e) { resolve(false); }
    });
  }
  try { lsSet(STORAGE_KEYS.adjustmentsFallback, JSON.stringify(adjustments)); } catch (e) {}
  return true;
}

async function loadAllAccounts() {
  if (db && db.objectStoreNames.contains("accounts")) {
    return new Promise((resolve) => {
      try {
        const req = db.transaction("accounts", "readonly").objectStore("accounts").getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      } catch (e) { resolve([]); }
    });
  }
  try {
    const raw = lsGet(STORAGE_KEYS.accountsFallback);
    return raw ? JSON.parse(raw) : [];
  } catch (e) { return []; }
}

async function persistAccount(acc) {
  if (db && db.objectStoreNames.contains("accounts")) {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction("accounts", "readwrite");
        tx.objectStore("accounts").put(acc);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (e) { resolve(false); }
    });
  }
  try { lsSet(STORAGE_KEYS.accountsFallback, JSON.stringify(accounts)); } catch (e) {}
  return true;
}

async function removeAccountRecord(id) {
  if (db && db.objectStoreNames.contains("accounts")) {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction("accounts", "readwrite");
        tx.objectStore("accounts").delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (e) { resolve(false); }
    });
  }
  try { lsSet(STORAGE_KEYS.accountsFallback, JSON.stringify(accounts)); } catch (e) {}
  return true;
}

async function loadAllAttendance() {
  const map = {};
  if (db && db.objectStoreNames.contains("attendance")) {
    const list = await new Promise((resolve) => {
      try {
        const req = db.transaction("attendance", "readonly").objectStore("attendance").getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      } catch (e) { resolve([]); }
    });
    list.forEach(item => { if (item && item.id) map[item.id] = item; });
    return map;
  }
  try {
    const raw = lsGet(STORAGE_KEYS.attendanceFallback);
    return raw ? JSON.parse(raw) : {};
  } catch (e) { return {}; }
}

async function persistAttendanceDay(dateKey) {
  const dayObj = attendanceByDate[dateKey] || { id: dateKey, records: {}, updatedAt: new Date().toISOString() };
  dayObj.updatedAt = new Date().toISOString();
  attendanceByDate[dateKey] = dayObj;
  if (db && db.objectStoreNames.contains("attendance")) {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction("attendance", "readwrite");
        tx.objectStore("attendance").put(dayObj);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (e) { resolve(false); }
    });
  }
  try { lsSet(STORAGE_KEYS.attendanceFallback, JSON.stringify(attendanceByDate)); } catch (e) {}
  return true;
}

async function loadAllStudents() {
  if (db) {
    return new Promise((resolve) => {
      try {
        const req = db.transaction("students", "readonly").objectStore("students").getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      } catch (e) { resolve([]); }
    });
  }
  try {
    const raw = lsGet(STORAGE_KEYS.studentsFallback);
    return raw ? JSON.parse(raw) : [];
  } catch (e) { return []; }
}

async function persistStudent(student) {
  if (db) {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction("students", "readwrite");
        tx.objectStore("students").put(student);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (e) { resolve(false); }
    });
  }
  try { lsSet(STORAGE_KEYS.studentsFallback, JSON.stringify(students)); } catch (e) {}
  return true;
}

async function removeStudentRecord(id) {
  if (db) {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction("students", "readwrite");
        tx.objectStore("students").delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (e) { resolve(false); }
    });
  }
  try { lsSet(STORAGE_KEYS.studentsFallback, JSON.stringify(students)); } catch (e) {}
  return true;
}

function createDemoStudents() {
  return [
    {
      id: "stu_demo_1",
      fullName: "Aarav Sharma",
      className: "10th",
      section: "A",
      rollNo: "12",
      dob: "2010-08-14",
      gender: "Male",
      bloodGroup: "O+",
      admissionNo: "ADM-2024-101",
      admissionDate: "2024-04-02",
      phone: "+91 98123 45678",
      email: "aarav.sharma@example.com",
      aadhaar: "4512 8890 3214",
      pan: "",
      birthCertNo: "BC-HR-2010-4421",
      domicileNo: "DOM-PNP-88921",
      apaarId: "901245678123",
      address: "House 42, Sector 11, Model Town",
      city: "Panipat",
      state: "Haryana",
      pincode: "132103",
      prevSchool: "City Public School",
      notes: "Demo record — tap Edit to add face & document photos.",
      facePhoto: "",
      father: { name: "Rajesh Sharma", phone: "+91 98123 45001", occupation: "Textile Business", dob: "1982-05-19", aadhaar: "7781 4402 9103", pan: "ABCPS1234K" },
      mother: { name: "Sunita Sharma", phone: "+91 98123 45002", occupation: "Homemaker", dob: "1985-11-08", aadhaar: "6620 9931 4418", pan: "DEFPS5678M" },
      guardian: { name: "", phone: "" },
      documents: {},
      updatedAt: new Date().toISOString()
    },
    {
      id: "stu_demo_2",
      fullName: "Ananya Verma",
      className: "8th",
      section: "B",
      rollNo: "07",
      dob: "2012-03-22",
      gender: "Female",
      bloodGroup: "A+",
      admissionNo: "ADM-2025-044",
      admissionDate: "2025-04-05",
      phone: "+91 98960 11223",
      email: "ananya.verma@example.com",
      aadhaar: "3390 1124 7782",
      pan: "",
      birthCertNo: "BC-HR-2012-1904",
      domicileNo: "DOM-PNP-55210",
      apaarId: "784512369852",
      address: "18B, Green Park Colony, GT Road",
      city: "Panipat",
      state: "Haryana",
      pincode: "132103",
      prevSchool: "St. Mary Convent",
      notes: "Demo record — upload real Aadhaar, PAN & certificate photos.",
      facePhoto: "",
      father: { name: "Vikram Verma", phone: "+91 98960 11200", occupation: "Accountant", dob: "1984-09-12", aadhaar: "8810 3456 7120", pan: "GHIPV9012B" },
      mother: { name: "Neha Verma", phone: "+91 98960 11201", occupation: "Teacher", dob: "1987-01-30", aadhaar: "5543 2198 6601", pan: "JKLPV3456N" },
      guardian: { name: "", phone: "" },
      documents: {},
      updatedAt: new Date().toISOString()
    }
  ];
}

// =============================================
// HELPERS
// =============================================
function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function showToast(message, type = "info") {
  const container = document.getElementById("toastContainer");
  const el = document.createElement("div");
  const bg = type === "error" ? "bg-[#E11D48]" : type === "success" ? "bg-[#0F172A]" : "bg-[#1E293B]";
  const icon = type === "success" ? "check-circle-2" : type === "error" ? "alert-circle" : "info";
  el.className = `${bg} text-white pointer-events-auto px-4 py-2.5 rounded-2xl shadow-xl text-xs font-bold flex items-center gap-2 animate-enter max-w-full`;
  el.innerHTML = `<i data-lucide="${icon}" class="w-4 h-4 shrink-0"></i><span class="truncate">${escapeHtml(message)}</span>`;
  container.appendChild(el);
  if (window.lucide) lucide.createIcons({ root: el });
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transition = "opacity 0.25s ease";
    setTimeout(() => el.remove(), 260);
  }, 2800);
}

function copyText(text, label = "Copied") {
  if (!text) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(
      () => showToast(`${label} copied`, "success"),
      () => fallbackCopy(text, label)
    );
  } else fallbackCopy(text, label);
}

function fallbackCopy(text, label) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.left = "-9999px";
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand("copy"); showToast(`${label} copied`, "success"); }
  catch (e) { showToast("Could not copy", "error"); }
  ta.remove();
}

function openConfirm(title, message, okLabel, onConfirm) {
  document.getElementById("confirmTitle").textContent = title;
  document.getElementById("confirmMessage").textContent = message;
  document.getElementById("confirmOkBtn").textContent = okLabel || "Confirm";
  confirmCallback = onConfirm;
  document.getElementById("confirmModal").classList.remove("hidden");
}

// Bulletproof image loader: compresses when possible, falls back directly to raw DataURL
function readImageFileSafe(file, maxDim = 1280, quality = 0.8) {
  return new Promise((resolve, reject) => {
    if (!file) { reject(new Error("No file")); return; }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.onload = (ev) => {
      const rawDataUrl = ev.target.result;
      if (!rawDataUrl) { reject(new Error("Empty file")); return; }
      try {
        const img = new Image();
        img.onerror = () => resolve(rawDataUrl); // Fallback to raw DataURL if canvas decode fails
        img.onload = () => {
          try {
            let w = img.naturalWidth || img.width;
            let h = img.naturalHeight || img.height;
            if (!w || !h) { resolve(rawDataUrl); return; }
            if (w > maxDim || h > maxDim) {
              if (w >= h) { h = Math.round((h * maxDim) / w); w = maxDim; }
              else { w = Math.round((w * maxDim) / h); h = maxDim; }
            }
            const canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "#FFFFFF";
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            const compressed = canvas.toDataURL("image/jpeg", quality);
            resolve(compressed && compressed.length > 50 ? compressed : rawDataUrl);
          } catch (e) {
            resolve(rawDataUrl);
          }
        };
        img.src = rawDataUrl;
      } catch (e) {
        resolve(rawDataUrl);
      }
    };
    reader.readAsDataURL(file);
  });
}

function getInitials(name) {
  const parts = (name || "ST").trim().split(/\s+/);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase() || "S";
}

function countDocs(s) {
  if (!s || !s.documents) return 0;
  return Object.values(s.documents).filter(d => d && d.dataUrl).length;
}

function formatDateNice(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso + "T00:00:00");
    return isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  } catch (e) { return iso; }
}

// =============================================
// LIVE CAMERA MODAL (with graceful fallback)
// =============================================
async function openCameraModal(mode, docTarget = null) {
  cameraTargetMode = mode;
  if (docTarget) activeDocTarget = docTarget;
  document.getElementById("cameraTitle").textContent = mode === "face" ? "Capture Student Face Photo" : `Capture: ${docTarget?.label || "Document"}`;
  document.getElementById("cameraModal").classList.remove("hidden");
  await startCameraStream();
}

async function startCameraStream() {
  stopCameraStream();
  const video = document.getElementById("cameraVideo");
  const fallback = document.getElementById("cameraFallbackMsg");
  const snapBtn = document.getElementById("snapPhotoBtn");
  video.classList.remove("hidden");
  fallback.classList.add("hidden");
  snapBtn.disabled = false;

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    video.classList.add("hidden");
    fallback.classList.remove("hidden");
    snapBtn.disabled = true;
    return;
  }

  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: cameraFacing, width: { ideal: 1280 }, height: { ideal: 960 } },
      audio: false
    });
    video.srcObject = cameraStream;
  } catch (e) {
    video.classList.add("hidden");
    fallback.classList.remove("hidden");
    snapBtn.disabled = true;
  }
}

function stopCameraStream() {
  if (cameraStream) {
    cameraStream.getTracks().forEach(t => t.stop());
    cameraStream = null;
  }
  const video = document.getElementById("cameraVideo");
  if (video) video.srcObject = null;
}

function closeCameraModal() {
  stopCameraStream();
  document.getElementById("cameraModal").classList.add("hidden");
}

function snapFromCamera() {
  const video = document.getElementById("cameraVideo");
  if (!video || !video.videoWidth) {
    showToast("Camera not ready yet", "error");
    return;
  }
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.85);

  if (cameraTargetMode === "face") {
    formFacePhoto = dataUrl;
    updateFacePreview();
    showToast("Face photo captured!", "success");
  } else if (activeDocTarget) {
    formDocs[activeDocTarget.key] = { label: activeDocTarget.label, dataUrl };
    renderDocSlots();
    updateFormDocsBadge();
    showToast(`${activeDocTarget.label} captured!`, "success");
  }
  closeCameraModal();
}

// =============================================
// PIN ENGINE
// =============================================
// =============================================
// ROLE & ACCOUNT HELPERS (RBAC)
// =============================================
function isPrincipal() {
  return !currentUser || currentUser.role === "principal";
}

function getAccountLabel(acc) {
  if (!acc) return "Principal";
  if (acc.role === "principal") return `${acc.name} (Principal — All Classes)`;
  const cls = acc.className ? `Class ${acc.className}` : "No Class";
  const sec = acc.section ? `-${acc.section}` : " (All Sec)";
  return `${acc.name} (${cls}${sec} Incharge)`;
}

function getScopedStudents() {
  if (isPrincipal()) return students;
  const targetClass = (currentUser.className || "").trim().toLowerCase();
  const targetSection = (currentUser.section || "").trim().toLowerCase();
  return students.filter(s => {
    const sClass = (s.className || "").trim().toLowerCase();
    const sSec = (s.section || "").trim().toLowerCase();
    if (targetClass && sClass !== targetClass) return false;
    if (targetSection && sSec !== targetSection) return false;
    return true;
  });
}

function applyRoleUI() {
  const principal = isPrincipal();
  const roleTextEl = document.getElementById("activeRoleText");
  const roleBadge = document.getElementById("activeRoleBadge");
  if (roleTextEl && roleBadge) {
    if (principal) {
      roleTextEl.textContent = currentUser ? `${currentUser.name} (Admin)` : "Principal (Admin)";
      roleBadge.className = "hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#EEF4FF] text-[#0A66FF] text-[11px] font-bold";
    } else {
      const sec = currentUser.section ? `-${currentUser.section}` : "";
      roleTextEl.textContent = `${currentUser.name} • ${currentUser.className}${sec}`;
      roleBadge.className = "hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-[11px] font-bold";
    }
  }

  document.getElementById("openTrashBtn").classList.toggle("hidden", !principal);
  document.getElementById("openAccountsBtn").classList.toggle("hidden", !principal);
  const drawerAdmin = document.getElementById("drawerAdminSection");
  if (drawerAdmin) drawerAdmin.classList.toggle("hidden", !principal);
  const drawerSub = document.getElementById("drawerRoleSubtitle");
  if (drawerSub) {
    drawerSub.textContent = principal
      ? (currentUser ? `${currentUser.name} (Principal Admin)` : "Principal Admin")
      : `${currentUser.name} (Class ${currentUser.className}${currentUser.section ? "-" + currentUser.section : ""})`;
  }
  document.getElementById("openSettingsBtn").classList.toggle("hidden", !principal);
  document.getElementById("addStudentBtn").classList.toggle("hidden", !principal);
  document.getElementById("quickSyncBtn").classList.toggle("hidden", !principal);
  document.getElementById("deleteStudentBtn").classList.toggle("hidden", !principal);
  const reportCard = document.getElementById("principalAttReportCard");
  if (reportCard) reportCard.classList.toggle("hidden", !principal);
  const adjCard = document.getElementById("teacherAdjustmentCard");
  if (adjCard) adjCard.classList.toggle("hidden", !principal);

  const scopeBanner = document.getElementById("inchargeScopeBanner");
  const scopeText = document.getElementById("inchargeScopeText");
  if (!principal && currentUser) {
    scopeBanner.classList.remove("hidden");
    scopeText.textContent = `Class Incharge: Class ${currentUser.className}${currentUser.section ? " - Section " + currentUser.section : " (All Sections)"}`;
    activeClassFilter = currentUser.className || "ALL";
    attSelectedClass = currentUser.className || "ALL";
    attSelectedSection = currentUser.section || "ALL";
  } else {
    scopeBanner.classList.add("hidden");
    activeClassFilter = "ALL";
    attSelectedClass = "ALL";
    attSelectedSection = "ALL";
  }
  const emptyHint = document.getElementById("emptyStateHint");
  if (emptyHint) {
    emptyHint.innerHTML = principal
      ? `Try another search query or tap <b>Add Student</b> below.`
      : `No students match your search in your assigned class/section.`;
  }
}

function populatePinAccountSelector() {
  const sel = document.getElementById("pinAccountSelect");
  const hint = document.getElementById("pinAccountRoleHint");
  if (!sel) return;
  sel.innerHTML = accounts.map(acc => `<option value="${escapeHtml(acc.id)}">${escapeHtml(getAccountLabel(acc))}</option>`).join("");
  if (currentUser && accounts.some(a => a.id === currentUser.id)) sel.value = currentUser.id;
  const updateHint = () => {
    const chosen = accounts.find(a => a.id === sel.value) || accounts[0];
    if (!chosen) { hint.textContent = ""; return; }
    hint.textContent = chosen.role === "principal"
      ? "Full access: all classes, sections, accounts & attendance."
      : `Assigned to Class ${chosen.className || "—"}${chosen.section ? " - Section " + chosen.section : " (All Sections)"} attendance & records.`;
  };
  sel.onchange = updateHint;
  updateHint();
}

function showPinScreen(mode, targetStudent = null) {
  pinMode = mode;
  pinBuffer = "";
  document.getElementById("pinErrorText").textContent = "";
  const title = document.getElementById("pinTitle");
  const sub = document.getElementById("pinSubtitle");
  const badge = document.getElementById("pinTargetBadge");
  const accWrap = document.getElementById("pinAccountSelectorWrap");
  const cancelLabel = document.getElementById("pinCancelLabel");

  badge.classList.add("hidden");
  if (accWrap) accWrap.classList.add("hidden");
  cancelLabel.textContent = "Clear";

  if (mode === "setup") {
    title.textContent = "Set Principal Vault PIN";
    sub.textContent = "Create a 4-digit Principal PIN to protect student profiles, accounts, and attendance.";
  } else if (mode === "setup_confirm") {
    title.textContent = "Confirm Principal PIN";
    sub.textContent = "Re-enter the same 4-digit PIN to unlock your vault.";
    cancelLabel.textContent = "Restart";
  } else if (mode === "unlock_app") {
    title.textContent = "Sign In to Vault";
    sub.textContent = "Choose your account (Principal or Class Incharge) and enter your 4-digit PIN.";
    if (accWrap && accounts.length > 0) {
      populatePinAccountSelector();
      accWrap.classList.remove("hidden");
    }
  } else if (mode === "unlock_student") {
    pendingStudentUnlockId = targetStudent ? targetStudent.id : null;
    title.textContent = "Verify Identity";
    sub.textContent = "Re-enter your PIN to open this student's confidential record.";
    badge.classList.remove("hidden");
    document.getElementById("pinTargetName").textContent = targetStudent ? targetStudent.fullName : "Student";
    cancelLabel.textContent = "Cancel";
  } else if (mode === "change_verify") {
    title.textContent = "Enter Current PIN";
    sub.textContent = "Verify your existing 4-digit PIN before changing it.";
    cancelLabel.textContent = "Cancel";
  } else if (mode === "change_new") {
    title.textContent = "Set New PIN";
    sub.textContent = "Choose a new 4-digit PIN for your account.";
    cancelLabel.textContent = "Cancel";
  } else if (mode === "change_confirm") {
    title.textContent = "Confirm New PIN";
    sub.textContent = "Re-enter your new 4-digit PIN to save.";
    cancelLabel.textContent = "Cancel";
  }

  updatePinDots();
  document.getElementById("pinOverlay").classList.remove("hidden");
}

function updatePinDots(isError = false) {
  document.querySelectorAll("#pinDotsRow .pin-dot").forEach((dot, idx) => {
    dot.classList.remove("filled", "error");
    if (isError) dot.classList.add("error");
    else if (idx < pinBuffer.length) dot.classList.add("filled");
  });
}

function triggerPinError(msg) {
  const row = document.getElementById("pinDotsRow");
  document.getElementById("pinErrorText").textContent = msg;
  updatePinDots(true);
  row.classList.remove("animate-shake");
  void row.offsetWidth;
  row.classList.add("animate-shake");
  setTimeout(() => { pinBuffer = ""; updatePinDots(false); }, 420);
}

function handlePinDigit(digit) {
  if (document.getElementById("pinOverlay").classList.contains("hidden")) return;
  if (pinBuffer.length >= 4) return;
  document.getElementById("pinErrorText").textContent = "";
  pinBuffer += digit;
  updatePinDots();
  if (pinBuffer.length === 4) setTimeout(evaluatePinEntry, 130);
}

async function evaluatePinEntry() {
  const savedHash = lsGet(STORAGE_KEYS.pin);
  const activeHash = (currentUser && currentUser.pinHash) ? currentUser.pinHash : savedHash;

  if (pinMode === "setup") {
    pinTempFirst = pinBuffer;
    showPinScreen("setup_confirm");
  } else if (pinMode === "setup_confirm") {
    if (pinBuffer === pinTempFirst) {
      const newHash = hashPin(pinBuffer);
      lsSet(STORAGE_KEYS.pin, newHash);
      let principalAcc = accounts.find(a => a.role === "principal");
      if (!principalAcc) {
        principalAcc = {
          id: "acc_principal",
          role: "principal",
          name: "Principal",
          username: "principal",
          pinHash: newHash,
          className: "",
          section: "",
          updatedAt: new Date().toISOString()
        };
        accounts.unshift(principalAcc);
      } else {
        principalAcc.pinHash = newHash;
        principalAcc.updatedAt = new Date().toISOString();
      }
      await persistAccount(principalAcc);
      currentUser = principalAcc;
      saveSession(principalAcc.id);
      document.getElementById("pinOverlay").classList.add("hidden");
      document.getElementById("mainApp").classList.remove("hidden");
      applyRoleUI();
      showToast("Principal PIN set & Vault unlocked", "success");
      renderAll();
    } else triggerPinError("PINs do not match. Try again.");
  } else if (pinMode === "unlock_app") {
    const sel = document.getElementById("pinAccountSelect");
    const chosen = (sel && accounts.find(a => a.id === sel.value)) || accounts[0] || null;
    const expectedHash = chosen ? chosen.pinHash : savedHash;
    if (hashPin(pinBuffer) === expectedHash) {
      currentUser = chosen;
      saveSession(chosen ? chosen.id : "acc_principal");
      activeMainView = "students";
      document.getElementById("pinOverlay").classList.add("hidden");
      document.getElementById("mainApp").classList.remove("hidden");
      applyRoleUI();
      switchMainView("students");
      showToast(`Welcome, ${chosen ? chosen.name : "Principal"}!`, "success");
      renderAll();
    } else triggerPinError("Incorrect PIN for selected account.");
  } else if (pinMode === "unlock_student") {
    if (hashPin(pinBuffer) === activeHash || hashPin(pinBuffer) === savedHash) {
      document.getElementById("pinOverlay").classList.add("hidden");
      const stu = students.find(s => s.id === pendingStudentUnlockId);
      pendingStudentUnlockId = null;
      if (stu) openStudentDetail(stu, "overview");
    } else triggerPinError("Incorrect PIN. Access denied.");
  } else if (pinMode === "change_verify") {
    if (hashPin(pinBuffer) === activeHash) showPinScreen("change_new");
    else triggerPinError("Current PIN is incorrect.");
  } else if (pinMode === "change_new") {
    pinTempFirst = pinBuffer;
    showPinScreen("change_confirm");
  } else if (pinMode === "change_confirm") {
    if (pinBuffer === pinTempFirst) {
      const newHash = hashPin(pinBuffer);
      if (currentUser) {
        currentUser.pinHash = newHash;
        currentUser.updatedAt = new Date().toISOString();
        const idx = accounts.findIndex(a => a.id === currentUser.id);
        if (idx >= 0) accounts[idx] = currentUser;
        await persistAccount(currentUser);
      }
      if (isPrincipal()) lsSet(STORAGE_KEYS.pin, newHash);
      document.getElementById("pinOverlay").classList.add("hidden");
      showToast("Account PIN updated", "success");
    } else triggerPinError("New PINs do not match.");
  }
}

// =============================================
// RENDER DASHBOARD
// =============================================
function renderAll() {
  const scoped = getScopedStudents();
  document.getElementById("statStudents").textContent = scoped.length;
  document.getElementById("statDocs").textContent = scoped.reduce((a, s) => a + countDocs(s), 0);
  renderClassFilters();
  renderStudentList();
  renderLiveAdjustmentBanner();
  updateTrashBadge();
  if (activeMainView === "attendance") renderAttendanceView();
  updateCloudStatusUI();
  if (window.lucide) lucide.createIcons();
}

function renderClassFilters() {
  const row = document.getElementById("classFilterRow");
  const scoped = getScopedStudents();
  if (!isPrincipal()) {
    row.innerHTML = `<span class="px-3.5 py-1.5 rounded-full text-xs font-bold bg-indigo-600 text-white shadow-sm">Class ${escapeHtml(currentUser.className || "—")}${currentUser.section ? " - Sec " + escapeHtml(currentUser.section) : ""} (${scoped.length})</span>`;
    return;
  }
  const classes = Array.from(new Set(scoped.map(s => (s.className || "").trim()).filter(Boolean))).sort();
  const allPills = ["ALL", ...classes];
  row.innerHTML = allPills.map(cls => {
    const active = activeClassFilter === cls;
    const label = cls === "ALL" ? `All (${scoped.length})` : `Class ${cls}`;
    return `<button type="button" data-class="${escapeHtml(cls)}" class="class-pill px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition ${active ? "bg-[#0F172A] text-white shadow-sm" : "bg-white text-[#64748B] border border-slate-200/80 hover:bg-slate-50"}">${escapeHtml(label)}</button>`;
  }).join("");
  row.querySelectorAll(".class-pill").forEach(btn => {
    btn.addEventListener("click", () => {
      activeClassFilter = btn.dataset.class;
      renderClassFilters();
      renderStudentList();
    });
  });
}

function getFilteredStudents() {
  const q = searchQuery.trim().toLowerCase();
  return getScopedStudents().filter(s => {
    if (isPrincipal() && activeClassFilter !== "ALL" && (s.className || "").trim() !== activeClassFilter) return false;
    if (!q) return true;
    return [s.fullName, s.className, s.section, s.rollNo, s.phone, s.aadhaar, s.pan, s.admissionNo, s.city, s.father?.name, s.mother?.name]
      .filter(Boolean).join(" ").toLowerCase().includes(q);
  });
}

function renderStudentList() {
  const list = document.getElementById("studentList");
  const empty = document.getElementById("emptyState");
  const filtered = getFilteredStudents();

  document.getElementById("listHeading").textContent = searchQuery.trim()
    ? `Search Results (${filtered.length})`
    : activeClassFilter === "ALL"
      ? `All Students (${filtered.length})`
      : `Class ${activeClassFilter} (${filtered.length})`;
  const delClassBtn = document.getElementById("deleteClassBtn");
  if (delClassBtn) {
    delClassBtn.classList.toggle("hidden", !(isPrincipal() && activeClassFilter !== "ALL" && filtered.length > 0));
  }
  const renClassBtn = document.getElementById("renameClassBtn");
  if (renClassBtn) {
    renClassBtn.classList.toggle("hidden", !(isPrincipal() && activeClassFilter !== "ALL" && filtered.length > 0));
  }

  if (filtered.length === 0) {
    list.innerHTML = "";
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");

  const gradients = [
    "from-blue-600 to-indigo-600",
    "from-violet-600 to-purple-600",
    "from-emerald-500 to-teal-600",
    "from-sky-500 to-blue-600"
  ];

  list.innerHTML = filtered.map((s, idx) => {
    const docsCount = countDocs(s);
    const pct = Math.min(100, Math.round((docsCount / DOC_SLOTS.length) * 100));
    const grad = gradients[idx % gradients.length];
    const avatarHtml = safeImgSrc(s.facePhoto)
      ? `<img src="${safeImgSrc(s.facePhoto)}" alt="${escapeHtml(s.fullName)}" class="w-14 h-14 rounded-2xl object-cover border border-slate-200 shadow-sm shrink-0" />`
      : `<div class="w-14 h-14 rounded-2xl bg-gradient-to-br ${grad} text-white font-extrabold text-base flex items-center justify-center shrink-0 shadow-sm">${escapeHtml(getInitials(s.fullName))}</div>`;

    return `
      <button type="button" data-student-id="${escapeHtml(s.id)}" class="student-card ios-card p-3.5 text-left hover:border-blue-300 hover:-translate-y-0.5 active:scale-[0.985] transition flex items-center gap-3.5 w-full">
        ${avatarHtml}
        <div class="flex-1 min-w-0">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-sm font-extrabold text-[#0F172A] truncate">${escapeHtml(s.fullName)}</h3>
            <span class="w-7 h-7 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">
              <i data-lucide="chevron-right" class="w-3.5 h-3.5"></i>
            </span>
          </div>
          <div class="text-xs text-[#64748B] font-medium mt-0.5 truncate">
            Class ${escapeHtml(s.className || "—")}${s.section ? "-" + escapeHtml(s.section) : ""}
            ${s.rollNo ? ` • Roll ${escapeHtml(s.rollNo)}` : ""}
          </div>
          <div class="flex items-center gap-2 mt-2.5">
            <div class="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div class="h-full rounded-full ${docsCount >= 6 ? "bg-emerald-500" : "bg-[#0A66FF]"}" style="width:${Math.max(pct, docsCount > 0 ? 12 : 0)}%"></div>
            </div>
            <span class="text-[11px] font-bold ${docsCount > 0 ? "text-[#0A66FF]" : "text-slate-400"} shrink-0">${docsCount}/${DOC_SLOTS.length} Docs</span>
          </div>
        </div>
      </button>
    `;
  }).join("");

  list.querySelectorAll(".student-card").forEach(card => {
    card.addEventListener("click", () => {
      const stu = students.find(x => x.id === card.dataset.studentId);
      if (stu) openStudentDetail(stu, "overview");
    });
  });
  if (window.lucide) lucide.createIcons({ root: list });
}

// =============================================
// FORM LOGIC (ADD / EDIT + PHOTO UPLOADS)
// =============================================
function switchFormTab(tabName) {
  currentFormTab = tabName;
  document.querySelectorAll(".form-section").forEach(sec => sec.classList.add("hidden"));
  document.getElementById(`tab-${tabName}`).classList.remove("hidden");
  document.querySelectorAll(".form-tab").forEach(btn => {
    const active = btn.dataset.tab === tabName;
    btn.className = active
      ? "form-tab px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#0A66FF] text-white whitespace-nowrap shadow-sm flex items-center gap-1.5 transition"
      : "form-tab px-3.5 py-1.5 rounded-full text-xs font-bold bg-slate-100 text-[#64748B] whitespace-nowrap hover:bg-slate-200 flex items-center gap-1.5 transition";
  });
  const idx = TAB_ORDER.indexOf(tabName);
  document.getElementById("formPrevBtn").classList.toggle("hidden", idx === 0);
  document.getElementById("formNextBtn").classList.toggle("hidden", idx === TAB_ORDER.length - 1);
}

function updateFormDocsBadge() {
  const n = Object.values(formDocs).filter(d => d && d.dataUrl).length;
  document.getElementById("formDocsBadge").textContent = n;
}

function updateFacePreview() {
  const img = document.getElementById("facePreviewImg");
  const ph = document.getElementById("facePlaceholder");
  const rm = document.getElementById("removeFaceBtn");
  if (formFacePhoto) {
    img.src = formFacePhoto;
    img.classList.remove("hidden");
    ph.classList.add("hidden");
    rm.classList.remove("hidden");
  } else {
    img.src = "";
    img.classList.add("hidden");
    ph.classList.remove("hidden");
    rm.classList.add("hidden");
  }
}

function renderDocSlots() {
  const grid = document.getElementById("docSlotsGrid");
  grid.innerHTML = DOC_SLOTS.map(slot => buildDocSlotHtml(slot.key, slot.label, slot.group, false)).join("");
  attachDocSlotEvents(grid);

  const customGrid = document.getElementById("customDocSlotsGrid");
  const standardKeys = new Set(DOC_SLOTS.map(s => s.key));
  const customEntries = Object.entries(formDocs).filter(([k]) => !standardKeys.has(k));
  customGrid.innerHTML = customEntries.map(([key, obj]) => buildDocSlotHtml(key, obj.label, "Custom", true)).join("");
  attachDocSlotEvents(customGrid);

  updateFormDocsBadge();
  if (window.lucide) {
    lucide.createIcons({ root: grid });
    lucide.createIcons({ root: customGrid });
  }
}

function buildDocSlotHtml(key, label, group, isCustom) {
  const doc = formDocs[key];
  const hasImg = doc && doc.dataUrl;
  return `
    <div class="doc-dropzone rounded-2xl border-2 ${hasImg ? "border-emerald-300 bg-emerald-50/50" : "border-dashed border-slate-200 bg-slate-50/70"} p-3 flex flex-col gap-2.5 transition" data-key="${escapeHtml(key)}" data-label="${escapeHtml(label)}">
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0">
          <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400">${escapeHtml(group)}</div>
          <div class="text-xs font-extrabold text-[#0F172A] truncate">${escapeHtml(label)}</div>
        </div>
        ${isCustom ? `<button type="button" data-delete-slot="${escapeHtml(key)}" class="p-1 text-[#E11D48] hover:bg-rose-100 rounded-lg"><i data-lucide="x" class="w-3.5 h-3.5"></i></button>` : ""}
      </div>
      ${hasImg ? `
        <div class="relative h-32 rounded-xl overflow-hidden bg-white border border-slate-200 shadow-sm">
          <img src="${doc.dataUrl}" alt="${escapeHtml(label)}" class="w-full h-full object-cover cursor-pointer doc-preview-trigger" data-key="${escapeHtml(key)}" />
        </div>
        <div class="grid grid-cols-3 gap-1.5">
          <button type="button" class="doc-upload-btn py-1.5 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-[#0A66FF]" data-key="${escapeHtml(key)}" data-label="${escapeHtml(label)}">Replace</button>
          <button type="button" class="doc-cam-btn py-1.5 rounded-lg bg-[#EEF4FF] text-[11px] font-bold text-[#0A66FF]" data-key="${escapeHtml(key)}" data-label="${escapeHtml(label)}">Camera</button>
          <button type="button" data-clear-doc="${escapeHtml(key)}" class="py-1.5 rounded-lg bg-rose-50 text-[#E11D48] text-[11px] font-bold">Clear</button>
        </div>
      ` : `
        <div class="grid grid-cols-2 gap-2">
          <button type="button" class="doc-upload-btn h-16 rounded-xl bg-white border border-slate-200 hover:border-[#0A66FF] hover:bg-[#EEF4FF]/50 transition flex flex-col items-center justify-center gap-1 text-[#0A66FF]" data-key="${escapeHtml(key)}" data-label="${escapeHtml(label)}">
            <i data-lucide="upload" class="w-4 h-4"></i>
            <span class="text-[11px] font-bold">Upload</span>
          </button>
          <button type="button" class="doc-cam-btn h-16 rounded-xl bg-white border border-slate-200 hover:border-[#0A66FF] hover:bg-[#EEF4FF]/50 transition flex flex-col items-center justify-center gap-1 text-slate-700" data-key="${escapeHtml(key)}" data-label="${escapeHtml(label)}">
            <i data-lucide="camera" class="w-4 h-4"></i>
            <span class="text-[11px] font-bold">Camera</span>
          </button>
        </div>
      `}
    </div>
  `;
}

function attachDocSlotEvents(container) {
  container.querySelectorAll(".doc-upload-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      activeDocTarget = { key: btn.dataset.key, label: btn.dataset.label };
      const input = document.getElementById("sharedDocFileInput");
      input.value = "";
      input.click();
    });
  });

  container.querySelectorAll(".doc-cam-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      openCameraModal("doc", { key: btn.dataset.key, label: btn.dataset.label });
    });
  });

  container.querySelectorAll("[data-clear-doc]").forEach(btn => {
    btn.addEventListener("click", () => {
      const k = btn.dataset.clearDoc;
      if (formDocs[k]) formDocs[k].dataUrl = "";
      renderDocSlots();
    });
  });

  container.querySelectorAll("[data-delete-slot]").forEach(btn => {
    btn.addEventListener("click", () => {
      delete formDocs[btn.dataset.deleteSlot];
      renderDocSlots();
    });
  });

  container.querySelectorAll(".doc-preview-trigger").forEach(img => {
    img.addEventListener("click", () => {
      const d = formDocs[img.dataset.key];
      if (d && d.dataUrl) openLightbox(d.label, d.dataUrl);
    });
  });

  // Drag & drop support on every doc slot
  container.querySelectorAll(".doc-dropzone").forEach(zone => {
    zone.addEventListener("dragover", (e) => { e.preventDefault(); zone.classList.add("dropzone-active"); });
    zone.addEventListener("dragleave", () => zone.classList.remove("dropzone-active"));
    zone.addEventListener("drop", async (e) => {
      e.preventDefault();
      zone.classList.remove("dropzone-active");
      const file = e.dataTransfer?.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await readImageFileSafe(file, 1400, 0.8);
        formDocs[zone.dataset.key] = { label: zone.dataset.label, dataUrl };
        renderDocSlots();
        showToast(`${zone.dataset.label} attached!`, "success");
      } catch (err) {
        showToast("Could not load dropped image", "error");
      }
    });
  });
}

function openAddEditModal(student = null, startTab = "basic") {
  document.getElementById("studentForm").reset();
  if (student) {
    document.getElementById("formModalTitle").textContent = "Edit Student";
    document.getElementById("editingStudentId").value = student.id;
    document.getElementById("sFullName").value = student.fullName || "";
    document.getElementById("sClass").value = student.className || "";
    document.getElementById("sSection").value = student.section || "";
    document.getElementById("sRollNo").value = student.rollNo || "";
    document.getElementById("sDob").value = student.dob || "";
    document.getElementById("sGender").value = student.gender || "";
    document.getElementById("sBloodGroup").value = student.bloodGroup || "";
    document.getElementById("sAdmissionNo").value = student.admissionNo || "";
    document.getElementById("sAdmissionDate").value = student.admissionDate || "";
    document.getElementById("sPhone").value = student.phone || "";
    document.getElementById("sEmail").value = student.email || "";
    document.getElementById("sAadhaar").value = student.aadhaar || "";
    document.getElementById("sPan").value = student.pan || "";
    document.getElementById("sBirthCertNo").value = student.birthCertNo || "";
    document.getElementById("sDomicileNo").value = student.domicileNo || "";
    document.getElementById("sApaarId").value = student.apaarId || "";
    document.getElementById("sAddress").value = student.address || "";
    document.getElementById("sCity").value = student.city || "";
    document.getElementById("sState").value = student.state || "";
    document.getElementById("sPincode").value = student.pincode || "";
    document.getElementById("sPrevSchool").value = student.prevSchool || "";
    document.getElementById("sNotes").value = student.notes || "";

    document.getElementById("fName").value = student.father?.name || "";
    document.getElementById("fPhone").value = student.father?.phone || "";
    document.getElementById("fOccupation").value = student.father?.occupation || "";
    document.getElementById("fDob").value = student.father?.dob || "";
    document.getElementById("fAadhaar").value = student.father?.aadhaar || "";
    document.getElementById("fPan").value = student.father?.pan || "";

    document.getElementById("mName").value = student.mother?.name || "";
    document.getElementById("mPhone").value = student.mother?.phone || "";
    document.getElementById("mOccupation").value = student.mother?.occupation || "";
    document.getElementById("mDob").value = student.mother?.dob || "";
    document.getElementById("mAadhaar").value = student.mother?.aadhaar || "";
    document.getElementById("mPan").value = student.mother?.pan || "";

    document.getElementById("gName").value = student.guardian?.name || "";
    document.getElementById("gPhone").value = student.guardian?.phone || "";

    formFacePhoto = student.facePhoto || "";
    formDocs = JSON.parse(JSON.stringify(student.documents || {}));
  } else {
    document.getElementById("formModalTitle").textContent = "Add New Student";
    document.getElementById("editingStudentId").value = "";
    formFacePhoto = "";
    formDocs = {};
  }

  switchFormTab(startTab);
  updateFacePreview();
  renderDocSlots();
  document.getElementById("studentFormModal").classList.remove("hidden");
  if (window.lucide) lucide.createIcons({ root: document.getElementById("studentFormModal") });
}

async function handleSaveStudent(e) {
  if (e) e.preventDefault();
  const fullName = document.getElementById("sFullName").value.trim();
  const className = document.getElementById("sClass").value.trim();
  if (!fullName) { switchFormTab("basic"); document.getElementById("sFullName").focus(); showToast("Please enter student's full name", "error"); return; }
  if (!className) { switchFormTab("basic"); document.getElementById("sClass").focus(); showToast("Please enter student's class", "error"); return; }

  const existingId = document.getElementById("editingStudentId").value;
  const id = existingId || "stu_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);

  const cleanDocs = {};
  Object.entries(formDocs).forEach(([k, v]) => { if (v && v.dataUrl) cleanDocs[k] = v; });

  const studentObj = {
    id, fullName, className,
    section: document.getElementById("sSection").value.trim(),
    rollNo: document.getElementById("sRollNo").value.trim(),
    dob: document.getElementById("sDob").value,
    gender: document.getElementById("sGender").value,
    bloodGroup: document.getElementById("sBloodGroup").value,
    admissionNo: document.getElementById("sAdmissionNo").value.trim(),
    admissionDate: document.getElementById("sAdmissionDate").value,
    phone: document.getElementById("sPhone").value.trim(),
    email: document.getElementById("sEmail").value.trim(),
    aadhaar: document.getElementById("sAadhaar").value.trim(),
    pan: document.getElementById("sPan").value.trim().toUpperCase(),
    birthCertNo: document.getElementById("sBirthCertNo").value.trim(),
    domicileNo: document.getElementById("sDomicileNo").value.trim(),
    apaarId: document.getElementById("sApaarId").value.trim(),
    address: document.getElementById("sAddress").value.trim(),
    city: document.getElementById("sCity").value.trim(),
    state: document.getElementById("sState").value.trim(),
    pincode: document.getElementById("sPincode").value.trim(),
    prevSchool: document.getElementById("sPrevSchool").value.trim(),
    notes: document.getElementById("sNotes").value.trim(),
    facePhoto: formFacePhoto,
    father: {
      name: document.getElementById("fName").value.trim(),
      phone: document.getElementById("fPhone").value.trim(),
      occupation: document.getElementById("fOccupation").value.trim(),
      dob: document.getElementById("fDob").value,
      aadhaar: document.getElementById("fAadhaar").value.trim(),
      pan: document.getElementById("fPan").value.trim().toUpperCase()
    },
    mother: {
      name: document.getElementById("mName").value.trim(),
      phone: document.getElementById("mPhone").value.trim(),
      occupation: document.getElementById("mOccupation").value.trim(),
      dob: document.getElementById("mDob").value,
      aadhaar: document.getElementById("mAadhaar").value.trim(),
      pan: document.getElementById("mPan").value.trim().toUpperCase()
    },
    guardian: {
      name: document.getElementById("gName").value.trim(),
      phone: document.getElementById("gPhone").value.trim()
    },
    documents: cleanDocs,
    updatedAt: new Date().toISOString()
  };

  const idx = students.findIndex(s => s.id === id);
  if (idx >= 0) students[idx] = studentObj;
  else students.unshift(studentObj);

  await persistStudent(studentObj);
  document.getElementById("studentFormModal").classList.add("hidden");
  renderAll();
  showToast(existingId ? "Changes saved!" : "Student added to vault!", "success");

  if (selectedStudentId === id && !document.getElementById("detailModal").classList.contains("hidden")) {
    openStudentDetail(studentObj, activeDetailTab);
  }

  if (supabaseClient) syncSingleStudentToSupabase(studentObj);
}

// =============================================
// STUDENT DETAIL VAULT VIEW
// =============================================
function infoRow(label, value, copyable = false) {
  const display = value ? escapeHtml(value) : "—";
  const copyBtn = (copyable && value)
    ? `<button type="button" class="copy-val-btn ml-2 p-1 rounded-md text-[#0A66FF] hover:bg-[#EEF4FF]" data-copy="${escapeHtml(value)}" data-label="${escapeHtml(label)}"><i data-lucide="copy" class="w-3.5 h-3.5"></i></button>`
    : "";
  return `
    <div class="flex items-center justify-between py-2.5 border-b border-slate-100 last:border-b-0 gap-3">
      <span class="text-xs font-medium text-[#64748B] shrink-0">${escapeHtml(label)}</span>
      <div class="flex items-center min-w-0 justify-end">
        <span class="text-xs font-bold text-[#0F172A] text-right break-all">${display}</span>
        ${copyBtn}
      </div>
    </div>
  `;
}

function openStudentDetail(s, tab = "overview") {
  selectedStudentId = s.id;
  activeDetailTab = tab;
  const docEntries = Object.entries(s.documents || {}).filter(([, v]) => v && v.dataUrl);

  const avatarHtml = s.facePhoto
    ? `<img src="${s.facePhoto}" alt="${escapeHtml(s.fullName)}" class="w-20 h-20 rounded-2xl object-cover border-2 border-white shadow-lg cursor-pointer detail-face-preview shrink-0" />`
    : `<div class="w-20 h-20 rounded-2xl bg-gradient-to-br from-[#0A66FF] to-[#4F46E5] text-white font-extrabold text-2xl flex items-center justify-center shadow-lg shrink-0">${escapeHtml(getInitials(s.fullName))}</div>`;

  const segBtn = (id, label) => {
    const active = tab === id;
    return `<button type="button" class="detail-tab-btn flex-1 py-2 rounded-xl text-xs font-bold transition ${active ? "bg-white text-[#0F172A] shadow-sm" : "text-[#64748B] hover:text-[#0F172A]"}" data-tab="${id}">${label}</button>`;
  };

  let bodyHtml = "";
  if (tab === "overview") {
    bodyHtml = `
      <div class="ios-card p-4">
        <h3 class="text-xs font-bold uppercase tracking-wider text-[#64748B] mb-2">Student Profile & IDs</h3>
        ${infoRow("Date of Birth", formatDateNice(s.dob))}
        ${infoRow("Gender", s.gender)}
        ${infoRow("Blood Group", s.bloodGroup)}
        ${infoRow("Phone", s.phone, true)}
        ${infoRow("Email", s.email, true)}
        ${infoRow("Aadhaar Number", s.aadhaar, true)}
        ${infoRow("PAN Number", s.pan, true)}
        ${infoRow("Birth Cert. No.", s.birthCertNo, true)}
        ${infoRow("Domicile Cert. No.", s.domicileNo, true)}
        ${infoRow("APAAR / ABC ID", s.apaarId, true)}
        ${infoRow("Admission Date", formatDateNice(s.admissionDate))}
        ${infoRow("Address", [s.address, s.city, s.state, s.pincode].filter(Boolean).join(", "))}
        ${s.prevSchool ? infoRow("Previous School", s.prevSchool) : ""}
        ${s.notes ? infoRow("Notes", s.notes) : ""}
      </div>`;
  } else if (tab === "parents") {
    bodyHtml = `
      <div class="ios-card p-4">
        <h3 class="text-xs font-bold uppercase tracking-wider text-[#64748B] mb-2">Father's Details</h3>
        ${infoRow("Name", s.father?.name)}
        ${infoRow("Phone", s.father?.phone, true)}
        ${infoRow("Occupation", s.father?.occupation)}
        ${infoRow("Date of Birth", formatDateNice(s.father?.dob))}
        ${infoRow("Aadhaar Number", s.father?.aadhaar, true)}
        ${infoRow("PAN Number", s.father?.pan, true)}
      </div>
      <div class="ios-card p-4">
        <h3 class="text-xs font-bold uppercase tracking-wider text-[#64748B] mb-2">Mother's Details</h3>
        ${infoRow("Name", s.mother?.name)}
        ${infoRow("Phone", s.mother?.phone, true)}
        ${infoRow("Occupation", s.mother?.occupation)}
        ${infoRow("Date of Birth", formatDateNice(s.mother?.dob))}
        ${infoRow("Aadhaar Number", s.mother?.aadhaar, true)}
        ${infoRow("PAN Number", s.mother?.pan, true)}
      </div>
      ${(s.guardian?.name || s.guardian?.phone) ? `
        <div class="ios-card p-4">
          <h3 class="text-xs font-bold uppercase tracking-wider text-[#64748B] mb-2">Guardian</h3>
          ${infoRow("Name", s.guardian?.name)}
          ${infoRow("Phone", s.guardian?.phone, true)}
        </div>` : ""}`;
  } else {
    bodyHtml = `
      <div class="ios-card p-4">
        <div class="flex items-center justify-between mb-3">
          <h3 class="text-xs font-bold uppercase tracking-wider text-[#64748B]">Uploaded Documents (${docEntries.length})</h3>
          <button type="button" id="quickUploadDocsBtn" class="px-3 py-1.5 rounded-xl bg-[#0A66FF] text-white text-xs font-bold flex items-center gap-1 hover:bg-[#0052D6] transition">
            <i data-lucide="plus" class="w-3.5 h-3.5"></i> Add / Edit Photos
          </button>
        </div>
        ${docEntries.length ? `
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
            ${docEntries.map(([, doc]) => `
              <div class="rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm">
                <div class="h-32 bg-slate-100 overflow-hidden">
                  <img src="${doc.dataUrl}" alt="${escapeHtml(doc.label)}" class="w-full h-full object-cover cursor-pointer detail-doc-img" data-label="${escapeHtml(doc.label)}" />
                </div>
                <div class="p-2 flex items-center justify-between gap-1">
                  <span class="text-[11px] font-bold text-[#0F172A] truncate">${escapeHtml(doc.label)}</span>
                  <a href="${doc.dataUrl}" download="${escapeHtml((s.fullName + "_" + doc.label).replace(/\s+/g, "_"))}.jpg" class="text-[#0A66FF] p-1 shrink-0" title="Download">
                    <i data-lucide="download" class="w-3.5 h-3.5"></i>
                  </a>
                </div>
              </div>
            `).join("")}
          </div>` : `
          <div class="text-center py-8">
            <div class="w-12 h-12 rounded-2xl bg-[#EEF4FF] text-[#0A66FF] flex items-center justify-center mx-auto mb-2.5">
              <i data-lucide="images" class="w-6 h-6"></i>
            </div>
            <p class="text-sm font-bold text-[#0F172A]">No document photos uploaded yet</p>
            <p class="text-xs text-[#64748B] mt-1 mb-4">Add Aadhaar, PAN, Birth Certificate, Domicile, and Parent IDs.</p>
          </div>`}
      </div>`;
  }

  const container = document.getElementById("detailContent");
  container.innerHTML = `
    <div class="ios-card p-4 bg-gradient-to-br from-white to-[#F5F8FF] flex items-center gap-4">
      ${avatarHtml}
      <div class="min-w-0 flex-1">
        <h2 class="text-xl font-extrabold text-[#0F172A] truncate">${escapeHtml(s.fullName)}</h2>
        <p class="text-xs font-medium text-[#64748B] mt-0.5">Class ${escapeHtml(s.className || "—")}${s.section ? " - " + escapeHtml(s.section) : ""} ${s.rollNo ? "• Roll " + escapeHtml(s.rollNo) : ""}</p>
        <div class="flex flex-wrap gap-1.5 mt-2.5">
          ${s.bloodGroup ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-[#E11D48]">${escapeHtml(s.bloodGroup)}</span>` : ""}
          ${s.admissionNo ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EEF4FF] text-[#0A66FF]">${escapeHtml(s.admissionNo)}</span>` : ""}
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700">${docEntries.length}/${DOC_SLOTS.length} Docs</span>
        </div>
      </div>
    </div>

    <div class="p-1 rounded-2xl bg-slate-200/70 flex gap-1">
      ${segBtn("overview", "Overview")}
      ${segBtn("parents", "Parents")}
      ${segBtn("documents", `Documents (${docEntries.length})`)}
    </div>

    ${bodyHtml}
  `;

  container.querySelectorAll(".detail-tab-btn").forEach(btn => {
    btn.addEventListener("click", () => openStudentDetail(s, btn.dataset.tab));
  });
  container.querySelectorAll(".copy-val-btn").forEach(btn => {
    btn.addEventListener("click", () => copyText(btn.dataset.copy, btn.dataset.label));
  });
  container.querySelectorAll(".detail-doc-img").forEach(img => {
    img.addEventListener("click", () => openLightbox(img.dataset.label, img.src));
  });
  const faceEl = container.querySelector(".detail-face-preview");
  if (faceEl) faceEl.addEventListener("click", () => openLightbox(`${s.fullName} — Face Photo`, s.facePhoto));
  const quickDocsBtn = container.querySelector("#quickUploadDocsBtn");
  if (quickDocsBtn) quickDocsBtn.addEventListener("click", () => openAddEditModal(s, "documents"));

  document.getElementById("detailModal").classList.remove("hidden");
  if (window.lucide) lucide.createIcons({ root: container });
}

function printStudentSheet(s) {
  const printArea = document.getElementById("printArea");
  const docEntries = Object.entries(s.documents || {}).filter(([, v]) => v && v.dataUrl);
  printArea.innerHTML = `
    <div style="font-family: Arial, sans-serif; color: #111;">
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #0A66FF; padding-bottom:12px; margin-bottom:16px;">
        <div>
          <h1 style="margin:0; font-size:22px;">${escapeHtml(s.fullName)}</h1>
          <p style="margin:4px 0 0; font-size:13px; color:#555;">Class ${escapeHtml(s.className)} ${escapeHtml(s.section)} | Roll No: ${escapeHtml(s.rollNo || "—")} | Adm No: ${escapeHtml(s.admissionNo || "—")}</p>
        </div>
        ${s.facePhoto ? `<img src="${s.facePhoto}" style="width:76px; height:76px; object-fit:cover; border-radius:10px; border:1px solid #ddd;" />` : ""}
      </div>
      <h3 style="font-size:13px; text-transform:uppercase; color:#0A66FF; margin:12px 0 6px;">Student Details</h3>
      <table style="width:100%; border-collapse:collapse; font-size:12px;">
        <tr><td style="padding:5px; border:1px solid #ddd;"><b>DOB:</b> ${escapeHtml(formatDateNice(s.dob))}</td><td style="padding:5px; border:1px solid #ddd;"><b>Gender:</b> ${escapeHtml(s.gender || "—")}</td><td style="padding:5px; border:1px solid #ddd;"><b>Blood Group:</b> ${escapeHtml(s.bloodGroup || "—")}</td></tr>
        <tr><td style="padding:5px; border:1px solid #ddd;"><b>Aadhaar:</b> ${escapeHtml(s.aadhaar || "—")}</td><td style="padding:5px; border:1px solid #ddd;"><b>PAN:</b> ${escapeHtml(s.pan || "—")}</td><td style="padding:5px; border:1px solid #ddd;"><b>Phone:</b> ${escapeHtml(s.phone || "—")}</td></tr>
        <tr><td style="padding:5px; border:1px solid #ddd;"><b>Birth Cert.:</b> ${escapeHtml(s.birthCertNo || "—")}</td><td style="padding:5px; border:1px solid #ddd;"><b>Domicile:</b> ${escapeHtml(s.domicileNo || "—")}</td><td style="padding:5px; border:1px solid #ddd;"><b>APAAR ID:</b> ${escapeHtml(s.apaarId || "—")}</td></tr>
        <tr><td colspan="3" style="padding:5px; border:1px solid #ddd;"><b>Address:</b> ${escapeHtml([s.address, s.city, s.state, s.pincode].filter(Boolean).join(", ") || "—")}</td></tr>
      </table>
      <h3 style="font-size:13px; text-transform:uppercase; color:#0A66FF; margin:14px 0 6px;">Parents Details</h3>
      <table style="width:100%; border-collapse:collapse; font-size:12px;">
        <tr><td style="padding:5px; border:1px solid #ddd;"><b>Father:</b> ${escapeHtml(s.father?.name || "—")}</td><td style="padding:5px; border:1px solid #ddd;"><b>Phone:</b> ${escapeHtml(s.father?.phone || "—")}</td><td style="padding:5px; border:1px solid #ddd;"><b>Aadhaar:</b> ${escapeHtml(s.father?.aadhaar || "—")} | <b>PAN:</b> ${escapeHtml(s.father?.pan || "—")}</td></tr>
        <tr><td style="padding:5px; border:1px solid #ddd;"><b>Mother:</b> ${escapeHtml(s.mother?.name || "—")}</td><td style="padding:5px; border:1px solid #ddd;"><b>Phone:</b> ${escapeHtml(s.mother?.phone || "—")}</td><td style="padding:5px; border:1px solid #ddd;"><b>Aadhaar:</b> ${escapeHtml(s.mother?.aadhaar || "—")} | <b>PAN:</b> ${escapeHtml(s.mother?.pan || "—")}</td></tr>
      </table>
      ${docEntries.length ? `
        <h3 style="font-size:13px; text-transform:uppercase; color:#0A66FF; margin:16px 0 8px;">Attached Documents</h3>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          ${docEntries.map(([, d]) => `<div style="border:1px solid #ddd; padding:6px; border-radius:6px; break-inside:avoid;"><div style="font-size:11px; font-weight:bold; margin-bottom:4px;">${escapeHtml(d.label)}</div><img src="${d.dataUrl}" style="width:100%; max-height:190px; object-fit:contain;" /></div>`).join("")}
        </div>` : ""}
    </div>`;
  window.print();
}

function openLightbox(title, src) {
  document.getElementById("lightboxTitle").textContent = title || "Document Preview";
  document.getElementById("lightboxImg").src = src;
  document.getElementById("lightboxDownload").href = src;
  document.getElementById("lightboxModal").classList.remove("hidden");
}

// =============================================
// SUPABASE & GITHUB (REAL VERIFICATION + AUTH)
// =============================================
let supabaseVerified = false;

function normalizeSupabaseUrl(raw) {
  let u = (raw || "").trim().replace(/\/+$/, "");
  if (u && !/^https?:\/\//i.test(u)) u = "https://" + u;
  return u;
}

function setDiagMessage(msg, state = "neutral") {
  const box = document.getElementById("cloudDiagBox");
  const msgEl = document.getElementById("diagStatusMsg");
  const timeEl = document.getElementById("diagLastSync");
  if (!box || !msgEl) return;
  msgEl.innerHTML = msg;
  timeEl.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  box.className = "rounded-xl border p-3 text-[11px] space-y-1 " + (
    state === "ok" ? "bg-emerald-50 border-emerald-200 text-emerald-800" :
    state === "err" ? "bg-rose-50 border-rose-200 text-rose-800" :
    state === "warn" ? "bg-amber-50 border-amber-200 text-amber-800" :
    "bg-slate-50 border-slate-200/80 text-slate-600"
  );
}

function initSupabaseFromConfig() {
  const cfg = getCloudConfig();
  supabaseVerified = false;
  if (!window.supabase || typeof window.supabase.createClient !== "function") {
    supabaseClient = null;
    setDiagMessage("Supabase JS library could not load from CDN. Check internet connection or firewall.", "err");
    updateCloudStatusUI();
    return { ok: false, reason: "Supabase library failed to load (check internet)" };
  }
  const cleanUrl = normalizeSupabaseUrl(cfg.url);
  const cleanKey = (cfg.key || "").trim();
  if (!cleanUrl || !cleanKey) {
    supabaseClient = null;
    setDiagMessage("Enter both your Supabase Project URL and Anon Public Key.", "neutral");
    updateCloudStatusUI();
    return { ok: false, reason: "Enter both Project URL & Anon Key" };
  }
  try {
    new URL(cleanUrl);
  } catch (e) {
    supabaseClient = null;
    setDiagMessage("Invalid Project URL format. Example: <b>https://your-project.supabase.co</b>", "err");
    updateCloudStatusUI();
    return { ok: false, reason: "Invalid Supabase Project URL" };
  }
  try {
    supabaseClient = window.supabase.createClient(cleanUrl, cleanKey);
    // Listen for real OAuth session changes (e.g., after GitHub redirect)
    if (supabaseClient.auth && typeof supabaseClient.auth.onAuthStateChange === "function") {
      supabaseClient.auth.onAuthStateChange((_event, session) => {
        const c = getCloudConfig();
        if (session && session.user) {
          const meta = session.user.user_metadata || {};
          c.ghSignedIn = true;
          c.ghUser = meta.user_name || meta.preferred_username || meta.full_name || session.user.email || "GitHub User";
        } else {
          c.ghSignedIn = false;
        }
        saveCloudConfig(c);
        updateCloudStatusUI();
      });
    }
    updateCloudStatusUI();
    return { ok: true };
  } catch (e) {
    supabaseClient = null;
    setDiagMessage("Client init failed: " + escapeHtml(e.message || "Unknown error"), "err");
    updateCloudStatusUI();
    return { ok: false, reason: e.message || "Could not create Supabase client" };
  }
}

async function testSupabaseConnection(showSuccessToast = true) {
  if (!supabaseClient) {
    const res = initSupabaseFromConfig();
    if (!res.ok) {
      showToast(res.reason, "error");
      return false;
    }
  }
  const cfg = getCloudConfig();
  const table = (cfg.table || "students").trim() || "students";
  setDiagMessage("Testing live connection to <b>" + escapeHtml(table) + "</b>...", "neutral");
  try {
    const { error } = await supabaseClient.from(table).select("id").limit(1);
    if (error) {
      supabaseVerified = false;
      let hint = escapeHtml(error.message || "Query failed");
      if (/relation .* does not exist|PGRST205/i.test(error.message || error.code || "")) {
        hint += "<br><b>Fix:</b> Tap <b>Copy SQL Schema</b> above and run it in your Supabase SQL Editor.";
      } else if (/JWT|API key|401/i.test(error.message || "")) {
        hint += "<br><b>Fix:</b> Double-check your <b>Anon Public Key</b> (Settings → API in Supabase).";
      } else if (/permission denied|row-level security|42501/i.test(error.message || "")) {
        hint += "<br><b>Fix:</b> Add the RLS policy from the SQL Schema in Supabase.";
      }
      setDiagMessage("Connection error: " + hint, "err");
      updateCloudStatusUI();
      showToast("Supabase error: " + (error.message || "Check diagnostics"), "error");
      return false;
    }
    supabaseVerified = true;
    // Also check active GitHub/OAuth session
    try {
      const { data: sessionData } = await supabaseClient.auth.getSession();
      if (sessionData && sessionData.session && sessionData.session.user) {
        const meta = sessionData.session.user.user_metadata || {};
        cfg.ghSignedIn = true;
        cfg.ghUser = meta.user_name || meta.preferred_username || meta.full_name || sessionData.session.user.email || cfg.ghUser || "GitHub User";
        saveCloudConfig(cfg);
      }
    } catch (e) {}
    setDiagMessage("Live connection verified! Table <b>" + escapeHtml(table) + "</b> is reachable and ready for sync.", "ok");
    updateCloudStatusUI();
    if (showSuccessToast) showToast("Supabase connected & verified!", "success");
    return true;
  } catch (e) {
    supabaseVerified = false;
    setDiagMessage("Network error: " + escapeHtml(e.message || "Could not reach Supabase") + "<br>Make sure your URL starts with <b>https://</b> and internet is active.", "err");
    updateCloudStatusUI();
    showToast("Could not reach Supabase server", "error");
    return false;
  }
}

function updateCloudStatusUI() {
  const cfg = getCloudConfig();
  const dot = document.getElementById("cloudStatusDot");
  const text = document.getElementById("cloudStatusText");
  const supaBadge = document.getElementById("supaBadge");
  const ghBadge = document.getElementById("githubBadge");

  if (supabaseClient && supabaseVerified) {
    dot.className = "w-2 h-2 rounded-full bg-emerald-500";
    text.textContent = cfg.ghSignedIn ? `Supabase + GitHub (${cfg.ghUser || "User"})` : "Supabase Connected";
    supaBadge.className = "px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700";
    supaBadge.textContent = "Verified";
  } else if (supabaseClient) {
    dot.className = "w-2 h-2 rounded-full bg-amber-400";
    text.textContent = "Supabase (Unverified)";
    supaBadge.className = "px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700";
    supaBadge.textContent = "Unverified";
  } else {
    dot.className = "w-2 h-2 rounded-full bg-[#10B981]";
    text.textContent = "Local Encrypted Vault";
    supaBadge.className = "px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600";
    supaBadge.textContent = "Not Connected";
  }

  if (cfg.ghSignedIn) {
    ghBadge.className = "px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700";
    ghBadge.textContent = cfg.ghUser ? `@${cfg.ghUser}` : "Signed In";
  } else {
    ghBadge.className = "px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600";
    ghBadge.textContent = "Signed Out";
  }
}

function extractSupabaseProjectRef(url) {
  try {
    const host = new URL(normalizeSupabaseUrl(url)).hostname;
    const m = host.match(/^([a-z0-9-]+)\.supabase\.(?:co|in|red)$/i);
    return m ? m[1] : "";
  } catch (e) { return ""; }
}

function studentToSupabaseRow(stu) {
  return {
    id: stu.id,
    full_name: stu.fullName || "",
    class_name: stu.className || "",
    section: stu.section || "",
    roll_no: stu.rollNo || "",
    dob: stu.dob || "",
    gender: stu.gender || "",
    blood_group: stu.bloodGroup || "",
    admission_no: stu.admissionNo || "",
    admission_date: stu.admissionDate || "",
    phone: stu.phone || "",
    email: stu.email || "",
    aadhaar: stu.aadhaar || "",
    pan: stu.pan || "",
    birth_cert_no: stu.birthCertNo || "",
    domicile_no: stu.domicileNo || "",
    apaar_id: stu.apaarId || "",
    address: stu.address || "",
    city: stu.city || "",
    state: stu.state || "",
    pincode: stu.pincode || "",
    prev_school: stu.prevSchool || "",
    father_name: stu.father?.name || "",
    father_phone: stu.father?.phone || "",
    father_occupation: stu.father?.occupation || "",
    father_dob: stu.father?.dob || "",
    father_aadhaar: stu.father?.aadhaar || "",
    father_pan: stu.father?.pan || "",
    mother_name: stu.mother?.name || "",
    mother_phone: stu.mother?.phone || "",
    mother_occupation: stu.mother?.occupation || "",
    mother_dob: stu.mother?.dob || "",
    mother_aadhaar: stu.mother?.aadhaar || "",
    mother_pan: stu.mother?.pan || "",
    guardian_name: stu.guardian?.name || "",
    guardian_phone: stu.guardian?.phone || "",
    documents_count: countDocs(stu),
    face_photo: stu.facePhoto || "",
    documents: stu.documents || {},
    notes: stu.notes || "",
    // Keep metadata only in payload to avoid duplicating large base64 photos twice in Supabase
    payload: { ...stu, facePhoto: "", documents: {} },
    updated_at: stu.updatedAt || new Date().toISOString()
  };
}

async function autoCreateSupabaseTables(showToasts = true) {
  const cfg = getCloudConfig();
  const table = sanitizeTableName(cfg.table || "students");
  const sql = buildSupabaseSqlSchema(table);
  const projectRef = extractSupabaseProjectRef(cfg.url);
  const pat = (cfg.pat || "").trim();

  // Method 1: If Personal Access Token (sbp_...) is provided, auto-execute DDL via Supabase Management API
  if (pat && projectRef) {
    setDiagMessage("Auto-creating table <b>" + escapeHtml(table) + "</b> &amp; all columns in Supabase...", "neutral");
    try {
      const resp = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/database/query`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${pat}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ query: sql })
      });
      if (!resp.ok) {
        const errTxt = await resp.text().catch(() => "");
        throw new Error(`HTTP ${resp.status}: ${errTxt.slice(0, 180) || "Check Access Token permissions"}`);
      }
      setDiagMessage("Table <b>" + escapeHtml(table) + "</b> and all 40+ columns auto-created successfully!", "ok");
      if (showToasts) showToast(`Table '${table}' & columns created!`, "success");
      return true;
    } catch (e) {
      setDiagMessage("Auto-create via token failed: " + escapeHtml(e.message || "CORS or invalid token") + "<br>Fallback: Tap <b>Copy SQL Schema</b> → <b>Open SQL Editor</b> and click Run.", "warn");
      if (showToasts) showToast("Auto-create blocked — use Open SQL Editor", "error");
      return false;
    }
  }

  // Method 2: Try optional RPC helper if user installed setup_student_vault()
  if (supabaseClient && typeof supabaseClient.rpc === "function") {
    try {
      const { error } = await supabaseClient.rpc("setup_student_vault");
      if (!error) {
        setDiagMessage("Table <b>" + escapeHtml(table) + "</b> verified via Supabase RPC!", "ok");
        if (showToasts) showToast("Tables verified via RPC!", "success");
        return true;
      }
    } catch (e) {}
  }

  // Method 3: Copy SQL automatically & guide to 1-click SQL Editor
  copyText(sql, "Full SQL Schema");
  setDiagMessage("Full SQL schema with all columns copied! Paste it into <b>Supabase SQL Editor</b> and click <b>Run</b> (or enter an optional <b>sbp_...</b> Access Token above to auto-run).", "warn");
  if (showToasts) showToast("SQL copied — paste in Supabase SQL Editor", "info");
  return false;
}

function ensureSupabaseClientFromInputs() {
  const urlEl = document.getElementById("supaUrlInput");
  const keyEl = document.getElementById("supaKeyInput");
  const tblEl = document.getElementById("supaTableInput");
  const patEl = document.getElementById("supaPatInput");
  const cfg = getCloudConfig();
  let changed = false;
  if (urlEl) {
    const nu = urlEl.value.trim() ? normalizeSupabaseUrl(urlEl.value) : "";
    if (nu !== (cfg.url || "")) { cfg.url = nu; changed = true; }
  }
  if (keyEl) {
    const nk = keyEl.value.trim();
    if (nk !== (cfg.key || "")) { cfg.key = nk; changed = true; }
  }
  if (tblEl && tblEl.value.trim()) {
    const nt = sanitizeTableName(tblEl.value);
    if (nt !== cfg.table) { cfg.table = nt; changed = true; }
  }
  if (patEl && patEl.value.trim() !== (cfg.pat || "")) {
    cfg.pat = patEl.value.trim(); changed = true;
  }
  if (changed || !supabaseClient) {
    saveCloudConfig(cfg);
    initSupabaseFromConfig();
  }
  return supabaseClient;
}

function studentToCompactRow(stu) {
  return {
    id: stu.id,
    full_name: stu.fullName || "",
    class_name: stu.className || "",
    payload: stu,
    updated_at: stu.updatedAt || new Date().toISOString()
  };
}

function supabaseRowToStudent(row) {
  const base = (row && row.payload && typeof row.payload === "object") ? JSON.parse(JSON.stringify(row.payload)) : {};
  const id = base.id || row.id;
  if (!id) return null;
  return {
    ...base,
    id,
    fullName: base.fullName || row.full_name || "Unnamed Student",
    className: base.className || row.class_name || "",
    section: base.section || row.section || "",
    rollNo: base.rollNo || row.roll_no || "",
    dob: base.dob || row.dob || "",
    gender: base.gender || row.gender || "",
    bloodGroup: base.bloodGroup || row.blood_group || "",
    admissionNo: base.admissionNo || row.admission_no || "",
    admissionDate: base.admissionDate || row.admission_date || "",
    phone: base.phone || row.phone || "",
    email: base.email || row.email || "",
    aadhaar: base.aadhaar || row.aadhaar || "",
    pan: base.pan || row.pan || "",
    birthCertNo: base.birthCertNo || row.birth_cert_no || "",
    domicileNo: base.domicileNo || row.domicile_no || "",
    apaarId: base.apaarId || row.apaar_id || "",
    address: base.address || row.address || "",
    city: base.city || row.city || "",
    state: base.state || row.state || "",
    pincode: base.pincode || row.pincode || "",
    prevSchool: base.prevSchool || row.prev_school || "",
    notes: base.notes || row.notes || "",
    facePhoto: base.facePhoto || row.face_photo || "",
    documents: (base.documents && Object.keys(base.documents).length > 0) ? base.documents : (row.documents || {}),
    father: {
      name: base.father?.name || row.father_name || "",
      phone: base.father?.phone || row.father_phone || "",
      occupation: base.father?.occupation || row.father_occupation || "",
      dob: base.father?.dob || row.father_dob || "",
      aadhaar: base.father?.aadhaar || row.father_aadhaar || "",
      pan: base.father?.pan || row.father_pan || ""
    },
    mother: {
      name: base.mother?.name || row.mother_name || "",
      phone: base.mother?.phone || row.mother_phone || "",
      occupation: base.mother?.occupation || row.mother_occupation || "",
      dob: base.mother?.dob || row.mother_dob || "",
      aadhaar: base.mother?.aadhaar || row.mother_aadhaar || "",
      pan: base.mother?.pan || row.mother_pan || ""
    },
    guardian: {
      name: base.guardian?.name || row.guardian_name || "",
      phone: base.guardian?.phone || row.guardian_phone || ""
    },
    updatedAt: base.updatedAt || row.updated_at || new Date().toISOString()
  };
}

function isSchemaColumnError(err) {
  const msg = ((err && err.message) || "") + " " + ((err && err.code) || "");
  return /PGRST204|schema cache|column .* does not exist|Could not find the .* column/i.test(msg);
}

async function upsertStudentRowWithFallback(table, stu) {
  // Try full structured columns first (avoid duplicating huge base64 inside payload by slimming only when needed)
  const fullRow = studentToSupabaseRow(stu);
  let res = await supabaseClient.from(table).upsert(fullRow, { onConflict: "id" });
  if (!res.error) return { ok: true, mode: "full" };

  // Fallback to compact 5-column schema if table was created with the older SQL
  if (isSchemaColumnError(res.error)) {
    const compactRow = studentToCompactRow(stu);
    res = await supabaseClient.from(table).upsert(compactRow, { onConflict: "id" });
    if (!res.error) return { ok: true, mode: "compact" };
  }
  return { ok: false, error: res.error };
}

async function syncSingleStudentToSupabase(stu) {
  const client = ensureSupabaseClientFromInputs();
  if (!client) return;
  const cfg = getCloudConfig();
  const table = sanitizeTableName(cfg.table || "students");
  try {
    const result = await upsertStudentRowWithFallback(table, stu);
    if (!result.ok) showToast("Cloud sync warning: " + (result.error?.message || "Failed"), "error");
  } catch (e) { showToast("Saved locally (cloud offline)", "info"); }
}

async function deleteStudentFromSupabase(id) {
  const client = ensureSupabaseClientFromInputs();
  if (!client) return;
  const cfg = getCloudConfig();
  const table = sanitizeTableName(cfg.table || "students");
  try {
    const { error } = await client.from(table).delete().eq("id", id);
    if (error) showToast("Cloud delete warning: " + error.message, "error");
  } catch (e) {}
}

async function pushAllToSupabase() {
  const client = ensureSupabaseClientFromInputs();
  if (!client) { showToast("Enter Supabase URL & Anon Key first", "error"); return; }
  const cfg = getCloudConfig();
  const table = sanitizeTableName(cfg.table || "students");
  const btn = document.getElementById("pushSupaBtn");
  const origHtml = btn ? btn.innerHTML : "";
  if (btn) { btn.disabled = true; btn.innerHTML = "Pushing..."; }

  try {
    if (students.length === 0) {
      setDiagMessage("No local students to push.", "warn");
      showToast("No local students to push", "info");
      return;
    }
    let pushed = 0;
    let usedCompact = false;
    let lastErr = null;

    // Push one-by-one so large base64 photos never exceed a single batch body limit
    for (let i = 0; i < students.length; i++) {
      setDiagMessage(`Pushing student <b>${i + 1} / ${students.length}</b> (${escapeHtml(students[i].fullName)})...`, "neutral");
      const result = await upsertStudentRowWithFallback(table, students[i]);
      if (result.ok) {
        pushed++;
        if (result.mode === "compact") usedCompact = true;
      } else {
        lastErr = result.error;
        break;
      }
    }

    if (lastErr) throw lastErr;
    supabaseVerified = true;
    updateCloudStatusUI();
    if (usedCompact) {
      setDiagMessage(`Pushed <b>${pushed}</b> student(s) using core columns! Tip: Run the updated <b>Copy SQL Schema</b> once in Supabase SQL Editor to split all 40+ columns.`, "ok");
    } else {
      setDiagMessage(`Pushed <b>${pushed}</b> student(s) with all columns &amp; photos to table <b>${escapeHtml(table)}</b>.`, "ok");
    }
    showToast(`Pushed ${pushed} student(s) to Supabase!`, "success");
  } catch (e) {
    let msg = escapeHtml(e?.message || "Check table & URL");
    if (/relation .* does not exist|PGRST205/i.test(e?.message || e?.code || "")) {
      msg += "<br><b>Fix:</b> Tap <b>Copy SQL Schema</b> → <b>Open SQL Editor</b> and click Run.";
    } else if (/permission denied|row-level security|42501/i.test(e?.message || "")) {
      msg += "<br><b>Fix:</b> Enable the RLS policy from the SQL Schema in Supabase.";
    } else if (/413|payload too large/i.test(e?.message || "")) {
      msg += "<br><b>Fix:</b> One student has very large document photos. Try replacing them with smaller images.";
    }
    setDiagMessage("Push failed: " + msg, "err");
    showToast("Push failed: " + (e?.message || "Check diagnostics"), "error");
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = origHtml; if (window.lucide) lucide.createIcons({ root: btn }); }
  }
}

async function pullAllFromSupabase() {
  const client = ensureSupabaseClientFromInputs();
  if (!client) { showToast("Enter Supabase URL & Anon Key first", "error"); return; }
  const cfg = getCloudConfig();
  const table = sanitizeTableName(cfg.table || "students");
  const btn = document.getElementById("pullSupaBtn");
  const origHtml = btn ? btn.innerHTML : "";
  if (btn) { btn.disabled = true; btn.innerHTML = "Pulling..."; }

  try {
    setDiagMessage(`Pulling records from <b>${escapeHtml(table)}</b>...`, "neutral");
    const { data, error } = await client.from(table).select("*");
    if (error) throw error;
    supabaseVerified = true;
    if (!data || data.length === 0) {
      setDiagMessage("Connected! Table <b>" + escapeHtml(table) + "</b> currently has 0 rows.", "warn");
      showToast("No records found on Supabase", "info");
      updateCloudStatusUI();
      return;
    }
    let count = 0;
    for (const row of data) {
      const stu = supabaseRowToStudent(row);
      if (stu) {
        const idx = students.findIndex(s => s.id === stu.id);
        if (idx >= 0) students[idx] = stu;
        else students.push(stu);
        await persistStudent(stu);
        count++;
      }
    }
    renderAll();
    setDiagMessage(`Pulled <b>${count}</b> student(s) from table <b>${escapeHtml(table)}</b>.`, "ok");
    showToast(`Pulled ${count} student(s) from Supabase!`, "success");
  } catch (e) {
    let msg = escapeHtml(e?.message || "Check connection");
    if (/relation .* does not exist|PGRST205/i.test(e?.message || e?.code || "")) {
      msg += "<br><b>Fix:</b> Tap <b>Copy SQL Schema</b> → <b>Open SQL Editor</b> and click Run.";
    }
    setDiagMessage("Pull failed: " + msg, "err");
    showToast("Pull failed: " + (e?.message || "Check diagnostics"), "error");
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = origHtml; if (window.lucide) lucide.createIcons({ root: btn }); }
  }
}

// =============================================
// EVENT BINDINGS
// =============================================
function bindEvents() {
  // PIN Keypad
  document.querySelectorAll("[data-key]").forEach(btn => btn.addEventListener("click", () => handlePinDigit(btn.dataset.key)));
  document.getElementById("pinBackspaceBtn").addEventListener("click", () => {
    if (pinBuffer.length > 0) { pinBuffer = pinBuffer.slice(0, -1); updatePinDots(); }
  });
  document.getElementById("pinCancelBtn").addEventListener("click", () => {
    if (pinMode === "setup_confirm") showPinScreen("setup");
    else if (pinMode === "unlock_student" || pinMode.startsWith("change_")) {
      pendingStudentUnlockId = null;
      document.getElementById("pinOverlay").classList.add("hidden");
    } else { pinBuffer = ""; updatePinDots(); }
  });
  window.addEventListener("keydown", (e) => {
    if (document.getElementById("pinOverlay").classList.contains("hidden")) return;
    if (e.key >= "0" && e.key <= "9") handlePinDigit(e.key);
    else if (e.key === "Backspace") { pinBuffer = pinBuffer.slice(0, -1); updatePinDots(); }
    else if (e.key === "Escape" && (pinMode === "unlock_student" || pinMode.startsWith("change_"))) {
      pendingStudentUnlockId = null;
      document.getElementById("pinOverlay").classList.add("hidden");
    }
  });

  // Search
  const searchInput = document.getElementById("searchInput");
  const clearSearchBtn = document.getElementById("clearSearchBtn");
  searchInput.addEventListener("input", () => {
    searchQuery = searchInput.value;
    clearSearchBtn.classList.toggle("hidden", !searchQuery);
    renderStudentList();
  });
  clearSearchBtn.addEventListener("click", () => {
    searchInput.value = ""; searchQuery = "";
    clearSearchBtn.classList.add("hidden");
    renderStudentList(); searchInput.focus();
  });

  // Main Actions
  document.getElementById("addStudentBtn").addEventListener("click", () => openAddEditModal(null, "basic"));
  document.getElementById("lockAppBtn").addEventListener("click", () => {
    stopCameraStream();
    clearSession();
    ["mainApp", "detailModal", "studentFormModal", "settingsModal", "accountsModal", "trashModal", "monthlyReportModal", "sideDrawerOverlay", "renameClassModal", "quickAttendanceModal", "cameraModal", "lightboxModal", "confirmModal"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.add("hidden");
    });
    showPinScreen("unlock_app");
  });
  document.getElementById("quickSyncBtn").addEventListener("click", () => {
    if (supabaseClient) pushAllToSupabase();
    else document.getElementById("openSettingsBtn").click();
  });

  // Form Modal Controls
  document.getElementById("closeFormBtn").addEventListener("click", () => document.getElementById("studentFormModal").classList.add("hidden"));
  document.getElementById("saveStudentTopBtn").addEventListener("click", () => handleSaveStudent());
  document.getElementById("saveStudentBottomBtn").addEventListener("click", () => handleSaveStudent());
  document.getElementById("studentForm").addEventListener("submit", handleSaveStudent);
  document.querySelectorAll(".form-tab").forEach(btn => btn.addEventListener("click", () => switchFormTab(btn.dataset.tab)));
  document.getElementById("formPrevBtn").addEventListener("click", () => {
    const i = TAB_ORDER.indexOf(currentFormTab);
    if (i > 0) switchFormTab(TAB_ORDER[i - 1]);
  });
  document.getElementById("formNextBtn").addEventListener("click", () => {
    const i = TAB_ORDER.indexOf(currentFormTab);
    if (i < TAB_ORDER.length - 1) switchFormTab(TAB_ORDER[i + 1]);
  });

  // Face Photo Upload + Drag & Drop + Live Camera
  document.getElementById("triggerFaceUploadBtn").addEventListener("click", () => {
    const inp = document.getElementById("faceFileInput");
    inp.value = "";
    inp.click();
  });
  document.getElementById("faceFileInput").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      formFacePhoto = await readImageFileSafe(file, 700, 0.84);
      updateFacePreview();
      showToast("Face photo added!", "success");
    } catch (err) { showToast("Could not load image", "error"); }
  });
  document.getElementById("openLiveCameraBtn").addEventListener("click", () => openCameraModal("face"));
  document.getElementById("removeFaceBtn").addEventListener("click", () => { formFacePhoto = ""; updateFacePreview(); });

  const faceDz = document.getElementById("faceDropzone");
  faceDz.addEventListener("dragover", (e) => { e.preventDefault(); faceDz.classList.add("dropzone-active"); });
  faceDz.addEventListener("dragleave", () => faceDz.classList.remove("dropzone-active"));
  faceDz.addEventListener("drop", async (e) => {
    e.preventDefault();
    faceDz.classList.remove("dropzone-active");
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    try {
      formFacePhoto = await readImageFileSafe(file, 700, 0.84);
      updateFacePreview();
      showToast("Face photo added!", "success");
    } catch (err) { showToast("Could not load dropped image", "error"); }
  });

  // Shared Document File Input
  document.getElementById("sharedDocFileInput").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file || !activeDocTarget) return;
    try {
      const dataUrl = await readImageFileSafe(file, 1400, 0.8);
      formDocs[activeDocTarget.key] = { label: activeDocTarget.label, dataUrl };
      renderDocSlots();
      showToast(`${activeDocTarget.label} attached!`, "success");
    } catch (err) { showToast("Could not load document photo", "error"); }
  });

  // Custom Document Slot
  document.getElementById("addCustomDocBtn").addEventListener("click", () => {
    const input = document.getElementById("customDocNameInput");
    const label = input.value.trim();
    if (!label) { showToast("Enter a document name first", "error"); return; }
    formDocs["custom_" + Date.now()] = { label, dataUrl: "" };
    input.value = "";
    renderDocSlots();
  });

  // Camera Modal Controls
  document.getElementById("closeCameraBtn").addEventListener("click", closeCameraModal);
  document.getElementById("snapPhotoBtn").addEventListener("click", snapFromCamera);
  document.getElementById("switchCameraBtn").addEventListener("click", async () => {
    cameraFacing = cameraFacing === "user" ? "environment" : "user";
    await startCameraStream();
  });
  document.getElementById("cameraFallbackUploadBtn").addEventListener("click", () => {
    closeCameraModal();
    if (cameraTargetMode === "face") document.getElementById("triggerFaceUploadBtn").click();
    else {
      const inp = document.getElementById("sharedDocFileInput");
      inp.value = "";
      inp.click();
    }
  });

  // Detail Modal Controls
  document.getElementById("closeDetailBtn").addEventListener("click", () => document.getElementById("detailModal").classList.add("hidden"));
  document.getElementById("editStudentBtn").addEventListener("click", () => {
    const stu = students.find(s => s.id === selectedStudentId);
    if (stu) openAddEditModal(stu, activeDetailTab === "documents" ? "documents" : activeDetailTab === "parents" ? "parents" : "basic");
  });
  document.getElementById("printStudentBtn").addEventListener("click", () => {
    const stu = students.find(s => s.id === selectedStudentId);
    if (stu) printStudentSheet(stu);
  });
  document.getElementById("deleteStudentBtn").addEventListener("click", () => {
    const stu = students.find(s => s.id === selectedStudentId);
    if (!stu) return;
    openConfirm("Move Student to Trash?", `${stu.fullName} will be moved to Trash Box (auto-deletes after 2 days). You can restore anytime within 2 days.`, "Move to Trash", async () => {
      moveToTrash("student", stu.fullName, `Class ${stu.className || "—"}${stu.section ? "-" + stu.section : ""}${stu.rollNo ? " • Roll " + stu.rollNo : ""}`, stu);
      students = students.filter(s => s.id !== stu.id);
      await removeStudentRecord(stu.id);
      if (supabaseClient) await deleteStudentFromSupabase(stu.id);
      document.getElementById("detailModal").classList.add("hidden");
      renderAll();
      showToast("Moved to Trash Box (2-day recovery)", "info");
    });
  });

  // Trash Box Controls (Principal Only)
  document.getElementById("openTrashBtn").addEventListener("click", openTrashModal);
  document.getElementById("closeTrashBtn").addEventListener("click", () => document.getElementById("trashModal").classList.add("hidden"));
  document.getElementById("emptyTrashBtn").addEventListener("click", () => {
    const list = purgeExpiredTrash();
    if (list.length === 0) { showToast("Trash Box is already empty", "info"); return; }
    openConfirm("Empty Trash Box?", `Permanently delete all ${list.length} item(s) in Trash? This cannot be undone.`, "Delete All", () => {
      saveTrash([]);
      renderTrashList();
      showToast("Trash Box emptied", "info");
    });
  });
  document.getElementById("deleteClassBtn").addEventListener("click", () => {
    if (!isPrincipal() || activeClassFilter === "ALL") return;
    const targetClass = activeClassFilter;
    const group = students.filter(s => (s.className || "").trim() === targetClass);
    if (group.length === 0) return;
    openConfirm(`Delete Class ${targetClass}?`, `Move all ${group.length} student(s) of Class ${targetClass} to Trash Box (auto-deletes after 2 days)?`, "Move to Trash", async () => {
      moveToTrash("class_group", `Class ${targetClass}`, `${group.length} student(s) moved together`, group);
      const idsToRemove = new Set(group.map(s => s.id));
      students = students.filter(s => !idsToRemove.has(s.id));
      for (const stu of group) await removeStudentRecord(stu.id);
      activeClassFilter = "ALL";
      renderAll();
      showToast(`Class ${targetClass} moved to Trash Box (2-day recovery)`, "info");
    });
  });

  // Right-to-Left Slide Drawer Controls
  document.getElementById("openSideDrawerBtn").addEventListener("click", openSideDrawer);
  document.getElementById("closeSideDrawerBtn").addEventListener("click", closeSideDrawer);
  document.getElementById("sideDrawerOverlay").addEventListener("click", (e) => {
    if (e.target.id === "sideDrawerOverlay") closeSideDrawer();
  });
  document.querySelectorAll(".drawer-cmd-btn").forEach(btn => {
    btn.addEventListener("click", () => handleDrawerAction(btn.dataset.drawerAction));
  });

  // Rename Class Controls (Principal Only)
  document.getElementById("renameClassBtn").addEventListener("click", () => openRenameClassModal(activeClassFilter));
  document.getElementById("closeRenameClassBtn").addEventListener("click", closeRenameClassModal);
  document.getElementById("cancelRenameClassBtn").addEventListener("click", closeRenameClassModal);
  document.getElementById("renameClassForm").addEventListener("submit", handleRenameClassSubmit);

  // Settings Modal
  document.getElementById("openSettingsBtn").addEventListener("click", () => {
    const cfg = getCloudConfig();
    document.getElementById("supaUrlInput").value = cfg.url || "";
    document.getElementById("supaKeyInput").value = cfg.key || "";
    document.getElementById("supaTableInput").value = cfg.table || "students";
    document.getElementById("supaPatInput").value = cfg.pat || "";
    document.getElementById("ghUserInput").value = cfg.ghUser || "";
    updateCloudStatusUI();
    document.getElementById("settingsModal").classList.remove("hidden");
  });
  document.getElementById("closeSettingsBtn").addEventListener("click", () => document.getElementById("settingsModal").classList.add("hidden"));
  document.getElementById("saveSupaBtn").addEventListener("click", async () => {
    const cfg = getCloudConfig();
    cfg.url = normalizeSupabaseUrl(document.getElementById("supaUrlInput").value);
    cfg.key = document.getElementById("supaKeyInput").value.trim();
    cfg.table = sanitizeTableName(document.getElementById("supaTableInput").value || "students");
    cfg.pat = document.getElementById("supaPatInput").value.trim();
    document.getElementById("supaUrlInput").value = cfg.url;
    document.getElementById("supaTableInput").value = cfg.table;
    saveCloudConfig(cfg);
    const initRes = initSupabaseFromConfig();
    if (!initRes.ok) {
      showToast(initRes.reason, "error");
      return;
    }
    if (cfg.pat) {
      await autoCreateSupabaseTables(false);
    }
    await testSupabaseConnection(true);
  });
  document.getElementById("autoCreateTablesBtn").addEventListener("click", async () => {
    const cfg = getCloudConfig();
    cfg.url = normalizeSupabaseUrl(document.getElementById("supaUrlInput").value);
    cfg.key = document.getElementById("supaKeyInput").value.trim();
    cfg.table = sanitizeTableName(document.getElementById("supaTableInput").value || "students");
    cfg.pat = document.getElementById("supaPatInput").value.trim();
    saveCloudConfig(cfg);
    initSupabaseFromConfig();
    const ok = await autoCreateSupabaseTables(true);
    if (ok) await testSupabaseConnection(false);
  });
  document.getElementById("copySqlBtn").addEventListener("click", () => {
    const t = sanitizeTableName(document.getElementById("supaTableInput").value || "students");
    copyText(buildSupabaseSqlSchema(t), "SQL Schema");
  });
  document.getElementById("openSqlEditorBtn").addEventListener("click", () => {
    const rawUrl = document.getElementById("supaUrlInput").value || getCloudConfig().url;
    const ref = extractSupabaseProjectRef(rawUrl);
    const t = sanitizeTableName(document.getElementById("supaTableInput").value || "students");
    copyText(buildSupabaseSqlSchema(t), "SQL Schema");
    const target = ref ? `https://supabase.com/dashboard/project/${ref}/sql/new` : "https://supabase.com/dashboard";
    window.open(target, "_blank", "noopener,noreferrer");
  });
  document.getElementById("pushSupaBtn").addEventListener("click", pushAllToSupabase);
  document.getElementById("pullSupaBtn").addEventListener("click", pullAllFromSupabase);

  document.getElementById("githubOAuthBtn").addEventListener("click", async () => {
    if (!supabaseClient || !supabaseClient.auth || !supabaseClient.auth.signInWithOAuth) {
      showToast("Connect & verify Supabase URL & Key first", "info");
      return;
    }
    const isHttp = location.protocol === "http:" || location.protocol === "https:";
    if (!isHttp) {
      setDiagMessage("GitHub OAuth cannot redirect back to a local <b>file://</b> page. Host <b>student_vault_secure_document_manager.html</b> on GitHub Pages, Netlify, or <b>http://localhost</b> and add that URL in Supabase → Authentication → URL Configuration.", "warn");
      showToast("Host on https:// or localhost for GitHub OAuth", "error");
      return;
    }
    const cfg = getCloudConfig();
    const ghUser = document.getElementById("ghUserInput").value.trim();
    if (ghUser) { cfg.ghUser = ghUser; saveCloudConfig(cfg); }
    try {
      const redirectTo = location.origin + location.pathname;
      const { error } = await supabaseClient.auth.signInWithOAuth({
        provider: "github",
        options: { redirectTo }
      });
      if (error) throw error;
      showToast("Redirecting to GitHub login...", "success");
    } catch (e) {
      setDiagMessage("GitHub Login error: " + escapeHtml(e.message || "Enable GitHub Provider in Supabase Dashboard → Authentication → Providers."), "err");
      showToast(e.message || "Enable GitHub provider in Supabase first", "error");
    }
  });
  document.getElementById("githubLogoutBtn").addEventListener("click", async () => {
    const cfg = getCloudConfig();
    cfg.ghSignedIn = false;
    saveCloudConfig(cfg);
    if (supabaseClient && supabaseClient.auth) { try { await supabaseClient.auth.signOut(); } catch (e) {} }
    updateCloudStatusUI();
    showToast("Signed out from GitHub", "info");
  });

  document.getElementById("changePinBtn").addEventListener("click", () => {
    document.getElementById("settingsModal").classList.add("hidden");
    showPinScreen("change_verify");
  });
  document.getElementById("resetPinBtn").addEventListener("click", () => {
    document.getElementById("settingsModal").classList.add("hidden");
    document.getElementById("lockAppBtn").click();
  });

  // Backup Export / Import (includes students, accounts, attendance & teacher adjustments)
  document.getElementById("exportBackupBtn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify({
      exportedAt: new Date().toISOString(),
      students,
      accounts,
      attendanceByDate,
      adjustments
    }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `student_vault_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Full backup JSON downloaded", "success");
  });
  document.getElementById("importBackupBtn").addEventListener("click", () => {
    const inp = document.getElementById("importBackupInput");
    inp.value = "";
    inp.click();
  });
  document.getElementById("importBackupInput").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const list = Array.isArray(parsed) ? parsed : (parsed.students || []);
      let imported = 0;
      for (const stu of list) {
        if (stu && stu.id && stu.fullName) {
          const idx = students.findIndex(x => x.id === stu.id);
          if (idx >= 0) students[idx] = stu;
          else students.push(stu);
          await persistStudent(stu);
          imported++;
        }
      }
      if (Array.isArray(parsed.accounts)) {
        for (const acc of parsed.accounts) {
          if (acc && acc.id && acc.role && acc.pinHash) {
            const idx = accounts.findIndex(a => a.id === acc.id);
            if (idx >= 0) accounts[idx] = acc;
            else accounts.push(acc);
            await persistAccount(acc);
          }
        }
      }
      if (parsed.attendanceByDate && typeof parsed.attendanceByDate === "object") {
        for (const [dateKey, dayObj] of Object.entries(parsed.attendanceByDate)) {
          if (dayObj && dayObj.records && typeof dayObj.records === "object") {
            if (!attendanceByDate[dateKey]) attendanceByDate[dateKey] = { id: dateKey, records: {} };
            attendanceByDate[dateKey].records = { ...attendanceByDate[dateKey].records, ...dayObj.records };
            await persistAttendanceDay(dateKey);
          }
        }
      }
      if (Array.isArray(parsed.adjustments)) {
        for (const ad of parsed.adjustments) {
          if (ad && ad.id && ad.date && ad.substituteTeacher) {
            const idx = adjustments.findIndex(x => x.id === ad.id);
            if (idx >= 0) adjustments[idx] = ad;
            else adjustments.push(ad);
            await persistAdjustment(ad);
          }
        }
      }
      renderAll();
      showToast(`Imported ${imported} student(s) & data`, "success");
    } catch (err) { showToast("Invalid backup JSON file", "error"); }
  });

  // Lightbox & Confirm
  document.getElementById("closeLightboxBtn").addEventListener("click", () => document.getElementById("lightboxModal").classList.add("hidden"));
  document.getElementById("confirmCancelBtn").addEventListener("click", () => {
    confirmCallback = null;
    document.getElementById("confirmModal").classList.add("hidden");
  });
  document.getElementById("confirmOkBtn").addEventListener("click", () => {
    document.getElementById("confirmModal").classList.add("hidden");
    if (typeof confirmCallback === "function") confirmCallback();
    confirmCallback = null;
  });

  // Main View Tabs (Students / Attendance)
  document.getElementById("viewTabStudents").addEventListener("click", () => switchMainView("students"));
  document.getElementById("viewTabAttendance").addEventListener("click", () => switchMainView("attendance"));

  // Accounts Management Modal
  document.getElementById("openAccountsBtn").addEventListener("click", openAccountsModal);
  document.getElementById("closeAccountsBtn").addEventListener("click", () => document.getElementById("accountsModal").classList.add("hidden"));
  document.getElementById("accRoleInput").addEventListener("change", updateAccountFormRoleFields);
  document.getElementById("accFormResetBtn").addEventListener("click", resetAccountForm);
  document.getElementById("accountForm").addEventListener("submit", handleSaveAccount);

  // Attendance Controls
  document.getElementById("attDateInput").addEventListener("change", (e) => {
    attSelectedDate = e.target.value || getTodayLocalIso();
    renderAttendanceView();
  });
  document.getElementById("attClassSelect").addEventListener("change", (e) => {
    attSelectedClass = e.target.value;
    attSelectedSection = "ALL";
    renderAttendanceView();
  });
  document.getElementById("attSectionSelect").addEventListener("change", (e) => {
    attSelectedSection = e.target.value;
    renderAttendanceView();
  });
  document.getElementById("markAllPresentBtn").addEventListener("click", () => bulkMarkAttendance("P"));
  document.getElementById("markAllAbsentBtn").addEventListener("click", () => bulkMarkAttendance("A"));
  document.getElementById("saveAttendanceBtn").addEventListener("click", async () => {
    await persistAttendanceDay(attSelectedDate);
    showToast(`Attendance saved for ${formatDateNice(attSelectedDate)}!`, "success");
  });
  document.getElementById("printAttPdfBtn").addEventListener("click", async () => {
    await persistAttendanceDay(attSelectedDate);
    printAttendancePdfReport(attSelectedDate, getAttendanceStudentsList());
  });
  document.getElementById("exportAttCsvBtn").addEventListener("click", exportAttendanceCsv);

  // Principal Date-Range Student Attendance Report Events
  document.getElementById("openMonthlyReportBtn").addEventListener("click", openMonthlyReportModal);
  document.getElementById("closeMonthlyReportBtn").addEventListener("click", closeMonthlyReportModal);
  document.getElementById("mrMonthInput").addEventListener("change", () => {
    syncMrDatesFromMonth();
    renderMonthlyReportTable();
  });
  document.getElementById("mrClassSelect").addEventListener("change", () => {
    populateMrStudentDropdown();
    renderMonthlyReportTable();
  });
  document.getElementById("mrFromDate").addEventListener("change", renderMonthlyReportTable);
  document.getElementById("mrToDate").addEventListener("change", renderMonthlyReportTable);
  document.getElementById("mrStudentSelect").addEventListener("change", renderMonthlyReportTable);
  document.getElementById("mrStudentSearchInput").addEventListener("input", () => {
    populateMrStudentDropdown();
    renderMonthlyReportTable();
  });
  document.getElementById("mrPrintPdfBtn").addEventListener("click", printMonthlyReportPdf);
  document.getElementById("mrExportCsvBtn").addEventListener("click", exportMonthlyReportCsv);
  window.addEventListener("afterprint", () => {
    const pa = document.getElementById("printArea");
    if (pa) pa.classList.remove("print-landscape");
  });
  document.getElementById("reportStudentSearchInput").addEventListener("input", () => {
    populateReportStudentDropdown();
    renderStudentDateRangeReport();
  });
  document.getElementById("reportFromDate").addEventListener("change", renderStudentDateRangeReport);
  document.getElementById("reportToDate").addEventListener("change", renderStudentDateRangeReport);
  document.getElementById("viewStudentReportBtn").addEventListener("click", renderStudentDateRangeReport);
  document.getElementById("reportStudentSelect").addEventListener("change", renderStudentDateRangeReport);
  document.getElementById("reportPrintPdfBtn").addEventListener("click", printStudentRangePdf);
  document.getElementById("reportClassGroupPdfBtn").addEventListener("click", printClassGroupMatrixPdf);
  document.getElementById("reportExportCsvBtn").addEventListener("click", exportStudentRangeCsv);
  document.getElementById("adjustmentForm").addEventListener("submit", handleSaveAdjustment);

  // iOS Quick Attendance (A/P) Modal Events
  document.getElementById("openQuickAttBottomBtn").addEventListener("click", openQuickAttendance);
  document.getElementById("closeQuickAttBtn").addEventListener("click", closeQuickAttendance);
  document.getElementById("qaFinishCloseBtn").addEventListener("click", closeQuickAttendance);
  document.getElementById("qaMarkAbsentBtn").addEventListener("click", () => markQuickAttendance("A"));
  document.getElementById("qaMarkPresentBtn").addEventListener("click", () => markQuickAttendance("P"));
  document.getElementById("qaMarkLeaveBtn").addEventListener("click", () => markQuickAttendance("LV"));
  document.getElementById("qaPrevBtn").addEventListener("click", () => {
    if (qaShowingSummary) { qaShowingSummary = false; qaIndex = Math.max(0, qaStudents.length - 1); }
    else if (qaIndex > 0) qaIndex--;
    renderQuickAttendanceCard();
  });
  document.getElementById("qaNextBtn").addEventListener("click", () => {
    if (qaIndex < qaStudents.length - 1) { qaIndex++; qaShowingSummary = false; }
    else qaShowingSummary = true;
    renderQuickAttendanceCard();
  });
  document.getElementById("qaShowSummaryBtn").addEventListener("click", () => {
    qaShowingSummary = !qaShowingSummary;
    renderQuickAttendanceCard();
  });
  document.getElementById("qaRestartBtn").addEventListener("click", () => {
    qaIndex = 0;
    qaShowingSummary = false;
    renderQuickAttendanceCard();
  });
  document.getElementById("qaPrintPdfTopBtn").addEventListener("click", async () => {
    await persistAttendanceDay(attSelectedDate);
    printAttendancePdfReport(attSelectedDate, qaStudents.length ? qaStudents : getAttendanceStudentsList());
  });
  document.getElementById("qaPrintPdfBigBtn").addEventListener("click", async () => {
    await persistAttendanceDay(attSelectedDate);
    printAttendancePdfReport(attSelectedDate, qaStudents.length ? qaStudents : getAttendanceStudentsList());
  });
}

// =============================================
// iOS QUICK ATTENDANCE (ONE-BY-ONE A / P) + PDF
// =============================================
let qaStudents = [];
let qaIndex = 0;
let qaShowingSummary = false;

function openQuickAttendance() {
  const list = getAttendanceStudentsList();
  if (list.length === 0) {
    showToast("No students found in this class/section", "error");
    return;
  }
  qaStudents = list;
  qaIndex = 0;
  qaShowingSummary = false;

  // Start at the first unmarked student if some are already marked
  const dayRecs = (attendanceByDate[attSelectedDate] && attendanceByDate[attSelectedDate].records) || {};
  const firstUnmarked = qaStudents.findIndex(s => !dayRecs[s.id] || !dayRecs[s.id].status);
  if (firstUnmarked >= 0) qaIndex = firstUnmarked;

  const subtitle = isPrincipal()
    ? (attSelectedClass === "ALL" ? `All Classes • ${formatDateNice(attSelectedDate)}` : `Class ${attSelectedClass}${attSelectedSection !== "ALL" ? "-" + attSelectedSection : ""} • ${formatDateNice(attSelectedDate)}`)
    : `Class ${currentUser.className || "—"}${currentUser.section ? "-" + currentUser.section : ""} • ${formatDateNice(attSelectedDate)}`;
  document.getElementById("qaHeaderSubtitle").textContent = subtitle;
  document.getElementById("quickAttendanceModal").classList.remove("hidden");
  renderQuickAttendanceCard();
}

function closeQuickAttendance() {
  document.getElementById("quickAttendanceModal").classList.add("hidden");
  if (activeMainView === "attendance") renderAttendanceView();
}

function renderQuickAttendanceCard() {
  const total = qaStudents.length;
  const dayRecs = (attendanceByDate[attSelectedDate] && attendanceByDate[attSelectedDate].records) || {};
  let pCount = 0, aCount = 0, lvCount = 0, markedCount = 0;
  qaStudents.forEach(s => {
    const st = dayRecs[s.id]?.status;
    if (st === "P") { pCount++; markedCount++; }
    else if (st === "A") { aCount++; markedCount++; }
    else if (st === "LV") { lvCount++; markedCount++; }
    else if (st === "L") markedCount++;
  });

  const pct = total ? Math.round((markedCount / total) * 100) : 0;
  document.getElementById("qaProgressBar").style.width = `${pct}%`;
  document.getElementById("qaMiniCounts").innerHTML = `<span class="text-emerald-600">P: ${pCount}</span><span class="text-[#E11D48]">A: ${aCount}</span><span class="text-blue-600">LV: ${lvCount}</span>`;

  const cardEl = document.getElementById("qaStudentCard");
  const sumEl = document.getElementById("qaSummaryCard");
  const prevBtn = document.getElementById("qaPrevBtn");
  const nextBtn = document.getElementById("qaNextBtn");
  const sumToggleBtn = document.getElementById("qaShowSummaryBtn");

  if (qaShowingSummary || total === 0) {
    cardEl.classList.add("hidden");
    sumEl.classList.remove("hidden");
    document.getElementById("qaProgressLabel").textContent = `Completed (${markedCount}/${total})`;
    document.getElementById("qaSumTotal").textContent = total;
    document.getElementById("qaSumPresent").textContent = pCount;
    document.getElementById("qaSumAbsent").textContent = aCount;
    const sumLvEl = document.getElementById("qaSumLeave");
    if (sumLvEl) sumLvEl.textContent = lvCount;
    const unmarked = Math.max(0, total - markedCount);
    document.getElementById("qaSummarySubtitle").textContent = unmarked > 0
      ? `${markedCount} of ${total} marked & saved. ${unmarked} unmarked.`
      : `All ${total} student(s) marked & auto-saved!`;
    prevBtn.disabled = total === 0;
    nextBtn.disabled = true;
    sumToggleBtn.textContent = "Back";
  } else {
    sumEl.classList.add("hidden");
    cardEl.classList.remove("hidden");
    const stu = qaStudents[qaIndex];
    document.getElementById("qaProgressLabel").textContent = `Student ${qaIndex + 1} of ${total}`;
    document.getElementById("qaStudentName").textContent = stu.fullName || "Unnamed Student";
    document.getElementById("qaStudentMeta").textContent = `Class ${stu.className || "—"}${stu.section ? "-" + stu.section : ""}${stu.rollNo ? " • Roll " + stu.rollNo : ""}`;

    const avWrap = document.getElementById("qaAvatarWrap");
    if (stu.facePhoto) {
      avWrap.innerHTML = `<img src="${escapeHtml(stu.facePhoto)}" alt="${escapeHtml(stu.fullName)}" class="w-full h-full object-cover" />`;
    } else {
      avWrap.textContent = getInitials(stu.fullName);
    }

    const st = dayRecs[stu.id]?.status || "";
    const badge = document.getElementById("qaCurrentStatusBadge");
    if (st === "P") {
      badge.className = "mt-4 px-4 py-1.5 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-700";
      badge.textContent = "Marked: PRESENT (P)";
    } else if (st === "A") {
      badge.className = "mt-4 px-4 py-1.5 rounded-full text-xs font-extrabold bg-rose-100 text-[#E11D48]";
      badge.textContent = "Marked: ABSENT (A)";
    } else if (st === "L") {
      badge.className = "mt-4 px-4 py-1.5 rounded-full text-xs font-extrabold bg-amber-100 text-amber-700";
      badge.textContent = "Marked: LATE (L)";
    } else if (st === "LV") {
      badge.className = "mt-4 px-4 py-1.5 rounded-full text-xs font-extrabold bg-blue-100 text-blue-700";
      badge.textContent = "Marked: LEAVE (LV)";
    } else {
      badge.className = "mt-4 px-4 py-1.5 rounded-full text-xs font-extrabold bg-slate-100 text-slate-500";
      badge.textContent = "Not Marked Yet";
    }

    prevBtn.disabled = qaIndex === 0;
    nextBtn.disabled = false;
    sumToggleBtn.textContent = "Summary";
  }

  if (window.lucide) lucide.createIcons({ root: document.getElementById("quickAttendanceModal") });
}

async function markQuickAttendance(status) {
  if (qaShowingSummary || !qaStudents[qaIndex]) return;
  const stu = qaStudents[qaIndex];
  if (!attendanceByDate[attSelectedDate]) {
    attendanceByDate[attSelectedDate] = { id: attSelectedDate, records: {} };
  }
  attendanceByDate[attSelectedDate].records[stu.id] = {
    status,
    markedBy: currentUser ? currentUser.id : "acc_principal",
    markedByName: currentUser ? currentUser.name : "Principal",
    markedAt: new Date().toISOString()
  };
  await persistAttendanceDay(attSelectedDate);
  if (navigator.vibrate) { try { navigator.vibrate(18); } catch (e) {} }
  const label = status === "P" ? "Present" : status === "A" ? "Absent" : "Leave";
  showToast(`${stu.fullName}: ${label} (${formatMarkedTime(attendanceByDate[attSelectedDate].records[stu.id].markedAt)})`, status === "P" ? "success" : "info");

  if (qaIndex < qaStudents.length - 1) {
    qaIndex++;
  } else {
    qaShowingSummary = true;
  }
  renderQuickAttendanceCard();
}

function printAttendancePdfReport(dateKey, list) {
  if (!list || list.length === 0) {
    showToast("No students to print", "error");
    return;
  }
  const recs = (attendanceByDate[dateKey] && attendanceByDate[dateKey].records) || {};
  const presentList = [];
  const absentList = [];
  const otherList = [];
  list.forEach(s => {
    const st = recs[s.id]?.status || "";
    if (st === "P") presentList.push(s);
    else if (st === "A") absentList.push(s);
    else otherList.push({ stu: s, status: st });
  });

  const scopeTitle = isPrincipal()
    ? (attSelectedClass === "ALL" ? "All Classes & Sections" : `Class ${attSelectedClass}${attSelectedSection !== "ALL" ? " - Section " + attSelectedSection : " (All Sections)"}`)
    : `Class ${currentUser.className || "—"}${currentUser.section ? " - Section " + currentUser.section : " (All Sections)"}`;
  const markedBy = currentUser ? `${currentUser.name} (${currentUser.role === "principal" ? "Principal" : "Class Incharge"})` : "Principal";
  const rate = list.length ? Math.round((presentList.length / list.length) * 100) : 0;

  const buildRows = (arr, label, color) => arr.map((s, idx) => `
    <tr>
      <td style="padding:6px 8px; border:1px solid #E2E8F0; text-align:center;">${idx + 1}</td>
      <td style="padding:6px 8px; border:1px solid #E2E8F0;">${escapeHtml(s.rollNo || "—")}</td>
      <td style="padding:6px 8px; border:1px solid #E2E8F0; font-weight:bold;">${escapeHtml(s.fullName)}</td>
      <td style="padding:6px 8px; border:1px solid #E2E8F0;">${escapeHtml(s.className || "—")}${s.section ? "-" + escapeHtml(s.section) : ""}</td>
      <td style="padding:6px 8px; border:1px solid #E2E8F0; font-weight:bold; color:${color}; text-align:center;">${label}</td>
    </tr>`).join("");

  const printArea = document.getElementById("printArea");
  printArea.innerHTML = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif; color:#0F172A;">
      <div style="display:flex; justify-content:space-between; align-items:flex-end; border-bottom:2px solid #0A66FF; padding-bottom:10px; margin-bottom:14px;">
        <div>
          <h1 style="margin:0; font-size:20px;">Daily Attendance Report</h1>
          <p style="margin:4px 0 0; font-size:12px; color:#475569;"><b>${escapeHtml(scopeTitle)}</b> &nbsp;|&nbsp; Date: <b>${escapeHtml(formatDateNice(dateKey))}</b></p>
        </div>
        <div style="text-align:right; font-size:11px; color:#475569;">
          <div>Marked By: <b>${escapeHtml(markedBy)}</b></div>
          <div>Generated: ${escapeHtml(new Date().toLocaleString("en-IN"))}</div>
        </div>
      </div>

      <div style="display:flex; gap:10px; margin-bottom:16px;">
        <div style="flex:1; padding:8px; border:1px solid #CBD5E1; border-radius:8px; text-align:center;"><div style="font-size:10px; color:#64748B;">TOTAL</div><div style="font-size:18px; font-weight:800;">${list.length}</div></div>
        <div style="flex:1; padding:8px; border:1px solid #A7F3D0; background:#ECFDF5; border-radius:8px; text-align:center;"><div style="font-size:10px; color:#059669;">PRESENT</div><div style="font-size:18px; font-weight:800; color:#059669;">${presentList.length}</div></div>
        <div style="flex:1; padding:8px; border:1px solid #FECDD3; background:#FFF1F2; border-radius:8px; text-align:center;"><div style="font-size:10px; color:#E11D48;">ABSENT</div><div style="font-size:18px; font-weight:800; color:#E11D48;">${absentList.length}</div></div>
        <div style="flex:1; padding:8px; border:1px solid #BFDBFE; background:#EFF6FF; border-radius:8px; text-align:center;"><div style="font-size:10px; color:#0A66FF;">RATE</div><div style="font-size:18px; font-weight:800; color:#0A66FF;">${rate}%</div></div>
      </div>

      <h3 style="margin:12px 0 6px; font-size:13px; color:#059669;">Present Students (${presentList.length})</h3>
      ${presentList.length ? `<table style="width:100%; border-collapse:collapse; font-size:12px; margin-bottom:14px;"><thead><tr style="background:#F1F5F9;"><th style="padding:6px 8px; border:1px solid #E2E8F0; width:40px;">#</th><th style="padding:6px 8px; border:1px solid #E2E8F0; width:70px;">Roll No</th><th style="padding:6px 8px; border:1px solid #E2E8F0; text-align:left;">Student Name</th><th style="padding:6px 8px; border:1px solid #E2E8F0; width:80px;">Class</th><th style="padding:6px 8px; border:1px solid #E2E8F0; width:80px;">Status</th></tr></thead><tbody>${buildRows(presentList, "PRESENT", "#059669")}</tbody></table>` : `<p style="font-size:12px; color:#64748B; margin:0 0 14px;">No students marked Present.</p>`}

      <h3 style="margin:12px 0 6px; font-size:13px; color:#E11D48;">Absent Students (${absentList.length})</h3>
      ${absentList.length ? `<table style="width:100%; border-collapse:collapse; font-size:12px; margin-bottom:14px;"><thead><tr style="background:#F1F5F9;"><th style="padding:6px 8px; border:1px solid #E2E8F0; width:40px;">#</th><th style="padding:6px 8px; border:1px solid #E2E8F0; width:70px;">Roll No</th><th style="padding:6px 8px; border:1px solid #E2E8F0; text-align:left;">Student Name</th><th style="padding:6px 8px; border:1px solid #E2E8F0; width:80px;">Class</th><th style="padding:6px 8px; border:1px solid #E2E8F0; width:80px;">Status</th></tr></thead><tbody>${buildRows(absentList, "ABSENT", "#E11D48")}</tbody></table>` : `<p style="font-size:12px; color:#64748B; margin:0 0 14px;">No students marked Absent.</p>`}

      ${otherList.length ? `<h3 style="margin:12px 0 6px; font-size:13px; color:#475569;">Late / Leave / Unmarked (${otherList.length})</h3><table style="width:100%; border-collapse:collapse; font-size:12px;"><tbody>${otherList.map((item, idx) => `<tr><td style="padding:6px 8px; border:1px solid #E2E8F0; text-align:center; width:40px;">${idx + 1}</td><td style="padding:6px 8px; border:1px solid #E2E8F0; width:70px;">${escapeHtml(item.stu.rollNo || "—")}</td><td style="padding:6px 8px; border:1px solid #E2E8F0; font-weight:bold;">${escapeHtml(item.stu.fullName)}</td><td style="padding:6px 8px; border:1px solid #E2E8F0; width:80px;">${escapeHtml(item.stu.className || "—")}${item.stu.section ? "-" + escapeHtml(item.stu.section) : ""}</td><td style="padding:6px 8px; border:1px solid #E2E8F0; text-align:center; width:80px; font-weight:bold;">${item.status === "L" ? "LATE" : item.status === "LV" ? "LEAVE" : "UNMARKED"}</td></tr>`).join("")}</tbody></table>` : ""}

      <div style="margin-top:28px; display:flex; justify-content:space-between; font-size:11px; color:#475569;">
        <div>Class Incharge Signature: _______________________</div>
        <div>Principal Signature: _______________________</div>
      </div>
    </div>
  `;
  window.print();
}

// =============================================
// VIEW SWITCHER & ATTENDANCE MODULE
// =============================================
function switchMainView(view) {
  activeMainView = view;
  const stuView = document.getElementById("studentsView");
  const attView = document.getElementById("attendanceView");
  const stuBtn = document.getElementById("viewTabStudents");
  const attBtn = document.getElementById("viewTabAttendance");
  const isStu = view === "students";

  stuView.classList.toggle("hidden", !isStu);
  attView.classList.toggle("hidden", isStu);

  stuBtn.className = isStu
    ? "flex-1 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition flex items-center justify-center gap-1.5 bg-white text-[#0F172A] shadow-sm"
    : "flex-1 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition flex items-center justify-center gap-1.5 text-[#64748B] hover:text-[#0F172A]";
  attBtn.className = !isStu
    ? "flex-1 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition flex items-center justify-center gap-1.5 bg-white text-[#0F172A] shadow-sm"
    : "flex-1 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition flex items-center justify-center gap-1.5 text-[#64748B] hover:text-[#0F172A]";

  if (!isStu) renderAttendanceView();
  if (window.lucide) lucide.createIcons();
}

function getAttendanceStudentsList() {
  const scoped = getScopedStudents();
  return scoped.filter(s => {
    if (isPrincipal()) {
      if (attSelectedClass !== "ALL" && (s.className || "").trim() !== attSelectedClass) return false;
      if (attSelectedSection !== "ALL" && (s.section || "").trim().toUpperCase() !== attSelectedSection) return false;
    }
    return true;
  }).sort((a, b) => {
    const ra = parseInt(a.rollNo, 10);
    const rb = parseInt(b.rollNo, 10);
    if (!isNaN(ra) && !isNaN(rb) && ra !== rb) return ra - rb;
    return (a.fullName || "").localeCompare(b.fullName || "");
  });
}

function renderAttendanceView() {
  const dateInput = document.getElementById("attDateInput");
  const classSel = document.getElementById("attClassSelect");
  const secSel = document.getElementById("attSectionSelect");
  const subtitle = document.getElementById("attScopeSubtitle");
  const principal = isPrincipal();

  dateInput.value = attSelectedDate;

  if (principal) {
    const allClasses = Array.from(new Set(students.map(s => (s.className || "").trim()).filter(Boolean))).sort();
    classSel.innerHTML = `<option value="ALL">All Classes</option>` + allClasses.map(c => `<option value="${escapeHtml(c)}">Class ${escapeHtml(c)}</option>`).join("");
    classSel.value = (attSelectedClass === "ALL" || allClasses.includes(attSelectedClass)) ? attSelectedClass : "ALL";
    attSelectedClass = classSel.value;
    classSel.disabled = false;

    const secPool = students.filter(s => attSelectedClass === "ALL" || (s.className || "").trim() === attSelectedClass);
    const allSections = Array.from(new Set(secPool.map(s => (s.section || "").trim().toUpperCase()).filter(Boolean))).sort();
    secSel.innerHTML = `<option value="ALL">All Sections</option>` + allSections.map(sec => `<option value="${escapeHtml(sec)}">Section ${escapeHtml(sec)}</option>`).join("");
    secSel.value = (attSelectedSection === "ALL" || allSections.includes(attSelectedSection)) ? attSelectedSection : "ALL";
    attSelectedSection = secSel.value;
    secSel.disabled = false;

    subtitle.textContent = "Principal View: Mark or review attendance for any class and section.";
  } else {
    const cLabel = currentUser.className ? `Class ${currentUser.className}` : "Assigned Class";
    const sLabel = currentUser.section ? `Section ${currentUser.section}` : "All Sections";
    classSel.innerHTML = `<option value="${escapeHtml(currentUser.className || "")}">${escapeHtml(cLabel)}</option>`;
    secSel.innerHTML = `<option value="${escapeHtml(currentUser.section || "ALL")}">${escapeHtml(sLabel)}</option>`;
    classSel.disabled = true;
    secSel.disabled = true;
    subtitle.textContent = `Class Incharge View: Marking attendance for ${cLabel} (${sLabel}).`;
  }

  const list = getAttendanceStudentsList();
  const dayRecords = (attendanceByDate[attSelectedDate] && attendanceByDate[attSelectedDate].records) || {};

  let present = 0, absent = 0, late = 0, leave = 0;
  list.forEach(s => {
    const st = dayRecords[s.id]?.status;
    if (st === "P") present++;
    else if (st === "A") absent++;
    else if (st === "L") late++;
    else if (st === "LV") leave++;
  });
  const rate = list.length ? Math.round(((present + late) / list.length) * 100) : 0;

  document.getElementById("attStatTotal").textContent = list.length;
  document.getElementById("attStatPresent").textContent = present;
  document.getElementById("attStatAbsent").textContent = absent;
  document.getElementById("attStatLate").textContent = late;
  document.getElementById("attStatLeave").textContent = leave;
  document.getElementById("attStatRate").textContent = `${rate}%`;

  const container = document.getElementById("attendanceList");
  const empty = document.getElementById("attEmptyState");

  if (list.length === 0) {
    container.innerHTML = "";
    empty.classList.remove("hidden");
  } else {
    empty.classList.add("hidden");
    const btnCls = (active, activeStyle) => active
      ? `px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-extrabold shadow-sm transition ${activeStyle}`
      : `px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 transition`;

    container.innerHTML = list.map(s => {
      const rec = dayRecords[s.id] || {};
      const st = rec.status || "";
      const avatarHtml = s.facePhoto
        ? `<img src="${escapeHtml(s.facePhoto)}" alt="${escapeHtml(s.fullName)}" class="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0" />`
        : `<div class="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0A66FF] to-[#4F46E5] text-white font-bold text-xs flex items-center justify-center shrink-0">${escapeHtml(getInitials(s.fullName))}</div>`;
      const metaNote = rec.markedByName ? `Marked by ${escapeHtml(rec.markedByName)}` : "Not marked yet";

      return `
        <div class="ios-card p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div class="flex items-center gap-3 min-w-0">
            ${avatarHtml}
            <div class="min-w-0">
              <div class="text-sm font-extrabold text-[#0F172A] truncate">${escapeHtml(s.fullName)}</div>
              <div class="text-[11px] font-medium text-[#64748B] truncate">
                Class ${escapeHtml(s.className || "—")}${s.section ? "-" + escapeHtml(s.section) : ""}
                ${s.rollNo ? ` • Roll ${escapeHtml(s.rollNo)}` : ""}
                <span class="text-slate-400"> • ${metaNote}</span>
              </div>
            </div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0 justify-end">
            <button type="button" class="att-status-btn ${btnCls(st === "P", "bg-emerald-600 text-white")}" data-stu="${escapeHtml(s.id)}" data-status="P" title="Present">P</button>
            <button type="button" class="att-status-btn ${btnCls(st === "A", "bg-[#E11D48] text-white")}" data-stu="${escapeHtml(s.id)}" data-status="A" title="Absent">A</button>
            <button type="button" class="att-status-btn ${btnCls(st === "L", "bg-amber-500 text-white")}" data-stu="${escapeHtml(s.id)}" data-status="L" title="Late">L</button>
            <button type="button" class="att-status-btn ${btnCls(st === "LV", "bg-blue-600 text-white")}" data-stu="${escapeHtml(s.id)}" data-status="LV" title="Leave">LV</button>
          </div>
        </div>
      `;
    }).join("");

    container.querySelectorAll(".att-status-btn").forEach(btn => {
      btn.addEventListener("click", async () => {
        const stuId = btn.dataset.stu;
        const status = btn.dataset.status;
        if (!attendanceByDate[attSelectedDate]) {
          attendanceByDate[attSelectedDate] = { id: attSelectedDate, records: {} };
        }
        attendanceByDate[attSelectedDate].records[stuId] = {
          status,
          markedBy: currentUser ? currentUser.id : "acc_principal",
          markedByName: currentUser ? currentUser.name : "Principal",
          markedAt: new Date().toISOString()
        };
        await persistAttendanceDay(attSelectedDate);
        renderAttendanceView();
      });
    });
  }

  renderAttendanceHistory(list);
  if (isPrincipal()) {
    populateReportStudentDropdown();
    renderAdjustmentsList();
  }
  if (window.lucide) lucide.createIcons({ root: document.getElementById("attendanceView") });
}

// =============================================
// PRINCIPAL: STUDENT DATE-RANGE ATTENDANCE REPORT
// =============================================
function shiftLocalDateIso(baseIso, deltaDays) {
  const [y, m, d] = (baseIso || getTodayLocalIso()).split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

function populateReportStudentDropdown() {
  const sel = document.getElementById("reportStudentSelect");
  const searchEl = document.getElementById("reportStudentSearchInput");
  const fromEl = document.getElementById("reportFromDate");
  const toEl = document.getElementById("reportToDate");
  if (!sel) return;
  const prevVal = sel.value;
  const q = (searchEl ? searchEl.value : "").trim().toLowerCase();
  const sorted = [...students].filter(s => {
    if (!q) return true;
    return [s.fullName, s.className, s.section, s.rollNo, s.phone, s.admissionNo, s.aadhaar, s.father?.name, s.mother?.name]
      .filter(Boolean).join(" ").toLowerCase().includes(q);
  }).sort((a, b) => {
    const cc = (a.className || "").localeCompare(b.className || "");
    if (cc !== 0) return cc;
    const ra = parseInt(a.rollNo, 10), rb = parseInt(b.rollNo, 10);
    if (!isNaN(ra) && !isNaN(rb) && ra !== rb) return ra - rb;
    return (a.fullName || "").localeCompare(b.fullName || "");
  });
  if (sorted.length === 0) {
    sel.innerHTML = `<option value="">No matching student found</option>`;
  } else {
    sel.innerHTML = sorted.map(s => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.fullName)} — Class ${escapeHtml(s.className || "—")}${s.section ? "-" + escapeHtml(s.section) : ""}${s.rollNo ? " (Roll " + escapeHtml(s.rollNo) + ")" : ""}</option>`).join("");
    if (prevVal && sorted.some(s => s.id === prevVal)) sel.value = prevVal;
  }
  if (fromEl && !fromEl.value) fromEl.value = shiftLocalDateIso(getTodayLocalIso(), -19);
  if (toEl && !toEl.value) toEl.value = getTodayLocalIso();
  const grpSel = document.getElementById("reportGroupClassSelect");
  if (grpSel) {
    const prevGrp = grpSel.value;
    const classes = Array.from(new Set(students.map(s => (s.className || "").trim()).filter(Boolean))).sort();
    grpSel.innerHTML = `<option value="ALL">All Classes (Group PDF)</option>` + classes.map(c => `<option value="${escapeHtml(c)}">Class ${escapeHtml(c)}</option>`).join("");
    if (prevGrp && (prevGrp === "ALL" || classes.includes(prevGrp))) grpSel.value = prevGrp;
    else if (classes.includes("10TH POANMA")) grpSel.value = "10TH POANMA";
  }
}

function buildStudentRangeData() {
  const stuId = document.getElementById("reportStudentSelect")?.value;
  const fromIso = document.getElementById("reportFromDate")?.value;
  const toIso = document.getElementById("reportToDate")?.value;
  const stu = students.find(s => s.id === stuId);
  if (!stu || !fromIso || !toIso) return null;
  if (fromIso > toIso) {
    showToast("'From Date' must be before or equal to 'To Date'", "error");
    return null;
  }

  const days = [];
  let cur = fromIso;
  let guard = 0;
  let p = 0, a = 0, l = 0, lv = 0, unmarked = 0;
  const weekdayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  while (cur <= toIso && guard < 400) {
    const rec = attendanceByDate[cur]?.records?.[stu.id] || null;
    const status = rec?.status || "";
    if (status === "P") p++;
    else if (status === "A") a++;
    else if (status === "L") l++;
    else if (status === "LV") lv++;
    else unmarked++;

    const [yy, mm, dd] = cur.split("-").map(Number);
    const wd = weekdayNames[new Date(yy, mm - 1, dd).getDay()] || "";
    days.push({
      date: cur,
      day: wd,
      status,
      markedByName: rec?.markedByName || "",
      markedTime: rec?.markedAt ? formatMarkedTime(rec.markedAt) : "—"
    });
    cur = shiftLocalDateIso(cur, 1);
    guard++;
  }

  const totalMarked = p + a + l + lv;
  const rate = totalMarked ? Math.round(((p + l) / totalMarked) * 100) : 0;
  return { stu, fromIso, toIso, days, p, a, l, lv, unmarked, totalDays: days.length, totalMarked, rate };
}

function renderStudentDateRangeReport() {
  const profileBox = document.getElementById("studentReportProfileBox");
  const sumBox = document.getElementById("studentReportSummary");
  const wrap = document.getElementById("studentReportTableWrap");
  if (!sumBox || !wrap) return;
  const data = buildStudentRangeData();
  if (!data) {
    if (profileBox) profileBox.classList.add("hidden");
    sumBox.classList.add("hidden");
    wrap.classList.add("hidden");
    return;
  }

  if (profileBox) {
    const s = data.stu;
    const avatar = safeImgSrc(s.facePhoto)
      ? `<img src="${safeImgSrc(s.facePhoto)}" alt="${escapeHtml(s.fullName)}" class="w-12 h-12 rounded-xl object-cover border border-white shadow-sm shrink-0" />`
      : `<div class="w-12 h-12 rounded-xl bg-gradient-to-br from-[#0A66FF] to-[#4F46E5] text-white font-extrabold text-sm flex items-center justify-center shrink-0">${escapeHtml(getInitials(s.fullName))}</div>`;
    profileBox.classList.remove("hidden");
    profileBox.innerHTML = `
      <div class="flex flex-col sm:flex-row sm:items-center gap-3">
        ${avatar}
        <div class="flex-1 min-w-0">
          <div class="text-sm font-extrabold text-[#0F172A] truncate">${escapeHtml(s.fullName)}</div>
          <div class="text-[11px] font-semibold text-[#64748B] mt-0.5">
            Class ${escapeHtml(s.className || "—")}${s.section ? "-" + escapeHtml(s.section) : ""} • Roll ${escapeHtml(s.rollNo || "—")} • Adm: ${escapeHtml(s.admissionNo || "—")}
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-0.5 mt-1.5 text-[11px] text-slate-700">
            <div><b>Father:</b> ${escapeHtml(s.father?.name || "—")} (${escapeHtml(s.father?.phone || "—")})</div>
            <div><b>Mother:</b> ${escapeHtml(s.mother?.name || "—")} (${escapeHtml(s.mother?.phone || "—")})</div>
            <div><b>Phone:</b> ${escapeHtml(s.phone || "—")} | <b>Aadhaar:</b> ${escapeHtml(s.aadhaar || "—")}</div>
            <div class="truncate"><b>Address:</b> ${escapeHtml([s.address, s.city, s.state, s.pincode].filter(Boolean).join(", ") || "—")}</div>
          </div>
        </div>
      </div>
    `;
  }

  sumBox.classList.remove("hidden");
  sumBox.innerHTML = `
    <div class="rounded-xl bg-slate-50 border border-slate-200 p-2 text-center"><div class="text-[9px] font-bold uppercase text-slate-400">Days</div><div class="text-base font-extrabold text-[#0F172A]">${data.totalDays}</div></div>
    <div class="rounded-xl bg-emerald-50 border border-emerald-200 p-2 text-center"><div class="text-[9px] font-bold uppercase text-emerald-600">Present</div><div class="text-base font-extrabold text-emerald-600">${data.p}</div></div>
    <div class="rounded-xl bg-rose-50 border border-rose-200 p-2 text-center"><div class="text-[9px] font-bold uppercase text-[#E11D48]">Absent</div><div class="text-base font-extrabold text-[#E11D48]">${data.a}</div></div>
    <div class="rounded-xl bg-amber-50 border border-amber-200 p-2 text-center"><div class="text-[9px] font-bold uppercase text-amber-600">Late</div><div class="text-base font-extrabold text-amber-600">${data.l}</div></div>
    <div class="rounded-xl bg-blue-50 border border-blue-200 p-2 text-center"><div class="text-[9px] font-bold uppercase text-blue-600">Leave</div><div class="text-base font-extrabold text-blue-600">${data.lv}</div></div>
    <div class="rounded-xl bg-[#EEF4FF] border border-blue-200 p-2 text-center"><div class="text-[9px] font-bold uppercase text-[#0A66FF]">Rate</div><div class="text-base font-extrabold text-[#0A66FF]">${data.rate}%</div></div>
  `;

  const statusBadge = (st) => {
    if (st === "P") return `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-700">PRESENT</span>`;
    if (st === "A") return `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-[#E11D48]">ABSENT</span>`;
    if (st === "L") return `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-700">LATE</span>`;
    if (st === "LV") return `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-100 text-blue-700">LEAVE</span>`;
    return `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-400">UNMARKED</span>`;
  };

  wrap.classList.remove("hidden");
  wrap.innerHTML = `
    <table class="w-full text-xs border-collapse bg-white">
      <thead class="bg-slate-50 sticky top-0 border-b border-slate-200">
        <tr>
          <th class="text-left px-3 py-2 font-bold text-slate-500">Date</th>
          <th class="text-left px-2 py-2 font-bold text-slate-500">Day</th>
          <th class="text-center px-2 py-2 font-bold text-slate-500">Status</th>
          <th class="text-right px-2 py-2 font-bold text-slate-500">Time</th>
          <th class="text-right px-3 py-2 font-bold text-slate-500 hidden sm:table-cell">Marked By</th>
        </tr>
      </thead>
      <tbody>
        ${data.days.map(d => `
          <tr class="border-b border-slate-100 last:border-b-0">
            <td class="px-3 py-2 font-bold text-[#0F172A]">${escapeHtml(formatDateNice(d.date))}</td>
            <td class="px-2 py-2 text-slate-500">${escapeHtml(d.day)}</td>
            <td class="px-2 py-2 text-center">${statusBadge(d.status)}</td>
            <td class="px-2 py-2 text-right text-slate-600 font-semibold">${escapeHtml(d.markedTime)}</td>
            <td class="px-3 py-2 text-right text-slate-400 hidden sm:table-cell">${escapeHtml(d.markedByName || "—")}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

function printStudentRangePdf() {
  const data = buildStudentRangeData();
  if (!data) { showToast("Select student & valid dates first", "error"); return; }
  const statusText = (st) => st === "P" ? "PRESENT" : st === "A" ? "ABSENT" : st === "L" ? "LATE" : st === "LV" ? "LEAVE" : "UNMARKED";
  const statusColor = (st) => st === "P" ? "#059669" : st === "A" ? "#E11D48" : st === "L" ? "#D97706" : st === "LV" ? "#2563EB" : "#94A3B8";
  const printArea = document.getElementById("printArea");
  printArea.innerHTML = `
    <div style="font-family: Arial, sans-serif; color:#0F172A;">
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #0A66FF; padding-bottom:10px; margin-bottom:12px;">
        <div>
          <h1 style="margin:0; font-size:20px;">Student Full Detail &amp; Attendance Report</h1>
          <p style="margin:4px 0 0; font-size:12px; color:#475569;">
            <b>${escapeHtml(data.stu.fullName)}</b> | Class ${escapeHtml(data.stu.className || "—")}${data.stu.section ? "-" + escapeHtml(data.stu.section) : ""} | Roll ${escapeHtml(data.stu.rollNo || "—")} | Adm: ${escapeHtml(data.stu.admissionNo || "—")}
          </p>
          <p style="margin:2px 0 0; font-size:11px; color:#64748B;">
            Period: <b>${escapeHtml(formatDateNice(data.fromIso))}</b> to <b>${escapeHtml(formatDateNice(data.toIso))}</b>
          </p>
        </div>
        ${safeImgSrc(data.stu.facePhoto) ? `<img src="${safeImgSrc(data.stu.facePhoto)}" style="width:64px; height:64px; object-fit:cover; border-radius:10px; border:1px solid #CBD5E1;" />` : ""}
      </div>
      <table style="width:100%; border-collapse:collapse; font-size:11px; margin-bottom:12px;">
        <tr>
          <td style="padding:5px 6px; border:1px solid #CBD5E1;"><b>Father:</b> ${escapeHtml(data.stu.father?.name || "—")} (${escapeHtml(data.stu.father?.phone || "—")})</td>
          <td style="padding:5px 6px; border:1px solid #CBD5E1;"><b>Mother:</b> ${escapeHtml(data.stu.mother?.name || "—")} (${escapeHtml(data.stu.mother?.phone || "—")})</td>
        </tr>
        <tr>
          <td style="padding:5px 6px; border:1px solid #CBD5E1;"><b>Phone:</b> ${escapeHtml(data.stu.phone || "—")} | <b>DOB:</b> ${escapeHtml(formatDateNice(data.stu.dob))}</td>
          <td style="padding:5px 6px; border:1px solid #CBD5E1;"><b>Aadhaar:</b> ${escapeHtml(data.stu.aadhaar || "—")} | <b>Blood:</b> ${escapeHtml(data.stu.bloodGroup || "—")}</td>
        </tr>
        <tr>
          <td colspan="2" style="padding:5px 6px; border:1px solid #CBD5E1;"><b>Address:</b> ${escapeHtml([data.stu.address, data.stu.city, data.stu.state, data.stu.pincode].filter(Boolean).join(", ") || "—")}</td>
        </tr>
      </table>
      <div style="display:flex; gap:8px; margin-bottom:14px; font-size:12px; text-align:center;">
        <div style="flex:1; padding:8px; border:1px solid #CBD5E1; border-radius:6px;">Days<br><b style="font-size:16px;">${data.totalDays}</b></div>
        <div style="flex:1; padding:8px; border:1px solid #A7F3D0; background:#ECFDF5; border-radius:6px;">Present<br><b style="font-size:16px; color:#059669;">${data.p}</b></div>
        <div style="flex:1; padding:8px; border:1px solid #FECDD3; background:#FFF1F2; border-radius:6px;">Absent<br><b style="font-size:16px; color:#E11D48;">${data.a}</b></div>
        <div style="flex:1; padding:8px; border:1px solid #FDE68A; background:#FFFBEB; border-radius:6px;">Late<br><b style="font-size:16px; color:#D97706;">${data.l}</b></div>
        <div style="flex:1; padding:8px; border:1px solid #BFDBFE; background:#EFF6FF; border-radius:6px;">Leave<br><b style="font-size:16px; color:#2563EB;">${data.lv}</b></div>
        <div style="flex:1; padding:8px; border:1px solid #BFDBFE; background:#EEF4FF; border-radius:6px;">Rate<br><b style="font-size:16px; color:#0A66FF;">${data.rate}%</b></div>
      </div>
      <table style="width:100%; border-collapse:collapse; font-size:11px;">
        <thead><tr style="background:#F1F5F9;"><th style="padding:6px; border:1px solid #CBD5E1; text-align:left;">Date</th><th style="padding:6px; border:1px solid #CBD5E1; text-align:left;">Day</th><th style="padding:6px; border:1px solid #CBD5E1; text-align:center;">Status</th><th style="padding:6px; border:1px solid #CBD5E1; text-align:center;">Time</th><th style="padding:6px; border:1px solid #CBD5E1; text-align:left;">Marked By</th></tr></thead>
        <tbody>
          ${data.days.map(d => `<tr><td style="padding:5px 6px; border:1px solid #E2E8F0;">${escapeHtml(formatDateNice(d.date))}</td><td style="padding:5px 6px; border:1px solid #E2E8F0;">${escapeHtml(d.day)}</td><td style="padding:5px 6px; border:1px solid #E2E8F0; text-align:center; font-weight:bold; color:${statusColor(d.status)};">${statusText(d.status)}</td><td style="padding:5px 6px; border:1px solid #E2E8F0; text-align:center;">${escapeHtml(d.markedTime)}</td><td style="padding:5px 6px; border:1px solid #E2E8F0;">${escapeHtml(d.markedByName || "—")}</td></tr>`).join("")}
        </tbody>
      </table>
      <div style="margin-top:24px; display:flex; justify-content:space-between; font-size:11px; color:#475569;">
        <div>Class Incharge Signature: ___________________</div>
        <div>Principal Signature: ___________________</div>
      </div>
    </div>
  `;
  window.print();
}

function exportStudentRangeCsv() {
  const data = buildStudentRangeData();
  if (!data) { showToast("Select student & valid dates first", "error"); return; }
  const statusText = (st) => st === "P" ? "Present" : st === "A" ? "Absent" : st === "L" ? "Late" : st === "LV" ? "Leave" : "Unmarked";
  const rows = [["Student Name", "Class", "Section", "Roll No", "Date", "Day", "Status", "Time", "Marked By"]];
  data.days.forEach(d => {
    rows.push([data.stu.fullName, data.stu.className || "", data.stu.section || "", data.stu.rollNo || "", d.date, d.day, statusText(d.status), d.markedTime || "", d.markedByName || ""]);
  });
  const csv = rows.map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `attendance_${data.stu.fullName.replace(/\s+/g, "_")}_${data.fromIso}_to_${data.toIso}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("Student report CSV downloaded!", "success");
}

function printClassGroupMatrixPdf() {
  const fromIso = document.getElementById("reportFromDate")?.value || shiftLocalDateIso(getTodayLocalIso(), -19);
  const toIso = document.getElementById("reportToDate")?.value || getTodayLocalIso();
  if (fromIso > toIso) { showToast("'From Date' must be before or equal to 'To Date'", "error"); return; }
  const selectedCls = document.getElementById("reportGroupClassSelect")?.value || "ALL";
  const list = students.filter(s => selectedCls === "ALL" || (s.className || "").trim() === selectedCls)
    .sort((a, b) => {
      const cc = (a.className || "").localeCompare(b.className || "");
      if (cc !== 0) return cc;
      const ra = parseInt(a.rollNo, 10), rb = parseInt(b.rollNo, 10);
      if (!isNaN(ra) && !isNaN(rb) && ra !== rb) return ra - rb;
      return (a.fullName || "").localeCompare(b.fullName || "");
    });
  if (list.length === 0) { showToast("No students in selected class", "error"); return; }

  const dates = [];
  let cur = fromIso;
  let guard = 0;
  while (cur <= toIso && guard < 31) {
    dates.push(cur);
    cur = shiftLocalDateIso(cur, 1);
    guard++;
  }

  const cellColor = (st) => st === "P" ? "#059669" : st === "A" ? "#E11D48" : st === "L" ? "#D97706" : st === "LV" ? "#2563EB" : "#CBD5E1";
  const shortDate = (iso) => {
    const [, m, d] = iso.split("-");
    return `${d}/${m}`;
  };

  const rowsHtml = list.map((s, idx) => {
    let p = 0, a = 0, lv = 0, l = 0;
    const cells = dates.map(dIso => {
      const st = attendanceByDate[dIso]?.records?.[s.id]?.status || "";
      if (st === "P") p++;
      else if (st === "A") a++;
      else if (st === "LV") lv++;
      else if (st === "L") l++;
      return `<td style="padding:3px 2px; border:1px solid #E2E8F0; text-align:center; font-weight:bold; font-size:9px; color:${cellColor(st)};">${st || "—"}</td>`;
    }).join("");
    const marked = p + a + lv + l;
    const pct = marked ? Math.round(((p + l) / marked) * 100) : 0;
    return `
      <tr>
        <td style="padding:4px 5px; border:1px solid #E2E8F0; font-size:10px; text-align:center;">${idx + 1}</td>
        <td style="padding:4px 5px; border:1px solid #E2E8F0; font-size:10px; white-space:nowrap;"><b>${escapeHtml(s.fullName)}</b>${s.rollNo ? ` (${escapeHtml(s.rollNo)})` : ""}</td>
        ${cells}
        <td style="padding:3px 4px; border:1px solid #E2E8F0; text-align:center; font-size:10px; font-weight:bold; color:#059669;">${p}</td>
        <td style="padding:3px 4px; border:1px solid #E2E8F0; text-align:center; font-size:10px; font-weight:bold; color:#E11D48;">${a}</td>
        <td style="padding:3px 4px; border:1px solid #E2E8F0; text-align:center; font-size:10px; font-weight:bold; color:#2563EB;">${lv}</td>
        <td style="padding:3px 4px; border:1px solid #E2E8F0; text-align:center; font-size:10px; font-weight:bold; color:#0A66FF;">${pct}%</td>
      </tr>`;
  }).join("");

  const adjForRange = adjustments.filter(ad => ad.date >= fromIso && ad.date <= toIso);
  const printArea = document.getElementById("printArea");
  printArea.innerHTML = `
    <div style="font-family: Arial, sans-serif; color:#0F172A;">
      <div style="border-bottom:2px solid #0A66FF; padding-bottom:8px; margin-bottom:10px; display:flex; justify-content:space-between; align-items:flex-end;">
        <div>
          <h1 style="margin:0; font-size:18px;">Class Group Attendance Sheet</h1>
          <p style="margin:3px 0 0; font-size:11px; color:#475569;">Class: <b>${escapeHtml(selectedCls === "ALL" ? "All Classes" : selectedCls)}</b> &nbsp;|&nbsp; Period: <b>${escapeHtml(formatDateNice(fromIso))}</b> to <b>${escapeHtml(formatDateNice(toIso))}</b> &nbsp;|&nbsp; Students: <b>${list.length}</b></p>
        </div>
        <div style="font-size:10px; color:#64748B; text-align:right;">Generated: ${escapeHtml(new Date().toLocaleString("en-IN"))}</div>
      </div>
      <div style="overflow:hidden;">
        <table style="width:100%; border-collapse:collapse;">
          <thead>
            <tr style="background:#F1F5F9;">
              <th style="padding:4px; border:1px solid #CBD5E1; font-size:9px;">#</th>
              <th style="padding:4px 5px; border:1px solid #CBD5E1; font-size:9px; text-align:left;">Student (Roll)</th>
              ${dates.map(d => `<th style="padding:3px 2px; border:1px solid #CBD5E1; font-size:8px; text-align:center;">${shortDate(d)}</th>`).join("")}
              <th style="padding:3px 4px; border:1px solid #CBD5E1; font-size:9px; color:#059669;">P</th>
              <th style="padding:3px 4px; border:1px solid #CBD5E1; font-size:9px; color:#E11D48;">A</th>
              <th style="padding:3px 4px; border:1px solid #CBD5E1; font-size:9px; color:#2563EB;">LV</th>
              <th style="padding:3px 4px; border:1px solid #CBD5E1; font-size:9px; color:#0A66FF;">%</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      ${adjForRange.length ? `
        <div style="margin-top:12px; font-size:10px; border:1px solid #FDE68A; background:#FFFBEB; padding:8px; border-radius:6px;">
          <b>Teacher Adjustments in Period:</b>
          <ul style="margin:4px 0 0 16px; padding:0;">
            ${adjForRange.map(ad => `<li>${escapeHtml(formatDateNice(ad.date))} — ${escapeHtml(ad.classLabel)}: <b>${escapeHtml(ad.substituteTeacher)}</b> covered for ${escapeHtml(ad.originalTeacher)}${ad.note ? ` (${escapeHtml(ad.note)})` : ""}</li>`).join("")}
          </ul>
        </div>` : ""}
      <div style="margin-top:20px; display:flex; justify-content:space-between; font-size:10px; color:#475569;">
        <div>Class Incharge Signature: ___________________</div>
        <div>Principal Signature: ___________________</div>
      </div>
    </div>
  `;
  window.print();
}

// =============================================
// PRINCIPAL: TEACHER ADJUSTMENT (SUBSTITUTE DUTY)
// =============================================
function renderAdjustmentsList() {
  const box = document.getElementById("adjustmentsList");
  const dateEl = document.getElementById("adjDateInput");
  const dl = document.getElementById("adjClassDatalist");
  if (!box) return;
  if (dateEl && !dateEl.value) dateEl.value = getTodayLocalIso();
  if (dl) {
    const clsOpts = Array.from(new Set(students.map(s => `${s.className || ""}${s.section ? " - " + s.section : ""}`.trim()).filter(Boolean))).sort();
    dl.innerHTML = clsOpts.map(c => `<option value="${escapeHtml(c)}">`).join("");
  }

  const sorted = [...adjustments].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  if (sorted.length === 0) {
    box.innerHTML = `<div class="text-slate-400 text-[11px] font-medium py-1">No teacher adjustments recorded yet.</div>`;
    return;
  }

  box.innerHTML = sorted.slice(0, 12).map(ad => `
    <div class="rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 flex items-start justify-between gap-2">
      <div class="min-w-0">
        <div class="font-extrabold text-[#0F172A] flex flex-wrap items-center gap-1.5">
          <span>${escapeHtml(formatDateNice(ad.date))}</span>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">${escapeHtml(ad.classLabel)}</span>
        </div>
        <div class="text-[11px] text-slate-700 mt-0.5">
          <b>${escapeHtml(ad.substituteTeacher)}</b> covering for <b>${escapeHtml(ad.originalTeacher)}</b>
          ${ad.note ? `<span class="text-slate-500"> • ${escapeHtml(ad.note)}</span>` : ""}
        </div>
      </div>
      <button type="button" class="del-adj-btn p-1.5 rounded-lg text-[#E11D48] hover:bg-rose-100 shrink-0" data-adj-id="${escapeHtml(ad.id)}" title="Delete Adjustment">
        <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
      </button>
    </div>
  `).join("");

  box.querySelectorAll(".del-adj-btn").forEach(btn => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.adjId;
      const ad = adjustments.find(a => a.id === id);
      if (ad) moveToTrash("adjustment", `${ad.substituteTeacher} → ${ad.originalTeacher}`, `${formatDateNice(ad.date)} • ${ad.classLabel}`, ad);
      adjustments = adjustments.filter(a => a.id !== id);
      await removeAdjustmentRecord(id);
      renderAdjustmentsList();
      renderLiveAdjustmentBanner();
      showToast("Adjustment moved to Trash Box (2-day recovery)", "info");
    });
  });
  if (window.lucide) lucide.createIcons({ root: box });
}

async function handleSaveAdjustment(e) {
  e.preventDefault();
  const date = document.getElementById("adjDateInput").value || getTodayLocalIso();
  const classLabel = document.getElementById("adjClassInput").value.trim();
  const originalTeacher = document.getElementById("adjOriginalTeacherInput").value.trim();
  const substituteTeacher = document.getElementById("adjSubTeacherInput").value.trim();
  const note = document.getElementById("adjNoteInput").value.trim();
  if (!classLabel || !originalTeacher || !substituteTeacher) {
    showToast("Fill class, original teacher & substitute teacher", "error");
    return;
  }
  const adjObj = {
    id: "adj_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
    date,
    classLabel,
    originalTeacher,
    substituteTeacher,
    note,
    createdBy: currentUser ? currentUser.name : "Principal",
    createdAt: new Date().toISOString()
  };
  adjustments.unshift(adjObj);
  await persistAdjustment(adjObj);
  document.getElementById("adjustmentForm").reset();
  document.getElementById("adjDateInput").value = date;
  renderAdjustmentsList();
  renderLiveAdjustmentBanner();
  showToast(`Adjustment live: ${substituteTeacher} for ${originalTeacher}`, "success");
}

// =============================================
// SEED: 20 STUDENTS IN 10TH POANMA + 20 DAYS RANDOM ATTENDANCE
// =============================================
function createPoanmaClassStudents() {
  const names = [
    ["Aarav Kumar", "Male", "O+", "Suresh Kumar", "Kavita Devi"],
    ["Ananya Singh", "Female", "A+", "Rajesh Singh", "Pooja Singh"],
    ["Rohan Verma", "Male", "B+", "Mahesh Verma", "Sunita Verma"],
    ["Diya Sharma", "Female", "AB+", "Anil Sharma", "Meena Sharma"],
    ["Kabir Patel", "Male", "O-", "Ramesh Patel", "Geeta Patel"],
    ["Isha Gupta", "Female", "A+", "Vinod Gupta", "Rekha Gupta"],
    ["Arjun Yadav", "Male", "B+", "Dinesh Yadav", "Seema Yadav"],
    ["Priya Nair", "Female", "O+", "Manoj Nair", "Lata Nair"],
    ["Vihaan Joshi", "Male", "A-", "Harish Joshi", "Anita Joshi"],
    ["Sanya Malhotra", "Female", "B+", "Deepak Malhotra", "Neetu Malhotra"],
    ["Aditya Choudhary", "Male", "O+", "Naresh Choudhary", "Suman Devi"],
    ["Neha Rawat", "Female", "AB+", "Pankaj Rawat", "Ritu Rawat"],
    ["Karan Thakur", "Male", "B-", "Ashok Thakur", "Savita Thakur"],
    ["Meera Chauhan", "Female", "A+", "Virendra Chauhan", "Kiran Chauhan"],
    ["Devansh Mishra", "Male", "O+", "Sanjay Mishra", "Usha Mishra"],
    ["Tanvi Bansal", "Female", "B+", "Rakesh Bansal", "Shashi Bansal"],
    ["Nikhil Saini", "Male", "A+", "Satish Saini", "Rani Saini"],
    ["Kritika Tiwari", "Female", "O+", "Prakash Tiwari", "Alka Tiwari"],
    ["Siddharth Pandey", "Male", "AB-", "Girish Pandey", "Manju Pandey"],
    ["Riya Kapoor", "Female", "B+", "Subhash Kapoor", "Asha Kapoor"]
  ];
  return names.map((row, idx) => {
    const num = String(idx + 1).padStart(2, "0");
    return {
      id: `stu_poanma_${num}`,
      fullName: row[0],
      className: "10TH POANMA",
      section: "A",
      rollNo: num,
      dob: `2011-${String((idx % 12) + 1).padStart(2, "0")}-${String(((idx * 3) % 27) + 1).padStart(2, "0")}`,
      gender: row[1],
      bloodGroup: row[2],
      admissionNo: `PNM-2026-${num}`,
      admissionDate: "2026-04-01",
      phone: `+91 98100 10${num}0`,
      email: `${row[0].toLowerCase().replace(/\s+/g, ".")}@school.example`,
      aadhaar: `4100 2200 10${num}`,
      pan: "",
      birthCertNo: `BC-PNM-${num}`,
      domicileNo: `DOM-PNM-${num}`,
      apaarId: `9910022001${num}`,
      address: `Ward ${idx + 1}, Poanma Road`,
      city: "Panipat",
      state: "Haryana",
      pincode: "132103",
      prevSchool: "Poanma Middle School",
      notes: "10TH POANMA class student",
      facePhoto: "",
      father: { name: row[3], phone: `+91 98100 20${num}0`, occupation: "Private Service", dob: "1983-05-10", aadhaar: "", pan: "" },
      mother: { name: row[4], phone: `+91 98100 30${num}0`, occupation: "Homemaker", dob: "1986-08-15", aadhaar: "", pan: "" },
      guardian: { name: "", phone: "" },
      documents: {},
      updatedAt: new Date().toISOString()
    };
  });
}

async function seedPoanmaStudentsAndAttendance() {
  if (lsGet(STORAGE_KEYS.seedPoanma)) return;
  const poanmaList = createPoanmaClassStudents();
  let addedStudents = 0;

  for (const stu of poanmaList) {
    if (!students.some(s => s.id === stu.id)) {
      students.push(stu);
      await persistStudent(stu);
      addedStudents++;
    }
  }

  const todayIso = getTodayLocalIso();
  const pickStatus = () => {
    const r = Math.random();
    if (r < 0.75) return "P";
    if (r < 0.90) return "A";
    if (r < 0.96) return "L";
    return "LV";
  };
  const nowIso = new Date().toISOString();
  for (let i = 19; i >= 0; i--) {
    const dIso = shiftLocalDateIso(todayIso, -i);
    if (!attendanceByDate[dIso]) {
      attendanceByDate[dIso] = { id: dIso, records: {}, updatedAt: nowIso };
    }
    let changed = false;
    for (const stu of poanmaList) {
      if (!attendanceByDate[dIso].records[stu.id]) {
        attendanceByDate[dIso].records[stu.id] = {
          status: pickStatus(),
          markedBy: "acc_principal",
          markedByName: "Principal",
          markedAt: nowIso
        };
        changed = true;
      }
    }
    if (changed) await persistAttendanceDay(dIso);
  }
  lsSet(STORAGE_KEYS.seedPoanma, "1");

  if (addedStudents > 0) {
    console.log(`Seeded ${addedStudents} students in 10TH POANMA with 20 days random attendance.`);
  }
}

async function bulkMarkAttendance(status) {
  const list = getAttendanceStudentsList();
  if (list.length === 0) { showToast("No students to mark", "info"); return; }
  if (!attendanceByDate[attSelectedDate]) {
    attendanceByDate[attSelectedDate] = { id: attSelectedDate, records: {} };
  }
  const now = new Date().toISOString();
  list.forEach(s => {
    attendanceByDate[attSelectedDate].records[s.id] = {
      status,
      markedBy: currentUser ? currentUser.id : "acc_principal",
      markedByName: currentUser ? currentUser.name : "Principal",
      markedAt: now
    };
  });
  await persistAttendanceDay(attSelectedDate);
  renderAttendanceView();
  showToast(`Marked ${list.length} student(s) as ${status === "P" ? "Present" : "Absent"}`, "success");
}

function renderAttendanceHistory(visibleStudents) {
  const box = document.getElementById("attHistoryList");
  const visibleIds = new Set(visibleStudents.map(s => s.id));
  const dates = Object.keys(attendanceByDate).sort().reverse().slice(0, 7);
  if (dates.length === 0) {
    box.innerHTML = `<div class="text-slate-400 font-medium py-1">No attendance saved yet. Mark students above to start tracking.</div>`;
    return;
  }
  box.innerHTML = dates.map(dateKey => {
    const recs = attendanceByDate[dateKey]?.records || {};
    let p = 0, a = 0, l = 0, lv = 0;
    Object.entries(recs).forEach(([stuId, r]) => {
      if (visibleIds.size > 0 && !visibleIds.has(stuId)) return;
      if (r.status === "P") p++;
      else if (r.status === "A") a++;
      else if (r.status === "L") l++;
      else if (r.status === "LV") lv++;
    });
    const isCurr = dateKey === attSelectedDate;
    return `
      <button type="button" data-hist-date="${escapeHtml(dateKey)}" class="att-hist-btn w-full flex items-center justify-between px-3 py-2 rounded-xl border transition ${isCurr ? "bg-[#EEF4FF] border-blue-200 text-[#0A66FF]" : "bg-slate-50 border-slate-100 text-[#0F172A] hover:bg-slate-100"}">
        <span class="font-bold">${escapeHtml(formatDateNice(dateKey))}</span>
        <span class="flex items-center gap-2 text-[11px] font-bold">
          <span class="text-emerald-600">P:${p}</span>
          <span class="text-[#E11D48]">A:${a}</span>
          <span class="text-amber-600">L:${l}</span>
          <span class="text-blue-600">LV:${lv}</span>
        </span>
      </button>
    `;
  }).join("");
  box.querySelectorAll(".att-hist-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      attSelectedDate = btn.dataset.histDate;
      renderAttendanceView();
    });
  });
}

function exportAttendanceCsv() {
  const list = getAttendanceStudentsList();
  if (list.length === 0) { showToast("No students to export", "info"); return; }
  const recs = (attendanceByDate[attSelectedDate] && attendanceByDate[attSelectedDate].records) || {};
  const statusLabel = (st) => st === "P" ? "Present" : st === "A" ? "Absent" : st === "L" ? "Late" : st === "LV" ? "Leave" : "Unmarked";
  const rows = [["Date", "Roll No", "Student Name", "Class", "Section", "Status", "Marked By"]];
  list.forEach(s => {
    const r = recs[s.id] || {};
    rows.push([
      attSelectedDate,
      s.rollNo || "",
      s.fullName || "",
      s.className || "",
      s.section || "",
      statusLabel(r.status),
      r.markedByName || ""
    ]);
  });
  const csv = rows.map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const clsSlug = isPrincipal() ? `${attSelectedClass}_${attSelectedSection}` : `${currentUser.className}_${currentUser.section || "all"}`;
  a.download = `attendance_${attSelectedDate}_${clsSlug.replace(/\s+/g, "_")}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("Attendance CSV downloaded!", "success");
}

// =============================================
// ACCOUNTS MANAGEMENT (PRINCIPAL ONLY)
// =============================================
function updateAccountFormRoleFields() {
  const role = document.getElementById("accRoleInput").value;
  const isInc = role === "incharge";
  document.getElementById("accClassWrap").classList.toggle("hidden", !isInc);
  document.getElementById("accSectionWrap").classList.toggle("hidden", !isInc);
}

function resetAccountForm() {
  document.getElementById("accountForm").reset();
  document.getElementById("editingAccountId").value = "";
  document.getElementById("accRoleInput").value = "incharge";
  document.getElementById("accFormTitle").textContent = "Create Class Incharge Account";
  document.getElementById("accFormResetBtn").classList.add("hidden");
  document.getElementById("saveAccountBtn").innerHTML = `<i data-lucide="user-plus" class="w-4 h-4"></i> Save Account`;
  updateAccountFormRoleFields();
  if (window.lucide) lucide.createIcons({ root: document.getElementById("accountForm") });
}

function openAccountsModal() {
  if (!isPrincipal()) { showToast("Only Principal can manage accounts", "error"); return; }
  const classes = Array.from(new Set(students.map(s => (s.className || "").trim()).filter(Boolean))).sort();
  document.getElementById("existingClassesDatalist").innerHTML = classes.map(c => `<option value="${escapeHtml(c)}">`).join("");
  resetAccountForm();
  renderAccountsList();
  document.getElementById("accountsModal").classList.remove("hidden");
  if (window.lucide) lucide.createIcons({ root: document.getElementById("accountsModal") });
}

function renderAccountsList() {
  const box = document.getElementById("accountsList");
  document.getElementById("accountsCountBadge").textContent = accounts.length;
  if (accounts.length === 0) {
    box.innerHTML = `<p class="text-xs text-slate-400">No accounts created yet.</p>`;
    return;
  }
  box.innerHTML = accounts.map(acc => {
    const isP = acc.role === "principal";
    const badge = isP
      ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EEF4FF] text-[#0A66FF]">Principal • All Classes</span>`
      : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700">Class ${escapeHtml(acc.className || "—")}${acc.section ? "-" + escapeHtml(acc.section) : " (All Sec)"}</span>`;
    const canDelete = !(isP && accounts.filter(a => a.role === "principal").length <= 1);
    return `
      <div class="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 flex items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-xs font-extrabold text-[#0F172A] truncate">${escapeHtml(acc.name)}</span>
            ${badge}
          </div>
          <div class="text-[11px] text-[#64748B] mt-0.5">ID: <b>${escapeHtml(acc.username)}</b></div>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <button type="button" class="edit-acc-btn px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-[#0A66FF] text-[11px] font-bold hover:bg-[#EEF4FF]" data-acc-id="${escapeHtml(acc.id)}">Edit</button>
          ${canDelete ? `<button type="button" class="del-acc-btn p-1.5 rounded-xl bg-rose-50 text-[#E11D48] hover:bg-rose-100" data-acc-id="${escapeHtml(acc.id)}" title="Delete Account"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>` : ""}
        </div>
      </div>
    `;
  }).join("");

  box.querySelectorAll(".edit-acc-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const acc = accounts.find(a => a.id === btn.dataset.accId);
      if (!acc) return;
      document.getElementById("editingAccountId").value = acc.id;
      document.getElementById("accRoleInput").value = acc.role;
      document.getElementById("accNameInput").value = acc.name || "";
      document.getElementById("accUsernameInput").value = acc.username || "";
      document.getElementById("accPinInput").value = "";
      document.getElementById("accClassInput").value = acc.className || "";
      document.getElementById("accSectionInput").value = acc.section || "";
      document.getElementById("accFormTitle").textContent = `Edit Account: ${acc.name}`;
      document.getElementById("accFormResetBtn").classList.remove("hidden");
      updateAccountFormRoleFields();
    });
  });

  box.querySelectorAll(".del-acc-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const acc = accounts.find(a => a.id === btn.dataset.accId);
      if (!acc) return;
      openConfirm("Move Account to Trash?", `Move ${acc.name} to Trash Box (auto-deletes after 2 days)?`, "Move to Trash", async () => {
        moveToTrash("account", acc.name, `${acc.role === "principal" ? "Principal" : "Class Incharge"} • ID: ${acc.username}`, acc);
        accounts = accounts.filter(a => a.id !== acc.id);
        await removeAccountRecord(acc.id);
        renderAccountsList();
        showToast("Account moved to Trash Box (2-day recovery)", "info");
      });
    });
  });
  if (window.lucide) lucide.createIcons({ root: box });
}

async function handleSaveAccount(e) {
  e.preventDefault();
  const editId = document.getElementById("editingAccountId").value;
  const role = document.getElementById("accRoleInput").value;
  const name = document.getElementById("accNameInput").value.trim();
  const username = document.getElementById("accUsernameInput").value.trim();
  const rawPin = document.getElementById("accPinInput").value.trim();
  const className = role === "incharge" ? document.getElementById("accClassInput").value.trim() : "";
  const section = role === "incharge" ? document.getElementById("accSectionInput").value.trim().toUpperCase() : "";

  if (!name || !username) { showToast("Enter name and username", "error"); return; }
  if (role === "incharge" && !className) { showToast("Enter assigned class for incharge", "error"); return; }

  const existing = editId ? accounts.find(a => a.id === editId) : null;
  if (!existing && !/^\d{4}$/.test(rawPin)) {
    showToast("Enter a 4-digit numeric PIN (0-9)", "error");
    return;
  }
  if (rawPin && !/^\d{4}$/.test(rawPin)) {
    showToast("PIN must be exactly 4 digits", "error");
    return;
  }

  const duplicate = accounts.find(a => a.username.toLowerCase() === username.toLowerCase() && a.id !== editId);
  if (duplicate) {
    showToast("Username already exists. Choose another.", "error");
    return;
  }

  const accObj = {
    id: editId || ("acc_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6)),
    role,
    name,
    username,
    pinHash: rawPin ? hashPin(rawPin) : existing.pinHash,
    className,
    section,
    updatedAt: new Date().toISOString()
  };

  const idx = accounts.findIndex(a => a.id === accObj.id);
  if (idx >= 0) accounts[idx] = accObj;
  else accounts.push(accObj);
  await persistAccount(accObj);

  if (currentUser && currentUser.id === accObj.id) {
    currentUser = accObj;
    applyRoleUI();
  }
  if (accObj.role === "principal" && accObj.id === "acc_principal" && rawPin) {
    lsSet(STORAGE_KEYS.pin, accObj.pinHash);
  }

  resetAccountForm();
  renderAccountsList();
  showToast(existing ? "Account updated!" : `${role === "principal" ? "Principal" : "Class Incharge"} account created!`, "success");
}

// =============================================
// RIGHT-TO-LEFT SLIDE DRAWER & RENAME CLASS
// =============================================
function openSideDrawer() {
  const overlay = document.getElementById("sideDrawerOverlay");
  const panel = document.getElementById("sideDrawerPanel");
  if (!overlay || !panel) return;
  overlay.classList.remove("hidden");
  requestAnimationFrame(() => panel.classList.remove("translate-x-full"));
  if (window.lucide) lucide.createIcons({ root: overlay });
}

function closeSideDrawer() {
  const overlay = document.getElementById("sideDrawerOverlay");
  const panel = document.getElementById("sideDrawerPanel");
  if (!overlay || !panel) return;
  panel.classList.add("translate-x-full");
  setTimeout(() => overlay.classList.add("hidden"), 220);
}

function scrollToCardSmooth(elId) {
  setTimeout(() => {
    const el = document.getElementById(elId);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, 120);
}

function handleDrawerAction(action) {
  closeSideDrawer();
  if (action === "students") switchMainView("students");
  else if (action === "attendance") switchMainView("attendance");
  else if (action === "quick_att") openQuickAttendance();
  else if (action === "history") { switchMainView("attendance"); scrollToCardSmooth("recentAttHistoryCard"); }
  else if (action === "reports") { switchMainView("attendance"); scrollToCardSmooth("principalAttReportCard"); }
  else if (action === "adjustments") { switchMainView("attendance"); scrollToCardSmooth("teacherAdjustmentCard"); }
  else if (action === "rename_class") openRenameClassModal(activeClassFilter !== "ALL" ? activeClassFilter : "");
  else if (action === "accounts") openAccountsModal();
  else if (action === "trash") openTrashModal();
  else if (action === "settings") document.getElementById("openSettingsBtn").click();
  else if (action === "lock") document.getElementById("lockAppBtn").click();
}

function openRenameClassModal(preselect = "") {
  if (!isPrincipal()) { showToast("Only Principal can rename classes", "error"); return; }
  const classes = Array.from(new Set(students.map(s => (s.className || "").trim()).filter(Boolean))).sort();
  if (classes.length === 0) { showToast("No classes found to rename", "info"); return; }
  const sel = document.getElementById("renameOldClassSelect");
  const inp = document.getElementById("renameNewClassInput");
  sel.innerHTML = classes.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
  if (preselect && classes.includes(preselect)) sel.value = preselect;
  inp.value = sel.value;
  document.getElementById("renameClassModal").classList.remove("hidden");
  setTimeout(() => { inp.focus(); inp.select(); }, 80);
  if (window.lucide) lucide.createIcons({ root: document.getElementById("renameClassModal") });
}

function closeRenameClassModal() {
  document.getElementById("renameClassModal").classList.add("hidden");
}

async function handleRenameClassSubmit(e) {
  e.preventDefault();
  if (!isPrincipal()) return;
  const oldName = document.getElementById("renameOldClassSelect").value.trim();
  const newName = document.getElementById("renameNewClassInput").value.trim();
  if (!oldName || !newName) { showToast("Enter a valid new class name", "error"); return; }
  if (oldName === newName) { closeRenameClassModal(); return; }

  let updatedCount = 0;
  for (const s of students) {
    if ((s.className || "").trim() === oldName) {
      s.className = newName;
      s.updatedAt = new Date().toISOString();
      await persistStudent(s);
      updatedCount++;
    }
  }
  for (const acc of accounts) {
    if ((acc.className || "").trim() === oldName) {
      acc.className = newName;
      acc.updatedAt = new Date().toISOString();
      await persistAccount(acc);
    }
  }
  for (const ad of adjustments) {
    if (ad.classLabel && ad.classLabel.includes(oldName)) {
      ad.classLabel = ad.classLabel.split(oldName).join(newName);
      await persistAdjustment(ad);
    }
  }
  if (activeClassFilter === oldName) activeClassFilter = newName;
  if (attSelectedClass === oldName) attSelectedClass = newName;
  closeRenameClassModal();
  renderAll();
  showToast(`Renamed "${oldName}" → "${newName}" (${updatedCount} students updated)`, "success");
}

// =============================================
// MONTHLY HORIZONTAL REGISTER REPORT (1-31 FIT-1-PAGE)
// =============================================
function syncMrDatesFromMonth() {
  const mEl = document.getElementById("mrMonthInput");
  const fEl = document.getElementById("mrFromDate");
  const tEl = document.getElementById("mrToDate");
  if (!mEl || !mEl.value) return;
  const [yy, mm] = mEl.value.split("-").map(Number);
  if (!yy || !mm) return;
  const lastDay = new Date(yy, mm, 0).getDate(); // 28, 29, 30, or 31
  const mmPad = String(mm).padStart(2, "0");
  fEl.value = `${yy}-${mmPad}-01`;
  tEl.value = `${yy}-${mmPad}-${String(lastDay).padStart(2, "0")}`;
}

function populateMrStudentDropdown() {
  const clsSel = document.getElementById("mrClassSelect");
  const stuSel = document.getElementById("mrStudentSelect");
  const searchEl = document.getElementById("mrStudentSearchInput");
  if (!stuSel) return;
  const prevStu = stuSel.value;
  const clsVal = clsSel ? clsSel.value : "ALL";
  const q = (searchEl ? searchEl.value : "").trim().toLowerCase();
  const filtered = students.filter(s => {
    if (clsVal !== "ALL" && (s.className || "").trim() !== clsVal) return false;
    if (!q) return true;
    return [s.fullName, s.rollNo, s.father?.name, s.className, s.section].filter(Boolean).join(" ").toLowerCase().includes(q);
  }).sort((a, b) => {
    const ra = parseInt(a.rollNo, 10), rb = parseInt(b.rollNo, 10);
    if (!isNaN(ra) && !isNaN(rb) && ra !== rb) return ra - rb;
    return (a.fullName || "").localeCompare(b.fullName || "");
  });
  stuSel.innerHTML = `<option value="ALL">All Students (${filtered.length})</option>` +
    filtered.map(s => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.rollNo ? s.rollNo + " - " : "")}${escapeHtml(s.fullName)}</option>`).join("");
  if (prevStu && (prevStu === "ALL" || filtered.some(s => s.id === prevStu))) stuSel.value = prevStu;
  else stuSel.value = "ALL";
}

function openMonthlyReportModal() {
  const mEl = document.getElementById("mrMonthInput");
  const clsSel = document.getElementById("mrClassSelect");
  if (mEl && !mEl.value) mEl.value = getTodayLocalIso().slice(0, 7);
  syncMrDatesFromMonth();

  if (clsSel) {
    const classes = Array.from(new Set(students.map(s => (s.className || "").trim()).filter(Boolean))).sort();
    clsSel.innerHTML = `<option value="ALL">All Classes</option>` + classes.map(c => `<option value="${escapeHtml(c)}">Class ${escapeHtml(c)}</option>`).join("");
    if (attSelectedClass && attSelectedClass !== "ALL" && classes.includes(attSelectedClass)) clsSel.value = attSelectedClass;
    else if (classes.includes("10TH POANMA")) clsSel.value = "10TH POANMA";
    else clsSel.value = "ALL";
  }
  populateMrStudentDropdown();
  renderMonthlyReportTable();
  document.getElementById("monthlyReportModal").classList.remove("hidden");
  if (window.lucide) lucide.createIcons({ root: document.getElementById("monthlyReportModal") });
}

function closeMonthlyReportModal() {
  document.getElementById("monthlyReportModal").classList.add("hidden");
}

function buildMonthlyReportData() {
  const clsVal = document.getElementById("mrClassSelect")?.value || "ALL";
  const stuVal = document.getElementById("mrStudentSelect")?.value || "ALL";
  const q = (document.getElementById("mrStudentSearchInput")?.value || "").trim().toLowerCase();
  const fromIso = document.getElementById("mrFromDate")?.value || getTodayLocalIso();
  const toIso = document.getElementById("mrToDate")?.value || fromIso;
  if (fromIso > toIso) return { error: "'From Date' must be before or equal to 'To Date'" };

  const dates = [];
  let cur = fromIso;
  let guard = 0;
  while (cur <= toIso && guard < 31) {
    dates.push(cur);
    cur = shiftLocalDateIso(cur, 1);
    guard++;
  }

  const list = students.filter(s => {
    if (clsVal !== "ALL" && (s.className || "").trim() !== clsVal) return false;
    if (stuVal !== "ALL" && s.id !== stuVal) return false;
    if (!q) return true;
    return [s.fullName, s.rollNo, s.father?.name, s.className, s.section].filter(Boolean).join(" ").toLowerCase().includes(q);
  }).sort((a, b) => {
    const ra = parseInt(a.rollNo, 10), rb = parseInt(b.rollNo, 10);
    if (!isNaN(ra) && !isNaN(rb) && ra !== rb) return ra - rb;
    return (a.fullName || "").localeCompare(b.fullName || "");
  });

  const rows = list.map(s => {
    let totalP = 0, totalA = 0, totalL = 0;
    const marks = dates.map(dIso => {
      const raw = attendanceByDate[dIso]?.records?.[s.id]?.status || "";
      if (raw === "P") { totalP++; return "P"; }
      if (raw === "A") { totalA++; return "A"; }
      if (raw === "L" || raw === "LV") { totalL++; return "L"; }
      return "";
    });
    return { stu: s, marks, totalP, totalA, totalL };
  });

  const monthVal = document.getElementById("mrMonthInput")?.value || "";
  let monthTitle = `${formatDateNice(fromIso)} to ${formatDateNice(toIso)}`;
  if (monthVal) {
    const [yy, mm] = monthVal.split("-").map(Number);
    if (yy && mm) {
      monthTitle = new Date(yy, mm - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
    }
  }
  return { clsVal, fromIso, toIso, dates, rows, monthTitle };
}

function renderMonthlyReportTable() {
  const strip = document.getElementById("mrSummaryStrip");
  const wrap = document.getElementById("mrTableWrap");
  if (!strip || !wrap) return;
  const data = buildMonthlyReportData();
  if (data.error) {
    strip.textContent = data.error;
    wrap.innerHTML = `<div class="p-6 text-center text-xs font-bold text-[#E11D48]">${escapeHtml(data.error)}</div>`;
    return;
  }

  const dayNum = (iso) => parseInt(iso.split("-")[2], 10);
  const cellStyle = (m) => m === "P" ? "color:#059669; font-weight:800;" : m === "A" ? "color:#E11D48; font-weight:800;" : m === "L" ? "color:#2563EB; font-weight:800;" : "color:#CBD5E1;";

  strip.innerHTML = `
    <span>Class: <b class="text-[#0A66FF]">${escapeHtml(data.clsVal === "ALL" ? "All Classes" : data.clsVal)}</b> &nbsp;|&nbsp; Period: <b>${escapeHtml(data.monthTitle)}</b> (${data.dates.length} days) &nbsp;|&nbsp; Students: <b>${data.rows.length}</b></span>
    <span class="flex items-center gap-2 text-[10px]">
      <span class="text-emerald-600">P = Present</span>
      <span class="text-[#E11D48]">A = Absent</span>
      <span class="text-blue-600">L = Leave / Late</span>
    </span>
  `;

  if (data.rows.length === 0) {
    wrap.innerHTML = `<div class="p-8 text-center text-xs font-bold text-slate-400">No students match your selected filters.</div>`;
    return;
  }

  wrap.innerHTML = `
    <table class="w-full border-collapse text-[11px]">
      <thead>
        <tr class="bg-slate-100 text-[#0F172A]">
          <th class="px-2 py-2 border border-slate-300 text-center whitespace-nowrap">Roll No</th>
          <th class="px-2 py-2 border border-slate-300 text-left whitespace-nowrap">Name</th>
          <th class="px-2 py-2 border border-slate-300 text-left whitespace-nowrap">Father Name</th>
          ${data.dates.map(d => `<th class="px-1 py-1.5 border border-slate-300 text-center min-w-[22px] text-[10px]">${dayNum(d)}</th>`).join("")}
          <th class="px-1.5 py-2 border border-slate-300 text-center bg-emerald-50 text-emerald-700 whitespace-nowrap">Total P</th>
          <th class="px-1.5 py-2 border border-slate-300 text-center bg-rose-50 text-[#E11D48] whitespace-nowrap">Total A</th>
          <th class="px-1.5 py-2 border border-slate-300 text-center bg-blue-50 text-blue-700 whitespace-nowrap">Total L</th>
        </tr>
      </thead>
      <tbody>
        ${data.rows.map(r => `
          <tr class="hover:bg-slate-50">
            <td class="px-2 py-1.5 border border-slate-200 text-center font-bold">${escapeHtml(r.stu.rollNo || "—")}</td>
            <td class="px-2 py-1.5 border border-slate-200 font-bold text-[#0F172A] whitespace-nowrap">${escapeHtml(r.stu.fullName)}</td>
            <td class="px-2 py-1.5 border border-slate-200 text-slate-600 whitespace-nowrap">${escapeHtml(r.stu.father?.name || "—")}</td>
            ${r.marks.map(m => `<td class="px-0.5 py-1.5 border border-slate-200 text-center text-[10px]" style="${cellStyle(m)}">${m || "-"}</td>`).join("")}
            <td class="px-1.5 py-1.5 border border-slate-200 text-center font-extrabold text-emerald-700 bg-emerald-50/50">${r.totalP}</td>
            <td class="px-1.5 py-1.5 border border-slate-200 text-center font-extrabold text-[#E11D48] bg-rose-50/50">${r.totalA}</td>
            <td class="px-1.5 py-1.5 border border-slate-200 text-center font-extrabold text-blue-700 bg-blue-50/50">${r.totalL}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

function printMonthlyReportPdf() {
  const data = buildMonthlyReportData();
  if (data.error) { showToast(data.error, "error"); return; }
  if (data.rows.length === 0) { showToast("No students to print", "info"); return; }
  const dayNum = (iso) => parseInt(iso.split("-")[2], 10);
  const cellColor = (m) => m === "P" ? "#059669" : m === "A" ? "#E11D48" : m === "L" ? "#2563EB" : "#CBD5E1";

  const printArea = document.getElementById("printArea");
  printArea.classList.add("print-landscape");
  printArea.innerHTML = `
    <div style="font-family: Arial, sans-serif; color:#0F172A; width:100%;">
      <div style="display:flex; justify-content:space-between; align-items:flex-end; border-bottom:2px solid #0A66FF; padding-bottom:4px; margin-bottom:6px;">
        <div>
          <h1 style="margin:0; font-size:14px;">Monthly Attendance Register Report</h1>
          <p style="margin:2px 0 0; font-size:9px; color:#475569;">
            Class: <b>${escapeHtml(data.clsVal === "ALL" ? "All Classes" : data.clsVal)}</b> &nbsp;|&nbsp;
            Period: <b>${escapeHtml(data.monthTitle)}</b> (${escapeHtml(formatDateNice(data.fromIso))} – ${escapeHtml(formatDateNice(data.toIso))}) &nbsp;|&nbsp;
            Students: <b>${data.rows.length}</b>
          </p>
        </div>
        <div style="font-size:8px; color:#64748B; text-align:right;">
          <b>P</b>=Present &nbsp; <b>A</b>=Absent &nbsp; <b>L</b>=Leave/Late<br>
          Printed: ${escapeHtml(new Date().toLocaleString("en-IN"))}
        </div>
      </div>
      <table style="width:100%; border-collapse:collapse; table-layout:fixed; font-size:7px;">
        <thead>
          <tr style="background:#F1F5F9;">
            <th style="width:24px; padding:3px 1px; border:0.6px solid #94A3B8; text-align:center;">Roll</th>
            <th style="width:78px; padding:3px 3px; border:0.6px solid #94A3B8; text-align:left;">Name</th>
            <th style="width:72px; padding:3px 3px; border:0.6px solid #94A3B8; text-align:left;">Father Name</th>
            ${data.dates.map(d => `<th style="padding:2px 0; border:0.6px solid #94A3B8; text-align:center; font-size:6.5px;">${dayNum(d)}</th>`).join("")}
            <th style="width:24px; padding:3px 1px; border:0.6px solid #94A3B8; text-align:center; background:#ECFDF5; color:#059669;">Tot P</th>
            <th style="width:24px; padding:3px 1px; border:0.6px solid #94A3B8; text-align:center; background:#FFF1F2; color:#E11D48;">Tot A</th>
            <th style="width:24px; padding:3px 1px; border:0.6px solid #94A3B8; text-align:center; background:#EFF6FF; color:#2563EB;">Tot L</th>
          </tr>
        </thead>
        <tbody>
          ${data.rows.map(r => `
            <tr>
              <td style="padding:2.5px 1px; border:0.6px solid #CBD5E1; text-align:center; font-weight:bold;">${escapeHtml(r.stu.rollNo || "-")}</td>
              <td style="padding:2.5px 3px; border:0.6px solid #CBD5E1; font-weight:bold; overflow:hidden; white-space:nowrap; text-overflow:ellipsis;">${escapeHtml(r.stu.fullName)}</td>
              <td style="padding:2.5px 3px; border:0.6px solid #CBD5E1; overflow:hidden; white-space:nowrap; text-overflow:ellipsis;">${escapeHtml(r.stu.father?.name || "-")}</td>
              ${r.marks.map(m => `<td style="padding:2px 0; border:0.6px solid #CBD5E1; text-align:center; font-weight:bold; color:${cellColor(m)}; font-size:6.8px;">${m || ""}</td>`).join("")}
              <td style="padding:2.5px 1px; border:0.6px solid #CBD5E1; text-align:center; font-weight:bold; color:#059669; background:#F0FDF4;">${r.totalP}</td>
              <td style="padding:2.5px 1px; border:0.6px solid #CBD5E1; text-align:center; font-weight:bold; color:#E11D48; background:#FFF1F2;">${r.totalA}</td>
              <td style="padding:2.5px 1px; border:0.6px solid #CBD5E1; text-align:center; font-weight:bold; color:#2563EB; background:#EFF6FF;">${r.totalL}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
      <div style="margin-top:14px; display:flex; justify-content:space-between; font-size:9px; color:#475569;">
        <div>Class Incharge Signature: _______________________</div>
        <div>Principal Signature: _______________________</div>
      </div>
    </div>
  `;
  setTimeout(() => { window.print(); }, 60);
}

function exportMonthlyReportCsv() {
  const data = buildMonthlyReportData();
  if (data.error) { showToast(data.error, "error"); return; }
  if (data.rows.length === 0) { showToast("No students to export", "info"); return; }
  const dayNum = (iso) => parseInt(iso.split("-")[2], 10);
  const header = ["Roll No", "Name", "Father Name", ...data.dates.map(d => String(dayNum(d))), "Total P", "Total A", "Total L"];
  const csvRows = [header];
  data.rows.forEach(r => {
    csvRows.push([r.stu.rollNo || "", r.stu.fullName || "", r.stu.father?.name || "", ...r.marks, r.totalP, r.totalA, r.totalL]);
  });
  const csv = csvRows.map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `monthly_attendance_${data.clsVal.replace(/\s+/g, "_")}_${data.fromIso}_to_${data.toIso}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("Monthly report CSV downloaded!", "success");
}

async function bootstrap() {
  await initIndexedDB();
  students = await loadAllStudents();
  if (students.length === 0) {
    students = createDemoStudents();
    for (const s of students) await persistStudent(s);
  }

  accounts = await loadAllAccounts();
  const existingPinHash = lsGet(STORAGE_KEYS.pin);
  if (accounts.length === 0 && existingPinHash) {
    const defaultPrincipal = {
      id: "acc_principal",
      role: "principal",
      name: "Principal",
      username: "principal",
      pinHash: existingPinHash,
      className: "",
      section: "",
      updatedAt: new Date().toISOString()
    };
    accounts.push(defaultPrincipal);
    await persistAccount(defaultPrincipal);
  }

  attendanceByDate = await loadAllAttendance();
  adjustments = await loadAllAdjustments();
  await seedPoanmaStudentsAndAttendance();
  startLiveClock();

  initSupabaseFromConfig();
  if (supabaseClient) { testSupabaseConnection(false); }
  bindEvents();
  if (window.lucide) lucide.createIcons();

  if (!existingPinHash && accounts.length === 0) {
    showPinScreen("setup");
  } else if (isManuallyLocked()) {
    showPinScreen("unlock_app");
  } else {
    const savedSession = getSavedSession();
    const targetId = savedSession ? savedSession.accountId : null;
    const matchedAcc = (targetId && accounts.find(a => a.id === targetId)) || accounts.find(a => a.role === "principal") || accounts[0] || null;
    currentUser = matchedAcc;
    saveSession(matchedAcc ? matchedAcc.id : "acc_principal");
    document.getElementById("pinOverlay").classList.add("hidden");
    document.getElementById("mainApp").classList.remove("hidden");
    applyRoleUI();
    switchMainView("students");
    renderAll();
  }
}

bootstrap();

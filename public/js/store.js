/**
 * Unified data layer for Attend75.
 * Supports:
 *   1. Cloud Firestore + Google Auth (Firebase v11.0.2 modular ES SDK)
 *   2. Local Demo Mode persisted in localStorage
 *
 * All Firestore writes strictly match firestore.rules field allowlists, types,
 * ranges, enums, and immutable createdAt/uid constraints.
 */
import { firebaseConfig, isFirebaseConfigured } from './firebase-config.js';
import { computeStatus, shiftDate, todayISO } from './calc.js';

const DEMO_STORAGE_KEY = 'attend75_demo_v1';
const FIREBASE_VERSION = '11.0.2';
const FIREBASE_CDN = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;

const state = {
  ready: false,
  configured: isFirebaseConfigured(),
  mode: null, // 'cloud' | 'demo' | null
  syncStatus: 'local', // 'local' | 'syncing' | 'synced' | 'error'
  syncError: '',
  user: null, // { uid, displayName, email, photoURL, defaultTarget, theme }
  subjects: [],
  records: [],
  timetable: {}, // { '0': [...subjectIds], ..., '6': [...subjectIds] }
};

const listeners = new Set();

// Firebase handles (populated lazily only when configured)
let fb = null;
let unsubProfile = null;
let unsubSubjects = null;
let unsubRecords = null;
let unsubTimetable = null;

function notify() {
  const snapshot = getState();
  for (const fn of listeners) {
    try {
      fn(snapshot);
    } catch (err) {
      console.error('Store listener error:', err);
    }
  }
}

function setSyncState(status, error = '') {
  state.syncStatus = status;
  state.syncError = error;
}

export function getState() {
  const ttCopy = {};
  for (const [k, v] of Object.entries(state.timetable || {})) {
    ttCopy[k] = Array.isArray(v) ? [...v] : [];
  }
  return {
    ready: state.ready,
    configured: state.configured,
    mode: state.mode,
    syncStatus: state.syncStatus,
    syncError: state.syncError,
    user: state.user ? { ...state.user } : null,
    subjects: state.subjects.map((s) => ({ ...s })),
    records: state.records.map((r) => ({ ...r })),
    timetable: ttCopy,
  };
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// ---------------------------------------------------------------------------
// Sanitizers (guarantee strict firestore.rules compliance)
// ---------------------------------------------------------------------------

function clampCount(val) {
  const n = Math.floor(Number(val) || 0);
  return Math.min(20, Math.max(0, n));
}

function clampTarget(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 75;
  return Math.min(100, Math.max(1, n));
}

function sanitizeTheme(theme) {
  return ['system', 'light', 'dark'].includes(theme) ? theme : 'system';
}

function sanitizeHexColor(color) {
  const str = String(color || '').trim();
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(str)) {
    return str;
  }
  return '#4f46e5';
}

function sanitizePhotoURL(url) {
  const str = String(url || '').trim().slice(0, 1024);
  if (str === '' || str.startsWith('https://') || str.startsWith('http://')) {
    return str;
  }
  return '';
}

function isValidEmail(email) {
  return (
    typeof email === 'string' &&
    email.length <= 254 &&
    /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email)
  );
}

function sanitizeDateISO(iso) {
  const str = String(iso || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    throw new Error('Invalid date format. Expected YYYY-MM-DD.');
  }
  return str;
}

function recordDocId(date, subjectId) {
  return `${date}_${subjectId}`;
}

// ---------------------------------------------------------------------------
// Demo Mode (localStorage)
// ---------------------------------------------------------------------------

function createStarterDemoData() {
  const now = new Date().toISOString();
  const subjects = [
    { id: 'math', name: 'Mathematics', code: 'MATH101', color: '#4f46e5', target: 75, archived: false, createdAt: now, updatedAt: now },
    { id: 'phys', name: 'Physics', code: 'PHY102', color: '#0ea5e9', target: 75, archived: false, createdAt: now, updatedAt: now },
    { id: 'cs', name: 'Computer Science', code: 'CS104', color: '#10b981', target: 75, archived: false, createdAt: now, updatedAt: now },
    { id: 'eng', name: 'English Literature', code: 'ENG101', color: '#f59e0b', target: 75, archived: false, createdAt: now, updatedAt: now },
    { id: 'chem', name: 'Chemistry Lab', code: 'CHM103', color: '#ec4899', target: 75, archived: false, createdAt: now, updatedAt: now },
  ];

  const today = todayISO();
  const makeRec = (daysAgo, subjectId, p, a, c = 0, note = '') => {
    const date = shiftDate(today, -daysAgo);
    return {
      id: recordDocId(date, subjectId),
      date,
      subjectId,
      status: computeStatus(p, a, c) === 'unmarked' ? 'cancelled' : computeStatus(p, a, c),
      presentCount: p,
      absentCount: a,
      cancelledCount: c,
      note,
      updatedAt: now,
    };
  };

  const records = [
    makeRec(6, 'math', 1, 0),
    makeRec(6, 'phys', 1, 0),
    makeRec(6, 'cs', 1, 0),
    makeRec(5, 'math', 1, 0),
    makeRec(5, 'eng', 0, 1, 0, 'Missed morning lecture'),
    makeRec(5, 'chem', 2, 0, 0, 'Double lab session'),
    makeRec(4, 'phys', 0, 1),
    makeRec(4, 'cs', 1, 0),
    makeRec(4, 'eng', 1, 0),
    makeRec(3, 'math', 0, 1),
    makeRec(3, 'phys', 1, 0),
    makeRec(3, 'cs', 0, 0, 1, 'Instructor on leave'),
    makeRec(2, 'eng', 0, 1),
    makeRec(2, 'chem', 1, 0),
    makeRec(2, 'math', 1, 0),
    makeRec(1, 'phys', 1, 0),
    makeRec(1, 'cs', 1, 0),
    makeRec(0, 'math', 1, 0),
  ];

  return {
    user: {
      uid: 'demo-local-user',
      displayName: 'Demo Student',
      email: 'demo@attend75.local',
      photoURL: '',
      defaultTarget: 75,
      theme: 'system',
    },
    subjects,
    records,
  };
}

function loadDemoData() {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.user && Array.isArray(parsed.subjects) && Array.isArray(parsed.records)) {
        return parsed;
      }
    }
  } catch {
    // Fall back to starter data if storage is unavailable or corrupted
  }
  const starter = createStarterDemoData();
  saveDemoData(starter);
  return starter;
}

function saveDemoData(data) {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota / privacy mode errors
  }
}

function sanitizeTimetableIds(ids) {
  if (!Array.isArray(ids)) return [];
  const seen = new Set();
  const out = [];
  for (const id of ids) {
    const str = String(id || '').trim().slice(0, 128);
    if (!str || seen.has(str)) continue;
    seen.add(str);
    out.push(str);
    if (out.length >= 40) break;
  }
  return out;
}

function sanitizeDay(day) {
  const n = Math.floor(Number(day));
  if (!Number.isFinite(n) || n < 0 || n > 6) {
    throw new Error('Day must be between 0 (Sun) and 6 (Sat).');
  }
  return n;
}

function persistCurrentDemo() {
  if (state.mode !== 'demo') return;
  saveDemoData({
    user: state.user,
    subjects: state.subjects,
    records: state.records,
    timetable: state.timetable || {},
  });
}

export function enterDemoMode() {
  clearCloudListeners();
  const data = loadDemoData();
  state.mode = 'demo';
  setSyncState('local', '');
  state.user = data.user;
  state.subjects = data.subjects;
  state.records = data.records;
  state.timetable = data.timetable && typeof data.timetable === 'object' ? data.timetable : {};
  state.ready = true;
  notify();
}

// ---------------------------------------------------------------------------
// Firebase Lazy Loader & Listeners
// ---------------------------------------------------------------------------

async function loadFirebase() {
  if (fb) return fb;
  const [appMod, authMod, fsMod] = await Promise.all([
    import(`${FIREBASE_CDN}/firebase-app.js`),
    import(`${FIREBASE_CDN}/firebase-auth.js`),
    import(`${FIREBASE_CDN}/firebase-firestore.js`),
  ]);

  const app = appMod.getApps().length
    ? appMod.getApp()
    : appMod.initializeApp(firebaseConfig);
  const auth = authMod.getAuth(app);
  const db = fsMod.getFirestore(app);

  fb = { app, auth, db, authMod, fsMod };
  return fb;
}

function clearCloudListeners() {
  if (unsubProfile) { unsubProfile(); unsubProfile = null; }
  if (unsubSubjects) { unsubSubjects(); unsubSubjects = null; }
  if (unsubRecords) { unsubRecords(); unsubRecords = null; }
  if (unsubTimetable) { unsubTimetable(); unsubTimetable = null; }
}

async function ensureUserProfile(authUser) {
  const { db, fsMod } = await loadFirebase();
  const ref = fsMod.doc(db, 'users', authUser.uid);
  const snap = await fsMod.getDoc(ref);

  if (!snap.exists()) {
    const payload = {
      uid: authUser.uid,
      displayName: String(authUser.displayName || 'Student').slice(0, 120),
      photoURL: sanitizePhotoURL(authUser.photoURL),
      defaultTarget: 75,
      theme: 'system',
      createdAt: fsMod.serverTimestamp(),
      updatedAt: fsMod.serverTimestamp(),
    };
    if (isValidEmail(authUser.email)) {
      payload.email = authUser.email;
    }
    await fsMod.setDoc(ref, payload);
  }
}

function startCloudListeners(authUser) {
  clearCloudListeners();
  const { db, fsMod } = fb;
  const uid = authUser.uid;
  setSyncState('syncing', '');

  const onErr = (label) => (err) => {
    console.error(`${label} snapshot error:`, err);
    setSyncState('error', err?.message || 'Sync failed');
    notify();
  };

  const profileRef = fsMod.doc(db, 'users', uid);
  unsubProfile = fsMod.onSnapshot(
    profileRef,
    (snap) => {
      setSyncState('synced', '');
      if (snap.exists()) {
        const d = snap.data();
        state.user = {
          uid: d.uid,
          displayName: d.displayName || authUser.displayName || 'Student',
          email: d.email || authUser.email || '',
          photoURL: d.photoURL || authUser.photoURL || '',
          defaultTarget: clampTarget(d.defaultTarget ?? 75),
          theme: sanitizeTheme(d.theme),
        };
      }
      notify();
    },
    onErr('Profile')
  );

  const subjectsRef = fsMod.collection(db, 'users', uid, 'subjects');
  unsubSubjects = fsMod.onSnapshot(
    subjectsRef,
    (snap) => {
      setSyncState('synced', '');
      state.subjects = snap.docs
        .map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
        .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
      notify();
    },
    onErr('Subjects')
  );

  const recordsRef = fsMod.collection(db, 'users', uid, 'records');
  unsubRecords = fsMod.onSnapshot(
    recordsRef,
    (snap) => {
      setSyncState('synced', '');
      state.records = snap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
      notify();
    },
    onErr('Records')
  );

  const ttRef = fsMod.collection(db, 'users', uid, 'timetable');
  unsubTimetable = fsMod.onSnapshot(
    ttRef,
    (snap) => {
      setSyncState('synced', '');
      const next = {};
      for (const docSnap of snap.docs) {
        const d = docSnap.data();
        next[String(docSnap.id)] = sanitizeTimetableIds(d.subjectIds);
      }
      state.timetable = next;
      notify();
    },
    onErr('Timetable')
  );
}

// ---------------------------------------------------------------------------
// Public Auth Lifecycle
// ---------------------------------------------------------------------------

export async function initStore() {
  state.configured = isFirebaseConfigured();

  if (!state.configured) {
    state.ready = true;
    notify();
    return;
  }

  try {
    const { auth, authMod } = await loadFirebase();
    await new Promise((resolve) => {
      let resolved = false;
      authMod.onAuthStateChanged(auth, async (authUser) => {
        if (authUser) {
          state.mode = 'cloud';
          state.user = {
            uid: authUser.uid,
            displayName: authUser.displayName || 'Student',
            email: authUser.email || '',
            photoURL: authUser.photoURL || '',
            defaultTarget: 75,
            theme: 'system',
          };
          try {
            await ensureUserProfile(authUser);
          } catch (err) {
            console.error('Could not ensure user profile:', err);
          }
          startCloudListeners(authUser);
        } else if (state.mode !== 'demo') {
          clearCloudListeners();
          state.mode = null;
          setSyncState('local', '');
          state.user = null;
          state.subjects = [];
          state.records = [];
          state.timetable = {};
        }

        state.ready = true;
        notify();
        if (!resolved) {
          resolved = true;
          resolve();
        }
      });
    });
  } catch (err) {
    console.error('Firebase initialization failed:', err);
    state.configured = false;
    state.ready = true;
    notify();
  }
}

export async function signInGoogle() {
  if (!state.configured) {
    throw new Error('Firebase is not configured yet. Add your config in public/js/firebase-config.js or try Demo Mode.');
  }
  const { auth, authMod } = await loadFirebase();
  const provider = new authMod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    await authMod.signInWithPopup(auth, provider);
  } catch (err) {
    const code = err?.code || '';
    if (code === 'auth/unauthorized-domain') {
      throw new Error(
        `Domain "${location.hostname}" is not authorized in Firebase Auth. Add it in Firebase Console → Authentication → Settings → Authorized domains.`
      );
    }
    if (code === 'auth/popup-blocked') {
      throw new Error('Sign-in popup was blocked by your browser. Please allow popups for this site and try again.');
    }
    if (code === 'auth/popup-closed-by-user') {
      throw new Error('Sign-in window was closed before completing.');
    }
    if (code === 'auth/network-request-failed') {
      throw new Error('Network error during sign-in. Check your connection and try again.');
    }
    throw new Error(err?.message || 'Google Sign-In failed.');
  }
}

export async function signOut() {
  if (state.mode === 'cloud' && fb) {
    clearCloudListeners();
    await fb.authMod.signOut(fb.auth);
  }
  state.mode = null;
  setSyncState('local', '');
  state.user = null;
  state.subjects = [];
  state.records = [];
  state.timetable = {};
  notify();
}

// ---------------------------------------------------------------------------
// Settings / Profile
// ---------------------------------------------------------------------------

export async function saveSettings({ defaultTarget, theme }) {
  if (!state.user) return;
  const nextTarget = defaultTarget !== undefined ? clampTarget(defaultTarget) : clampTarget(state.user.defaultTarget);
  const nextTheme = theme !== undefined ? sanitizeTheme(theme) : sanitizeTheme(state.user.theme);

  if (state.mode === 'demo') {
    state.user = { ...state.user, defaultTarget: nextTarget, theme: nextTheme };
    persistCurrentDemo();
    notify();
    return;
  }

  const { db, fsMod } = await loadFirebase();
  const ref = fsMod.doc(db, 'users', state.user.uid);
  await fsMod.updateDoc(ref, {
    defaultTarget: nextTarget,
    theme: nextTheme,
    updatedAt: fsMod.serverTimestamp(),
  });
}

// ---------------------------------------------------------------------------
// Subjects CRUD
// ---------------------------------------------------------------------------

export async function addSubject({ name, code = '', color = '#4f46e5', target = 75 }) {
  const cleanName = String(name || '').trim().slice(0, 100);
  if (!cleanName) throw new Error('Subject name is required.');
  const cleanCode = String(code || '').trim().slice(0, 20);
  const cleanColor = sanitizeHexColor(color);
  const cleanTarget = clampTarget(target);

  if (state.mode === 'demo') {
    const id = `sub_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    state.subjects.push({
      id,
      name: cleanName,
      code: cleanCode,
      color: cleanColor,
      target: cleanTarget,
      archived: false,
      createdAt: now,
      updatedAt: now,
    });
    state.subjects.sort((a, b) => a.name.localeCompare(b.name));
    persistCurrentDemo();
    notify();
    return id;
  }

  const { db, fsMod } = await loadFirebase();
  const col = fsMod.collection(db, 'users', state.user.uid, 'subjects');
  const docRef = await fsMod.addDoc(col, {
    name: cleanName,
    code: cleanCode,
    color: cleanColor,
    target: cleanTarget,
    archived: false,
    createdAt: fsMod.serverTimestamp(),
    updatedAt: fsMod.serverTimestamp(),
  });
  return docRef.id;
}

export async function updateSubject(subjectId, { name, code = '', color = '#4f46e5', target = 75, archived = false }) {
  const cleanName = String(name || '').trim().slice(0, 100);
  if (!cleanName) throw new Error('Subject name is required.');
  const cleanCode = String(code || '').trim().slice(0, 20);
  const cleanColor = sanitizeHexColor(color);
  const cleanTarget = clampTarget(target);
  const cleanArchived = Boolean(archived);

  if (state.mode === 'demo') {
    const idx = state.subjects.findIndex((s) => s.id === subjectId);
    if (idx === -1) return;
    state.subjects[idx] = {
      ...state.subjects[idx],
      name: cleanName,
      code: cleanCode,
      color: cleanColor,
      target: cleanTarget,
      archived: cleanArchived,
      updatedAt: new Date().toISOString(),
    };
    state.subjects.sort((a, b) => a.name.localeCompare(b.name));
    persistCurrentDemo();
    notify();
    return;
  }

  const { db, fsMod } = await loadFirebase();
  const ref = fsMod.doc(db, 'users', state.user.uid, 'subjects', subjectId);
  // Never include createdAt in updateDoc (immutable in firestore.rules)
  await fsMod.updateDoc(ref, {
    name: cleanName,
    code: cleanCode,
    color: cleanColor,
    target: cleanTarget,
    archived: cleanArchived,
    updatedAt: fsMod.serverTimestamp(),
  });
}

export async function deleteSubject(subjectId) {
  if (state.mode === 'demo') {
    state.subjects = state.subjects.filter((s) => s.id !== subjectId);
    state.records = state.records.filter((r) => r.subjectId !== subjectId);
    persistCurrentDemo();
    notify();
    return;
  }

  const { db, fsMod } = await loadFirebase();
  const uid = state.user.uid;
  const subRef = fsMod.doc(db, 'users', uid, 'subjects', subjectId);
  const matching = state.records.filter((r) => r.subjectId === subjectId);

  const batch = fsMod.writeBatch(db);
  batch.delete(subRef);
  for (const r of matching) {
    batch.delete(fsMod.doc(db, 'users', uid, 'records', r.id));
  }
  await batch.commit();
}

// ---------------------------------------------------------------------------
// Attendance Records CRUD
// ---------------------------------------------------------------------------

export async function saveRecord({
  date,
  subjectId,
  presentCount = 0,
  absentCount = 0,
  cancelledCount = 0,
  note = '',
}) {
  const cleanDate = sanitizeDateISO(date);
  const cleanSubjectId = String(subjectId || '').trim().slice(0, 128);
  if (!cleanSubjectId) throw new Error('Subject ID is required.');

  const p = clampCount(presentCount);
  const a = clampCount(absentCount);
  const c = clampCount(cancelledCount);
  const cleanNote = String(note || '').trim().slice(0, 300);

  // Empty record -> delete doc
  if (p === 0 && a === 0 && c === 0 && cleanNote === '') {
    return deleteRecord(cleanDate, cleanSubjectId);
  }

  const rawStatus = computeStatus(p, a, c);
  // Note-only records use 'cancelled' to stay strictly inside firestore.rules status enum
  const status = rawStatus === 'unmarked' ? 'cancelled' : rawStatus;
  const id = recordDocId(cleanDate, cleanSubjectId);

  if (state.mode === 'demo') {
    const idx = state.records.findIndex((r) => r.id === id);
    const next = {
      id,
      date: cleanDate,
      subjectId: cleanSubjectId,
      status,
      presentCount: p,
      absentCount: a,
      cancelledCount: c,
      note: cleanNote,
      updatedAt: new Date().toISOString(),
    };
    if (idx === -1) state.records.push(next);
    else state.records[idx] = next;
    persistCurrentDemo();
    notify();
    return;
  }

  const { db, fsMod } = await loadFirebase();
  const ref = fsMod.doc(db, 'users', state.user.uid, 'records', id);
  await fsMod.setDoc(ref, {
    date: cleanDate,
    subjectId: cleanSubjectId,
    status,
    presentCount: p,
    absentCount: a,
    cancelledCount: c,
    note: cleanNote,
    updatedAt: fsMod.serverTimestamp(),
  });
}

export async function deleteRecord(date, subjectId) {
  const cleanDate = sanitizeDateISO(date);
  const id = recordDocId(cleanDate, subjectId);

  if (state.mode === 'demo') {
    state.records = state.records.filter((r) => r.id !== id);
    persistCurrentDemo();
    notify();
    return;
  }

  const { db, fsMod } = await loadFirebase();
  const ref = fsMod.doc(db, 'users', state.user.uid, 'records', id);
  await fsMod.deleteDoc(ref);
}

export async function bulkSetDateStatus(date, mode, subjectIds = null) {
  const cleanDate = sanitizeDateISO(date);
  const idSet = Array.isArray(subjectIds) && subjectIds.length > 0 ? new Set(subjectIds) : null;
  const active = state.subjects.filter((s) => !s.archived && (!idSet || idSet.has(s.id)));
  if (!active.length) return [];

  // Snapshot previous state for Undo
  const previous = state.records
    .filter((r) => r.date === cleanDate)
    .map((r) => ({ ...r }));

  const isPresent = mode === 'present';
  const p = isPresent ? 1 : 0;
  const a = isPresent ? 0 : 1;
  const status = isPresent ? 'present' : 'absent';

  if (state.mode === 'demo') {
    const now = new Date().toISOString();
    for (const sub of active) {
      const id = recordDocId(cleanDate, sub.id);
      const idx = state.records.findIndex((r) => r.id === id);
      const next = {
        id,
        date: cleanDate,
        subjectId: sub.id,
        status,
        presentCount: p,
        absentCount: a,
        cancelledCount: 0,
        note: '',
        updatedAt: now,
      };
      if (idx === -1) state.records.push(next);
      else state.records[idx] = next;
    }
    persistCurrentDemo();
    notify();
    return previous;
  }

  try {
    const { db, fsMod } = await loadFirebase();
    const uid = state.user.uid;
    const batch = fsMod.writeBatch(db);
    for (const sub of active) {
      const ref = fsMod.doc(db, 'users', uid, 'records', recordDocId(cleanDate, sub.id));
      batch.set(ref, {
        date: cleanDate,
        subjectId: sub.id,
        status,
        presentCount: p,
        absentCount: a,
        cancelledCount: 0,
        note: '',
        updatedAt: fsMod.serverTimestamp(),
      });
    }
    await batch.commit();
    setSyncState('synced', '');
    return previous;
  } catch (err) {
    setSyncState('error', err?.message || 'Save failed');
    notify();
    throw err;
  }
}

export async function clearDateRecords(date) {
  const cleanDate = sanitizeDateISO(date);
  const matching = state.records.filter((r) => r.date === cleanDate).map((r) => ({ ...r }));
  if (!matching.length) return [];

  if (state.mode === 'demo') {
    state.records = state.records.filter((r) => r.date !== cleanDate);
    persistCurrentDemo();
    notify();
    return matching;
  }

  try {
    const { db, fsMod } = await loadFirebase();
    const uid = state.user.uid;
    const batch = fsMod.writeBatch(db);
    for (const r of matching) {
      batch.delete(fsMod.doc(db, 'users', uid, 'records', r.id));
    }
    await batch.commit();
    setSyncState('synced', '');
    return matching;
  } catch (err) {
    setSyncState('error', err?.message || 'Save failed');
    notify();
    throw err;
  }
}

export async function restoreDateRecords(date, previousRecords) {
  const cleanDate = sanitizeDateISO(date);
  const prev = Array.isArray(previousRecords) ? previousRecords : [];

  if (state.mode === 'demo') {
    state.records = state.records.filter((r) => r.date !== cleanDate);
    for (const r of prev) {
      state.records.push({ ...r, id: recordDocId(cleanDate, r.subjectId), date: cleanDate });
    }
    persistCurrentDemo();
    notify();
    return;
  }

  const { db, fsMod } = await loadFirebase();
  const uid = state.user.uid;
  const current = state.records.filter((r) => r.date === cleanDate);
  const batch = fsMod.writeBatch(db);
  for (const r of current) {
    batch.delete(fsMod.doc(db, 'users', uid, 'records', r.id));
  }
  for (const r of prev) {
    const id = recordDocId(cleanDate, r.subjectId);
    const p = clampCount(r.presentCount);
    const a = clampCount(r.absentCount);
    const c = clampCount(r.cancelledCount);
    const rawStatus = computeStatus(p, a, c);
    batch.set(fsMod.doc(db, 'users', uid, 'records', id), {
      date: cleanDate,
      subjectId: String(r.subjectId || '').trim().slice(0, 128),
      status: rawStatus === 'unmarked' ? 'cancelled' : rawStatus,
      presentCount: p,
      absentCount: a,
      cancelledCount: c,
      note: String(r.note || '').trim().slice(0, 300),
      updatedAt: fsMod.serverTimestamp(),
    });
  }
  await batch.commit();
  setSyncState('synced', '');
}

// ---------------------------------------------------------------------------
// Weekly Timetable CRUD
// ---------------------------------------------------------------------------

export async function saveTimetableDay(day, subjectIds) {
  const d = sanitizeDay(day);
  const cleanIds = sanitizeTimetableIds(subjectIds);
  const key = String(d);

  if (state.mode === 'demo') {
    state.timetable = { ...(state.timetable || {}), [key]: cleanIds };
    persistCurrentDemo();
    notify();
    return;
  }

  try {
    const { db, fsMod } = await loadFirebase();
    const ref = fsMod.doc(db, 'users', state.user.uid, 'timetable', key);
    if (cleanIds.length === 0) {
      await fsMod.deleteDoc(ref);
    } else {
      await fsMod.setDoc(ref, {
        day: d,
        subjectIds: cleanIds,
        updatedAt: fsMod.serverTimestamp(),
      });
    }
    setSyncState('synced', '');
  } catch (err) {
    setSyncState('error', err?.message || 'Save failed');
    notify();
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Backup Import & Account Data Deletion
// ---------------------------------------------------------------------------

export async function importBackupJSON(parsed) {
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.subjects) || !Array.isArray(parsed.records)) {
    throw new Error('Invalid backup file. Expected an Attend75 JSON backup.');
  }

  const now = new Date().toISOString();
  const cleanSubjects = parsed.subjects
    .filter((s) => s && s.id && s.name)
    .map((s) => ({
      id: String(s.id).trim().slice(0, 128),
      name: String(s.name).trim().slice(0, 100),
      code: String(s.code || '').trim().slice(0, 20),
      color: sanitizeHexColor(s.color),
      target: clampTarget(s.target ?? 75),
      archived: Boolean(s.archived),
      createdAt: now,
      updatedAt: now,
    }));

  const cleanRecords = parsed.records
    .filter((r) => r && /^\d{4}-\d{2}-\d{2}$/.test(String(r.date || '')) && r.subjectId)
    .map((r) => {
      const p = clampCount(r.presentCount);
      const a = clampCount(r.absentCount);
      const c = clampCount(r.cancelledCount);
      const rawStatus = computeStatus(p, a, c);
      return {
        id: recordDocId(r.date, r.subjectId),
        date: String(r.date),
        subjectId: String(r.subjectId).trim().slice(0, 128),
        status: rawStatus === 'unmarked' ? 'cancelled' : rawStatus,
        presentCount: p,
        absentCount: a,
        cancelledCount: c,
        note: String(r.note || '').trim().slice(0, 300),
        updatedAt: now,
      };
    });

  const cleanTimetable = {};
  if (parsed.timetable && typeof parsed.timetable === 'object') {
    for (let d = 0; d <= 6; d++) {
      const ids = sanitizeTimetableIds(parsed.timetable[String(d)]);
      if (ids.length) cleanTimetable[String(d)] = ids;
    }
  }

  if (state.mode === 'demo') {
    state.subjects = cleanSubjects.sort((a, b) => a.name.localeCompare(b.name));
    state.records = cleanRecords;
    state.timetable = cleanTimetable;
    persistCurrentDemo();
    notify();
    return { subjects: cleanSubjects.length, records: cleanRecords.length };
  }

  const { db, fsMod } = await loadFirebase();
  const uid = state.user.uid;
  const ops = [];
  for (const s of cleanSubjects) {
    ops.push({
      ref: fsMod.doc(db, 'users', uid, 'subjects', s.id),
      data: {
        name: s.name,
        code: s.code,
        color: s.color,
        target: s.target,
        archived: s.archived,
        createdAt: fsMod.serverTimestamp(),
        updatedAt: fsMod.serverTimestamp(),
      },
    });
  }
  for (const r of cleanRecords) {
    ops.push({
      ref: fsMod.doc(db, 'users', uid, 'records', r.id),
      data: {
        date: r.date,
        subjectId: r.subjectId,
        status: r.status,
        presentCount: r.presentCount,
        absentCount: r.absentCount,
        cancelledCount: r.cancelledCount,
        note: r.note,
        updatedAt: fsMod.serverTimestamp(),
      },
    });
  }
  for (const [dayKey, ids] of Object.entries(cleanTimetable)) {
    ops.push({
      ref: fsMod.doc(db, 'users', uid, 'timetable', dayKey),
      data: {
        day: Number(dayKey),
        subjectIds: ids,
        updatedAt: fsMod.serverTimestamp(),
      },
    });
  }

  // Commit in chunks of 400 (Firestore batch limit is 500)
  for (let i = 0; i < ops.length; i += 400) {
    const batch = fsMod.writeBatch(db);
    for (const op of ops.slice(i, i + 400)) {
      batch.set(op.ref, op.data);
    }
    await batch.commit();
  }
  setSyncState('synced', '');
  return { subjects: cleanSubjects.length, records: cleanRecords.length };
}

export async function deleteAllUserData() {
  if (state.mode === 'demo') {
    try { localStorage.removeItem(DEMO_STORAGE_KEY); } catch {}
    state.subjects = [];
    state.records = [];
    state.timetable = {};
    await signOut();
    return;
  }

  const { db, fsMod } = await loadFirebase();
  const uid = state.user.uid;
  const refs = [];
  for (const s of state.subjects) refs.push(fsMod.doc(db, 'users', uid, 'subjects', s.id));
  for (const r of state.records) refs.push(fsMod.doc(db, 'users', uid, 'records', r.id));
  for (const k of Object.keys(state.timetable || {})) refs.push(fsMod.doc(db, 'users', uid, 'timetable', k));
  refs.push(fsMod.doc(db, 'users', uid));

  for (let i = 0; i < refs.length; i += 400) {
    const batch = fsMod.writeBatch(db);
    for (const ref of refs.slice(i, i + 400)) {
      batch.delete(ref);
    }
    await batch.commit();
  }
  await signOut();
}

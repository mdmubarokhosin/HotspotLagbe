// ============================================================
// Hotspot Lagbe — Firebase Realtime Database layer
// ------------------------------------------------------------
// The ENTIRE system database lives in ONE Realtime Database tree:
//   hotspot_lagbe/db  ->  the full DB object (see store.ts)
//
// IMPORTANT (PROJECT_RULES.md §2):
//   • Firestore is FORBIDDEN — Realtime Database ONLY.
//   • The demo accounts auto-seed into RTDB on the very first
//     load when the tree is empty; the owner edits everything
//     afterwards from Firebase Console / Admin Panel.
//   • Persistence: write-through with debounce; remote value
//     events keep every browser/device in sync live.
// ============================================================
import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app'
import {
  getDatabase, ref, get, set, update, remove, onValue,
  type Database,
} from 'firebase/database'

// Owner-provided Firebase config (servicebd project)
const firebaseConfig = {
  apiKey: 'AIzaSyBoeqjFBDWnPyknat0u-ZjNB-pMO5iiG8Q',
  authDomain: 'servicebd.firebaseapp.com',
  databaseURL: 'https://servicebd-default-rtdb.firebaseio.com',
  projectId: 'servicebd',
  storageBucket: 'servicebd.firebasestorage.app',
  messagingSenderId: '388701749883',
  appId: '1:388701749883:web:6a396e03e769db0a0fd8de',
  measurementId: 'G-E09L9Z3SMR',
}

export const RTDB_ROOT = 'hotspot_lagbe/db'

let app: FirebaseApp | null = null
let dbRef: Database | null = null

function rtdb(): Database | null {
  if (typeof window === 'undefined') return null
  if (dbRef) return dbRef
  try {
    app = getApps().length ? getApp() : initializeApp(firebaseConfig)
    dbRef = getDatabase(app)
    return dbRef
  } catch (e) {
    console.error('[rtdb] init failed', e)
    return null
  }
}

/** RTDB rejects `undefined` values — round-trip JSON to sanitize. */
function sanitize<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T
}

export async function rtdbGet(): Promise<unknown | null> {
  const d = rtdb()
  if (!d) return null
  try {
    const snap = await get(ref(d, RTDB_ROOT))
    return snap.exists() ? snap.val() : null
  } catch (e) {
    console.error('[rtdb] get failed', e)
    return null
  }
}

export async function rtdbPut(value: unknown): Promise<boolean> {
  const d = rtdb()
  if (!d) return false
  try {
    await set(ref(d, RTDB_ROOT), sanitize(value))
    return true
  } catch (e) {
    console.error('[rtdb] put failed', e)
    return false
  }
}

/** multi-path update — writes ONLY the given top-level collections so
 *  concurrent devices never clobber each other's data. */
export async function rtdbUpdate(partial: Record<string, unknown>): Promise<boolean> {
  const d = rtdb()
  if (!d) return false
  try {
    await update(ref(d, RTDB_ROOT), sanitize(partial))
    return true
  } catch (e) {
    console.error('[rtdb] update failed', e)
    return false
  }
}

export async function rtdbWipe(): Promise<boolean> {
  const d = rtdb()
  if (!d) return false
  try {
    await remove(ref(d, RTDB_ROOT))
    return true
  } catch (e) {
    console.error('[rtdb] wipe failed', e)
    return false
  }
}

/** Live remote sync — fires with the sanitized remote value on every change. */
export function rtdbSubscribe(cb: (remote: unknown) => void): () => void {
  const d = rtdb()
  if (!d) return () => {}
  const un = onValue(ref(d, RTDB_ROOT), snap => {
    cb(snap.exists() ? snap.val() : null)
  }, err => {
    console.error('[rtdb] subscribe denied', err)
  })
  return un
}

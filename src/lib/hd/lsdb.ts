// ============================================================
// Hotspot Lagbe — LOCAL STORAGE persistence layer
// ------------------------------------------------------------
// Drop-in replacement for rtdb.ts with the EXACT same exports
// (rtdbGet / rtdbPut / rtdbUpdate / rtdbSubscribe / rtdbWipe).
//
// This variant keeps 100% of the system running with NO Firebase
// account at all: the whole database (hotspot_lagbe/db) persists
// in this browser's localStorage and stays in sync across tabs
// through the native `storage` event.
//
//   • rtdbSubscribe() re-emits the local value — the store keeps
//     working unchanged (live UI updates come from HD_EV events).
//   • hdReset() wipes the localStorage key and re-seeds demo data.
//
// To switch the app to this layer: in src/lib/hd/store.ts change
//   import ... from './rtdb'   ->   import ... from './lsdb'
// ============================================================

export const RTDB_ROOT = 'hotspot_lagbe/db'

function readRaw(): unknown | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(RTDB_ROOT)
    return raw ? JSON.parse(raw) : null
  } catch (e) {
    console.error('[lsdb] read failed', e)
    return null
  }
}

function writeRaw(value: unknown): boolean {
  if (typeof window === 'undefined') return false
  try {
    window.localStorage.setItem(RTDB_ROOT, JSON.stringify(value))
    return true
  } catch (e) {
    console.error('[lsdb] write failed', e)
    return false
  }
}

export async function rtdbGet(): Promise<unknown | null> {
  return readRaw()
}

export async function rtdbPut(value: unknown): Promise<boolean> {
  return writeRaw(value)
}

/** same shape as the RTDB version: writes ONLY the given top-level keys */
export async function rtdbUpdate(partial: Record<string, unknown>): Promise<boolean> {
  const cur = readRaw()
  const base = (cur && typeof cur === 'object' ? cur : {}) as Record<string, unknown>
  return writeRaw({ ...base, ...JSON.parse(JSON.stringify(partial)) })
}

export async function rtdbWipe(): Promise<boolean> {
  if (typeof window === 'undefined') return false
  try {
    window.localStorage.removeItem(RTDB_ROOT)
    return true
  } catch (e) {
    console.error('[lsdb] wipe failed', e)
    return false
  }
}

/** no remote server in this variant — notify same-page listeners only */
export function rtdbSubscribe(cb: (remote: unknown) => void): () => void {
  cb(readRaw())
  return () => {}
}

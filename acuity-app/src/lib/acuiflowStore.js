// AcuiFlow™ storage on the app's own storage layer.
//
// One shared document per hospital, so staff, charge nurses and leaders all
// see the same state. In local (evaluation) mode AcuiFlow keeps it in this
// browser; with a shared backend (the data service or Firestore) it is one
// record in the `acuiflow` collection, synced live.

import { LOCAL_MODE, listRecords, setRecord, watchDoc } from './backend/index.js'

export const FLOW_COLLECTION = 'acuiflow'
export const FLOW_STORAGE_KEY = 'acuiflow:v1'

/** The record id for a storage key: letters, digits, _ and - only. */
export const flowDocId = (key) => String(key).replace(/[^A-Za-z0-9_-]/g, '_')

function localStore() {
  return {
    async get(key) {
      try { return window.localStorage.getItem(key) } catch { return null }
    },
    async set(key, value) {
      window.localStorage.setItem(key, value)
    },
  }
}

function remoteStore() {
  return {
    async get(key) {
      const items = await listRecords(FLOW_COLLECTION)
      const it = items.find((i) => i.id === flowDocId(key))
      return it?.data?.value ?? null
    },
    async set(key, value) {
      await setRecord(FLOW_COLLECTION, flowDocId(key), { value })
    },
    subscribe(key, onValue) {
      return watchDoc(FLOW_COLLECTION, flowDocId(key), (data) => onValue(data?.value ?? null), (e) => console.error('AcuiFlow sync', e))
    },
  }
}

let shared = null
/** The storage adapter AcuiFlow uses inside Acuitas. */
export function appFlowStorage() {
  if (!shared) shared = LOCAL_MODE ? localStore() : remoteStore()
  return shared
}

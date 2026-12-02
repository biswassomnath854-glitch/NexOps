import { useSyncExternalStore } from 'react'

let labels = new Map()
const listeners = new Set()

function emit() {
  listeners.forEach((listener) => listener())
}

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function getSnapshot() {
  return labels
}

/**
 * Registers a human-readable breadcrumb label for a dynamic route segment (e.g., UUID).
 */
export function setBreadcrumbLabel(segment, label) {
  if (!segment || !label) return
  const key = String(segment).toLowerCase()
  if (labels.get(key) === label) return
  const next = new Map(labels)
  next.set(key, label)
  labels = next
  emit()
}

/**
 * React hook returning the registered breadcrumb label for a segment if available.
 */
export function useBreadcrumbLabels() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

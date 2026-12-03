"use client"

/* "A photo is loading": shrinking a phone photo and reading it (MobileNet, the local vision model) can take up to
   half a minute, and the page looks frozen meanwhile — so every photo button and Clue say that it's loading. */

import { useSyncExternalStore } from "react"

let jobs = 0
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())

/** Runs one photo job; `usePhotoBusy()` is true until it ends (nested jobs count once). */
export async function whilePhotoLoads<T>(job: () => T | Promise<T>): Promise<T> {
  jobs++
  emit()
  try {
    return await job()
  } finally {
    jobs--
    emit()
  }
}

export const usePhotoBusy = () =>
  useSyncExternalStore(
    (cb) => {
      subs.add(cb)
      return () => subs.delete(cb)
    },
    () => jobs > 0,
    () => false
  )

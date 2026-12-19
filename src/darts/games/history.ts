/** Undo support for immutable game states: the current state plus every earlier one. */
export interface History<T> {
  present: T
  past: T[]
}

export const startHistory = <T>(state: T): History<T> => ({ present: state, past: [] })

export const record = <T>(h: History<T>, next: T): History<T> => ({ present: next, past: [...h.past, h.present] })

export const canUndo = <T>(h: History<T>): boolean => h.past.length > 0

export function undo<T>(h: History<T>): History<T> {
  if (!canUndo(h)) return h
  return { present: h.past[h.past.length - 1]!, past: h.past.slice(0, -1) }
}

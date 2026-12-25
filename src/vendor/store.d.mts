export function createStore<T>(initial: () => T): {
  getState: () => T
  setState: (change: Partial<T>) => void
  subscribe: (cb: () => void) => () => void
}

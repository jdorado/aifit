import { useEffect, useRef } from 'react'

// Android's back button (and the browser's) closes the top open layer (a
// sheet, an exercise's detail, a tab other than the workout) instead of
// leaving the app. Each open layer holds one history entry.
type Layer = { close: () => void }

const stack: Layer[] = []
let ignoredPops = 0
let pendingBacks = 0

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', (event) => {
    if (ignoredPops > 0) {
      ignoredPops -= 1
      return
    }
    const layer = stack.pop()
    if (layer) {
      layer.close()
      return
    }
    // An entry left over from before a reload: step past it.
    if ((event.state as { aifitLayer?: boolean } | null)?.aifitLayer) window.history.back()
  })
}

/** While `open`, the back button runs `close` instead of leaving the app. */
export const useBackClose = (open: boolean, close: () => void) => {
  const closeRef = useRef(close)
  closeRef.current = close

  useEffect(() => {
    if (!open) return
    const layer: Layer = { close: () => closeRef.current() }
    stack.push(layer)
    window.history.pushState({ aifitLayer: true }, '')
    return () => {
      const index = stack.indexOf(layer)
      if (index < 0) return // closed by the back button: its entry is already gone
      stack.splice(index, 1)
      // Closed from the app: drop its entry. Layers closed together go back once.
      pendingBacks += 1
      if (pendingBacks > 1) return
      queueMicrotask(() => {
        const count = pendingBacks
        pendingBacks = 0
        ignoredPops += 1
        window.history.go(-count)
      })
    }
  }, [open])
}

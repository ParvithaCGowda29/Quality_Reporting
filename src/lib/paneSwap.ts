// Pane swapping (30 Nov 2026, per user: match RFQ_automation's look and feel): the swap action lives in App's
// Shell; each pane header renders a PaneGrip that calls it through this context.
import { createContext, useContext } from 'react'

export type PaneId = 'rail' | 'mid' | 'right'
export type PaneOrder = [PaneId, PaneId, PaneId]
export const DEFAULT_PANE_ORDER: PaneOrder = ['rail', 'mid', 'right']
export const PANE_ORDER_KEY = 'qr-pane-order-v1'
export const PANE_HINT_KEY = 'qr-pane-hint-v1'

export const asPaneOrder = (v: unknown): PaneOrder =>
  Array.isArray(v) && v.length === 3 && (['rail', 'mid', 'right'] as PaneId[]).every(p => v.includes(p))
    ? [...v] as PaneOrder : [...DEFAULT_PANE_ORDER]

export const readPaneOrder = (): PaneOrder => {
  try { return asPaneOrder(JSON.parse(localStorage.getItem(PANE_ORDER_KEY) ?? 'null')) } catch { return asPaneOrder(null) }
}

export const swapPanes = (order: PaneOrder, source: PaneId, target: PaneId): PaneOrder => {
  const next = [...order] as PaneOrder
  const a = next.indexOf(source), b = next.indexOf(target)
  next[a] = target; next[b] = source
  return next
}

export const canArrange = () => matchMedia('(min-width: 861px)').matches
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Props for a pane's header: makes it the drag handle (pointer) and the Alt+Left/Right target (keyboard). */
export const paneHeaderProps = {
  tabIndex: 0,
  title: 'Drag this header to swap panes. Or press Alt + Left/Right.',
  'data-pane-handle': '',
} as const

export const PaneSwapContext = createContext<{ swapPane: (id: PaneId) => void }>({ swapPane: () => {} })
export const usePaneSwap = () => useContext(PaneSwapContext)

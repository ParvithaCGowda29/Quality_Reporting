// The swap grip in every pane header: one click moves the pane one place left (leftmost wraps to the far right).
import { usePaneSwap, type PaneId } from '../lib/paneSwap'

const SwapIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path stroke="none" d="M0 0h24v24H0z" fill="none" />
    <path d="M3 4a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4" />
    <path d="M15 16a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4" />
    <path d="M21 11v-3a2 2 0 0 0 -2 -2h-6l3 3m0 -6l-3 3" />
    <path d="M3 13v3a2 2 0 0 0 2 2h6l-3 -3m0 6l3 -3" />
  </svg>
)

export function PaneGrip({ pane }: { pane: PaneId }) {
  const { swapPane } = usePaneSwap()
  return (
    <button className="icon-btn sm pane-swap" onClick={() => swapPane(pane)}
      aria-label="Swap this pane one place left" title="Swap pane left"><SwapIcon /></button>
  )
}

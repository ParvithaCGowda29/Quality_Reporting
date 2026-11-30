import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { setUi, useUi } from './lib/store'
import { navigate, usePath } from './lib/route'
import { SkillsRail, TopBar } from './components/shell'
import { AssistantPane } from './components/AssistantPane'
import { ResultsPane } from './components/ResultsPane'
import { Icon } from './components/ui'
import { PaneGrip } from './components/PaneGrip'
import {
  PaneSwapContext, canArrange, paneHeaderProps, readPaneOrder, reducedMotion, swapPanes,
  PANE_HINT_KEY, PANE_ORDER_KEY, type PaneId, type PaneOrder,
} from './lib/paneSwap'
import { SKILLS } from './skills/skills.config.ts'
import { RUNS } from './skills/output.config.ts'
import { useTask } from './skills/task'
import { LoginPage } from './features/login/LoginPage'
import { useSession } from './features/login/session'

export default function App() {
  const path = usePath()
  const session = useSession()
  // /login is public and has no shell; every other route needs a session (else /login?next=<where you were going>).
  const redirect = path === '/login' ? (session ? '/' : null) : session ? null : `/login?next=${encodeURIComponent(location.pathname + location.search + location.hash)}`
  useEffect(() => { if (redirect) navigate(redirect, { replace: true }) }, [redirect])
  if (redirect) return null
  if (path === '/login') return <LoginPage />
  return <Shell />
}

/* Position widths (not pane widths): the middle column keeps the assistant's one clamped width, so a swap moves
   panes between the three existing widths instead of resizing anything. A collapsed pane is its 56px rail. */
const POS_W = ['minmax(0, 1fr)', 'clamp(320px, 32vw, 480px)', 'minmax(0, 1fr)']

/** One shell: top bar, then SKILLS · BuLLM Assistant · RESULTS & EDITS, swappable like RFQ_automation. */
function Shell() {
  const theme = useUi(s => s.theme)
  const drawer = useUi(s => s.drawer)
  const shell = useUi(s => s.shell)
  const skill = useTask(s => SKILLS[s.skill]?.name)
  // During an OUTPUT run the header tracks it: "Skill - current sub-skill".
  const runTitle = useTask(s => {
    if (!s.run) return null
    const def = RUNS[SKILLS[s.run.skill]?.id]
    if (!def) return null
    if (s.run.phase === 'done') return `${def.name} - Complete`
    return `${def.name} - ${def.subs[Math.min(s.run.sub, def.subs.length - 1)].name}`
  })
  useEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  useEffect(() => {
    if (!drawer) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setUi({ drawer: null }) }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [drawer])

  /* ---- Pane swapping (30 Nov 2026, per user: RFQ_automation's exact behaviour) - drag a pane by its header
     (ghost, live reorder, settle animation), click the grip to move one place left (leftmost wraps),
     Alt+Left/Right on a focused header, order saved in this browser, one-time hint, reduced-motion respected. */
  const [arrange, setArrange] = useState(canArrange)
  useEffect(() => {
    const mq = matchMedia('(min-width: 861px)')
    const on = () => setArrange(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  const [paneOrder, setPaneOrder] = useState<PaneOrder>(readPaneOrder)
  const orderRef = useRef(paneOrder)
  orderRef.current = paneOrder
  const persistOrder = (next: PaneOrder) => {
    orderRef.current = next
    setPaneOrder(next)
    try { localStorage.setItem(PANE_ORDER_KEY, JSON.stringify(next)) } catch { /* layout still works with storage blocked */ }
  }
  const mainRef = useRef<HTMLDivElement>(null)
  const gesture = useRef<{
    source: PaneId; x: number; y: number; lastX: number; lastY: number
    moving: boolean; home: PaneOrder; ghost?: HTMLDivElement; homeRect?: DOMRect
  } | null>(null)
  const [drag, setDrag] = useState<PaneId | null>(null)
  const [hint, setHint] = useState<{ x: number; y: number } | null>(null)
  const hintDone = () => {
    try { localStorage.setItem(PANE_HINT_KEY, 'done') } catch { /* storage blocked */ }
    setHint(null)
  }
  const collapsedPane = (p: PaneId) => (p === 'rail' && shell.nav) || (p === 'mid' && shell.assistant)
  const paneCols = paneOrder.map((id, i) => collapsedPane(id) ? '56px' : POS_W[i]).join(' ')

  /** Neighbours glide aside in real time: FLIP-animate the panes around an order change. */
  const glide = (mutate: () => void) => {
    const el = mainRef.current
    if (!el || reducedMotion()) { mutate(); return }
    const slots = Array.from(el.querySelectorAll<HTMLElement>('[data-layout-pane]'))
    const before = new Map(slots.map(s => [s, s.getBoundingClientRect()]))
    flushSync(mutate)
    for (const s of slots) {
      const b = before.get(s)!
      const a = s.getBoundingClientRect()
      const dx = b.left - a.left, dy = b.top - a.top
      if (dx || dy) s.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.6,.2,1)' })
    }
  }

  /** Which visual column a client x lands in, from the committed layout (never the mid-glide positions),
      so a live reorder cannot oscillate while panes are still gliding. */
  const columnAt = (clientX: number): number => {
    const el = mainRef.current
    if (!el) return 0
    const cur = orderRef.current
    const rect = el.getBoundingClientRect()
    const cs = getComputedStyle(el)
    const gap = parseFloat(cs.columnGap) || 12
    const padL = parseFloat(cs.paddingLeft) || 12
    const total = el.clientWidth - padL - (parseFloat(cs.paddingRight) || 12) - 2 * gap
    const widths = cur.map((id, i) => collapsedPane(id) ? 56 : i === 1 ? Math.min(480, Math.max(320, 0.32 * window.innerWidth)) : 0)
    const rest = widths.filter(w => w === 0).length
    const flex = Math.max(0, (total - widths.reduce((a, b) => a + b, 0)) / Math.max(1, rest))
    let x = rect.left + padL
    for (let i = 0; i < cur.length; i++) {
      const w = widths[i] || flex
      if (clientX < x + w + gap / 2) return i
      x += w + gap
    }
    return cur.length - 1
  }

  const startGhost = (g: NonNullable<typeof gesture.current>) => {
    const slot = mainRef.current?.querySelector<HTMLElement>(`[data-layout-pane="${g.source}"]`)
    if (!slot) return
    const rect = slot.getBoundingClientRect()
    const ghost = document.createElement('div')
    ghost.className = 'pane-ghost'
    ghost.setAttribute('aria-hidden', 'true')
    ghost.appendChild(slot.cloneNode(true))
    Object.assign(ghost.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` })
    document.body.appendChild(ghost)
    slot.dataset.dropSlot = ''
    g.ghost = ghost
    g.homeRect = rect
  }
  const cleanupGhost = (g: NonNullable<typeof gesture.current>) => {
    g.ghost?.remove()
    mainRef.current?.querySelector(`[data-layout-pane="${g.source}"]`)?.removeAttribute('data-drop-slot')
    g.ghost = undefined
  }
  /** Drop, Esc or pointer cancel: the ghost slides into its slot and settles in ~220 ms (ease-out);
      cancelling glides the order back home first. */
  const settle = (g: NonNullable<typeof gesture.current>, cancel: boolean) => {
    const ghost = g.ghost
    const slot = mainRef.current?.querySelector<HTMLElement>(`[data-layout-pane="${g.source}"]`)
    if (!ghost) { if (slot) slot.removeAttribute('data-drop-slot'); return }
    const changed = orderRef.current.join() !== g.home.join()
    if (cancel && changed) glide(() => persistOrder(g.home))
    if (!cancel && changed) hintDone()
    const rect = slot?.getBoundingClientRect()
    const home = g.homeRect!
    const fromX = g.lastX - g.x, fromY = g.lastY - g.y
    const toX = (rect?.left ?? home.left) - home.left, toY = (rect?.top ?? home.top) - home.top
    if (reducedMotion()) { cleanupGhost(g); return }
    ghost.style.transform = `translate(${fromX}px, ${fromY}px)`
    const anim = ghost.animate(
      [{ transform: `translate(${fromX}px, ${fromY}px)` }, { transform: `translate(${toX}px, ${toY}px)` }],
      { duration: 220, easing: 'cubic-bezier(.2,.6,.2,1)' })
    anim.finished.then(() => cleanupGhost(g), () => cleanupGhost(g))
  }

  /* Esc cancels an in-flight drag (window-level: focus is rarely inside the shell mid-drag). */
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const g = gesture.current
      if (!g) return
      gesture.current = null
      setDrag(null)
      if (g.moving) settle(g, true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* First-use hint: one-time bubble pointing at a grip. It retires forever after "Got it" or the
     first successful swap; "Show me again later" only closes it for this visit. */
  useEffect(() => {
    let shown = false
    const attempt = () => {
      if (shown) return
      try { if (localStorage.getItem(PANE_HINT_KEY) === 'done') { shown = true; return } } catch { /* show */ }
      if (!canArrange()) return
      const grip = mainRef.current?.querySelector('[data-layout-pane="mid"] .pane-swap') ?? mainRef.current?.querySelector('.pane-swap')
      const r = grip?.getBoundingClientRect()
      if (!r || r.width === 0) return
      shown = true
      setHint({ x: r.left + r.width / 2, y: r.bottom + 10 })
    }
    const t = window.setInterval(attempt, 1200)
    attempt()
    return () => window.clearInterval(t)
  }, [])

  /** One click on the grip button swaps the pane one position left (at the left edge it wraps to the far right). */
  const swapPane = (id: PaneId) => {
    const cur = orderRef.current
    const i = cur.indexOf(id)
    if (i < 0) return
    const next = i === 0 ? ([...cur.slice(1), id] as PaneOrder) : swapPanes(cur, id, cur[i - 1])
    glide(() => persistOrder(next))
    hintDone()
  }

  return (
    // data-env="FDE" keeps the shell's blue top-bar accent line (styles.css); there is no Staging view here.
    <div className="app" data-env="FDE">
      <a className="skip" href="#ws-title">Skip to results</a>
      <TopBar />
      <PaneSwapContext.Provider value={{ swapPane }}>
      <div
        ref={mainRef}
        className="shell"
        style={arrange ? { gridTemplateColumns: paneCols } : undefined}
        data-nav={shell.nav ? 'collapsed' : undefined} data-assist={shell.assistant ? 'collapsed' : undefined} data-drawer={drawer ?? undefined}
        data-pane-drag={drag ?? undefined}
        onPointerDownCapture={e => {
          const el = e.target as HTMLElement
          if (!canArrange() || e.button !== 0 || el.closest('button, a, input, textarea, select, [contenteditable="true"]') || !el.closest('[data-pane-handle]')) return
          const source = el.closest<HTMLElement>('[data-layout-pane]')?.dataset.layoutPane as PaneId | undefined
          if (!source) return
          gesture.current = { source, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, moving: false, home: orderRef.current }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={e => {
          const g = gesture.current
          if (!g) return
          if (!g.moving && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 6) return
          if (!g.moving) { g.moving = true; startGhost(g); setDrag(g.source) }
          g.lastX = e.clientX; g.lastY = e.clientY
          e.preventDefault()
          if (g.ghost) g.ghost.style.transform = `translate(${e.clientX - g.x}px, ${e.clientY - g.y}px)`
          // Live reorder: the dragged pane takes the column the pointer is in; neighbours glide aside.
          const cur = orderRef.current
          const from = cur.indexOf(g.source)
          const to = columnAt(e.clientX)
          if (to !== from) {
            const next = cur.filter(p => p !== g.source) as PaneId[]
            next.splice(to, 0, g.source)
            glide(() => persistOrder(next as PaneOrder))
          }
        }}
        onPointerUp={e => {
          const g = gesture.current
          gesture.current = null
          setDrag(null)
          if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
          if (g?.moving) { g.lastX = e.clientX; g.lastY = e.clientY; settle(g, false) }
        }}
        onPointerCancel={() => {
          const g = gesture.current
          gesture.current = null
          setDrag(null)
          if (g?.moving) settle(g, true)
        }}
        onLostPointerCapture={() => {
          const g = gesture.current
          gesture.current = null
          setDrag(null)
          if (g?.moving) settle(g, true)
        }}
        onKeyDown={e => {
          if (e.key === 'Escape') {
            const g = gesture.current
            gesture.current = null
            setDrag(null)
            if (g?.moving) settle(g, true)
            return
          }
          if (!canArrange() || !e.altKey || !['ArrowLeft', 'ArrowRight'].includes(e.key) || !(e.target as HTMLElement).matches('[data-pane-handle]')) return
          const source = (e.target as HTMLElement).closest<HTMLElement>('[data-layout-pane]')?.dataset.layoutPane as PaneId | undefined
          if (!source) return
          const cur = orderRef.current
          const target = cur[cur.indexOf(source) + (e.key === 'ArrowLeft' ? -1 : 1)]
          if (target) { e.preventDefault(); glide(() => persistOrder(swapPanes(cur, source, target))); hintDone() }
        }}
      >
        <div className="shell-slot" style={{ order: paneOrder.indexOf('rail') }} data-layout-pane="rail"><SkillsRail /></div>
        {/* Mounted once for the session, so the conversation survives everything else. */}
        <div className="shell-slot" style={{ order: paneOrder.indexOf('mid') }} data-layout-pane="mid"><AssistantPane /></div>
        {drawer && <button className="drawer-scrim" aria-label="Close panel" onClick={() => setUi({ drawer: null })} />}
        <div className="shell-slot" style={{ order: paneOrder.indexOf('right') }} data-layout-pane="right">
          <section className="shell-pane workspace" aria-labelledby="ws-title">
            <header className="shell-head ws-head" {...paneHeaderProps}>
              <h2 id="ws-title" tabIndex={-1}><Icon name="table" size={13} /><span className="ws-kicker">Results &amp; edits</span>{(runTitle ?? skill) && <span className="ws-title">{runTitle ?? skill}</span>}</h2>
              <PaneGrip pane="right" />
            </header>
            <div className="ws-body"><ResultsPane /></div>
          </section>
        </div>
        {hint && (
          <div className="pane-hint" style={{ left: hint.x, top: hint.y }} role="status">
            <p>Drag a pane by its header, or click its swap icon, to rearrange your workspace.</p>
            <div className="pane-hint-actions">
              <button className="pane-hint-ok" onClick={hintDone}>Got it</button>
              <button className="pane-hint-later" onClick={() => setHint(null)}>Show me again later</button>
            </div>
          </div>
        )}
      </div>
      </PaneSwapContext.Provider>
    </div>
  )
}

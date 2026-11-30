// One store for the current task and the rail's selection, read by all three panes.
import { useSyncExternalStore } from 'react'
import { intake, APPROVED, CANCELLED, type Route, type Task } from './router.ts'
import { runAction, type PfmeaNotes } from './actions'
import { SKILLS } from './skills.config.ts'

/** The backend project everything runs against (saved per browser as `bullmaps-project`). */
export interface Project { id: string; partNumber: string }

/** A skill's OUTPUT run in the right pane: which skill, which sub-skill, and where it stands.
    run = playing (auto subs advance on a timer); hold = waiting on Approve; approved = just approved,
    advancing; done = every sub-skill finished. */
export interface RunState { skill: number; sub: number; phase: 'run' | 'hold' | 'approved' | 'done' }

export interface TaskState {
  task: Task | null
  /** Rail: the active skill (expanded), its open subskill, and the highlighted step. */
  skill: number
  open: boolean
  sub: number | null
  step: number | null
  /** A message a pane posts to the assistant thread (Approve / Cancel in Results & edits). Appended once per id. */
  note?: { id: number; text: string }
  /** + Task: bumps to clear the thread and focus the composer. */
  fresh: number
  project: Project | null
  /** Bumped after every backend change, so panes reload what they show. */
  version: number
  /** The last PFMEA draft's IATF findings and AP warnings (rating edits refresh the warnings). */
  pfmeaNotes?: PfmeaNotes
  /** The skill run playing in the OUTPUT pane, or null when the pane shows a task / the waiting state. */
  run: RunState | null
}

const savedProject = (() => { try { return JSON.parse(localStorage.getItem('bullmaps-project') ?? 'null') as Project | null } catch { return null } })()
let state: TaskState = { task: null, skill: 0, open: true, sub: 0, step: null, fresh: 0, project: savedProject, version: 0, run: null }
const subs = new Set<() => void>()
const set = (p: Partial<TaskState>) => { state = { ...state, ...p }; subs.forEach(f => f()) }
export const useTask = <T,>(pick: (s: TaskState) => T) =>
  useSyncExternalStore(cb => { subs.add(cb); return () => { subs.delete(cb) } }, () => pick(state))
export const getTask = () => state

const focus = (r?: Route) => r ? { skill: r.skill, open: true, sub: r.sub, step: r.step } : {}

export function setProject(project: Project | null) {
  try { localStorage.setItem('bullmaps-project', JSON.stringify(project)) } catch { /* storage blocked */ }
  set({ project, pfmeaNotes: undefined, version: state.version + 1 })
}
export const refresh = () => set({ version: state.version + 1 })
export const setPfmeaNotes = (pfmeaNotes: PfmeaNotes) => set({ pfmeaNotes })

/** Runs the approved task's real action and reloads the panes. */
async function run(task: Task): Promise<string> {
  const out = await runAction(task, state.project?.id, setPfmeaNotes)
  refresh()
  return out
}

/** The assistant's turn: run the router and move the rail to the skill that picked the task up. Approval runs the action. */
export async function sendToRouter(text: string): Promise<string> {
  const before = state.task?.phase
  const { task, reply } = intake(text, state.task)
  set({ task, run: null, ...focus(task?.route) })
  return task?.phase === 'approved' && before === 'approval' ? `${reply}

${await run(task)}` : reply
}

export async function approve() {
  const t = state.task
  if (t?.phase !== 'approval') return
  set({ task: { ...t, phase: 'approved' }, note: { id: Date.now(), text: APPROVED } })
  const out = await run(t)
  set({ note: { id: Date.now(), text: out } })
}

/** Start (or restart) a skill's OUTPUT run at a sub-skill; the rail and right pane follow it. */
export function startRun(i: number, sub = 0) { set({ task: null, run: { skill: i, sub, phase: 'run' }, skill: i, open: true, sub: null, step: null }) }
/** Next sub-skill, or done when the last one finishes. */
export function advanceRun() {
  const r = state.run
  if (!r) return
  if (r.sub + 1 >= SKILLS[r.skill].subskills.length) set({ run: { ...r, phase: 'done' } })
  else set({ run: { ...r, sub: r.sub + 1, phase: 'run' } })
}
/** A human-guided sub-skill's documents are on screen; it now waits on Approve. */
export function holdRun() { const r = state.run; if (r?.phase === 'run') set({ run: { ...r, phase: 'hold' } }) }
/** Approve the human-guided sub-skill; a short beat shows "Approved", then the run advances. */
export function approveRunSub() { const r = state.run; if (r?.phase === 'hold') set({ run: { ...r, phase: 'approved' } }) }
export function stopRun() { if (state.run) set({ run: null }) }
export function cancel() { if (state.task) set({ task: null, note: { id: Date.now(), text: CANCELLED } }) }
export function newTask() { set({ task: null, run: null, step: null, fresh: state.fresh + 1 }) }

export function pickSkill(i: number) { set(state.skill === i ? { open: !state.open } : { skill: i, open: true, sub: null, step: null }) }
/** Stepper selection: opens the skill's context in the other panes. Never toggles, never starts work. */
export function selectSkill(i: number) { if (state.skill !== i) set({ skill: i, open: true, sub: null, step: null }) }
export function selectSub(i: number, j: number) { set({ skill: i, open: true, sub: j, step: null }) }
export function pickSub(i: number) { set({ sub: state.sub === i ? null : i, step: null }) }

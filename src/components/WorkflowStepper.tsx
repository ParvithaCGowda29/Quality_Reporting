// Left pane body: part context, "+ Add files", then numbered accordion skill cards (one open at a time) and the separate
// conditional 8D card. Reads the real task; statuses are never invented or timed.
// Selection (store.skill/sub), expansion (local) and status (from the task) are separate things.
import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { SKILLS } from '../skills/skills.config.ts'
import { RUNS } from '../skills/output.config.ts'
import { BRANCH, FLOW, MAIN_PATH, STATUS_LABEL, idleLine, modelFromTask, subSummary, type Model, type StageMeta, type StageStatus, type StageView } from '../skills/stages.ts'
import { nextInChain } from './OutputPane'
import { PREVIEW } from '../skills/stages.preview.ts'
import { selectSkill, selectSub, setProject, startRun, useTask } from '../skills/task'
import { api } from '../api/client'
import { useLoad } from './SkillPanels'
import bullHead from '../assets/bull-head.png'
import { Icon } from './ui'
import { AddFilesMenu, useFileCount } from './UploadDialog'
import './stepper.css'

const ICON: Record<StageStatus, string> = {
  'not-started': 'circle', running: 'tb-loader', 'waiting-input': 'clock', 'waiting-approval': 'shield', blocked: 'lock',
  complete: 'check', approved: 'shield', returned: 'refresh', failed: 'x',
}
const IDS = SKILLS.map(s => s.id)
const preview = import.meta.env.DEV && new URLSearchParams(location.search).has('qwPreview')
const openable = (id?: string) => MAIN_PATH.some(m => m.id === id && !m.locked)

const Node = ({ s, size = 24 }: { s: StageStatus; size?: number }) =>
  <span className={`qw-node s-${s}`} style={{ width: size, height: size }} aria-hidden><Icon name={ICON[s]} size={size * 0.58} spin={s === 'running'} stroke={2} /></span>

// Skill circles on the rail carry the skill's own icon; status shows through colour (qw-node classes) and the line below.
const SUB_ICON: Record<string, string> = { 'Document Ingestion': 'tb-upload', 'Process Data Capture': 'tb-file-code', 'Part and customer context': 'tb-transform', 'Missing-Data Check': 'tb-search' }

/** Live status per skill, read from the project's backend data (only what exists; nothing inferred). */
async function liveStages(pid: string): Promise<Record<string, StageView>> {
  const [docs, ops, fmea, cps, eds, tasks, audit] = await Promise.all([api.documents(pid), api.operations(pid), api.pfmeaRows(pid), api.cpRows(pid), api.list8d(pid), api.approvalTasks(pid), api.auditTrail(pid)])
  const out: Record<string, StageView> = {}
  const done = (id: string, label: string, status: StageStatus = 'complete') => { out[id] = { status, label } }
  if (docs.length) done('intake', `${docs.length} file${docs.length === 1 ? '' : 's'} uploaded`)
  if (ops.length) done('pfd', `${ops.length} operations`)
  if (fmea.length) done('pfmea', `${fmea.length} rows · ${fmea.filter(r => r.ap === 'H').length} H-AP`)
  if (cps.length) done('cp', `${cps.length} rows`)
  if (eds.length) done('8d', `${eds.length} 8D${eds.length === 1 ? '' : 's'} · ${eds.filter(e => e.status === 'open').length} open`, 'running')
  const pending = tasks.filter(t => t.status === 'pending').length, approved = tasks.filter(t => t.status === 'approved').length
  if (pending) done('approval', `${pending} pending`, 'waiting-approval')
  else if (approved) done('approval', `${approved} approved`, 'approved')
  else if (tasks.length) done('approval', `${tasks[tasks.length - 1].status}`, 'returned')
  const released = audit.filter(a => a.action === 'output.released').length
  if (released) done('output', `${released} exported`)
  return out
}

/** Part context: pick an existing backend project or start one (part number + description). */
function ProjectPicker() {
  const project = useTask(s => s.project)
  const version = useTask(s => s.version)
  const [list, setList] = useState<any[]>([])
  const [part, setPart] = useState(''), [desc, setDesc] = useState(''), [err, setErr] = useState('')
  useEffect(() => { api.listProjects().then(setList, e => setErr(`Backend unreachable: ${e.message}`)) }, [version])
  const start = async (e: FormEvent) => {
    e.preventDefault(); setErr('')
    try { const p = await api.createProject({ partNumber: part.trim(), partDescription: desc.trim() }); setProject({ id: p.id, partNumber: p.partNumber }); setPart(''); setDesc('') }
    catch (x: any) { setErr(x.message) }
  }
  if (project) return (
    <div className="qw-proj on"><span><span className="muted xs">Part</span><strong>{project.partNumber}</strong></span>
      <button type="button" className="btn btn-ghost sm" onClick={() => setProject(null)}>Change</button></div>
  )
  return (
    <form className="qw-proj" onSubmit={start}>
      {list.length > 0 && <select className="select" value="" aria-label="Open a project"
        onChange={e => { const p = list.find(x => x.id === e.target.value); if (p) setProject({ id: p.id, partNumber: p.partNumber }) }}>
        <option value="">Open a project…</option>{list.map(p => <option key={p.id} value={p.id}>{p.partNumber} · {p.partDescription}</option>)}
      </select>}
      <input className="qr-input" placeholder="Part number, e.g. 1801EA300070N" value={part} onChange={e => setPart(e.target.value)} aria-label="Part number" />
      <input className="qr-input" placeholder="Part description" value={desc} onChange={e => setDesc(e.target.value)} aria-label="Part description" />
      <button className="btn btn-primary sm" disabled={!part.trim() || !desc.trim()}>Start</button>
      {err && <p className="qr-err" role="alert">{err}</p>}
    </form>
  )
}

export function WorkflowStepper() {
  const { skill, sub, task, project, run } = useTask(s => s)
  const live = useLoad(liveStages, project?.id).data
  const routed = modelFromTask(task, IDS)
  // Backend data wins once a plan has run; a plan still waiting (input / approval) shows on its stage.
  const model: Model = preview ? PREVIEW : { ...routed, stages: { ...(project && live), ...(task?.phase !== 'approved' && routed.stages) } }
  // With a project, Approval and Output open; the release gate itself is enforced by the backend (export refuses unapproved drafts).
  const unlocked = (m: StageMeta) => !m.locked || !!project
  const selectedId = preview && model.selected ? model.selected : SKILLS[skill]?.id
  const files = useFileCount()
  // The single open card (1-6). The 8D card has its own independent state.
  const [expanded, setExpanded] = useState<string | null>(openable(selectedId) ? selectedId : 'intake')
  const [branchOpen, setBranchOpen] = useState(false)
  // 8D description: a solid card, fixed-position (so nothing in the rail resizes), inside the rail's width, below the card
  // (above it when the bottom of the window is too close).
  const [tip, setTip] = useState<{ left: number; width: number; top?: number; bottom?: number } | null>(null)
  const tipShow = (e: { currentTarget: HTMLElement }) => {
    const r = e.currentTarget.getBoundingClientRect(), pane = e.currentTarget.closest('.qw')!.getBoundingClientRect()
    const below = window.innerHeight - r.bottom > 130
    setTip({ left: pane.left + 10, width: pane.width - 20, ...(below ? { top: r.bottom + 6 } : { bottom: window.innerHeight - r.top + 6 }) })
  }
  useEffect(() => { if (openable(selectedId) || selectedId === 'approval' || selectedId === 'output') setExpanded(selectedId) }, [selectedId])

  // Up/Down move between card headers and sub-skills; Tab still works as usual.
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    const all = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[data-qw]:not([inert] *)')]
    const i = all.indexOf(document.activeElement as HTMLButtonElement)
    if (i < 0) return
    e.preventDefault()
    all[Math.max(0, Math.min(all.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))].focus()
  }

  const card = (m: StageMeta, n: number, branch = false) => {
    const i = IDS.indexOf(m.id), sk = SKILLS[i]
    let v = model.stages[m.id]
    // A live OUTPUT run reports its own progress: done subs, the running one, Approve stops.
    if (run && IDS[run.skill] === m.id && RUNS[m.id]) {
      const subsMap: Record<number, StageStatus> = {}
      sk.subskills.forEach((_, j) => {
        subsMap[j] = run.phase === 'done' || j < run.sub ? 'complete' : j === run.sub ? (run.phase === 'hold' ? 'waiting-approval' : 'running') : 'not-started'
      })
      v = {
        status: run.phase === 'done' ? 'complete' : 'running',
        label: run.phase === 'done' ? 'Complete' : `In progress - ${run.sub + 1} of ${sk.subskills.length} sub-skills`,
        subs: subsMap,
      }
    }
    // The run just finished and the next skill starts only on the user's Next click: show that gate on the next skill.
    if (run?.phase === 'done' && nextInChain(IDS[run.skill]) === m.id && (!v || v.status === 'not-started'))
      v = { ...v, status: 'waiting-approval', label: 'Waiting for your approval' } as typeof v
    const status = v?.status ?? 'not-started'
    const isSel = selectedId === m.id
    const locked = !unlocked(m)
    const isOpen = !locked && (branch ? branchOpen : expanded === m.id)
    const line = v?.label ?? idleLine(m)
    const toggle = () => {
      if (RUNS[m.id]) { startRun(i); if (branch) setBranchOpen(true); else setExpanded(m.id); return }
      selectSkill(i) // shows its context in the other panes; never starts work
      if (locked) return
      if (branch) setBranchOpen(o => !o)
      else setExpanded(isOpen ? null : m.id)
    }
    return (
      <li key={m.id} className={`qw-acc${isOpen ? ' open' : ''}${isSel ? ' sel' : ''}${branch ? ' branch' : ''}${locked ? ' locked' : ''}`}>
        <button type="button" className="qw-head" data-qw aria-expanded={locked ? undefined : isOpen} aria-controls={locked ? undefined : `qw-${m.id}`}
          aria-current={isSel ? 'true' : undefined} aria-disabled={locked || undefined} onClick={toggle}
          {...(branch && { 'aria-describedby': 'qw-tip', onMouseEnter: tipShow, onMouseLeave: () => setTip(null), onFocus: tipShow, onBlur: () => setTip(null) })}>
          <span className={`qw-ico s-${status}${isSel ? ' sel' : ''}`} aria-hidden>
            <Icon name={branch ? 'tb-hexagon' : sk.icon} size={branch ? 22 : 16} stroke={1.8} />{branch && <b>8</b>}
          </span>
          <span className="qw-head-t">
            <span className="qw-name">{branch ? '' : `${n} `}{sk.name}{branch && <span className="qw-badge">Conditional</span>}</span>
            {!(branch && !v) && <span className={`qw-line s-${status}`}>{line}</span>}
          </span>
          {locked ? <span className="qw-lock"><Icon name="lock" size={14} /></span> : <span className="qw-chev"><Icon name="chevron" size={12} /></span>}
        </button>
        {branch && tip && createPortal(
          <div id="qw-tip" role="tooltip" className="qw-tip" style={tip}>
            {m.needs}<span className="tip-note">Can propose PFMEA / Control Plan updates.</span>
          </div>, document.body)}
        {!locked && (
          <div className="qw-collapse">
            <div id={`qw-${m.id}`} className="qw-body" inert={!isOpen}>
              <p className="qw-count">{subSummary(sk.subskills.length, v?.subs)}</p>
              <ol className="qw-subs">
                {sk.subskills.map((ss, j) => {
                  const ssS = v?.subs?.[j] ?? 'not-started'
                  const on = isSel && sub === j
                  const note = m.subNotes?.[j]
                  const right = m.id === 'intake' && j === 0 // "Add files above" sits to the right of Upload
                  return (
                    <li key={ss.name}>
                      <button type="button" className={`qw-sub${on ? ' on' : ''}`} data-qw aria-current={on ? 'true' : undefined} onClick={() => { if (RUNS[m.id]) startRun(i, j); else selectSub(i, j) }}>
                        {ssS === 'not-started' ? <span className="qw-subico" aria-hidden><Icon name={SUB_ICON[ss.name] ?? 'circle'} size={14} /></span> : <Node s={ssS} size={16} />}
                        <span className="qw-sub-t"><span>{ss.name}<span className="sr-only">, {STATUS_LABEL[ssS]}</span></span>
                          {note && !right && <span className="qw-note">{note}</span>}</span>
                        {note && right && <span className="qw-note qw-right">{note}</span>}
                        {RUNS[m.id] && (
                          <span className="qw-mode" title={RUNS[m.id].subs[j]?.human ? 'Human in the loop' : 'Automated'} aria-label={RUNS[m.id].subs[j]?.human ? 'Human in the loop' : 'Automated'}>
                            {RUNS[m.id].subs[j]?.human ? <Icon name="user" size={13} stroke={1.8} /> : <img src={bullHead} alt="" />}
                          </span>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ol>
            </div>
          </div>
        )}
      </li>
    )
  }

  return (
    <div className="qw" onKeyDown={onKey}>
      <ProjectPicker />
      <div className="qw-add">
        <AddFilesMenu />
        <p>PDF, DOCX, XLSX, PPTX, TXT, PNG and ZIP archives</p>
      </div>
      <div className="qw-scroll">
        <ol className="qw-list qw-rail" aria-label="Skills">{MAIN_PATH.map((m, n) => card(m, n + 1))}</ol>
        <div className="qw-branch-head"><span>When a quality issue occurs</span></div>
        <ol className="qw-list" aria-label="Conditional path">{BRANCH.map(m => card(m, 0, true))}</ol>
      </div>
      <footer className="qw-flow" aria-label="Main flow">{FLOW.join(' > ')}</footer>
    </div>
  )
}

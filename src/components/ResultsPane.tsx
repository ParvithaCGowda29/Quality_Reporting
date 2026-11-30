// RESULTS & EDITS body. Before a skill picks a task up: one whole-pane waiting state (large idle Status Mark with a
// document icon, Shiny Text heading). Once the router has a plan, it plays out (ring shrinks, text fades) while the
// task's plan and approval fade in. Approve / Cancel here are the hard stop: nothing publishes or spends before it.
import { useEffect, useRef, useState } from 'react'
import ShinyText from './reactbits/ShinyText'
import StatusMark from './reactbits/StatusMark'
import './reactbits/reactbits.css'
import './results.css'
import { Icon } from './ui'
import { useUi } from '../lib/store'
import { at, type Task } from '../skills/router.ts'
import { approve, cancel, startRun, useTask } from '../skills/task'
import { SkillPanel } from './SkillPanels'
import { SKILLS } from '../skills/skills.config.ts'
import { RUNS } from '../skills/output.config.ts'
import { OutputRun } from './OutputPane'
import { ingest, useAddedFiles } from './UploadDialog'

// Shiny Text parses colour strings (CSS vars do not parse): text token with a soft accent sheen, per theme.
const SHINE = { light: { color: '#0F1B2D', shine: '#006C99' }, dark: { color: '#E6EDF7', shine: '#5B83F2' } }

export function Waiting({ leaving }: { leaving?: boolean }) {
  const s = SHINE[useUi(u => u.theme)]
  return (
    <div className={`rw${leaving ? ' rw-leaving' : ''}`} aria-hidden={leaving || undefined}>
      <div className="rw-mark">
        <StatusMark className="rb-sm" status="pending" color="var(--accent)" size={88} strokeWidth={1.4} dashes={12} />
        <Icon name="tb-file-text" size={30} stroke={1.6} />
      </div>
      <h3 className="rw-title" role="status"><ShinyText className="rb-shiny" text="Waiting for a task" color={s.color} shineColor={s.shine} speed={3.2} delay={1.2} shineWidth={30} /></h3>
      <p className="rw-sub">Start a project with its part number on the left, or ask in the middle.<br />Drafts, approvals and exports open here.</p>
    </div>
  )
}

// Before any task: the added files (scanning -> scanned, RFQ's pattern), the project's panels (or the waiting state),
// then Start ingestion once all scanned: uploads to the backend, then plays the Data Intake run.
function IdlePane() {
  const files = useAddedFiles()
  const project = useTask(s => s.project)
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string[]>([])
  const start = async () => {
    setBusy(true); setErr([])
    try { const failed = await ingest(); if (failed.length) setErr(failed); else startRun(0) }
    catch (e: any) { setErr([e.message]) }
    finally { setBusy(false) }
  }
  return (
    <div className="rw-main">
      {files.length > 0 && (
        <div className="ocard">
          <h3><Icon name="tb-files" size={15} />Uploaded files</h3>
          {files.map(f => (
            <div className="orow" key={f.name}><Icon name="tb-file-text" size={14} /><span className="n">{f.name}</span>
              {f.status === 'scanned'
                ? <span className="m ok" title="Scanned" role="img" aria-label="Scanned"><Icon name="check" size={15} /></span>
                : <span className="m">Scanning...</span>}
            </div>
          ))}
        </div>
      )}
      {project ? <div className="rs"><SkillPanel /></div> : <Waiting />}
      {files.length > 0 && files.every(f => f.status === 'scanned') && (
        <div className="actionbar">
          <div className="hk">{project ? `Files scanned. Data Intake is ready for ${project.partNumber}.` : 'Files scanned. Start a project (part number) on the left to ingest them.'}</div>
          {err.map(m => <p key={m} className="qr-err" role="alert">{m}</p>)}
          <button type="button" className="abtn" disabled={!project || busy} onClick={start} title="Upload the files to Data Intake and start it"><Icon name="bolt" size={16} /> {busy ? 'Uploading…' : 'Start ingestion'}</button>
        </div>
      )}
    </div>
  )
}

export function ResultsPane() {
  const task = useTask(s => s.task)
  const run = useTask(s => s.run)
  // A task is "started" once a skill has a plan for it; a clarifying question alone keeps the waiting state.
  const shown = task && task.phase !== 'clarify' ? task : null
  const [leaving, setLeaving] = useState(false)
  const had = useRef(!!shown)
  useEffect(() => { if (!had.current && shown) setLeaving(true); had.current = !!shown }, [shown])
  useEffect(() => { if (!leaving) return; const t = setTimeout(() => setLeaving(false), 450); return () => clearTimeout(t) }, [leaving])
  // A skill run owns the pane: status + documents per sub-skill, Approve on human-guided steps.
  if (run && RUNS[SKILLS[run.skill]?.id]) return <div className="rw-main"><OutputRun /></div>
  if (!shown) return <IdlePane />
  return (
    <div className="rw-main">
      {leaving && <Waiting leaving />}
      <div className={`rs${leaving ? ' rw-enter' : ''}`}>
        <TaskView task={shown} />
        <SkillPanel />
      </div>
    </div>
  )
}

function TaskView({ task }: { task: Task }) {
  const { skill, sub, step } = at(task.route!)
  const approved = task.phase === 'approved'
  return (
    <>
      <section className="rs-card">
        <h3 className="rs-kicker">Request</h3>
        <p className="rs-request">“{task.request}”</p>
        {task.answer && <p className="rs-answer"><Icon name="tb-pencil" size={13} />{task.answer}</p>}
        <p className="rs-route"><span>{skill.name}</span><Icon name="chevron" size={11} /><span>{sub.name}</span></p>
      </section>

      <section className="rs-card">
        <h3 className="rs-kicker">Plan · {sub.name}</h3>
        <ol className="rs-steps">
          {sub.steps.map(s => (
            <li key={s.name} className={s === step ? 'on' : undefined}>
              <StatusMark className="rb-sm" status="pending" size={16} strokeWidth={1.6} color="var(--accent)" />
              <span className="rs-step"><strong>{s.name}</strong>{s.description && <span>{s.description}</span>}</span>
              {s === step && <span className="rs-tag">Starts here</span>}
            </li>
          ))}
        </ol>
      </section>

      <section className={`rs-card rs-approval${approved ? ' done' : ''}`} aria-live="polite">
        {approved ? <>
          <h3 className="rs-approval-title"><StatusMark className="rb-sm" status="done" size={18} strokeWidth={1.8} color="var(--accent)" doneColor="var(--ok)" />Approved</h3>
          <p className="rs-note">Ran on the Quality Reporting backend: the result is in the assistant thread and below.</p>
        </> : <>
          <h3 className="rs-approval-title"><Icon name="shield" size={16} />Approval needed</h3>
          <p className="rs-note">Nothing runs until you approve this plan. Released documents still need a QE approval.</p>
          <div className="rs-actions">
            <button className="btn btn-secondary" onClick={cancel}>Cancel</button>
            <button className="btn btn-primary" onClick={() => void approve()}><Icon name="check" size={14} />Approve</button>
          </div>
        </>}
      </section>
    </>
  )
}

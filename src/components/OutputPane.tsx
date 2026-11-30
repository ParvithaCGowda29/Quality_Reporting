// OUTPUT body while a skill run plays: one-line status on top, then the sub-skill's documents with
// inline editing (pencil in the card header or straight into the outlined cell). Approve is the only
// action and appears only on human-guided sub-skills; automated sub-skills move on by themselves.
// Content: skills/output.config.ts. Progress lives in the task store so the rail tracks it too.
import { Fragment, useEffect, useRef, useState } from 'react'
import { Icon } from './ui'
import { getRunCfg, type Block, type Cell, type RunCard, type RunSkill } from '../skills/output.config.ts'
import { DownloadButton, KIND_LABEL } from './ReportDownload'
import type { ArtifactKind } from '../skills/actions'
import { SKILLS } from '../skills/skills.config.ts'
import { advanceRun, approveRunSub, holdRun, startRun, useTask } from '../skills/task'
import './output.css'

// The report each skill produces (the Output step lists all of them).
const REPORT_OF: Record<string, ArtifactKind> = { pfd: 'pfd', pfmea: 'pfmea', cp: 'control-plan', '8d': '8d' }
const cellText = (c: Cell) => typeof c === 'string' ? c : c.v
/** The tables the run shows for a skill, as rows (used only when the backend has nothing generated). */
const sampleRows = (def: RunSkill) => def.subs.flatMap(sub => sub.cards.flatMap(c => c.blocks.flatMap(b => {
  if (b.t !== 'table') return []
  return b.rows.map(r => Object.fromEntries([['section', c.title], ...b.head.map((h, i) => [h, cellText(r[i] ?? '')])]))
})))
function Reports({ pid }: { pid?: string }) {
  const [msg, setMsg] = useState(''), [err, setErr] = useState('')
  return (
    <div className="or-reports">
      {Object.entries(REPORT_OF).map(([id, kind]) => (
        <div className="or-rep" key={id}><span>{KIND_LABEL[kind]}</span>
          <DownloadButton pid={pid} kind={kind} sample={() => sampleRows(getRunCfg(id))} onDone={setMsg} onError={setErr} /></div>
      ))}
      {msg && <p className="or-rep-ok" role="status">{msg}</p>}
      {err && <p className="qr-err" role="alert">{err}</p>}
    </div>
  )
}

// Skills a finished run can hand over to with its Next button. Human Approval and beyond stay a manual start.
export const NEXT_CHAIN = ['intake', 'pfd', 'pfmea', 'cp', 'approval', 'output']
/** The skill a finished run hands over to, or undefined at the end of the chain (Human Approval stays manual). */
export const nextInChain = (id: string | undefined) => { const i = NEXT_CHAIN.indexOf(id ?? ''); return i < 0 ? undefined : NEXT_CHAIN[i + 1] }

const AUTO_MS = 4200 // an automated sub-skill shows its documents, then moves on
const HOLD_MS = 1600 // a human sub-skill reveals Approve once its documents have settled
const APPROVED_MS = 900 // the green "Approved" beat before the next sub-skill

export function OutputRun() {
  const run = useTask(s => s.run)!
  const pid = useTask(s => s.project)?.id
  const skillId = SKILLS[run.skill]?.id
  const kind = REPORT_OF[skillId]
  const [dlMsg, setDlMsg] = useState(''), [dlErr, setDlErr] = useState('')
  useEffect(() => { setDlMsg(''); setDlErr('') }, [run.skill])
  const def = getRunCfg(SKILLS[run.skill]?.id)
  const [edits, setEdits] = useState<Record<string, string>>({})
  useEffect(() => { setEdits({}) }, [run.skill, run.sub])
  const done = run.phase === 'done'
  const sub = def.subs[Math.min(run.sub, def.subs.length - 1)]
  const nextId = nextInChain(SKILLS[run.skill]?.id)
  const nextIdx = nextId ? SKILLS.findIndex(k => k.id === nextId) : -1
  useEffect(() => {
    let t: number | undefined
    if (run.phase === 'run') t = window.setTimeout(() => (sub.human ? holdRun() : advanceRun()), sub.human ? HOLD_MS : AUTO_MS)
    else if (run.phase === 'approved') t = window.setTimeout(advanceRun, APPROVED_MS)
    return () => window.clearTimeout(t)
  }, [run.skill, run.sub, run.phase, sub.human])
  const edit = (k: string, v: string) => setEdits(e => ({ ...e, [k]: v }))
  return (
    <div className="or">
      <div className="or-body">
        {done ? (
          <div className="or-done">
            <span className="or-done-ic"><Icon name="check" size={18} stroke={2.2} /></span>
            <p className="or-done-t">{def.name} complete</p>
            <p className="or-done-s">{def.subs.length} of {def.subs.length} sub-skills complete</p>
            {kind && <DownloadButton pid={pid} kind={kind} sample={() => sampleRows(def)} onDone={setDlMsg} onError={setDlErr} />}
            {skillId === 'output' && <Reports pid={pid} />}
            {dlMsg && <p className="or-rep-ok" role="status">{dlMsg}</p>}
            {dlErr && <p className="qr-err" role="alert">{dlErr}</p>}
            {nextIdx >= 0 && <button type="button" className="or-abtn or-next" onClick={() => startRun(nextIdx)}>Next: {SKILLS[nextIdx].name} →</button>}
          </div>
        ) : (
          <div className="or-anim" key={`${run.skill}-${run.sub}`}>
            <div className={`or-status ${sub.status[0]}`}>
              <span className="or-mark" aria-hidden>{sub.status[0] === 'ok' ? '✓' : '!'}</span>
              <span>{sub.status[1]}</span>
            </div>
            {sub.cards.map((c, ci) => <Card key={ci} card={c} path={`c${ci}`} edits={edits} onEdit={edit} />)}
            {skillId === 'output' && sub.name === 'Document export' && <Reports pid={pid} />}
            {sub.human && run.phase !== 'run' && (
              <div className="or-approve">
                <button type="button" className={`or-abtn${run.phase === 'approved' ? ' approved' : ''}`} onClick={approveRunSub} disabled={run.phase === 'approved'}>
                  {run.phase === 'approved' ? '✓ Approved' : '✓ Approve'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      <div className="or-hook">{def.hook}</div>
    </div>
  )
}

function Card({ card, path, edits, onEdit }: { card: RunCard; path: string; edits: Record<string, string>; onEdit: (k: string, v: string) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const focusCell = () => ref.current?.querySelector<HTMLElement>('[data-ed]')?.focus()
  return (
    <div className="or-card" ref={ref}>
      <div className="or-card-t">
        <span className="or-card-ic"><Icon name={card.icon} size={14} stroke={1.6} /></span>
        <span className="or-card-nm">{card.title}</span>
        {card.edit && <button type="button" className="or-ed" aria-label={`Edit ${card.title}`} onClick={focusCell}><Icon name="tb-pencil" size={15} stroke={1.6} /></button>}
      </div>
      {card.blocks.map((b, bi) => <BlockView key={bi} b={b} path={`${path}b${bi}`} edits={edits} onEdit={onEdit} />)}
      {card.foot && <div className="or-foot">{card.foot}</div>}
    </div>
  )
}

function BlockView({ b, path, edits, onEdit }: { b: Block; path: string; edits: Record<string, string>; onEdit: (k: string, v: string) => void }) {
  if (b.t === 'kv') return <>{b.rows.map(([k, v], i) => <div className="or-kv" key={i}><span>{k}</span><b>{v}</b></div>)}</>
  if (b.t === 'chain') return <div className="or-chain">{b.items.map((it, i) => <Fragment key={i}>{i > 0 && <span className="or-ar">→</span>}<span>{it}</span></Fragment>)}</div>
  return (
    <table className="or-table">
      <thead><tr>{b.head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
      <tbody>
        {b.rows.map((r, ri) => (
          <tr key={ri}>
            {r.map((c, cci) => {
              const cell = typeof c === 'string' ? { v: c } : c
              const k = `${path}r${ri}c${cci}`
              const val = edits[k] ?? cell.v
              if (cell.on) return (
                <td key={cci} className="on">
                  <span data-ed contentEditable suppressContentEditableWarning spellCheck={false}
                    onBlur={e => onEdit(k, e.currentTarget.textContent ?? '')}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }}>{val}</span>
                </td>
              )
              return <td key={cci}>{cell.pill ? <span className={`or-pill ${cell.pill}`}>{val}</span> : val}</td>
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

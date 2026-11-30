// RESULTS & EDITS, per skill, against the Quality Reporting backend (src/api/client.ts). Every change bumps the store's
// `version`, so every pane (and the stepper's live statuses) reloads. Approval decisions happen only here, by a named QE.
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { AgGridReact } from 'ag-grid-react'
import { AllCommunityModule, ModuleRegistry, colorSchemeDark, themeQuartz, type ColDef } from 'ag-grid-community'
import { api } from '../api/client'
import { appConfig } from '../config/app.config'
import { useUi } from '../lib/store'
import { ARTIFACTS, download, type ArtifactKind } from '../skills/actions'
import { SKILLS } from '../skills/skills.config.ts'
import { refresh, setPfmeaNotes, useTask } from '../skills/task'
import { Icon } from './ui'
import { Waiting } from './ResultsPane'

ModuleRegistry.registerModules([AllCommunityModule])

/** Loads `fn(projectId)` and reloads it after every backend change. */
export function useLoad<T>(fn: (pid: string) => Promise<T>, pid: string | undefined): { data?: T; error?: string } {
  const version = useTask(s => s.version)
  const [st, setSt] = useState<{ data?: T; error?: string }>({})
  useEffect(() => {
    if (!pid) return
    let live = true
    fn(pid).then(data => { if (live) setSt({ data }) }, (e: Error) => { if (live) setSt({ error: e.message }) })
    return () => { live = false }
  }, [pid, version]) // eslint-disable-line react-hooks/exhaustive-deps
  return st
}

/** One button-driven backend call: busy flag, the backend's error message, and a reload on success. */
function useAct() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setError('')
    try { await fn(); refresh() } catch (e: any) { setError(e.message) } finally { setBusy(false) }
  }
  return { busy, error, run, setError }
}

const Card = ({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) =>
  <section className="rs-card"><div className="qr-head"><h3 className="rs-kicker">{title}</h3>{right}</div>{children}</section>
const Err = ({ msg }: { msg?: string }) => msg ? <p className="qr-err" role="alert"><Icon name="alert" size={13} />{msg}</p> : null
const Empty = ({ children }: { children: ReactNode }) => <p className="rs-note">{children}</p>

function Grid<T>({ rows, cols, onEdit }: { rows: T[]; cols: ColDef<T>[]; onEdit?: (row: T, field: string, value: unknown) => void }) {
  const dark = useUi(s => s.theme) === 'dark'
  return (
    <div className="qr-grid">
      <AgGridReact<T> rowData={rows} columnDefs={cols} theme={dark ? themeQuartz.withPart(colorSchemeDark) : themeQuartz}
        getRowId={p => (p.data as any).id} defaultColDef={{ resizable: true, sortable: true, wrapText: false, minWidth: 70 }}
        singleClickEdit stopEditingWhenCellsLoseFocus suppressColumnVirtualisation onCellValueChanged={e => onEdit?.(e.data, e.colDef.field as string, e.newValue)} />
    </div>
  )
}

export function SkillPanel() {
  const pid = useTask(s => s.project?.id)
  const id = useTask(s => SKILLS[s.skill]?.id)
  if (!pid) return null
  switch (id) {
    case 'intake': return <IntakePanel pid={pid} />
    case 'pfd': return <PfdPanel pid={pid} />
    case 'pfmea': return <PfmeaPanel pid={pid} />
    case 'cp': return <CpPanel pid={pid} />
    case '8d': return <EightDPanel pid={pid} />
    case 'approval': return <ApprovalPanel pid={pid} />
    case 'output': return <OutputPanel pid={pid} />
  }
  return null
}

function IntakePanel({ pid }: { pid: string }) {
  const docs = useLoad(api.documents, pid)
  return <>
    <Card title="Uploaded documents">
      <Err msg={docs.error} />
      {docs.data?.length ? (
        <table className="table"><thead><tr><th>File</th><th>Kind</th><th>Parsed</th></tr></thead>
          <tbody>{docs.data.map(d => <tr key={d.id}><td>{d.filename}</td><td>{d.kind}</td><td>{d.parseSummary ?? d.parseStatus}</td></tr>)}</tbody></table>
      ) : <Empty>No documents yet. Use + Add files on the left, then Start ingestion; a PFD Excel fills the PFD operations.</Empty>}
    </Card>
    <Waiting />
  </>
}

/** One report = one file. Approved drafts download the real backend export (xlsx / docx, release-stamped); an unapproved
 * draft downloads the rows the UI is showing as a CSV marked DRAFT, so the QE approval gate is never bypassed for the released file. */
const KIND_LABEL: Record<ArtifactKind, string> = { pfd: 'PFD', pfmea: 'PFMEA', 'control-plan': 'Control Plan', '8d': '8D report' }
const draftRows = (pid: string, kind: ArtifactKind): Promise<any[]> =>
  kind === 'pfd' ? api.operations(pid) : kind === 'pfmea' ? api.pfmeaRows(pid) : kind === 'control-plan' ? api.cpRows(pid) : api.list8d(pid)
const csvCell = (v: unknown) => { const t = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t }
function downloadCsv(name: string, rows: any[]) {
  const cols = [...new Set(rows.flatMap(r => Object.keys(r)))].filter(k => k !== 'id' && k !== 'projectId')
  const body = [cols.join(','), ...rows.map(r => cols.map(c => csvCell(r[c])).join(','))].join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\ufeff' + body], { type: 'text/csv;charset=utf-8' })); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
async function downloadReport(pid: string, kind: ArtifactKind): Promise<string> {
  try {
    const r = await api.exportDoc(pid, kind)
    download(r.download)
    return `${KIND_LABEL[kind]} rev ${r.revision.revNo} (approved) downloaded.`
  } catch (e: any) {
    if (!/approv/i.test(e.message)) throw e
    const rows = await draftRows(pid, kind)
    if (!rows.length) throw new Error(`No ${KIND_LABEL[kind]} generated yet.`)
    downloadCsv(`${kind}_DRAFT_not-approved.csv`, rows)
    return `${KIND_LABEL[kind]} DRAFT downloaded (CSV, not QE-approved). Approve it in Human Approval for the released file.`
  }
}
function DownloadButton({ pid, kind, onDone, onError }: { pid: string; kind: ArtifactKind; onDone?: (m: string) => void; onError?: (m: string) => void }) {
  const [busy, setBusy] = useState(false)
  return <button className="btn btn-secondary sm" disabled={busy} aria-label={`Download ${KIND_LABEL[kind]}`} onClick={async () => {
    setBusy(true); onError?.('')
    try { onDone?.(await downloadReport(pid, kind)) } catch (e: any) { onError?.(e.message) } finally { setBusy(false) }
  }}><Icon name="download" size={13} />Download</button>
}

const OP_CLASSES = ['process', 'transit', 'inspection', 'delay', 'storage']
function PfdPanel({ pid }: { pid: string }) {
  const ops = useLoad(api.operations, pid)
  const act = useAct()
  const [dlErr, setDlErr] = useState('')
  const [desc, setDesc] = useState(''), [cls, setCls] = useState(''), [machine, setMachine] = useState('')
  const add = (e: FormEvent) => {
    e.preventDefault()
    if (!desc.trim()) return
    void act.run(async () => { await api.addOperation(pid, { description: desc.trim(), ...(cls && { classification: cls }), ...(machine.trim() && { machine: machine.trim() }) }); setDesc(''); setMachine('') })
  }
  return <>
    <Card title={`PFD operations${ops.data ? ` · ${ops.data.length}` : ''}`} right={!!ops.data?.length && <DownloadButton pid={pid} kind="pfd" onError={setDlErr} />}>
      <Err msg={ops.error || dlErr} />
      {ops.data?.length ? (
        <table className="table"><thead><tr><th>Op</th><th>Description</th><th>Class</th><th>Machine</th></tr></thead>
          <tbody>{ops.data.map(o => <tr key={o.id}><td>{o.opNo}</td><td>{o.description}</td><td>{o.classification}</td><td>{o.machine ?? ''}</td></tr>)}</tbody></table>
      ) : <Empty>No operations yet. Upload the PFD Excel in Data Intake, or add operations below.</Empty>}
    </Card>
    <Card title="Add an operation">
      <form className="qr-form" onSubmit={add}>
        <input className="qr-input grow" placeholder="Description, e.g. Crimping of terminal" value={desc} onChange={e => setDesc(e.target.value)} aria-label="Operation description" />
        <select className="select" value={cls} onChange={e => setCls(e.target.value)} aria-label="Classification">
          <option value="">Auto-classify</option>{OP_CLASSES.map(c => <option key={c}>{c}</option>)}
        </select>
        <input className="qr-input" placeholder="Machine" value={machine} onChange={e => setMachine(e.target.value)} aria-label="Machine" />
        <button className="btn btn-primary sm" disabled={act.busy || !desc.trim()}><Icon name="plus" size={13} />Add</button>
      </form>
      <Err msg={act.error} />
    </Card>
  </>
}

const sod = (field: string, headerName: string): ColDef => ({
  field, headerName, editable: true, width: 72, cellClass: 'qr-edit',
  // S/O/D are integers 1-10; anything else keeps the old value.
  valueParser: p => { const n = Number(p.newValue); return Number.isInteger(n) && n >= 1 && n <= 10 ? n : p.oldValue },
})
const PFMEA_COLS: ColDef[] = [
  { field: 'processStep', headerName: 'Process step', pinned: 'left', width: 200 },
  { field: 'failureMode', headerName: 'Failure mode', width: 190 },
  { field: 'effect', headerName: 'Effect', width: 190 },
  sod('severity', 'S'),
  { field: 'classification', headerName: 'Class', width: 72 },
  { field: 'cause', headerName: 'Cause', width: 190 },
  { field: 'preventionControl', headerName: 'Prevention', width: 170 },
  sod('occurrence', 'O'),
  { field: 'detectionControl', headerName: 'Detection', width: 170 },
  sod('detection', 'D'),
  { field: 'rpn', headerName: 'RPN', width: 72 },
  { field: 'ap', headerName: 'AP', width: 64, cellClass: p => `qr-ap qr-ap-${p.value}` },
]
function PfmeaPanel({ pid }: { pid: string }) {
  const rows = useLoad(api.pfmeaRows, pid)
  const iatf = useLoad(api.iatfCheck, pid)
  const notes = useTask(s => s.pfmeaNotes)
  const act = useAct()
  const [dlErr, setDlErr] = useState('')
  const n = rows.data?.length ?? 0
  const draft = () => act.run(async () => { const d = await api.draftPfmea(pid); setPfmeaNotes({ iatfFindings: d.iatfFindings, warnings: d.warnings, llmNote: d.llmNote }) })
  const rate = (row: any, field: string, value: unknown) => act.run(async () => {
    const r = await api.ratePfmeaRow(row.id, { [field]: value })
    setPfmeaNotes({ iatfFindings: notes?.iatfFindings ?? [], warnings: r.warnings, llmNote: notes?.llmNote })
  })
  return <>
    <Card title={`PFMEA${n ? ` · ${n} rows · ${rows.data!.filter(r => r.ap === 'H').length} H-AP` : ''}`}
      right={!n && rows.data ? <button className="btn btn-primary sm" disabled={act.busy} onClick={draft}><Icon name="sparkle" size={13} />{act.busy ? 'Drafting…' : 'Draft PFMEA'}</button> : n > 0 && <DownloadButton pid={pid} kind="pfmea" onError={setDlErr} />}>
      <Err msg={rows.error || act.error || dlErr} />
      {n ? <>
        <p className="rs-note">S, O and D come from the cross-functional team: click a cell to rate (1-10). RPN and AIAG-VDA Action Priority recompute on save.</p>
        <Grid rows={rows.data!} cols={PFMEA_COLS} onEdit={rate} />
      </> : <Empty>No PFMEA yet. Drafting builds one row group per PFD operation and runs the IATF 16949 check before rating.</Empty>}
    </Card>
    {n > 0 && <Card title={`IATF 16949 check · ${iatf.data?.length ?? 0} findings`}>
      {iatf.data?.length ? <ul className="qr-list">{iatf.data.map((f: any, i: number) => <li key={i} className="miss"><Icon name="alert" size={12} /><span><strong>{f.clause} {f.topic}</strong> {f.finding}</span></li>)}</ul>
        : <Empty>No findings.</Empty>}
      <p className="rs-note">Rule-of-thumb flags; a QE confirms them.</p>
    </Card>}
    {!!notes?.warnings.length && <Card title={`AP warnings · ${notes.warnings.length}`}>
      <ul className="qr-list">{notes.warnings.map((w, i) => <li key={i} className="miss"><Icon name="alert" size={12} />{w}</li>)}</ul>
    </Card>}
    {notes?.llmNote && <Card title="Assistant note"><p className="rs-note">{notes.llmNote}</p></Card>}
  </>
}

const txt = (field: string, headerName: string, editable = false, width = 160): ColDef => ({ field, headerName, editable, width, ...(editable && { cellClass: 'qr-edit' }) })
const CP_COLS: ColDef[] = [
  txt('opNo', 'Op', false, 90), txt('processName', 'Process', false, 180), txt('machine', 'Machine', false, 120),
  txt('productCharacteristic', 'Product char.'), txt('processCharacteristic', 'Process char.'), txt('specialClass', 'Class', false, 72),
  txt('specification', 'Spec / tolerance', true), txt('measurementTechnique', 'Measurement', true), txt('sampleSize', 'Sample', true, 90),
  txt('frequency', 'Frequency', true, 110), txt('controlMethod', 'Control method', true), txt('reactionPlan', 'Reaction plan', true, 200),
]
function CpPanel({ pid }: { pid: string }) {
  const rows = useLoad(api.cpRows, pid)
  const issues = useLoad(api.consistency, pid)
  const act = useAct()
  const [dlErr, setDlErr] = useState('')
  const n = rows.data?.length ?? 0
  return <>
    <Card title={`Control Plan${n ? ` · ${n} rows` : ''}`}
      right={!n && rows.data ? <button className="btn btn-primary sm" disabled={act.busy} onClick={() => act.run(() => api.draftControlPlan(pid))}><Icon name="sparkle" size={13} />{act.busy ? 'Drafting…' : 'Draft Control Plan'}</button> : n > 0 && <DownloadButton pid={pid} kind="control-plan" onError={setDlErr} />}>
      <Err msg={rows.error || act.error || dlErr} />
      {n ? <Grid rows={rows.data!} cols={CP_COLS} onEdit={(r: any, f, v) => act.run(() => api.patchCpRow(r.id, { [f]: v }))} />
        : <Empty>No Control Plan yet. Drafting maps every PFMEA failure mode and PFD step to a row, with reaction plans.</Empty>}
    </Card>
    {n > 0 && <Card title={`Consistency check (PFMEA ↔ control) · ${issues.data?.length ?? 0} issues`}>
      {issues.data?.length ? <ul className="qr-list">{issues.data.map((c: any, i: number) => <li key={i} className="miss"><Icon name="alert" size={12} />{c.detail}</li>)}</ul>
        : <Empty>No issues: every risk has a control and every control a risk.</Empty>}
    </Card>}
  </>
}

function EightDPanel({ pid }: { pid: string }) {
  const list = useLoad(api.list8d, pid)
  const open = useAct(), rc = useAct()
  const [dlErr, setDlErr] = useState('')
  const [f, setF] = useState({ complaintRef: '', what: '', where: '', when: '', howMany: '', team: '' })
  const [whys, setWhys] = useState(['', '', '', '', ''])
  const [root, setRoot] = useState('')
  const latest = list.data?.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  const up = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const { complaintRef, team, ...d2 } = f
    void open.run(async () => { await api.open8d(pid, { complaintRef, d2, team: team.split(',').map(s => s.trim()).filter(Boolean) }); setF({ complaintRef: '', what: '', where: '', when: '', howMany: '', team: '' }) })
  }
  const setCause = (e: FormEvent) => { e.preventDefault(); void rc.run(() => api.setRootCause(latest.id, { whys: whys.map(w => w.trim()).filter(Boolean), rootCause: root.trim() })) }
  return <>
    {latest && <Card title={`8D · ${latest.complaintRef} · ${latest.status}`} right={<DownloadButton pid={pid} kind="8d" onError={setDlErr} />}>
      <Err msg={dlErr} />
      <dl className="qr-dl">
        <dt>D1 team</dt><dd>{latest.d1Team.join(', ') || '-'}</dd>
        <dt>D2 what</dt><dd>{latest.d2Problem.what}</dd><dt>where</dt><dd>{latest.d2Problem.where}</dd>
        <dt>when</dt><dd>{latest.d2Problem.when}</dd><dt>how many</dt><dd>{latest.d2Problem.howMany}</dd>
        <dt>D4 root cause</dt><dd>{latest.d4RootCause.rootCause || 'Not set'}</dd>
        {latest.d4RootCause.whys.flatMap((w: string, i: number) => [<dt key={`t${i}`}>why {i + 1}</dt>, <dd key={`d${i}`}>{w}</dd>])}
      </dl>
    </Card>}
    {latest && <Card title="D4 root cause (5-Why)">
      <form className="qr-col" onSubmit={setCause}>
        {whys.map((w, i) => <input key={i} className="qr-input" placeholder={`Why ${i + 1}${i < 3 ? ' (required)' : ''}`} value={w} aria-label={`Why ${i + 1}`}
          onChange={e => setWhys(whys.map((x, j) => (j === i ? e.target.value : x)))} />)}
        <input className="qr-input" placeholder="Systemic root cause (not just 'human error')" value={root} onChange={e => setRoot(e.target.value)} aria-label="Root cause" />
        <div className="rs-actions"><button className="btn btn-primary sm" disabled={rc.busy || !root.trim()}>Set root cause</button></div>
      </form>
      <Err msg={rc.error} />
    </Card>}
    <Card title="Open an 8D (D0-D2)">
      <form className="qr-col" onSubmit={submit}>
        <input className="qr-input" placeholder="Complaint reference, e.g. INDIC-CC-0142" value={f.complaintRef} onChange={up('complaintRef')} aria-label="Complaint reference" />
        <input className="qr-input" placeholder="What is wrong" value={f.what} onChange={up('what')} aria-label="What" />
        <div className="qr-form">
          <input className="qr-input grow" placeholder="Where" value={f.where} onChange={up('where')} aria-label="Where" />
          <input className="qr-input grow" placeholder="When" value={f.when} onChange={up('when')} aria-label="When" />
          <input className="qr-input grow" placeholder="How many" value={f.howMany} onChange={up('howMany')} aria-label="How many" />
        </div>
        <input className="qr-input" placeholder="Team members by function, comma-separated" value={f.team} onChange={up('team')} aria-label="Team" />
        <div className="rs-actions"><button className="btn btn-primary sm" disabled={open.busy || !f.complaintRef.trim() || !f.what.trim()}>Open 8D</button></div>
      </form>
      <Err msg={open.error || list.error} />
    </Card>
  </>
}

const STATUS_CLASS: Record<string, string> = { pending: 'qr-warn', approved: 'qr-ok', returned: 'qr-warn', rejected: 'qr-bad' }
function ApprovalPanel({ pid }: { pid: string }) {
  const tasks = useLoad(api.approvalTasks, pid)
  const sub = useAct(), dec = useAct()
  const [kind, setKind] = useState<ArtifactKind>('pfmea')
  const [to, setTo] = useState(appConfig.qualityEngineer)
  const [comments, setComments] = useState<Record<string, string>>({})
  const qe = appConfig.qualityEngineer
  const sorted = tasks.data?.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)) ?? []
  return <>
    <Card title="Submit a draft for QE approval">
      <form className="qr-form" onSubmit={e => { e.preventDefault(); void sub.run(() => api.submitForApproval(pid, kind, to.trim())) }}>
        <select className="select" value={kind} onChange={e => setKind(e.target.value as ArtifactKind)} aria-label="Draft">
          {ARTIFACTS.map(a => <option key={a.kind} value={a.kind}>{a.label}</option>)}
        </select>
        <input className="qr-input grow" placeholder="Quality engineer" value={to} onChange={e => setTo(e.target.value)} aria-label="Assign to" />
        <button className="btn btn-primary sm" disabled={sub.busy || !to.trim()}><Icon name="send" size={13} />Submit for QE approval</button>
      </form>
      <Err msg={sub.error} />
    </Card>
    <Card title={`Approval tasks · ${sorted.filter(t => t.status === 'pending').length} pending`}>
      <Err msg={tasks.error || dec.error} />
      {!qe && <p className="qr-warn">Set your QE name in the profile menu (top right) to decide: every decision is recorded against it.</p>}
      {sorted.length ? <ul className="qr-tasks">{sorted.map(t => (
        <li key={t.id}>
          <div className="qr-task-h"><strong>{t.artifactKind} rev {t.artifactRevision}</strong><span className={STATUS_CLASS[t.status]}>{t.status}</span></div>
          <p className="rs-note">Assigned to {t.assignedTo}{t.decidedBy ? ` · decided by ${t.decidedBy}` : ''}{t.comments ? ` · “${t.comments}”` : ''}</p>
          {t.status === 'pending' && <div className="qr-form">
            <input className="qr-input grow" placeholder="Comments (needed to return or reject)" value={comments[t.id] ?? ''} aria-label="Comments"
              onChange={e => setComments({ ...comments, [t.id]: e.target.value })} />
            {(['returned', 'rejected', 'approved'] as const).map(d => (
              <button key={d} className={`btn sm ${d === 'approved' ? 'btn-primary' : d === 'rejected' ? 'btn-danger' : 'btn-secondary'}`}
                disabled={dec.busy || !qe || (d !== 'approved' && !comments[t.id]?.trim())}
                onClick={() => dec.run(() => api.decide(t.id, d, comments[t.id]?.trim() || undefined))}>
                {d === 'approved' ? 'Approve' : d === 'returned' ? 'Return' : 'Reject'}
              </button>
            ))}
          </div>}
        </li>))}</ul> : <Empty>No approval tasks yet. Nothing is released until a QE approves it.</Empty>}
    </Card>
  </>
}

function OutputPanel({ pid }: { pid: string }) {
  const trail = useLoad(api.auditTrail, pid)
  const tasks = useLoad(api.approvalTasks, pid)
  const [counts, setCounts] = useState<Record<string, number>>({})
  const version = useTask(st => st.version)
  useEffect(() => { void Promise.all(ARTIFACTS.map(async a => [a.kind, (await draftRows(pid, a.kind).catch(() => [])).length] as const)).then(r => setCounts(Object.fromEntries(r))) }, [pid, version])
  const [done, setDone] = useState(''), [err, setErr] = useState('')
  return <>
    <Card title="Reports">
      <ul className="qr-tasks">{ARTIFACTS.map(a => {
        const t = tasks.data?.filter(x => x.artifactKind === a.kind).sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0]
        const n = counts[a.kind]
        return <li key={a.kind}>
          <div className="qr-task-h"><strong>{a.label}</strong>
            <span className={t ? STATUS_CLASS[t.status] : 'qr-dim'}>{n === 0 ? 'not generated' : t ? `${t.status} · rev ${t.artifactRevision}` : 'draft · not submitted'}</span>
            <DownloadButton pid={pid} kind={a.kind} onDone={setDone} onError={setErr} /></div>
        </li>})}</ul>
      <p className="rs-note">Approved reports download as the released Excel/Word file (revision stamped). A report not yet approved downloads as a CSV marked DRAFT.</p>
      {done && <p className="qr-ok" role="status">{done}</p>}
      {err && <p className="qr-bad" role="alert">{err}</p>}
    </Card>
    <Card title={`Audit trail${trail.data ? ` · ${trail.data.length}` : ''}`}>
      <Err msg={trail.error} />
      {trail.data?.length ? (
        <table className="table"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Detail</th></tr></thead>
          <tbody>{trail.data.slice().reverse().map(a =>
            <tr key={a.id}><td className="qr-nowrap">{new Date(a.at).toLocaleString()}</td><td>{a.actor}</td><td>{a.action}</td><td>{a.detail}</td></tr>)}</tbody></table>
      ) : <Empty>No audit records yet.</Empty>}
    </Card>
  </>
}

import { useState } from 'react'
import { api } from '../api/client'
import { download, type ArtifactKind } from '../skills/actions'
import { Icon } from './ui'
import pfdTpl from '../assets/templates/pfd.xlsx?url'
import pfmeaTpl from '../assets/templates/pfmea.xlsx?url'
import cpTpl from '../assets/templates/control-plan.xlsx?url'
import eightDTpl from '../assets/templates/8d.xlsx?url'

/** Masked copies of the real Innotech PFD / PFMEA / Control Plan workbooks (client, part, people and doc numbers replaced),
 * so the demo sample has the real report layout. same for the 8D action report. */
const TEMPLATE: Partial<Record<ArtifactKind, string>> = { pfd: pfdTpl, pfmea: pfmeaTpl, 'control-plan': cpTpl, '8d': eightDTpl }

/** One report = one file. Approved drafts download the real backend export (xlsx / docx, release-stamped); an unapproved
 * draft downloads the rows the UI is showing as a CSV marked DRAFT, so the QE approval gate is never bypassed for the released file. */
export const KIND_LABEL: Record<ArtifactKind, string> = { pfd: 'PFD', pfmea: 'PFMEA', 'control-plan': 'Control Plan', '8d': '8D report' }
export const draftRows = (pid: string, kind: ArtifactKind): Promise<any[]> =>
  kind === 'pfd' ? api.operations(pid) : kind === 'pfmea' ? api.pfmeaRows(pid) : kind === 'control-plan' ? api.cpRows(pid) : api.list8d(pid)
const csvCell = (v: unknown) => { const t = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t }
export function downloadCsv(name: string, rows: any[]) {
  const cols = [...new Set(rows.flatMap(r => Object.keys(r)))].filter(k => k !== 'id' && k !== 'projectId')
  const body = [cols.join(','), ...rows.map(r => cols.map(c => csvCell(r[c])).join(','))].join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\ufeff' + body], { type: 'text/csv;charset=utf-8' })); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
export async function downloadReport(pid: string | undefined, kind: ArtifactKind, sample?: () => any[]): Promise<string> {
  const label = KIND_LABEL[kind]
  if (pid) {
    try {
      const r = await api.exportDoc(pid, kind)
      download(r.download)
      return `${label} rev ${r.revision.revNo} (approved) downloaded.`
    } catch (e: any) {
      if (!/approv/i.test(e.message)) throw e
      const rows = await draftRows(pid, kind)
      if (rows.length) {
        download(`/api/output/${pid}/draft/${kind}`)
        return `${label} DRAFT downloaded (${kind === '8d' ? 'docx' : 'xlsx'} marked DRAFT, not QE-approved). Approve it in Human Approval for the released file.`
      }
    }
  }
  // Nothing generated in the backend: the demo run's on-screen sample is the only content there is.
  const tpl = TEMPLATE[kind]
  if (tpl) {
    const a = document.createElement('a'); a.href = tpl; a.download = `${kind}_SAMPLE_demo.xlsx`; a.click()
    return `${label} sample downloaded (xlsx demo template in the real report layout, client and part names masked; not a generated report).`
  }
  const rows = sample?.() ?? []
  if (!rows.length) throw new Error(`No ${label} generated yet.`)
  downloadCsv(`${kind}_SAMPLE_demo.csv`, rows)
  return `${label} sample downloaded (CSV of the demo content shown, not a generated report).`
}
export function DownloadButton({ pid, kind, sample, onDone, onError }: { pid?: string; kind: ArtifactKind; sample?: () => any[]; onDone?: (m: string) => void; onError?: (m: string) => void }) {
  const [busy, setBusy] = useState(false)
  return <button className="btn btn-secondary sm" disabled={busy} aria-label={`Download ${KIND_LABEL[kind]}`} onClick={async () => {
    setBusy(true); onError?.('')
    try { onDone?.(await downloadReport(pid, kind, sample)) } catch (e: any) { onError?.(e.message) } finally { setBusy(false) }
  }}><Icon name="download" size={13} />Download</button>
}


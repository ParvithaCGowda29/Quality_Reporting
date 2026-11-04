// Add files popup: an Uppy Dashboard in our own modal, with Choose folder / Bulk upload / Zip upload tabs.
// Uploads go to the backend's Data Intake route (api.uploadDocument) for the current project, tagged with the chosen
// document kind; a PFD Excel fills the PFD operations server-side. Email inbox and SharePoint watch are not built yet.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Uppy from '@uppy/core'
import Dashboard from '@uppy/react/dashboard'
import { useUppyState } from '@uppy/react'
import '@uppy/core/css/style.min.css'
import '@uppy/dashboard/css/style.min.css'
import { api } from '../api/client'
import { useUi } from '../lib/store'
import { getTask, refresh, selectSkill, useTask } from '../skills/task'
import { Icon } from './ui'
import './upload.css'

export const KINDS = [['pfd', 'PFD'], ['pfmea', 'PFMEA'], ['control-plan', 'Control Plan'], ['8d', '8D report'], ['template', 'Template'], ['standard', 'Standard'], ['complaint', 'Complaint'], ['other', 'Other']]

export const uppy = new Uppy<{ kind: string }>({ autoProceed: false, meta: { kind: 'pfd' } })
// ponytail: one file at a time to the multipart intake route; no tus/XHR plugin needed. Progress is per file, not per byte.
uppy.addUploader(async ids => {
  const pid = getTask().project?.id
  for (const id of ids) {
    const f = uppy.getFile(id)
    try {
      if (!pid) throw new Error('Start a project first')
      const body = await api.uploadDocument(pid, f.data as File, uppy.getState().meta.kind)
      uppy.emit('upload-success', uppy.getFile(id), { status: 201, body })
    } catch (e: any) {
      uppy.emit('upload-error', uppy.getFile(id), { name: 'UploadError', message: e.message })
    }
  }
  refresh()
  selectSkill(0) // Data Intake: uploaded docs + missing-data checklist in Results & edits
})
export const useFileCount = () => useUppyState(uppy, s => Object.values(s.files).filter(f => !f.progress.uploadComplete).length)

const TABS = [
  { id: 'folder', label: 'Choose folder', icon: 'folder', select: 'folders' as const, drop: 'Drop a folder here or %{browseFolders}' },
  { id: 'bulk', label: 'Bulk upload', icon: 'files', select: 'files' as const, drop: 'Drop files here or %{browseFiles}' },
  { id: 'zip', label: 'Zip upload', icon: 'zip', select: 'files' as const, drop: 'Drop a .zip here or %{browseFiles}' },
]

export function UploadDialog({ onClose }: { onClose: () => void }) {
  const theme = useUi(s => s.theme)
  const [tab, setTab] = useState(0)
  const n = useFileCount()
  const project = useTask(s => s.project)
  const [kind, setKind] = useState(uppy.getState().meta.kind)
  const [busy, setBusy] = useState(false)
  // Select the stable `files` object; deriving arrays inside the selector would re-render forever.
  const files = Object.values(useUppyState(uppy, s => s.files))
  const done = files.filter(f => f.progress.uploadComplete).map(f => ({ name: f.name, summary: (f.response?.body as any)?.document?.parseSummary as string | undefined }))
  const failed = files.filter(f => f.error).map(f => `${f.name}: ${f.error}`)
  const box = useRef<HTMLDivElement>(null)
  const t = TABS[tab]

  useEffect(() => {
    uppy.setOptions({ restrictions: t.id === 'zip' ? { allowedFileTypes: ['.zip'], maxNumberOfFiles: 1 } : {} })
  }, [t.id])
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null
    box.current?.focus()
    return () => {
      from?.focus?.()
      // Uploaded files now live in Data Intake; the next open starts clean.
      uppy.getFiles().filter(f => f.progress.uploadComplete).forEach(f => uppy.removeFile(f.id))
    }
  }, [])

  return createPortal(
    <div className="up-back" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={box} className="up-dialog" role="dialog" aria-modal="true" aria-labelledby="up-title" tabIndex={-1}
        onKeyDown={e => { if (e.key === 'Escape') onClose() }}>
        <header className="up-head">
          <h2 id="up-title">Add files</h2>
          <button type="button" className="icon-btn sm" onClick={onClose} aria-label="Close"><Icon name="x" size={14} /></button>
        </header>
        <div className="up-tabs" role="tablist" aria-label="How to add files">
          {TABS.map((x, i) => (
            <button key={x.id} type="button" role="tab" aria-selected={tab === i} className={`up-tab${tab === i ? ' on' : ''}`} onClick={() => setTab(i)}>
              <Icon name={x.icon} size={14} />{x.label}
            </button>
          ))}
        </div>
        <div className="up-dash">
          <Dashboard uppy={uppy} width="100%" height={300} theme={theme} hideUploadButton disableStatusBar proudlyDisplayPoweredByUppy={false} hideProgressDetails
            fileManagerSelectionType={t.select} showRemoveButtonAfterComplete note="Drawings, SOPs, client emails, Excel - any project document"
            locale={{ strings: { dropPasteFolders: TABS[0].drop, dropPasteFiles: t.drop, dropPasteBoth: t.drop } }} />
        </div>
        <div className="up-pull">
          <span>Pull from</span>
          <button type="button" disabled title="Coming soon"><Icon name="note" size={13} />Email inbox</button>
          <button type="button" disabled title="Coming soon"><Icon name="folder" size={13} />SharePoint watch</button>
        </div>
        <label className="up-kind">Document kind
          <select className="select" value={kind} onChange={e => { setKind(e.target.value); uppy.setMeta({ kind: e.target.value }) }}>
            {KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <span>applies to every file in this upload</span>
        </label>
        {(done.length > 0 || failed.length > 0) && <ul className="up-results" aria-live="polite">
          {done.map(d => <li key={d.name}><Icon name="check" size={12} /><strong>{d.name}</strong>{d.summary && <span> · {d.summary}</span>}</li>)}
          {failed.map(m => <li key={m} className="bad"><Icon name="alert" size={12} />{m}</li>)}
        </ul>}
        <footer className="up-foot">
          <span className="up-count" aria-live="polite">{!project ? 'Start a project (part number) on the left first' : n ? `${n} file${n === 1 ? '' : 's'} ready for ${project.partNumber}` : 'No files waiting'}</span>
          {n > 0 ? <button type="button" className="up-done" disabled={!project || busy}
            onClick={async () => { setBusy(true); try { await uppy.upload() } finally { setBusy(false) } }}>{busy ? 'Uploading…' : `Upload ${n} file${n === 1 ? '' : 's'}`}</button>
            : <button type="button" className="up-done" onClick={onClose}>Done</button>}
        </footer>
      </div>
    </div>,
    document.body,
  )
}

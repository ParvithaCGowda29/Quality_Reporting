// Add files: RFQ's exact pattern (30 Nov, her call) - button with chromatic sheen until the first
// file lands, menu (Choose folder / Bulk upload / Zip upload), drag-drop modal, picked files listed
// with scanning -> scanned status, then Start ingestion. Uppy manages the picked files (same as
// RFQ). Start ingestion uploads them to the backend's Data Intake route (api.uploadDocument) for the
// current project; the backend detects PFD / PFMEA Excel from the headers. The scanning -> scanned
// marks are simulated UI statuses; the backend's own policy check runs on upload.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import Uppy from '@uppy/core'
import { useUppyState } from '@uppy/react'
import { api } from '../api/client'
import { getTask, refresh } from '../skills/task'
import { Icon } from './ui'
import './upload.css'

export const SUPPORTED_UPLOAD_TYPES = ['.pdf', '.docx', '.xlsx', '.pptx', '.txt', '.png', '.zip']
const MAX_UPLOAD_FILES = 20

export const uppy = new Uppy({
  id: 'qr-intake',
  autoProceed: false,
  restrictions: { maxNumberOfFiles: MAX_UPLOAD_FILES, allowedFileTypes: SUPPORTED_UPLOAD_TYPES },
})

type FStatus = 'scanning' | 'scanned'
let statuses = new Map<string, FStatus>()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(f => f())
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb) } }

uppy.on('file-added', f => {
  const name = f.name || 'file'
  statuses = new Map(statuses).set(name, 'scanning'); emit()
  setTimeout(() => { statuses = new Map(statuses).set(name, 'scanned'); emit() }, 800 + Math.random() * 900)
})

// ponytail: one file at a time to the multipart intake route; no tus/XHR plugin needed. Every file is tagged 'other'.
uppy.addUploader(async ids => {
  const pid = getTask().project?.id
  for (const id of ids) {
    try {
      if (!pid) throw new Error('Start a project first')
      const body = await api.uploadDocument(pid, uppy.getFile(id).data as File, 'other')
      uppy.emit('upload-success', uppy.getFile(id), { status: 201, body })
    } catch (e: any) {
      uppy.emit('upload-error', uppy.getFile(id), { name: 'UploadError', message: e.message })
    }
  }
  refresh()
})
/** Start ingestion: uploads every file not yet uploaded; returns the failures as "name: reason". */
export async function ingest(): Promise<string[]> {
  const res = await uppy.upload()
  return (res?.failed ?? []).map(f => `${f.name}: ${f.error}`)
}

export const useFileCount = () => useUppyState(uppy, s => Object.keys(s.files).length)

export const useAddedFiles = () => {
  useSyncExternalStore(subscribe, () => statuses)
  return useUppyState(uppy, s =>
    Object.values(s.files).map(f => ({
      name: f.name ?? 'file',
      ext: (f.extension ?? 'file').toUpperCase(),
      status: statuses.get(f.name ?? '') ?? ('scanning' as FStatus),
    })))
}

type UpMode = 'folder' | 'files' | 'zip'

export function AddFilesMenu() {
  const [open, setOpen] = useState(false)
  const [modal, setModal] = useState<UpMode | null>(null)
  const [dropOver, setDropOver] = useState(false)
  const files = useFileCount()
  const wrap = useRef<HTMLDivElement>(null)
  const folderPick = useRef<HTMLInputElement>(null)
  const bulkPick = useRef<HTMLInputElement>(null)
  const zipPick = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])
  const addPicked = (list: FileList | File[] | null) => {
    setOpen(false); setModal(null); setDropOver(false)
    if (!list || !list.length) return
    Array.from(list).forEach(f => {
      try { uppy.addFile({ name: f.name, type: f.type, data: f, source: 'AddFilesMenu' }) }
      catch { /* duplicate name or outside restrictions */ }
    })
  }
  return (
    <div ref={wrap} className={'af-wrap' + (open ? ' open' : '')}>
      <button type="button" className={'af-btn' + (files === 0 ? ' af-chromatic' : '')} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="plus" size={14} /> Add files{files ? ` (${files})` : ''}
      </button>
      <div className="af-menu" role="menu" aria-label="Add files">
        <button type="button" role="menuitem" className="af-item" onClick={() => { setOpen(false); setModal('folder') }}><Icon name="tb-folder" size={16} /> Choose folder</button>
        <button type="button" role="menuitem" className="af-item" onClick={() => { setOpen(false); setModal('files') }}><Icon name="tb-files" size={16} /> Bulk upload</button>
        <button type="button" role="menuitem" className="af-item" onClick={() => { setOpen(false); setModal('zip') }}><Icon name="tb-file-zip" size={16} /> Upload zip</button>
      </div>
      <input ref={folderPick} type="file" multiple hidden {...({ webkitdirectory: '' } as object)} onChange={e => { addPicked(e.target.files); e.target.value = '' }} />
      <input ref={bulkPick} type="file" multiple hidden onChange={e => { addPicked(e.target.files); e.target.value = '' }} />
      <input ref={zipPick} type="file" accept=".zip,application/zip" hidden onChange={e => { addPicked(e.target.files); e.target.value = '' }} />
      {modal && createPortal(
        <div className="up-veil" onClick={() => { setModal(null); setDropOver(false) }}>
          <div className="up-modal" role="dialog" aria-label="Add files" onClick={e => e.stopPropagation()}>
            <div className="up-head">
              <h2>{modal === 'folder' ? 'Choose folder' : modal === 'zip' ? 'Upload zip' : 'Bulk upload'}</h2>
              <button type="button" className="icon-btn sm" onClick={() => setModal(null)} aria-label="Close add files"><Icon name="x" size={14} /></button>
            </div>
            <div
              className={'up-drop' + (dropOver ? ' over' : '')}
              onDragOver={e => { e.preventDefault(); setDropOver(true) }}
              onDragLeave={() => setDropOver(false)}
              onDrop={e => {
                e.preventDefault()
                const dropped = Array.from(e.dataTransfer.files)
                addPicked(modal === 'zip' ? dropped.filter(f => /\.zip$/i.test(f.name)) : dropped)
              }}
            >
              <Icon name="tb-files" size={22} />
              <span>Drag and drop {modal === 'zip' ? 'a zip file' : 'files'} here</span>
              <span className="up-or">or</span>
              <button type="button" className="up-browse" onClick={() => (modal === 'folder' ? folderPick : modal === 'zip' ? zipPick : bulkPick).current?.click()}>
                {modal === 'folder' ? 'Browse folders' : 'Browse files'}
              </button>
            </div>
            <p className="up-types">Allowed file types: {modal === 'zip' ? '.zip' : SUPPORTED_UPLOAD_TYPES.join(', ')}</p>
          </div>
        </div>, document.body)}
    </div>
  )
}

// What an approved router task actually does: one backend call per skill (src/api/client.ts), summarised for the chat.
// The assistant never decides an approval task: decisions are Results & edits buttons only.
import { api } from '../api/client'
import { appConfig } from '../config/app.config'
import { SKILLS } from './skills.config.ts'
import type { Task } from './router.ts'

export type ArtifactKind = 'pfd' | 'pfmea' | 'control-plan' | '8d'
export const ARTIFACTS: { kind: ArtifactKind; label: string }[] = [
  { kind: 'pfd', label: 'PFD' }, { kind: 'pfmea', label: 'PFMEA' }, { kind: 'control-plan', label: 'Control Plan' }, { kind: '8d', label: '8D report' },
]
/** The document a request names, if any ("export the PFMEA" -> pfmea). */
export const kindOf = (text: string): ArtifactKind | undefined =>
  /\b8d\b/i.test(text) ? '8d' : /control\s*plan|\bcp\b/i.test(text) ? 'control-plan' : /fmea/i.test(text) ? 'pfmea' : /\bpfd\b|flow/i.test(text) ? 'pfd' : undefined

export interface PfmeaNotes { iatfFindings: { clause: string; topic: string; finding: string }[]; warnings: string[]; llmNote?: string }

/** Start a browser download of a backend export (same-origin /api path; Vite proxies it to the backend in dev). */
export const download = (path: string) => { const a = document.createElement('a'); a.href = path; a.download = ''; a.click() }

export async function runAction(task: Task, projectId: string | undefined, onPfmea: (n: PfmeaNotes) => void): Promise<string> {
  if (!projectId) return 'No project yet: enter the part number in the left pane and press Start, then ask again.'
  const id = SKILLS[task.route!.skill].id
  const text = `${task.request} ${task.answer ?? ''}`
  try {
    switch (id) {
      case 'intake': {
        const c = await api.checklist(projectId)
        return `Missing-data check: ${c.items.length - c.missing.length} of ${c.items.length} items present.` +
          (c.missing.length ? `\nMissing:\n${c.missing.map((m: any) => `• ${m.label}`).join('\n')}\nUse + Add files to upload them.` : '')
      }
      case 'pfd': {
        const ops = await api.operations(projectId)
        return ops.length ? `The PFD has ${ops.length} operations (${ops[0].opNo} … ${ops[ops.length - 1].opNo}). They are listed in Results & edits.`
          : 'No PFD operations yet. Upload a PFD Excel (+ Add files, kind "PFD") or add operations in Results & edits.'
      }
      case 'pfmea': {
        // ponytail: the backend appends on every draft, so never draft twice; the existing rows are the draft.
        const have = await api.pfmeaRows(projectId)
        if (have.length) return `The PFMEA is already drafted: ${have.length} rows, ${have.filter((r: any) => r.ap === 'H').length} H-AP. Rate S/O/D in the grid in Results & edits.`
        const d = await api.draftPfmea(projectId)
        onPfmea({ iatfFindings: d.iatfFindings, warnings: d.warnings, llmNote: d.llmNote })
        const h = d.rows.filter((r: any) => r.ap === 'H').length
        return `PFMEA drafted: ${d.rows.length} rows, ${h} high action priority (H-AP).\nIATF 16949 check: ${d.iatfFindings.length} finding${d.iatfFindings.length === 1 ? '' : 's'}` +
          (d.iatfFindings.length ? `\n${d.iatfFindings.slice(0, 5).map((f: any) => `• ${f.clause} ${f.topic}: ${f.finding}`).join('\n')}` : '') +
          `\nS/O/D come from the cross-functional team: rate them in the grid in Results & edits.`
      }
      case 'cp': {
        const have = await api.cpRows(projectId)
        if (have.length) return `The Control Plan is already drafted: ${have.length} rows. See Results & edits.`
        const d = await api.draftControlPlan(projectId)
        return `Control Plan drafted: ${d.rows.length} rows. Consistency check: ${d.consistency.length ? `${d.consistency.length} issue(s)\n${d.consistency.slice(0, 5).map((c: any) => `• ${c.detail}`).join('\n')}` : 'no issues'}.`
      }
      case '8d':
        return 'An 8D needs the complaint reference and the D2 problem description (what, where, when, how many). Fill the 8D form in Results & edits.'
      case 'approval': {
        const kind = kindOf(text)
        if (!kind) return 'Which draft should go for approval: PFD, PFMEA, Control Plan or 8D? Submit it from Results & edits.'
        if (!appConfig.qualityEngineer) return 'Set your QE name in the profile menu (top right) first: approvals are recorded against it.'
        const t = await api.submitForApproval(projectId, kind, appConfig.qualityEngineer)
        return `Submitted ${kind} rev ${t.artifactRevision} to ${t.assignedTo} for approval. The QE decides in Results & edits; nothing is released before that.`
      }
      case 'output': {
        const kind = kindOf(text)
        if (!kind) return 'Which approved document should I export: PFD, PFMEA, Control Plan or 8D? The export buttons are in Results & edits.'
        const r = await api.exportDoc(projectId, kind)
        download(r.download)
        return `Exported ${kind} rev ${r.revision.revNo}; the download has started.`
      }
    }
    return 'Nothing to run for this skill yet.'
  } catch (e: any) {
    return `The backend refused: ${e.message}`
  }
}

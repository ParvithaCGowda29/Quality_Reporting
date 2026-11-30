// Guided walkthrough (driver.js): the UI components first, then every skill with its sub-skills. Skill and sub-skill
// text is read from the same config the rail uses, so the tour never drifts from the product. A step whose element is
// not on screen (e.g. suggestion chips after a chat has started) is skipped.
import { driver, type DriveStep } from 'driver.js'
import 'driver.js/dist/driver.css'
import '../components/tour.css'
import { MAIN_PATH, BRANCH } from '../skills/stages.ts'
import { SKILLS } from '../skills/skills.config.ts'
import { RUNS } from '../skills/output.config.ts'

const PURPOSE: Record<string, string> = {
  intake: 'Collects and checks everything the agent needs before any document is drafted. Missing data is flagged, never guessed.',
  pfd: 'Turns the captured process into a Process Flow Diagram: every operation and its type (process, transit, inspection, delay, storage).',
  pfmea: 'Drafts the Process FMEA from the flow: failure modes, effects, causes, controls and ratings (RPN / AP).',
  cp: 'Builds the Control Plan from the PFMEA: characteristics, methods, sample size, frequency and reaction plans.',
  '8d': 'Conditional path for a quality issue: runs the 8D action report and can propose PFMEA / Control Plan updates.',
  approval: 'The release gate. A quality engineer reviews, rates and approves. Nothing is released without this step.',
  output: 'Exports approved documents with revision stamps, keeps the audit trail, revision control and alerts.',
}
const esc = (s: string) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] as string))

function skillStep(m: { id: string }, el: string, n: number): DriveStep {
  const sk = SKILLS.find(s => s.id === m.id)
  const run = RUNS[m.id]
  const subs = (sk?.subskills ?? []).map((s, j) => {
    const human = run?.subs[j]?.human
    return `<li>${esc(s.name)} <span class="tour-tag ${human ? 'h' : 'a'}">${human ? 'You approve' : 'Automatic'}</span></li>`
  }).join('')
  return {
    element: el,
    popover: {
      title: `${n ? n + '. ' : ''}${sk?.name ?? m.id}`,
      description: `<p>${esc(PURPOSE[m.id] ?? '')}</p><ul class="tour-subs">${subs}</ul>`,
      side: 'right', align: 'start',
    },
  }
}

export function startTour() {
  const steps: DriveStep[] = ([
    { element: '.topbar', popover: { title: 'Quality Reporting', description: 'One workspace in three panes: your workflow on the left, the BuLLM assistant in the middle, results and edits on the right. This tour takes about two minutes.', side: 'bottom' } },
    { element: '[data-layout-pane="rail"]', popover: { title: 'Quality workflow', description: 'The whole APQP flow in one rail: Intake, PFD, PFMEA, Control Plan, Human Approval, Output. Each step shows its live status.', side: 'right' } },
    { element: '.qw-proj', popover: { title: 'Part', description: 'Pick or start the part you are working on. Everything generated is stored against this part.', side: 'right' } },
    { element: '.qw-add', popover: { title: 'Add files', description: 'Upload drawings, process sheets, old PFMEAs or complaint records (PDF, DOCX, XLSX, PPTX, TXT, PNG, ZIP). This feeds Data Intake.', side: 'right' } },
    { element: '.qw-rail', popover: { title: 'The skills', description: 'Click a skill to open it and run it. The next few steps walk through each skill and its sub-skills. A green tick means done, "Waiting for your approval" means it is your move.', side: 'right' } },
    ...MAIN_PATH.map((m, i) => skillStep(m, `.qw-rail > li:nth-child(${i + 1}) .qw-head`, i + 1)),
    { element: '.qw-branch-head', popover: { title: 'When a quality issue occurs', description: 'A conditional path outside the main flow, used when a complaint or defect comes in.', side: 'right' } },
    ...BRANCH.map((m, i) => skillStep(m, `.qw-list[aria-label="Conditional path"] > li:nth-child(${i + 1}) .qw-head`, 0)),
    { element: '.qw-flow', popover: { title: 'Main flow', description: 'The order documents move through: Intake > PFD > PFMEA > Control Plan > Approval > Output.', side: 'top' } },
    { element: '[data-layout-pane="mid"]', popover: { title: 'BuLLM assistant', description: 'Ask in plain words ("draft the PFD", "what is missing?"). It picks the right skill and runs it for you.', side: 'left' } },
    { element: '.as-sugs', popover: { title: 'Quick actions', description: 'One-click prompts for the common jobs: pending approvals, drafts, missing data, audit trail.', side: 'top' } },
    { element: '.as-composer', popover: { title: 'Message box', description: 'Type, attach a file with the plus, or use the microphone to dictate.', side: 'top' } },
    { element: '[data-layout-pane="right"]', popover: { title: 'Results & edits', description: 'Where the work happens: Start a skill, review the tables, edit cells, press Approve on the steps that need you, then Next to move on. Finished skills have a Download button for their report (real Excel when approved, marked DRAFT until then).', side: 'left' } },
    { element: '.pane-swap', popover: { title: 'Arrange your workspace', description: 'Swap a pane one place left with this button, or drag a pane by its header.', side: 'bottom' } },
    { element: '.topbar-right', popover: { title: 'Theme and profile', description: 'Switch light or dark theme, set the quality engineer recorded on approvals, or sign out.', side: 'bottom', align: 'end' } },
  ] as DriveStep[]).filter(s => typeof s.element === 'string' && document.querySelector(s.element))
  const d = driver({
    showProgress: true, allowClose: true, overlayOpacity: 0.55, stagePadding: 6, popoverClass: 'qr-tour',
    nextBtnText: 'Next', prevBtnText: 'Back', doneBtnText: 'Done', progressText: '{{current}} of {{total}}',
    steps,
  })
  d.drive()
}

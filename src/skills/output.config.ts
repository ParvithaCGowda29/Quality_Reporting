// OUTPUT pane runs, one per skill: what the right pane shows while a skill works through its sub-skills.
// Per sub-skill: one status line, then its documents (tables / key-values / chains) with inline editing on
// the marked cell; `human` sub-skills stop on Approve, automated ones move on by themselves. The rail reads
// the same flags for its tracker icons (bull = automated, person = human in the loop).
// Content is the approved wireframe set (28 Nov 2026): part ABC-MOCK-001 throughout.
import { uppy } from '../components/UploadDialog'

export type Pill = 'ok' | 'warn' | 'err'
export type Cell = string | { v: string; on?: boolean; pill?: Pill }
export type Block =
  | { t: 'table'; head: string[]; rows: Cell[][] }
  | { t: 'kv'; rows: [string, string][] }
  | { t: 'chain'; items: string[] }
export interface RunCard { title: string; icon: string; edit?: boolean; blocks: Block[]; foot?: string }
export interface RunSub { name: string; human: boolean; status: ['ok' | 'warn', string]; cards: RunCard[] }
export interface RunSkill { name: string; hook: string; subs: RunSub[] }

// The intake run's first sub-skill reflects what she actually added (30 Nov, her call): nothing
// shows as uploaded before she adds files, and Start ingestion runs on her real picks.
export function getRunCfg(id: string): RunSkill {
  const cfg = RUNS[id]
  if (id !== 'intake' || !cfg) return cfg
  const files = uppy.getFiles()
  const rows: Cell[][] = files.map(f => [
    { v: f.name ?? 'file', on: true },
    (f.extension ?? 'file').toUpperCase(),
    { v: 'Indexed', pill: 'ok' },
  ])
  const status: RunSkill['subs'][number]['status'] = files.length
    ? ['ok', `Received ${files.length} file${files.length === 1 ? '' : 's'}, scanned clean and indexed for search`]
    : ['ok', 'No files uploaded yet']
  return { ...cfg, subs: cfg.subs.map((s, i) => i === 0 ? { ...s, status, cards: s.cards.map(c => ({ ...c, blocks: c.blocks.map(b => b.t === 'table' ? { ...b, head: ['File', 'Type', 'Status'], rows } : b) })) } : s) }
}

export const RUNS: Record<string, RunSkill> = {
  intake: {
    name: 'Data Intake',
    hook: 'Files indexed, context recorded, missing data flagged - never guessed',
    subs: [
      { name: 'Document Ingestion', human: true, status: ['ok', 'Received 5 files, scanned clean and indexed for search'], cards: [
        { title: 'Uploaded files', icon: 'tb-files', edit: true, blocks: [
          { t: 'table', head: ['Document', 'File', 'Status'], rows: [] },
        ] },
      ] },
      { name: 'Process Data Capture', human: false, status: ['ok', 'Captured 20 operations with machines and tools from the routing sheet'], cards: [
        { title: 'Captured process data', icon: 'tb-file-code', edit: true, blocks: [
          { t: 'table', head: ['Opn', 'Operation', 'Machine / tool', 'Source'], rows: [
            ['10', 'Label printing and sleeve cutting', 'Label printer', 'Routing p1'],
            ['30', 'Outer jacket removal', 'Stripping machine', 'Routing p1'],
            ['80', { v: 'Crimping, terminal A', on: true }, 'Crimping press', 'Routing p2'],
            ['90', 'Pull test', 'Pull tester', 'Routing p2'],
            ['160', 'Functional testing', 'Continuity tester', 'Routing p3'],
          ] },
        ], foot: 'Showing 5 of 20 operations' },
      ] },
      { name: 'Part and customer context', human: false, status: ['ok', 'Recorded the part and customer context from the drawing and requirements'], cards: [
        { title: 'Part and customer', icon: 'tb-transform', edit: true, blocks: [
          { t: 'kv', rows: [['Part number', 'ABC-MOCK-001'], ['Revision', 'A'], ['Customer', 'ABC Customer'], ['BOM items', '10'], ['Annual volume', '24,000']] },
        ] },
        { title: 'Customer requirements', icon: 'tb-clipboard-check', edit: true, blocks: [
          { t: 'table', head: ['Requirement', 'Value', 'Source'], rows: [
            ['Overall length', { v: '1200 +/- 10 mm', on: true }, 'Drawing'],
            ['Pull force', 'min 150 N', 'Cust. req.'],
            ['Electrical', '100% continuity', 'Cust. req.'],
            ['Packing', 'Poly bag, 5 per carton', 'Cust. req.'],
          ] },
        ] },
        { title: 'Applicable standards', icon: 'tb-certificate', blocks: [
          { t: 'chain', items: ['IATF 16949', 'AIAG-VDA FMEA', 'Customer specific'] },
        ] },
      ] },
      { name: 'Missing-Data Check', human: false, status: ['warn', 'Checked 12 inputs: 10 found, 2 missing. Halted and notified the quality engineer'], cards: [
        { title: 'Input checklist', icon: 'tb-search', edit: true, blocks: [
          { t: 'table', head: ['Input', 'Status'], rows: [
            ['Part drawing', { v: 'Found', pill: 'ok' }],
            ['BOM', { v: 'Found', pill: 'ok' }],
            ['Routing sheet', { v: 'Found', pill: 'ok' }],
            ['Customer requirements', { v: 'Found', pill: 'ok' }],
            [{ v: 'PFMEA template', on: true }, { v: 'Missing', pill: 'err' }],
            ['Inspection checksheets', { v: 'Missing', pill: 'err' }],
          ] },
        ] },
      ] },
    ],
  },
  pfd: {
    name: 'PFD Generation',
    hook: 'PFD draft filled from the captured process data - 20 operations, classified',
    subs: [
      { name: 'Step structuring', human: false, status: ['ok', 'Structured 20 operations in routing order, numbered OPN 10 to OPN 200'], cards: [
        { title: 'Structured operation list', icon: 'tb-schema', edit: true, blocks: [
          { t: 'table', head: ['Opn', 'Description of operation'], rows: [
            ['10', 'Label printing and sleeve cutting'],
            ['20', 'Cable length check'],
            ['30', { v: 'Outer jacket removal', on: true }],
            ['40', 'Cable preparation'],
            ['50', 'Cutting to length'],
            ['60', 'Taping'],
          ] },
        ], foot: 'Showing 6 of 20 - no gaps, no duplicates' },
      ] },
      { name: 'Step classification', human: false, status: ['ok', 'Classified every operation: process, inspection, transport, delay or storage'], cards: [
        { title: 'Classification', icon: 'tb-list-check', edit: true, blocks: [
          { t: 'table', head: ['Opn', 'Operation', 'Type'], rows: [
            ['10', 'Label printing', 'Process'],
            ['20', 'Cable length check', 'Inspection'],
            ['80', { v: 'Crimping, terminal A', on: true }, 'Process'],
            ['90', 'Pull test', 'Inspection'],
            ['200', 'Packing', 'Process'],
          ] },
        ] },
        { title: 'Steps by type', icon: 'tb-table', blocks: [
          { t: 'kv', rows: [['Process', '13'], ['Inspection', '6'], ['Storage', '1'], ['Transport', '0']] },
        ] },
      ] },
      { name: 'PFD document', human: false, status: ['ok', 'Filled the PFD template: header, 20 operation rows and symbols'], cards: [
        { title: 'Flow preview', icon: 'tb-git-branch', blocks: [
          { t: 'chain', items: ['START', 'Op 10', 'Op 20', 'Op 30', '...', 'Op 200', 'END'] },
        ] },
        { title: 'PFD preview', icon: 'tb-file-text', edit: true, blocks: [
          { t: 'table', head: ['Opn', 'Description', 'Op', 'Insp.'], rows: [
            ['10', 'Label printing and sleeve cutting', 'Yes', ''],
            ['20', { v: 'Cable length check', on: true }, '', 'Yes'],
            ['30', 'Outer jacket removal', 'Yes', ''],
          ] },
        ], foot: 'Rows filled 20 / 20 - matches the template - opens in Excel' },
      ] },
    ],
  },
  pfmea: {
    name: 'PFMEA Generation',
    hook: 'PFMEA draft ready - IATF gaps flagged, ratings come from the team',
    subs: [
      { name: 'Structure and function', human: false, status: ['ok', 'Took each PFD operation as a process item with work elements, function and requirement'], cards: [
        { title: 'Structure and function', icon: 'tb-schema', edit: true, blocks: [
          { t: 'table', head: ['Process item', 'Work element', 'Function'], rows: [
            ['OPN 80 Crimping', 'Machine: crimping press', 'Form a gas-tight crimp'],
            ['OPN 80 Crimping', { v: 'Man: operator', on: true }, 'Load and release terminal'],
            ['OPN 90 Pull test', 'Tool: pull tester', 'Verify pull force'],
            ['OPN 160 Testing', 'Tool: continuity tester', 'Confirm electrical path'],
          ] },
        ], foot: '20 process items - 64 work elements - 0 without a function' },
      ] },
      { name: 'Failure analysis', human: false, status: ['ok', 'Drafted failure modes, effects, causes and current controls'], cards: [
        { title: 'Failure analysis', icon: 'tb-alert-triangle', edit: true, blocks: [
          { t: 'table', head: ['Opn', 'Failure mode', 'Effect', 'Cause', 'Control'], rows: [
            ['80', 'Under-crimp', 'Loose terminal', 'Press setting', 'First-off check'],
            ['80', { v: 'Wrong terminal', on: true }, 'Wrong fit', 'Mixed bins', 'Visual'],
            ['90', 'Pull test skipped', 'Weak joint ships', 'Operator miss', 'Checklist'],
            ['160', 'False pass', 'Open circuit ships', 'Tester fault', 'Daily master'],
          ] },
        ], foot: '34 failure modes - 71 causes - S, O and D are not set by the agent' },
      ] },
      { name: 'IATF 16949 standards check', human: false, status: ['warn', 'Checked the draft against the IATF 16949 list: 18 of 20 pass, 2 flagged'], cards: [
        { title: 'Standards check', icon: 'tb-certificate', edit: true, blocks: [
          { t: 'table', head: ['Check', 'Result'], rows: [
            ['Every process step covered', { v: 'Pass', pill: 'ok' }],
            ['Special characteristics identified', { v: 'Pass', pill: 'ok' }],
            ['Customer specific requirements', { v: 'Pass', pill: 'ok' }],
            [{ v: 'Detection controls named', on: true }, { v: 'Flag', pill: 'warn' }],
            ['Prevention controls named', { v: 'Flag', pill: 'warn' }],
          ] },
        ], foot: 'Fix the 2 flagged items before the AIAG-VDA rating starts' },
      ] },
      { name: 'AIAG-VDA risk rating', human: true, status: ['ok', 'Rating table prepared - the team sets Severity, Occurrence and Detection'], cards: [
        { title: 'Rating input', icon: 'tb-table', edit: true, blocks: [
          { t: 'table', head: ['Failure mode', 'S', 'O', 'D', 'AP'], rows: [
            ['Under-crimp', { v: '9', on: true }, '4', '3', 'M'],
            ['Wrong terminal', '7', '3', '5', 'M'],
            ['Pull test skipped', '8', '', '', '--'],
            ['False pass', '9', '', '', '--'],
          ] },
        ], foot: 'Rated 2 of 34 - 0 high priority so far' },
      ] },
    ],
  },
  cp: {
    name: 'Control Plan Generation',
    hook: 'Control Plan draft ready - consistent both ways, approval comes next',
    subs: [
      { name: 'PFMEA to Control Plan mapping', human: false, status: ['ok', 'Read the approved PFMEA and matched each failure mode to a Control Plan row'], cards: [
        { title: 'PFMEA to Control Plan', icon: 'tb-git-branch', blocks: [
          { t: 'chain', items: ['34 failure modes', 'Mapped', '34 CP rows'] },
        ] },
        { title: 'Mapping (top rows)', icon: 'tb-table', edit: true, blocks: [
          { t: 'table', head: ['PFMEA row', 'Control Plan row', 'Special'], rows: [
            ['FM-08 Under-crimp', 'CP-08 Crimp height', 'Yes'],
            ['FM-12 Wrong terminal', { v: 'CP-12 Terminal check', on: true }, ''],
            ['FM-21 Pull test skipped', 'CP-21 Pull force', 'Yes'],
          ] },
        ], foot: 'Mapped 34 of 34 - 0 unmapped' },
      ] },
      { name: 'Characteristics and methods', human: false, status: ['ok', 'Filled characteristics, specification, method, sample size and frequency'], cards: [
        { title: 'Control Plan draft - top rows', icon: 'tb-table', edit: true, blocks: [
          { t: 'table', head: ['Characteristic', 'Spec', 'Method', 'Freq'], rows: [
            ['Crimp height', { v: '0.9 +/- 0.05', on: true }, 'Micrometer', '1/25'],
            ['Overall length', '1200 +/- 10', 'Steel rule', '1/50'],
            ['Pull force', 'min 150 N', 'Pull tester', '1/lot'],
            ['Continuity', 'Pass', 'Tester', '100%'],
          ] },
        ], foot: 'Showing 4 of 34 rows - all complete - 6 special characteristics' },
      ] },
      { name: 'Reaction plans', human: false, status: ['ok', 'Wrote the reaction when a check fails and set the owner for each one'], cards: [
        { title: 'Reaction plans', icon: 'tb-shield-check', edit: true, blocks: [
          { t: 'table', head: ['Characteristic', 'If it fails', 'Owner'], rows: [
            ['Crimp height', { v: 'Stop, contain, call supervisor', on: true }, 'Operator'],
            ['Pull force', 'Quarantine lot, re-test', 'Inspector'],
            ['Continuity', 'Scrap part, log', 'Operator'],
            ['Label', 'Re-label, check lot', 'Operator'],
          ] },
        ], foot: 'Reaction plans drafted 34 of 34 - contain, stop, escalate' },
      ] },
      { name: 'Consistency check', human: false, status: ['ok', 'Two-way consistency check passed'], cards: [
        { title: 'Consistency check', icon: 'tb-clipboard-check', blocks: [
          { t: 'table', head: ['Direction', 'Result'], rows: [
            ['Every PFMEA risk has a control', { v: 'Pass', pill: 'ok' }],
            ['Every control traces to a PFMEA row', { v: 'Pass', pill: 'ok' }],
            ['Special characteristics carried', { v: 'Pass', pill: 'ok' }],
          ] },
          { t: 'kv', rows: [['PFMEA risk <-> control matched', '34 / 34 rows'], ['Orphan controls', '0']] },
        ], foot: 'Control Plan draft is ready - it goes to Human Approval next' },
      ] },
    ],
  },
  '8d': {
    name: '8D Generation',
    hook: '8D report ready - root cause confirmed by the team, approval comes next',
    subs: [
      { name: 'Complaint intake (D0-D2)', human: true, status: ['ok', 'Complaint received, 8D opened and team suggested - confirm the facts (D0 to D2)'], cards: [
        { title: 'Complaint (D0)', icon: 'tb-alert-circle', blocks: [
          { t: 'kv', rows: [['Complaint no', 'C-2026-014'], ['Part', 'ABC-MOCK-001 Rev A'], ['Emergency action', 'Stop shipment, check stock']] },
        ] },
        { title: 'Team (D1)', icon: 'tb-user-check', edit: true, blocks: [
          { t: 'table', head: ['Role', 'Function', 'Status'], rows: [
            ['Leader', 'Quality', 'Suggested'],
            ['Member', { v: 'Production', on: true }, 'Suggested'],
            ['Member', 'Engineering', 'Suggested'],
          ] },
        ] },
        { title: 'Problem description (D2)', icon: 'tb-file-text', edit: true, blocks: [
          { t: 'table', head: ['What', 'Where', 'When', 'How many'], rows: [
            ['Terminal loose', { v: 'Op 80 crimp', on: true }, 'Week 47', '12 pcs'],
          ] },
        ] },
      ] },
      { name: 'Containment and root cause (D3-D4)', human: true, status: ['ok', 'Containment listed and 5-Why drafted - the team confirms the root cause (D3 to D4)'], cards: [
        { title: 'Containment (D3)', icon: 'tb-shield-check', edit: true, blocks: [
          { t: 'table', head: ['Action', 'Where', 'Owner'], rows: [
            ['Sort stock', 'Warehouse', 'Quality'],
            [{ v: '100% pull test', on: true }, 'Line', 'Production'],
            ['Inform customer', 'Customer', 'Sales'],
          ] },
        ] },
        { title: '5-Why chain (draft)', icon: 'tb-git-branch', blocks: [
          { t: 'chain', items: ['Terminal loose', 'Under-crimp', 'Setting drifted', 'No setup check', 'No first-off rule'] },
        ], foot: 'Root cause must be a system cause - human error is rejected' },
      ] },
      { name: 'Corrective and preventive action (D5-D7)', human: false, status: ['ok', 'Corrective and preventive actions proposed with owners and dates (D5 to D7)'], cards: [
        { title: 'Actions', icon: 'tb-clipboard-check', edit: true, blocks: [
          { t: 'table', head: ['Step', 'Action', 'Owner', 'Due'], rows: [
            ['D5', { v: 'Add first-off crimp height check', on: true }, 'Production', 'Dec 10'],
            ['D6', 'Run 3 lots, verify no repeat', 'Quality', 'Dec 24'],
            ['D7', 'Add setup check to CP-08', 'Engineering', 'Dec 12'],
          ] },
        ] },
        { title: 'Proposed document updates', icon: 'tb-file-text', blocks: [
          { t: 'table', head: ['Document', 'Row', 'Change'], rows: [
            ['PFMEA', 'FM-08', 'Detection control added'],
            ['Control Plan', 'CP-08', 'Frequency 1/25 to 1/10'],
          ] },
        ], foot: 'Actions with owner and date: 3 of 3' },
      ] },
      { name: 'Closure and customer report (D8)', human: false, status: ['ok', '8D closed - the customer-facing report is built'], cards: [
        { title: 'Report sections', icon: 'tb-certificate', blocks: [
          { t: 'table', head: ['Section', 'Status'], rows: [
            ['D0 Emergency response', { v: 'Done', pill: 'ok' }],
            ['D1 to D2 Team and problem', { v: 'Done', pill: 'ok' }],
            ['D3 to D4 Containment and cause', { v: 'Done', pill: 'ok' }],
            ['D5 to D7 Actions', { v: 'Done', pill: 'ok' }],
            ['D8 Closure', { v: 'Done', pill: 'ok' }],
          ] },
        ] },
        { title: 'Report', icon: 'tb-file-text', blocks: [
          { t: 'kv', rows: [['Format', 'Excel + PDF'], ['Pages', '2'], ['Goes to', 'Human Approval first']] },
        ] },
      ] },
    ],
  },
  approval: {
    name: 'Human Approval',
    hook: 'Only approved drafts are released - everything else stays locked',
    subs: [
      { name: 'Quality engineer review', human: true, status: ['ok', 'Collected all drafts and highlighted the rows that changed'], cards: [
        { title: 'Drafts waiting', icon: 'tb-table', edit: true, blocks: [
          { t: 'table', head: ['Document', 'Rows', 'Flags', 'State'], rows: [
            ['PFD', '20', '0', 'Review'],
            [{ v: 'PFMEA', on: true }, '34', '2', 'Review'],
            ['Control Plan', '34', '0', 'Review'],
            ['8D report', '8 sections', '0', 'Review'],
          ] },
        ] },
        { title: 'Comments', icon: 'tb-pencil', blocks: [
          { t: 'kv', rows: [['Open comments', '2'], ['Last comment', 'Check row FM-12']] },
        ] },
      ] },
      { name: 'Cross-functional rating input', human: true, status: ['ok', 'Rating sheet sent - 2 of 3 functions have answered, waiting for Production'], cards: [
        { title: 'Team input', icon: 'tb-user-check', blocks: [
          { t: 'table', head: ['Function', 'Person', 'Status'], rows: [
            ['Design', 'Reviewer A', { v: 'Done', pill: 'ok' }],
            ['Quality', 'Reviewer B', { v: 'Done', pill: 'ok' }],
            ['Production', 'Reviewer C', { v: 'Waiting', pill: 'warn' }],
          ] },
        ] },
        { title: 'Rating spread (top rows)', icon: 'tb-table', edit: true, blocks: [
          { t: 'table', head: ['Failure mode', 'S', 'O', 'D', 'Agree?'], rows: [
            ['Under-crimp', '9', '4', '3', 'Yes'],
            ['Wrong terminal', { v: '7', on: true }, '3-5', '5', { v: 'Talk', pill: 'warn' }],
          ] },
        ] },
      ] },
      { name: 'Approval decision', human: true, status: ['ok', 'Reviews done and ratings agreed - waiting for your decision'], cards: [
        { title: 'Approval summary', icon: 'tb-shield-check', blocks: [
          { t: 'kv', rows: [['PFD', 'Ready'], ['PFMEA', 'Ready'], ['Control Plan', 'Ready'], ['8D report', 'Ready']] },
        ] },
      ] },
      { name: 'Change approval', human: true, status: ['ok', 'An approved row was edited after an 8D - the changes are highlighted'], cards: [
        { title: 'Change request', icon: 'tb-pencil', edit: true, blocks: [
          { t: 'table', head: ['Doc / row', 'Before', 'After'], rows: [
            ['PFMEA FM-08', 'Detection 4', { v: 'Detection 3', on: true }],
            ['Control Plan CP-08', '1/25', '1/10'],
            ['Revision', 'A', 'B (pending)'],
          ] },
        ] },
        { title: 'Impact', icon: 'tb-alert-triangle', blocks: [
          { t: 'kv', rows: [['Documents affected', '2'], ['Needs re-approval', 'Yes']] },
        ] },
      ] },
    ],
  },
  output: {
    name: 'Output and Audit',
    hook: 'Approved documents exported - every step in the audit trail',
    subs: [
      { name: 'Document export', human: false, status: ['ok', 'Took the approved documents and built the Excel and Word files'], cards: [
        { title: 'Files ready', icon: 'tb-files', blocks: [
          { t: 'table', head: ['File', 'Format', 'Size'], rows: [
            ['PFD', 'Excel', '48 KB'],
            ['PFMEA', 'Excel', '212 KB'],
            ['Control Plan', 'Excel', '160 KB'],
            [{ v: '8D report', on: true }, 'Word', '90 KB'],
          ] },
        ] },
        { title: 'Export progress', icon: 'tb-table', blocks: [
          { t: 'kv', rows: [['PFD', '100%'], ['PFMEA', '100%'], ['Control Plan', '100%'], ['8D report', '80%']] },
        ] },
      ] },
      { name: 'Audit trail', human: false, status: ['ok', 'Recorded every draft, edit, rating and approval - stamped who and when'], cards: [
        { title: 'Audit trail (latest)', icon: 'clock', blocks: [
          { t: 'table', head: ['Time', 'Who', 'Action'], rows: [
            ['10:42', 'Agent', 'Generated PFMEA draft'],
            ['11:05', 'Reviewer B', 'Entered S, O, D'],
            ['11:30', 'Reviewer A', { v: 'Edited FM-12', on: true }],
            ['12:10', 'Quality lead', 'Approved Control Plan'],
          ] },
          { t: 'kv', rows: [['Entries today', '48'], ['Edits without a name', '0']] },
        ] },
      ] },
      { name: 'Revision control', human: false, status: ['ok', 'Revision number and date set - compared with the last revision'], cards: [
        { title: 'Revision history', icon: 'tb-refresh', blocks: [
          { t: 'table', head: ['Rev', 'Date', 'Change', 'Approved by'], rows: [
            ['A', 'Dec 02', 'First release', 'Quality lead'],
            ['B', 'Dec 12', { v: 'CP-08 frequency', on: true }, 'Quality lead (pending)'],
          ] },
          { t: 'kv', rows: [['Active revision', 'A'], ['Pending', 'B']] },
        ] },
      ] },
      { name: 'Alerts', human: false, status: ['warn', 'Watching data, approvals and due dates - 2 items need attention'], cards: [
        { title: 'Alerts', icon: 'tb-alert-circle', edit: true, blocks: [
          { t: 'table', head: ['Alert', 'Sent to', 'Channel'], rows: [
            [{ v: 'Missing data', on: true }, 'Quality manager', 'Email, app'],
            ['Approval waiting', 'Reviewer C', 'Email, app'],
          ] },
        ], foot: '2 input files missing - PFMEA has waited 2 days for Production rating' },
      ] },
    ],
  },
}

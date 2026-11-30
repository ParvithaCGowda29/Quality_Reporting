// OUTPUT pane runs, one per skill: what the right pane shows while a skill works through its sub-skills.
// Per sub-skill: one status line, then its documents (tables / key-values / chains) with inline editing on
// the marked cell; `human` sub-skills stop on Approve, automated ones move on by themselves. The rail reads
// the same flags for its tracker icons (bull = automated, person = human in the loop).
// Content is the approved wireframe set (28 Nov 2026): part ABC-MOCK-001 throughout.

export type Pill = 'ok' | 'warn' | 'err'
export type Cell = string | { v: string; on?: boolean; pill?: Pill }
export type Block =
  | { t: 'table'; head: string[]; rows: Cell[][] }
  | { t: 'kv'; rows: [string, string][] }
  | { t: 'chain'; items: string[] }
export interface RunCard { title: string; icon: string; edit?: boolean; blocks: Block[]; foot?: string }
export interface RunSub { name: string; human: boolean; status: ['ok' | 'warn', string]; cards: RunCard[] }
export interface RunSkill { name: string; hook: string; subs: RunSub[] }

export const RUNS: Record<string, RunSkill> = {
  intake: {
    name: 'Data Intake',
    hook: 'Files indexed, context recorded, missing data flagged - never guessed',
    subs: [
      { name: 'Document Ingestion', human: true, status: ['ok', 'Received 5 files, scanned clean and indexed for search'], cards: [
        { title: 'Uploaded files', icon: 'tb-files', edit: true, blocks: [
          { t: 'table', head: ['Document', 'File', 'Status'], rows: [
            ['Part drawing', { v: 'ABC-MOCK-001_Drawing.pdf', on: true }, { v: 'Indexed', pill: 'ok' }],
            ['BOM', 'ABC-MOCK-001_BOM.xlsx', { v: 'Indexed', pill: 'ok' }],
            ['Routing sheet', 'ABC-MOCK-001_Routing.xlsx', { v: 'Indexed', pill: 'ok' }],
            ['Customer requirements', 'ABC-MOCK-001_CustReq.pdf', { v: 'Indexed', pill: 'ok' }],
            ['PFD template', 'ABC_PFD_Template.xlsx', { v: 'Indexed', pill: 'ok' }],
          ] },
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
}

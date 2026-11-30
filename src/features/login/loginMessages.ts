// Showcase messages on the login panel. Add or remove one line; the carousel adapts.
export interface LoginMessage { headline: string; flow: string }

export const LOGIN_MESSAGES: LoginMessage[] = [
  { headline: 'From part documents to a full quality package.', flow: 'Intake > PFD > PFMEA > Control Plan' },
  { headline: 'Every draft checked against IATF 16949.', flow: 'Draft > Standards check > Gaps flagged' },
  { headline: 'Nothing releases without your approval.', flow: 'Draft > Review > Approve > Release' },
  { headline: 'An 8D report when a complaint lands.', flow: 'Complaint > Contain > Root cause > Correct' },
]

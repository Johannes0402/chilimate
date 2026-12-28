export type Role = "admin" | "member";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
};

export type Investor = {
  id: string;
  display_name: string;
  target_usd: string;
  /** Euro target for kapitaalinleg. The stored number is the euro amount. */
  target_eur: string | null;
  notes: string;
  active: boolean;
  sort_order: number;
  created_at: string;
  contributed_usd?: string;
  /** Sum of kapitaalinleg in euro. Same figures as the recorded amounts. */
  contributed_eur?: string;
};

export type Contribution = {
  id: string;
  investor_id: string;
  amount: string;
  currency: "USD" | "EUR" | "NIO";
  amount_usd: string;
  contributed_on: string;
  note: string;
  created_at: string;
};

export type TxStatus = "pending" | "approved" | "rejected";
export type TxFunding = "kas" | "voorgeschoten";
export type TxDirection = "in" | "uit";

export type LedgerTransaction = {
  id: string;
  amount: string;
  currency: "USD" | "EUR" | "NIO";
  fx_rate: string;
  amount_usd: string;
  category: string;
  description: string;
  funding: TxFunding;
  direction: TxDirection;
  status: TxStatus;
  paid_by_name: string;
  transaction_date: string;
  created_by: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  receipt_name?: string;
  receipt_mime?: string;
  has_receipt?: boolean | string;
  /** When set, this booking repays an open community claim (see open-community-claims). */
  claim_id?: string | null;
  /** Display name of the admin who approved/rejected (joined). */
  approved_by_name?: string | null;
  /** Set when an admin checked off that a private advance was repaid. */
  reimbursed_at?: string | null;
  reimbursed_by?: string | null;
  reimbursed_by_name?: string | null;
  corrected_by?: string | null;
  corrected_at?: string | null;
};

export type BudgetItem = {
  id: string;
  year: number;
  label: string;
  planned_usd: string;
  sort_order: number;
};

export type Meeting = {
  id: string;
  meeting_date: string;
  title: string;
  attendees: string;
  body: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type ActionItem = {
  id: string;
  meeting_id: string;
  title: string;
  owner: string;
  due_date: string | null;
  done: boolean;
  created_at: string;
};

export type AppUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  active: boolean;
  failed_login_count: number;
  locked_at: string | null;
  last_seen_at: string | null;
  created_at: string;
};

export type PasswordResetRequest = {
  id: string;
  user_id: string;
  email: string;
  status: "pending" | "approved" | "rejected";
  note: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  name?: string;
};

export type CommunityDuePayment = {
  id: string;
  investor_id: string;
  year: number;
  amount_usd: string;
  amount_eur: string | null;
  paid_on: string;
  period_label: string;
  note: string;
  created_at: string;
};

export type DueStatus = {
  investor_id: string;
  display_name: string;
  year: number;
  /** Canonical annual due in EUR */
  annual_due_eur: number;
  monthly_due_eur: number;
  paid_eur: number;
  remaining_eur: number;
  /** Live USD equivalents (EUR × current FX) for display */
  annual_due: number;
  monthly_due: number;
  paid_usd: number;
  remaining_usd: number;
  months_covered: number;
  status: "betaald" | "deels" | "due";
};

export type CommunityAgreement = {
  id: string;
  title: string;
  body: string;
  sort_order: number;
  active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type ProposalCategory = "verbetering" | "investering";
export type ProposalStatus = "open" | "closed";
export type ProposalOutcome = "aangenomen" | "afgewezen";
export type ProposalVoteChoice = "ok" | "nee" | "geen_mening" | "groepsoverleg";
export type ProposalMeetingStatus = "collecting";
export type ProposalMeetingCallMode = "portal" | "external";

export type ProposalOutcomeSource = "auto" | "admin";
export type ProposalKompasChoice = "recorded" | "skipped";

export type Proposal = {
  id: string;
  author_id: string | null;
  author_name?: string | null;
  title: string;
  body: string;
  category: ProposalCategory;
  voting_days: number;
  starts_at: string;
  ends_at: string;
  status: ProposalStatus;
  outcome: ProposalOutcome | null;
  outcome_source: ProposalOutcomeSource | null;
  outcome_set_by: string | null;
  outcome_set_by_name?: string | null;
  outcome_set_at: string | null;
  parent_proposal_id: string | null;
  parent_title?: string | null;
  source_vote_id: string | null;
  reminder_sent_at: string | null;
  kompas_choice: ProposalKompasChoice | null;
  kompas_agreement_id: string | null;
  created_at: string;
  vote_count?: number;
  my_choice?: ProposalVoteChoice | null;
  child_count?: number;
  attachment_count?: number;
  vote_round: number;
  meeting_status: ProposalMeetingStatus | null;
  meeting_requested_by: string | null;
  meeting_chosen_slot_id: string | null;
  meeting_chosen_at: string | null;
  meeting_call_mode: ProposalMeetingCallMode | null;
  meeting_external_url: string | null;
  meeting_room_name: string | null;
  my_meeting_answered?: boolean;
};

export type OnlineMeeting = {
  proposal_id: string;
  title: string;
  starts_at: string;
  call_mode: ProposalMeetingCallMode;
  external_url: string | null;
  room_name: string | null;
};

export type ProposalMeetingSlot = {
  id: string;
  proposal_id: string;
  vote_round: number;
  starts_at: string;
  sort_order: number;
};

export type ProposalMeetingResponse = {
  investor_id: string;
  investor_name?: string;
  user_id: string;
  none_available: boolean;
  updated_at: string;
  slot_ids: string[];
};

export type ProposalMeetingAdminResponse = {
  user_id: string;
  admin_name?: string;
  none_available: boolean;
  updated_at: string;
  slot_ids: string[];
};

export type ProposalVoteHistory = ProposalVote & {
  vote_round: number;
};

export type ProposalAttachment = {
  id: string;
  proposal_id: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  uploaded_by: string | null;
  created_at: string;
};

export type ProposalVote = {
  id: string;
  proposal_id: string;
  user_id: string;
  investor_id: string;
  investor_name?: string;
  voter_name?: string;
  choice: ProposalVoteChoice;
  counter_proposal: string;
  comment: string;
  created_at: string;
  updated_at: string;
};

export type ProposalVoteComment = {
  id: string;
  proposal_id: string;
  investor_id: string;
  user_id: string;
  body: string;
  created_at: string;
  author_name?: string;
  investor_name?: string;
};

export type InvestorMember = {
  user_id: string;
  investor_id: string;
  user_name?: string;
  user_email?: string;
  investor_name?: string;
};

export type ProposalTally = {
  ok: number;
  nee: number;
  geen_mening: number;
  groepsoverleg: number;
  stilzwijgend: number;
  /** Active investor units (not portal logins). */
  active_units: number;
  voted: number;
  /** ok + oude geen_mening + stilzwijgend; groepsoverleg telt niet mee */
  akkoord_total: number;
};

export type OutboundEmailKind = "broadcast" | "meeting" | "targeted" | "proposal";

export type OutboundEmail = {
  id: string;
  kind: OutboundEmailKind;
  subject: string;
  body: string;
  sent_by: string | null;
  sent_by_name: string;
  recipient_count: number;
  recipients: { email: string; name: string }[];
  sent_count: number;
  failed_count: number;
  error: string;
  created_at: string;
};

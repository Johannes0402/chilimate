import { approvedBudgetBalanceEur } from "./budget-pots";
import { sql } from "./db";
import { toUsd } from "./format";
import { ensureSeeded } from "./seed";
import type {
  ActionItem,
  AppUser,
  BudgetItem,
  CommunityAgreement,
  CommunityDuePayment,
  Contribution,
  DueStatus,
  Investor,
  LedgerTransaction,
  Meeting,
  OutboundEmail,
  InvestorMember,
  Proposal,
  ProposalAttachment,
  ProposalMeetingAdminResponse,
  ProposalMeetingResponse,
  ProposalMeetingSlot,
  ProposalTally,
  ProposalVote,
  ProposalVoteChoice,
  ProposalVoteComment,
  ProposalVoteHistory,
} from "./types";

export async function readyDb() {
  await ensureSeeded();
}

export async function getFxRates(options?: { fresh?: boolean }) {
  await readyDb();
  const { resolveFxRates } = await import("./fx");
  return resolveFxRates(options);
}

/** @deprecated Prefer getFxRates — kept for older EUR-only call sites. */
export async function getFxRate() {
  return (await getFxRates()).eurUsd;
}

export async function getCommunityName() {
  await readyDb();
  const rows = await sql<{ value: string }>(
    "select value from settings where key = 'community_name' limit 1",
  );
  return rows[0]?.value ?? "Chilamate";
}

export async function getSetting(key: string) {
  await readyDb();
  const rows = await sql<{ value: string }>(
    "select value from settings where key = $1 limit 1",
    [key],
  );
  return rows[0]?.value ?? null;
}

/** Fictional placeholder slots (e.g. open unit) — never show as real investors. */
export function isPlaceholderInvestor(displayName: string) {
  const n = displayName.toLowerCase();
  return n.includes("open plek") || n.includes("nieuwe mensen");
}

export async function listInvestors(options?: { includeInactive?: boolean }) {
  await readyDb();
  const includeInactive = options?.includeInactive === true;
  const rates = await getFxRates();
  const eurUsd = rates.eurUsd > 0 ? rates.eurUsd : 1;
  const nioPerUsd = rates.nioPerUsd > 0 ? rates.nioPerUsd : 1;
  const rows = await sql<Investor & { contributed_usd: string; contributed_eur: string }>(
    `select i.*,
            coalesce(sum(c.amount_usd), 0)::text as contributed_usd,
            coalesce(sum(
              case
                when c.id is null then 0
                when c.currency = 'EUR' then c.amount
                when c.currency = 'NIO' then c.amount / $2 / $3
                else c.amount / $3
              end
            ), 0)::text as contributed_eur
     from investors i
     left join contributions c on c.investor_id = i.id
     where ($1::boolean or i.active = true)
       and i.display_name not ilike '%open plek%'
       and i.display_name not ilike '%nieuwe mensen%'
     group by i.id
     order by i.active desc, i.sort_order, i.display_name`,
    [includeInactive, nioPerUsd, eurUsd],
  );
  // Kapitaaltargets zijn eurobedragen. Het opgeslagen getal blijft staan.
  return rows.map((inv) => {
    const targetEur =
      inv.target_eur != null && Number(inv.target_eur) > 0
        ? Number(inv.target_eur)
        : Number(inv.target_usd);
    return {
      ...inv,
      target_eur: Number.isFinite(targetEur) ? targetEur.toFixed(2) : inv.target_eur,
      contributed_eur: inv.contributed_eur ?? inv.contributed_usd,
    };
  });
}

export async function listContributions(investorId?: string) {
  await readyDb();
  if (investorId) {
    return sql<Contribution>(
      `select * from contributions where investor_id = $1 order by contributed_on, created_at`,
      [investorId],
    );
  }
  return sql<Contribution>(
    `select * from contributions order by contributed_on, created_at`,
  );
}

export async function listTransactions(status?: string) {
  await readyDb();
  const select = `
    select t.id, t.amount, t.currency, t.fx_rate, t.amount_usd, t.category,
           t.description, t.funding, t.direction, t.status, t.paid_by_name,
           t.transaction_date, t.created_by, t.approved_by, t.approved_at,
           t.created_at, t.receipt_name, t.receipt_mime, t.claim_id,
           t.reimbursed_at, t.reimbursed_by,
           t.corrected_by, t.corrected_at,
           approver.name as approved_by_name,
           reimburser.name as reimbursed_by_name,
           exists(
             select 1 from transaction_receipts r where r.transaction_id = t.id
           ) as has_receipt
    from transactions t
    left join users approver on approver.id = t.approved_by
    left join users reimburser on reimburser.id = t.reimbursed_by`;
  if (status) {
    return sql<LedgerTransaction>(
      `${select}
       where t.status = $1
       order by t.transaction_date desc, t.created_at desc`,
      [status],
    );
  }
  return sql<LedgerTransaction>(
    `${select}
     order by t.transaction_date desc, t.created_at desc`,
  );
}

/** Sum of approved kasboek amounts linked to each open community claim. */
export async function claimRepaymentsPaidByClaimId() {
  await readyDb();
  const rows = await sql<{ claim_id: string; paid_usd: string }>(
    `select claim_id, coalesce(sum(amount_usd), 0)::text as paid_usd
     from transactions
     where status = 'approved'
       and claim_id is not null
       and claim_id <> ''
     group by claim_id`,
  );
  return Object.fromEntries(
    rows.map((r) => [r.claim_id, Number(r.paid_usd) || 0]),
  ) as Record<string, number>;
}

export async function dashboardStats() {
  await readyDb();
  const [cashIn] = await sql<{ total: string }>(
    `select coalesce(sum(amount_usd), 0)::text as total
     from transactions where status = 'approved' and direction = 'in' and funding = 'kas'`,
  );
  const [cashOut] = await sql<{ total: string }>(
    `select coalesce(sum(amount_usd), 0)::text as total
     from transactions where status = 'approved' and direction = 'uit' and funding = 'kas'`,
  );
  const [allOut] = await sql<{ total: string }>(
    `select coalesce(sum(amount_usd), 0)::text as total
     from transactions where status = 'approved' and direction = 'uit'`,
  );
  const [pending] = await sql<{ count: string }>(
    `select count(*)::text as count from transactions where status = 'pending'`,
  );
  const investors = await listInvestors();
  const totalContributed = investors.reduce(
    (sum, inv) => sum + Number(inv.contributed_eur ?? inv.contributed_usd ?? 0),
    0,
  );
  const openInleg = investors.reduce((sum, inv) => {
    const target = Number(inv.target_eur ?? inv.target_usd);
    const paid = Number(inv.contributed_eur ?? inv.contributed_usd);
    const gap = target - paid;
    return sum + (gap > 0 ? gap : 0);
  }, 0);

  const kasboek =
    Number(cashIn?.total ?? 0) - Number(cashOut?.total ?? 0);
  const budgetEur = await approvedBudgetBalanceEur();

  return {
    totalContributed,
    totalSpent: Number(allOut?.total ?? 0),
    kasboekBalance: kasboek,
    budgetEur,
    kasBalance: kasboek,
    pendingCount: Number(pending?.count ?? 0),
    openInleg,
    investorCount: investors.length,
  };
}

export async function listBudgetItems(year?: number) {
  await readyDb();
  if (year) {
    return sql<BudgetItem>(
      `select * from budget_items where year = $1 order by sort_order, label`,
      [year],
    );
  }
  return sql<BudgetItem>(
    `select * from budget_items order by year, sort_order, label`,
  );
}

export async function listMeetings() {
  await readyDb();
  return sql<Meeting>(
    `select * from meetings order by meeting_date desc, created_at desc`,
  );
}

export async function getMeeting(id: string) {
  await readyDb();
  const meetings = await sql<Meeting>(
    `select * from meetings where id = $1 limit 1`,
    [id],
  );
  const actions = await sql<ActionItem>(
    `select * from action_items where meeting_id = $1 order by done, due_date nulls last, created_at`,
    [id],
  );
  return { meeting: meetings[0] ?? null, actions };
}

export async function listUsers() {
  await readyDb();
  return sql<AppUser>(
    `select id, email, name, role, active, failed_login_count, locked_at,
            last_seen_at, created_at
     from users
     order by created_at`,
  );
}

export async function listPendingPasswordResets() {
  await readyDb();
  return sql<
    import("./types").PasswordResetRequest & { name: string }
  >(
    `select r.id, r.user_id, r.email, r.status, r.note, r.reviewed_by,
            r.reviewed_at, r.created_at, u.name
     from password_reset_requests r
     join users u on u.id = r.user_id
     where r.status = 'pending'
     order by r.created_at`,
  );
}

export async function listOutboundEmails(limit = 40) {
  await readyDb();
  const rows = await sql<
    Omit<OutboundEmail, "recipients"> & { recipients: unknown }
  >(
    `select id, kind, subject, body, sent_by, sent_by_name, recipient_count,
            recipients, sent_count, failed_count, error, created_at
     from outbound_emails
     order by created_at desc
     limit $1`,
    [Math.min(Math.max(limit, 1), 100)],
  );
  return rows.map((row) => {
    let recipients: OutboundEmail["recipients"] = [];
    const raw = row.recipients;
    if (Array.isArray(raw)) {
      recipients = raw
        .map((r) => {
          if (!r || typeof r !== "object") return null;
          const email = String((r as { email?: unknown }).email ?? "").trim();
          const name = String((r as { name?: unknown }).name ?? "").trim();
          if (!email) return null;
          return { email, name };
        })
        .filter((r): r is { email: string; name: string } => Boolean(r));
    }
    return { ...row, recipients };
  });
}

export async function spendingByCategory() {
  await readyDb();
  return sql<{ category: string; total: string }>(
    `select category, coalesce(sum(amount_usd), 0)::text as total
     from transactions
     where status = 'approved' and direction = 'uit'
     group by category
     order by
       case category
         when 'Land' then 1
         when 'Bouw' then 2
         when 'Water' then 3
         when 'Rancho' then 4
         else 100
       end,
       sum(amount_usd) desc`,
  );
}

export async function getCommunityDueSettings() {
  await readyDb();
  const [rows, rates] = await Promise.all([
    sql<{ key: string; value: string }>(
      `select key, value from settings
       where key in (
         'annual_community_due_eur',
         'annual_community_due_usd',
         'community_dues_start_year'
       )`,
    ),
    getFxRates(),
  ]);
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const annualDueEur = Number(map.annual_community_due_eur ?? 2400);
  const annualDueUsd = toUsd(annualDueEur, "EUR", rates);
  return {
    annualDueEur,
    annualDueUsd,
    startYear: Number(map.community_dues_start_year ?? 2026),
    fx: rates,
  };
}

export async function listCommunityDues(year: number) {
  await readyDb();
  return sql<CommunityDuePayment>(
    `select * from community_dues where year = $1 order by paid_on, created_at`,
    [year],
  );
}

export async function communityDueStatus(year: number): Promise<DueStatus[]> {
  const { annualDueEur, annualDueUsd, startYear, fx } =
    await getCommunityDueSettings();
  if (year < startYear) return [];

  const investors = await listInvestors();
  const payments = await listCommunityDues(year);
  const monthlyEur = annualDueEur / 12;
  const monthlyUsd = annualDueUsd / 12;
  const eurUsd = fx.eurUsd > 0 ? fx.eurUsd : 1.1;

  return investors
    .map((inv) => {
      const paidEur = payments
        .filter((p) => p.investor_id === inv.id)
        .reduce((sum, p) => {
          if (p.amount_eur != null && p.amount_eur !== "") {
            return sum + Number(p.amount_eur);
          }
          // Legacy USD-only rows: reverse at current FX for status.
          return sum + Number(p.amount_usd) / eurUsd;
        }, 0);
      const remainingEur = Math.max(0, annualDueEur - paidEur);
      const monthsCovered =
        monthlyEur > 0 ? Math.min(12, paidEur / monthlyEur) : 0;
      let status: DueStatus["status"] = "due";
      if (remainingEur <= 0.009) status = "betaald";
      else if (paidEur > 0) status = "deels";
      return {
        investor_id: inv.id,
        display_name: inv.display_name,
        year,
        annual_due_eur: annualDueEur,
        monthly_due_eur: monthlyEur,
        paid_eur: paidEur,
        remaining_eur: remainingEur,
        annual_due: annualDueUsd,
        monthly_due: monthlyUsd,
        paid_usd: toUsd(paidEur, "EUR", fx),
        remaining_usd: toUsd(remainingEur, "EUR", fx),
        months_covered: monthsCovered,
        status,
      };
    });
}

export async function listAgreements(options?: { includeInactive?: boolean }) {
  await readyDb();
  const includeInactive = options?.includeInactive === true;
  return sql<CommunityAgreement>(
    `select id, title, body, sort_order, active, created_by, created_at, updated_at
     from community_agreements
     where ($1::boolean or active = true)
     order by sort_order, title`,
    [includeInactive],
  );
}

export async function countActiveUsers() {
  await readyDb();
  const rows = await sql<{ n: string }>(
    `select count(*)::text as n from users where active = true`,
  );
  return Number(rows[0]?.n ?? 0);
}

/** Active investor units that cast/receive a vote (denominator for stilzwijgend). */
export async function countActiveInvestorUnits() {
  await readyDb();
  const rows = await sql<{ n: string }>(
    `select count(*)::text as n from investors
     where active = true
       and lower(display_name) not like '%nieuwe mensen%'
       and lower(display_name) not like '%open plek%'`,
  );
  return Number(rows[0]?.n ?? 0);
}

export async function listActiveInvestorUnits() {
  await readyDb();
  return sql<{ id: string; display_name: string }>(
    `select id, display_name from investors
     where active = true
       and lower(display_name) not like '%nieuwe mensen%'
       and lower(display_name) not like '%open plek%'
     order by sort_order, display_name`,
  );
}

export async function getInvestorMembership(userId: string) {
  await readyDb();
  const rows = await sql<InvestorMember>(
    `select m.user_id, m.investor_id, u.name as user_name, u.email as user_email,
            i.display_name as investor_name
     from investor_members m
     join users u on u.id = m.user_id
     join investors i on i.id = m.investor_id
     where m.user_id = $1
     limit 1`,
    [userId],
  );
  return rows[0] ?? null;
}

export async function listInvestorMembers() {
  await readyDb();
  return sql<InvestorMember>(
    `select m.user_id, m.investor_id, u.name as user_name, u.email as user_email,
            i.display_name as investor_name
     from investor_members m
     join users u on u.id = m.user_id
     join investors i on i.id = m.investor_id
     order by i.sort_order, i.display_name, u.name`,
  );
}

export async function listProposals(viewerId?: string | null) {
  await readyDb();
  return sql<Proposal>(
    `select p.*,
            u.name as author_name,
            parent.title as parent_title,
            (select count(*)::int from proposal_votes v where v.proposal_id = p.id) as vote_count,
            (select count(*)::int from proposals c where c.parent_proposal_id = p.id) as child_count,
            (select count(*)::int from proposal_attachments a where a.proposal_id = p.id) as attachment_count,
            my.choice as my_choice,
            (
              mr.investor_id is not null
              or (
                im.investor_id is null
                and ar.user_id is not null
              )
            ) as my_meeting_answered
     from proposals p
     left join users u on u.id = p.author_id
     left join proposals parent on parent.id = p.parent_proposal_id
     left join investor_members im on im.user_id = $1
     left join proposal_votes my
       on my.proposal_id = p.id and my.investor_id = im.investor_id
     left join proposal_meeting_responses mr
       on mr.proposal_id = p.id
      and mr.vote_round = p.vote_round
      and mr.investor_id = im.investor_id
     left join proposal_meeting_admin_responses ar
       on ar.proposal_id = p.id
      and ar.vote_round = p.vote_round
      and ar.user_id = $1
     order by
       case when p.status = 'open' then 0 else 1 end,
       p.ends_at desc,
       p.created_at desc`,
    [viewerId ?? null],
  );
}

export async function getProposal(id: string, viewerId?: string | null) {
  await readyDb();
  const proposals = await sql<Proposal>(
    `select p.*,
            u.name as author_name,
            ou.name as outcome_set_by_name,
            parent.title as parent_title,
            (select count(*)::int from proposal_votes v where v.proposal_id = p.id) as vote_count,
            (select count(*)::int from proposals c where c.parent_proposal_id = p.id) as child_count,
            (select count(*)::int from proposal_attachments a where a.proposal_id = p.id) as attachment_count,
            my.choice as my_choice,
            (
              mr.investor_id is not null
              or (
                im.investor_id is null
                and ar.user_id is not null
              )
            ) as my_meeting_answered
     from proposals p
     left join users u on u.id = p.author_id
     left join users ou on ou.id = p.outcome_set_by
     left join proposals parent on parent.id = p.parent_proposal_id
     left join investor_members im on im.user_id = $2
     left join proposal_votes my
       on my.proposal_id = p.id and my.investor_id = im.investor_id
     left join proposal_meeting_responses mr
       on mr.proposal_id = p.id
      and mr.vote_round = p.vote_round
      and mr.investor_id = im.investor_id
     left join proposal_meeting_admin_responses ar
       on ar.proposal_id = p.id
      and ar.vote_round = p.vote_round
      and ar.user_id = $2
     where p.id = $1
     limit 1`,
    [id, viewerId ?? null],
  );
  return proposals[0] ?? null;
}

export async function listChildProposals(parentId: string) {
  await readyDb();
  return sql<Proposal>(
    `select p.*, u.name as author_name
     from proposals p
     left join users u on u.id = p.author_id
     where p.parent_proposal_id = $1
     order by p.created_at desc`,
    [parentId],
  );
}

export async function listProposalAttachments(proposalId: string) {
  await readyDb();
  return sql<ProposalAttachment>(
    `select id, proposal_id, filename, mime_type, size_bytes, uploaded_by, created_at
     from proposal_attachments
     where proposal_id = $1
     order by created_at asc`,
    [proposalId],
  );
}

export async function listProposalVoteComments(proposalId: string) {
  await readyDb();
  return sql<ProposalVoteComment>(
    `select c.*, u.name as author_name, i.display_name as investor_name
     from proposal_vote_comments c
     join users u on u.id = c.user_id
     join investors i on i.id = c.investor_id
     where c.proposal_id = $1
     order by c.created_at asc`,
    [proposalId],
  );
}

export async function listProposalVotes(proposalId: string) {
  await readyDb();
  return sql<ProposalVote>(
    `select v.*, u.name as voter_name, i.display_name as investor_name
     from proposal_votes v
     join users u on u.id = v.user_id
     join investors i on i.id = v.investor_id
     where v.proposal_id = $1
     order by v.updated_at desc`,
    [proposalId],
  );
}

export type ProposalVoteSummary = {
  proposal_id: string;
  investor_name: string;
  voter_name: string;
  choice: ProposalVoteChoice;
  comment: string;
};

export async function listAllProposalVoteSummaries() {
  await readyDb();
  return sql<ProposalVoteSummary>(
    `select v.proposal_id,
            i.display_name as investor_name,
            u.name as voter_name,
            v.choice,
            v.comment
     from proposal_votes v
     join users u on u.id = v.user_id
     join investors i on i.id = v.investor_id
     order by i.sort_order, i.display_name`,
  );
}

/** True when this login belongs to a unit that still has an open ballot. */
export async function hasPendingUnitVote(userId: string) {
  await readyDb();
  const rows = await sql<{ pending: boolean }>(
    `select exists (
       select 1
       from proposals p
       join investor_members m on m.user_id = $1::text
       join investors i on i.id = m.investor_id and i.active = true
       left join proposal_votes v
         on v.proposal_id = p.id and v.investor_id = m.investor_id
       where p.status = 'open'
         and (
           (
             p.meeting_status is distinct from 'collecting'
             and p.ends_at > now()
             and v.id is null
           )
           or (
             p.meeting_status = 'collecting'
             and not exists (
               select 1 from proposal_meeting_responses r
               where r.proposal_id = p.id
                 and r.vote_round = p.vote_round
                 and r.investor_id = m.investor_id
             )
           )
         )
     ) as pending`,
    [userId],
  );
  return Boolean(rows[0]?.pending);
}

export function tallyProposalVotes(
  votes: ProposalVote[],
  activeUnits: number,
): ProposalTally {
  let ok = 0;
  let nee = 0;
  let geen_mening = 0;
  let groepsoverleg = 0;
  for (const vote of votes) {
    if (vote.choice === "ok") ok += 1;
    else if (vote.choice === "nee") nee += 1;
    else if (vote.choice === "geen_mening") geen_mening += 1;
    else if (vote.choice === "groepsoverleg") groepsoverleg += 1;
  }
  const voted = ok + nee + geen_mening + groepsoverleg;
  const stilzwijgend = Math.max(0, activeUnits - voted);
  return {
    ok,
    nee,
    geen_mening,
    groepsoverleg,
    stilzwijgend,
    active_units: activeUnits,
    voted,
    akkoord_total: ok + geen_mening + stilzwijgend,
  };
}

export function proposalOutcomeFromTally(
  tally: ProposalTally,
): "aangenomen" | "afgewezen" {
  return tally.akkoord_total > tally.nee ? "aangenomen" : "afgewezen";
}

export function isValidProposalChoice(
  value: unknown,
): value is ProposalVoteChoice {
  return value === "ok" || value === "nee" || value === "groepsoverleg";
}

export function proposalMeetingOpen(proposal: Pick<Proposal, "status" | "meeting_status">) {
  return proposal.status === "open" && proposal.meeting_status === "collecting";
}

export function proposalBallotOpen(
  proposal: Pick<Proposal, "status" | "meeting_status" | "ends_at">,
  now = Date.now(),
) {
  return (
    proposal.status === "open" &&
    proposal.meeting_status !== "collecting" &&
    new Date(proposal.ends_at).getTime() > now
  );
}

export async function listOnlineMeetings() {
  await readyDb();
  return sql<{
    proposal_id: string;
    title: string;
    starts_at: string;
    call_mode: "portal" | "external";
    external_url: string | null;
    room_name: string | null;
  }>(
    `select p.id as proposal_id,
            p.title,
            s.starts_at,
            coalesce(p.meeting_call_mode, 'portal') as call_mode,
            p.meeting_external_url as external_url,
            p.meeting_room_name as room_name
     from proposals p
     join proposal_meeting_slots s on s.id = p.meeting_chosen_slot_id
     where p.meeting_chosen_at is not null
     order by s.starts_at desc`,
  );
}

export async function getOnlineMeeting(proposalId: string) {
  const meetings = await listOnlineMeetings();
  return meetings.find((meeting) => meeting.proposal_id === proposalId) ?? null;
}

export async function getProposalMeetingSlot(slotId: string) {
  await readyDb();
  const rows = await sql<ProposalMeetingSlot>(
    `select id, proposal_id, vote_round, starts_at, sort_order
     from proposal_meeting_slots
     where id = $1
     limit 1`,
    [slotId],
  );
  return rows[0] ?? null;
}

export async function listProposalMeetingSlots(proposalId: string, voteRound: number) {
  await readyDb();
  return sql<ProposalMeetingSlot>(
    `select id, proposal_id, vote_round, starts_at, sort_order
     from proposal_meeting_slots
     where proposal_id = $1 and vote_round = $2
     order by sort_order`,
    [proposalId, voteRound],
  );
}

export async function listProposalMeetingResponses(
  proposalId: string,
  voteRound: number,
) {
  await readyDb();
  const rows = await sql<ProposalMeetingResponse & { slot_ids: string[] | string }>(
    `select r.investor_id, i.display_name as investor_name, r.user_id,
            r.none_available, r.updated_at,
            coalesce(
              array_agg(a.slot_id) filter (where a.slot_id is not null),
              '{}'
            ) as slot_ids
     from proposal_meeting_responses r
     join investors i on i.id = r.investor_id
     left join proposal_meeting_availability a
       on a.proposal_id = r.proposal_id
      and a.vote_round = r.vote_round
      and a.investor_id = r.investor_id
     where r.proposal_id = $1 and r.vote_round = $2
     group by r.investor_id, i.display_name, r.user_id, r.none_available, r.updated_at
     order by i.display_name`,
    [proposalId, voteRound],
  );
  return rows.map((row) => ({
    ...row,
    slot_ids: parseSlotIds(row.slot_ids),
  }));
}

export async function listProposalMeetingAdminResponses(
  proposalId: string,
  voteRound: number,
) {
  await readyDb();
  const rows = await sql<ProposalMeetingAdminResponse & { slot_ids: string[] | string }>(
    `select r.user_id, u.name as admin_name, r.none_available, r.updated_at,
            coalesce(
              array_agg(a.slot_id) filter (where a.slot_id is not null),
              '{}'
            ) as slot_ids
     from proposal_meeting_admin_responses r
     join users u on u.id = r.user_id
     left join proposal_meeting_admin_availability a
       on a.proposal_id = r.proposal_id
      and a.vote_round = r.vote_round
      and a.user_id = r.user_id
     where r.proposal_id = $1 and r.vote_round = $2
     group by r.user_id, u.name, r.none_available, r.updated_at
     order by u.name`,
    [proposalId, voteRound],
  );
  return rows.map((row) => ({
    ...row,
    slot_ids: parseSlotIds(row.slot_ids),
  }));
}

function parseSlotIds(value: string[] | string | null | undefined) {
  if (Array.isArray(value)) return value;
  return String(value ?? "")
    .replace(/^{|}$/g, "")
    .split(",")
    .filter(Boolean);
}

export async function listProposalVoteHistory(proposalId: string) {
  await readyDb();
  return sql<ProposalVoteHistory>(
    `select h.*, u.name as voter_name, i.display_name as investor_name
     from proposal_vote_history h
     left join users u on u.id = h.user_id
     left join investors i on i.id = h.investor_id
     where h.proposal_id = $1
     order by h.vote_round asc, h.updated_at asc`,
    [proposalId],
  );
}

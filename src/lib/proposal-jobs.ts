import { sql } from "@/lib/db";
import {
  flushPendingMeetingBugMail,
  flushPendingPortalCallCorrectionMail,
  flushPendingPortalCallMail,
  sendProposalReminderEmails,
} from "@/lib/email";
import {
  countActiveInvestorUnits,
  listProposalVotes,
  proposalOutcomeFromTally,
  readyDb,
  tallyProposalVotes,
} from "@/lib/queries";
import type { Proposal } from "@/lib/types";

type JobStats = {
  reminders: number;
  closed: number;
  reminderMailSent: number;
  errors: string[];
};

function halfwayPassed(proposal: Proposal, now: Date) {
  const start = new Date(proposal.starts_at).getTime();
  const end = new Date(proposal.ends_at).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return false;
  }
  const mid = start + (end - start) / 2;
  return now.getTime() >= mid;
}

async function listOpenProposals() {
  await readyDb();
  return sql<Proposal>(
    `select * from proposals where status = 'open' order by ends_at asc`,
  );
}

async function closeProposal(proposal: Proposal) {
  const [votes, activeUnits] = await Promise.all([
    listProposalVotes(proposal.id),
    countActiveInvestorUnits(),
  ]);
  const tally = tallyProposalVotes(votes, activeUnits);
  const outcome = proposalOutcomeFromTally(tally);
  await sql(
    `update proposals
     set status = 'closed',
         outcome = $2,
         outcome_source = 'auto',
         outcome_set_by = null,
         outcome_set_at = now()
     where id = $1 and status = 'open'
       and meeting_status is distinct from 'collecting'`,
    [proposal.id, outcome],
  );
  return outcome;
}

async function sendRemindersFor(proposal: Proposal) {
  await readyDb();
  // Remind active members of investor units that have not cast a unit vote yet.
  const nonVoters = await sql<{ email: string; name: string }>(
    `select distinct u.email, u.name
     from investor_members m
     join users u on u.id = m.user_id
     join investors i on i.id = m.investor_id
     where u.active = true
       and i.active = true
       and coalesce(trim(u.email), '') <> ''
       and not exists (
         select 1 from proposal_votes v
         where v.proposal_id = $1 and v.investor_id = m.investor_id
       )
     order by u.name`,
    [proposal.id],
  );

  // Mark first so a retry cannot spam if Resend is slow.
  const marked = await sql<{ id: string }>(
    `update proposals
     set reminder_sent_at = now()
     where id = $1 and status = 'open' and reminder_sent_at is null
     returning id`,
    [proposal.id],
  );
  if (marked.length === 0) {
    return { sent: 0, skipped: true as const };
  }

  if (nonVoters.length === 0) {
    return { sent: 0, skipped: false as const };
  }

  const mail = await sendProposalReminderEmails({
    proposalId: proposal.id,
    title: proposal.title,
    endsAt: proposal.ends_at,
    recipients: nonVoters,
  });
  return { sent: mail.sent, skipped: false as const, mail };
}

/**
 * Idempotent: half-time reminders + auto-close after deadline.
 * Safe to call from cron and from page load.
 */
export async function processProposalJobs(now = new Date()): Promise<JobStats> {
  const stats: JobStats = {
    reminders: 0,
    closed: 0,
    reminderMailSent: 0,
    errors: [],
  };

  try {
    const pendingMail = await flushPendingPortalCallMail();
    if (pendingMail?.error) stats.errors.push(pendingMail.error);
    if (pendingMail) stats.reminderMailSent += pendingMail.sent;
    const correctionMail = await flushPendingPortalCallCorrectionMail();
    if (correctionMail?.error) stats.errors.push(correctionMail.error);
    if (correctionMail) stats.reminderMailSent += correctionMail.sent;
    const bugMail = await flushPendingMeetingBugMail();
    if (bugMail?.error) stats.errors.push(bugMail.error);
    if (bugMail) stats.reminderMailSent += bugMail.sent;
  } catch (error) {
    stats.errors.push(
      error instanceof Error
        ? `Portal Call-mail: ${error.message}`
        : "Portal Call-mail mislukt.",
    );
  }

  let open: Proposal[];
  try {
    open = await listOpenProposals();
  } catch (error) {
    stats.errors.push(
      error instanceof Error ? error.message : "Open voorstellen laden mislukt.",
    );
    return stats;
  }

  for (const proposal of open) {
    if (proposal.meeting_status === "collecting") {
      continue;
    }
    const endsAt = new Date(proposal.ends_at);
    if (Number.isFinite(endsAt.getTime()) && endsAt.getTime() <= now.getTime()) {
      try {
        await closeProposal(proposal);
        stats.closed += 1;
      } catch (error) {
        stats.errors.push(
          error instanceof Error
            ? `Sluiten ${proposal.id}: ${error.message}`
            : `Sluiten ${proposal.id} mislukt.`,
        );
      }
      continue;
    }

    if (!proposal.reminder_sent_at && halfwayPassed(proposal, now)) {
      try {
        const result = await sendRemindersFor(proposal);
        stats.reminders += 1;
        stats.reminderMailSent += result.sent;
      } catch (error) {
        stats.errors.push(
          error instanceof Error
            ? `Herinnering ${proposal.id}: ${error.message}`
            : `Herinnering ${proposal.id} mislukt.`,
        );
      }
    }
  }

  return stats;
}

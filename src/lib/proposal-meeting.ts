import { amsterdamLocalToIso } from "@/lib/format";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import type { MeetingCallMode } from "@/lib/online-meeting";
import {
  listActiveInvestorUnits,
  listProposalMeetingAdminResponses,
  listProposalMeetingResponses,
  listProposalMeetingSlots,
} from "@/lib/queries";

export function meetingMajorityNeeded(unitCount: number) {
  return unitCount <= 0 ? 1 : Math.floor(unitCount / 2) + 1;
}

export function parseMeetingSlots(input: unknown): string[] | { error: string } {
  if (!Array.isArray(input) || input.length !== 3) {
    return { error: "Vul precies 3 data met tijd in." };
  }
  const iso: string[] = [];
  for (const value of input) {
    if (typeof value !== "string") {
      return { error: "Vul precies 3 data met tijd in." };
    }
    const local = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(?::\d{2})?$/.exec(value.trim());
    const parsed = local
      ? amsterdamLocalToIso(local[1])
      : Number.isNaN(new Date(value).getTime())
        ? null
        : new Date(value).toISOString();
    if (!parsed) return { error: "Een van de data is ongeldig." };
    if (new Date(parsed).getTime() <= Date.now()) {
      return { error: "Kies 3 momenten die nog moeten komen." };
    }
    iso.push(parsed);
  }
  if (new Set(iso).size !== 3) {
    return { error: "Kies 3 verschillende momenten." };
  }
  return iso.sort();
}

export async function startGroupMeeting(input: {
  proposalId: string;
  voteRound: number;
  investorId: string;
  slots: string[];
}) {
  const existing = await listProposalMeetingSlots(input.proposalId, input.voteRound);
  if (existing.length > 0) return { slots: existing, started: false };

  try {
    for (const [index, startsAt] of input.slots.entries()) {
      await sql(
        `insert into proposal_meeting_slots
          (id, proposal_id, vote_round, starts_at, sort_order)
         values ($1::text, $2::text, $3::int, $4::timestamptz, $5::int)`,
        [newId(), input.proposalId, input.voteRound, startsAt, index + 1],
      );
    }
  } catch (error) {
    const raced = await listProposalMeetingSlots(input.proposalId, input.voteRound);
    if (raced.length === 3) return { slots: raced, started: false };
    throw error;
  }
  await sql(
    `update proposals
     set meeting_status = 'collecting',
         meeting_requested_by = $2::text,
         meeting_chosen_slot_id = null,
         meeting_chosen_at = null
     where id = $1::text and status = 'open'`,
    [input.proposalId, input.investorId],
  );
  return {
    slots: await listProposalMeetingSlots(input.proposalId, input.voteRound),
    started: true,
  };
}

export async function saveMeetingAvailability(input: {
  proposalId: string;
  voteRound: number;
  investorId: string;
  userId: string;
  slotIds: string[];
  noneAvailable: boolean;
}) {
  const slots = await listProposalMeetingSlots(input.proposalId, input.voteRound);
  const allowed = new Set(slots.map((slot) => slot.id));
  const chosen = [...new Set(input.slotIds)].filter((id) => allowed.has(id));
  if (!input.noneAvailable && chosen.length === 0) {
    return { error: "Kies minstens één datum, of geef aan dat geen van de 3 lukt." };
  }
  if (input.noneAvailable && chosen.length > 0) {
    return { error: "Kies data, of geef aan dat geen van de 3 lukt." };
  }

  await sql(
    `insert into proposal_meeting_responses
      (proposal_id, vote_round, investor_id, user_id, none_available, updated_at)
     values ($1::text, $2::int, $3::text, $4::text, $5::boolean, now())
     on conflict (proposal_id, vote_round, investor_id) do update
       set user_id = excluded.user_id,
           none_available = excluded.none_available,
           updated_at = now()`,
    [
      input.proposalId,
      input.voteRound,
      input.investorId,
      input.userId,
      input.noneAvailable,
    ],
  );
  await sql(
    `delete from proposal_meeting_availability
     where proposal_id = $1::text and vote_round = $2::int and investor_id = $3::text`,
    [input.proposalId, input.voteRound, input.investorId],
  );
  for (const slotId of chosen) {
    await sql(
      `insert into proposal_meeting_availability
        (proposal_id, vote_round, investor_id, slot_id)
       values ($1::text, $2::int, $3::text, $4::text)`,
      [input.proposalId, input.voteRound, input.investorId, slotId],
    );
  }
  return { ok: true as const };
}

export async function saveAdminMeetingAvailability(input: {
  proposalId: string;
  voteRound: number;
  userId: string;
  slotIds: string[];
  noneAvailable: boolean;
}) {
  const slots = await listProposalMeetingSlots(input.proposalId, input.voteRound);
  const allowed = new Set(slots.map((slot) => slot.id));
  const chosen = [...new Set(input.slotIds)].filter((id) => allowed.has(id));
  if (!input.noneAvailable && chosen.length === 0) {
    return { error: "Kies minstens één datum, of geef aan dat geen van de 3 lukt." };
  }
  if (input.noneAvailable && chosen.length > 0) {
    return { error: "Kies data, of geef aan dat geen van de 3 lukt." };
  }

  await sql(
    `insert into proposal_meeting_admin_responses
      (proposal_id, vote_round, user_id, none_available, updated_at)
     values ($1::text, $2::int, $3::text, $4::boolean, now())
     on conflict (proposal_id, vote_round, user_id) do update
       set none_available = excluded.none_available,
           updated_at = now()`,
    [input.proposalId, input.voteRound, input.userId, input.noneAvailable],
  );
  await sql(
    `delete from proposal_meeting_admin_availability
     where proposal_id = $1::text and vote_round = $2::int and user_id = $3::text`,
    [input.proposalId, input.voteRound, input.userId],
  );
  for (const slotId of chosen) {
    await sql(
      `insert into proposal_meeting_admin_availability
        (proposal_id, vote_round, user_id, slot_id)
       values ($1::text, $2::int, $3::text, $4::text)`,
      [input.proposalId, input.voteRound, input.userId, slotId],
    );
  }
  return { ok: true as const };
}

export async function meetingSlotCounts(proposalId: string, voteRound: number) {
  const [slots, responses] = await Promise.all([
    listProposalMeetingSlots(proposalId, voteRound),
    listProposalMeetingResponses(proposalId, voteRound),
  ]);
  const counts = new Map(slots.map((slot) => [slot.id, 0]));
  for (const response of responses) {
    if (response.none_available) continue;
    for (const slotId of response.slot_ids) {
      counts.set(slotId, (counts.get(slotId) ?? 0) + 1);
    }
  }
  return { slots, responses, counts };
}

export async function leadingMeetingSlotIds(proposalId: string, voteRound: number) {
  const { slots, counts } = await meetingSlotCounts(proposalId, voteRound);
  const best = Math.max(0, ...counts.values());
  if (best <= 0) return [];
  return slots.filter((slot) => (counts.get(slot.id) ?? 0) === best).map((slot) => slot.id);
}

export async function meetingScheduleReadiness(input: {
  proposalId: string;
  voteRound: number;
  adminUserId: string;
  adminInvestorId: string | null;
}) {
  const [{ responses, counts }, units, adminResponses] = await Promise.all([
    meetingSlotCounts(input.proposalId, input.voteRound),
    listActiveInvestorUnits(),
    listProposalMeetingAdminResponses(input.proposalId, input.voteRound),
  ]);
  const needed = meetingMajorityNeeded(units.length);
  const answered = responses.length;
  const best = Math.max(0, ...counts.values());
  const adminAnswered = input.adminInvestorId
    ? responses.some((response) => response.investor_id === input.adminInvestorId)
    : adminResponses.some((response) => response.user_id === input.adminUserId);
  return {
    answered,
    units: units.length,
    needed,
    enoughResponses: answered >= needed,
    hasLeadingAvailability: best > 0,
    adminAnswered,
    ready: adminAnswered && answered >= needed && best > 0,
  };
}

export async function scheduleMeetingAndRestart(input: {
  proposalId: string;
  voteRound: number;
  slotId: string;
  votingDays: number;
  callMode: MeetingCallMode;
  externalUrl: string | null;
  adminUserId: string;
  adminInvestorId: string | null;
  confirmed: boolean;
}) {
  if (!input.confirmed) {
    return { error: "Vink aan dat je de beschikbaarheid bevestigt en de datum vastzet." };
  }
  const readiness = await meetingScheduleReadiness({
    proposalId: input.proposalId,
    voteRound: input.voteRound,
    adminUserId: input.adminUserId,
    adminInvestorId: input.adminInvestorId,
  });
  if (!readiness.adminAnswered) {
    return { error: "Sla eerst je eigen beschikbaarheid op." };
  }
  if (!readiness.enoughResponses) {
    return {
      error: `Vastzetten kan pas als minstens ${readiness.needed} van ${readiness.units} units hebben gereageerd.`,
    };
  }
  if (!readiness.hasLeadingAvailability) {
    return {
      error: "Nog geen unit kan op een van deze data. Kies een datum pas als minstens één unit kan.",
    };
  }
  const leaders = await leadingMeetingSlotIds(input.proposalId, input.voteRound);
  if (!leaders.includes(input.slotId)) {
    return {
      error:
        "Kies een datum waarop de meeste units kunnen. Bij een gelijke stand kies je tussen die data.",
    };
  }

  await sql(
    `insert into proposal_vote_history
      (id, proposal_id, vote_round, user_id, investor_id, choice, counter_proposal, comment, created_at, updated_at)
     select id, proposal_id, $2::int, user_id, investor_id, choice, counter_proposal, comment, created_at, updated_at
     from proposal_votes
     where proposal_id = $1::text
     on conflict (id) do nothing`,
    [input.proposalId, input.voteRound],
  );
  await sql(`delete from proposal_votes where proposal_id = $1::text`, [input.proposalId]);
  await sql(`delete from proposal_vote_comments where proposal_id = $1::text`, [
    input.proposalId,
  ]);

  const startsAt = new Date();
  const endsAt = new Date(startsAt.getTime() + input.votingDays * 24 * 60 * 60 * 1000);
  const roomName = `Chilamate${newId().replace(/-/g, "")}`;
  const updated = await sql<{ id: string }>(
    `update proposals
     set vote_round = vote_round + 1,
         starts_at = $2::timestamptz,
         ends_at = $3::timestamptz,
         reminder_sent_at = null,
         meeting_status = null,
         meeting_chosen_slot_id = $4::text,
         meeting_chosen_at = now(),
         meeting_call_mode = $5::text,
         meeting_external_url = $6::text,
         meeting_room_name = $7::text
     where id = $1::text and status = 'open' and meeting_status = 'collecting'
     returning id`,
    [
      input.proposalId,
      startsAt.toISOString(),
      endsAt.toISOString(),
      input.slotId,
      input.callMode,
      input.callMode === "external" ? input.externalUrl : null,
      roomName,
    ],
  );
  if (updated.length === 0) {
    return { error: "De datum van de Portal Call kon niet worden vastgezet." };
  }
  return { ok: true as const, endsAt: endsAt.toISOString() };
}

export async function meetingResponseCount(proposalId: string, voteRound: number) {
  const [units, responses] = await Promise.all([
    listActiveInvestorUnits(),
    listProposalMeetingResponses(proposalId, voteRound),
  ]);
  return { answered: responses.length, units: units.length };
}

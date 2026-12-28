import { NextResponse } from "next/server";
import { AuthError, hashPassword, requireAdmin, requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { listInvestors } from "@/lib/queries";
import { ensureSeeded } from "@/lib/seed";
import { parseCurrency, toUsd } from "@/lib/format";
import { newId } from "@/lib/ids";
import { getFxRates } from "@/lib/queries";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type MemberInput = {
  user_id?: string;
  name?: string;
  email?: string;
  password?: string;
};

type ResolvedMember =
  | { kind: "existing"; userId: string }
  | { kind: "new"; name: string; email: string; password: string };

function readMembers(value: unknown): MemberInput[] | { error: string } {
  if (value == null) return [];
  if (!Array.isArray(value)) return { error: "Ongeldige ledenlijst." };
  if (value.length > 8) return { error: "Maximaal 8 personen per unit." };
  const members: MemberInput[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") {
      return { error: "Ongeldige ledenlijst." };
    }
    members.push(item as MemberInput);
  }
  return members;
}

async function resolveMembers(
  inputs: MemberInput[],
): Promise<ResolvedMember[] | { error: string; status: number }> {
  const resolved: ResolvedMember[] = [];
  const seenUsers = new Set<string>();
  const seenEmails = new Set<string>();

  for (const input of inputs) {
    const userId = input.user_id?.trim() ?? "";
    const email = input.email?.trim().toLowerCase() ?? "";
    const name = input.name?.trim().slice(0, 120) ?? "";
    const password = input.password ?? "";

    if (!userId && !email && !name && !password) continue;

    let existing:
      | { id: string; active: boolean; investor_name: string | null }
      | undefined;

    if (userId) {
      if (userId.length > 80) {
        return { error: "Ongeldig account.", status: 400 };
      }
      const rows = await sql<{
        id: string;
        active: boolean;
        investor_name: string | null;
      }>(
        `select u.id, u.active, i.display_name as investor_name
         from users u
         left join investor_members m on m.user_id = u.id
         left join investors i on i.id = m.investor_id
         where u.id = $1
         limit 1`,
        [userId],
      );
      existing = rows[0];
      if (!existing) {
        return { error: "Account niet gevonden.", status: 404 };
      }
    } else {
      if (!EMAIL_RE.test(email) || email.length > 254) {
        return { error: "Vul een geldig e-mailadres in.", status: 400 };
      }
      const rows = await sql<{
        id: string;
        active: boolean;
        investor_name: string | null;
      }>(
        `select u.id, u.active, i.display_name as investor_name
         from users u
         left join investor_members m on m.user_id = u.id
         left join investors i on i.id = m.investor_id
         where lower(u.email) = $1
         limit 1`,
        [email],
      );
      existing = rows[0];
    }

    if (existing) {
      if (!existing.active) {
        return { error: "Dit account is niet actief.", status: 400 };
      }
      if (existing.investor_name) {
        return {
          error: `Dit account is al gekoppeld aan ${existing.investor_name}.`,
          status: 409,
        };
      }
      if (seenUsers.has(existing.id)) {
        return { error: "Hetzelfde account staat er twee keer in.", status: 400 };
      }
      seenUsers.add(existing.id);
      resolved.push({ kind: "existing", userId: existing.id });
      continue;
    }

    if (!name) {
      return { error: "Naam is verplicht voor een nieuw account.", status: 400 };
    }
    if (password.length < 8 || password.length > 200) {
      return {
        error: "Nieuw account: tijdelijk wachtwoord van minstens 8 tekens.",
        status: 400,
      };
    }
    if (seenEmails.has(email)) {
      return { error: "Hetzelfde e-mailadres staat er twee keer in.", status: 400 };
    }
    seenEmails.add(email);
    resolved.push({ kind: "new", name, email, password });
  }

  if (resolved.length === 0) {
    return {
      error: "Koppel minstens één persoon met naam en e-mailadres, anders kan de unit niet stemmen.",
      status: 400,
    };
  }
  return resolved;
}

export async function GET() {
  try {
    await requireUser();
    return NextResponse.json(await listInvestors());
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Laden mislukt." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await ensureSeeded();
    await requireAdmin();
    let body: {
      display_name?: string;
      target_usd?: number;
      notes?: string;
      contribution_amount?: number;
      contribution_currency?: "USD" | "EUR" | "NIO";
      contribution_note?: string;
      members?: unknown;
    };
    try {
      body = await readJsonLimited(request, 32_768);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige invoer." }, { status: 400 });
    }
    const name = body.display_name?.trim().slice(0, 120);
    if (!name) {
      return NextResponse.json({ error: "Naam is verplicht." }, { status: 400 });
    }
    const target = Number(body.target_usd ?? 11000);
    if (!Number.isFinite(target) || target < 0 || target > 1_000_000_000) {
      return NextResponse.json({ error: "Ongeldige target." }, { status: 400 });
    }
    const contributionAmount = Number(body.contribution_amount || 0);
    if (!Number.isFinite(contributionAmount) || contributionAmount < 0) {
      return NextResponse.json({ error: "Ongeldige inleg." }, { status: 400 });
    }
    if (contributionAmount > 1_000_000_000) {
      return NextResponse.json({ error: "Inlegbedrag is te groot." }, { status: 400 });
    }
    const memberInputs = readMembers(body.members);
    if ("error" in memberInputs) {
      return NextResponse.json({ error: memberInputs.error }, { status: 400 });
    }
    const members = await resolveMembers(memberInputs);
    if ("error" in members) {
      return NextResponse.json({ error: members.error }, { status: members.status });
    }

    const investorId = newId();
    const rows = await sql(
      `insert into investors (id, display_name, target_usd, target_eur, notes, sort_order)
       values ($1, $2, $3, $3, $4, coalesce((select max(sort_order)+1 from investors), 1))
       returning *`,
      [investorId, name, target, (body.notes?.trim() ?? "").slice(0, 2000)],
    );
    const investor = rows[0] as { id: string };
    if (contributionAmount > 0) {
      const currency =
        body.contribution_currency == null
          ? "EUR"
          : parseCurrency(body.contribution_currency);
      const rates = await getFxRates({ fresh: true });
      await sql(
        `insert into contributions (id, investor_id, amount, currency, amount_usd, contributed_on, note)
         values ($1,$2,$3,$4,$5, current_date, $6)`,
        [
          newId(),
          investor.id,
          contributionAmount,
          currency,
          toUsd(contributionAmount, currency, rates),
          (body.contribution_note?.trim() ?? "Inleg").slice(0, 500),
        ],
      );
    }

    for (const member of members) {
      let userId = member.kind === "existing" ? member.userId : "";
      if (member.kind === "new") {
        const passwordHash = await hashPassword(member.password);
        const created = await sql<{ id: string }>(
          `insert into users (id, email, name, role, password_hash, active, failed_login_count)
           values ($1,$2,$3,'member',$4, true, 0)
           returning id`,
          [newId(), member.email, member.name, passwordHash],
        );
        userId = created[0]?.id ?? "";
        if (!userId) {
          return NextResponse.json(
            { error: "Account aanmaken mislukt." },
            { status: 500 },
          );
        }
      }
      await sql(
        `insert into investor_members (user_id, investor_id)
         values ($1, $2)`,
        [userId, investor.id],
      );
    }

    return NextResponse.json(investor, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("investor create failed", error);
    return NextResponse.json({ error: "Opslaan mislukt." }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { AuthError, requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { listInvestorMembers } from "@/lib/queries";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

export async function GET() {
  try {
    await requireAdmin();
    return NextResponse.json(await listInvestorMembers());
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Laden mislukt." }, { status: 500 });
  }
}

/** Link or unlink a portal user to an investor unit (one unit per user). */
export async function POST(request: Request) {
  try {
    await ensureSeeded();
    await requireAdmin();

    let body: {
      user_id?: string;
      investor_id?: string | null;
    };
    try {
      body = await readJsonLimited(request, 4_096);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige invoer." }, { status: 400 });
    }

    const userId = body.user_id?.trim();
    if (!userId) {
      return NextResponse.json({ error: "Gebruiker verplicht." }, { status: 400 });
    }

    if (!body.investor_id) {
      await sql(`delete from investor_members where user_id = $1`, [userId]);
      return NextResponse.json({ ok: true, linked: false });
    }

    const investorId = body.investor_id.trim();
    const investors = await sql<{ id: string }>(
      `select id from investors where id = $1 and active = true limit 1`,
      [investorId],
    );
    if (!investors[0]) {
      return NextResponse.json({ error: "Investeerder niet gevonden." }, { status: 404 });
    }

    await sql(
      `insert into investor_members (user_id, investor_id)
       values ($1, $2)
       on conflict (user_id) do update set investor_id = excluded.investor_id`,
      [userId, investorId],
    );

    return NextResponse.json({ ok: true, linked: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("investor-members update failed", error);
    return NextResponse.json({ error: "Koppelen mislukt." }, { status: 500 });
  }
}

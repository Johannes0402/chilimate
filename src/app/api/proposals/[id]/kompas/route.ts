import { NextResponse } from "next/server";
import { AuthError, requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { processProposalJobs } from "@/lib/proposal-jobs";
import { getProposal } from "@/lib/queries";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

/**
 * After an accepted, closed vote, admin may record the decision in Kompas
 * or explicitly skip that. Skipping does not change the vote outcome.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await ensureSeeded();
    const admin = await requireAdmin();
    const { id } = await context.params;

    try {
      await processProposalJobs();
    } catch (error) {
      console.error("proposal jobs (kompas) failed", error);
    }

    let body: { action?: string; title?: string; body?: string };
    try {
      body = await readJsonLimited(request, 16_384);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige invoer." }, { status: 400 });
    }

    const proposal = await getProposal(id);
    if (!proposal) {
      return NextResponse.json({ error: "Voorstel niet gevonden." }, { status: 404 });
    }
    if (proposal.status !== "closed" || proposal.outcome !== "aangenomen") {
      return NextResponse.json(
        {
          error:
            "Vastleggen in Kompas kan pas na de stemronde, en alleen als het voorstel is aangenomen.",
        },
        { status: 409 },
      );
    }

    if (body.action === "skip") {
      if (proposal.kompas_choice === "recorded") {
        return NextResponse.json(
          { error: "Deze afspraak staat al in het Kompas." },
          { status: 409 },
        );
      }
      await sql(
        `update proposals
         set kompas_choice = 'skipped'
         where id = $1::text
           and status = 'closed'
           and outcome = 'aangenomen'
           and kompas_agreement_id is null`,
        [id],
      );
      return NextResponse.json({ ok: true, kompas_choice: "skipped" });
    }

    if (body.action !== "record") {
      return NextResponse.json(
        { error: "Kies vastleggen in Kompas of niet vastleggen." },
        { status: 400 },
      );
    }

    if (proposal.kompas_choice === "recorded" && proposal.kompas_agreement_id) {
      return NextResponse.json({
        ok: true,
        kompas_choice: "recorded",
        agreement_id: proposal.kompas_agreement_id,
      });
    }

    const title = (body.title ?? proposal.title).trim().slice(0, 200);
    const text = (body.body ?? proposal.body).trim().slice(0, 8_000);
    if (!title) {
      return NextResponse.json({ error: "Titel is verplicht." }, { status: 400 });
    }
    if (!text) {
      return NextResponse.json(
        { error: "De tekst voor het Kompas is verplicht." },
        { status: 400 },
      );
    }

    const agreementId = newId();
    await sql(
      `insert into community_agreements (id, title, body, sort_order, created_by)
       values (
         $1::text, $2::text, $3::text,
         (select coalesce(max(sort_order), 0) + 10 from community_agreements),
         $4::text
       )`,
      [agreementId, title, text, admin.id],
    );

    const updated = await sql<{ id: string }>(
      `update proposals
       set kompas_choice = 'recorded',
           kompas_agreement_id = $2::text
       where id = $1::text
         and status = 'closed'
         and outcome = 'aangenomen'
         and kompas_agreement_id is null
       returning id`,
      [id, agreementId],
    );

    if (updated.length === 0) {
      await sql(`delete from community_agreements where id = $1::text`, [
        agreementId,
      ]);
      const latest = await getProposal(id);
      if (latest?.kompas_agreement_id) {
        return NextResponse.json({
          ok: true,
          kompas_choice: "recorded",
          agreement_id: latest.kompas_agreement_id,
        });
      }
      return NextResponse.json(
        { error: "Vastleggen in Kompas mislukt." },
        { status: 409 },
      );
    }

    return NextResponse.json({
      ok: true,
      kompas_choice: "recorded",
      agreement_id: agreementId,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("proposal kompas failed", error);
    return NextResponse.json(
      { error: "Kompas-keuze opslaan mislukt." },
      { status: 500 },
    );
  }
}

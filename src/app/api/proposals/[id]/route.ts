import { NextResponse } from "next/server";
import { AuthError, requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getProposal } from "@/lib/queries";
import { ensureSeeded } from "@/lib/seed";

/**
 * Remove a proposal that was submitted incompletely or incorrectly.
 * The author may delete their own open proposal. An admin may delete any proposal.
 * Votes, remarks, and the attachment go with it.
 */
export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await ensureSeeded();
    const user = await requireUser();
    const { id } = await context.params;
    if (!id || id.length > 80) {
      return NextResponse.json({ error: "Ongeldig voorstel." }, { status: 400 });
    }

    const proposal = await getProposal(id);
    if (!proposal) {
      return NextResponse.json({ error: "Voorstel niet gevonden." }, { status: 404 });
    }

    const isAdmin = user.role === "admin";
    const isAuthor = proposal.author_id === user.id;
    if (!isAdmin && !(isAuthor && proposal.status === "open")) {
      return NextResponse.json(
        {
          error: isAuthor
            ? "Een afgerond voorstel kan alleen een admin verwijderen."
            : "Alleen de indiener of een admin kan dit voorstel verwijderen.",
        },
        { status: 403 },
      );
    }

    const rows = await sql<{ id: string }>(
      `delete from proposals where id = $1::text returning id`,
      [id],
    );
    if (!rows[0]) {
      return NextResponse.json({ error: "Voorstel niet gevonden." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("proposal delete failed", error);
    return NextResponse.json({ error: "Verwijderen mislukt." }, { status: 500 });
  }
}

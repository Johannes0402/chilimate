import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { normalizeSecret } from "@/lib/auth";
import { processProposalJobs } from "@/lib/proposal-jobs";
import { ensureSeeded } from "@/lib/seed";

function secretsEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function cronAuthorized(request: Request) {
  const expected = normalizeSecret(process.env.CRON_SECRET ?? "");
  if (!expected || expected.length < 16) return false;

  const auth = request.headers.get("authorization") ?? "";
  const bearer = /^Bearer\s+(.+)$/i.exec(auth)?.[1] ?? "";
  const provided = normalizeSecret(
    bearer || request.headers.get("x-cron-secret") || "",
  );
  if (!provided) return false;
  return secretsEqual(provided, expected);
}

async function runCron(request: Request) {
  if (!cronAuthorized(request)) {
    return NextResponse.json({ error: "Niet geautoriseerd." }, { status: 401 });
  }

  try {
    await ensureSeeded();
    const stats = await processProposalJobs();
    return NextResponse.json({ ok: true, ...stats });
  } catch (error) {
    console.error("cron proposals failed", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Cron mislukt." },
      { status: 500 },
    );
  }
}

export async function GET(request: Request) {
  return runCron(request);
}

export async function POST(request: Request) {
  return runCron(request);
}

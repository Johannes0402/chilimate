import { NextResponse } from "next/server";
import { AuthError, requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { parseCurrency, toUsd, usdMultiplier } from "@/lib/format";
import { newId } from "@/lib/ids";
import { jsonSafe } from "@/lib/json";
import { parseReceiptFile, parseReceiptPayload } from "@/lib/receipts";
import { ensureSeeded } from "@/lib/seed";
import { getFxRates, listTransactions } from "@/lib/queries";

export async function GET(request: Request) {
  try {
    await ensureSeeded();
    await requireUser();
    const status = new URL(request.url).searchParams.get("status") ?? undefined;
    const rows = await listTransactions(status || undefined);
    return NextResponse.json(rows);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Kon kasboek niet laden." }, { status: 500 });
  }
}

type TxBody = {
  amount?: number;
  currency?: "USD" | "EUR" | "NIO";
  category?: string;
  description?: string;
  funding?: "kas" | "voorgeschoten";
  direction?: "in" | "uit";
  paid_by_name?: string;
  transaction_date?: string;
  as_approved?: boolean;
  receipt?: {
    filename?: string;
    mime?: string;
    data_base64?: string;
  };
  receiptFile?: File | null;
};

async function readTransactionBody(request: Request): Promise<TxBody> {
  const ct = (request.headers.get("content-type") ?? "").toLowerCase();
  if (ct.includes("multipart/form-data")) {
    const form = await request.formData();
    const receipt = form.get("receipt");
    return {
      amount: Number(form.get("amount")),
      currency: String(form.get("currency") || "USD") as TxBody["currency"],
      category: String(form.get("category") || ""),
      description: String(form.get("description") || ""),
      funding: String(form.get("funding") || "kas") as TxBody["funding"],
      direction: String(form.get("direction") || "uit") as TxBody["direction"],
      paid_by_name: String(form.get("paid_by_name") || ""),
      transaction_date: String(form.get("transaction_date") || ""),
      as_approved:
        form.get("as_approved") === "true" || form.get("as_approved") === "1",
      receiptFile: receipt instanceof File ? receipt : null,
    };
  }

  const body = (await request.json()) as TxBody;
  return body;
}

export async function POST(request: Request) {
  try {
    await ensureSeeded();
    const user = await requireUser();
    const body = await readTransactionBody(request);

    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "Bedrag moet groter dan 0 zijn." }, { status: 400 });
    }
    const currency = parseCurrency(body.currency);
    const category = body.category?.trim();
    if (!category) {
      return NextResponse.json({ error: "Kies een categorie." }, { status: 400 });
    }

    const receipt =
      body.receiptFile instanceof File
        ? await parseReceiptFile(body.receiptFile)
        : parseReceiptPayload(body.receipt ?? {});
    if ("error" in receipt) {
      return NextResponse.json({ error: receipt.error }, { status: 400 });
    }

    const funding = body.funding === "voorgeschoten" ? "voorgeschoten" : "kas";
    const direction = body.direction === "in" ? "in" : "uit";
    // Prefer cached/live rates but don't hang the booking on the FX feed.
    const rates = await getFxRates({ fresh: true });
    const fx = usdMultiplier(currency, rates);
    const amountUsd = toUsd(amount, currency, rates);
    const date = body.transaction_date || new Date().toISOString().slice(0, 10);
    const approveNow = Boolean(body.as_approved) && user.role === "admin";
    const id = newId();

    const rows = await sql(
      `insert into transactions
        (id, amount, currency, fx_rate, amount_usd, category, description, funding, direction, status, paid_by_name, transaction_date, created_by, approved_by, approved_at, receipt_name, receipt_mime)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
       returning id, amount, currency, fx_rate, amount_usd, category, description, funding, direction, status, paid_by_name, transaction_date, created_by, approved_by, approved_at, created_at, receipt_name, receipt_mime`,
      [
        id,
        amount,
        currency,
        fx,
        amountUsd,
        category,
        body.description?.trim() ?? "",
        funding,
        direction,
        approveNow ? "approved" : "pending",
        body.paid_by_name?.trim() || user.name,
        date,
        user.id,
        approveNow ? user.id : null,
        approveNow ? new Date().toISOString() : null,
        receipt.filename,
        receipt.mime,
      ],
    );

    await sql(
      `insert into transaction_receipts (transaction_id, filename, mime_type, data, size_bytes)
       values ($1, $2, $3, $4, $5)`,
      [id, receipt.filename, receipt.mime, receipt.buffer, receipt.size],
    );

    return NextResponse.json(jsonSafe(rows[0] ?? { ok: true }), { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error(error);
    return NextResponse.json({ error: "Transactie opslaan mislukt." }, { status: 500 });
  }
}

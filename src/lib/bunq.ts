import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createSign,
  generateKeyPairSync,
  randomUUID,
} from "node:crypto";
import { normalizeSecret, resolveAuthSecret } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getSetting } from "@/lib/queries";

const CONTEXT_KEY = "bunq_context";

/** Alleen deze drie rekeningen zijn zichtbaar in het portaal. */
export const VISIBLE_BUNQ_ACCOUNTS = [
  "chilamate",
  "lening marius",
  "chilamate begroting",
] as const;

export type BunqAccountView = {
  name: string;
  found: boolean;
  balance: string | null;
  currency: string | null;
  status: string | null;
};

type BunqContext = {
  privateKey: string;
  installationToken: string;
  userId: number;
};

type BunqResponse = {
  Response?: Array<Record<string, unknown>>;
  Error?: Array<{ error_description?: string }>;
};

function apiKey() {
  return normalizeSecret(process.env.BUNQ_API_KEY ?? "");
}

function apiBase() {
  const custom = normalizeSecret(process.env.BUNQ_API_BASE ?? "");
  if (custom) return custom.replace(/\/$/, "");
  if (process.env.BUNQ_SANDBOX === "1") {
    return "https://public-api.sandbox.bunq.com/v1";
  }
  return "https://api.bunq.com/v1";
}

function seal(plain: string) {
  const secret = resolveAuthSecret();
  if (!secret) throw new Error("AUTH_SECRET ontbreekt.");
  const iv = randomBytes12();
  const key = createHash("sha256").update(`bunq-context:${secret}`).digest();
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
}

function openSeal(payload: string) {
  const secret = resolveAuthSecret();
  if (!secret) throw new Error("AUTH_SECRET ontbreekt.");
  const raw = Buffer.from(payload, "base64");
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const encrypted = raw.subarray(28);
  const key = createHash("sha256").update(`bunq-context:${secret}`).digest();
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString(
    "utf8",
  );
}

function randomBytes12() {
  return createHash("sha256").update(randomUUID()).digest().subarray(0, 12);
}

function signBody(privateKey: string, body: string) {
  const signer = createSign("SHA256");
  signer.update(body);
  signer.end();
  return signer.sign(privateKey, "base64");
}

function bunqError(data: BunqResponse, status: number) {
  const detail = data.Error?.[0]?.error_description?.trim();
  if (detail) return detail;
  return `bunq gaf status ${status}.`;
}

async function bunqRequest(
  method: "GET" | "POST",
  path: string,
  options: {
    token?: string;
    privateKey?: string;
    body?: unknown;
  },
) {
  const body = options.body == null ? "" : JSON.stringify(options.body);
  const headers: Record<string, string> = {
    "Cache-Control": "no-cache",
    "User-Agent": "chilamate-portaal/1.0",
    "X-Bunq-Language": "nl_NL",
    "X-Bunq-Region": "nl_NL",
    "X-Bunq-Client-Request-Id": randomUUID(),
    "X-Bunq-Geolocation": "0 0 0 0 NL",
  };
  if (body) headers["Content-Type"] = "application/json";
  if (options.token) headers["X-Bunq-Client-Authentication"] = options.token;
  if (options.privateKey) {
    headers["X-Bunq-Client-Signature"] = signBody(options.privateKey, body);
  }

  const response = await fetch(`${apiBase()}${path}`, {
    method,
    headers,
    body: body || undefined,
    cache: "no-store",
  });
  const data = (await response.json().catch(() => ({}))) as BunqResponse;
  if (!response.ok) {
    throw new Error(bunqError(data, response.status));
  }
  return data.Response ?? [];
}

function item<T>(rows: Array<Record<string, unknown>>, key: string) {
  const row = rows.find((entry) => key in entry);
  return (row?.[key] ?? null) as T | null;
}

async function saveContext(context: BunqContext) {
  await sql(
    `insert into settings (key, value) values ($1, $2)
     on conflict (key) do update set value = excluded.value`,
    [CONTEXT_KEY, seal(JSON.stringify(context))],
  );
}

async function loadContext(): Promise<BunqContext | null> {
  const stored = await getSetting(CONTEXT_KEY);
  if (!stored) return null;
  try {
    const parsed = JSON.parse(openSeal(stored)) as BunqContext;
    if (!parsed.privateKey || !parsed.installationToken || !parsed.userId) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function userIdFromSession(rows: Array<Record<string, unknown>>) {
  for (const key of ["UserPerson", "UserCompany", "UserPaymentServiceProvider"]) {
    const user = item<{ id?: number }>(rows, key);
    if (user?.id) return user.id;
  }
  const apiKeyUser = item<{
    granted_by_user?: { UserPerson?: { id?: number }; UserCompany?: { id?: number } };
  }>(rows, "UserApiKey");
  return (
    apiKeyUser?.granted_by_user?.UserPerson?.id ??
    apiKeyUser?.granted_by_user?.UserCompany?.id ??
    null
  );
}

async function openSession(context: BunqContext) {
  const rows = await bunqRequest("POST", "/session-server", {
    token: context.installationToken,
    privateKey: context.privateKey,
    body: { secret: apiKey() },
  });
  const token = item<{ token?: string }>(rows, "Token")?.token;
  const userId = userIdFromSession(rows) ?? context.userId;
  if (!token || !userId) {
    throw new Error("bunq-sessie kon niet worden geopend.");
  }
  return { token, userId };
}

async function activate(): Promise<BunqContext> {
  const key = apiKey();
  if (!key) throw new Error("BUNQ_API_KEY ontbreekt.");

  const pair = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });

  const installation = await bunqRequest("POST", "/installation", {
    privateKey: pair.privateKey,
    body: { client_public_key: pair.publicKey },
  });
  const installationToken = item<{ token?: string }>(installation, "Token")?.token;
  if (!installationToken) {
    throw new Error("bunq-installatie gaf geen token.");
  }

  await bunqRequest("POST", "/device-server", {
    token: installationToken,
    privateKey: pair.privateKey,
    body: {
      description: "Chilamate portaal",
      secret: key,
    },
  });

  const sessionRows = await bunqRequest("POST", "/session-server", {
    token: installationToken,
    privateKey: pair.privateKey,
    body: { secret: key },
  });
  const userId = userIdFromSession(sessionRows);
  if (!userId) throw new Error("bunq gaf geen gebruiker terug.");

  const context = {
    privateKey: pair.privateKey,
    installationToken,
    userId,
  };
  await saveContext(context);
  return context;
}

function normalizeName(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function accountFromRow(row: Record<string, unknown>) {
  const value = Object.values(row)[0];
  if (!value || typeof value !== "object") return null;
  const account = value as {
    description?: string;
    display_name?: string;
    status?: string;
    currency?: string;
    balance?: { value?: string; currency?: string };
  };
  const name = account.description?.trim() || account.display_name?.trim() || "";
  if (!name) return null;
  return {
    name,
    status: account.status ?? null,
    balance: account.balance?.value ?? null,
    currency: account.balance?.currency ?? account.currency ?? "EUR",
  };
}

export async function listVisibleBunqAccounts(): Promise<{
  accounts: BunqAccountView[];
  error: string | null;
  fetchedAt: string | null;
}> {
  const empty = VISIBLE_BUNQ_ACCOUNTS.map((name) => ({
    name,
    found: false,
    balance: null,
    currency: null,
    status: null,
  }));

  if (!apiKey()) {
    return {
      accounts: empty,
      error: "De bunq-koppeling is nog niet ingesteld.",
      fetchedAt: null,
    };
  }

  try {
    const context = (await loadContext()) ?? (await activate());
    const session = await openSession(context);
    const rows = await bunqRequest(
      "GET",
      `/user/${session.userId}/monetary-account?count=200`,
      {
        token: session.token,
        privateKey: context.privateKey,
      },
    );
    const found = rows
      .map(accountFromRow)
      .filter((account): account is NonNullable<typeof account> => account != null);

    const accounts = VISIBLE_BUNQ_ACCOUNTS.map((wanted) => {
      const match = found.find(
        (account) => normalizeName(account.name) === normalizeName(wanted),
      );
      if (!match) {
        return {
          name: wanted,
          found: false,
          balance: null,
          currency: null,
          status: null,
        };
      }
      return {
        name: match.name,
        found: true,
        balance: match.balance,
        currency: match.currency,
        status: match.status,
      };
    });

    return { accounts, error: null, fetchedAt: new Date().toISOString() };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "bunq-saldi konden niet worden gelezen.";
    return { accounts: empty, error: message, fetchedAt: null };
  }
}

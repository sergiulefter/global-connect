import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { ModelProviderAnswer } from "../../shared/aiStatus";

const COOKIE = "gc_model_provider";
const LIFETIME = 8 * 60 * 60 * 1000;
const LOCAL = { provider: "local" } as const;

const digest = (value: string) => createHash("sha256").update(value).digest();
const signature = (payload: string, password: string) =>
  createHmac("sha256", password).update(`${COOKIE}:hosted:${payload}`).digest("base64url");

function cookie(request: Request, value: string) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict${secure}${value ? "" : "; Max-Age=0"}`;
}

export function clearProvider(request: Request) {
  return cookie(request, "");
}

/** Only a valid signature can select hosted, even when CLI settings specify hosted. */
export function providerSession(request: Request): ModelProviderAnswer {
  const password = process.env.HOSTED_ACCESS_PASSWORD;
  if (!password?.trim()) return LOCAL;
  const token = request.headers.get("cookie")?.split(";").map(part => part.trim())
    .find(part => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  const parts = token?.match(/^(\d{13}\.[\w-]{22})\.([\w-]{43})$/);
  if (!parts) return LOCAL;
  const [, payload, mac] = parts;
  const expiresInMs = Number(payload.split(".")[0]) - Date.now();
  if (expiresInMs <= 0 || expiresInMs > LIFETIME) return LOCAL;
  if (!timingSafeEqual(Buffer.from(mac), Buffer.from(signature(payload, password)))) return LOCAL;
  return { provider: "hosted", expiresInMs };
}

// Bounded, per-instance backstop. Cloudflare supplies the client address at the edge.
// Direct development requests share a bucket. No addresses or counters go to the Store.
const failures = new Map<string, { count: number; until: number }>();

export function unlockHosted(request: Request, supplied: string) {
  const password = process.env.HOSTED_ACCESS_PASSWORD;
  if (!password?.trim()) return { error: "hosted_disabled" } as const;
  const now = Date.now();
  const client = digest(request.headers.get("CF-Connecting-IP") ?? "local").toString("hex");
  const previous = failures.get(client);
  const attempts = previous && previous.until > now ? previous : { count: 0, until: now + 60_000 };
  if (attempts.count >= 8) return { error: "hosted_limited" } as const;
  if (!timingSafeEqual(digest(supplied), digest(password))) {
    if (failures.size >= 1024) failures.delete(failures.keys().next().value!);
    failures.set(client, { ...attempts, count: attempts.count + 1 });
    return { error: "hosted_denied" } as const;
  }
  failures.delete(client);
  const payload = `${now + LIFETIME}.${randomBytes(16).toString("base64url")}`;
  return {
    cookie: cookie(request, `${payload}.${signature(payload, password)}`),
    answer: { provider: "hosted", expiresInMs: LIFETIME },
  } as const;
}

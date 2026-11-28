import { turn } from "../../js/clerk.js";
import { enrich } from "./ai";
import { ChatSession } from "./session";

export { ChatSession };

const encoder = new TextEncoder();

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return Response.json({ ok: true });
    }
    if (url.pathname === "/webhook") {
      if (request.method === "GET") return verifyWebhook(url, env);
      if (request.method === "POST") return acceptWebhook(request, env, ctx);
    }
    if (url.pathname === "/chat") {
      const headers = corsHeaders(request, env);
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
      if (request.method === "POST") return websiteChat(request, env, headers);
    }
    return new Response("Not found", { status: 404 });
  }
} satisfies ExportedHandler<Env>;

function verifyWebhook(url: URL, env: Env): Response {
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token") ?? "";
  const challenge = url.searchParams.get("hub.challenge") ?? "";
  if (mode === "subscribe" && safeEqual(token, env.WHATSAPP_VERIFY_TOKEN || "")) {
    return new Response(challenge, { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

async function acceptWebhook(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const raw = await readLimited(request);
  if (raw === null) return new Response("Payload too large", { status: 413 });
  if (!(await signatureAllowed(raw, request.headers.get("X-Hub-Signature-256"), env))) {
    return new Response("Unauthorized", { status: 401 });
  }

  let payload: WhatsAppPayload;
  try {
    payload = JSON.parse(raw) as WhatsAppPayload;
  } catch {
    return new Response("Bad payload", { status: 400 });
  }

  ctx.waitUntil(handleWebhook(payload, env));
  return new Response("ok", { status: 200 });
}

async function websiteChat(request: Request, env: Env, headers: Headers): Promise<Response> {
  let body: { sessionId?: unknown; message?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Bad request" }, { status: 400, headers });
  }
  const sessionId = typeof body.sessionId === "string" ? body.sessionId : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) {
    return Response.json({ error: "Bad session" }, { status: 400, headers });
  }

  const session = sessionFor(env, "web:" + sessionId);
  if (message && (await session.recentTurns()) > 30) {
    return Response.json({
      speech: {
        messages: ["تھوڑی دیر بعد دوبارہ لکھیں۔ میں یہیں ہوں۔"],
        chips: [],
        complete: false,
        handoff: null
      }
    }, { headers });
  }

  const result = await converse(env, session, message, "web", "", "");
  await session.save(result.state, Boolean(message));
  return Response.json({ state: result.state, speech: result.speech }, { headers });
}

async function handleWebhook(payload: WhatsAppPayload, env: Env): Promise<void> {
  const changes = payload.entry?.flatMap((entry) => entry.changes ?? []) ?? [];
  for (const change of changes) {
    const messages = change.value?.messages ?? [];
    for (const message of messages) {
      const phone = digits(message.from || change.value?.contacts?.[0]?.wa_id || "");
      if (!phone) {
        console.log(JSON.stringify({ event: "whatsapp_skipped", reason: "no_phone" }));
        continue;
      }
      const session = sessionFor(env, "wa:" + phone);
      if (message.id && !(await session.claim(message.id))) continue;
      if ((await session.recentTurns()) > 30) {
        await sendWhatsApp(env, phone, "تھوڑی دیر بعد دوبارہ لکھیں۔ میں یہیں ہوں۔");
        continue;
      }
      const text = message.type === "text" ? (message.text?.body ?? "").trim() : "";
      if (!text) {
        await sendWhatsApp(env, phone, "براہ کرم آرڈر لکھ کر بھیجیں۔ خشک میوہ گڑ، سادہ گڑ، یا شکر، اور وزن۔");
        continue;
      }
      const profile = change.value?.contacts?.[0]?.profile?.name ?? "";
      const result = await converse(env, session, text, "whatsapp", phone, profile);
      await session.save(result.state, true);
      await sendWhatsApp(env, phone, result.speech.messages.join("\n\n"));
      console.log(JSON.stringify({
        event: "whatsapp_replied",
        complete: result.speech.complete,
        product: result.state.product || result.state.interest || ""
      }));
    }
  }
}

async function converse(
  env: Env,
  session: DurableObjectStub<ChatSession>,
  message: string,
  channel: "web" | "whatsapp",
  phone: string,
  profileName: string
) {
  const state = await session.load();
  if (channel === "whatsapp" && phone && !state.phone) state.phone = "+" + phone;
  if (profileName && !state.suggestedName && !state.declinedSuggestion) state.suggestedName = profileName;
  if (!message) return turn(state, "", channel);

  const direct = turn(state, message, channel);
  const unfinished = !direct.state.product || !direct.state.weight || !direct.state.buyer;
  if (!unfinished || message.length <= 8) return direct;

  const enriched = await enrich(env.AI, env.AI_MODEL, state, message);
  enriched.phone = state.phone;
  enriched.suggestedName = state.suggestedName;
  enriched.declinedSuggestion = state.declinedSuggestion;
  enriched.greeted = state.greeted;
  return turn(enriched, message, channel);
}

function sessionFor(env: Env, name: string): DurableObjectStub<ChatSession> {
  return env.CHAT_SESSION.get(env.CHAT_SESSION.idFromName(name));
}

async function sendWhatsApp(env: Env, to: string, body: string): Promise<void> {
  if (!env.WHATSAPP_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) {
    console.log(JSON.stringify({ event: "whatsapp_unconfigured" }));
    return;
  }
  const response = await fetch(
    `https://graph.facebook.com/${env.GRAPH_VERSION}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.WHATSAPP_TOKEN}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        text: { preview_url: false, body: body.slice(0, 4000) }
      })
    }
  );
  if (!response.ok) {
    const detail = await response.text();
    console.log(JSON.stringify({
      event: "whatsapp_send_failed",
      status: response.status,
      detail: detail.slice(0, 400)
    }));
  }
}

async function signatureAllowed(raw: string, header: string | null, env: Env): Promise<boolean> {
  const unsigned: string = env.ALLOW_UNSIGNED;
  if (!env.WHATSAPP_APP_SECRET) return unsigned === "true";
  if (!header?.startsWith("sha256=")) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(env.WHATSAPP_APP_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const mac = await crypto.subtle.sign("HMAC", key, encoder.encode(raw));
  const expected = [...new Uint8Array(mac)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return safeEqual(expected, header.slice("sha256=".length));
}

async function readLimited(request: Request): Promise<string | null> {
  const declared = Number(request.headers.get("content-length") || "0");
  if (declared > 1_000_000) return null;
  const text = await request.text();
  return text.length > 1_000_000 ? null : text;
}

function corsHeaders(request: Request, env: Env): Headers {
  const headers = new Headers({ "Content-Type": "application/json" });
  const origin = request.headers.get("Origin") ?? "";
  const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((item) => item.trim());
  if (allowed.includes(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Vary", "Origin");
  }
  headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Content-Type");
  return headers;
}

function digits(value: string): string {
  return value.replace(/\D/g, "");
}

function safeEqual(left: string, right: string): boolean {
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  if (a.byteLength !== b.byteLength || a.byteLength === 0) return false;
  let mismatch = 0;
  for (let i = 0; i < a.byteLength; i += 1) mismatch |= a[i] ^ b[i];
  return mismatch === 0;
}

interface WhatsAppPayload {
  entry?: Array<{
    changes?: Array<{
      value?: {
        contacts?: Array<{ profile?: { name?: string }; wa_id?: string }>;
        messages?: Array<{
          from?: string;
          id?: string;
          type?: string;
          text?: { body?: string };
        }>;
      };
    }>;
  }>;
}

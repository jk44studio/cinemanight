// Stripe webhook → record the order and send the ticket confirmation (Resend).
// Secrets: STRIPE_WEBHOOK_SECRET, RESEND_API_KEY. Provided by Supabase: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const PAYMENT_LINK = "plink_1UYGWpHLgKnvBOOEvfCu4zMO";
const UNIT_CENTS = 1200;
const FROM = "JK44 Cinema Night <tickets@jk44films.com>";
const OWNER = "jk44studio@gmail.com";
const SITE = "https://cinemanight.jk44films.com";
const MAPS = "https://www.google.com/maps/search/?api=1&query=Sala+Equis+Calle+del+Duque+de+Alba+4+28012+Madrid";
const VENUE = "Sala Equis";
const ADDRESS = "Calle del Duque de Alba, 4 · 28012 Madrid";
const METRO = "Metro Tirso de Molina (L1) · La Latina (L5)";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

// ---- Stripe signature (Stripe-Signature: t=...,v1=...) ----
async function verify(raw: string, header: string | null, secret: string): Promise<boolean> {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=", 2)));
  const t = Number(parts.t);
  const sigs = header.split(",").filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - t) > 600) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${raw}`));
  const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return sigs.some((s) => s.length === hex.length && [...s].every((c, i) => c === hex[i]));
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const euros = (cents: number) => (cents / 100).toLocaleString("es-ES", { minimumFractionDigits: cents % 100 ? 2 : 0 }) + " €";

type Order = { session_id: string; name: string | null; email: string; quantity: number; amount_cents: number };

function buyerEmail(o: Order, venueChange = false) {
  const first = (o.name || "").trim().split(/\s+/)[0] || "";
  const ref = o.session_id.slice(-8).toUpperCase();
  const qty = `${o.quantity} entrada${o.quantity === 1 ? "" : "s"}`;
  const row = (k: string, v: string) =>
    `<tr><td style="padding:6px 0;color:#a39686;font:13px/1.4 Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;width:120px;vertical-align:top">${k}</td><td style="padding:6px 0;color:#f3ead9;font:16px/1.4 Arial,sans-serif">${v}</td></tr>`;
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#0e0c0b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0e0c0b"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#181513;border:2px solid #f0391f;border-radius:6px">
<tr><td><img src="${SITE}/assets/og-share.jpg" width="560" alt="JK44 Cinema Night Madrid" style="display:block;width:100%;height:auto;border-radius:4px 4px 0 0"></td></tr>
<tr><td style="padding:28px 28px 8px">
${venueChange ? `<div style="margin:0 0 20px;padding:14px 16px;border:2px solid #e3ad3c;border-radius:4px;background:#2a2112">
<p style="margin:0 0 4px;color:#e3ad3c;font:900 15px/1.3 Arial Black,Arial,sans-serif;text-transform:uppercase">Cambio de sala · New venue</p>
<p style="margin:0;color:#f3ead9;font:15px/1.5 Arial,sans-serif">Cinema Night Madrid se traslada a <b>${VENUE}</b>, ${ADDRESS}. La fecha y la hora no cambian y tu entrada sigue siendo válida: no tienes que hacer nada.</p></div>` : ""}
<p style="margin:0 0 6px;color:#e3ad3c;font:12px/1.4 'Courier New',monospace;letter-spacing:.14em;text-transform:uppercase">Entrada confirmada · Ticket confirmed</p>
<h1 style="margin:0 0 12px;color:#f3ead9;font:900 30px/1.1 Arial Black,Arial,sans-serif;text-transform:uppercase">${first ? `¡Nos vemos, ${esc(first)}!` : "¡Nos vemos en el cine!"}</h1>
<p style="margin:0 0 18px;color:#f3ead9;font:16px/1.5 Arial,sans-serif">Tienes <b>${qty}</b> para <b>JK44 Cinema Night Madrid</b>. Guarda este email: en la puerta solo necesitamos tu nombre.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #2e2824;border-bottom:1px solid #2e2824;margin:0 0 18px">
${row("Cuándo", "Jueves 3 de diciembre de 2026 · 19:00")}
${row("Dónde", `<b>${VENUE}</b><br>${ADDRESS}<br>${METRO}<br><a href="${MAPS}" style="color:#e3ad3c">Abrir en Maps ↗</a>`)}
${row("Entradas", `${qty} · ${euros(o.amount_cents)}`)}
${row("A nombre de", esc(o.name || o.email))}
${row("Pedido", ref)}
</table>
<p style="margin:0 0 4px;color:#f3ead9;font:900 17px/1.3 Arial Black,Arial,sans-serif;text-transform:uppercase">Tres películas. Pizza. Cerveza. Cookies.</p>
<p style="margin:0 0 18px;color:#e3ad3c;font:12px/1.4 'Courier New',monospace;letter-spacing:.1em;text-transform:uppercase">Todo incluido con tu entrada</p>
<p style="margin:0 0 22px;color:#a39686;font:15px/1.5 Arial,sans-serif">Monozukuri · Glacier Surfing · BEDI (estreno mundial)</p>
<a href="${SITE}/tickets/" style="display:inline-block;background:#f0391f;color:#f3ead9;text-decoration:none;font:800 15px/1 Arial,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:14px 20px;border-radius:3px">Ver el evento</a>
</td></tr>
<tr><td style="padding:22px 28px 26px;color:#a39686;font:13px/1.5 Arial,sans-serif">
<p style="margin:0 0 8px"><i>EN · You have ${o.quantity} ticket${o.quantity === 1 ? "" : "s"} for JK44 Cinema Night Madrid, Thursday 3 December 2026 at 19:00 at ${VENUE}, Calle del Duque de Alba 4, Madrid${venueChange ? " (new venue, your ticket is still valid)" : ""}. Films, pizza, beer and cookies included. Just give your name at the door.</i></p>
<p style="margin:0">¿Dudas? Responde a este email. · Producido por <a href="https://jk44films.com" style="color:#f0391f;text-decoration:none"><b>JK44</b></a></p>
</td></tr></table></td></tr></table></body></html>`;
  const text = `${venueChange ? `CAMBIO DE SALA: Cinema Night Madrid se traslada a ${VENUE}, ${ADDRESS}. Misma fecha y hora; tu entrada sigue siendo válida.\n\n` : ""}¡Entrada confirmada!\n\nTienes ${qty} para JK44 Cinema Night Madrid.\nJueves 3 de diciembre de 2026 · 19:00\n${VENUE} · ${ADDRESS}\n${METRO}\nTotal: ${euros(o.amount_cents)} · Pedido ${ref}\n\nTres películas, pizza, cerveza y cookies: todo incluido.\nEn la puerta solo necesitamos tu nombre.\n\n${SITE}/tickets/`;
  const subject = venueChange
    ? `Cambio de sala: JK44 Cinema Night Madrid ahora en ${VENUE} · 3 dic · ${qty}`
    : `Tu entrada para JK44 Cinema Night Madrid · 3 dic · ${qty}`;
  return { subject, html, text };
}

async function send(to: string, subject: string, html: string, text: string, replyTo?: string) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM, to: [to], subject, html, text, ...(replyTo ? { reply_to: replyTo } : {}) }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
}

async function deliver(o: Order, row: { email_sent_at: string | null; owner_notified_at: string | null }) {
  if (!row.email_sent_at) {
    const m = buyerEmail(o);
    await send(o.email, m.subject, m.html, m.text, OWNER);
    await db.from("ticket_orders").update({ email_sent_at: new Date().toISOString() }).eq("session_id", o.session_id);
  }
  if (!row.owner_notified_at) {
    const { data } = await db.from("ticket_orders").select("quantity");
    const sold = (data || []).reduce((n, r) => n + (r.quantity || 0), 0);
    const subject = `Nueva venta: ${o.quantity} entrada${o.quantity === 1 ? "" : "s"} · ${o.name || o.email}`;
    const text = `${o.name || "(sin nombre)"} <${o.email}> ha comprado ${o.quantity} entrada(s) por ${euros(o.amount_cents)}.\nPedido ${o.session_id}\n\nTotal vendido por Stripe hasta ahora: ${sold} entradas.`;
    await send(OWNER, subject, `<pre style="font:14px/1.5 Arial,sans-serif">${esc(text)}</pre>`, text);
    await db.from("ticket_orders").update({ owner_notified_at: new Date().toISOString() }).eq("session_id", o.session_id);
  }
}

// One-off resend for orders recorded before this function existed: header x-backfill must match app_config.backfill_token
async function backfill(token: string) {
  const { data: cfg } = await db.from("app_config").select("value").eq("key", "backfill_token").maybeSingle();
  if (!cfg?.value || cfg.value !== token) return new Response("forbidden", { status: 403 });
  const { data: pending } = await db.from("ticket_orders").select("*").or("email_sent_at.is.null,owner_notified_at.is.null");
  const results: string[] = [];
  for (const o of pending || []) {
    try { await deliver(o, o); results.push(`sent ${o.session_id.slice(-8)}`); }
    catch (e) { results.push(`failed ${o.session_id.slice(-8)}: ${e}`); }
  }
  return new Response(JSON.stringify(results), { headers: { "Content-Type": "application/json" } });
}

// One-off venue change notice: header x-venue-notice must match app_config.backfill_token
async function venueNotice(token: string) {
  const { data: cfg } = await db.from("app_config").select("value").eq("key", "backfill_token").maybeSingle();
  if (!cfg?.value || cfg.value !== token) return new Response("forbidden", { status: 403 });
  const { data: pending } = await db.from("ticket_orders").select("*").is("venue_notice_sent_at", null);
  const results: string[] = [];
  for (const o of pending || []) {
    try {
      const m = buyerEmail(o, true);
      await send(o.email, m.subject, m.html, m.text, OWNER);
      await db.from("ticket_orders").update({ venue_notice_sent_at: new Date().toISOString() }).eq("session_id", o.session_id);
      results.push(`sent ${o.session_id.slice(-8)}`);
    } catch (e) { results.push(`failed ${o.session_id.slice(-8)}: ${e}`); }
  }
  return new Response(JSON.stringify(results), { headers: { "Content-Type": "application/json" } });
}

// Reminder with personal Voy / No puedo ir links (page /confirmar). Header x-reminder must match app_config.backfill_token;
// body {"kind": "test" | "ticket" | "guest"} picks who gets it; each row is sent once (reminder_sent_at).
function reminderEmail({ name, kind, quantity, token }: { name: string | null; kind: string; quantity: number | null; token: string }) {
  const first = (name || "").trim().split(/\s+/)[0] || "";
  const yes = `${SITE}/confirmar/?t=${token}&r=si`, no = `${SITE}/confirmar/?t=${token}&r=no`;
  const ask = kind !== "ticket";   // ticket buyers get a plain reminder, guests are asked to confirm
  const today = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Madrid" }));
  const days = Math.round((Date.UTC(2026, 11, 3) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 864e5);
  const left = days > 1 ? `Faltan ${days} días` : days === 1 ? "Es mañana" : "Es hoy";
  const what = kind === "ticket" ? `tus <b>${quantity} entrada${quantity === 1 ? "" : "s"}</b>` : `tu <b>plaza en la lista de invitados</b>`;
  const row = (k: string, v: string) => `<tr><td style="padding:6px 0;color:#a39686;font:13px/1.4 Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;width:110px;vertical-align:top">${k}</td><td style="padding:6px 0;color:#f3ead9;font:16px/1.4 Arial,sans-serif">${v}</td></tr>`;
  const btn = (href: string, label: string, bg: string, fg: string, border: string) => `<a href="${href}" style="display:block;text-align:center;background:${bg};color:${fg};border:2px solid ${border};text-decoration:none;font:800 16px/1 Arial,sans-serif;letter-spacing:.05em;text-transform:uppercase;padding:16px 10px;border-radius:3px">${label}</a>`;
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#0e0c0b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0e0c0b"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#181513;border:2px solid #f0391f;border-radius:6px">
<tr><td><img src="${SITE}/assets/og-share.jpg" width="560" alt="JK44 Cinema Night Madrid" style="display:block;width:100%;height:auto;border-radius:4px 4px 0 0"></td></tr>
<tr><td style="padding:28px 28px 6px">
<p style="margin:0 0 6px;color:#e3ad3c;font:12px/1.4 'Courier New',monospace;letter-spacing:.14em;text-transform:uppercase">Recordatorio · ${left}</p>
<h1 style="margin:0 0 12px;color:#f3ead9;font:900 30px/1.1 Arial Black,Arial,sans-serif;text-transform:uppercase">${ask ? (first ? `${esc(first)}, ¿vienes el jueves?` : "¿Vienes el jueves?") : (first ? `¡${esc(first)}, nos vemos el jueves!` : "¡Nos vemos el jueves!")}</h1>
${ask ? `<p style="margin:0 0 18px;color:#f3ead9;font:16px/1.5 Arial,sans-serif">Tienes ${what} para <b>JK44 Cinema Night Madrid</b>. Confírmanos con un clic si vienes: así preparamos la sala, la pizza y la cerveza para todos.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 10px"><tr>
<td width="50%" style="padding-right:6px">${btn(yes, "✓ Voy", "#f0391f", "#f3ead9", "#f0391f")}</td>
<td width="50%" style="padding-left:6px">${btn(no, "No puedo ir", "transparent", "#a39686", "#4a3f38")}</td>
</tr></table>
<p style="margin:0 0 22px;color:#a39686;font:13px/1.5 Arial,sans-serif">Si no puedes venir, dínoslo: tu plaza pasa a otra persona.</p>` : `<p style="margin:0 0 22px;color:#f3ead9;font:16px/1.5 Arial,sans-serif">Te recordamos que tienes ${what} para <b>JK44 Cinema Night Madrid</b>. No tienes que hacer nada: en la puerta solo necesitamos tu nombre.</p>`}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #2e2824;border-bottom:1px solid #2e2824;margin:0 0 18px">
${row("Cuándo", "<b>Jueves 3 de diciembre</b> · 19:00")}
${row("Dónde", `<b>Sala Equis</b><br>Calle del Duque de Alba, 4 · 28012 Madrid<br>Metro Tirso de Molina (L1) · La Latina (L5)<br><a href="${MAPS}" style="color:#e3ad3c">Abrir en Maps ↗</a>`)}
${row("En la puerta", "Solo tu nombre" + (kind === "ticket" ? " (la entrada va a tu nombre)" : ""))}
</table>
<p style="margin:0 0 4px;color:#f3ead9;font:900 17px/1.3 Arial Black,Arial,sans-serif;text-transform:uppercase">Tres películas. Pizza. Cerveza. Cookies.</p>
<p style="margin:0 0 20px;color:#a39686;font:15px/1.5 Arial,sans-serif">Monozukuri · Glacier Surfing · BEDI (estreno mundial)</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 6px;background:#0e0c0b;border:1px dashed #4a3f38;border-radius:4px"><tr><td style="padding:14px 16px">
<p style="margin:0 0 4px;color:#e3ad3c;font:12px/1.4 'Courier New',monospace;letter-spacing:.12em;text-transform:uppercase">Calienta motores</p>
<p style="margin:0 0 10px;color:#f3ead9;font:15px/1.5 Arial,sans-serif">Surfea el glaciar, baja la montaña de BEDI y entra en el taller de Monozukuri. ¿Llegas al final de la trilogía?</p>
<a href="${SITE}/juego/" style="color:#f0391f;font:800 14px/1 Arial,sans-serif;letter-spacing:.06em;text-transform:uppercase;text-decoration:none">Jugar a Cinema Night Arcade →</a>
</td></tr></table>
</td></tr>
<tr><td style="padding:18px 28px 26px;color:#a39686;font:13px/1.5 Arial,sans-serif">
<p style="margin:0 0 8px"><i>EN · Reminder: JK44 Cinema Night is next Thursday, 3 December at 19:00 at Sala Equis, Calle del Duque de Alba 4, Madrid. ${ask ? `Tap "Voy" to confirm you're coming or "No puedo ir" if you can't make it.` : "Your tickets are under your name, just give it at the door."}</i></p>
<p style="margin:0">¿Dudas? Responde a este email. · Producido por <a href="https://jk44films.com" style="color:#f0391f;text-decoration:none"><b>JK44</b></a></p>
</td></tr></table></td></tr></table></body></html>`;
  const subject = ask
    ? `${first ? first + ", ¿" : "¿"}vienes el jueves? Confirma tu asistencia · JK44 Cinema Night`
    : `Recordatorio: JK44 Cinema Night Madrid · jueves 3 dic · 19:00 · ${VENUE}`;
  const text = ask
    ? `${first ? first + ", ¿" : "¿"}vienes el jueves?\n\nJK44 Cinema Night Madrid · Jueves 3 de diciembre · 19:00\n${VENUE} · ${ADDRESS}\n\nVoy: ${yes}\nNo puedo ir: ${no}\n\nJuego: ${SITE}/juego/`
    : `${left}: JK44 Cinema Night Madrid\n\nTienes ${quantity} entrada${quantity === 1 ? "" : "s"}. Jueves 3 de diciembre · 19:00\n${VENUE} · ${ADDRESS}\n${METRO}\n\nEn la puerta solo tu nombre. Tres películas, pizza, cerveza y cookies.\n\nJuego: ${SITE}/juego/`;
  return { subject, html, text };
}

async function reminders(token: string, kind: string, max: number) {
  const { data: cfg } = await db.from("app_config").select("value").eq("key", "backfill_token").maybeSingle();
  if (!cfg?.value || cfg.value !== token) return new Response("forbidden", { status: 403 });
  if (!["test", "ticket", "guest"].includes(kind)) return new Response("bad kind", { status: 400 });
  const { data: pending } = await db.from("attendance").select("*").eq("kind", kind).is("reminder_sent_at", null).order("ref_id").limit(Math.max(1, Math.min(95, max || 1)));
  const results: string[] = [];
  for (const a of pending || []) {
    try {
      const m = reminderEmail(a);
      await send(a.email, m.subject, m.html, m.text, OWNER);
      await db.from("attendance").update({ reminder_sent_at: new Date().toISOString() }).eq("token", a.token);
      results.push(`sent ${a.ref_id}`);
    } catch (e) { results.push(`failed ${a.ref_id}: ${e}`); }
    await new Promise((r) => setTimeout(r, 600));   // stay under Resend's 2 requests/second
  }
  return new Response(JSON.stringify(results), { headers: { "Content-Type": "application/json" } });
}

// One-off campaign from a Mailchimp template published at /mail/cinema-night.html. Header x-broadcast must match app_config.backfill_token;
// body {"kind": "test"} sends only to the test row, {"kind": "all", "max": n} to guests and buyers who have not said "no" (each once).
const BROADCAST_URL = `${SITE}/mail/cinema-night.html`;
const BROADCAST_SUBJECT = "Este jueves: JK44 Cinema Night Madrid · 3 dic · 19:00 · Sala Equis";
// The same "✓ Voy / No puedo ir" block as the reminder, with each guest's personal links (buyers get none)
function rsvpBlock(token: string) {
  const btn = (href: string, label: string, bg: string, fg: string, border: string) => `<a href="${href}" style="display:block;text-align:center;background:${bg};color:${fg};border:2px solid ${border};text-decoration:none;font:800 16px/1 Arial,sans-serif;letter-spacing:.05em;text-transform:uppercase;padding:16px 10px;border-radius:3px">${label}</a>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#000000"><tr><td style="padding:18px 18px 20px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td width="50%" style="padding-right:6px">${btn(`${SITE}/confirmar/?t=${token}&r=si`, "✓ Voy", "#f0391f", "#f3ead9", "#f0391f")}</td>
<td width="50%" style="padding-left:6px">${btn(`${SITE}/confirmar/?t=${token}&r=no`, "No puedo ir", "transparent", "#a39686", "#4a3f38")}</td>
</tr></table>
<p style="margin:12px 0 0;color:#a39686;font:13px/1.5 Arial,sans-serif;text-align:center">Si no puedes venir, dínoslo: tu plaza pasa a otra persona.</p>
</td></tr></table>`;
}
async function broadcast(token: string, kind: string, max: number) {
  const { data: cfg } = await db.from("app_config").select("value").eq("key", "backfill_token").maybeSingle();
  if (!cfg?.value || cfg.value !== token) return new Response("forbidden", { status: 403 });
  const page = await fetch(`${BROADCAST_URL}?v=${Date.now()}`);
  if (!page.ok) return new Response("template not found", { status: 500 });
  const html = await page.text();
  const text = `JK44 Cinema Night Madrid\nJueves 3 de diciembre · 19:00\n${VENUE} · ${ADDRESS}\n${METRO}\n\nTres películas, pizza, cerveza y cookies. En la puerta solo tu nombre.\n${SITE}`;
  let q = db.from("attendance").select("*");
  q = kind === "test" ? q.eq("kind", "test") : q.in("kind", ["guest", "ticket"]).is("broadcast_sent_at", null).or("response.is.null,response.neq.no");
  const { data: rows } = await q.order("ref_id").limit(Math.max(1, Math.min(95, max || 1)));
  const results: string[] = [];
  for (const a of rows || []) {
    try {
      const body = html.replaceAll("*|FNAME|*", esc((a.name || "").trim().split(/\s+/)[0] || "")).replace("*|RSVP|*", a.kind === "ticket" ? "" : rsvpBlock(a.token));
      await send(a.email, BROADCAST_SUBJECT, body, text, OWNER);
      if (kind !== "test") await db.from("attendance").update({ broadcast_sent_at: new Date().toISOString() }).eq("token", a.token);
      results.push(`sent ${a.ref_id}`);
    } catch (e) { results.push(`failed ${a.ref_id}: ${e}`); }
    await new Promise((r) => setTimeout(r, 600));
  }
  return new Response(JSON.stringify(results), { headers: { "Content-Type": "application/json" } });
}

// Day-of email for ticket buyers with the venue in huge type. Header x-location must match app_config.backfill_token;
// body {"kind": "test" | "ticket", "max": n}; each row once (location_sent_at).
function locationEmail({ name, quantity }: { name: string | null; quantity: number | null }) {
  const first = (name || "").trim().split(/\s+/)[0] || "";
  const q = quantity || 1;
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#0e0c0b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0e0c0b"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#181513;border:2px solid #f0391f;border-radius:6px">
<tr><td style="padding:26px 24px 8px;text-align:center">
<p style="margin:0 0 8px;color:#e3ad3c;font:13px/1.4 'Courier New',monospace;letter-spacing:.14em;text-transform:uppercase">Es hoy · Jueves 3 dic · 19:00</p>
<h1 style="margin:0;color:#f3ead9;font:900 24px/1.2 Arial Black,Arial,sans-serif;text-transform:uppercase">${first ? `${esc(first)}, te esperamos esta noche` : "Te esperamos esta noche"}</h1>
</td></tr>
<tr><td style="padding:18px 16px 6px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0391f;border-radius:4px"><tr><td style="padding:26px 14px 24px;text-align:center">
<p style="margin:0 0 6px;color:#0e0c0b;font:800 14px/1.2 Arial,sans-serif;letter-spacing:.2em;text-transform:uppercase">📍 Ubicación</p>
<p style="margin:0;color:#ffffff;font:900 54px/1 Arial Black,Arial,sans-serif;text-transform:uppercase;letter-spacing:-.01em">SALA EQUIS</p>
<p style="margin:14px 0 0;color:#ffffff;font:900 24px/1.25 Arial Black,Arial,sans-serif">Calle del Duque de Alba, 4</p>
<p style="margin:4px 0 0;color:#ffffff;font:700 19px/1.3 Arial,sans-serif">28012 Madrid</p>
<p style="margin:12px 0 0;color:#0e0c0b;font:700 15px/1.4 Arial,sans-serif">🚇 Metro Tirso de Molina (L1) · La Latina (L5)</p>
</td></tr></table>
</td></tr>
<tr><td style="padding:12px 16px 4px">
<a href="${MAPS}" style="display:block;text-align:center;background:#f3ead9;color:#0e0c0b;text-decoration:none;font:900 19px/1 Arial Black,Arial,sans-serif;letter-spacing:.04em;text-transform:uppercase;padding:20px 10px;border-radius:3px">Abrir en Google Maps ↗</a>
</td></tr>
<tr><td style="padding:20px 24px 6px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #2e2824;border-bottom:1px solid #2e2824">
<tr><td style="padding:8px 0;color:#a39686;font:13px/1.4 Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;width:120px">Hora</td><td style="padding:8px 0;color:#f3ead9;font:16px/1.4 Arial,sans-serif"><b>Hoy, 19:00</b></td></tr>
<tr><td style="padding:8px 0;color:#a39686;font:13px/1.4 Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase">Tus entradas</td><td style="padding:8px 0;color:#f3ead9;font:16px/1.4 Arial,sans-serif"><b>${q} entrada${q === 1 ? "" : "s"}</b> a tu nombre</td></tr>
<tr><td style="padding:8px 0;color:#a39686;font:13px/1.4 Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase">En la puerta</td><td style="padding:8px 0;color:#f3ead9;font:16px/1.4 Arial,sans-serif">Solo di tu nombre</td></tr>
</table>
<p style="margin:18px 0 4px;color:#f3ead9;font:900 17px/1.3 Arial Black,Arial,sans-serif;text-transform:uppercase">Tres películas. Pizza. Cerveza. Cookies.</p>
<p style="margin:0;color:#a39686;font:15px/1.5 Arial,sans-serif">Monozukuri · Glacier Surfing · BEDI (estreno mundial)</p>
</td></tr>
<tr><td style="padding:18px 24px 24px;color:#a39686;font:13px/1.5 Arial,sans-serif">
<p style="margin:0 0 8px"><i>EN · It's tonight! JK44 Cinema Night at 19:00 at SALA EQUIS, Calle del Duque de Alba 4, Madrid (Metro Tirso de Molina / La Latina). Just give your name at the door.</i></p>
<p style="margin:0">¿Dudas? Responde a este email. · Producido por <a href="https://jk44films.com" style="color:#f0391f;text-decoration:none"><b>JK44</b></a></p>
</td></tr></table></td></tr></table></body></html>`;
  const subject = `📍 HOY 19:00 · SALA EQUIS · Calle del Duque de Alba 4 · JK44 Cinema Night`;
  const text = `ES HOY · JK44 Cinema Night Madrid · 19:00\n\nUBICACIÓN: SALA EQUIS\n${ADDRESS}\n${METRO}\nMaps: ${MAPS}\n\nTienes ${q} entrada${q === 1 ? "" : "s"} a tu nombre. En la puerta solo di tu nombre.`;
  return { subject, html, text };
}
async function locations(token: string, kind: string, max: number) {
  const { data: cfg } = await db.from("app_config").select("value").eq("key", "backfill_token").maybeSingle();
  if (!cfg?.value || cfg.value !== token) return new Response("forbidden", { status: 403 });
  if (!["test", "ticket"].includes(kind)) return new Response("bad kind", { status: 400 });
  let q = db.from("attendance").select("*").eq("kind", kind);
  if (kind !== "test") q = q.is("location_sent_at", null);
  const { data: rows } = await q.order("ref_id").limit(Math.max(1, Math.min(95, max || 1)));
  const results: string[] = [];
  for (const a of rows || []) {
    try {
      const m = locationEmail(a);
      await send(a.email, m.subject, m.html, m.text, OWNER);
      if (kind !== "test") await db.from("attendance").update({ location_sent_at: new Date().toISOString() }).eq("token", a.token);
      results.push(`sent ${a.ref_id}`);
    } catch (e) { results.push(`failed ${a.ref_id}: ${e}`); }
    await new Promise((r) => setTimeout(r, 600));
  }
  return new Response(JSON.stringify(results), { headers: { "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("ok");
  const bf = req.headers.get("x-backfill");
  if (bf) return backfill(bf);
  const vn = req.headers.get("x-venue-notice");
  if (vn) return venueNotice(vn);
  const bc = req.headers.get("x-broadcast");
  if (bc) { const b = await req.json().catch(() => ({})); return broadcast(bc, String(b?.kind || ""), Number(b?.max) || 1); }
  const lc = req.headers.get("x-location");
  if (lc) { const b = await req.json().catch(() => ({})); return locations(lc, String(b?.kind || ""), Number(b?.max) || 1); }
  const rm = req.headers.get("x-reminder");
  if (rm) { const b = await req.json().catch(() => ({})); return reminders(rm, String(b?.kind || ""), Number(b?.max) || 1); }
  const raw = await req.text();
  if (!(await verify(raw, req.headers.get("stripe-signature"), Deno.env.get("STRIPE_WEBHOOK_SECRET") || ""))) {
    return new Response("bad signature", { status: 400 });
  }
  const event = JSON.parse(raw);
  if (!["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type)) return new Response("ignored");
  const s = event.data.object;
  if (s.payment_link !== PAYMENT_LINK || s.payment_status !== "paid") return new Response("ignored");
  const email = s.customer_details?.email;
  if (!email) return new Response("no email", { status: 200 });
  const order: Order = {
    session_id: s.id,
    name: s.collected_information?.individual_name || s.customer_details?.name || null,
    email,
    quantity: Math.max(1, Math.round((s.amount_total || UNIT_CENTS) / UNIT_CENTS)),
    amount_cents: s.amount_total || 0,
  };
  await db.from("ticket_orders").upsert({ ...order, venue_notice_sent_at: new Date().toISOString(), paid_at: new Date((s.created || Date.now() / 1000) * 1000).toISOString() }, { onConflict: "session_id", ignoreDuplicates: true });
  const { data: row } = await db.from("ticket_orders").select("email_sent_at, owner_notified_at").eq("session_id", order.session_id).single();
  try {
    await deliver(order, row || { email_sent_at: null, owner_notified_at: null });
  } catch (e) {
    console.error(e);
    return new Response("email failed", { status: 500 });   // Stripe retries automatically
  }
  return new Response("sent");
});

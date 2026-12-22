// POST /api/aanmelden: slaat een aanmelding op in D1.
// Werkt als gewoon HTML-formulier (redirect) en via fetch (JSON).

const AVONDEN = { '23': 'woensdag 23 december', '24': 'donderdag 24 december' };
const MAX_AANTAL = 10;

// Bron (utm_source van de bezoeker): alleen kleine letters, cijfers, - en _, max 20 tekens. Anders "direct".
// Zelfde regel als in /api/bezoek en in het script op de pagina.
function bronVan(waarde) {
  return /^[a-z0-9_-]{1,20}$/.test(waarde) ? waarde : 'direct';
}

function wantsJson(request) {
  return (request.headers.get('accept') || '').includes('application/json');
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function fail(request, status, message) {
  if (wantsJson(request)) {
    return Response.json({ ok: false, error: message }, { status, headers: { 'cache-control': 'no-store' } });
  }
  const html = `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Aanmelden lukte niet · On My Way Home</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#000000;color:#ffffff;font:16px/1.7 system-ui,sans-serif;padding:24px;text-align:center}a{color:#ffffff}</style></head><body><main><h1 style="font:400 32px/1.2 Georgia,serif">Aanmelden lukte niet</h1><p>${escapeHtml(message)}</p><p><a href="/#aanmelden">Terug naar het formulier</a></p></main></body></html>`;
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

function success(request, avond) {
  if (wantsJson(request)) {
    return Response.json({ ok: true, avond: AVONDEN[avond] || null }, { headers: { 'cache-control': 'no-store' } });
  }
  return new Response(null, { status: 303, headers: { location: '/bedankt/', 'cache-control': 'no-store' } });
}

export async function onRequestPost({ request, env }) {
  // Alleen formulieren van deze site zelf.
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) {
    return fail(request, 403, 'Dit formulier kan alleen vanaf de site zelf worden verstuurd.');
  }

  const type = request.headers.get('content-type') || '';
  if (!type.includes('application/x-www-form-urlencoded') && !type.includes('multipart/form-data')) {
    return fail(request, 415, 'Onbekend formulierformaat.');
  }
  if (Number(request.headers.get('content-length') || 0) > 10000) {
    return fail(request, 413, 'De inzending is te groot.');
  }

  let form;
  try {
    form = await request.formData();
  } catch {
    return fail(request, 400, 'Het formulier kon niet worden gelezen.');
  }
  const field = (name) => {
    const v = form.get(name);
    return typeof v === 'string' ? v.trim() : '';
  };

  // Honeypot: bots vullen dit verborgen veld in. Doe alsof het gelukt is, sla niets op.
  if (field('vraag2') !== '') return success(request, null);

  const naam = field('naam').replace(/\s+/g, ' ');
  const avond = field('avond');
  const aantalRaw = field('aantal');
  const bron = bronVan(field('bron'));

  if (naam.length < 2 || naam.length > 100) return fail(request, 400, 'Vul je naam in (2 tot 100 tekens).');
  if (!Object.hasOwn(AVONDEN, avond)) return fail(request, 400, 'Kies een avond: 23 of 24 december.');

  let aantal = 1;
  if (aantalRaw !== '') {
    if (!/^\d{1,2}$/.test(aantalRaw)) return fail(request, 400, `Vul bij aantal personen een getal van 1 tot ${MAX_AANTAL} in.`);
    aantal = Number(aantalRaw);
    if (aantal < 1 || aantal > MAX_AANTAL) return fail(request, 400, `Vul bij aantal personen een getal van 1 tot ${MAX_AANTAL} in.`);
  }

  if (!env.DB) return fail(request, 500, 'De aanmelding kon niet worden opgeslagen. Probeer het later opnieuw.');

  const nu = new Date().toISOString();
  try {
    // Naam, avond, aantal en de bron (bv. "flyer"): geen e-mailadres of andere contactgegevens.
    // Vereist de kolom "bron" (migratie-2026-11-23-bezoeken.sql).
    await env.DB.prepare(
      'INSERT INTO aanmeldingen (naam, avond, aantal, bron, aangemaakt) VALUES (?1, ?2, ?3, ?4, ?5)'
    ).bind(naam, avond, aantal, bron, nu).run();
  } catch {
    return fail(request, 500, 'De aanmelding kon niet worden opgeslagen. Probeer het later opnieuw.');
  }

  return success(request, avond);
}

export function onRequest() {
  return new Response('Method Not Allowed', { status: 405, headers: { allow: 'POST' } });
}

// GET /api/lijst            -> alle aanmeldingen + overzicht van bezoeken en aanmeldingen per bron en per dag (JSON)
// DELETE /api/lijst?id=123  -> verwijder één aanmelding
// Beveiligd met het Pages secret LIST_TOKEN, meegestuurd als "Authorization: Bearer <token>".

const HEADERS = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' };

async function digest(text) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

async function authorized(request, env) {
  const secret = env.LIST_TOKEN;
  if (typeof secret !== 'string' || secret.length < 20) return false; // geen secret = dicht
  const header = request.headers.get('authorization') || '';
  if (!header.startsWith('Bearer ')) return false;
  const [a, b] = await Promise.all([digest(header.slice(7).trim()), digest(secret.trim())]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function datumAmsterdam(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

// Volgorde in het overzicht: flyer, direct, dan de rest op aantal bezoeken, overig als laatste.
function volgorde(a, b) {
  const plek = (x) => (x.bron === 'flyer' ? 0 : x.bron === 'direct' ? 1 : x.bron === 'overig' ? 3 : 2);
  return plek(a) - plek(b) || b.bezoeken - a.bezoeken || b.aanmeldingen - a.aanmeldingen || a.bron.localeCompare(b.bron);
}

// Telt bezoeken (dagteller) en aanmeldingen bij elkaar op per bron en per dag (datum in Nederland).
function overzicht(aanmeldingen, bezoeken) {
  const bronnen = new Map();
  const dagen = new Map();
  const bron = (naam) => {
    if (!bronnen.has(naam)) bronnen.set(naam, { bron: naam, bezoeken: 0, aanmeldingen: 0, personen: 0 });
    return bronnen.get(naam);
  };
  const dag = (datum) => {
    if (!dagen.has(datum)) dagen.set(datum, { datum, bezoeken: 0, flyer: 0, aanmeldingen: 0, personen: 0 });
    return dagen.get(datum);
  };
  let totaalBezoeken = 0;
  for (const r of bezoeken) {
    const n = Number(r.aantal) || 0;
    totaalBezoeken += n;
    bron(r.bron).bezoeken += n;
    const d = dag(r.datum);
    d.bezoeken += n;
    if (r.bron === 'flyer') d.flyer += n;
  }
  let personen = 0;
  for (const r of aanmeldingen) {
    const b = bron(r.bron || 'direct');
    b.aanmeldingen += 1;
    b.personen += r.aantal;
    personen += r.aantal;
    const datum = datumAmsterdam(r.aangemaakt);
    if (datum) {
      const d = dag(datum);
      d.aanmeldingen += 1;
      d.personen += r.aantal;
    }
  }
  return {
    bezoeken: totaalBezoeken,
    aanmeldingen: aanmeldingen.length,
    personen,
    bronnen: [...bronnen.values()].sort(volgorde),
    dagen: [...dagen.values()].sort((a, b) => b.datum.localeCompare(a.datum)),
  };
}

function json(body, status = 200) {
  return Response.json(body, { status, headers: HEADERS });
}

export async function onRequest({ request, env }) {
  if (!(await authorized(request, env))) return json({ ok: false, error: 'Geen toegang.' }, 401);
  if (!env.DB) return json({ ok: false, error: 'Database niet gekoppeld.' }, 500);

  if (request.method === 'GET') {
    const [aanmeldingen, bezoeken] = await env.DB.batch([
      env.DB.prepare('SELECT id, naam, avond, aantal, bron, aangemaakt FROM aanmeldingen ORDER BY avond, aangemaakt'),
      env.DB.prepare('SELECT datum, bron, aantal FROM bezoeken ORDER BY datum, bron'),
    ]);
    return json({ ok: true, aanmeldingen: aanmeldingen.results, overzicht: overzicht(aanmeldingen.results, bezoeken.results) });
  }

  if (request.method === 'DELETE') {
    const id = new URL(request.url).searchParams.get('id') || '';
    if (!/^\d{1,9}$/.test(id)) return json({ ok: false, error: 'Ongeldig id.' }, 400);
    const res = await env.DB.prepare('DELETE FROM aanmeldingen WHERE id = ?1').bind(Number(id)).run();
    return json({ ok: true, verwijderd: res.meta.changes });
  }

  return new Response('Method Not Allowed', { status: 405, headers: { ...HEADERS, allow: 'GET, DELETE' } });
}

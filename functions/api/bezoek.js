// POST /api/bezoek: anonieme dagteller. Telt één bezoek (een browsersessie met JavaScript op de hoofdpagina)
// per dag (Europe/Amsterdam) en per bron. Er wordt niets over de bezoeker opgeslagen: geen IP-adres,
// user-agent, referrer of cookie. Alleen: datum, bron, aantal.

const HEADERS = { 'cache-control': 'no-store' };
const MAX_BRONNEN_PER_DAG = 10; // daarboven valt een nieuwe bron onder "overig"
const MAX_BODY = 200;

function bronVan(waarde) {
  return /^[a-z0-9_-]{1,20}$/.test(waarde) ? waarde : 'direct';
}

// Datum in Nederland, als JJJJ-MM-DD.
function datumAmsterdam(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

function leeg(status) {
  return new Response(null, { status, headers: HEADERS });
}

export async function onRequestPost({ request, env }) {
  // Alleen vanaf de site zelf. Browsers sturen bij een POST een Origin-header en meestal Sec-Fetch-Site mee;
  // een verzoek zonder een van beide komt niet uit een browser op deze site.
  const origin = request.headers.get('origin');
  const site = request.headers.get('sec-fetch-site');
  if (origin && origin !== new URL(request.url).origin) return leeg(403);
  if (site && site !== 'same-origin') return leeg(403);
  if (!origin && !site) return leeg(403);

  if (Number(request.headers.get('content-length') || 0) > MAX_BODY) return leeg(413);
  let body;
  try {
    body = await request.text();
  } catch {
    return leeg(400);
  }
  if (body.length > MAX_BODY) return leeg(413);

  const bron = bronVan((new URLSearchParams(body).get('bron') || '').trim());
  if (!env.DB) return leeg(503);

  try {
    // Eén statement: een bron die vandaag al bestaat of vast is, telt onder zijn eigen naam; een nieuwe bron
    // alleen zolang er vandaag minder dan MAX_BRONNEN_PER_DAG andere bronnen zijn, anders onder "overig".
    // direct, flyer en overig tellen altijd onder hun eigen naam.
    await env.DB.prepare(
      `INSERT INTO bezoeken (datum, bron, aantal) VALUES (?1,
         CASE
           WHEN ?2 IN ('direct', 'flyer', 'overig') THEN ?2
           WHEN EXISTS (SELECT 1 FROM bezoeken WHERE datum = ?1 AND bron = ?2) THEN ?2
           WHEN (SELECT COUNT(*) FROM bezoeken WHERE datum = ?1 AND bron NOT IN ('direct', 'flyer', 'overig')) < ?3 THEN ?2
           ELSE 'overig'
         END, 1)
       ON CONFLICT (datum, bron) DO UPDATE SET aantal = aantal + 1`
    ).bind(datumAmsterdam(), bron, MAX_BRONNEN_PER_DAG).run();
  } catch {
    return leeg(500);
  }
  return leeg(204);
}

export function onRequest() {
  return new Response('Method Not Allowed', { status: 405, headers: { ...HEADERS, allow: 'POST' } });
}

// WTC Tielt — tussendienst (Cloudflare Worker) die de planning opslaat.
//
// Deze code draait bij Cloudflare, niet op de website. Ze bevat zelf geen geheimen.
// Nodige geheimen (Cloudflare: Settings > Variables and Secrets > Add, type "Secret"):
//   GITHUB_TOKEN  fine-grained token, enkel voor deze repository, met "Contents: Read and write"
//   BESTUUR       naam=wachtwoord per bestuurslid, gescheiden door ; (minstens 16 tekens per wachtwoord,
//                 zonder ; erin), bv.  Jan=eersteLangeWachtwoord;An=tweedeLangeWachtwoord
//
// De dienst kan enkel routes/planning.js aanpassen, en schrijft dat bestand zelf uit gecontroleerde gegevens.

const SITE = 'https://wtctielt.be';
const BESTAND = 'https://api.github.com/repos/pjserlet/wtctielt/contents/routes/planning.js';
const GROEPEN = ['A', 'B', 'B1', 'C'];

class Fout extends Error {
  constructor(status, tekst) { super(tekst); this.status = status; }
}

const hash = async (t) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));

async function meldAan(env, naam, wachtwoord) {
  if (typeof naam !== 'string' || typeof wachtwoord !== 'string' || wachtwoord.length > 200) throw new Fout(401, 'Naam of wachtwoord klopt niet.');
  const invoer = await hash(wachtwoord);
  let wie = null;
  for (const deel of String(env.BESTUUR || '').split(';')) {
    const i = deel.indexOf('=');
    const n = deel.slice(0, i).trim(), w = deel.slice(i + 1).trim();
    if (i < 1 || w.length < 16) continue;
    const juist = await hash(w);
    let verschil = 0;
    for (let k = 0; k < juist.length; k++) verschil |= juist[k] ^ invoer[k];
    if (verschil === 0 && n.toLowerCase() === naam.trim().toLowerCase()) wie = n;
  }
  if (!wie) throw new Fout(401, 'Naam of wachtwoord klopt niet.');
  return wie;
}

function controleer(ritdagen, planning) {
  const slecht = (t) => { throw new Fout(400, t); };
  const isDatum = (d) => typeof d === 'string' && /^20\d\d-\d\d-\d\d$/.test(d) &&
    !isNaN(Date.parse(d + 'T00:00:00Z')) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
  if (!Array.isArray(ritdagen) || ritdagen.length > 150 || !ritdagen.every(isDatum)) slecht('Ongeldige ritdagen.');
  if (!Array.isArray(planning) || planning.length > 600) slecht('Ongeldige planning.');
  const dagen = [...new Set(ritdagen)].sort();
  const gezien = new Set();
  const regels = planning.map((p) => {
    if (!p || !dagen.includes(p.datum) || !GROEPEN.includes(p.groep)) slecht('Ongeldige ritdag of groep.');
    const sleutel = p.datum + p.groep;
    if (gezien.has(sleutel)) slecht('Een groep staat twee keer op dezelfde dag.');
    gezien.add(sleutel);
    if (typeof p.route !== 'string' || p.route.length > 150 || !/^[^\/\\<>\x00-\x1f\u2028\u2029]+\.gpx$/i.test(p.route)) slecht('Ongeldige route.');
    const wie = p.ritverantwoordelijke === undefined ? '' : p.ritverantwoordelijke;
    if (typeof wie !== 'string' || wie.length > 80 || /[<>\x00-\x1f\u2028\u2029]/.test(wie)) slecht('Ongeldige naam bij ritverantwoordelijke.');
    const r = { datum: p.datum, groep: p.groep, route: p.route };
    if (wie.trim()) r.ritverantwoordelijke = wie.trim();
    return r;
  });
  regels.sort((a, b) => a.datum.localeCompare(b.datum) || GROEPEN.indexOf(a.groep) - GROEPEN.indexOf(b.groep));
  return { ritdagen: dagen, planning: regels };
}

// Zelfde opmaak als in planner.js: elke regel is geldige JSON, zodat lees() ze kan inlezen
function schrijf({ ritdagen, planning }) {
  const lijst = (x) => '[\n' + x.map((r) => '  ' + JSON.stringify(r)).join(',\n') + '\n];\n';
  return '// WTC Tielt — planning: welke route rijdt welke groep op welke ritdag?\n' +
    '// Dit bestand maak je met de planner: https://wtctielt.be/ritten-planner.html\n' +
    '// "route" is de bestandsnaam van een route uit routes/routes.js.\n\n' +
    'window.WTC_RITDAGEN = ' + lijst(ritdagen) + '\nwindow.WTC_PLANNING = ' + lijst(planning);
}

function lees(tekst) {
  try {
    const deel = (naam) => JSON.parse(tekst.match(new RegExp('window\\.' + naam + ' = (\\[[\\s\\S]*?\\n\\]);'))[1]);
    return { ritdagen: deel('WTC_RITDAGEN'), planning: deel('WTC_PLANNING') };
  } catch (e) {
    throw new Fout(500, 'Het planningbestand op GitHub heeft een onverwachte vorm.');
  }
}

async function github(env, opties = {}) {
  const res = await fetch(BESTAND + (opties.method ? '' : '?ref=main'), {
    ...opties,
    headers: {
      Authorization: 'Bearer ' + env.GITHUB_TOKEN,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'wtctielt-planner'
    }
  });
  if (res.status === 409 || res.status === 422) throw new Fout(409, 'Iemand anders heeft de planning intussen aangepast. Laad de pagina opnieuw en doe je wijziging nog eens.');
  if (res.status === 401 || res.status === 403) throw new Fout(502, 'GitHub weigert de toegang. Misschien is de sleutel vervallen: verwittig de websitebeheerder.');
  if (!res.ok) throw new Fout(502, 'GitHub antwoordt niet zoals verwacht. Probeer het later opnieuw.');
  return res.json();
}

const vanBase64 = (b) => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, '')), (c) => c.charCodeAt(0)));
const naarBase64 = (t) => btoa(Array.from(new TextEncoder().encode(t), (c) => String.fromCharCode(c)).join(''));

async function verwerk(request, env) {
  if (request.method !== 'POST') throw new Fout(405, 'Niet toegelaten.');
  if (request.headers.get('Origin') !== SITE) throw new Fout(403, 'Niet toegelaten.');
  if (!env.GITHUB_TOKEN || !env.BESTUUR) throw new Fout(500, 'De tussendienst is nog niet volledig ingesteld.');
  const tekst = await request.text();
  if (tekst.length > 200000) throw new Fout(413, 'De planning is te groot.');
  let v;
  try { v = JSON.parse(tekst); } catch (e) { throw new Fout(400, 'Ongeldige aanvraag.'); }
  if (!v || typeof v !== 'object') throw new Fout(400, 'Ongeldige aanvraag.');
  const wie = await meldAan(env, v.naam, v.wachtwoord);

  if (v.actie === 'laden') {
    const f = await github(env);
    return { wie, versie: f.sha, ...lees(vanBase64(f.content)) };
  }
  if (v.actie === 'opslaan') {
    if (typeof v.versie !== 'string' || !/^[0-9a-f]{40,64}$/.test(v.versie)) throw new Fout(400, 'Ongeldige versie.');
    const inhoud = schrijf(controleer(v.ritdagen, v.planning));
    const f = await github(env, {
      method: 'PUT',
      body: JSON.stringify({ message: 'Planning aangepast door ' + wie, content: naarBase64(inhoud), sha: v.versie, branch: 'main' })
    });
    return { versie: f.content.sha };
  }
  throw new Fout(400, 'Ongeldige aanvraag.');
}

export default {
  async fetch(request, env) {
    const headers = {
      'Access-Control-Allow-Origin': SITE,
      'Access-Control-Allow-Methods': 'POST',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Cache-Control': 'no-store',
      Vary: 'Origin'
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    try {
      return Response.json(await verwerk(request, env), { headers });
    } catch (e) {
      const bekend = e instanceof Fout;
      return Response.json({ fout: bekend ? e.message : 'Er ging iets mis. Probeer het later opnieuw.' }, { status: bekend ? e.status : 500, headers });
    }
  }
};

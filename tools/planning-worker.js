// WTC Tielt — tussendienst (Cloudflare Worker) die de planning opslaat en routes toevoegt.
//
// Deze code draait bij Cloudflare, niet op de website. Ze bevat zelf geen geheimen.
// Nodige geheimen (Cloudflare: Settings > Variables and Secrets > Add, type "Secret"):
//   GITHUB_TOKEN  fine-grained token, enkel voor deze repository, met "Contents: Read and write"
//   BESTUUR       naam=wachtwoord per bestuurslid, gescheiden door ; (minstens 16 tekens per wachtwoord,
//                 zonder ; erin), bv.  Jan=eersteLangeWachtwoord;An=tweedeLangeWachtwoord
//
// De dienst kan enkel routes/planning.js aanpassen, en nieuwe GPX-bestanden toevoegen aan routes/ met een
// regel in routes/routes.js. Alles wat binnenkomt, wordt eerst gecontroleerd.

const SITE = 'https://wtctielt.be';
const REPO = 'https://api.github.com/repos/pjserlet/wtctielt';
const PLANNING = '/contents/routes/planning.js';
const ROUTES = 'routes/routes.js';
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

async function github(env, pad, opties = {}) {
  const res = await fetch(REPO + pad, {
    ...opties,
    headers: {
      Authorization: 'Bearer ' + env.GITHUB_TOKEN,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'wtctielt-planner'
    }
  });
  if (res.status === 409 || res.status === 422) throw new Fout(409, 'Iemand anders heeft intussen iets aangepast. Laad de pagina opnieuw en doe je wijziging nog eens.');
  if (res.status === 401 || res.status === 403) throw new Fout(502, 'GitHub weigert de toegang. Misschien is de sleutel vervallen: verwittig de websitebeheerder.');
  if (!res.ok) throw new Fout(502, 'GitHub antwoordt niet zoals verwacht. Probeer het later opnieuw.');
  return res.json();
}

const vanBase64 = (b) => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, '')), (c) => c.charCodeAt(0)));
const naarBase64 = (t) => btoa(Array.from(new TextEncoder().encode(t), (c) => String.fromCharCode(c)).join(''));

const GPX_KOP = '<?xml version="1.0" encoding="UTF-8"?>\n<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="WTC Tielt">\n';
const GPX_VOET = '\n</trkseg></trk>\n</gpx>\n';
const PLAATS = 'lat="-?\\d{1,2}\\.\\d{5}" lon="-?\\d{1,3}\\.\\d{5}"';
const WPT = new RegExp('^<wpt ' + PLAATS + '><name>(?:[^<>&\\x00-\\x1f]|&amp;|&lt;|&gt;){1,400}</name></wpt>$');
const TRKPT = new RegExp('^<trkpt ' + PLAATS + '>(?:<ele>-?\\d{1,4}\\.\\d</ele>)?</trkpt>$');

// Aanvaardt enkel de opgeschoonde vorm die upload.js maakt
function controleerGpx(gpx) {
  const slecht = () => { throw new Fout(400, 'Ongeldig GPX-bestand.'); };
  if (typeof gpx !== 'string' || gpx.length > 550000 || !gpx.startsWith(GPX_KOP) || !gpx.endsWith(GPX_VOET)) slecht();
  const regels = gpx.slice(GPX_KOP.length, -GPX_VOET.length).split('\n');
  const start = regels.indexOf('<trk><trkseg>');
  if (start < 0 || start > 100 || regels.length - start < 3 || regels.length - start > 5001) slecht();
  for (let i = 0; i < regels.length; i++) {
    if (i !== start && !(i < start ? WPT : TRKPT).test(regels[i])) slecht();
  }
}

async function voegRouteToe(env, wie, r, gpx) {
  const tekst = (t, wat) => {
    if (typeof t !== 'string' || !t.trim() || t.length > 80 || /[<>\x00-\x1f\u2028\u2029]/.test(t)) throw new Fout(400, 'Vul een geldige ' + wat + ' in.');
    return t.trim();
  };
  if (!r || typeof r !== 'object') throw new Fout(400, 'Ongeldige aanvraag.');
  const naam = tekst(r.naam, 'naam van de rit'), auteur = tekst(r.auteur, 'auteur');
  if (!Number.isInteger(r.km) || r.km < 1 || r.km > 500) throw new Fout(400, 'Ongeldige afstand.');
  if (r.hm !== null && (!Number.isInteger(r.hm) || r.hm < 0 || r.hm > 9999)) throw new Fout(400, 'Ongeldige hoogtemeters.');
  controleerGpx(gpx);

  // Bestand en lijst gaan samen in één commit: ofwel lukt alles, ofwel verandert er niets
  const hoofd = (await github(env, '/git/ref/heads/main')).object.sha;
  const inhoud = vanBase64((await github(env, '/contents/' + ROUTES + '?ref=' + hoofd)).content);
  const deel = inhoud.match(/window\.WTC_BIBLIOTHEEK = (\[[\s\S]*?\n\]);/);
  let lijst;
  try { lijst = JSON.parse(deel[1]); } catch (e) { throw new Fout(500, 'De lijst met routes op GitHub heeft een onverwachte vorm.'); }
  const klein = (t) => String(t).toLowerCase();
  if (lijst.some((x) => klein(x.naam) === klein(naam))) throw new Fout(409, 'Er bestaat al een route met deze naam. Kies een andere naam.');
  const basis = naam.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'route';
  let bestand = basis + '.gpx';
  for (let i = 2; lijst.some((x) => klein(x.bestand) === bestand); i++) bestand = basis + '-' + i + '.gpx';

  const nieuw = { naam, bestand, auteur, afstand: r.km + ' km' };
  if (r.hm !== null) nieuw.hoogtemeters = r.hm + ' hm';
  lijst.push(nieuw);
  const blok = 'window.WTC_BIBLIOTHEEK = [\n' + lijst.map((x) => '  ' + JSON.stringify(x)).join(',\n') + '\n];';
  const nieuweInhoud = inhoud.slice(0, deel.index) + blok + inhoud.slice(deel.index + deel[0].length);

  const post = (pad, body, method = 'POST') => github(env, pad, { method, body: JSON.stringify(body) });
  const boom = (await github(env, '/git/commits/' + hoofd)).tree.sha;
  const nieuweBoom = await post('/git/trees', {
    base_tree: boom,
    tree: [
      { path: 'routes/' + bestand, mode: '100644', type: 'blob', content: gpx },
      { path: ROUTES, mode: '100644', type: 'blob', content: nieuweInhoud }
    ]
  });
  const commit = await post('/git/commits', { message: 'Route toegevoegd door ' + wie + ': ' + naam, tree: nieuweBoom.sha, parents: [hoofd] });
  await post('/git/refs/heads/main', { sha: commit.sha, force: false }, 'PATCH');
  return { bestand };
}

async function verwerk(request, env) {
  if (request.method !== 'POST') throw new Fout(405, 'Niet toegelaten.');
  if (request.headers.get('Origin') !== SITE) throw new Fout(403, 'Niet toegelaten.');
  if (!env.GITHUB_TOKEN || !env.BESTUUR) throw new Fout(500, 'De tussendienst is nog niet volledig ingesteld.');
  const tekst = await request.text();
  if (tekst.length > 600000) throw new Fout(413, 'De gegevens zijn te groot.');
  let v;
  try { v = JSON.parse(tekst); } catch (e) { throw new Fout(400, 'Ongeldige aanvraag.'); }
  if (!v || typeof v !== 'object') throw new Fout(400, 'Ongeldige aanvraag.');
  const wie = await meldAan(env, v.naam, v.wachtwoord);

  if (v.actie === 'laden') {
    const f = await github(env, PLANNING + '?ref=main');
    return { wie, versie: f.sha, ...lees(vanBase64(f.content)) };
  }
  if (v.actie === 'opslaan') {
    if (typeof v.versie !== 'string' || !/^[0-9a-f]{40,64}$/.test(v.versie)) throw new Fout(400, 'Ongeldige versie.');
    const inhoud = schrijf(controleer(v.ritdagen, v.planning));
    const f = await github(env, PLANNING, {
      method: 'PUT',
      body: JSON.stringify({ message: 'Planning aangepast door ' + wie, content: naarBase64(inhoud), sha: v.versie, branch: 'main' })
    });
    return { versie: f.content.sha };
  }
  if (v.actie === 'route-toevoegen') return voegRouteToe(env, wie, v.route, v.gpx);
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

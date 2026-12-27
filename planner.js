// WTC Tielt — ritten planner: kies per ritdag en groep een route uit de bibliotheek.
// De planner bewaart zelf niets. Hij maakt de inhoud van routes/planning.js, die je op GitHub plakt.
(function () {
  var dagenEl = document.getElementById('plan-days');
  if (!dagenEl) return;
  var GROEPEN = [['A', '80–100 km'], ['B', '80–85 km'], ['B1', '65–75 km'], ['C', '50–55 km']];
  var MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
  var DAGEN = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
  var km = function (r) { return parseFloat(String(r.afstand || '').replace(',', '.')) || 0; };
  var routes = (window.WTC_BIBLIOTHEEK || []).slice().sort(function (a, b) { return km(a) - km(b) || a.naam.localeCompare(b.naam, 'nl'); });
  var uitvoer = document.getElementById('plan-output');
  var status = document.getElementById('plan-status');
  var datum = document.getElementById('plan-date');
  var gewijzigd = false;

  // plan[datum][groep] = { route, wie }
  var plan = {};
  var nieuweDag = function (iso) {
    plan[iso] = {};
    GROEPEN.forEach(function (g) { plan[iso][g[0]] = { route: '', wie: '' }; });
  };
  (window.WTC_RITDAGEN || []).forEach(nieuweDag);
  (window.WTC_PLANNING || []).forEach(function (p) {
    if (!plan[p.datum]) nieuweDag(p.datum);
    p.groep.split(' & ').forEach(function (g) {
      if (plan[p.datum][g]) plan[p.datum][g] = { route: p.route, wie: p.ritverantwoordelijke || '' };
    });
  });

  var el = function (tag, className, text) {
    var n = document.createElement(tag);
    if (className) n.className = className;
    if (text) n.textContent = text;
    return n;
  };
  var titel = function (iso) {
    var p = iso.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]), dag = DAGEN[d.getDay()];
    return dag.charAt(0).toUpperCase() + dag.slice(1) + ' ' + d.getDate() + ' ' + MAANDEN[d.getMonth()] + ' ' + d.getFullYear();
  };

  var schrijf = function () {
    var dagen = Object.keys(plan).sort(), regels = [];
    dagen.forEach(function (iso) {
      GROEPEN.forEach(function (g) {
        var k = plan[iso][g[0]];
        if (!k.route) return;
        regels.push('  { datum: ' + JSON.stringify(iso) + ', groep: ' + JSON.stringify(g[0]) + ', route: ' + JSON.stringify(k.route) +
          (k.wie.trim() ? ', ritverantwoordelijke: ' + JSON.stringify(k.wie.trim()) : '') + ' }');
      });
    });
    uitvoer.value = '// WTC Tielt — planning: welke route rijdt welke groep op welke ritdag?\n' +
      '// Dit bestand maak je met de planner: https://wtctielt.be/ritten-planner.html\n' +
      '// "route" is de bestandsnaam van een route uit routes/routes.js.\n\n' +
      'window.WTC_RITDAGEN = [\n' + dagen.map(function (d) { return '  ' + JSON.stringify(d); }).join(',\n') + '\n];\n\n' +
      'window.WTC_PLANNING = [\n' + regels.join(',\n') + '\n];\n';
  };
  var veranderd = function () { gewijzigd = true; status.textContent = ''; schrijf(); };

  var teken = function () {
    dagenEl.textContent = '';
    Object.keys(plan).sort().forEach(function (iso) {
      var kaart = el('section', 'card plan-day');
      var kop = el('div', 'plan-day-head');
      kop.appendChild(el('h3', '', titel(iso)));
      var weg = el('button', 'btn btn-outline btn-sm', 'Verwijder dag');
      weg.type = 'button';
      weg.setAttribute('aria-label', 'Verwijder ' + titel(iso));
      weg.addEventListener('click', function () { delete plan[iso]; veranderd(); teken(); });
      kop.appendChild(weg);
      kaart.appendChild(kop);

      GROEPEN.forEach(function (g) {
        var keuze = plan[iso][g[0]];
        var rij = el('div', 'plan-row');
        var naam = el('div', 'plan-group', 'Groep ' + g[0]);
        naam.appendChild(el('span', 'muted', g[1]));
        rij.appendChild(naam);

        var veld = el('div', 'field');
        var sel = el('select');
        sel.setAttribute('aria-label', 'Route voor groep ' + g[0] + ', ' + titel(iso));
        sel.appendChild(new Option('Route volgt nog', ''));
        routes.forEach(function (r) {
          sel.appendChild(new Option([r.naam, r.afstand, r.hoogtemeters].filter(Boolean).join(' · '), r.bestand));
        });
        if (keuze.route && !routes.some(function (r) { return r.bestand === keuze.route; })) {
          sel.appendChild(new Option('Niet in bibliotheek: ' + keuze.route, keuze.route));
        }
        sel.value = keuze.route;
        sel.addEventListener('change', function () { keuze.route = sel.value; veranderd(); });
        veld.appendChild(sel);
        rij.appendChild(veld);

        var veld2 = el('div', 'field');
        var wie = el('input');
        wie.type = 'text';
        wie.placeholder = 'Ritverantwoordelijke';
        wie.setAttribute('aria-label', 'Ritverantwoordelijke groep ' + g[0] + ', ' + titel(iso));
        wie.value = keuze.wie;
        wie.addEventListener('input', function () { keuze.wie = wie.value; veranderd(); });
        veld2.appendChild(wie);
        rij.appendChild(veld2);
        kaart.appendChild(rij);
      });
      dagenEl.appendChild(kaart);
    });
  };

  document.getElementById('plan-add').addEventListener('submit', function (e) {
    e.preventDefault();
    var iso = datum.value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
    if (plan[iso]) { status.textContent = titel(iso) + ' staat al in de planning.'; return; }
    nieuweDag(iso);
    veranderd();
    teken();
    datum.value = '';
    status.textContent = titel(iso) + ' toegevoegd.';
  });

  document.getElementById('plan-copy').addEventListener('click', function () {
    var klaar = function () { gewijzigd = false; status.textContent = 'Gekopieerd. Open nu GitHub en vervang daar de volledige inhoud.'; };
    var zelf = function () {
      uitvoer.closest('details').open = true;
      uitvoer.focus();
      uitvoer.select();
      status.textContent = 'Kopiëren lukte niet vanzelf. De tekst is geselecteerd: kopieer ze zelf.';
    };
    if (navigator.clipboard) navigator.clipboard.writeText(uitvoer.value).then(klaar, zelf); else zelf();
  });

  window.addEventListener('beforeunload', function (e) { if (gewijzigd) { e.preventDefault(); e.returnValue = ''; } });

  teken();
  schrijf();
})();

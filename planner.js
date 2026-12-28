// WTC Tielt — ritten planner: kies per ritdag en groep een route uit de bibliotheek.
//
// Bestuursleden melden zich aan en slaan rechtstreeks op via de tussendienst (tussendienst.js).
// Is die uitgeschakeld, dan kopieer je de planning zelf naar GitHub.

// Keuzelijst bij "Ritverantwoordelijke": de bestuursleden. Wijzigt het bestuur, pas dan ook about.html aan.
var BESTUURSLEDEN = [
  'Arne Chevrolet',
  'Frederik Heinderson',
  'Jakob Verkest',
  'Kristof Blancke',
  'Mario Boldens',
  'Pieter-Jan Serlet'
];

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
  var laadPlan = function (ritdagen, planning) {
    plan = {};
    ritdagen.forEach(nieuweDag);
    planning.forEach(function (p) {
      if (!plan[p.datum]) nieuweDag(p.datum);
      if (plan[p.datum][p.groep]) plan[p.datum][p.groep] = { route: p.route, wie: p.ritverantwoordelijke || '' };
    });
  };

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

  // Vertrekuur volgens het schema op rides.html (wijzigt dat, pas het dan ook hier aan).
  // Buiten het schema: leeg, en dan staat er geen uur in het bericht.
  var vertrekuur = function (iso) {
    var p = iso.split('-'), dag = new Date(+p[0], +p[1] - 1, +p[2]).getDay(), md = p[1] + '-' + p[2];
    if (dag === 0 && md >= '03-01' && md <= '03-31') return '9u00';
    if (dag === 0 && md >= '04-01' && md <= '10-15') return '8u30';
    if (dag === 4 && md >= '04-01' && md <= '09-30') return '19u00';
    return '';
  };
  // Donderdag rijden enkel A en B. Een andere groep blijft zichtbaar als er al iets voor ingevuld is.
  var groepenOp = function (iso) {
    var p = iso.split('-'), donderdag = new Date(+p[0], +p[1] - 1, +p[2]).getDay() === 4;
    return GROEPEN.filter(function (g) {
      var k = plan[iso][g[0]];
      return !donderdag || g[0] === 'A' || g[0] === 'B' || k.route || k.wie;
    });
  };
  // Bericht voor WhatsApp (*tekst* is daar vet)
  var bericht = function (iso) {
    var uur = vertrekuur(iso);
    var regels = ['*Ritten ' + titel(iso).toLowerCase() + '*', ''];
    GROEPEN.forEach(function (g) {
      var k = plan[iso][g[0]];
      var r = routes.filter(function (x) { return x.bestand === k.route; })[0];
      if (!r) return;
      var wie = k.wie.trim();
      regels.push('*' + g[0] + ':* ' + [r.naam, r.afstand].filter(Boolean).join(', ') + (wie && wie !== 'Nog te bepalen' ? ' (' + wie + ')' : ''));
    });
    regels.push('', 'Vertrek' + (uur ? ' om ' + uur : '') + ' aan Café De Kiste', 'Kaarten en GPX: https://wtctielt.be/rides.html#routes');
    return regels.join('\n');
  };

  var gegevens = function () {
    var dagen = Object.keys(plan).sort(), regels = [];
    dagen.forEach(function (iso) {
      GROEPEN.forEach(function (g) {
        var k = plan[iso][g[0]];
        if (!k.route) return;
        var r = { datum: iso, groep: g[0], route: k.route };
        if (k.wie.trim()) r.ritverantwoordelijke = k.wie.trim();
        regels.push(r);
      });
    });
    return { ritdagen: dagen, planning: regels };
  };
  var schrijf = function () {
    var g = gegevens();
    var lijst = function (x) { return '[\n' + x.map(function (r) { return '  ' + JSON.stringify(r); }).join(',\n') + '\n];\n'; };
    uitvoer.value = '// WTC Tielt — planning: welke route rijdt welke groep op welke ritdag?\n' +
      '// Dit bestand maak je met de planner: https://wtctielt.be/ritten-planner.html\n' +
      '// "route" is de bestandsnaam van een route uit routes/routes.js.\n\n' +
      'window.WTC_RITDAGEN = ' + lijst(g.ritdagen) + '\nwindow.WTC_PLANNING = ' + lijst(g.planning);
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

      groepenOp(iso).forEach(function (g) {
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
        var wie = el('select');
        wie.appendChild(new Option('Kies ritverantwoordelijke', ''));
        var namen = BESTUURSLEDEN.concat('Nog te bepalen');
        // Een eerder bewaarde naam die niet (meer) in de lijst staat, blijft behouden
        if (keuze.wie && namen.indexOf(keuze.wie) === -1) namen.push(keuze.wie);
        namen.forEach(function (n) { wie.appendChild(new Option(n, n)); });
        wie.setAttribute('aria-label', 'Ritverantwoordelijke groep ' + g[0] + ', ' + titel(iso));
        wie.value = keuze.wie;
        wie.addEventListener('change', function () { keuze.wie = wie.value; veranderd(); });
        veld2.appendChild(wie);
        rij.appendChild(veld2);
        kaart.appendChild(rij);
      });

      var deel = el('div', 'plan-share');
      var wa = el('a', 'btn btn-outline btn-sm', 'Deel via WhatsApp');
      wa.href = 'https://wa.me/';
      wa.target = '_blank';
      wa.rel = 'noopener';
      wa.setAttribute('aria-label', 'Deel ' + titel(iso) + ' via WhatsApp');
      var melding = el('p', 'muted');
      melding.setAttribute('role', 'status');
      wa.addEventListener('click', function (e) {
        var heeftRoute = GROEPEN.some(function (g) { return routes.some(function (r) { return r.bestand === plan[iso][g[0]].route; }); });
        melding.textContent = !heeftRoute ? 'Kies eerst minstens één route.' : gewijzigd ? 'Sla eerst je wijzigingen op, zodat het bericht klopt met de site.' : '';
        if (melding.textContent) { e.preventDefault(); return; }
        wa.href = 'https://wa.me/?text=' + encodeURIComponent(bericht(iso));
      });
      deel.appendChild(wa);
      deel.appendChild(melding);
      kaart.appendChild(deel);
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

  // Maand toevoegen: alle ritdagen van het schema (zie vertrekuur), vanaf vandaag
  var maandKeuze = document.getElementById('plan-month');
  var twee = function (n) { return ('0' + n).slice(-2); };
  var nu = new Date();
  var vandaag = nu.getFullYear() + '-' + twee(nu.getMonth() + 1) + '-' + twee(nu.getDate());
  var schemaDagen = function (periode) {
    var lijst = [];
    for (var i = 1; i <= new Date(+periode.slice(0, 4), +periode.slice(5), 0).getDate(); i++) {
      var iso = periode + '-' + twee(i);
      if (iso >= vandaag && vertrekuur(iso)) lijst.push(iso);
    }
    return lijst;
  };
  var nieuweDagen = function (periode) { return schemaDagen(periode).filter(function (iso) { return !plan[iso]; }); };
  var periodes = [];
  for (var m = 0; m < 12; m++) {
    var d = new Date(nu.getFullYear(), nu.getMonth() + m, 1);
    var periode = d.getFullYear() + '-' + twee(d.getMonth() + 1);
    if (schemaDagen(periode).length) {
      periodes.push(periode);
      maandKeuze.appendChild(new Option(MAANDEN[d.getMonth()] + ' ' + d.getFullYear(), periode));
    }
  }
  // Stel de eerste maand voor waarin nog geen enkele ritdag staat
  var stelMaandVoor = function () {
    var leeg = periodes.filter(function (x) { return !Object.keys(plan).some(function (iso) { return iso.slice(0, 7) === x; }); })[0];
    if (leeg) maandKeuze.value = leeg;
  };
  document.getElementById('plan-add-month').addEventListener('submit', function (e) {
    e.preventDefault();
    var naam = maandKeuze.options[maandKeuze.selectedIndex].text, erbij = nieuweDagen(maandKeuze.value);
    if (!erbij.length) { status.textContent = 'Alle ritdagen van ' + naam + ' staan al in de planning.'; return; }
    erbij.forEach(nieuweDag);
    veranderd();
    teken();
    stelMaandVoor();
    status.textContent = (erbij.length === 1 ? '1 ritdag' : erbij.length + ' ritdagen') + ' toegevoegd voor ' + naam + '. Kies nu de routes en sla daarna op.';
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

  var editor = document.getElementById('plan-editor');
  var toonEditor = function (metOpslaan) {
    teken();
    stelMaandVoor();
    schrijf();
    document.getElementById('plan-direct').hidden = !metOpslaan;
    document.getElementById('plan-manual').hidden = metOpslaan;
    editor.hidden = false;
  };

  if (!window.WTC_DIENST || !WTC_DIENST.url) {
    laadPlan(window.WTC_RITDAGEN || [], window.WTC_PLANNING || []);
    toonEditor(false);
    return;
  }

  // Rechtstreeks opslaan via de tussendienst
  var login = document.getElementById('plan-login');
  var loginStatus = document.getElementById('plan-login-status');
  var bewaar = document.getElementById('plan-save');
  var sessie = null; // naam, wachtwoord en versie: enkel in het geheugen van deze pagina
  login.hidden = false;
  login.addEventListener('submit', function (e) {
    e.preventDefault();
    var knop = login.querySelector('button');
    var naam = document.getElementById('plan-name').value, wachtwoord = document.getElementById('plan-password').value;
    knop.disabled = true;
    loginStatus.textContent = 'Bezig met aanmelden...';
    WTC_DIENST.vraag({ actie: 'laden', naam: naam, wachtwoord: wachtwoord }).then(function (data) {
      sessie = { naam: naam, wachtwoord: wachtwoord, versie: data.versie };
      laadPlan(data.ritdagen, data.planning);
      login.hidden = true;
      toonEditor(true);
      status.textContent = 'Aangemeld als ' + data.wie + '.';
    }).catch(function (err) { loginStatus.textContent = err.message; }).then(function () { knop.disabled = false; });
  });
  bewaar.addEventListener('click', function () {
    var g = gegevens(), voor = JSON.stringify(g);
    bewaar.disabled = true;
    status.textContent = 'Bezig met opslaan...';
    WTC_DIENST.vraag({ actie: 'opslaan', naam: sessie.naam, wachtwoord: sessie.wachtwoord, versie: sessie.versie, ritdagen: g.ritdagen, planning: g.planning }).then(function (data) {
      sessie.versie = data.versie;
      // Wat tijdens het opslaan nog veranderde, is nog niet bewaard
      gewijzigd = JSON.stringify(gegevens()) !== voor;
      status.textContent = 'Opgeslagen. Na een tiental minuten zien bezoekers de nieuwe planning.' + (gewijzigd ? ' Je laatste wijziging is nog niet bewaard.' : '');
    }).catch(function (err) { status.textContent = 'Niet opgeslagen. ' + err.message; }).then(function () { bewaar.disabled = false; });
  });
})();

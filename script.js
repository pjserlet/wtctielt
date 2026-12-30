// WTC Tielt — minimal interactivity
(function () {
  // Mobile nav toggle
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('primary-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Sluit menu' : 'Open menu');
    });

    // Close on link click (mobile)
    nav.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () {
        if (nav.classList.contains('is-open')) {
          nav.classList.remove('is-open');
          toggle.setAttribute('aria-expanded', 'false');
        }
      });
    });
  }

  // Routes (pagina Ritten): routes/planning.js kiest per groep een route uit routes/routes.js
  // en de Ritten Bibliotheek (alle routes samen, elke route één keer)
  var routesList = document.getElementById('routes-list');
  var library = document.getElementById('route-library');
  if (routesList || library) {
    var routeGroups = ['A', 'B', 'B1', 'C'];
    // Een route voor "A & B" staat zowel bij Groep A als bij Groep B
    var hoortBij = function (r, g) { return r.groep === g || (r.groep === 'A & B' && (g === 'A' || g === 'B')); };
    var bibliotheek = (window.WTC_BIBLIOTHEEK || []).filter(function (r) { return r && r.naam && r.bestand; });
    var routes = [];
    (window.WTC_PLANNING || []).forEach(function (p) {
      var r = p && bibliotheek.filter(function (x) { return x.bestand === p.route; })[0];
      if (!r) return;
      routes.push({
        datum: p.datum, groep: p.groep, ritverantwoordelijke: p.ritverantwoordelijke,
        naam: r.naam, bestand: r.bestand, afstand: r.afstand, hoogtemeters: r.hoogtemeters, omschrijving: r.omschrijving
      });
    });

    // Kleine kaart van het GPX-bestand (Leaflet + OpenStreetMap)
    var routeMap = function (mapEl, url) {
      if (!window.L || !window.fetch || !window.DOMParser) return;
      fetch(url)
        .then(function (res) { if (!res.ok) throw new Error(res.status); return res.text(); })
        .then(function (text) {
          var xml = new DOMParser().parseFromString(text, 'application/xml');
          var nodes = xml.getElementsByTagName('trkpt');
          if (!nodes.length) nodes = xml.getElementsByTagName('rtept');
          var points = [];
          for (var i = 0; i < nodes.length; i++) {
            var lat = parseFloat(nodes[i].getAttribute('lat'));
            var lon = parseFloat(nodes[i].getAttribute('lon'));
            if (!isNaN(lat) && !isNaN(lon)) points.push([lat, lon]);
          }
          if (points.length < 2) return;

          mapEl.hidden = false;
          var map = L.map(mapEl, { scrollWheelZoom: false, zoomControl: false, zoomSnap: 0.25 });
          L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 18,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          }).addTo(map);
          var line = L.polyline(points, { color: '#0057ff', weight: 3 }).addTo(map);
          L.circleMarker(points[0], { radius: 5, color: '#fff', weight: 2, fillColor: '#0057ff', fillOpacity: 1 }).addTo(map);
          map.fitBounds(line.getBounds(), { paddingTopLeft: [12, 12], paddingBottomRight: [12, 26] });
        })
        .catch(function () { mapEl.hidden = true; });
    };

    // inBibliotheek: geen ritverantwoordelijke (hoort bij een ritdag) en kaart pas laden als ze in beeld komt
    var routeCard = function (r, inBibliotheek) {
      var card = document.createElement('article');
      card.className = 'card route-card';

      var mapEl = document.createElement('div');
      mapEl.className = 'route-map';
      mapEl.hidden = true;
      card.appendChild(mapEl);
      var laadKaart = function () { routeMap(mapEl, 'routes/' + encodeURIComponent(r.bestand)); };
      if (inBibliotheek && window.IntersectionObserver) {
        var kijker = new IntersectionObserver(function (entries) {
          if (!entries.some(function (e) { return e.isIntersecting; })) return;
          kijker.disconnect();
          laadKaart();
        }, { rootMargin: '300px' });
        kijker.observe(card);
      } else {
        laadKaart();
      }

      var title = document.createElement('h3');
      title.textContent = r.naam;
      card.appendChild(title);

      var meta = [r.afstand, r.hoogtemeters].filter(Boolean).join(' · ');
      if (meta) {
        var metaEl = document.createElement('p');
        metaEl.className = 'muted';
        metaEl.textContent = meta;
        card.appendChild(metaEl);
      }

      if (r.ritverantwoordelijke && !inBibliotheek) {
        var lead = document.createElement('p');
        lead.className = 'route-lead';
        lead.textContent = r.ritverantwoordelijke;
        lead.title = 'Ritverantwoordelijke';
        card.appendChild(lead);
      }

      if (r.auteur && inBibliotheek) {
        var auteur = document.createElement('p');
        auteur.className = 'route-lead';
        auteur.textContent = 'Auteur: ' + r.auteur;
        card.appendChild(auteur);
      }

      if (r.omschrijving) {
        var desc = document.createElement('p');
        desc.textContent = r.omschrijving;
        card.appendChild(desc);
      }

      var link = document.createElement('a');
      link.className = 'btn btn-primary btn-sm';
      link.href = 'routes/' + encodeURIComponent(r.bestand);
      link.setAttribute('download', r.bestand);
      link.textContent = 'Download GPX';
      card.appendChild(link);
      return card;
    };

    var routeGroup = function (heading, items, target, emptyText) {
      var wrap = document.createElement('div');
      wrap.className = 'route-group';
      var h = document.createElement('h3');
      h.className = 'route-group-title';
      h.textContent = heading;
      wrap.appendChild(h);
      if (items.length) {
        var grid = document.createElement('div');
        grid.className = 'route-group-list';
        items.forEach(function (r) { grid.appendChild(routeCard(r)); });
        wrap.appendChild(grid);
      } else {
        var empty = document.createElement('p');
        empty.className = 'muted';
        empty.textContent = emptyText || 'Nog geen route voor deze groep.';
        wrap.appendChild(empty);
      }
      target.appendChild(wrap);
    };

    // groepen (mag weg): groepen die altijd getoond worden; andere groepen alleen als er een route voor is
    var renderGroups = function (items, target, emptyText, groepen) {
      routeGroups.forEach(function (g) {
        var eigen = items.filter(function (r) { return hoortBij(r, g); });
        if (groepen && groepen.indexOf(g) === -1 && !eigen.length) return;
        routeGroup('Groep ' + g, eigen, target, emptyText);
      });
      var others = items.filter(function (r) { return !routeGroups.some(function (g) { return hoortBij(r, g); }); });
      if (others.length) routeGroup('Andere routes', others, target);
    };

    // Ritdagen (routes/planning.js: WTC_RITDAGEN), per maand: kies een dag en zie de routes van elke groep.
    // De pagina opent op de eerstvolgende ritdag. Donderdag rijden enkel A en B.
    var dagen = (window.WTC_RITDAGEN || []).slice().sort();
    if (routesList && dagen.length) {
      var maanden = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
      var dagNamen = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
      var parse = function (iso) { var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); };
      var vandaag = new Date(); vandaag.setHours(0, 0, 0, 0);
      var volgende = dagen.filter(function (d) { return parse(d) >= vandaag; })[0];
      var heading = document.getElementById('routes-heading');

      // Maanden met ritdagen, als "jjjj-mm"
      var periodes = [];
      dagen.forEach(function (d) { if (periodes.indexOf(d.slice(0, 7)) === -1) periodes.push(d.slice(0, 7)); });

      var maandKnop = function () {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-outline btn-sm';
        return b;
      };
      var maandNav = document.createElement('div');
      maandNav.className = 'ride-months';
      var vorigeKnop = maandKnop(), volgendeKnop = maandKnop();
      volgendeKnop.classList.add('ride-month-next');
      maandNav.appendChild(vorigeKnop);
      maandNav.appendChild(volgendeKnop);
      routesList.parentNode.insertBefore(maandNav, routesList);

      var tabs = document.createElement('div');
      tabs.className = 'ride-tabs';
      tabs.setAttribute('role', 'tablist');
      tabs.setAttribute('aria-label', 'Kies een ritdag');
      routesList.parentNode.insertBefore(tabs, routesList);

      var dateTitle = document.createElement('p');
      dateTitle.className = 'ride-date-title';
      dateTitle.setAttribute('aria-live', 'polite');
      routesList.parentNode.insertBefore(dateTitle, routesList);

      var toon = function (iso) {
        var d = parse(iso);
        dateTitle.textContent = dagNamen[d.getDay()].charAt(0).toUpperCase() + dagNamen[d.getDay()].slice(1) + ' ' + d.getDate() + ' ' + maanden[d.getMonth()] + ' ' + d.getFullYear();
        tabs.querySelectorAll('button').forEach(function (b) {
          var actief = b.getAttribute('data-dag') === iso;
          b.classList.toggle('is-active', actief);
          b.setAttribute('aria-selected', actief ? 'true' : 'false');
        });
        routesList.innerHTML = '';
        renderGroups(routes.filter(function (r) { return r.datum === iso; }), routesList, 'Route volgt nog.', d.getDay() === 4 ? ['A', 'B'] : null);
      };

      var tekenDag = function (iso) {
        var d = parse(iso);
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'ride-tab';
        b.setAttribute('role', 'tab');
        b.setAttribute('data-dag', iso);
        b.innerHTML = '<span class="ride-tab-day">' + dagNamen[d.getDay()].slice(0, 2) + '</span>' +
          '<span class="ride-tab-date">' + d.getDate() + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '</span>';
        b.addEventListener('click', function () { toon(iso); });
        tabs.appendChild(b);
      };

      var toonMaand = function (periode, dag) {
        var plaats = periodes.indexOf(periode);
        var naam = function (p) { return maanden[+p.slice(5) - 1] + (p.slice(0, 4) !== periode.slice(0, 4) ? ' ' + p.slice(0, 4) : ''); };
        var vorige = periodes[plaats - 1], erna = periodes[plaats + 1];
        if (heading) heading.textContent = 'Routes ' + naam(periode) + ' ' + periode.slice(0, 4);
        vorigeKnop.hidden = !vorige;
        volgendeKnop.hidden = !erna;
        maandNav.hidden = !vorige && !erna;
        vorigeKnop.textContent = vorige ? '‹ ' + naam(vorige) : '';
        volgendeKnop.textContent = erna ? naam(erna) + ' ›' : '';
        vorigeKnop.onclick = function () { toonMaand(vorige); };
        volgendeKnop.onclick = function () { toonMaand(erna); };

        tabs.innerHTML = '';
        var inMaand = dagen.filter(function (d) { return d.slice(0, 7) === periode; });
        inMaand.forEach(tekenDag);
        toon(dag || (volgende && inMaand.indexOf(volgende) !== -1 ? volgende : inMaand[0]));
      };

      if (volgende) {
        toonMaand(volgende.slice(0, 7), volgende);
      } else {
        // Alle ritdagen zijn voorbij: geen oude rit openen, wel terug te vinden via de knoppen
        toonMaand(periodes[periodes.length - 1]);
        tabs.querySelectorAll('button').forEach(function (b) { b.classList.remove('is-active'); b.setAttribute('aria-selected', 'false'); });
        if (heading) heading.textContent = 'Onze routes';
        dateTitle.textContent = 'De volgende ritten worden binnenkort gepland. Hierboven vind je de vorige ritten.';
        routesList.innerHTML = '';
      }

      // Routes zonder datum blijven zichtbaar onder de ritdagen
      var los = routes.filter(function (r) { return !r.datum || dagen.indexOf(r.datum) === -1; });
      if (los.length) {
        var losTitle = document.createElement('h3');
        losTitle.className = 'ride-extra-title';
        losTitle.textContent = 'Andere routes';
        var losGrid = document.createElement('div');
        losGrid.className = 'grid grid-4';
        routesList.parentNode.appendChild(losTitle);
        routesList.parentNode.appendChild(losGrid);
        renderGroups(los, losGrid);
      }
    } else if (routesList) {
      renderGroups(routes, routesList);
    }

    // Ritten Bibliotheek: alle routes uit routes/routes.js, met filter op afstand en 12 routes per pagina
    if (library) {
      var PER_PAGINA = 12;
      var km = function (r) { return parseFloat(String(r.afstand || '').replace(',', '.')) || 0; };
      var alle = bibliotheek.slice().sort(function (a, b) { return km(a) - km(b) || a.naam.localeCompare(b.naam, 'nl'); });

      var kaarten = alle.map(function (r) {
        var card = routeCard(r, true);
        library.appendChild(card);
        return { km: km(r), card: card };
      });

      var filters = [
        { label: 'Alle routes', past: function () { return true; } },
        { label: 'Tot 60 km', past: function (k) { return k > 0 && k <= 60; } },
        { label: '60 tot 80 km', past: function (k) { return k > 60 && k <= 80; } },
        { label: '80 tot 90 km', past: function (k) { return k > 80 && k <= 90; } },
        { label: '90 tot 100 km', past: function (k) { return k > 90 && k <= 100; } },
        { label: 'Meer dan 100 km', past: function (k) { return k > 100; } }
      ].filter(function (f) { return kaarten.some(function (x) { return f.past(x.km); }); });

      var telling = document.getElementById('library-count');
      var knoppen = document.getElementById('library-filters');
      var bladeren = document.getElementById('library-pages');

      var toon = function (gekozen, pagina) {
        var paginas = Math.ceil(gekozen.length / PER_PAGINA);
        var begin = (pagina - 1) * PER_PAGINA;
        var zichtbaar = gekozen.slice(begin, begin + PER_PAGINA);
        kaarten.forEach(function (x) { x.card.hidden = zichtbaar.indexOf(x) === -1; });
        telling.textContent = (gekozen.length === 1 ? '1 route' : gekozen.length + ' routes') +
          (paginas > 1 ? ' · pagina ' + pagina + ' van ' + paginas : '');

        bladeren.textContent = '';
        bladeren.hidden = paginas < 2;
        if (paginas < 2) return;
        var knop = function (tekst, naar, label) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'library-filter';
          b.textContent = tekst;
          if (label) b.setAttribute('aria-label', label);
          b.disabled = naar < 1 || naar > paginas;
          if (label && naar === pagina) b.setAttribute('aria-current', 'page');
          b.addEventListener('click', function () {
            toon(gekozen, naar);
            telling.focus({ preventScroll: true });
            telling.scrollIntoView();
          });
          bladeren.appendChild(b);
        };
        knop('Vorige', pagina - 1);
        for (var i = 1; i <= paginas; i++) knop(String(i), i, 'Pagina ' + i);
        knop('Volgende', pagina + 1);
      };

      var kies = function (f) {
        toon(kaarten.filter(function (x) { return f.past(x.km); }), 1);
        knoppen.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b.textContent === f.label ? 'true' : 'false'); });
      };
      if (!alle.length) {
        telling.textContent = 'Er staan nog geen routes in de bibliotheek.';
      } else {
        if (filters.length > 2) filters.forEach(function (f) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'library-filter';
          b.textContent = f.label;
          b.addEventListener('click', function () { kies(f); });
          knoppen.appendChild(b);
        });
        kies(filters[0]);
      }
    }
  }

  // Evenementen uit events.js: volledige lijst op Kalender, eerste drie op Home
  var events = (window.WTC_EVENTS || []).filter(function (e) { return e && e.titel; });

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function eventDate(e, big) {
    var date = el('div', big ? 'event-date big' : 'event-date');
    date.appendChild(el('span', '', e.dag || '?'));
    date.appendChild(document.createTextNode(e.maand || ''));
    return date;
  }

  // Agendabestanden staan als echte bestanden in agenda/ (zie ics.js en
  // tools/build-agenda.js), want een iPhone opent geen zelfgemaakte bestanden.
  var ICS = window.WTC_ICS;
  function icsLink(e) {
    if (!ICS || !ICS.eventIcs(e)) return null;
    var a = el('a', 'btn btn-outline btn-sm event-ics', 'Zet in agenda');
    a.href = 'agenda/' + ICS.eventIcs(e).name;
    return a;
  }

  var eventsList = document.getElementById('events-list');
  if (eventsList) {
    var sub = document.getElementById('calendar-subscribe');
    if (sub) {
      var base = location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '');
      sub.href = base.replace(/^https?:/, 'webcal:') + 'agenda/wtc-tielt.ics';
    }
    events.forEach(function (e) {
      var row = el('article', 'event-row');
      row.appendChild(eventDate(e, true));
      var body = el('div', 'event-body');
      body.appendChild(el('h3', '', e.titel));
      if (e.info) body.appendChild(el('p', 'muted', e.info));
      if (e.omschrijving) body.appendChild(el('p', '', e.omschrijving));
      var add = icsLink(e);
      if (add) body.appendChild(add);
      row.appendChild(body);
      if (e.tag) {
        var kleur = ['blue', 'yellow', 'green'].indexOf(e.kleur) > -1 ? e.kleur : 'blue';
        row.appendChild(el('span', 'badge badge-' + kleur, e.tag));
      }
      eventsList.appendChild(row);
    });
  }

  var eventsPreview = document.getElementById('events-preview');
  if (eventsPreview) {
    events.slice(0, 3).forEach(function (e) {
      var card = el('article', 'event-card');
      card.appendChild(eventDate(e, false));
      card.appendChild(el('h3', '', e.titel));
      if (e.info) card.appendChild(el('p', 'muted', e.info));
      if (e.omschrijving) card.appendChild(el('p', '', e.omschrijving));
      var cardAdd = icsLink(e);
      if (cardAdd) card.appendChild(cardAdd);
      eventsPreview.appendChild(card);
    });
  }

  // Nieuwsbrief: berichten + archief
  var newsList = document.getElementById('news-list');
  var newsArchive = document.getElementById('news-archive');
  var newsLatest = document.getElementById('news-latest');
  if (newsList || newsArchive || newsLatest) {
    var nl = window.WTC_NEWSLETTER || {};
    var months = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
    // Tekst van een bericht: lege regel = nieuwe alinea, regels met "- " = opsomming
    // (inspringen met twee spaties = subpunt), een regel vlak boven een opsomming = tussentitel.
    // Mailadressen worden aanklikbaar.
    var inlineText = function (node, text) {
      text.split(/([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/).forEach(function (part, i) {
        if (i % 2) {
          var a = el('a', '', part);
          a.href = 'mailto:' + part;
          node.appendChild(a);
        } else if (part) {
          node.appendChild(document.createTextNode(part));
        }
      });
      return node;
    };
    var renderBlock = function (block, target) {
      var lines = block.split('\n').filter(function (l) { return l.trim(); });
      var isItem = function (l) { return /^\s*[-*]\s+/.test(l); };
      var i = 0;
      while (i < lines.length) {
        if (!isItem(lines[i])) {
          var plain = [];
          while (i < lines.length && !isItem(lines[i])) plain.push(lines[i++].trim());
          var tag = i < lines.length && plain.length === 1 ? 'h4' : 'p';
          target.appendChild(inlineText(el(tag, tag === 'h4' ? 'news-subtitle' : ''), plain.join(' ')));
          continue;
        }
        var root = el('ul', 'news-bullets');
        var stack = [{ ul: root, indent: lines[i].match(/^\s*/)[0].length, last: null }];
        while (i < lines.length && isItem(lines[i])) {
          var m = lines[i].match(/^(\s*)[-*]\s+(.*)$/), indent = m[1].length;
          var top = stack[stack.length - 1];
          if (indent > top.indent && top.last) {
            var sub = el('ul', 'news-bullets');
            top.last.appendChild(sub);
            top = { ul: sub, indent: indent, last: null };
            stack.push(top);
          } else {
            while (stack.length > 1 && indent < stack[stack.length - 1].indent) stack.pop();
            top = stack[stack.length - 1];
          }
          top.last = inlineText(el('li'), m[2].trim());
          top.ul.appendChild(top.last);
          i++;
        }
        target.appendChild(root);
      }
    };
    var renderText = function (text, target, firstOnly) {
      var blocks = String(text || '').split(/\n\s*\n/).filter(function (b) { return b.trim(); });
      (firstOnly ? blocks.slice(0, 1) : blocks).forEach(function (b) { renderBlock(b, target); });
    };

    // Bijlagen bij een bericht: knoppen naar bestanden in de map nieuwsbrief/
    var attachments = function (p, target, cls) {
      (p.bijlagen || []).filter(function (b) { return b && b.bestand; }).forEach(function (b) {
        var a = el('a', cls || 'btn btn-outline btn-sm', b.titel || b.bestand);
        a.href = 'nieuwsbrief/' + encodeURIComponent(b.bestand);
        a.setAttribute('download', b.bestand);
        target.appendChild(a);
      });
    };

    var newsDate = function (iso) {
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
      return m ? parseInt(m[3], 10) + ' ' + months[parseInt(m[2], 10) - 1] + ' ' + m[1] : '';
    };
    var postId = function (p) {
      return 'bericht-' + String(p.datum || '') + '-' + String(p.titel || '').toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    };
    var byDateDesc = function (a, b) { return String(b.datum).localeCompare(String(a.datum)); };
    if (newsLatest) {
      var latest = (nl.berichten || []).filter(function (p) { return p && p.titel; }).sort(byDateDesc)[0];
      var latestPdf = (nl.archief || []).filter(function (a) { return a && a.titel && a.bestand; }).sort(byDateDesc)[0];
      if (!latest && !latestPdf) {
        newsLatest.appendChild(el('p', 'muted', 'Nog geen nieuws. Kom snel terug!'));
      }
      if (latest) {
        var allPosts = (nl.berichten || []).filter(function (p) { return p && p.titel; }).sort(byDateDesc);
        var carousel = el('div', 'news-carousel');
        var track = el('div', 'news-track');
        track.setAttribute('tabindex', '0');
        track.setAttribute('aria-label', 'Nieuwsberichten, swipe of gebruik de pijlen');
        allPosts.forEach(function (p, idx) {
          var lc = el('article', 'news-post news-slide');
          lc.setAttribute('aria-label', (idx + 1) + ' van ' + allPosts.length);
          if (p.datum) lc.appendChild(el('p', 'news-date', newsDate(p.datum)));
          lc.appendChild(el('h3', '', p.titel));
          renderText(p.tekst, lc, true);
          var actions = el('div', 'news-actions');
          var more = el('a', 'btn btn-primary btn-sm', 'Lees meer');
          more.href = 'newsletter.html#' + postId(p);
          actions.appendChild(more);
          attachments(p, actions);
          if (idx === 0 && latestPdf) {
            var pdf = el('a', 'btn btn-outline btn-sm', 'Download nieuwsbrief (pdf)');
            pdf.href = 'nieuwsbrief/' + encodeURIComponent(latestPdf.bestand);
            pdf.setAttribute('download', latestPdf.bestand);
            actions.appendChild(pdf);
          }
          lc.appendChild(actions);
          track.appendChild(lc);
        });
        carousel.appendChild(track);

        if (allPosts.length > 1) (function () { // eigen scope: geen botsing met variabelen van het menu
          var newsNav = el('div', 'news-nav');
          var prev = el('button', 'news-arrow', '←');
          prev.type = 'button'; prev.setAttribute('aria-label', 'Vorig bericht');
          var next = el('button', 'news-arrow', '→');
          next.type = 'button'; next.setAttribute('aria-label', 'Volgend bericht');
          var dots = el('div', 'news-dots');
          var slides = track.children;
          var current = function () {
            var best = 0, dist = Infinity;
            for (var k = 0; k < slides.length; k++) {
              var d = Math.abs(slides[k].offsetLeft - track.offsetLeft - track.scrollLeft);
              if (d < dist) { dist = d; best = k; }
            }
            return best;
          };
          var go = function (k) {
            k = Math.max(0, Math.min(slides.length - 1, k));
            track.scrollTo({ left: slides[k].offsetLeft - track.offsetLeft, behavior: 'smooth' });
          };
          for (var k = 0; k < slides.length; k++) {
            (function (k) {
              var dot = el('button', 'news-dot');
              dot.type = 'button';
              dot.setAttribute('aria-label', 'Bericht ' + (k + 1));
              dot.addEventListener('click', function () { go(k); });
              dots.appendChild(dot);
            })(k);
          }
          var update = function () {
            var c = current();
            prev.disabled = c === 0;
            next.disabled = c === slides.length - 1;
            for (var k = 0; k < dots.children.length; k++) {
              dots.children[k].classList.toggle('is-active', k === c);
              dots.children[k].setAttribute('aria-current', k === c ? 'true' : 'false');
            }
          };
          prev.addEventListener('click', function () { go(current() - 1); });
          next.addEventListener('click', function () { go(current() + 1); });
          track.addEventListener('keydown', function (ev) {
            if (ev.key === 'ArrowLeft') { ev.preventDefault(); go(current() - 1); }
            if (ev.key === 'ArrowRight') { ev.preventDefault(); go(current() + 1); }
          });
          var t;
          track.addEventListener('scroll', function () { clearTimeout(t); t = setTimeout(update, 60); });
          window.addEventListener('resize', update);
          newsNav.appendChild(prev);
          newsNav.appendChild(dots);
          newsNav.appendChild(next);
          carousel.appendChild(newsNav);
          update();
        })();
        newsLatest.appendChild(carousel);
      } else if (latestPdf) {
        var pc = el('article', 'news-post news-latest');
        pc.appendChild(el('h3', '', latestPdf.titel));
        var pa = el('a', 'btn btn-primary btn-sm', 'Download nieuwsbrief (pdf)');
        pa.href = 'nieuwsbrief/' + encodeURIComponent(latestPdf.bestand);
        pa.setAttribute('download', latestPdf.bestand);
        pc.appendChild(pa);
        newsLatest.appendChild(pc);
      }
    }
    if (newsList) {
      var posts = (nl.berichten || []).filter(function (p) { return p && p.titel; }).sort(byDateDesc);
      if (!posts.length) newsList.appendChild(el('p', 'muted', 'Nog geen berichten.'));
      posts.forEach(function (p) {
        var art = el('article', 'news-post');
        art.id = postId(p);
        if (p.datum) art.appendChild(el('p', 'news-date', newsDate(p.datum)));
        art.appendChild(el('h3', '', p.titel));
        renderText(p.tekst, art);
        if ((p.bijlagen || []).length) {
          var att = el('div', 'news-actions');
          attachments(p, att, 'btn btn-primary btn-sm');
          art.appendChild(att);
        }
        newsList.appendChild(art);
      });
    }
    if (newsArchive) {
      var files = (nl.archief || []).filter(function (a) { return a && a.titel && a.bestand; }).sort(byDateDesc);
      if (!files.length) newsArchive.appendChild(el('li', 'muted', 'Er staan nog geen nieuwsbrieven in het archief.'));
      files.forEach(function (a) {
        var li = document.createElement('li');
        var link = el('a', '', a.titel);
        link.href = 'nieuwsbrief/' + encodeURIComponent(a.bestand);
        link.setAttribute('download', a.bestand);
        li.appendChild(link);
        if (a.datum) li.appendChild(el('span', 'muted', newsDate(a.datum) + ' · pdf'));
        newsArchive.appendChild(li);
      });
    }
  }

  // Weerbericht voor de eerstvolgende zondag (Open-Meteo, geen sleutel nodig)
  var weatherEl = document.getElementById('weather');
  if (weatherEl && window.fetch) {
    var nextSunday = function () {
      var d = new Date();
      d.setDate(d.getDate() + ((7 - d.getDay()) % 7)); // vandaag als het zondag is
      return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    };
    var wmo = function (c) {
      if (c === 0) return ['☀️', 'Zonnig'];
      if (c === 1) return ['🌤️', 'Overwegend zonnig'];
      if (c === 2) return ['⛅', 'Half bewolkt'];
      if (c === 3) return ['☁️', 'Bewolkt'];
      if (c === 45 || c === 48) return ['🌫️', 'Mistig'];
      if (c >= 51 && c <= 57) return ['🌦️', 'Motregen'];
      if (c >= 61 && c <= 67) return ['🌧️', 'Regen'];
      if (c >= 71 && c <= 77) return ['🌨️', 'Sneeuw'];
      if (c >= 80 && c <= 82) return ['🌦️', 'Buien'];
      if (c === 85 || c === 86) return ['🌨️', 'Sneeuwbuien'];
      if (c >= 95) return ['⛈️', 'Onweer'];
      return ['🌡️', 'Wisselvallig'];
    };
    var compass = ['noorden', 'noordoosten', 'oosten', 'zuidoosten', 'zuiden', 'zuidwesten', 'westen', 'noordwesten'];
    var target = nextSunday();
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=51.0&longitude=3.33' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant' +
      '&wind_speed_unit=kmh&timezone=Europe%2FBrussels&forecast_days=10';
    fetch(url).then(function (r) { return r.json(); }).then(function (data) {
      var dly = data && data.daily;
      var i = dly ? dly.time.indexOf(target) : -1;
      if (i < 0) return;
      var w = wmo(dly.weather_code[i]);
      var deg = dly.wind_direction_10m_dominant[i];
      var from = compass[Math.round(deg / 45) % 8];
      var speed = Math.round(dly.wind_speed_10m_max[i]);
      var gust = Math.round(dly.wind_gusts_10m_max[i]);
      var rain = dly.precipitation_probability_max[i];
      var mm = dly.precipitation_sum[i];
      var tmax = Math.round(dly.temperature_2m_max[i]);
      var tmin = Math.round(dly.temperature_2m_min[i]);
      var parts = target.split('-');
      var dateLabel = parseInt(parts[2], 10) + ' ' + ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'][parseInt(parts[1], 10) - 1];

      var tekst = w[1] + ', ' + tmin + '–' + tmax + ' °C. ';
      tekst += (mm < 0.5 && rain < 30) ? 'Droog om te fietsen. ' : 'Kans op regen: ' + rain + '%' + (mm >= 0.5 ? ' (' + (Math.round(mm * 10) / 10) + ' mm)' : '') + '. ';
      tekst += speed >= 30 ? 'Stevige wind, hou er rekening mee.' : (speed >= 20 ? 'Matige wind.' : 'Weinig wind.');

      weatherEl.appendChild(el('p', 'weather-title', 'Weer op zondag ' + dateLabel));
      var main = el('div', 'weather-main');
      main.appendChild(el('span', 'weather-icon', w[0]));
      var temp = el('div', 'weather-temp', tmax + '°');
      temp.appendChild(el('small', '', 'min ' + tmin + '°'));
      main.appendChild(temp);
      var wind = el('div', 'weather-wind');
      var arrow = el('span', 'wind-arrow', '↓');
      arrow.style.transform = 'rotate(' + Math.round(deg) + 'deg)'; // pijl wijst waarheen de wind waait
      arrow.setAttribute('aria-hidden', 'true');
      wind.appendChild(arrow);
      var wt = el('div', 'wind-text');
      wt.appendChild(el('strong', '', speed + ' km/u'));
      wt.appendChild(el('span', '', 'uit het ' + from));
      wind.appendChild(wt);
      main.appendChild(wind);
      weatherEl.appendChild(main);
      weatherEl.appendChild(el('p', 'weather-text', tekst + ' (Windstoten tot ' + gust + ' km/u.)'));
      weatherEl.hidden = false;
    }).catch(function () { /* geen weer: blok blijft verborgen */ });
  }

  // Sponsors (pagina Sponsors + homepage)
  ['sponsors-list', 'sponsors-preview'].forEach(function (id) {
    var box = document.getElementById(id);
    if (!box) return;
    (window.WTC_SPONSORS || []).filter(function (s) { return s && s.naam && s.logo; }).forEach(function (s) {
      var item = s.link ? el('a', 'sponsor') : el('div', 'sponsor');
      if (s.link) { item.href = s.link; item.target = '_blank'; item.rel = 'noopener'; }
      var img = document.createElement('img');
      img.src = 'sponsors/' + encodeURIComponent(s.logo);
      img.alt = s.naam;
      img.loading = 'lazy';
      item.appendChild(img);
      box.appendChild(item);
    });
  });

  // Sponsorbanner boven de voettekst, op elke pagina behalve Home en Sponsors
  // (die tonen de sponsors al in de inhoud)
  var siteFooter = document.getElementById('sponsors-list') || document.getElementById('sponsors-preview') ? null : document.querySelector('.site-footer');
  var bannerSponsors = (window.WTC_SPONSORS || []).filter(function (s) { return s && s.naam && s.logo; });
  if (siteFooter && bannerSponsors.length) {
    var banner = el('div', 'container footer-sponsors');
    banner.appendChild(el('p', 'footer-title', 'Met dank aan onze sponsors'));
    var strip = el('div', 'footer-sponsor-list');
    bannerSponsors.forEach(function (s) {
      var item = s.link ? el('a', 'footer-sponsor') : el('div', 'footer-sponsor');
      if (s.link) { item.href = s.link; item.target = '_blank'; item.rel = 'noopener'; }
      var img = document.createElement('img');
      img.src = 'sponsors/' + encodeURIComponent(s.logo);
      img.alt = s.naam;
      img.loading = 'lazy';
      item.appendChild(img);
      strip.appendChild(item);
    });
    banner.appendChild(strip);
    siteFooter.insertBefore(banner, siteFooter.firstChild);
  }

  // Footer year
  // Aanmeldformulier via Formspree (zonder pagina te verlaten)
  var joinForm = document.getElementById('join-form');
  if (joinForm && window.fetch) {
    joinForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = joinForm.querySelector('button[type="submit"]');
      var status = joinForm.querySelector('.form-status');
      var show = function (msg, ok) {
        status.textContent = msg;
        status.className = 'form-status ' + (ok ? 'is-ok' : 'is-error');
        status.hidden = false;
      };
      btn.disabled = true;
      btn.textContent = 'Bezig met versturen...';
      fetch(joinForm.action, {
        method: 'POST',
        body: new FormData(joinForm),
        headers: { Accept: 'application/json' }
      }).then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        joinForm.reset();
        show('Bedankt! We hebben je aanvraag goed ontvangen en nemen snel contact met je op.', true);
      }).catch(function () {
        show('Er ging iets mis bij het versturen. Probeer het later opnieuw of mail ons op arnechevrolet@hotmail.com.', false);
      }).then(function () {
        btn.disabled = false;
        btn.textContent = 'Verstuur aanvraag';
      });
    });
  }

  // Licht / donker thema (keuze wordt onthouden in deze browser)
  var themeBtn = document.querySelector('.theme-toggle');
  if (themeBtn) {
    var root = document.documentElement;
    var syncThemeBtn = function () {
      var dark = root.getAttribute('data-theme') === 'dark';
      themeBtn.setAttribute('aria-label', dark ? 'Licht thema aanzetten' : 'Donker thema aanzetten');
      themeBtn.setAttribute('aria-pressed', dark ? 'true' : 'false');
    };
    themeBtn.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('wtc-theme', next); } catch (e) {}
      syncThemeBtn();
    });
    syncThemeBtn();
  }

  var yearEl = document.getElementById('year');
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }
})();

// Clubkledij: tik op een foto om de achterkant te tonen (touchscreens)
document.querySelectorAll('.kit-img').forEach(function (el) {
  el.addEventListener('click', function () { el.classList.toggle('show-back'); });
});

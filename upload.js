// WTC Tielt — route uploaden in de Ritten Bibliotheek (enkel voor het bestuur, via de tussendienst).
// Het GPX-bestand wordt in de browser ingelezen en opgeschoond: enkel de route, de hoogte en de namen
// van bezienswaardigheden blijven over. Tijdstippen, hartslag en andere persoonlijke gegevens gaan niet mee.
(function () {
  var form = document.getElementById('upload-form');
  var open = document.getElementById('upload-open');
  if (!form || !open || !window.WTC_DIENST || !WTC_DIENST.url) return;
  var MAX_PUNTEN = 5000;
  var veld = function (id) { return document.getElementById(id); };
  var bestand = veld('upload-file'), info = veld('upload-info'), hm = veld('upload-hm');
  var status = veld('upload-status'), knop = veld('upload-send');
  var route = null; // { gpx, km }
  var beurt = 0;

  veld('upload').hidden = false;
  open.addEventListener('click', function () {
    form.hidden = !form.hidden;
    open.setAttribute('aria-expanded', form.hidden ? 'false' : 'true');
    if (!form.hidden) bestand.focus();
  });

  var RAD = Math.PI / 180;
  var meter = function (a, b) {
    var x = Math.sin((b[0] - a[0]) * RAD / 2), y = Math.sin((b[1] - a[1]) * RAD / 2);
    return 12742000 * Math.asin(Math.min(1, Math.sqrt(x * x + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * y * y)));
  };
  // Douglas-Peucker: laat punten weg die minder dan "marge" meter van de lijn liggen
  var vereenvoudig = function (p, marge) {
    var houd = [], stapel = [[0, p.length - 1]], kx = 111320 * Math.cos(p[0][0] * RAD), ky = 111320;
    houd[0] = houd[p.length - 1] = true;
    while (stapel.length) {
      var s = stapel.pop(), a = p[s[0]], b = p[s[1]], ver = 0, waar = -1;
      var dx = (b[1] - a[1]) * kx, dy = (b[0] - a[0]) * ky, len = dx * dx + dy * dy;
      for (var i = s[0] + 1; i < s[1]; i++) {
        var px = (p[i][1] - a[1]) * kx, py = (p[i][0] - a[0]) * ky;
        var t = len ? Math.max(0, Math.min(1, (px * dx + py * dy) / len)) : 0;
        var d = Math.hypot(px - t * dx, py - t * dy);
        if (d > ver) { ver = d; waar = i; }
      }
      if (ver > marge) { houd[waar] = true; stapel.push([s[0], waar], [waar, s[1]]); }
    }
    return p.filter(function (x, i) { return houd[i]; });
  };
  var schoon = function (t) {
    return t.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').trim().slice(0, 80)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  };

  var lees = function (tekst) {
    var xml = new DOMParser().parseFromString(tekst, 'application/xml');
    if (xml.getElementsByTagName('parsererror').length) throw new Error('Dit is geen geldig GPX-bestand.');
    var positie = function (n) {
      var lat = parseFloat(n.getAttribute('lat')), lon = parseFloat(n.getAttribute('lon'));
      return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lat, lon] : null;
    };
    var kind = function (n, tag) {
      for (var c = n.firstElementChild; c; c = c.nextElementSibling) if (c.localName === tag) return c.textContent;
      return null;
    };
    var nodes = xml.getElementsByTagNameNS('*', 'trkpt');
    if (!nodes.length) nodes = xml.getElementsByTagNameNS('*', 'rtept');
    var punten = [], opgenomen = false;
    for (var i = 0; i < nodes.length; i++) {
      var p = positie(nodes[i]);
      if (!p) continue;
      var h = parseFloat(kind(nodes[i], 'ele'));
      p.push(isFinite(h) && h > -500 && h < 9000 ? h : null);
      if (kind(nodes[i], 'time')) opgenomen = true;
      punten.push(p);
    }
    if (punten.length < 2) throw new Error('In dit bestand staat geen route.');

    var afstand = 0, stijging = 0, vorige = null;
    // Een opgenomen rit heeft ruis op de hoogte: tel daar pas verschillen vanaf 3 meter
    var drempel = opgenomen ? 3 : 0;
    punten.forEach(function (p, i) {
      if (i) afstand += meter(punten[i - 1], p);
      if (p[2] === null) return;
      if (vorige === null) vorige = p[2];
      else if (Math.abs(p[2] - vorige) >= drempel) { stijging += Math.max(0, p[2] - vorige); vorige = p[2]; }
    });
    var km = Math.round(afstand / 1000);
    if (km < 1 || km > 500) throw new Error('Deze route is ' + km + ' km lang. Controleer het bestand.');

    for (var marge = 2; punten.length > MAX_PUNTEN; marge *= 1.6) punten = vereenvoudig(punten, marge);

    var regels = ['<?xml version="1.0" encoding="UTF-8"?>', '<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="WTC Tielt">'];
    var wpts = xml.getElementsByTagNameNS('*', 'wpt');
    for (var w = 0; w < wpts.length && w < 100; w++) {
      var q = positie(wpts[w]), naam = schoon(kind(wpts[w], 'name') || '');
      if (q && naam) regels.push('<wpt lat="' + q[0].toFixed(5) + '" lon="' + q[1].toFixed(5) + '"><name>' + naam + '</name></wpt>');
    }
    regels.push('<trk><trkseg>');
    punten.forEach(function (p) {
      regels.push('<trkpt lat="' + p[0].toFixed(5) + '" lon="' + p[1].toFixed(5) + '">' + (p[2] === null ? '' : '<ele>' + p[2].toFixed(1) + '</ele>') + '</trkpt>');
    });
    regels.push('</trkseg></trk>', '</gpx>', '');
    return { gpx: regels.join('\n'), km: km, hm: vorige === null ? null : Math.round(stijging / 10) * 10 };
  };

  bestand.addEventListener('change', function () {
    var f = bestand.files[0], ik = ++beurt;
    route = null;
    info.textContent = '';
    hm.value = '';
    if (!f) return;
    if (!/\.gpx$/i.test(f.name)) { info.textContent = 'Kies een bestand dat eindigt op .gpx.'; return; }
    if (f.size > 25e6) { info.textContent = 'Dit bestand is te groot (maximaal 25 MB).'; return; }
    var lezer = new FileReader();
    lezer.onerror = function () { if (ik === beurt) info.textContent = 'Het bestand kon niet gelezen worden.'; };
    lezer.onload = function () {
      if (ik !== beurt) return;
      try {
        route = lees(lezer.result);
        info.textContent = 'Route gevonden: ' + route.km + ' km.';
        if (route.hm !== null) hm.value = route.hm;
      } catch (e) { info.textContent = e.message; }
    };
    lezer.readAsText(f);
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!route) { status.textContent = 'Kies eerst een geldig GPX-bestand.'; return; }
    var naam = veld('upload-name').value.trim(), auteur = veld('upload-author').value.trim();
    if (!naam || !auteur) { status.textContent = 'Vul de naam van de rit en de auteur in.'; return; }
    knop.disabled = true;
    status.textContent = 'Bezig met uploaden...';
    WTC_DIENST.vraag({
      actie: 'route-toevoegen', naam: veld('upload-user').value, wachtwoord: veld('upload-password').value,
      route: { naam: naam, auteur: auteur, km: route.km, hm: hm.value === '' ? null : Math.round(+hm.value) }, gpx: route.gpx
    }).then(function () {
      status.textContent = '"' + naam + '" is toegevoegd. Na een tiental minuten staat de route in de bibliotheek en in de planner.';
      ['upload-file', 'upload-name', 'upload-author', 'upload-hm'].forEach(function (id) { veld(id).value = ''; });
      info.textContent = '';
      route = null;
    }).catch(function (err) { status.textContent = 'Niet toegevoegd. ' + err.message; }).then(function () { knop.disabled = false; });
  });
})();

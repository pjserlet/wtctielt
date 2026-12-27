// WTC Tielt — verbinding met de tussendienst (Cloudflare Worker, zie tools/planning-worker.js).
// Gebruikt door de ritten planner en door "Route uploaden" in de Ritten Bibliotheek.
// Het adres moet ook in de Content-Security-Policy (connect-src) van die pagina's staan.
// Is "url" leeg, dan is rechtstreeks opslaan uitgeschakeld.
window.WTC_DIENST = {
  url: 'https://wtctielt-planning.pj-serlet.workers.dev/',
  vraag: function (inhoud) {
    return fetch(this.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(inhoud) })
      .catch(function () { throw new Error('Geen verbinding. Controleer je internet en probeer opnieuw.'); })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok) throw new Error(data.fout || 'Er ging iets mis. Probeer het later opnieuw.');
          return data;
        });
      });
  }
};

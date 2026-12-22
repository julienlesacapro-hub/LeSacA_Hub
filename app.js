/* LeSacA Hub · © 2026 Dr LESACA Julien. Tous droits réservés. Voir LICENSE. */
/* LeSacA Hub : application patient.
   Le catalogue (catalog.json) décrit les parcours. Un parcours s'ouvre avec un code :
   l'application compare l'empreinte SHA-256 du code saisi aux empreintes du catalogue.
   Rien n'est envoyé au serveur : les parcours ouverts et les contenus vus restent sur le téléphone. */
{
  'use strict';

  const STORE_KEY = 'lesacahub.v1';
  const $ = (s) => document.querySelector(s);
  const app = $('#app');
  let catalog = null;
  let pendingCode = null;

  /* ---------- stockage local ---------- */
  function loadState() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE_KEY));
      if (s && Array.isArray(s.ouverts) && s.vus) {
        if (!Array.isArray(s.favoris)) s.favoris = [];
        if (typeof s.onglet !== 'string') s.onglet = 'tout';
        return s;
      }
    } catch (e) { /* stockage indisponible */ }
    return { ouverts: [], vus: {}, favoris: [], onglet: 'tout' };
  }
  const state = loadState();
  function saveState() { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* rien */ } }
  function markSeen(id, n) {
    const v = state.vus[id] || (state.vus[id] = []);
    if (!v.includes(n)) { v.push(n); saveState(); }
  }

  /* ---------- outils ---------- */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

  /* Texte simple : « ## » = intertitre, « - » = liste, ligne vide = nouveau paragraphe, **gras** */
  function md(src) {
    let html = '', para = [], list = [];
    const flushP = () => { if (para.length) { html += `<p>${inline(para.join(' '))}</p>`; para = []; } };
    const flushL = () => { if (list.length) { html += `<ul>${list.map((l) => `<li>${inline(l)}</li>`).join('')}</ul>`; list = []; } };
    esc(src).split('\n').forEach((raw) => {
      const line = raw.trim();
      if (!line) { flushP(); flushL(); }
      else if (line.startsWith('## ')) { flushP(); flushL(); html += `<h2>${inline(line.slice(3))}</h2>`; }
      else if (line.startsWith('- ')) { flushP(); list.push(line.slice(2)); }
      else { flushL(); para.push(line); }
    });
    flushP(); flushL();
    return html;
  }

  const normalize = (code) => String(code || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9]/g, '');
  async function sha256hex(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  const ICONS = {
    texte: '<path d="M5 6h14M5 10h14M5 14h10M5 18h7"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M4 18l5.5-5 4 3.5 3-2.5 4 3.5"/>',
    animation: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M8 4.5v15M16 4.5v15M3.5 9.5h4.5M3.5 14.5h4.5M16 9.5h4.5M16 14.5h4.5"/>',
    video: '<rect x="3.5" y="5" width="17" height="14" rx="3"/><path d="M10 9.2v5.6l4.8-2.8z" fill="currentColor"/>',
    module: '<path d="M12 3.5l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7z"/>',
    lien: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    document: '<path d="M7 3.5h7l4 4v13H7z"/><path d="M14 3.5v4h4M9.5 12h6M9.5 15.5h6"/>'
  };
  const svg = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.texte}</svg>`;
  const SVG_BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  const SVG_CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-label="Déjà vu"><circle cx="12" cy="12" r="9.5" stroke-width="1.8"/><path d="M7.8 12.3l2.8 2.8 5.6-5.8"/></svg>';
  const SVG_OUT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-label="S\'ouvre dans une autre application"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>';
  const SVG_STAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/></svg>';
  const SVG_SEARCH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5l5 5"/></svg>';
  const SVG_REFRESH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 3.5V8h4.5"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 20.5V16h-4.5"/></svg>';

  /* Logos de thème : champ « icone » d'un onglet dans catalog.json */
  const THEME_ICONS = {
    poumons: '<path d="M12 3.5v7.5"/><path d="M12 9.5c-.8 1.2-1.8 1.8-3 1.8M12 9.5c.8 1.2 1.8 1.8 3 1.8"/><path d="M9 7C6.2 7.3 4 11.6 4 16.6c0 2 1.1 3.4 3 3.4 1.8 0 3-1.2 3-3.2V9.8"/><path d="M15 7c2.8.3 5 4.6 5 9.6 0 2-1.1 3.4-3 3.4-1.8 0-3-1.2-3-3.2V9.8"/>',
    bebe: '<circle cx="12" cy="13" r="7.5"/><path d="M12 5.5c-.2-1.6.9-2.7 2.4-2.4"/><path d="M9.4 15.6c1.5 1.2 3.7 1.2 5.2 0"/><circle cx="9.3" cy="12" r=".9" fill="currentColor"/><circle cx="14.7" cy="12" r=".9" fill="currentColor"/>',
    plongee: '<path d="M3.5 9.2c0-1.3 1-2.2 2.3-2.2h12.4c1.3 0 2.3.9 2.3 2.2v4.3c0 1.3-1 2.3-2.3 2.3h-3.4l-1.4-1.8a1.8 1.8 0 0 0-2.8 0l-1.4 1.8H5.8c-1.3 0-2.3-1-2.3-2.3z"/><path d="M3.5 11H2M20.5 11H22"/><circle cx="17.5" cy="19.5" r="1.3"/><circle cx="20.5" cy="17.5" r=".8"/>',
    bulles: '<circle cx="9" cy="14" r="5.5"/><circle cx="17.5" cy="7.5" r="3"/><circle cx="18" cy="16.5" r="1.6"/><path d="M6.6 12.4a2.6 2.6 0 0 1 2.2-1.4"/>',
    coeur: '<path d="M12 20s-7.5-4.5-7.5-10.1A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.5 2.5C19.5 15.5 12 20 12 20z"/><path d="M6.5 12.5h3l1.3-2.3 2.2 4.3 1.3-2h3.2"/>',
    medicament: '<rect x="2.8" y="8.6" width="18.4" height="6.8" rx="3.4" transform="rotate(-40 12 12)"/><path d="M9.4 8.9l5.2 6.2"/>',
    guide: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle cx="12" cy="7.6" r="1.1" fill="currentColor"/>',
    etoile: '<path d="M12 3.5l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7z"/>'
  };
  const SVG_PLUS ='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  const TYPE_LABEL = { texte: 'Texte', image: 'Image', animation: 'Animation', video: 'Vidéo', module: 'Module interactif', lien: 'Lien', document: 'Document PDF' };
  const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;

  /* ---------- parcours visibles ---------- */
  const byId = (id) => catalog.parcours.find((p) => p.id === id);
  const isOpen = (p) => !!p && (p.ouvert || state.ouverts.includes(p.id));
  /* Tous les contenus visibles sur ce téléphone : ouverts à tous, ou débloqués par un code */
  const visibleAll = () => catalog.parcours.filter(isOpen);

  /* ---------- onglets, index, favoris ---------- */
  let query = '';
  const ongletsOf = (p) => (Array.isArray(p.onglets) ? p.onglets : []);
  const ongletTitre = (id) => ((catalog.onglets || []).find((o) => o.id === id) || {}).titre || id;
  const isFav = (p) => state.favoris.includes(p.id);
  /* Thème principal = premier onglet du parcours */
  function themeOf(p) {
    const o = (catalog.onglets || []).find((x) => x.id === ongletsOf(p)[0]) || {};
    const couleur = /^#[0-9a-f]{3,8}$/i.test(o.couleur || '') ? o.couleur : 'var(--marine)';
    return { couleur, icone: THEME_ICONS[o.icone] || THEME_ICONS.etoile, titre: o.titre || '' };
  }
  const themeBadge = (t) => `<span class="theme" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${t.icone}</svg></span>`;
  const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const byTitle = (a, b) => a.titre.localeCompare(b.titre, 'fr', { sensitivity: 'base' });
  function matches(p, q) {
    const words = fold(q).split(/\s+/).filter(Boolean);
    if (!words.length) return true;
    const hay = fold([p.titre, p.sousTitre, p.resume, p.description, ...(p.motsCles || []),
      ...ongletsOf(p).map(ongletTitre), ...(p.contenus || []).map((c) => c.titre)].join(' '));
    return words.every((w) => hay.includes(w));
  }
  /* « Nouveau » pendant 30 jours après la date « ajoute » (AAAA-MM-JJ) */
  const isNew = (p) => {
    const t = Date.parse(p.ajoute || '');
    return !Number.isNaN(t) && Date.now() - t < 30 * 864e5 && !(state.vus[p.id] || []).length;
  };
  function toggleFav(id) {
    const p = byId(id);
    if (!p) return;
    if (isFav(p)) { state.favoris = state.favoris.filter((x) => x !== id); toast(`Retiré des favoris : ${p.titre}`); }
    else { state.favoris.push(id); toast(`Ajouté aux favoris : ${p.titre}`); }
    saveState();
  }
  const isExternal = (c) => c.type === 'lien' || c.type === 'document';
  const hrefOf = (c) => c.url || c.fichier || '#';

  async function tryCode(code) {
    const n = normalize(code);
    if (n.length < 4) return { err: 'Le code compte au moins 4 lettres ou chiffres. Vérifiez la carte de votre médecin.' };
    let h;
    try { h = await sha256hex(`${catalog.sel}:${n}`); }
    catch (e) { return { err: 'Ce navigateur ne peut pas vérifier le code. Ouvrez LeSacA Hub dans Chrome à jour.' }; }
    const p = catalog.parcours.find((x) => (x.codes || []).includes(h));
    if (!p) return { err: 'Ce code ne correspond à aucun parcours. Vérifiez chaque caractère, ou demandez une nouvelle carte à votre médecin.' };
    const already = state.ouverts.includes(p.id);
    if (!already) { state.ouverts.push(p.id); saveState(); }
    return { p, already };
  }

  /* ---------- écrans ---------- */
  function pocketHTML(p) {
    const n = (p.contenus || []).length;
    const seen = (state.vus[p.id] || []).filter((i) => i < n).length;
    const pct = n ? Math.round((seen / n) * 100) : 0;
    const fav = isFav(p);
    const chips = [isNew(p) ? '<span class="chip new">Nouveau</span>' : '', ...ongletsOf(p).filter((o) => ongletTitre(o) !== p.sousTitre).map((o) => `<span class="chip">${esc(ongletTitre(o))}</span>`)].join('');
    const t = themeOf(p);
    return `<div class="pocket-wrap"><a class="pocket" href="#parcours-${esc(p.id)}" style="--tc:${t.couleur}">
      ${themeBadge(t)}
      ${chips ? `<span class="chips">${chips}</span>` : ''}
      ${p.sousTitre ? `<span class="sub">${esc(p.sousTitre)}</span>` : ''}
      <h2>${esc(p.titre)}</h2>
      ${p.resume ? `<p>${esc(p.resume)}</p>` : ''}
      <span class="meta"><span>${plural(n, 'contenu', 'contenus')}, ${seen} vu${seen > 1 ? 's' : ''}</span><span class="meter" aria-hidden="true"><i style="width:${pct}%"></i></span></span>
    </a><button type="button" class="fav" data-fav="${esc(p.id)}" aria-pressed="${fav}" aria-label="${fav ? 'Retirer' : 'Ajouter'} « ${esc(p.titre)} » ${fav ? 'des' : 'aux'} favoris">${SVG_STAR}</button></div>`;
  }
  const addTile = (first) => `<button type="button" class="pocket empty" data-add>
      <span class="plus">${SVG_PLUS}</span>
      <h2>${first ? 'Ajouter mon premier parcours' : 'Ajouter un parcours'}</h2>
      <p>Scannez le QR code ou tapez le code imprimé sur la carte remise par votre médecin.</p>
    </button>`;

  function renderHome() {
    document.title = 'LeSacA Hub';
    app.innerHTML = `
      <header class="band"><div class="wrap brand">
        <img src="icons/logo-512.png" alt="" width="104" height="104">
        <div><h1>LeSacA Hub</h1><p>Les fiches, vidéos et modules que votre médecin vous recommande.</p></div>
        <button type="button" class="update" data-update aria-label="Rechercher une mise à jour" title="Mettre à jour">${SVG_REFRESH}</button>
      </div></header>
      <main class="wrap">
        <div class="search" role="search">
          <label for="q" class="sr">Rechercher un contenu</label>
          ${SVG_SEARCH}<input id="q" type="search" autocomplete="off" placeholder="Rechercher : plongée, bébé, inhalation…" value="${esc(query)}">
        </div>
        <nav class="tabs" id="tabs" aria-label="Onglets"></nav>
        <div id="results"></div>
      </main>
      <footer class="wrap foot"><a href="#confidentialite">Vos données et la confidentialité</a><span>Contenus mis à jour le ${esc(catalog.miseAJour || '')}</span><span>© 2026 Dr LESACA Julien. Tous droits réservés.</span></footer>`;
    $('#q').addEventListener('input', (e) => { query = e.target.value; renderResults(); });
    renderResults();
  }

  /* Onglets + liste : favoris d'abord, puis les autres contenus, chacun par ordre alphabétique */
  function renderResults() {
    const all = visibleAll();
    const tabs = (catalog.onglets || []).filter((o) => all.some((p) => ongletsOf(p).includes(o.id)));
    if (state.onglet !== 'tout' && !tabs.some((o) => o.id === state.onglet)) state.onglet = 'tout';
    const count = (id) => all.filter((p) => id === 'tout' || ongletsOf(p).includes(id)).length;
    const tab = (id, titre) => `<button type="button" class="tab" data-tab="${esc(id)}" aria-pressed="${state.onglet === id}">${esc(titre)}<span class="n">${count(id)}</span></button>`;
    $('#tabs').innerHTML = [tab('tout', 'Tout'), ...tabs.map((o) => tab(o.id, o.titre))].join('');

    const list = all.filter((p) => (state.onglet === 'tout' || ongletsOf(p).includes(state.onglet)) && matches(p, query));
    const favs = list.filter(isFav).sort(byTitle);
    const others = list.filter((p) => !isFav(p)).sort(byTitle).map(pocketHTML);
    /* La tuile « Ajouter un parcours » n'apparaît que s'il reste des contenus protégés par un code */
    const hasLocked = catalog.parcours.some((p) => !isOpen(p));
    if (state.onglet === 'tout' && !query && hasLocked) {
      const first = !all.some((p) => !p.ouvert);
      if (first) others.unshift(addTile(true)); else others.push(addTile(false));
    }
    let html = '';
    if (favs.length) html += `<h2 class="section-title"><span class="star-ico">${SVG_STAR}</span>Mes favoris</h2><div class="pockets">${favs.map(pocketHTML).join('')}</div>`;
    if (others.length) html += `<h2 class="section-title">${favs.length ? 'Autres contenus' : 'Mes contenus'}</h2><div class="pockets">${others.join('')}</div>`;
    if (!list.length && query) html = `<div class="notice"><h2>Aucun résultat</h2><p>Aucun contenu ne correspond à « ${esc(query)} ». Essayez un autre mot.</p>${hasLocked ? '<p>Un contenu protégé par un code n\'apparaît qu\'après avoir saisi ce code.</p><button type="button" class="btn ghost" data-add>Ajouter un code</button>' : ''}</div>`;
    if (!favs.length && all.length > 1 && !query) html += '<p class="hint">Touchez l\'étoile d\'un contenu pour l\'afficher en premier.</p>';
    $('#results').innerHTML = html;
  }

  function renderParcours(p) {
    document.title = `${p.titre} · LeSacA Hub`;
    const seen = state.vus[p.id] || [];
    const rows = (p.contenus || []).map((c, i) => {
      const ext = isExternal(c);
      const attrs = ext ? `href="${esc(hrefOf(c))}" target="_blank" rel="noopener" data-ext="${i}"` : `href="#contenu-${i}-${esc(p.id)}"`;
      const label = TYPE_LABEL[c.type] || 'Contenu';
      const extra = c.duree ? `, ${esc(c.duree)}` : '';
      const mark = seen.includes(i) ? `<span class="seen">${SVG_CHECK}</span>` : ext ? `<span class="ext-mark">${SVG_OUT}</span>` : '<span></span>';
      return `<li><a class="item" ${attrs}><span class="ico">${svg(c.type)}</span><span><strong>${esc(c.titre)}</strong><span class="label">${label}${extra}</span></span>${mark}</a></li>`;
    }).join('');
    app.innerHTML = `
      <header class="band"><div class="wrap">
        <a class="back" href="#accueil">${SVG_BACK}Mes parcours</a>
        <div style="--tc:${themeOf(p).couleur}">${themeBadge(themeOf(p))}</div>
        ${p.sousTitre ? `<p class="kicker">${esc(p.sousTitre)}</p>` : ''}
        <h1 class="title">${esc(p.titre)}</h1>
        ${p.description ? `<p class="lead">${esc(p.description)}</p>` : ''}
        <button type="button" class="fav-toggle" data-fav="${esc(p.id)}" aria-pressed="${isFav(p)}">${SVG_STAR}${isFav(p) ? 'Dans mes favoris' : 'Ajouter aux favoris'}</button>
      </div></header>
      <main class="wrap">
        <div class="panel"><ol class="items">${rows}</ol></div>
        ${p.ouvert ? '' : `<button type="button" class="remove" data-remove="${esc(p.id)}">Retirer ce parcours de ce téléphone</button>`}
      </main>`;
  }

  function contentBody(c) {
    switch (c.type) {
      case 'texte': return md(c.texte || '');
      case 'image':
      case 'animation':
        return `<figure><img src="${esc(c.fichier)}" alt="${esc(c.alt || '')}" loading="lazy">${c.legende ? `<figcaption>${esc(c.legende)}</figcaption>` : ''}</figure>${c.texte ? md(c.texte) : ''}`;
      case 'video':
        return `<figure><video controls playsinline preload="metadata" ${c.affiche ? `poster="${esc(c.affiche)}"` : ''} src="${esc(c.fichier)}"></video>${c.legende ? `<figcaption>${esc(c.legende)}</figcaption>` : ''}</figure>
          <p class="note-video">La vidéo demande une connexion internet.</p>${c.texte ? md(c.texte) : ''}`;
      default:
        return `<div class="linkcard"><p>${esc(c.description || '')}</p><a class="btn primary" href="${esc(hrefOf(c))}" target="_blank" rel="noopener">${esc(c.bouton || 'Ouvrir')}</a><span class="url">${esc(hrefOf(c))}</span></div>`;
    }
  }

  function renderContent(p, n) {
    const c = p.contenus[n];
    markSeen(p.id, n);
    document.title = `${c.titre} · LeSacA Hub`;
    if (c.type === 'module') {
      app.innerHTML = `<div class="viewer">
        <div class="viewer-bar"><a class="back" href="#parcours-${esc(p.id)}">${SVG_BACK}Fermer</a><span class="t">${esc(c.titre)}</span><a class="alone" href="${esc(c.fichier)}" target="_blank" rel="noopener">Ouvrir seul</a></div>
        <iframe src="${esc(c.fichier)}" title="${esc(c.titre)}" allow="fullscreen; autoplay"></iframe>
      </div>`;
      return;
    }
    const prev = n > 0 ? p.contenus[n - 1] : null;
    const next = n < p.contenus.length - 1 ? p.contenus[n + 1] : null;
    const link = (c2, i, cls, word) => {
      if (!c2) return '';
      const href = isExternal(c2) ? `href="${esc(hrefOf(c2))}" target="_blank" rel="noopener" data-ext="${i}"` : `href="#contenu-${i}-${esc(p.id)}"`;
      return `<a class="${cls}" ${href}><small>${word}</small><b>${esc(c2.titre)}</b></a>`;
    };
    app.innerHTML = `
      <header class="band"><div class="wrap">
        <a class="back" href="#parcours-${esc(p.id)}">${SVG_BACK}${esc(p.titre)}</a>
        <p class="kicker">${TYPE_LABEL[c.type] || 'Contenu'}${c.duree ? `, ${esc(c.duree)}` : ''}</p>
        <h1 class="title">${esc(c.titre)}</h1>
      </div></header>
      <main class="wrap">
        <article class="reader">${contentBody(c)}</article>
        <nav class="pager" aria-label="Contenus du parcours">${link(prev, n - 1, 'prev', 'Précédent')}${link(next, n + 1, 'next', 'Suivant')}</nav>
      </main>`;
  }

  function renderPrivacy() {
    document.title = 'Vos données · LeSacA Hub';
    app.innerHTML = `
      <header class="band"><div class="wrap">
        <a class="back" href="#accueil">${SVG_BACK}Mes parcours</a>
        <h1 class="title">Vos données</h1>
      </div></header>
      <main class="wrap"><article class="reader">${md(catalog.confidentialite || '')}
        <p><a href="confidentialite.html">Politique de confidentialité complète</a></p></article></main>`;
  }

  function renderError() {
    app.innerHTML = `<main class="wrap"><div class="notice" style="margin-top:40px">
      <h2>Les contenus ne se chargent pas</h2>
      <p>LeSacA Hub n'arrive pas à télécharger la liste des parcours. Vérifiez votre connexion internet, puis réessayez.</p>
      <button type="button" class="btn primary" id="retry">Réessayer</button></div></main>`;
    $('#retry').addEventListener('click', boot);
  }

  /* ---------- navigation ---------- */
  function route() {
    if (!catalog) return;
    const h = decodeURIComponent(location.hash.slice(1));
    let m;
    if (h.startsWith('code-')) { pendingCode = h.slice(5); location.replace('#accueil'); return; }
    if ((m = h.match(/^parcours-(.+)$/))) {
      const p = byId(m[1]);
      if (isOpen(p)) renderParcours(p); else { renderHome(); toast('Ce parcours demande un code.'); }
    } else if ((m = h.match(/^contenu-(\d+)-(.+)$/))) {
      const p = byId(m[2]), n = +m[1];
      if (isOpen(p) && p.contenus[n]) renderContent(p, n); else renderHome();
    } else if (h === 'confidentialite') renderPrivacy();
    else renderHome();
    window.scrollTo(0, 0);
    if (pendingCode) { const c = pendingCode; pendingCode = null; applyCode(c); }
  }

  async function applyCode(code) {
    const r = await tryCode(code);
    if (r.err) { openCodeDialog(code, r.err); return; }
    toast(r.already ? `« ${r.p.titre} » est déjà dans votre sac.` : `Parcours ajouté : ${r.p.titre}`);
    location.hash = `parcours-${r.p.id}`;
  }

  /* ---------- fenêtre « ajouter un code » ---------- */
  const dlg = $('#dlg-code'), input = $('#code-input'), err = $('#code-err');
  function openCodeDialog(value = '', message = '') {
    input.value = value; err.textContent = message;
    if (!dlg.open) { try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); } }
    setTimeout(() => input.focus(), 50);
  }
  function closeCodeDialog() { stopScan(); try { dlg.close(); } catch (e) { dlg.removeAttribute('open'); } }
  $('#form-code').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#code-ok'); btn.disabled = true;
    const r = await tryCode(input.value);
    btn.disabled = false;
    if (r.err) { err.textContent = r.err; input.focus(); return; }
    closeCodeDialog();
    toast(r.already ? `« ${r.p.titre} » est déjà dans votre sac.` : `Parcours ajouté : ${r.p.titre}`);
    location.hash = `parcours-${r.p.id}`;
  });
  input.addEventListener('input', () => { err.textContent = ''; });
  $('#code-cancel').addEventListener('click', closeCodeDialog);
  dlg.addEventListener('close', stopScan);

  /* Scanner intégré : seulement si le navigateur sait lire les QR codes (Chrome sur Android) */
  let stream = null, scanTimer = null;
  const canScan = 'BarcodeDetector' in window && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  if (canScan) {
    BarcodeDetector.getSupportedFormats().then((f) => { if (f.includes('qr_code')) $('#scan-btn').hidden = false; }).catch(() => {});
  }
  function codeFromScan(text) {
    try {
      const u = new URL(text);
      const c = u.searchParams.get('code') || (u.hash.startsWith('#code-') ? u.hash.slice(6) : '');
      if (c) return c;
    } catch (e) { /* ce n'est pas une adresse */ }
    return text;
  }
  async function startScan() {
    err.textContent = '';
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    } catch (e) {
      err.textContent = "L'appareil photo n'est pas accessible. Autorisez-le dans les réglages, ou tapez le code à la main.";
      return;
    }
    const video = $('#scan-video');
    video.srcObject = stream;
    $('#scan-box').hidden = false;
    $('#scan-btn').textContent = 'Arrêter le scan';
    try { await video.play(); } catch (e) { /* lecture refusée */ }
    const detector = new BarcodeDetector({ formats: ['qr_code'] });
    scanTimer = setInterval(async () => {
      try {
        const found = await detector.detect(video);
        if (found.length) {
          const code = codeFromScan(found[0].rawValue);
          stopScan();
          input.value = code;
          $('#form-code').requestSubmit();
        }
      } catch (e) { /* image pas encore prête */ }
    }, 300);
  }
  function stopScan() {
    clearInterval(scanTimer); scanTimer = null;
    if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
    const box = $('#scan-box'); if (box) box.hidden = true;
    const b = $('#scan-btn'); if (b) b.textContent = 'Scanner le QR code';
  }
  $('#scan-btn').addEventListener('click', () => (stream ? stopScan() : startScan()));

  /* ---------- retirer un parcours ---------- */
  const dlgRm = $('#dlg-remove');
  let removeId = null;
  $('#form-remove').addEventListener('submit', (e) => {
    e.preventDefault();
    const p = byId(removeId);
    state.ouverts = state.ouverts.filter((x) => x !== removeId);
    state.favoris = state.favoris.filter((x) => x !== removeId);
    delete state.vus[removeId];
    saveState();
    try { dlgRm.close(); } catch (er) { dlgRm.removeAttribute('open'); }
    toast(`Parcours retiré : ${p ? p.titre : ''}`);
    location.hash = 'accueil';
  });
  $('#remove-cancel').addEventListener('click', () => { try { dlgRm.close(); } catch (e) { dlgRm.removeAttribute('open'); } });

  /* ---------- clics délégués ---------- */
  app.addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]');
    if (add) { openCodeDialog(); return; }
    const up = e.target.closest('[data-update]');
    if (up) { updateApp(up); return; }
    const tabBtn = e.target.closest('[data-tab]');
    if (tabBtn) { state.onglet = tabBtn.dataset.tab; saveState(); renderResults(); return; }
    const fav = e.target.closest('[data-fav]');
    if (fav) {
      const id = fav.dataset.fav;
      toggleFav(id);
      const m = location.hash.match(/^#parcours-(.+)$/);
      if (m && decodeURIComponent(m[1]) === id) { renderParcours(byId(id)); $('[data-fav]').focus(); }
      else if ($('#results')) { renderResults(); const again = $(`#results [data-fav="${CSS.escape(id)}"]`); if (again) again.focus(); }
      return;
    }
    const rm = e.target.closest('[data-remove]');
    if (rm) {
      removeId = rm.dataset.remove;
      const p = byId(removeId);
      $('#remove-text').textContent = `« ${p.titre} » disparaîtra de ce téléphone. Pour le retrouver, il faudra de nouveau le code de votre médecin.`;
      try { dlgRm.showModal(); } catch (er) { dlgRm.setAttribute('open', ''); }
      return;
    }
    const ext = e.target.closest('[data-ext]');
    if (ext) {
      const m = location.hash.match(/^#(?:parcours|contenu-\d+)-(.+)$/);
      if (m) { markSeen(m[1], +ext.dataset.ext); setTimeout(route, 400); }
    }
  });

  /* ---------- message bref ---------- */
  let toastTimer = null;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 3800);
  }

  /* ---------- hors connexion : on met en cache tout le catalogue (sauf vidéos) ---------- */
  /* ---------- bouton « mettre à jour » ----------
     1. nouvelle version de l'application (sw.js modifié) : installation puis rechargement ;
     2. sinon : nouveau catalogue, et tous les contenus du cache sont retéléchargés. */
  let updating = false;
  async function updateApp(btn) {
    if (updating) return;
    updating = true;
    btn.classList.add('spin'); btn.disabled = true;
    const done = () => { updating = false; btn.classList.remove('spin'); btn.disabled = false; };
    const before = new Set(visibleAll().map((p) => p.id));
    const beforeDate = catalog.miseAJour;
    if ('serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update();
          if (reg.installing || reg.waiting) {
            toast('Nouvelle version de LeSacA Hub : installation…');
            let gone = false;
            const reload = () => { if (!gone) { gone = true; location.reload(); } };
            navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });
            setTimeout(reload, 6000);
            return;
          }
        }
      } catch (e) { /* hors connexion ou service worker indisponible */ }
    }
    try {
      const res = await fetch('catalog.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error(res.status);
      catalog = await res.json();
    } catch (e) { done(); toast('Pas de connexion. Réessayez quand le téléphone sera connecté.'); return; }
    precacheAll(true);
    const added = visibleAll().filter((p) => !before.has(p.id)).length;
    done();
    renderHome();
    toast(added ? `${plural(added, 'nouveau contenu', 'nouveaux contenus')} dans votre sac.`
      : catalog.miseAJour !== beforeDate ? `Contenus mis à jour le ${catalog.miseAJour}.` : 'LeSacA Hub est à jour.');
  }

  function precacheAll(force = false) {
    if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) return;
    const urls = new Set();
    catalog.parcours.forEach((p) => (p.contenus || []).forEach((c) => {
      if (c.fichier && c.type !== 'video' && c.type !== 'document') urls.add(c.fichier);
      if (c.affiche) urls.add(c.affiche);
      (c.ressources || []).forEach((r) => urls.add(r));
    }));
    navigator.serviceWorker.controller.postMessage({ type: 'precache', urls: [...urls], force });
  }

  /* ---------- démarrage ---------- */
  async function boot() {
    const params = new URLSearchParams(location.search);
    if (params.get('code')) {
      pendingCode = params.get('code');
      params.delete('code');
      const q = params.toString();
      try { history.replaceState(null, '', location.pathname + (q ? `?${q}` : '') + location.hash); } catch (e) { /* rien */ }
    }
    try {
      const res = await fetch('catalog.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error(res.status);
      catalog = await res.json();
    } catch (e) { renderError(); return; }
    route();
    precacheAll();
  }
  window.addEventListener('hashchange', route);
  if ('serviceWorker' in navigator) {
    try {
      navigator.serviceWorker.register('sw.js').catch(() => {});
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (catalog) precacheAll(); });
    } catch (e) { /* service worker indisponible */ }
  }
  boot();
}

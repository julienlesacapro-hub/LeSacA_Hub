/* LeSacA Hub · © 2026 Dr LESACA Julien. Tous droits réservés. Voir LICENSE. */
/* Atelier LeSacA Hub : codes, empreintes et cartes QR. Tout est calculé dans le navigateur. */
{
  'use strict';
  const $ = (s) => document.querySelector(s);
  const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sans I, L, O, 0, 1 : impossibles à confondre
  let catalog = null;
  let lastSvg = '';

  /* Mêmes règles que l'application : majuscules, sans accents, sans espaces ni tirets */
  const normalize = (code) => String(code || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9]/g, '');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  async function sha256hex(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  function randomCode() {
    const v = new Uint32Array(12);
    crypto.getRandomValues(v);
    const chars = [...v].map((n) => ALPHABET[n % ALPHABET.length]).join('');
    return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8)}`;
  }
  function qrSvg(text) {
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  }
  const baseUrl = () => {
    let b = $('#f-base').value.trim() || location.href.replace(/[^/]*$/, '');
    if (!b.endsWith('/')) b += '/';
    return b;
  };

  function cardHTML(titre, code, svg) {
    return `<div class="card">
      <div>
        <div class="hd"><img src="icons/logo-512.png" alt=""><b>LeSacA Hub<span>Votre parcours d'information</span></b></div>
        <div class="pc">Parcours</div>
        <div class="pt">${esc(titre)}</div>
        <div class="cd">${esc(code)}</div>
        <div class="how">Visez le QR code avec l'appareil photo, ou tapez ce code dans LeSacA Hub.</div>
      </div>
      <div class="qr">${svg}</div>
    </div>`;
  }

  async function update() {
    const p = catalog && catalog.parcours.find((x) => x.id === $('#f-parcours').value);
    const raw = $('#f-code').value.trim();
    const n = normalize(raw);
    const st = $('#s-code');
    if (!p || n.length < 4) {
      $('#o-hash').textContent = '—'; $('#o-link').textContent = '—';
      st.textContent = raw ? 'Le code doit compter au moins 4 lettres ou chiffres.' : 'Tapez un code ou générez-en un.';
      st.className = 'status';
      $('#card-slot').innerHTML = ''; lastSvg = '';
      return;
    }
    const h = await sha256hex(`${catalog.sel}:${n}`);
    const owner = catalog.parcours.find((x) => (x.codes || []).includes(h));
    $('#o-hash').textContent = h;
    const link = `${baseUrl()}#code-${raw.toUpperCase().replace(/\s+/g, '')}`;
    $('#o-link').textContent = link;
    if (owner && owner.id === p.id) { st.textContent = 'Ce code est déjà actif pour ce parcours.'; st.className = 'status ok'; }
    else if (owner) { st.textContent = `Attention : ce code ouvre déjà « ${owner.titre} ». Choisissez-en un autre.`; st.className = 'status ko'; }
    else { st.textContent = `Code pas encore actif : copiez l'empreinte dans « codes » du parcours « ${p.titre} », puis publiez catalog.json.`; st.className = 'status'; }
    if (n.length < 8) st.textContent += ' Un code court se devine facilement : 8 caractères au moins sont conseillés.';
    lastSvg = qrSvg(link);
    const card = cardHTML(p.titre, raw.toUpperCase(), lastSvg);
    $('#card-slot').innerHTML = card;
    $('#sheet').innerHTML = card.repeat(+$('#f-count').value);
  }

  async function check() {
    const n = normalize($('#f-check').value);
    const st = $('#s-check');
    if (!catalog || n.length < 4) { st.textContent = ''; st.className = 'status'; return; }
    const h = await sha256hex(`${catalog.sel}:${n}`);
    const p = catalog.parcours.find((x) => (x.codes || []).includes(h));
    st.textContent = p ? `Ce code ouvre « ${p.titre} ».` : 'Ce code n\'ouvre aucun parcours du catalogue actuel.';
    st.className = p ? 'status ok' : 'status ko';
  }

  async function copy(text, btn) {
    const label = btn.textContent;
    try { await navigator.clipboard.writeText(text); btn.textContent = 'Copié'; }
    catch (e) { btn.textContent = 'Copie impossible : sélectionnez le texte'; }
    setTimeout(() => { btn.textContent = label; }, 1800);
  }

  async function boot() {
    $('#f-base').value = location.href.replace(/[^/]*$/, '').replace(/atelier\/?$/, '');
    try {
      catalog = await (await fetch('catalog.json', { cache: 'no-cache' })).json();
    } catch (e) {
      $('#s-code').textContent = 'catalog.json introuvable : ouvrez cette page depuis le dossier de l\'application.';
      $('#s-code').className = 'status ko';
      return;
    }
    $('#f-parcours').innerHTML = catalog.parcours.filter((p) => !p.ouvert)
      .map((p) => `<option value="${esc(p.id)}">${esc(p.titre)}${p.sousTitre ? ` (${esc(p.sousTitre)})` : ''}</option>`).join('');
    ['#f-parcours', '#f-code', '#f-base', '#f-count'].forEach((s) => $(s).addEventListener('input', update));
    $('#f-check').addEventListener('input', check);
    $('#b-gen').addEventListener('click', () => { $('#f-code').value = randomCode(); update(); });
    $('#b-copy-hash').addEventListener('click', (e) => copy($('#o-hash').textContent, e.currentTarget));
    $('#b-print').addEventListener('click', () => { if (lastSvg) window.print(); });
    $('#b-svg').addEventListener('click', () => {
      if (!lastSvg) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([lastSvg], { type: 'image/svg+xml' }));
      a.download = `qr-${normalize($('#f-code').value).toLowerCase()}.svg`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
    $('#f-code').value = randomCode();
    update();
  }
  boot();
}

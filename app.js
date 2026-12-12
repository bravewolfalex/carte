/* Carte — portafoglio carte fedeltà di famiglia.
   Dati: un file JSON in un repo GitHub privato (Contents API). Cache locale per l'uso offline. */
(() => {
  'use strict';

  const CFG_KEY = 'carte.cfg.v1';
  const CACHE_KEY = 'carte.cache.v1';
  const USE_KEY = 'carte.uso.v1';
  const DATA_PATH = 'carte.json';

  const $ = (id) => document.getElementById(id);
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };

  // Campo "Numero sulla carta" e pulsante per modificarlo (creati qui per non toccare index.html).
  $('fCode').insertAdjacentHTML('afterend', '<label for="fNum">Numero sulla carta (facoltativo)</label>' +
    '<input id="fNum" placeholder="Il numero stampato sulla carta" autocomplete="off" inputmode="numeric">');
  $('btnDel').insertAdjacentHTML('beforebegin', '<button class="btn sec" id="btnNum" ' +
    'style="background:#f1f2f4;color:#111;border-color:#e3e5e8;margin-top:8vh"></button>' +
    '<button class="btn sec" id="btnLogo" style="background:#f1f2f4;color:#111;border-color:#e3e5e8"></button>');
  const VERSION = '2026-12-12 · 8';
  $('cfgHint').insertAdjacentHTML('afterend', `<p class="hint">Versione app: ${VERSION}</p>`);
  // Tipi di codice selezionabili che mancano in index.html.
  [['UPC_E', 'UPC-E'], ['CODE_93', 'Code 93'], ['PDF_417', 'PDF417'], ['AZTEC', 'Aztec'], ['DATA_MATRIX', 'Data Matrix']]
    .forEach(([v, t]) => $('fFmt').insertAdjacentHTML('beforeend', `<option value="${v}">${t}</option>`));
  // Pulsanti fotocamera/foto in una barra fissa in basso (raggiungibile col pollice), con icone SVG.
  const ICON = {
    scan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M4 8V6.5A2.5 2.5 0 0 1 6.5 4H8M16 4h1.5A2.5 2.5 0 0 1 20 6.5V8M20 16v1.5a2.5 2.5 0 0 1-2.5 2.5H16M8 20H6.5A2.5 2.5 0 0 1 4 17.5V16"/>' +
      '<path d="M7.5 9v6M10 9v6M12.5 9v6M15 9v6M16.5 9v6" stroke-width="1.6"/></svg>',
    stop: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.5"/></svg>',
    photo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="M21 15.5l-4.8-4.8a1.2 1.2 0 0 0-1.7 0L6 19.5"/></svg>',
  };
  const bar = document.createElement('div'); bar.className = 'scanbar';
  $('btnCam').className = 'scanbtn primary'; $('btnPhoto').className = 'scanbtn';
  $('btnPhoto').innerHTML = `${ICON.photo}<span>Foto</span>`;
  bar.append($('btnCam'), $('btnPhoto'));
  $('add').append(bar);
  $('reader').insertAdjacentHTML('afterend', '<div class="hint" id="scanHint" style="display:none">Tieni la carta a 20–30 cm: il codice si legge da solo appena è a fuoco.</div>');
  function setCamLabel(on) { $('btnCam').innerHTML = on ? `${ICON.stop}<span>Ferma</span>` : `${ICON.scan}<span>Scansiona</span>`; }
  setCamLabel(false);
  $('scanArea').querySelector('.hint:not(#scanHint)').textContent = '"Foto" accetta più screenshot insieme (es. dall\'app Klarna).';
  document.head.insertAdjacentHTML('beforeend', `<style>
    #add { padding-bottom: calc(var(--safe-b) + 110px); }
    #add .row { display: none; }
    .scanbar { position: fixed; left: 16px; right: 16px; bottom: calc(var(--safe-b) + 14px); display: flex; gap: 10px; z-index: 11; }
    .scanbtn { flex: 1; height: 64px; border-radius: 18px; border: 1px solid var(--line); background: var(--panel); color: var(--text);
      font-family: inherit; font-weight: 600; font-size: 15px; display: flex; align-items: center; justify-content: center; gap: 10px;
      box-shadow: 0 6px 20px rgba(0,0,0,.35); }
    .scanbtn.primary { background: var(--accent); border-color: var(--accent); color: #fff; flex: 1.4; }
    .scanbtn svg { width: 26px; height: 26px; flex: none; }
    .scanbtn:active { transform: scale(.97); }
  </style>`);
  const IS_2D = ['QR_CODE', 'PDF_417', 'AZTEC', 'DATA_MATRIX'];

  // ---------- Loghi ----------
  // Sito del negozio -> icona dal servizio favicon di Google. Ordine: sito impostato a mano,
  // negozi noti, tentativo nome.ch/.it/.com (salvato sul telefono). Senza logo resta l'iniziale.
  const LOGO_KEY = 'carte.loghi.v1';
  const KNOWN = {
    'coop city': 'coop-city.ch', 'coop pronto': 'coop-pronto.ch', 'media markt': 'mediamarkt.ch',
    mediamarkt: 'mediamarkt.ch', interdiscount: 'interdiscount.ch', 'ochsner': 'ochsner-sport.ch',
    migros: 'migros.ch', cumulus: 'migros.ch', supercard: 'coop.ch', coop: 'coop.ch', manor: 'manor.ch',
    ikea: 'ikea.com', tigota: 'tigota.it', denner: 'denner.ch', lidl: 'lidl.ch', aldi: 'aldi-suisse.ch',
    fust: 'fust.ch', decathlon: 'decathlon.ch', globus: 'globus.ch', jumbo: 'jumbo.ch', hornbach: 'hornbach.ch',
    bauhaus: 'bauhaus.ch', douglas: 'douglas.ch', mueller: 'mueller.ch', muller: 'mueller.ch',
    sunstore: 'sunstore.ch', amavita: 'amavita.ch', landi: 'landi.ch', volg: 'volg.ch', spar: 'spar.ch',
    esselunga: 'esselunga.it', conad: 'conad.it', carrefour: 'carrefour.it', sephora: 'sephora.it',
    kiko: 'kikocosmetics.com', feltrinelli: 'lafeltrinelli.it', 'h&m': 'hm.com', zara: 'zara.com',
    galaxus: 'galaxus.ch', 'pet food': 'qualipet.ch', qualipet: 'qualipet.ch', fressnapf: 'fressnapf.ch',
  };
  const KNOWN_KEYS = Object.keys(KNOWN).sort((a, b) => b.length - a.length);
  const plain = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const logoUrl = (d) => `https://www.google.com/s2/favicons?domain=${encodeURIComponent(d)}&sz=128`;
  let logoCache = store.get(LOGO_KEY, {});
  const probing = {};

  // Carica l'icona; se è quella generica (16 px) la considera assente.
  const probe = (d) => new Promise((res) => {
    const i = new Image(); const t = setTimeout(() => res(false), 6000);
    i.onload = () => { clearTimeout(t); res(i.naturalWidth > 16); };
    i.onerror = () => { clearTimeout(t); res(false); };
    i.src = logoUrl(d);
  });

  function knownDomain(name) {
    const n = plain(name);
    const k = KNOWN_KEYS.find((key) => n.includes(key));
    return k ? KNOWN[k] : '';
  }

  // Dominio da usare per una carta: stringa, '' = nessun logo, null = ancora da scoprire.
  function logoDomain(c) {
    if (c.site) return c.site === 'none' ? '' : c.site;
    const k = knownDomain(c.name); if (k) return k;
    const key = plain(c.name).trim();
    return key in logoCache ? logoCache[key] : null;
  }

  async function guessDomain(name) {
    const key = plain(name).trim();
    if (key in logoCache || probing[key]) return;
    probing[key] = true;
    const slug = key.split(/\s+/)[0].replace(/[^a-z0-9-]/g, '');
    let found = '';
    if (slug.length >= 3) for (const tld of ['.ch', '.it', '.com']) { if (await probe(slug + tld)) { found = slug + tld; break; } }
    logoCache[key] = found; store.set(LOGO_KEY, logoCache); delete probing[key];
    if (found) render();
  }

  // Riquadro bianco con il logo; se non c'è, iniziale.
  function logoEl(c, size) {
    const box = document.createElement('div'); box.className = 'logo';
    if (size) box.style.cssText = `width:${size}px;height:${size}px;border-radius:${Math.round(size / 4)}px;`;
    else box.classList.add('big'); // logo grande al centro della tessera
    box.textContent = c.name.trim().charAt(0).toUpperCase();
    const d = logoDomain(c);
    if (d === null) guessDomain(c.name);
    if (d) {
      const img = new Image(); img.alt = '';
      img.onload = () => {
        if (img.naturalWidth <= 16) return;
        box.textContent = ''; box.classList.add('has-img');
        box.style.background = `#fff url("${img.src}") center / contain no-repeat content-box`;
        box.closest('.tile')?.classList.add('tile-logo'); // tessera bianca con il logo
      };
      img.src = logoUrl(d);
    }
    return box;
  }

  document.head.insertAdjacentHTML('beforeend', `<style>
    .logo { display: grid; place-items: center; font-weight: 700; font-size: 22px; color: #fff;
      background: rgba(255,255,255,.18); flex: none; overflow: hidden; }
    .logo.has-img { background: #fff; padding: 5px; }
    #showName { display: flex; align-items: center; gap: 10px; }
    #showName .logo { background: #f1f2f4; color: #111; font-size: 16px; }
    #showName .logo.has-img { background: #fff; border: 1px solid #e3e5e8; padding: 3px; }
    .tile { justify-content: center; align-items: center; padding: 10px 10px 28px; }
    .tile .logo.big { position: absolute; inset: 12px 14px 32px; width: auto; height: auto;
      background: transparent; padding: 0; font-size: 48px; border-radius: 0; }
    .tile.tile-logo { background: #fff !important; }
    .tile .nm { position: absolute; left: 10px; right: 10px; bottom: 8px; text-align: center;
      font-size: 13px; -webkit-line-clamp: 1; }
    .tile.tile-logo .nm { color: #444; text-shadow: none; }
  </style>`);
  const longestDigits = (t) => (String(t).match(/\d{6,}/g) || []).sort((a, b) => b.length - a.length)[0] || '';

  let cfg = store.get(CFG_KEY, { owner: 'bravewolfalex', repo: 'carte-dati', token: '', who: '' });
  let data = store.get(CACHE_KEY, { version: 1, cards: [] });
  let usage = store.get(USE_KEY, {});

  // ---------- Formati ----------
  const SCAN_FORMATS = [
    'EAN_13', 'EAN_8', 'UPC_A', 'UPC_E', 'CODE_128', 'CODE_39', 'CODE_93', 'ITF',
    'CODABAR', 'QR_CODE', 'PDF_417', 'AZTEC', 'DATA_MATRIX',
  ];
  const JSB = { EAN_13: 'EAN13', EAN_8: 'EAN8', UPC_A: 'UPC', UPC_E: 'UPCE', CODE_128: 'CODE128',
    CODE_39: 'CODE39', ITF: 'ITF', CODABAR: 'codabar' };
  const LABEL = { EAN_13: 'EAN-13', EAN_8: 'EAN-8', UPC_A: 'UPC-A', UPC_E: 'UPC-E', CODE_128: 'Code 128',
    CODE_39: 'Code 39', CODE_93: 'Code 93', ITF: 'ITF', CODABAR: 'Codabar', QR_CODE: 'QR',
    PDF_417: 'PDF417', AZTEC: 'Aztec', DATA_MATRIX: 'Data Matrix' };

  // Un EAN-13 che inizia con 0 viene letto come UPC-A a 12 cifre (stesse barre): rimetto lo 0 davanti.
  function normalize(code, fmt) {
    if (fmt === 'UPC_A' && /^\d{12}$/.test(code)) return { code: '0' + code, fmt: 'EAN_13' };
    return { code, fmt };
  }

  function guessFormat(code) {
    if (/^\d{13}$/.test(code)) return 'EAN_13';
    if (/^\d{8}$/.test(code)) return 'EAN_8';
    if (/^\d{12}$/.test(code)) return 'UPC_A';
    return 'CODE_128';
  }

  // ---------- GitHub ----------
  const b64enc = (s) => { const b = new TextEncoder().encode(s); let bin = ''; b.forEach((x) => bin += String.fromCharCode(x)); return btoa(bin); };
  const b64dec = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

  class GhError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

  async function gh(method, body) {
    if (!cfg.token) throw new GhError(0, 'Configura il token nelle impostazioni');
    const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${DATA_PATH}`;
    let res;
    try {
      res = await fetch(url, {
        method, cache: 'no-store',
        headers: { Authorization: `Bearer ${cfg.token}`, Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28', ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch { throw new GhError(-1, 'Offline: mostro le carte salvate sul telefono'); }
    if (res.ok) return res.json();
    if (res.status === 404 && method === 'GET') return null;
    const msg = { 401: 'Token non valido o scaduto', 403: 'Token senza permessi su questo repo',
      404: 'Repository non trovato (nome o permessi del token)' }[res.status] || `Errore GitHub ${res.status}`;
    throw new GhError(res.status, msg);
  }

  async function pull() {
    const f = await gh('GET');
    const remote = f ? JSON.parse(b64dec(f.content)) : { version: 1, cards: [] };
    if (!Array.isArray(remote.cards)) remote.cards = [];
    return { remote, sha: f ? f.sha : null };
  }

  // Ogni modifica rilegge il file e applica l'operazione all'ultima versione: niente modifiche perse tra familiari.
  async function mutate(op, message) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const { remote, sha } = await pull();
      const next = op(structuredClone(remote));
      try {
        await gh('PUT', { message, content: b64enc(JSON.stringify(next, null, 2) + '\n'), ...(sha ? { sha } : {}) });
        data = next; store.set(CACHE_KEY, data); render();
        return;
      } catch (e) {
        if (e.status === 409 || e.status === 422) continue; // qualcun altro ha scritto nel frattempo: riprova
        throw e;
      }
    }
    throw new GhError(409, 'Conflitto di salvataggio, riprova');
  }

  async function sync(quiet) {
    if (!cfg.token) { setStatus('Collega GitHub nelle impostazioni ⚙︎', true); return; }
    if (!quiet) setStatus('Aggiorno…');
    try {
      const { remote } = await pull();
      data = remote; store.set(CACHE_KEY, data); render();
      setStatus(`${data.cards.length} carte · aggiornato ${new Date().toLocaleTimeString('it-CH', { hour: '2-digit', minute: '2-digit' })}`);
    } catch (e) { setStatus(e.message, e.status !== -1); }
  }

  // ---------- UI: lista ----------
  function setStatus(t, err) { const s = $('status'); s.textContent = t || ''; s.classList.toggle('err', !!err); }

  function colorFor(name) {
    let h = 0; for (const c of name.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const hue = h % 360;
    return `linear-gradient(135deg, hsl(${hue} 62% 46%), hsl(${(hue + 28) % 360} 62% 34%))`;
  }

  function render() {
    const q = $('search').value.trim().toLowerCase();
    const cards = [...data.cards]
      .filter((c) => !q || c.name.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, 'it', { sensitivity: 'base', numeric: true }));
    const grid = $('grid'); grid.replaceChildren();
    for (const c of cards) {
      const t = document.createElement('button');
      t.className = 'tile'; t.style.background = colorFor(c.name);
      const ini = logoEl(c, 0);
      const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = c.name;
      t.append(ini, nm); t.onclick = () => showCard(c);
      grid.append(t);
    }
    $('search').style.display = data.cards.length > 6 ? '' : 'none';
    $('empty').style.display = data.cards.length ? 'none' : '';
  }

  // ---------- UI: mostra carta ----------
  let wakeLock = null, current = null;

  function drawCode(el, code, fmt) {
    el.replaceChildren();
    let warn = '';
    if (fmt === 'QR_CODE') {
      const qr = qrcode(0, 'L'); qr.addData(code); qr.make(); // livello L: moduli più grandi, più facile da leggere da schermo
      el.innerHTML = qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
      const svg = el.querySelector('svg'); if (svg) { svg.style.width = '72vw'; svg.style.maxWidth = '320px'; }
      return warn;
    }
    if (['PDF_417', 'AZTEC', 'DATA_MATRIX'].includes(fmt)) {
      return `Il formato ${LABEL[fmt]} non si può ridisegnare: alla cassa detta il numero o usa la carta fisica.`;
    }
    let jsb = JSB[fmt];
    if (!jsb) { jsb = 'CODE128'; warn = `Il formato originale (${LABEL[fmt] || fmt}) è mostrato come Code 128: la maggior parte delle casse lo legge.`; }
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    el.append(svg);
    const opts = { format: jsb, displayValue: false, width: 3, height: 130, margin: 12, background: '#ffffff', lineColor: '#000000' };
    try { JsBarcode(svg, code, opts); }
    catch {
      JsBarcode(svg, code, { ...opts, format: 'CODE128' });
      warn = 'Il codice non è valido nel formato salvato: lo mostro come Code 128.';
    }
    svg.removeAttribute('width'); svg.removeAttribute('height'); svg.style.width = '100%';
    return warn;
  }

  async function showCard(c) {
    current = c;
    usage[c.id] = (usage[c.id] || 0) + 1; store.set(USE_KEY, usage);
    const { code, fmt } = normalize(c.code, c.format); // corregge anche le carte già salvate senza lo 0
    $('showName').replaceChildren(logoEl(c, 34), document.createTextNode(c.name));
    const d = logoDomain(c);
    $('btnLogo').textContent = d ? `Logo: ${d} · cambia` : 'Imposta il sito per il logo';
    // Se c'è il numero stampato sulla carta mostro quello; altrimenti il contenuto del codice
    // (nei 2D è grezzo, es. "loca$…", quindi piccolo).
    const is2D = IS_2D.includes(fmt);
    $('showNum').textContent = c.number || code;
    $('showNum').style.cssText = is2D && !c.number ? 'font-size:12px;font-weight:400;letter-spacing:0;color:#888' : '';
    $('btnNum').textContent = 'Modifica carta';
    $('showFmt').textContent = LABEL[fmt] || fmt;
    const w = drawCode($('showCode'), code, fmt);
    $('showWarn').style.display = w ? '' : 'none'; $('showWarn').textContent = w;
    open('show');
    try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {}
  }

  $('btnLogo').onclick = async () => {
    if (!current) return;
    const v = prompt('Sito del negozio per il logo (es. tigota.it). Vuoto = nessun logo.', logoDomain(current) || '');
    if (v === null) return;
    const site = v.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '') || 'none';
    const id = current.id;
    $('btnLogo').disabled = true;
    try {
      await mutate((d) => { const c = d.cards.find((x) => x.id === id); if (c) c.site = site; return d; }, `Logo ${current.name}`);
      const c = data.cards.find((x) => x.id === id);
      if (c) showCard(c);
    } catch (e) { alert(e.message); }
    finally { $('btnLogo').disabled = false; }
  };

  // Modifica: apre il modulo di "Aggiungi" con i dati della carta.
  let editing = null; // { id, code, format } della carta in modifica
  $('btnNum').onclick = async () => {
    if (!current) return;
    const c = current;
    const { code, fmt } = normalize(c.code, c.format);
    await close('show');
    resetForm();
    editing = { id: c.id, code, format: fmt };
    $('fName').value = c.name; $('fCode').value = code; $('fNum').value = c.number || '';
    $('fFmt').value = $('fFmt').querySelector(`option[value="${fmt}"]`) ? fmt : 'AUTO';
    $('add').querySelector('h2').textContent = 'Modifica carta';
    open('add');
  };

  $('btnDel').onclick = async () => {
    if (!current || !confirm(`Eliminare "${current.name}" per tutta la famiglia?`)) return;
    const id = current.id, name = current.name;
    $('btnDel').disabled = true;
    try {
      await mutate((d) => { d.cards = d.cards.filter((c) => c.id !== id); return d; }, `Rimuovi ${name}`);
      close('show'); setStatus(`"${name}" eliminata`);
    } catch (e) { alert(e.message); }
    finally { $('btnDel').disabled = false; }
  };

  // ---------- UI: aggiungi ----------
  let scanner = null, fileQueue = [], queueTotal = 0;

  function getScanner() {
    if (!scanner) {
      scanner = new Html5Qrcode('reader', {
        verbose: false,
        formatsToSupport: SCAN_FORMATS.map((f) => Html5QrcodeSupportedFormats[f]).filter((x) => x !== undefined),
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
      });
    }
    return scanner;
  }

  function fillFromScan(text, fmt) {
    ({ code: text, fmt } = normalize(text, fmt));
    $('fCode').value = text;
    $('fFmt').value = $('fFmt').querySelector(`option[value="${fmt}"]`) ? fmt : 'AUTO';
    $('fFmt').dataset.scanned = fmt || '';
    if (IS_2D.includes(fmt) && !$('fNum').value) $('fNum').value = longestDigits(text);
    if (navigator.vibrate) navigator.vibrate(60);
    $('fName').focus();
  }

  async function stopCam() {
    if (scanner && scanner.isScanning) { try { await scanner.stop(); } catch {} }
    $('reader').style.display = 'none';
    $('scanHint').style.display = 'none';
    setCamLabel(false);
  }

  // Messa a fuoco: sugli iPhone la fotocamera principale non mette a fuoco sotto ~15-20 cm e il browser
  // non passa alla macro. Con risoluzione alta e zoom 2x si tiene la carta più lontana: fuoco immediato.
  async function tuneCamera(sc) {
    try {
      const caps = sc.getRunningTrackCapabilities() || {};
      const adv = {};
      if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) adv.focusMode = 'continuous';
      if (caps.zoom && caps.zoom.max >= 1.5) adv.zoom = Math.min(caps.zoom.max, Math.max(caps.zoom.min || 1, 2));
      if (Object.keys(adv).length) await sc.applyVideoConstraints({ advanced: [adv] });
    } catch {}
  }

  $('btnCam').onclick = async () => {
    if (scanner && scanner.isScanning) { await stopCam(); return; } // secondo tocco: ferma
    await stopCam();
    $('reader').style.display = 'block';
    $('scanHint').style.display = 'block';
    setCamLabel(true);
    try {
      const sc = getScanner();
      await sc.start(
        { facingMode: 'environment' },
        {
          fps: 20,
          qrbox: (w, h) => ({ width: Math.floor(w * 0.9), height: Math.floor(Math.min(h * 0.6, w * 0.55)) }),
          videoConstraints: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
        },
        async (text, res) => { await stopCam(); fillFromScan(text, res?.result?.format?.formatName); },
        () => {},
      );
      tuneCamera(sc);
    } catch (e) { await stopCam(); alert('Fotocamera non disponibile: ' + (e?.message || e) + '\nUsa "Foto" o scrivi il numero.'); }
  };

  $('btnPhoto').onclick = () => $('fileIn').click();
  $('fileIn').onchange = async (ev) => {
    await stopCam();
    fileQueue = [...ev.target.files]; queueTotal = fileQueue.length; ev.target.value = '';
    nextFromQueue();
  };

  async function decodeFile(file) {
    const s = getScanner();
    const r = await s.scanFileV2(file, false);
    return { text: r.decodedText, fmt: r.result?.format?.formatName };
  }

  async function nextFromQueue() {
    resetForm(false);
    const info = $('queueInfo');
    if (!fileQueue.length) { info.style.display = 'none'; $('btnSkip').style.display = 'none'; queueTotal = 0; return; }
    const file = fileQueue.shift();
    const n = queueTotal - fileQueue.length;
    info.style.display = 'block'; $('btnSkip').style.display = queueTotal > 1 ? '' : 'none';
    info.textContent = `Foto ${n} di ${queueTotal}: leggo il codice…`;
    try {
      const { text, fmt } = await decodeFile(file);
      fillFromScan(text, fmt);
      info.textContent = `Foto ${n} di ${queueTotal}: codice letto. Dai un nome alla carta.`;
    } catch {
      info.textContent = `Foto ${n} di ${queueTotal}: nessun codice trovato. Scrivi il numero o salta.`;
    }
  }
  $('btnSkip').onclick = () => nextFromQueue();

  function resetForm(full = true) {
    $('fName').value = ''; $('fCode').value = ''; $('fNum').value = ''; $('fFmt').value = 'AUTO'; $('fFmt').dataset.scanned = '';
    if (full) { editing = null; $('add').querySelector('h2').textContent = 'Nuova carta'; }
    if (full) { fileQueue = []; queueTotal = 0; $('queueInfo').style.display = 'none'; $('btnSkip').style.display = 'none'; }
  }

  $('btnSave').onclick = async () => {
    const name = $('fName').value.trim();
    const code = $('fCode').value.trim();
    const number = $('fNum').value.trim();
    if (!name || !code) { alert('Servono nome e codice'); return; }
    let fmt = $('fFmt').value;
    // Automatico: tipo riconosciuto dalla scansione; se il codice non è cambiato, il tipo di prima; altrimenti dedotto.
    if (fmt === 'AUTO') fmt = $('fFmt').dataset.scanned || (editing && code === editing.code ? editing.format : guessFormat(code));
    if (editing) {
      const id = editing.id;
      $('btnSave').disabled = true; $('btnSave').textContent = 'Salvo…';
      try {
        await mutate((d) => {
          const c = d.cards.find((x) => x.id === id);
          if (c) {
            Object.assign(c, { name, code, format: fmt, updated: new Date().toISOString() });
            if (number) c.number = number; else delete c.number;
          }
          return d;
        }, `Modifica ${name}`);
        setStatus(`"${name}" modificata`);
        resetForm(); await close('add');
        const c = data.cards.find((x) => x.id === id);
        if (c) showCard(c);
      } catch (e) { alert(e.message); }
      finally { $('btnSave').disabled = false; $('btnSave').textContent = 'Salva'; }
      return;
    }
    const card = { id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random(),
      name, code, ...(number ? { number } : {}), format: fmt, added: new Date().toISOString(), by: cfg.who || '' };
    $('btnSave').disabled = true; $('btnSave').textContent = 'Salvo…';
    try {
      await mutate((d) => { d.cards.push(card); return d; }, `Aggiungi ${name}`);
      setStatus(`"${name}" aggiunta`);
      if (fileQueue.length) nextFromQueue(); else { resetForm(); close('add'); }
    } catch (e) { alert(e.message); }
    finally { $('btnSave').disabled = false; $('btnSave').textContent = 'Salva'; }
  };

  // ---------- Impostazioni ----------
  function openSettings() {
    $('sOwner').value = cfg.owner; $('sRepo').value = cfg.repo; $('sToken').value = cfg.token; $('sWho').value = cfg.who || '';
    $('cfgHint').textContent = '';
    open('settings');
  }
  $('btnSaveCfg').onclick = async () => {
    cfg = { owner: $('sOwner').value.trim(), repo: $('sRepo').value.trim(), token: $('sToken').value.trim(), who: $('sWho').value.trim() };
    store.set(CFG_KEY, cfg);
    $('cfgHint').textContent = 'Verifico…';
    try {
      const { remote } = await pull();
      data = remote; store.set(CACHE_KEY, data); render();
      $('cfgHint').textContent = `Collegato ✓ (${remote.cards.length} carte)`;
      setTimeout(() => close('settings'), 700);
      setStatus(`${data.cards.length} carte`);
    } catch (e) { $('cfgHint').textContent = '✕ ' + e.message; }
  };

  // ---------- Navigazione ----------
  let reloadPending = false;
  function open(id) { $(id).classList.add('open'); document.body.style.overflow = 'hidden'; }
  async function close(id) {
    $(id).classList.remove('open'); document.body.style.overflow = '';
    if (id === 'add') { await stopCam(); resetForm(); }
    if (id === 'show') { try { await wakeLock?.release(); } catch {} wakeLock = null; current = null; }
    if (reloadPending && !document.querySelector('.sheet.open')) location.reload();
  }
  document.querySelectorAll('[data-close]').forEach((b) => b.onclick = () => close(b.dataset.close));
  $('btnAdd').onclick = () => { if (!cfg.token) return openSettings(); resetForm(); open('add'); };
  $('btnSettings').onclick = openSettings;
  $('btnSync').onclick = () => sync(false);
  $('search').oninput = render;
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(true); });

  // Aggiornamenti: controlla una nuova versione a ogni apertura e ricarica appena è installata
  // (non a metà di un'operazione: aspetta che i pannelli siano chiusi).
  if ('serviceWorker' in navigator && isSecureContext) {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    }).catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloadPending) return;
      reloadPending = true;
      if (!document.querySelector('.sheet.open')) location.reload();
    });
  }

  render();
  if (!cfg.token) openSettings(); else sync(false);

  // Per i test automatici
  window.__carte = { get data() { return data; }, guessFormat, drawCode };
})();

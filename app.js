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
  $('fCode').insertAdjacentHTML('afterend', '<label for="fNum">Numero sulla carta (facoltativo, per i QR)</label>' +
    '<input id="fNum" placeholder="Il numero stampato sulla carta" autocomplete="off" inputmode="numeric">');
  $('btnDel').insertAdjacentHTML('beforebegin', '<button class="btn sec" id="btnNum" ' +
    'style="background:#f1f2f4;color:#111;border-color:#e3e5e8;margin-top:8vh"></button>');
  const IS_2D = ['QR_CODE', 'PDF_417', 'AZTEC', 'DATA_MATRIX'];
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
      .sort((a, b) => (usage[b.id] || 0) - (usage[a.id] || 0) || a.name.localeCompare(b.name, 'it'));
    const grid = $('grid'); grid.replaceChildren();
    for (const c of cards) {
      const t = document.createElement('button');
      t.className = 'tile'; t.style.background = colorFor(c.name);
      const ini = document.createElement('div'); ini.className = 'ini'; ini.textContent = c.name.trim().charAt(0).toUpperCase();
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
    $('showName').textContent = c.name;
    // Se c'è il numero stampato sulla carta mostro quello; altrimenti il contenuto del codice
    // (nei 2D è grezzo, es. "loca$…", quindi piccolo).
    const is2D = IS_2D.includes(fmt);
    $('showNum').textContent = c.number || code;
    $('showNum').style.cssText = is2D && !c.number ? 'font-size:12px;font-weight:400;letter-spacing:0;color:#888' : '';
    $('btnNum').style.display = is2D ? '' : 'none';
    $('btnNum').textContent = c.number ? 'Modifica numero sulla carta' : 'Imposta numero sulla carta';
    $('showFmt').textContent = LABEL[fmt] || fmt;
    const w = drawCode($('showCode'), code, fmt);
    $('showWarn').style.display = w ? '' : 'none'; $('showWarn').textContent = w;
    open('show');
    try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {}
  }

  $('btnNum').onclick = async () => {
    if (!current) return;
    const v = prompt('Numero stampato sulla carta (lascia vuoto per toglierlo)', current.number || longestDigits(current.code));
    if (v === null) return;
    const id = current.id, number = v.trim();
    $('btnNum').disabled = true;
    try {
      await mutate((d) => {
        const c = d.cards.find((x) => x.id === id);
        if (c) { if (number) c.number = number; else delete c.number; }
        return d;
      }, `Numero carta ${current.name}`);
      const c = data.cards.find((x) => x.id === id);
      if (c) showCard(c);
    } catch (e) { alert(e.message); }
    finally { $('btnNum').disabled = false; }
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
    $('fNum').value = IS_2D.includes(fmt) ? longestDigits(text) : '';
    if (navigator.vibrate) navigator.vibrate(60);
    $('fName').focus();
  }

  async function stopCam() {
    if (scanner && scanner.isScanning) { try { await scanner.stop(); } catch {} }
    $('reader').style.display = 'none';
  }

  $('btnCam').onclick = async () => {
    await stopCam();
    $('reader').style.display = 'block';
    try {
      await getScanner().start(
        { facingMode: 'environment' },
        { fps: 12, qrbox: (w, h) => ({ width: Math.floor(w * 0.9), height: Math.floor(Math.min(h * 0.6, w * 0.55)) }) },
        async (text, res) => { await stopCam(); fillFromScan(text, res?.result?.format?.formatName); },
        () => {},
      );
    } catch (e) { $('reader').style.display = 'none'; alert('Fotocamera non disponibile: ' + (e?.message || e) + '\nUsa "Da foto" o scrivi il numero.'); }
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
    if (full) { fileQueue = []; queueTotal = 0; $('queueInfo').style.display = 'none'; $('btnSkip').style.display = 'none'; }
  }

  $('btnSave').onclick = async () => {
    const name = $('fName').value.trim();
    const code = $('fCode').value.trim();
    const number = $('fNum').value.trim();
    if (!name || !code) { alert('Servono nome e codice'); return; }
    let fmt = $('fFmt').value;
    if (fmt === 'AUTO') fmt = $('fFmt').dataset.scanned || guessFormat(code);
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
  function open(id) { $(id).classList.add('open'); document.body.style.overflow = 'hidden'; }
  async function close(id) {
    $(id).classList.remove('open'); document.body.style.overflow = '';
    if (id === 'add') { await stopCam(); resetForm(); }
    if (id === 'show') { try { await wakeLock?.release(); } catch {} wakeLock = null; current = null; }
  }
  document.querySelectorAll('[data-close]').forEach((b) => b.onclick = () => close(b.dataset.close));
  $('btnAdd').onclick = () => { if (!cfg.token) return openSettings(); resetForm(); open('add'); };
  $('btnSettings').onclick = openSettings;
  $('btnSync').onclick = () => sync(false);
  $('search').oninput = render;
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(true); });

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

  render();
  if (!cfg.token) openSettings(); else sync(false);

  // Per i test automatici
  window.__carte = { get data() { return data; }, guessFormat, drawCode };
})();

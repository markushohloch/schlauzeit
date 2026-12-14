'use strict';
{
const VERSION = '2026-12-14T19:06:38'; // setzt version.mjs bei jedem Commit
const app = document.getElementById('app');
const LAGER = 'schlauzeit.v1';
const ZIEL = 3; // so oft richtig in Folge, dann sitzt eine Aufgabe
const FARBEN = ['#ffd23f', '#ff9b85', '#9be0b8', '#b9c8ff'];

/* ---------- Helfer ---------- */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fett = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const mische = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
let aufStart = false; // nur auf Startseiten wird „neue Version“ angezeigt
const $ = (s, e = app) => e.querySelector(s);
const $$ = (s, e = app) => [...e.querySelectorAll(s)];
const zeige = html => { aufStart = false; app.innerHTML = html; scrollTo(0, 0); };
const ZURUECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4l-8 8 8 8"/></svg>';
const STERN = '<path d="M12 1.8l3.1 6.5 7.1.9-5.2 4.9 1.3 7.1L12 17.8l-6.3 3.4L7 14.1 1.8 9.2l7.1-.9z"/>';

/* ---------- Speicher (nur auf diesem Gerät) ---------- */
let lager = { aktiv: null, profile: [] };
try { lager = JSON.parse(localStorage.getItem(LAGER)) || lager; } catch {}
const sichern = () => { try { localStorage.setItem(LAGER, JSON.stringify(lager)); } catch {} };
const ich = () => lager.profile.find(p => p.id === lager.aktiv);
const standVon = t => ((ich().stand ??= {})[t.id] ??= {});

/* ---------- Themen ---------- */
let themen = [], thema = null;
const bilder = {};
const bildVon = name => bilder[`${thema.id}/${name}`];
const hole = async (u, art) => { const r = await fetch(u); if (!r.ok) throw new Error(u); return r[art](); };
async function ladeThema(id) {
  const t = await hole(`themen/${id}/thema.json`, 'json');
  // aus jeder Vokabel wird eine Aufgabe, dazu je Kapitel einmal „Paare finden“
  for (const k of t.kapitel) if (k.vokabeln) {
    t.aufgaben.push(...k.vokabeln.map(([en, de, satz, auch]) => ({ id: 'v:' + en, k: k.id, typ: 'vokabel', en, de, satz, auch: auch || [] })));
    t.aufgaben.push({ id: 'p:' + k.id, k: k.id, typ: 'paare', paare: k.vokabeln.map(v => [v[0], v[1]]) });
  }
  const namen = new Set(t.aufgaben.filter(a => a.bild).map(a => a.bild));
  if (t.karte) namen.add(t.karte);
  await Promise.all([...namen].map(async n => { bilder[`${id}/${n}`] = await hole(`themen/${id}/${n}`, 'text'); }));
  return t;
}
const fortschritt = kId => {
  const s = standVon(thema), a = thema.aufgaben.filter(x => x.k === kId);
  return a.length ? Math.round(100 * a.reduce((n, x) => n + Math.min(ZIEL, s[x.id]?.b || 0), 0) / (ZIEL * a.length)) : 0;
};
// Schwache und lange nicht geübte Aufgaben zuerst, mit etwas Zufall
const waehle = (liste, n) => {
  const s = standVon(thema), jetzt = Date.now();
  return liste.map(a => {
    const x = s[a.id], frisch = x?.b && jetzt - x.t < 20 * 6e4;
    return [(x?.b || 0) * 2 + (frisch ? 4 : 0) + Math.random() * 2.5, a];
  }).sort((p, q) => p[0] - q[0]).slice(0, n).map(p => p[1]);
};
function merke(a, wert) {
  const s = standVon(thema), x = s[a.id] ??= { b: 0, t: 0 };
  x.b = wert >= .99 ? Math.min(5, x.b + 1) : wert >= .6 ? x.b : 0;
  x.t = Date.now();
  const plus = Math.round(10 * wert);
  ich().punkte = (ich().punkte || 0) + plus;
  sichern();
  return plus;
}

/* ---------- Aussprache: MP3 je Vokabel, sonst Sprachausgabe des Geräts ---------- */
const spieler = new Audio();
const tonDatei = en => `themen/${thema.id}/audio/${en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.mp3`;
const vorlesen = en => {
  if (!('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(en.replace(/\(.*?\)|…/g, '').replace(/\bsth\b/g, 'something').replace(/\bsb\b/g, 'somebody'));
  u.lang = thema.sprache || 'en-US';
  speechSynthesis.speak(u);
};
const sprechen = en => {
  if (!thema.audio) return vorlesen(en);
  spieler.src = tonDatei(en);
  spieler.play().catch(e => { if (e.name !== 'AbortError') vorlesen(en); });
};
// Aufnahmen nach und nach holen, damit sie auch offline da sind
async function tonVorladen() {
  if (!thema.audio || !navigator.serviceWorker?.controller) return;
  const dateien = thema.kapitel.flatMap(k => (k.vokabeln || []).map(v => tonDatei(v[0])));
  try { for (const d of dateien) if (!await caches.match(d)) await fetch(d); } catch {}
}
const ton = en => `<button class="ton" type="button" data-ton="${esc(en)}" aria-label="${esc(en)} anhören"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 8.500a5 5 0 0 1 0 7M18.500 6a8.500 8.500 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>`;
app.addEventListener('click', e => { const b = e.target.closest('[data-ton]'); if (b) sprechen(b.dataset.ton); });

/* ---------- Neue Version ---------- */
let neueVersion = false, geprueft = 0;
const startseite = () => { aufStart = true; versionHinweis(); versionPruefen(); };
async function versionPruefen() {
  if (Date.now() - geprueft < 6e4) return;
  geprueft = Date.now();
  try {
    const r = await fetch('version.json?neu=' + Date.now(), { cache: 'no-store' });
    if (r.ok) neueVersion = (await r.json()).version !== VERSION;
  } catch {} // offline
  versionHinweis();
}
function versionHinweis() {
  if (!aufStart || !neueVersion || $('#neuv')) return;
  app.insertAdjacentHTML('afterbegin', '<div class="neuv" role="status"><span>Es gibt eine neue Version.</span><button id="neuv">Aktualisieren</button></div>');
  $('#neuv').onclick = async () => {
    $('#neuv').disabled = true;
    $('#neuv').textContent = 'Lädt …';
    try { // Programmdateien am Cache vorbei holen, dann neu starten; der Lernstand liegt woanders
      const c = await caches.open('schlauzeit');
      await Promise.all(['./', 'index.html', 'app.css', 'app.js', 'themen/index.json'].map(async u => {
        const r = await fetch(u + '?neu=' + Date.now(), { cache: 'no-store' });
        if (r.ok) await c.put(u, r);
      }));
    } catch {}
    location.reload();
  };
}
// Vom Home-Bildschirm zurückgekehrt: die App lädt dann nicht neu
document.addEventListener('visibilitychange', () => { if (!document.hidden && aufStart) versionPruefen(); });

/* ---------- Profile ---------- */
function profile() {
  thema = null;
  if (!lager.profile.length) return neuesProfil();
  zeige(`<h1>Wer lernt heute?</h1>
    <div style="margin-top:16px">${lager.profile.map(p => `<button class="zeile" data-id="${esc(p.id)}"><span class="kopfbild" style="background:${esc(p.farbe)}">${esc(p.name[0].toUpperCase())}</span><span><b>${esc(p.name)}</b><span>${esc(p.stufe)}. Klasse, ${p.punkte || 0} Punkte</span></span></button>`).join('')}</div>
    <div class="unten"><button class="neben" id="neu">Neues Profil</button></div>`);
  startseite();
  $$('[data-id]').forEach(b => b.onclick = () => { lager.aktiv = b.dataset.id; sichern(); auswahl(); });
  $('#neu').onclick = neuesProfil;
}
function neuesProfil() {
  zeige(`${lager.profile.length ? `<div class="kopf"><button class="rund" id="zur" aria-label="Zurück">${ZURUECK}</button><span></span></div>` : ''}
    <h1>Hallo! Wie heißt du?</h1>
    <form class="blatt" style="flex:none"><label for="name">Dein Name</label><input type="text" id="name" maxlength="20" autocomplete="off" required>
    <label for="stufe">Deine Klasse</label><select id="stufe">${[5, 6, 7, 8, 9, 10, 11, 12, 13].map(n => `<option${n === 6 ? ' selected' : ''}>${n}</option>`).join('')}</select>
    <button class="haupt">Los geht’s</button></form>
    <p>Dein Name und dein Lernstand bleiben auf diesem Gerät.</p>`);
  if ($('#zur')) $('#zur').onclick = profile;
  $('form').onsubmit = e => {
    e.preventDefault();
    const name = $('#name').value.trim();
    if (!name) return;
    const id = 'p' + Date.now();
    lager.profile.push({ id, name, stufe: +$('#stufe').value, farbe: FARBEN[lager.profile.length % FARBEN.length], punkte: 0, stand: {} });
    lager.aktiv = id;
    sichern();
    navigator.storage?.persist?.();
    auswahl();
  };
}

/* ---------- Themenauswahl ---------- */
function auswahl() {
  thema = null;
  const p = ich(), meine = themen.filter(t => t.stufe === p.stufe), andere = themen.filter(t => t.stufe !== p.stufe);
  const z = t => `<button class="zeile" data-t="${esc(t.id)}"><span class="kopfbild" style="background:${esc(t.farbe)}">${esc(t.fach[0])}</span><span><b>${esc(t.titel)}</b><span>${esc(t.fach)}, ${esc(t.stufe)}. Klasse</span></span></button>`;
  zeige(`<div class="kopf"><button class="rund" id="zur" aria-label="Profil wechseln">${ZURUECK}</button><span></span><span class="punkte">${p.punkte || 0} Punkte</span></div>
    <h1>Hallo ${esc(p.name)}, was üben wir?</h1>
    <div style="margin-top:16px">${meine.map(z).join('') || `<p>Für die ${esc(p.stufe)}. Klasse gibt es noch kein Thema.</p>`}</div>
    ${andere.length ? `<h2>Andere Klassen</h2>${andere.map(z).join('')}` : ''}
    <div class="unten"><button class="link" id="weg">Profil löschen</button></div>`);
  startseite();
  $('#zur').onclick = profile;
  $('#weg').onclick = () => {
    if (!confirm(`Profil „${p.name}“ mit allen Punkten löschen?`)) return;
    lager.profile = lager.profile.filter(x => x !== p);
    lager.aktiv = null;
    sichern();
    profile();
  };
  $$('[data-t]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    try { thema = await ladeThema(b.dataset.t); } catch { b.disabled = false; alert('Das Thema konnte nicht geladen werden. Bist du online?'); return; }
    start();
    tonVorladen();
  });
}

/* ---------- Startseite eines Themas ---------- */
const bunteRunde = () => runde(waehle(thema.aufgaben.filter(a => a.typ !== 'offen'), 10), { nochmal: bunteRunde });
function start() {
  const wort = thema.loesungswoerter?.length && thema.aufgaben.filter(a => a.typ === 'wf').length >= 8;
  const paare = thema.aufgaben.filter(a => a.typ === 'paare');
  const nav = `${thema.karte ? `<div class="karte">${bildVon(thema.karte)}</div>`
      : `<div style="margin-top:16px">${thema.kapitel.map(k => `<button class="zeile" data-k="${esc(k.id)}"><span style="flex:1"><b>${esc(k.titel)}</b></span><span class="pz"></span></button>`).join('')}</div>`}`;
  const knoepfe = `<div class="unten" style="margin:0;padding:0"><button class="haupt" id="mix">Bunte Runde starten</button></div>
    <div class="reihe">${wort ? '<button class="neben" id="wort">Lösungs&shy;wort</button>' : ''}${paare.length ? '<button class="neben" id="paar">Paare finden</button>' : ''}<button class="neben" id="probe">Probe&shy;arbeit</button></div>`;
  zeige(`<div class="kopf"><button class="rund" id="zur" aria-label="Zurück">${ZURUECK}</button><b>${esc(thema.titel)}</b><span class="punkte">${ich().punkte || 0} Punkte</span></div>
    ${thema.karte ? nav + knoepfe : '<div style="height:12px"></div>' + knoepfe + nav}`);
  startseite();
  $('#zur').onclick = auswahl;
  $$('[data-k]').forEach(g => {
    const k = thema.kapitel.find(x => x.id === g.dataset.k), p = fortschritt(k.id);
    g.style.setProperty('--p', p + '%');
    if ($('.pz', g)) $('.pz', g).textContent = p + ' %';
    g.onclick = () => kapitel(k);
    if (g.tagName !== 'g') return;
    g.setAttribute('role', 'button');
    g.setAttribute('tabindex', 0);
    g.setAttribute('aria-label', `${k.titel}, ${p} Prozent`);
    g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); kapitel(k); } };
  });
  $('#mix').onclick = bunteRunde;
  if (wort) $('#wort').onclick = loesungswort;
  const paarRunde = () => runde(waehle(paare, 3), { nochmal: paarRunde });
  if (paare.length) $('#paar').onclick = paarRunde;
  $('#probe').onclick = probearbeit;
}
function kapitel(k) {
  const a = thema.aufgaben.filter(x => x.k === k.id), offen = a.filter(x => x.typ === 'offen'), p = fortschritt(k.id);
  const zurueck = () => kapitel(k);
  const ueben = () => runde(waehle(a.filter(x => x.typ !== 'offen'), 8), { zurueck, nochmal: ueben });
  zeige(`<div class="kopf"><button class="rund" id="zur" aria-label="Zurück">${ZURUECK}</button><div class="balken"><i style="width:${p}%"></i></div><b>${p} %</b></div>
    <h1>${esc(k.titel)}</h1>
    <section class="blatt">${k.vokabeln ? `<h2>${k.vokabeln.length} Vokabeln</h2><p class="art">${esc(k.quelle || '')}</p><ul class="fakten">${k.vokabeln.map(([en, de]) => `<li class="vok">${ton(en)}<span><b lang="en">${esc(en)}</b><br>${esc(de)}</span></li>`).join('')}</ul>` : ''}${k.fakten ? `<h2>Das musst du wissen</h2><ul class="fakten">${k.fakten.map(f => `<li>${fett(f)}</li>`).join('')}${(k.zusatz || []).map(f => `<li><span class="zusatz">Zusatzwissen</span> ${fett(f)}</li>`).join('')}</ul>` : ''}</section>
    <div class="unten" style="margin:0;padding:0"><button class="haupt" id="los">Üben</button>${offen.length ? '<button class="neben" id="offen">In eigenen Worten erklären</button>' : ''}</div>`);
  $('#zur').onclick = start;
  $('#los').onclick = ueben;
  if (offen.length) $('#offen').onclick = () => runde(mische(offen), { zurueck });
}

/* ---------- Runde ---------- */
function probearbeit() {
  // reihum über alle Kapitel: 12 geschlossene und 3 offene Aufgaben
  const zu = thema.aufgaben.filter(a => !['offen', 'paare'].includes(a.typ));
  const jeKapitel = mische(thema.kapitel).map(k => mische(zu.filter(a => a.k === k.id)));
  const wahl = [];
  for (let i = 0; wahl.length < 12 && i < 12; i++) for (const l of jeKapitel) if (l[i] && wahl.length < 12) wahl.push(l[i]);
  runde([...mische(wahl), ...mische(thema.aufgaben.filter(a => a.typ === 'offen')).slice(0, 3)], { probe: true, nochmal: probearbeit });
}
function runde(aufgaben, opt) {
  const zurueck = opt.zurueck || start, schlange = [...aufgaben], ergebnis = [], wiederholt = new Set();
  let i = 0, punkte = 0;
  const naechste = () => {
    if (i >= schlange.length) return abschluss(ergebnis, punkte, { ...opt, zurueck });
    const a = schlange[i];
    zeige(`<div class="kopf"><button class="rund" id="zur" aria-label="Runde beenden">${ZURUECK}</button><div class="balken"><i style="width:${100 * i / schlange.length}%"></i></div><b>${i + 1}/${schlange.length}</b></div><section class="blatt" id="blatt"></section>`);
    $('#zur').onclick = () => { if (!opt.probe || confirm('Probearbeit abbrechen?')) zurueck(); };
    const blatt = $('#blatt');
    ARTEN[a.typ](a, blatt, (wert, deine, richtig) => {
      const erstesMal = !wiederholt.has(a.id), gut = wert >= .99;
      let plus = 0;
      if (erstesMal) { plus = merke(a, wert); punkte += plus; ergebnis.push({ a, wert, deine, richtig }); }
      i++;
      if (opt.probe) return naechste();
      if (!gut && erstesMal && a.typ !== 'offen') { wiederholt.add(a.id); schlange.push(a); }
      blatt.insertAdjacentHTML('beforeend', `<div class="echo ${wert >= .6 ? 'r' : 'f'}" role="status"><b>${gut ? mische(['Richtig!', 'Stimmt!', 'Super!'])[0] : wert >= .6 ? 'Fast!' : a.typ === 'offen' ? 'Lies die Lösung nochmal durch' : 'Noch nicht'}${plus ? ` +${plus}` : ''}</b>${!gut && richtig && a.typ !== 'offen' ? `<p>${a.typ === 'bild' ? esc(richtig) : a.typ === 'wf' ? `Die Aussage ist <b>${esc(richtig)}</b>.` : `Richtig ist: <b>${esc(richtig)}</b>`}</p>` : ''}${a.erkl ? `<p>${a.zusatz ? '<span class="zusatz">Zusatzwissen</span> ' : ''}${fett(a.erkl)}</p>` : ''}</div><button class="haupt" id="weiter">Weiter</button>`);
      $('#weiter').onclick = naechste;
      $('#weiter').scrollIntoView({ block: 'end' });
    }, !!opt.probe);
  };
  naechste();
}
const titelVon = a => a.typ === 'vokabel' ? `${a.en} = ${a.de}` : a.typ === 'bild' ? a.frage || 'Beschrifte das Bild' : a.frage || a.text?.replace(/\{.+?\}/g, '___') || 'Finde die Paare';
function abschluss(ergebnis, punkte, opt) {
  const q = ergebnis.reduce((s, e) => s + e.wert, 0) / ergebnis.length, f = ergebnis.filter(e => e.wert < .99);
  const n = q >= .9 ? 3 : q >= .65 ? 2 : q >= .35 ? 1 : 0;
  zeige(`<div class="sterne" role="img" aria-label="${n} von 3 Sternen">${[1, 2, 3].map(x => `<svg viewBox="0 0 24 24" class="${x <= n ? 'an' : ''}">${STERN}</svg>`).join('')}</div>
    <h1 class="mitte">${esc(opt.titel || (n === 3 ? 'Das sitzt!' : n === 2 ? 'Gut gemacht!' : 'Dranbleiben, das wird!'))}</h1>
    <p class="mitte">${Math.round(q * 100)} % richtig, ${punkte} Punkte dazu</p>
    ${f.length ? `<section class="blatt" style="flex:none"><h2>Schau dir das nochmal an</h2>${f.map(({ a, deine, richtig }) => `<div class="fehler"><p><b>${fett(titelVon(a))}</b></p>${deine && a.typ !== 'wf' ? `<p>Deine Antwort: ${esc(deine)}</p>` : ''}${richtig && a.typ !== 'vokabel' ? `<p>${a.typ === 'wf' ? `Die Aussage ist ${esc(richtig)}.` : (a.typ === 'bild' ? '' : 'Richtig: ') + esc(richtig)}</p>` : ''}${a.erkl ? `<p>${fett(a.erkl)}</p>` : ''}</div>`).join('')}</section>` : ''}
    <div class="unten">${opt.nochmal ? '<button class="haupt" id="noch">Neue Runde</button><button class="neben" id="heim">Zurück</button>' : '<button class="haupt" id="heim">Zurück</button>'}</div>`);
  $('#heim').onclick = opt.zurueck;
  if (opt.nochmal) $('#noch').onclick = opt.nochmal;
}

/* ---------- Aufgabenarten: (aufgabe, element, fertig(wert 0..1, deine, richtig), probe) ---------- */
const kopf = (art, frage) => `<p class="art">${esc(art)}</p>${frage ? `<p class="frage">${fett(frage)}</p>` : ''}`;
const ARTEN = {
  wf(a, el, fertig, probe) {
    el.innerHTML = kopf('Richtig oder falsch?', a.text) + '<div class="wahl zwei"><button data-w="1">Richtig</button><button data-w="0">Falsch</button></div>';
    const alle = $$('[data-w]', el);
    alle.forEach(b => b.onclick = () => {
      const w = b.dataset.w === '1', ok = w === a.richtig;
      alle.forEach(x => { x.disabled = true; if (!probe && (x.dataset.w === '1') === a.richtig) x.classList.add('ja'); });
      if (!ok && !probe) b.classList.add('nein');
      fertig(ok ? 1 : 0, w ? 'richtig' : 'falsch', a.richtig ? 'richtig' : 'falsch');
    });
  },
  mc(a, el, fertig, probe) { // die erste Antwort in der Datei ist die richtige
    el.innerHTML = kopf('Wähle aus', a.frage) + `<div class="wahl">${mische(a.antworten.map((t, i) => `<button data-i="${i}">${esc(t)}</button>`)).join('')}</div>`;
    const alle = $$('[data-i]', el);
    alle.forEach(b => b.onclick = () => {
      const ok = b.dataset.i === '0';
      alle.forEach(x => { x.disabled = true; if (!probe && x.dataset.i === '0') x.classList.add('ja'); });
      if (!ok && !probe) b.classList.add('nein');
      fertig(ok ? 1 : 0, a.antworten[b.dataset.i], a.antworten[0]);
    });
  },
  eingabe(a, el, fertig, probe) {
    el.innerHTML = kopf('Schreib die Antwort', a.frage) + '<form style="margin-top:auto"><input type="text" id="ein" aria-label="Deine Antwort" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"><button class="haupt">Prüfen</button></form>';
    const ein = $('#ein', el);
    $('form', el).onsubmit = e => {
      e.preventDefault();
      const roh = ein.value.trim();
      if (!roh) return;
      const norm = s => (a.genau ? s.toLowerCase() : s.toLowerCase().replace(/^(der|die|das|ein|eine|the|to)\s+/, '')).replace(/[’‘`´]/g, "'").replace(/\s*[.!?…]+$/, '').replace(/ß/g, 'ss').replace(/,/g, '.').replace(/\s+/g, ' ').trim();
      // ein Tippfehler zählt als „fast“, außer bei Zahlen, kurzen Wörtern und "genau": true
      const abst = Math.min(...[...a.loesung, ...(a.auch || [])].map(l => /\d/.test(l) || l.length < 5 || a.genau ? (norm(l) === norm(roh) ? 0 : 9) : abstand(norm(l), norm(roh))));
      ein.disabled = true;
      ein.blur();
      $('form button', el).remove();
      if (!probe) ein.classList.add(abst < 2 ? 'ja' : 'nein');
      fertig(abst === 0 ? 1 : abst === 1 ? .8 : 0, roh, a.loesung[0]);
    };
  },
  // erst erkennen (Englisch → Deutsch), ab dem ersten Erfolg selbst schreiben (Deutsch → Englisch)
  vokabel(a, el, fertig, probe) {
    const satz = a.satz ? a.satz.replace(/\{\}/g, '_____') : '', ende = (w, deine, richtig) => {
      if (!probe) el.insertAdjacentHTML('beforeend', `<div class="vok ganz">${ton(a.en)}<span><b lang="en">${esc(a.en)}</b><br>${esc(a.de)}</span></div>`);
      fertig(w, deine, richtig);
    };
    if (probe || standVon(thema)[a.id]?.b) {
      ARTEN.eingabe({ frage: a.de, loesung: [a.en], auch: a.auch }, el, ende, probe);
      $('.art', el).textContent = 'Wie heißt das auf Englisch?';
      $('#ein', el).lang = 'en';
      if (satz) $('.frage', el).insertAdjacentHTML('afterend', `<p class="satz" lang="en">${esc(satz)}</p>`);
      return;
    }
    // falsche Antworten aus demselben Kapitel, aber keine mit gemeinsamen Wörtern
    const teile = s => s.toLowerCase().split(/[^a-zäöüß]+/).filter(w => w.length > 3);
    const andere = mische(thema.kapitel.find(k => k.id === a.k).vokabeln).map(v => v[1]).filter(d => d !== a.de && !teile(d).some(w => teile(a.de).includes(w)));
    ARTEN.mc({ frage: a.en, antworten: [a.de, ...andere.slice(0, 3)] }, el, ende, probe);
    $('.art', el).textContent = 'Was bedeutet das?';
    $('.frage', el).lang = 'en';
    $('.frage', el).insertAdjacentHTML('beforeend', ' ' + ton(a.en));
  },
  luecke(a, el, fertig, probe) {
    const loes = [...a.text.matchAll(/\{(.+?)\}/g)].map(m => m[1]), voll = loes.map(() => null);
    const worte = mische([...loes, ...(a.extra || [])]);
    let n = 0;
    el.innerHTML = kopf('Fülle die Lücken') + `<div class="text">${fett(a.text).replace(/\{.+?\}/g, () => `<button class="luecke" data-l="${n++}" aria-label="Lücke ${n}">&nbsp;</button>`)}</div><div class="woerter">${worte.map((w, i) => `<button class="wort" data-w="${i}">${esc(w)}</button>`).join('')}</div><button class="haupt" id="pruef" disabled>Prüfen</button>`;
    const ls = $$('[data-l]', el), ws = $$('[data-w]', el);
    const mal = () => {
      ls.forEach((b, i) => { b.textContent = voll[i] === null ? ' ' : worte[voll[i]]; b.classList.toggle('voll', voll[i] !== null); });
      ws.forEach((b, i) => b.disabled = voll.includes(i));
      $('#pruef', el).disabled = voll.includes(null);
    };
    ws.forEach((b, i) => b.onclick = () => { const f = voll.indexOf(null); if (f >= 0) { voll[f] = i; mal(); } });
    ls.forEach((b, i) => b.onclick = () => { voll[i] = null; mal(); });
    $('#pruef', el).onclick = () => {
      let r = 0;
      ls.forEach((b, i) => { const ok = worte[voll[i]] === loes[i]; r += ok; b.disabled = true; if (!probe) b.classList.add(ok ? 'ja' : 'nein'); });
      $('#pruef', el).remove();
      $('.woerter', el).remove();
      fertig(r / loes.length, voll.map(v => worte[v]).join(', '), loes.join(', '));
    };
  },
  paare(a, el, fertig) {
    const p = mische(a.paare).slice(0, 5), l = mische(p.map((x, i) => i)), r = mische(p.map((x, i) => i));
    let offen = null, fehl = 0, weg = 0;
    el.innerHTML = kopf('Finde die Paare', 'Tippe links an und dann rechts, was dazu passt.') + `<div class="spalten">${l.map((x, i) => `<button data-a="${x}">${esc(p[x][0])}</button><button data-b="${r[i]}">${esc(p[r[i]][1])}</button>`).join('')}</div>`;
    $$('[data-a]', el).forEach(b => b.onclick = () => { offen?.classList.remove('dran'); b.classList.add('dran'); offen = b; });
    $$('[data-b]', el).forEach(b => b.onclick = () => {
      if (!offen) return;
      if (offen.dataset.a === b.dataset.b) {
        for (const x of [offen, b]) { x.classList.remove('dran', 'nein'); x.classList.add('ja', 'blass'); x.disabled = true; }
        offen = null;
        if (++weg === p.length) fertig(Math.max(0, 1 - fehl / p.length));
      } else { fehl++; b.classList.add('nein'); setTimeout(() => b.classList.remove('nein'), 500); }
    });
  },
  reihe(a, el, fertig, probe) {
    const s = mische(a.schritte.map((t, i) => i)), wahl = [];
    el.innerHTML = kopf('Tippe in der richtigen Reihenfolge', a.frage) + `<div style="margin-top:auto">${s.map(i => `<button class="schritt" data-s="${i}"><i></i>${esc(a.schritte[i])}</button>`).join('')}</div><button class="haupt" id="pruef" disabled>Prüfen</button>`;
    const bs = $$('[data-s]', el);
    const mal = () => {
      bs.forEach(b => { const n = wahl.indexOf(+b.dataset.s); $('i', b).textContent = n < 0 ? '' : n + 1; b.classList.toggle('dran', n >= 0); });
      $('#pruef', el).disabled = wahl.length < s.length;
    };
    bs.forEach(b => b.onclick = () => { const x = +b.dataset.s, n = wahl.indexOf(x); if (n < 0) wahl.push(x); else wahl.splice(n, 1); mal(); });
    $('#pruef', el).onclick = () => {
      const r = wahl.filter((x, i) => x === i).length;
      bs.forEach(b => { const x = +b.dataset.s; b.disabled = true; b.classList.remove('dran'); if (!probe) b.classList.add(wahl[x] === x ? 'ja' : 'nein'); });
      $('#pruef', el).remove();
      fertig(r / s.length, wahl.map(x => a.schritte[x]).join(' → '), a.schritte.join(' → '));
    };
  },
  bild(a, el, fertig, probe) { // teile: [Name, x, y] oder [Name, x, y, x2, y2] bei zwei gleichwertigen Stellen
    const reihen = mische(a.teile.map((t, i) => i)), falsch = [];
    let n = 0, gut = 0, erster = true;
    el.innerHTML = kopf(a.frage || 'Beschrifte das Bild') + `<p class="frage" id="such" aria-live="polite"></p><div class="bild">${bildVon(a.bild)}</div>`;
    const svg = $('.bild svg', el), such = $('#such', el);
    svg.insertAdjacentHTML('beforeend', a.teile.map((t, i) => {
      let h = '';
      for (let j = 1; j < t.length; j += 2) h += `<g class="pin" data-t="${i}" role="button" tabindex="0" aria-label="Markierung"><circle cx="${+t[j]}" cy="${+t[j + 1]}" r="20" fill="transparent"/><circle class="p" cx="${+t[j]}" cy="${+t[j + 1]}" r="10"/></g>`;
      return h;
    }).join(''));
    const frag = () => { erster = true; such.textContent = `Gesucht: ${a.teile[reihen[n]][0]}`; };
    const loese = (i, ok) => {
      const t = a.teile[i], name = t[0].replace(/^(der|die|das) /, ''), rand = name.length * 4.3 + 4;
      const x = Math.min(svg.viewBox.baseVal.width - rand, Math.max(rand, +t[1]));
      const gs = $$(`[data-t="${i}"]`, svg);
      gs.forEach(g => g.classList.add(ok ? 'ok' : 'weg'));
      gs[0].insertAdjacentHTML('beforeend', `<text x="${x}" y="${+t[2] + 26}">${esc(name)}</text>`);
    };
    const weiter = () => {
      if (++n < reihen.length) return frag();
      such.textContent = 'Geschafft!';
      fertig(gut / reihen.length, '', falsch.length ? 'Nicht gleich gefunden: ' + falsch.join(', ') : '');
    };
    $$('.pin', svg).forEach(g => {
      const tipp = () => {
        if (n >= reihen.length || (!probe && g.matches('.ok,.weg'))) return;
        const soll = reihen[n], ok = +g.dataset.t === soll;
        if (ok && erster) gut++;
        if (!ok && erster) { falsch.push(a.teile[soll][0]); erster = false; }
        if (probe) return weiter();
        if (ok) { loese(soll, erster); weiter(); }
        else such.textContent = `Das ist ${a.teile[g.dataset.t][0]}. Gesucht: ${a.teile[soll][0]}`;
      };
      g.onclick = tipp;
      g.onkeydown = e => { if (e.key === 'Enter') tipp(); };
    });
    frag();
  },
  offen(a, el, fertig) {
    el.innerHTML = kopf('Erkläre in eigenen Worten', a.frage) + '<textarea id="ant" aria-label="Deine Antwort" placeholder="Schreib hier oder auf Papier"></textarea><button class="haupt" id="vergl">Mit Lösung vergleichen</button>';
    $('#vergl', el).onclick = () => {
      $('#vergl', el).remove();
      $('#ant', el).disabled = true;
      el.insertAdjacentHTML('beforeend', `<h2>Was hattest du auch?</h2>${a.muster.map(m => `<label class="haken"><input type="checkbox"> <span>${fett(m)}</span></label>`).join('')}<button class="haupt" id="ok">Fertig</button>`);
      $('#ok', el).onclick = () => {
        const h = $$('.haken input', el);
        h.forEach(x => x.disabled = true);
        $('#ok', el).remove();
        fertig(h.filter(x => x.checked).length / h.length, $('#ant', el).value.trim(), a.muster.join(' ').replace(/\*\*/g, ''));
      };
    };
  }
};
function abstand(a, b) { // Levenshtein
  let v = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const w = [i];
    for (let j = 1; j <= b.length; j++) w[j] = Math.min(v[j] + 1, w[j - 1] + 1, v[j - 1] + (a[i - 1] !== b[j - 1]));
    v = w;
  }
  return v[b.length];
}

/* ---------- Lösungswort: jede Antwort liefert einen Buchstaben ---------- */
function loesungswort() {
  const pool = thema.aufgaben.filter(a => a.typ === 'wf');
  const wort = mische(thema.loesungswoerter.filter(w => w.length <= pool.length))[0];
  const fragen = mische(waehle(pool, wort.length)), got = [], erg = [];
  const koeder = [...wort].map(b => mische([...'ABDEGHIKLMNORSTU'].filter(x => x !== b))[0]);
  let punkte = 0;
  const kaesten = ende => `<div class="buchst" role="img" aria-label="Lösungswort bisher: ${got.join('')}">${[...wort].map((b, i) => `<span class="${got[i] ? (ende && got[i] !== b ? 'falsch' : '') : 'leer'}">${got[i] || ''}</span>`).join('')}</div>`;
  const naechste = () => {
    const i = got.length;
    if (i === wort.length) {
      abschluss(erg, punkte, { zurueck: start, nochmal: loesungswort, titel: got.join('') === wort ? `Geknackt: ${wort}` : `Gesucht war ${wort}` });
      $('h1').insertAdjacentHTML('beforebegin', kaesten(true));
      return;
    }
    const a = fragen[i], r = a.richtig ? wort[i] : koeder[i], f = a.richtig ? koeder[i] : wort[i];
    zeige(`<div class="kopf"><button class="rund" id="zur" aria-label="Runde beenden">${ZURUECK}</button><b>Knacke das Lösungswort</b></div>${kaesten()}
      <section class="blatt">${kopf('Richtig oder falsch?', a.text)}<div class="wahl zwei"><button data-w="1">Richtig<br><b>${r}</b></button><button data-w="0">Falsch<br><b>${f}</b></button></div></section>`);
    $('#zur').onclick = start;
    $$('[data-w]').forEach(b => b.onclick = () => {
      const w = b.dataset.w === '1', wert = w === a.richtig ? 1 : 0;
      got.push(w ? r : f);
      punkte += merke(a, wert);
      erg.push({ a, wert, deine: w ? 'richtig' : 'falsch', richtig: a.richtig ? 'richtig' : 'falsch' });
      naechste();
    });
  };
  naechste();
}

/* ---------- Start ---------- */
(async () => {
  try { themen = await hole('themen/index.json', 'json'); }
  catch { zeige('<p class="laden">Die Themen konnten nicht geladen werden. Öffne die App einmal mit Internet.</p>'); return; }
  if (ich()) auswahl(); else profile();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
}

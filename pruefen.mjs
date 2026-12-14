// Prüft alle Themen auf Tippfehler in der Struktur: node pruefen.mjs
import { readFileSync, existsSync } from 'node:fs';
const hier = new URL('.', import.meta.url);
const lies = p => JSON.parse(readFileSync(new URL(p, hier), 'utf8'));
const fehler = [];
const braucht = {
  wf: a => typeof a.text === 'string' && typeof a.richtig === 'boolean',
  mc: a => a.frage && a.antworten?.length >= 2 && new Set(a.antworten).size === a.antworten.length,
  eingabe: a => a.frage && a.loesung?.length,
  luecke: a => /\{.+?\}/.test(a.text || ''),
  paare: a => a.paare?.length >= 3 && a.paare.every(p => p.length === 2),
  reihe: a => a.frage && a.schritte?.length >= 3,
  bild: a => a.bild && a.teile?.length >= 2 && a.teile.every(t => t.length === 3 || t.length === 5),
  offen: a => a.frage && a.muster?.length
};
for (const t of lies('themen/index.json')) {
  const ordner = `themen/${t.id}/`, d = lies(ordner + 'thema.json'), ids = new Set(), kap = new Set(d.kapitel.map(k => k.id));
  const melde = s => fehler.push(`${t.id}: ${s}`);
  if (d.id !== t.id) melde('id in thema.json passt nicht zum Ordner');
  for (const a of d.aufgaben) {
    if (ids.has(a.id)) melde(`${a.id} doppelt`);
    ids.add(a.id);
    if (!kap.has(a.k)) melde(`${a.id}: Kapitel „${a.k}“ fehlt`);
    if (!braucht[a.typ]?.(a)) melde(`${a.id}: Angaben für Typ „${a.typ}“ unvollständig`);
    if (a.bild && !existsSync(new URL(ordner + a.bild, hier))) melde(`${a.id}: Bild ${a.bild} fehlt`);
  }
  const woerter = d.kapitel.flatMap(k => (k.vokabeln || []).map(v => v[0]));
  for (const w of new Set(woerter.filter((w, i) => woerter.indexOf(w) !== i))) melde(`Vokabel „${w}“ doppelt`);
  for (const k of d.kapitel) for (const v of k.vokabeln || []) if (v.length < 2 || (v[2] && !v[2].includes('{}'))) melde(`Vokabel „${v[0]}“: Übersetzung oder Lücke {} fehlt`);
  if (d.audio) for (const w of woerter) {
    const f = `${ordner}audio/${w.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.mp3`;
    if (!existsSync(new URL(f, hier))) melde(`Aufnahme fehlt: ${f}`);
  }
  for (const k of kap) {
    if (!d.aufgaben.some(a => a.k === k) && !d.kapitel.find(x => x.id === k).vokabeln) melde(`Kapitel ${k} hat keine Aufgaben`);
    if (d.karte && !readFileSync(new URL(ordner + d.karte, hier), 'utf8').includes(`data-k="${k}"`)) melde(`Kapitel ${k} fehlt auf der Karte`);
  }
  console.log(`${t.id}: ${d.kapitel.length} Kapitel, ${d.aufgaben.length} Aufgaben, ${woerter.length} Vokabeln`);
}
console.log(fehler.length ? fehler.join('\n') : 'Alles in Ordnung');
process.exit(fehler.length ? 1 : 0);

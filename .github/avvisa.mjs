// Gira nel repo pubblico dopo ogni pubblicazione (lì i minuti di GitHub sono gratis e non vede niente di privato).
// 1. Dice ai motori di ricerca che accettano IndexNow (Bing e quelli che usano il suo indice) quali pagine sono nuove o tolte.
// 2. Se in scontrillo-web ci sono i secret TELEGRAM_TOKEN e TELEGRAM_CANALE (@nome), manda nel canale le offerte nuove, con immagine e link.
// Confronta la versione appena pubblicata con quella prima: non tiene memoria da nessuna parte. Non deve importare altri file del progetto.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

export const CHIAVE = '32a02d44ad122592cd2195d0bcd43f02'; // deve stare in chiaro sul sito: dimostra solo che le pagine sono nostre
const CARTELLE = [['cashback', d => d.promo.filter(p => p.letto && !p.cambiato)], ['regali', d => [...(d.raccolte ?? []), ...(d.vetrine?.omaggi ?? [])]], ['buoni', d => d.vetrine?.buoni ?? []], ['campioni-omaggio', d => d.campioni ?? []]];
const voci = d => CARTELLE.flatMap(([cart, L]) => L(d).map(v => ({ pagina: `${cart}/${v.id}.html`, dal: v.dal ?? '', al: v.al ?? '9' })));
// Le offerte che si possono usare da questa pubblicazione: mai viste prima, oppure annunciate e partite adesso.
export function nuove(prima, ora) {
  const viste = new Set(voci(prima).map(v => v.pagina)), oggi = ora.aggiornato;
  return voci(ora).filter(v => v.dal <= oggi && v.al >= oggi && (!viste.has(v.pagina) || v.dal > prima.aggiornato)).map(v => v.pagina);
}
const testo = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)), html = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
// Titolo, testo, immagine e indirizzo sono quelli della pagina: una cosa sola da tenere giusta.
export function messaggio(pagina) {
  const og = k => testo(new RegExp(`property="og:${k}" content="([^"]*)`).exec(pagina)?.[1] ?? ''), url = og('url');
  return { titolo: og('title'), url, immagine: /anteprime\/[^/]+$/.exec(og('image'))?.[0], testo: `<b>${html(og('title'))}</b>\n\n${html(og('description'))}\n\n<a href="${html(url)}">Come si fa</a>` };
}
// Fino a cinque offerte una per una; se sono di più, le altre in un messaggio solo: un canale che suona dieci volte si silenzia.
export function daMandare(M) { const L = M.length > 5 ? M.slice(0, 4) : M, resto = M.slice(L.length); return [...L, ...(resto.length ? [{ testo: `<b>Altre ${resto.length} offerte nuove</b>\n\n${resto.map(m => `<a href="${html(m.url)}">${html(m.titolo)}</a>`).join('\n\n')}` }] : [])]; }

const pausa = ms => new Promise(f => setTimeout(f, ms));
export async function telegram(M, { token, canale, chiama = fetch, attesa = 3500, leggi = readFileSync }) {
  for (const m of daMandare(M)) {
    const f = new FormData(), foto = m.immagine; f.set('chat_id', canale); f.set('parse_mode', 'HTML'); f.set(foto ? 'caption' : 'text', m.testo);
    if (foto) f.set('photo', new Blob([leggi(foto)], { type: 'image/jpeg' }), 'offerta.jpg'); else f.set('link_preview_options', '{"is_disabled":true}');
    const r = await chiama(`https://api.telegram.org/bot${token}/${foto ? 'sendPhoto' : 'sendMessage'}`, { method: 'POST', body: f, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`Telegram risponde ${r.status}: ${(await r.json().catch(() => ({}))).description ?? ''}`); // mai l'indirizzo nel registro: contiene il token
    await pausa(attesa);
  }
}
export async function motori(casa, pagine, chiama = fetch) {
  if (!pagine.length) return 'niente da dire';
  const r = await chiama('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify({ host: new URL(casa).host, key: CHIAVE, keyLocation: `${casa}${CHIAVE}.txt`, urlList: pagine.map(p => casa + p.replace(/index\.html$/, '')) }), signal: AbortSignal.timeout(20000) });
  return `${pagine.length} pagine, risposta ${r.status}`;
}

if (process.argv[1]?.endsWith('avvisa.mjs')) {
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 64e6, stdio: ['ignore', 'pipe', 'ignore'] }), mappa = readFileSync('sitemap.xml', 'utf8'), casa = /<loc>([^<]+)/.exec(mappa)[1];
  let prima = null; try { prima = JSON.parse(git('show', 'HEAD~1:promo.json')); } catch { console.log('Non c\'è una versione prima di questa'); }
  const file = readFileSync('promo.json', 'utf8'), ora = JSON.parse(file);
  // GitHub ci mette un minuto o due a mettere online la versione nuova: prima di mandare in giro i link si aspetta che ci sia.
  for (let i = 0; i < 20; i++) { const r = await fetch(`${casa}promo.json?x=${Date.now()}`).then(r => r.text()).catch(() => ''); if (r === file) break; if (i === 19) console.log('::warning::Dopo 5 minuti online c\'è ancora la versione di prima'); else await pausa(15000); }
  // La prima volta si mandano tutte le pagine della mappa, poi solo quelle nuove, quelle tolte e gli elenchi.
  let primaVolta = true; try { git('cat-file', '-e', `HEAD~1:${CHIAVE}.txt`); primaVolta = false; } catch { /* la chiave non c'era */ }
  const cambiate = primaVolta ? [] : git('diff', '--name-status', '--no-renames', '--diff-filter=ADM', 'HEAD~1', 'HEAD', '--', '*.html').split('\n').filter(Boolean).map(r => r.split('\t')).filter(([s, f]) => s !== 'M' || /^[\w-]+\/index\.html$/.test(f)).map(([, f]) => f);
  console.log('Motori di ricerca:', await motori(casa, primaVolta ? [...mappa.matchAll(/<loc>([^<]+)/g)].map(m => m[1].slice(casa.length)) : cambiate).catch(e => 'non rispondono, ' + e.message));
  const { TELEGRAM_TOKEN: token, TELEGRAM_CANALE: canale } = process.env, L = prima ? nuove(prima, ora).filter(existsSync) : [];
  console.log(`Offerte nuove: ${L.length}`, L.join(' '));
  if (!token || !canale) console.log('Canale Telegram non collegato');
  else if (L.length) { await telegram(L.map(f => messaggio(readFileSync(f, 'utf8'))), { token, canale }); console.log('Mandate nel canale'); }
}

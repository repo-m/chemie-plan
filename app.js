/* Übersicht zum Chemie-Tutor: lädt daten.json, entschlüsselt sie mit dem Schlüssel aus dem Link (#...) und zeigt Plan, Status und Log.
 * Der Teil nach # wird nie an einen Server geschickt. Alle Inhalte werden als Text eingefügt, nie als HTML. */
(async function () {
  'use strict';
  const $ = id => document.getElementById(id), main = $('main');
  const STAND = ['neu', 'gesehen', 'mit Hilfe', 'allein', 'sicher', 'prüfungsreif'];
  let data, tab = 'plan';

  function el(tag, cls, ...kids) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    e.append(...kids.filter(k => k != null));
    return e;
  }
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const noon = s => new Date(s + 'T12:00:00');
  const today = () => iso(new Date());
  const daysTo = s => Math.round((noon(s) - noon(today())) / 864e5);
  const fmt = s => noon(s).toLocaleDateString('de-DE', {weekday: 'short', day: 'numeric', month: 'short'});
  const dayName = s => ({0: 'Heute', 1: 'Morgen'})[daysTo(s)] || fmt(s);
  const shift = n => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
  const empty = t => el('p', 'empty', t);

  function exams() {
    const list = data.pruefungen.filter(p => !p.datum || daysTo(p.datum) >= 0).sort((a, b) => (a.datum || '9') < (b.datum || '9') ? -1 : 1);
    if (!list.length) return [];
    return [el('h2', '', 'Prüfungen'), ...list.map(p => {
      const n = p.datum && daysTo(p.datum);
      return el('div', 'card exam', el('div', 'days', el('b', '', p.datum ? String(n) : '?'), el('span', '', !p.datum ? 'offen' : n === 1 ? 'Tag' : 'Tage')),
        el('div', '', el('div', '', p.fach), el('div', 'sub', [p.datum ? fmt(p.datum) : 'Termin offen', p.form].filter(Boolean).join(' · '))));
    })];
  }

  function planTab() {
    const out = exams(), days = new Map();
    for (const t of data.tage) {
      const late = !t.fertig && daysTo(t.datum) < 0;
      if (daysTo(t.datum) < 0 && !late) continue;
      const k = late ? 'Nachholen' : dayName(t.datum);
      if (!days.has(k)) days.set(k, []);
      days.get(k).push(t);
    }
    if (!days.size) out.push(empty('Noch kein Plan. Schreib dem Tutor, er plant mit dir die nächsten Tage.'));
    for (const [k, list] of days) {
      out.push(el('h2', k === 'Nachholen' ? 'late' : '', k), el('div', 'rows', ...list.map(t =>
        el('div', 'row' + (t.fertig ? ' done' : ''), el('span', 'mark', t.fertig ? '✓' : ''), el('div', 't', t.text), el('span', 'min', t.min + ' min')))));
    }
    return out;
  }

  function statusTab() {
    if (!data.themen.length) return [empty('Noch keine Themen. Nach der ersten Sitzung siehst du hier deinen Fortschritt.')];
    const out = [], subjects = new Map();
    for (const t of data.themen) { if (!subjects.has(t.fach)) subjects.set(t.fach, []); subjects.get(t.fach).push(t); }
    for (const [fach, list] of subjects) {
      const ready = list.filter(t => t.stand >= 4).length;
      out.push(el('h2', '', `${fach}: ${ready} von ${list.length} sicher`));
      out.push(el('div', 'rows', ...list.map(t => {
        const bar = el('div', 'bar', ...[1, 2, 3, 4, 5].map(n => el('i', n <= t.stand ? 'on' : '')));
        bar.setAttribute('aria-hidden', 'true');
        const due = t.naechste && daysTo(t.naechste) <= 0;
        return el('div', 'row', el('div', 't', t.thema, el('div', 'sub', STAND[t.stand],
          t.naechste ? el('span', due ? 'late' : '', due ? ' · jetzt wiederholen' : ' · wiederholen ' + fmt(t.naechste)) : null), bar));
      })));
    }
    return out;
  }

  function logTab() {
    if (!data.log.length) return [empty('Noch keine Sitzungen.')];
    const min = new Map(data.minuten), week = [-6, -5, -4, -3, -2, -1, 0].map(shift), vals = week.map(d => min.get(d) || 0);
    const max = Math.max(30, ...vals), sum = vals.reduce((a, b) => a + b, 0), NS = 'http://www.w3.org/2000/svg';
    const bars = el('div', 'week', ...week.map((d, i) => {
      const svg = document.createElementNS(NS, 'svg'), r = document.createElementNS(NS, 'rect'), h = vals[i] / max * 100;
      svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
      for (const [k, v] of Object.entries({x: 15, width: 70, y: 100 - h, height: h})) r.setAttribute(k, v);
      svg.append(r);
      return el('div', '', vals[i] ? String(vals[i]) : '', svg, noon(d).toLocaleDateString('de-DE', {weekday: 'short'}));
    }));
    return [el('h2', '', `Letzte 7 Tage: ${sum} min`), el('div', 'card', bars), el('h2', '', 'Sitzungen'),
      ...data.log.map(l => el('div', 'card', el('div', '', fmt(l.datum), el('span', 'sub', ` · ${l.min} min`)), el('ul', '', ...l.punkte.map(p => el('li', '', p)))))];
  }

  function render() {
    document.querySelectorAll('#tabs button').forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-current', on ? 'page' : 'false'); });
    main.replaceChildren(...{plan: planTab, status: statusTab, log: logTab}[tab]());
  }

  function demo() {
    return {stand: new Date().toISOString(),
      pruefungen: [{fach: 'Organische Chemie I', datum: shift(24), form: 'Klausur'}, {fach: 'Physikalische Chemie I', datum: shift(38), form: 'Klausur'}, {fach: 'Analytik', datum: null, form: 'mündlich'}],
      themen: [['Organische Chemie I', 'Nucleophile Substitution (SN1/SN2)', 4, 5], ['Organische Chemie I', 'Eliminierung', 2, 0], ['Organische Chemie I', 'Aromaten', 0, null],
        ['Physikalische Chemie I', 'Erster Hauptsatz', 5, 12], ['Physikalische Chemie I', 'Entropie und freie Enthalpie', 3, 2]].map(([fach, thema, stand, n]) => ({fach, thema, stand, zuletzt: null, naechste: n == null ? null : shift(n)})),
      tage: [[false, -1, 20, 'Wiederholen: Stereochemie'], [true, 0, 15, 'Wiederholen: SN1 und SN2'], [false, 0, 45, 'Eliminierung: E1 und E2 unterscheiden'], [false, 1, 60, 'Übungsblatt 5, Aufgaben 1 bis 3'], [false, 3, 45, 'Entropie: Rechenaufgaben']].map(([fertig, n, min, text]) => ({fertig, datum: shift(n), min, text})),
      log: [{datum: shift(0), min: 40, punkte: ['Geübt: SN1 und SN2', 'Lief gut: Einfluss des Lösungsmittels', 'Noch üben: Konkurrenz zur Eliminierung']}, {datum: shift(-2), min: 55, punkte: ['Geübt: erster Hauptsatz, Vorzeichen', 'Lief gut: Kreisprozesse']}],
      minuten: [[shift(0), 40], [shift(-2), 55], [shift(-3), 25], [shift(-5), 60]]};
  }

  const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

  async function load() {
    const hash = location.hash.slice(1);
    if (hash === 'demo') return demo();
    let key = hash;
    try { key = hash || localStorage.getItem('chemie.key') || ''; } catch (e) { /* ohne Speicher geht es mit dem Link */ }
    if (!key) throw new Error('Bitte öffne deinen persönlichen Link. Der Tutor schickt ihn dir, wenn du danach fragst.');
    const r = await fetch('daten.json', {cache: 'no-cache'}).catch(() => null);
    if (!r) throw new Error('Keine Verbindung. Versuch es später noch einmal.');
    if (!r.ok) throw new Error('Noch keine Daten. Nach der ersten Sitzung mit dem Tutor ist hier dein Plan.');
    const o = await r.json();
    try {
      const k = await crypto.subtle.importKey('raw', bytes(key), 'AES-GCM', false, ['decrypt']);
      const d = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: bytes(o.iv)}, k, bytes(o.data))));
      try { localStorage.setItem('chemie.key', key); } catch (e) { /* siehe oben */ }   // erst merken, wenn er passt
      return d;
    } catch (e) { throw new Error('Dieser Link passt nicht (mehr). Frag den Tutor nach dem aktuellen Link.'); }
  }

  async function show() {
    try {
      data = await load();
      $('updated').textContent = 'Stand ' + new Date(data.stand).toLocaleString('de-DE', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
      $('tabs').hidden = false;
      render();
    } catch (e) {
      if (!data) main.replaceChildren(empty(e.message));
    }
  }

  $('tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; window.scrollTo(0, 0); render(); } });
  window.addEventListener('hashchange', () => { data = null; $('tabs').hidden = true; $('updated').textContent = ''; show(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) show(); });
  show();
})();

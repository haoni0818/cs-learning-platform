'use strict';
/* Past papers filter — classified Paper 3 question bank with frequency weights.
   Data: web/school-ui/paper-filter-data.js (window.PAPER_FILTER). Reads only; no writes. */
window.PaperFilter = (() => {
  const rawData = window.PAPER_FILTER;
  // Static data is regenerated offline; a malformed entry (missing
  // sources/code, non-string label, prototype-chain section code) must
  // degrade that entry, not crash the whole page. Normalise once here.
  const asText = v => typeof v === 'string' ? v : '';
  const asCount = v => Number.isFinite(v) ? Math.max(0, Math.trunc(v)) : 0;
  const asObject = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  const DATA = (() => {
    const raw = asObject(rawData);
    const chapters = {};
    for (const [n, ch] of Object.entries(asObject(raw.chapters))) {
      if (!ch || typeof ch !== 'object') continue;
      chapters[n] = {
        name: asText(ch.name),
        sections: (Array.isArray(ch.sections) ? ch.sections : [])
          .filter(sec => sec && typeof sec === 'object' && typeof sec.code === 'string' && sec.code)
          .map(sec => ({code: sec.code, name: asText(sec.name),
            seasons: asCount(sec.seasons), groups: asCount(sec.groups)})),
      };
    }
    const sectionNames = {};
    for (const [code, name] of Object.entries(asObject(raw.section_names)))
      if (typeof name === 'string') sectionNames[code] = name;
    return {
      total_seasons: Number.isFinite(raw.total_seasons) && raw.total_seasons > 0 ? raw.total_seasons : 1,
      chapters,
      section_names: sectionNames,
      groups: (Array.isArray(raw.groups) ? raw.groups : [])
        .filter(g => g && typeof g === 'object' && typeof g.gid === 'string' && g.gid)
        .map(g => ({...g,
          chapter: Number.isFinite(g.chapter) ? g.chapter : null,
          section: asText(g.section),
          secondary: asText(g.secondary) || undefined,
          fine_codes: (Array.isArray(g.fine_codes) ? g.fine_codes : []).filter(c => typeof c === 'string'),
          sources: (Array.isArray(g.sources) ? g.sources : [])
            .filter(src => src && typeof src === 'object')
            .map(src => ({...src, label: asText(src.label),
              year: typeof src.year === 'string' ? src.year : undefined,
              season: typeof src.season === 'string' ? src.season : undefined})),
        })),
    };
  })();
  const sectionName = code => Object.hasOwn(DATA.section_names, code) ? DATA.section_names[code] : '';
  const $ = id => document.getElementById(id);
  let rendered = false;
  let bound = false;

  function el(parent, tag, text) {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  }
  function icon(parent, name) {
    const i = el(parent, 'i', '');
    i.className = 'ti ti-' + name;
    i.setAttribute('aria-hidden', 'true');
    return i;
  }

  const SEASON_LABEL = { 'M/J': 'M/J Summer', 'O/N': 'O/N Winter' };

  /* ---- frequency weight board ---- */
  function renderFreq() {
    const grid = $('pf-freq-grid');
    grid.replaceChildren();
    const secs = [];
    for (const n of Object.keys(DATA.chapters).sort((a, b) => a - b)) {
      for (const s of (Array.isArray(DATA.chapters[n]?.sections) ? DATA.chapters[n].sections : [])) if (s && typeof s === 'object') secs.push({ chapter: n, ...s });
    }
    secs.sort((a, b) => b.seasons - a.seasons || a.code.localeCompare(b.code));
    for (const s of secs) {
      const item = el(grid, 'div', '');
      item.className = 'pf-freq-item';
      item.dataset.hot = String(s.seasons);
      const top = el(item, 'div', '');
      top.className = 'pf-freq-top';
      const code = el(top, 'span', s.code);
      code.className = 'pf-freq-code';
      const name = el(item, 'div', sectionName(s.code) || s.name);
      name.className = 'pf-freq-name';
      const track = el(item, 'div', '');
      track.className = 'pf-freq-track';
      const fill = el(track, 'div', '');
      fill.className = 'pf-freq-fill';
      fill.style.width = Math.min(100, s.seasons / DATA.total_seasons * 100) + '%';
      const meta = el(item, 'div', '');
      meta.className = 'pf-freq-meta';
      const seasons = el(meta, 'span', s.seasons + ' / ' + DATA.total_seasons + ' seasons');
      const tag = el(meta, 'span', s.seasons >= DATA.total_seasons ? 'Every season' : s.groups + ' groups');
      if (s.seasons >= DATA.total_seasons) tag.className = 'pf-hot-tag';
    }
  }

  /* ---- filters + list ---- */
  const bySection = new Map();
  DATA.groups.forEach(g => bySection.set(g.gid, g));

  const chapterItems = Object.keys(DATA.chapters).sort((a, b) => a - b)
    .map(n => ({ value: n, label: 'Chapter ' + n + ' · ' + (DATA.chapters[n]?.name || '') }));
  const yearItems = [...new Set(DATA.groups.flatMap(g => (Array.isArray(g.sources) ? g.sources : []).map(s => s?.year).filter(y => y != null)))].sort();

  function sectionsFor(ch) {
    if (!ch || !DATA.chapters[ch]) return [];
    return (Array.isArray(DATA.chapters[ch].sections) ? DATA.chapters[ch].sections : []).filter(s => s && typeof s === 'object').map(s => ({ value: s.code, label: s.code + ' · ' + (sectionName(s.code) || s.name) }));
  }

  function fillSelect(sel, items, allLabel) {
    sel.replaceChildren();
    const all = el(sel, 'option', allLabel);
    all.value = '';
    for (const it of items) {
      const o = el(sel, 'option', typeof it === 'object' ? it.label : it);
      o.value = typeof it === 'object' ? it.value : it;
    }
  }

  function badges(g) {
    const box = el(null, 'div', '');
    box.className = 'pf-badges';
    const dup = g.sources.length > 1;
    for (const s of g.sources) {
      const b = el(box, 'span', s.label.replace('9618/', '').replace(' Q', ' Q'));
      b.className = 'pf-badge' + (dup ? ' dup' : '');
    }
    return box;
  }

  function renderCard(g) {
    const card = el(null, 'article', '');
    card.className = 'pf-card';
    card.id = 'pf-' + g.gid;

    const head = el(card, 'div', '');
    head.className = 'pf-card-head';
    const gid = el(head, 'span', g.gid);
    gid.className = 'pf-gid';
    const sec = el(head, 'span', (g.chapter ?? '—') + ' · ' + g.section + ' ' + sectionName(g.section));
    sec.className = 'pf-sec';

    card.appendChild(badges(g));

    const qbox = el(card, 'div', '');
    qbox.className = 'pf-imgbox';
    const qimg = el(qbox, 'img', '');
    qimg.alt = g.gid + ' question';
    qimg.loading = 'lazy';
    qimg.hidden = true;
    const viewBtn = el(card, 'button', 'View question');
    viewBtn.className = 'pf-answer-btn';
    viewBtn.type = 'button';
    icon(viewBtn, 'eye');
    viewBtn.addEventListener('click', async () => {
      if (!qimg.hidden) { qimg.hidden = true; viewBtn.firstChild.textContent = 'View question'; return; }
      if (!qimg.src) {
        const hadFocus=document.activeElement===viewBtn;
        viewBtn.disabled = true;
        try {
          const r = await fetch('/v1/questions/' + encodeURIComponent(g.gid) + '/image',
            { headers: window.SchoolSession?.headers?.() || {}, cache: 'no-store',
              signal: AbortSignal.timeout(15000) });
          if (!r.ok) throw new Error('unavailable');
          const blob = await r.blob();
          if (!['image/png','image/webp','image/jpeg'].includes(blob.type))
            throw new Error('unavailable');
          // Filter changed while loading: the card is gone, so do not pin
          // a blob URL on a detached image that runList can never revoke.
          if (!card.isConnected) return;
          const url = URL.createObjectURL(blob);
          qimg.src = url;
          try { await qimg.decode(); }
          catch { qimg.removeAttribute('src'); URL.revokeObjectURL(url); throw new Error('unavailable'); }
          // Filter changed while decoding: runList can no longer see this
          // detached image, so revoke here instead of leaking the blob URL.
          if (!card.isConnected) { qimg.removeAttribute('src'); URL.revokeObjectURL(url); return; }
        } catch {
          viewBtn.firstChild.textContent = 'Question image unavailable — open it from Past papers';
          viewBtn.disabled = false;
          if (hadFocus&&document.activeElement===document.body)viewBtn.focus({preventScroll:true});
          return;
        }
        viewBtn.disabled = false;
        if (hadFocus&&document.activeElement===document.body)viewBtn.focus({preventScroll:true});
      }
      qimg.hidden = false;
      viewBtn.firstChild.textContent = 'Hide question';
    });

    if (g.secondary) {
      const sec2 = el(card, 'div', g.secondary);
      sec2.className = 'pf-secondary';
    }
    if (g.fine_codes && g.fine_codes.length) {
      const fc = el(card, 'div', '');
      fc.className = 'pf-codes';
      for (const c of g.fine_codes) fc.appendChild(el(fc, 'code', c));
    }

    const note = el(card, 'p', 'Practise this question from Past papers to self-mark against the mark scheme.');
    note.className = 'pf-secondary';
    return card;
  }

  // Keyword folding shared by query and haystack: double spaces,
  // "ch13", "chapter 013", "13.01" and "q01" mean the same as their
  // plain forms, like the other search surfaces.
  const normKw = s => String(s ?? '').normalize('NFKC').toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/\bch(?:apter)?\.?\s*0*(\d+)/g, 'chapter $1')
    .replace(/第\s*0*(\d+)\s*章/g, 'chapter $1')
    .replace(/(\d+)\.0+(\d+)/g, (_, a, b) => Number(a) + '.' + Number(b))
    .replace(/\bq0+(\d+)\b/g, 'q$1')
    .trim();

  function matches(g, f) {
    if (f.chapter && g.chapter !== Number(f.chapter)) return false;
    if (f.section && g.section !== f.section) return false;
    if (f.year && !(Array.isArray(g.sources) && g.sources.some(s => s?.year === f.year))) return false;
    if (f.season && !(Array.isArray(g.sources) && g.sources.some(s => s?.season === f.season))) return false;
    if (f.kw) {
      const hay = [g.gid, g.section, g.secondary, (sectionName(g.section)),
        (Array.isArray(g.fine_codes) ? g.fine_codes : []).join(' '), (Array.isArray(g.sources) ? g.sources : []).map(s => s?.label || '').join(' '),
        'Chapter ' + g.chapter, DATA.chapters[g.chapter]?.name || ''].join(' ');
      if (!normKw(hay).includes(normKw(f.kw))) return false;
    }
    return true;
  }

  function currentFilters() {
    return {
      chapter: $('pf-f-chapter').value,
      section: $('pf-f-section').value,
      year: $('pf-f-year').value,
      season: $('pf-f-season').value,
      kw: $('pf-f-kw').value.trim(),
    };
  }

  function runList() {
    const f = currentFilters();
    const hits = DATA.groups.filter(g => matches(g, f));
    const list = $('pf-list');
    list.querySelectorAll('img[src^="blob:"]').forEach(i => URL.revokeObjectURL(i.src));
    list.replaceChildren();
    $('pf-count').textContent = hits.length + ' of ' + DATA.groups.length + ' question groups';
    if (!hits.length) {
      list.appendChild(el(list, 'div', 'No questions match. Try clearing a filter.')).className = 'pf-empty';
      return;
    }
    for (const g of hits) list.appendChild(renderCard(g));
  }

  function bind() {
    if (bound) return;
    bound = true;
    $('pf-f-chapter').addEventListener('change', () => {
      fillSelect($('pf-f-section'), sectionsFor($('pf-f-chapter').value), 'All sections');
      runList();
    });
    for (const id of ['pf-f-section', 'pf-f-year', 'pf-f-season']) {
      $(id).addEventListener('change', runList);
    }
    $('pf-f-kw').addEventListener('input', e => { if (!e?.isComposing) runList(); });
    $('pf-f-kw').addEventListener('compositionend', runList);
    $('pf-reset').addEventListener('click', () => {
      $('pf-f-chapter').value = '';
      fillSelect($('pf-f-section'), [], 'All sections');
      $('pf-f-year').value = '';
      $('pf-f-season').value = '';
      $('pf-f-kw').value = '';
      runList();
    });
  }

  function render() {
    renderFreq();
    fillSelect($('pf-f-chapter'), chapterItems, 'All chapters');
    fillSelect($('pf-f-section'), [], 'All sections');
    fillSelect($('pf-f-year'), yearItems, 'All years');
    fillSelect($('pf-f-season'), ['M/J', 'O/N'].map(v => ({ value: v, label: SEASON_LABEL[v] })), 'All seasons');
    bind();
    runList();
  }

  /* ---- show / hide within the existing single-page shell ---- */
  // Optional preset (e.g. from a notes section): preselect that chapter
  // and, when it is a known Paper 3 section, that section too. Other
  // filters are cleared so a stale keyword cannot hide the preset.
  function show(chapter, section) {
    if (!rendered) { render(); rendered = true; }
    if (chapter != null && DATA.chapters[chapter]) {
      $('pf-f-chapter').value = String(chapter);
      fillSelect($('pf-f-section'), sectionsFor(String(chapter)), 'All sections');
      $('pf-f-section').value =
        sectionsFor(String(chapter)).some(s => s.value === section) ? section : '';
      $('pf-f-year').value = '';
      $('pf-f-season').value = '';
      $('pf-f-kw').value = '';
      runList();
    }
    window.Community?.hide?.();
    window.Materials?.hide?.();
    window.Insights?.hide?.();
    window.Revision?.leave?.();
    $('study').hidden = true;
    $('staff').hidden = true;
    $('revision').hidden = true;
    $('journal').hidden = true;
    document.querySelectorAll('.top-links button').forEach(n => n.removeAttribute('aria-current'));
    const link = $('paper-filter-link');
    if (link) link.setAttribute('aria-current', 'page');
    const page = $('paper-filter-page');
    page.hidden = false;
    page.scrollTop = 0;
    if (location.hash !== '#paper-filter') history.replaceState({ ...history.state, csLesson: null, csHomework: null, csAnswers: null }, '', '#paper-filter');
  }

  function hideIfSwitched() {
    const page = $('paper-filter-page');
    if (page.hidden) return;
    if (['study','revision','journal','community','materials'].some(id => $(id) && !$(id).hidden)) {
      page.hidden = true;
      $('paper-filter-link')?.removeAttribute('aria-current');
    }
  }

  function init() {
    if (!$('paper-filter-page') || !window.PAPER_FILTER) return;
    const link = $('paper-filter-link');
    if (link) link.onclick = () => show();

    const obs = new MutationObserver(hideIfSwitched);
    const watch = () => {
      for (const id of ['study', 'revision', 'journal', 'community', 'materials']) {
        const node = $(id);
        if (node && !node.dataset.pfWatched) {
          node.dataset.pfWatched = '1';
          obs.observe(node, { attributes: true, attributeFilter: ['hidden'] });
        }
      }
    };
    watch();
    if ($('application')) new MutationObserver(watch).observe($('application'), { childList: true });

    // 自动进入：等登录初始化（topbar 与 revision 都显示）后再 show，
    // 避免与站点默认切回 Home 的初始化逻辑竞争，导致页面刚显示又被隐藏。
    const ready = () => location.hash === '#paper-filter' && !$('topbar').hidden && !$('revision').hidden;
    if (ready()) {
      show();
    } else {
      const auto = new MutationObserver(() => {
        if (ready()) { show(); auto.disconnect(); }
      });
      auto.observe($('topbar'), { attributes: true, attributeFilter: ['hidden'] });
      auto.observe($('revision'), { attributes: true, attributeFilter: ['hidden'] });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  return { show, render, hideIfSwitched };
})();

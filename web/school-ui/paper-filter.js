'use strict';
/* Past papers filter — classified Paper 3 question bank with frequency weights.
   Data: web/paper-filter-data.js (window.PAPER_FILTER). Reads only; no writes. */
window.PaperFilter = (() => {
  const DATA = window.PAPER_FILTER;
  const $ = id => document.getElementById(id);
  let rendered = false;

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
      for (const s of DATA.chapters[n].sections) secs.push({ chapter: n, ...s });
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
      const name = el(item, 'div', DATA.section_names[s.code] || s.name);
      name.className = 'pf-freq-name';
      const track = el(item, 'div', '');
      track.className = 'pf-freq-track';
      const fill = el(track, 'div', '');
      fill.className = 'pf-freq-fill';
      fill.style.width = (s.seasons / DATA.total_seasons * 100) + '%';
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
    .map(n => ({ value: n, label: 'Chapter ' + n + ' · ' + DATA.chapters[n].name }));
  const yearItems = [...new Set(DATA.groups.flatMap(g => g.sources.map(s => s.year)))].sort();

  function sectionsFor(ch) {
    if (!ch || !DATA.chapters[ch]) return [];
    return DATA.chapters[ch].sections.map(s => ({ value: s.code, label: s.code + ' · ' + DATA.section_names[s.code] || s.name }));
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
    const sec = el(head, 'span', g.chapter + ' · ' + g.section + ' ' + (DATA.section_names[g.section] || ''));
    sec.className = 'pf-sec';

    card.appendChild(badges(g));

    const qbox = el(card, 'div', '');
    qbox.className = 'pf-imgbox';
    const qimg = el(qbox, 'img', '');
    qimg.src = g.qp;
    qimg.alt = g.gid + ' question';
    qimg.loading = 'lazy';

    if (g.secondary) {
      const sec2 = el(card, 'div', g.secondary);
      sec2.className = 'pf-secondary';
    }
    if (g.fine_codes && g.fine_codes.length) {
      const fc = el(card, 'div', '');
      fc.className = 'pf-codes';
      for (const c of g.fine_codes) fc.appendChild(el(fc, 'code', c));
    }

    const btn = el(card, 'button', 'Show Mark Scheme');
    btn.className = 'pf-answer-btn';
    btn.type = 'button';
    icon(btn, 'eye');

    const abox = el(card, 'div', '');
    abox.className = 'pf-answer-box';
    const lab = el(abox, 'span', 'Official Mark Scheme');
    lab.className = 'pf-ans-label';
    const mbox = el(abox, 'div', '');
    mbox.className = 'pf-imgbox';
    const mimg = el(mbox, 'img', '');
    mimg.src = g.ms;
    mimg.alt = g.gid + ' mark scheme';
    mimg.loading = 'lazy';

    btn.addEventListener('click', () => {
      const open = abox.classList.toggle('open');
      btn.lastChild.remove();
      icon(btn, open ? 'eye-off' : 'eye');
      btn.firstChild.textContent = open ? 'Hide Mark Scheme' : 'Show Mark Scheme';
    });

    return card;
  }

  function matches(g, f) {
    if (f.chapter && g.chapter !== Number(f.chapter)) return false;
    if (f.section && g.section !== f.section) return false;
    if (f.year && !g.sources.some(s => s.year === f.year)) return false;
    if (f.season && !g.sources.some(s => s.season === f.season)) return false;
    if (f.kw) {
      const hay = [g.gid, g.section, g.secondary, (DATA.section_names[g.section] || ''),
        g.fine_codes.join(' '), g.sources.map(s => s.label).join(' '),
        'Chapter ' + g.chapter, DATA.chapters[g.chapter].name].join(' ').toLowerCase();
      if (!hay.includes(f.kw.toLowerCase())) return false;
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
    list.replaceChildren();
    $('pf-count').textContent = hits.length + ' of ' + DATA.groups.length + ' question groups';
    if (!hits.length) {
      list.appendChild(el(list, 'div', 'No questions match. Try clearing a filter.')).className = 'pf-empty';
      return;
    }
    for (const g of hits) list.appendChild(renderCard(g));
  }

  function bind() {
    $('pf-f-chapter').addEventListener('change', () => {
      fillSelect($('pf-f-section'), sectionsFor($('pf-f-chapter').value), 'All sections');
      runList();
    });
    for (const id of ['pf-f-section', 'pf-f-year', 'pf-f-season']) {
      $(id).addEventListener('change', runList);
    }
    $('pf-f-kw').addEventListener('input', runList);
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
  function show() {
    if (!rendered) { render(); rendered = true; }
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
    if (!$('study').hidden || !$('revision').hidden || !$('journal').hidden) {
      page.hidden = true;
      $('paper-filter-link')?.removeAttribute('aria-current');
    }
  }

  function init() {
    if (!$('paper-filter-page') || !window.PAPER_FILTER) return;
    const link = $('paper-filter-link');
    if (link) link.onclick = () => show();

    const obs = new MutationObserver(hideIfSwitched);
    for (const id of ['study', 'revision', 'journal']) {
      const node = $(id);
      if (node) obs.observe(node, { attributes: true, attributeFilter: ['hidden'] });
    }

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

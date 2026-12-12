// ==UserScript==
// @name         Trợ lý Tin học Thầy Diễn
// @namespace    local.thaydien.helper
// @version      2.7
// @description  Hỗ trợ trả lời các dạng câu hỏi có đáp án trong dữ liệu trang
// @match        https://tinhocthaydien.id.vn/*
// @grant        unsafeWindow
// ==/UserScript==
(() => {
  'use strict';
  const page = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  const norm = s => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const visible = e => e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
  const optionText = e => { const c = (e.querySelector('span') || e).cloneNode(true); c.querySelector('b')?.remove(); c.querySelector('input')?.remove(); return norm(c.textContent); };
  let enabled = false, data = null, index = new Map(), truths = new Map(), busy = false, count = 0, words = [];
  const appScript = [...document.scripts].find(x => /\/app\.[a-f0-9]+\.js/.test(x.src));
  if (appScript) fetch(appScript.src).then(r => r.text()).then(src => {
    const m = src.match(/const VTV_TIN="([^"]*)",VTV_TV="([^"]*)"/);
    if (m) words = (m[1] + ';' + m[2]).split(';');
  }).catch(() => {});
  const seen = new WeakSet();
  const panel = document.createElement('button');
  panel.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:2147483647;padding:10px 14px;background:#1d4ed8;color:white;border:0;border-radius:10px;cursor:pointer;font:14px sans-serif';
  panel.textContent = 'Trợ lý: TẮT';
  document.documentElement.appendChild(panel);
  panel.onclick = () => { enabled = !enabled; panel.textContent = enabled ? 'Trợ lý: đang tìm câu hỏi' : 'Trợ lý: TẮT'; };
  function add(map, key, value) { if (!key) return; if (!map.has(key)) map.set(key, new Set()); map.get(key).add(value); }
  function build() {
    if (!page.__TD) return false;
    if (data === page.__TD) return true;
    data = page.__TD; index = new Map(); truths = new Map();
    const visited = new WeakSet();
    function visit(x) {
      if (!x || typeof x !== 'object' || visited.has(x)) return;
      visited.add(x);
      if (Array.isArray(x.o) && Number.isInteger(x.a) && x.a >= 0 && x.a < x.o.length) {
        const answer = norm(x.o[x.a]);
        if (typeof x.q === 'string') add(index, norm(x.q), answer);
        if (typeof x.t === 'string') add(index, norm(x.t), answer);
      }
      if (typeof x.t === 'string' && typeof x.a === 'boolean') add(truths, norm(x.t).replace(/^[a-d][).]\s*/i, ''), String(Number(x.a)));
      for (const v of Object.values(x)) if (v && typeof v === 'object') visit(v);
    }
    visit(data); return true;
  }
  function pick(question, opts) {
    const answers = index.get(norm(question)); if (!answers) return null;
    const matches = opts.filter(o => answers.has(optionText(o)));
    return matches.length === 1 ? matches[0] : null;
  }
  function click(target, after) {
    busy = true; target.click(); count++;
    panel.textContent = `Trợ lý: đã trả lời ${count} câu`;
    setTimeout(() => { if (enabled && after) { const next = after(); if (next && visible(next) && !next.disabled) next.click(); } busy = false; }, 800);
  }
  const pythonSolutions = new Map([
    ['sgk_nv1', '# a)\nprint((1+2+3+4+5+6+7+8+9+10)**3)\n# b)\nprint(1/2 + 1/3 + 1/4 + 1/5)\n# c)\nx, y = 2, 5\nprint((x+y)*(x**2+y**2-1))\n# d)\na, b, c = 2, 3, 4\nprint((a+b+c)*(a+b-c))\n'],
    ['sgk_nv2', 'R = 4.5\npi = 3.14\nprint("Chu vi hình tròn là:", 2*R*pi)\nprint("Diện tích hình tròn là:", pi*R*R)\n']
  ]);
  function fillPython() {
    const panelEl = document.querySelector('#pyPanel');
    if (!visible(panelEl)) return false;
    const selected = document.querySelector('#pyList .pyitem[aria-selected="true"]');
    const id = selected?.dataset.p;
    const solution = pythonSolutions.get(id);
    const editor = panelEl.querySelector('.codein textarea');
    if (!solution || !editor || seen.has(editor)) return false;
    const task = [...panelEl.querySelectorAll('p')].find(p => p.querySelector('b')?.textContent.includes('Đề bài'));
    const expected = (page.__TD?.[1] || []).find(x => x.id === id);
    if (!task || !expected || !norm(task.textContent).includes(norm(expected.task))) return false;
    seen.add(editor);
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    setter.call(editor, solution);
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    panel.textContent = 'Trợ lý: đã điền Python, hãy chạy thử và nộp';
    return true;
  }
  function scan() {
    if (!enabled || busy) return;
    if (!build()) { panel.textContent = 'Trợ lý: không đọc được dữ liệu trang'; return; }
    if (fillPython()) return;
    const typing = document.querySelector('.gpstage:not(.fin) .gpin:not(:disabled)');
    if (visible(typing)) {
      const stage = typing.closest('.gpstage');
      const passage = stage.querySelector('.gptext');
      if (passage) {
        const text = passage.textContent.normalize('NFC');
        const current = typing.value.normalize('NFC');
        if (!text.startsWith(current)) { panel.textContent = 'Luyện gõ: chữ đã nhập không khớp'; return; }
        const next = text.slice(current.length)[0];
        if (next) {
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
          setter.call(typing, typing.value + next);
          typing.dispatchEvent(new Event('input', {bubbles: true}));
          panel.textContent = 'Luyện gõ: đang tự nhập';
        }
        return;
      }
      const key = stage.querySelector('.gpbig > b');
      if (key) {
        const letter = norm(key.textContent).toLocaleLowerCase('vi');
        if (letter.length === 1) {
          typing.dispatchEvent(new KeyboardEvent('keydown', {key: letter, bubbles: true}));
          panel.textContent = 'Tìm phím: ' + letter;
        }
        return;
      }
    }
    const robot = document.querySelector('.rvwrap');
    if (visible(robot)) {
      const title = [...document.querySelectorAll('b')].find(e => visible(e) && /^Màn \d+:/.test(norm(e.textContent)));
      const number = title && +norm(title.textContent).match(/^Màn (\d+):/)[1];
      const level = page.__TD?.[343]?.[number - 1];
      if (level?.h) panel.textContent = 'Robot: ' + level.h;
    }
    const slots = document.querySelector('.vtvslots');
    if (visible(slots) && words.length) {
      const tiles = [...document.querySelectorAll('.vtvtiles .vtvt')];
      const lengths = [...slots.querySelectorAll('.vtvw')].map(e => e.querySelectorAll('.vtvs').length);
      const key = value => [...norm(value).toLocaleLowerCase('vi').replace(/\s/g, '')].sort().join('');
      const letters = key(tiles.map(e => e.textContent).join(''));
      const filled = [...slots.querySelectorAll('.vtvs')].map(e => norm(e.textContent).toLocaleLowerCase('vi'));
      const customWords = (() => { try { return (JSON.parse(localStorage.getItem('thtd:vtvcfg') || '{}').own || '').split(/[;\n]+/); } catch { return []; } })();
      const candidates = [...new Set([...words, ...customWords].map(w => norm(w).toLocaleLowerCase('vi')).filter(Boolean))].filter(w => {
        const chars = [...w.replace(/\s/g, '')];
        return w.split(/\s+/).map(x => [...x].length).join(',') === lengths.join(',') && key(w) === letters && filled.every((ch, i) => !ch || ch === chars[i]);
      });
      if (candidates.length) panel.textContent = 'Vua Tiếng Việt: ' + candidates.slice(0, 5).join(' / ');
      if (candidates.length === 1) {
        const firstEmpty = filled.findIndex(ch => !ch);
        if (firstEmpty >= 0 && filled.slice(firstEmpty).every(ch => !ch)) {
          const wanted = [...candidates[0].replace(/\s/g, '')][firstEmpty];
          const target = tiles.find(e => e.matches('button[data-vtt]:not(:disabled)') && norm(e.textContent).toLocaleLowerCase('vi') === wanted);
          if (target) { target.click(); return; }
        }
      }
      return;
    }
    const numberInput = document.querySelector('#dsForm #dsIn');
    if (visible(numberInput)) {
      const line = numberInput.closest('.vdcard')?.querySelector('.dsends b');
      const bounds = line?.textContent.match(/(\d+)\s*[–-]\s*(\d+)/);
      if (bounds) {
        const mid = Math.floor((Number(bounds[1]) + Number(bounds[2])) / 2);
        numberInput.placeholder = 'Gợi ý: ' + mid;
        panel.textContent = 'Đoán số: thử ' + mid;
      }
    }
    const groups = document.querySelectorAll('.qcard, .lcard, .q, .gsq .card, .opts, .dxq');
    for (const group of groups) {
      if (!visible(group) || seen.has(group)) continue;
      let opts = [...group.querySelectorAll('button.opt:not(:disabled), label.opt, button.chopt:not(:disabled), button.dxo:not(:disabled)')].filter(visible);
      if (!opts.length) continue;
      if (opts[0].matches('label') && group.querySelector('input:checked')) { seen.add(group); continue; }
      const root = group.classList.contains('opts') ? group.parentElement : group;
      const heading = root.querySelector('h3, h2, .qtext, .dxqt, .qh > span:nth-child(2), .card.stack > b');
      if (!heading) continue;
      const target = pick(heading.textContent, opts);
      if (!target) continue;
      seen.add(group);
      target.style.outline = '4px solid #16a34a';
      target.title = 'Đáp án tìm thấy trong dữ liệu trang';
      panel.textContent = 'Đáp án: ' + optionText(target);
      busy = true;
      setTimeout(() => {
        busy = false;
        if (!enabled || !target.isConnected || target.disabled) return;
        click(target, () => root.querySelector('#prNext button, .lvnext button, #lcNext') || root.parentElement?.querySelector('.gsq button.btn.sm.gold'));
      }, 700);
      return;
    }
    for (const row of document.querySelectorAll('.ds')) {
      if (!visible(row) || seen.has(row) || row.querySelector('[aria-pressed="true"]')) continue;
      const label = row.querySelector('span > span'); if (!label) continue;
      const key = norm(label.textContent).replace(/^[a-d][).]\s*/i, '');
      const values = truths.get(key); if (!values || values.size !== 1) continue;
      const target = row.querySelector(`button[data-v="${[...values][0]}"]`); if (!target) continue;
      seen.add(row); click(target); return;
    }
  }
  setInterval(scan, 35);
})();

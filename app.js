/* SOS — Zone 1 web app */
(function () {
  'use strict';

  const CFG = window.SOS_CONFIG || {};
  const QS = new URLSearchParams(location.search);
  const MOCK = QS.has('mock') || !CFG.API_URL;
  const SINGLE_MAX = 12 * 1024 * 1024;   // ảnh <= 12MB gửi 1 lần, lớn hơn thì chia khúc
  const LS = { token: 'sos_token', user: 'sos_user', boot: 'sos_boot', issues: 'sos_issues', det: 'sos_det' };
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };

  /* ======================= utils ======================= */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const norm = (s) => String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
  const fold = (s) => norm(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  const same = (a, b) => !!a && !!b && norm(String(a).split('_')[0]) === norm(String(b).split('_')[0]);
  const buzz = (ms = 10) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const uniq = (a) => Array.from(new Set(a.filter(Boolean))).sort((x, y) => x.localeCompare(y, 'vi'));
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const initials = (name) => {
    const p = String(name || '?').trim().split(/\s+/);
    return ((p.length > 1 ? p[p.length - 2][0] : '') + p[p.length - 1][0]).toUpperCase();
  };
  const firstName = (name) => String(name || '').trim().split(/\s+/).pop();
  const fmtSize = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.round(b / 1024) + ' KB');
  const pad = (n) => String(n).padStart(2, '0');
  function fmtDT(iso, withTime = true) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d)) return String(iso);
    return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + (withTime ? ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) : '/' + d.getFullYear());
  }
  // thời hạn tính theo ngày (không giờ)
  function relDue(iso) {
    if (!iso) return { text: '', cls: '' };
    const d = new Date(iso), t = new Date();
    const day = (x) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate());
    const n = Math.round((day(d) - day(t)) / 86400000);
    if (d < t) return { text: 'Trễ ' + Math.max(1, -n) + ' ngày', cls: 'late' };
    if (n === 0) return { text: 'Hạn hôm nay', cls: 'soon' };
    if (n === 1) return { text: 'Hạn ngày mai', cls: 'soon' };
    return { text: 'Còn ' + n + ' ngày', cls: '' };
  }
  function dateInput(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function localInput(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function plus3() {
    const d = new Date(Date.now() + 3 * 86400000);
    d.setMinutes(0, 0, 0);
    return d;
  }
  // Hạn tự động: hụt hàng 4 ngày không tính Chủ nhật, loại khác 3 ngày (máy chủ tính lại khi lưu)
  function autoDeadline(type) {
    const d = new Date();
    if (type !== 'Hụt hàng') { d.setDate(d.getDate() + 3); return d; }
    for (let n = 4; n > 0;) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0) n--; }
    return d;
  }
  function haversine(a, b) {
    const R = 6371, toR = (x) => (x * Math.PI) / 180;
    const dLat = toR(b.lat - a.lat), dLng = toR(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  const fmtKm = (km) => (km < 1 ? Math.round(km * 1000) + ' m' : km.toFixed(km < 10 ? 1 : 0) + ' km');

  const CHAIN_COLORS = ['#037EF3', '#0CB9C1', '#F48924', '#F85A40', '#7552CC', '#00C16E', '#E0A800', '#52565E', '#0263C0', '#08959C', '#D9701A', '#5B3DAF'];
  const chainColorMap = {};
  function chainColor(c) {
    if (!chainColorMap[c]) {
      let h = 0;
      for (const ch of String(c)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      chainColorMap[c] = CHAIN_COLORS[h % CHAIN_COLORS.length];
    }
    return chainColorMap[c];
  }
  const chainAbbr = (c) => String(c || '?').replace(/[^A-Za-zÀ-ỹ0-9 ]/g, ' ').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';
  const personColor = (n) => chainColor('p:' + n);
  // ảnh đại diện: ảnh nếu có, không thì chữ viết tắt
  function avatarId(name) {
    if (S.user && same(name, S.user.name) && S.user.avatar !== undefined) return S.user.avatar || '';
    return ((S.boot && S.boot.avatars) || {})[name] || '';
  }
  function face(name) {
    const id = avatarId(name);
    return id ? `<img class="face" src="${String(id).startsWith('data:') ? id : imgUrl(id, 160)}" alt="" loading="lazy" onerror="this.remove()">${esc(initials(name))}` : esc(initials(name));
  }

  function imgUrl(id, w = 600) {
    if (!id) return '';
    if (String(id).startsWith('mock')) return window.SOSMock.img(id);
    return 'https://lh3.googleusercontent.com/d/' + id + (w === 0 ? '=s0' : '=w' + w);
  }
  const fileUrl = (id) => (String(id).startsWith('mock') ? '#' : 'https://drive.google.com/file/d/' + id + '/view');

  /* ======================= icons ======================= */
  const P = {
    store: 'M4 10v10h16V10M3 10l1.8-6h14.4L21 10M3 10c0 1.7 1.3 2.6 3 2.6S9 11.7 9 10c0 1.7 1.3 2.6 3 2.6s3-.9 3-2.6c0 1.7 1.3 2.6 3 2.6s3-.9 3-2.6M10 20v-4.5h4V20',
    issue: 'M12 3.5l9 16H3zM12 10v4.2M12 17.2v.3',
    contact: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.7-3.6 3.8-5.5 7.5-5.5s6.8 1.9 7.5 5.5',
    pog: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
    pin: 'M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
    nav: 'M3.5 11l17-7.5-7.5 17-2-7.5z',
    phone: 'M5 3.5h3.5l1.8 4.5-2.3 1.5a11 11 0 0 0 6.5 6.5l1.5-2.3 4.5 1.8V19a2 2 0 0 1-2 2A16.5 16.5 0 0 1 3 5.5a2 2 0 0 1 2-2z',
    sort: 'M7 4v16M3.5 16.5L7 20l3.5-3.5M13 6h8M13 12h6M13 18h4',
    camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
    image: 'M4 5h16v14H4zM4 15l4.5-4.5 4 4 2.5-2.5L20 17M15.5 9.5h.01',
    x: 'M6 6l12 12M18 6L6 18',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    chev: 'M9 5l7 7-7 7',
    back: 'M15 5l-7 7 7 7',
    search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
    refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
    download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
    logout: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
    lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
    plus: 'M12 5v14M5 12h14',
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5V12l3 2',
    up: 'M12 19V6M6 11l6-6 6 6',
    chat: 'M4 5h16v11H9l-5 4z',
    users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.5-3.3 3.2-5 6.5-5s6 1.7 6.5 5M16 4.5a3.5 3.5 0 0 1 0 6.5M18 15c2 .5 3.3 2 3.5 5',
    shield: 'M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z',
    filter: 'M4 5h16l-6 7.5V19l-4 2v-8.5z',
    target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 12.5v-1',
    route: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 15V9a3 3 0 0 1 3-3h4M18 9v6a3 3 0 0 1-3 3h-4',
    trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5c0 3 1.5 4.5 3.7 4.8M16 6h3.5c0 3-1.5 4.5-3.7 4.8M12 13v4M8.5 20h7M10 17h4v3h-4z',
    play: 'M8 5.5v13l10-6.5z',
    history: 'M3.5 12a8.5 8.5 0 1 0 2.5-6M3.5 4v4.5H8M12 8v4l3 2',
    edit: 'M4 20h4l10.5-10.5-4-4L4 16zM13 7l4 4',
    trash: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5',
    send: 'M21 3L10.5 13.5M21 3l-6.5 18-4-7.5-7.5-4z',
    file: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h4'
  };
  const ic = (n, cls = 'icon') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[n]}"/></svg>`;

  /* ======================= state ======================= */
  const S = {
    token: store.get(LS.token) || '',
    user: JSON.parse(store.get(LS.user) || 'null'),
    boot: null,
    tab: 'stores',
    storeMode: null,
    filters: { q: '', chain: [], province: [], district: [], ss: [], sr: [] },
    storeLimit: 40,
    geo: null, geoState: 'idle',
    issues: null, issueScope: 'mine', issueFilters: { status: [], type: [], stype: [], chain: [], ss: [], sr: [] },
    users: null,
    details: {},
    celebrated: {},
    expand: {}
  };
  if (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4 || (navigator.deviceMemory && navigator.deviceMemory <= 3)) document.documentElement.classList.add('lite');

  /* ======================= API ======================= */
  async function api(action, payload = {}) {
    const body = Object.assign({ action, token: S.token }, payload);
    let j;
    if (MOCK) {
      await sleep(180 + Math.random() * 220);
      j = await window.SOSMock.handle(body);
    } else {
      let res;
      try {
        res = await fetch(CFG.API_URL, { method: 'POST', body: JSON.stringify(body), redirect: 'follow' });
      } catch (e) {
        throw new Error('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
      }
      try { j = await res.json(); } catch (e) { throw new Error('Máy chủ trả về dữ liệu lỗi (' + res.status + ')'); }
    }
    if (!j.ok) {
      if (j.code === 'AUTH') { logout(true); }
      if (j.code === 'MUST_CHANGE') { openChangePassword(true); }
      const err = new Error(j.error || 'Có lỗi xảy ra');
      err.code = j.code;
      throw err;
    }
    return j.data;
  }

  // Gửi ảnh lên Apps Script. Không dùng XHR upload.onprogress vì nó bắt trình duyệt gửi preflight (OPTIONS),
  // Apps Script không trả lời preflight -> lỗi mất kết nối. % hiển thị là ước lượng theo dung lượng.
  function xhrPost(body, onProgress, bytes) {
    if (MOCK) {
      return new Promise(async (resolve) => {
        for (let p = 0; p <= 1; p += 0.2) { onProgress && onProgress(p); await sleep(120); }
        resolve(await window.SOSMock.handle(body));
      });
    }
    const est = 1800 + ((bytes || 0) / (350 * 1024)) * 1000; // ~350 KB/s trên 4G + thời gian máy chủ
    const t0 = Date.now();
    const tick = onProgress ? setInterval(() => onProgress(Math.min(0.92, 1 - Math.exp(-((Date.now() - t0) / est) * 2.2))), 200) : null;
    return fetch(CFG.API_URL, { method: 'POST', body: JSON.stringify(body), redirect: 'follow' })
      .then((r) => r.json().catch(() => { throw new Error('Upload lỗi (' + r.status + ')'); }))
      .catch((e) => { throw new Error(e && /Upload lỗi/.test(e.message) ? e.message : 'Mất kết nối khi upload ảnh, kiểm tra mạng rồi thử lại'); })
      .finally(() => { if (tick) clearInterval(tick); onProgress && onProgress(1); });
  }
  function toB64(blob) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).split(',')[1] || '');
      r.onerror = () => rej(new Error('Không đọc được ảnh'));
      r.readAsDataURL(blob);
    });
  }
  // Upload ảnh gốc (không nén). meta: {purpose, code, type, tag}
  async function uploadImage(file, meta, onProgress) {
    const base = Object.assign({ token: S.token, name: file.name, mime: file.type || 'image/jpeg' }, meta);
    if (file.size <= SINGLE_MAX) {
      const data = await toB64(file);
      const j = await xhrPost(Object.assign({ action: 'uploadFile', data }, base), onProgress, file.size);
      if (!j.ok) throw new Error(j.error || 'Upload lỗi');
      return j.data;
    }
    const init = await api('uploadInit', Object.assign({ size: file.size }, meta, { name: file.name, mime: file.type || 'image/jpeg' }));
    const step = init.chunkBytes || 8 * 1024 * 1024;
    for (let off = 0; off < file.size; off += step) {
      const data = await toB64(file.slice(off, off + step));
      const j = await xhrPost({ action: 'uploadChunk', token: S.token, uploadId: init.uploadId, offset: off, data }, (p) => onProgress && onProgress((off + p * Math.min(step, file.size - off)) / file.size), Math.min(step, file.size - off));
      if (!j.ok) throw new Error(j.error || 'Upload lỗi');
    }
    return api('uploadFinish', { uploadId: init.uploadId, note: meta.note || '' });
  }

  /* ======================= feedback ======================= */
  // thông báo cho thao tác chạy nền: "Đang lưu…" → "Đã lưu" hoặc lỗi kèm nút Thử lại
  function pendingToast(msg) {
    let root = $('.toasts');
    if (!root) { root = document.createElement('div'); root.className = 'toasts'; document.body.appendChild(root); }
    const t = document.createElement('div');
    t.className = 'toast glass info pending';
    t.innerHTML = `<span class="ic"><span class="spin sm"></span></span><span class="msg">${esc(msg)}</span>`;
    root.appendChild(t);
    const bye = (ms) => setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, ms);
    return {
      done(m) { t.className = 'toast glass ok'; t.innerHTML = `<span class="ic">${ic('check', 'icon-sm')}</span><span>${esc(m)}</span>`; buzz(8); bye(2200); },
      fail(m, label, fn) {
        t.className = 'toast glass err';
        t.innerHTML = `<span class="ic">${ic('x', 'icon-sm')}</span><span>${esc(m)}</span>${label ? `<button class="toast-act">${esc(label)}</button>` : ''}`;
        buzz([20, 40, 20]);
        const b = $('.toast-act', t); if (b) b.onclick = () => { t.remove(); fn(); };
        bye(9000);
      }
    };
  }
  function toast(msg, kind = 'ok') {
    let root = $('.toasts');
    if (!root) { root = document.createElement('div'); root.className = 'toasts'; document.body.appendChild(root); }
    const t = document.createElement('div');
    t.className = 'toast glass ' + kind;
    t.innerHTML = `<span class="ic">${ic(kind === 'err' ? 'x' : kind === 'info' ? 'clock' : 'check', 'icon-sm')}</span><span>${esc(msg)}</span>`;
    root.appendChild(t);
    if (kind === 'err') buzz([20, 40, 20]); else buzz(8);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, kind === 'err' ? 4200 : 2600);
  }
  const COLORS = ['#037EF3', '#0CB9C1', '#F48924', '#F85A40', '#7552CC', '#00C16E', '#FFC845'];
  function burst(el) {
    if (!window.confetti) return;
    let x = 0.5, y = 0.6;
    if (el && el.getBoundingClientRect) {
      const r = el.getBoundingClientRect();
      x = (r.left + r.width / 2) / innerWidth; y = (r.top + r.height / 2) / innerHeight;
    }
    confetti({ particleCount: 70, spread: 70, startVelocity: 32, origin: { x, y }, colors: COLORS, scalar: .9, ticks: 160, disableForReducedMotion: true });
  }
  function celebrate() {
    if (!window.confetti) return;
    buzz([15, 30, 15, 30, 40]);
    const end = Date.now() + 1300;
    (function frame() {
      confetti({ particleCount: 6, angle: 60, spread: 60, origin: { x: 0, y: .7 }, colors: COLORS, disableForReducedMotion: true });
      confetti({ particleCount: 6, angle: 120, spread: 60, origin: { x: 1, y: .7 }, colors: COLORS, disableForReducedMotion: true });
      if (Date.now() < end) requestAnimationFrame(frame);
    })();
    setTimeout(() => confetti({ particleCount: 140, spread: 100, startVelocity: 40, origin: { y: .45 }, colors: COLORS, shapes: ['circle', 'square'], disableForReducedMotion: true }), 350);
  }
  function countUp(el) {
    const to = Number(el.dataset.to || 0);
    const suffix = el.dataset.suffix || '';
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || to === 0) { el.textContent = to + suffix; return; }
    const t0 = performance.now(), dur = 800;
    (function f(t) {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(to * e) + suffix;
      if (k < 1) requestAnimationFrame(f);
    })(t0);
  }
  function animateIn(root) {
    $$('[data-to]', root).forEach(countUp);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      $$('[data-w]', root).forEach((el) => { el.style.width = el.dataset.w; });
      $$('[data-off]', root).forEach((el) => { el.style.strokeDashoffset = el.dataset.off; });
    }));
  }
  function busy(btn, on, label) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.innerHTML = label || 'Đang lưu…'; }
    else { btn.disabled = false; if (btn.dataset.label) btn.innerHTML = btn.dataset.label; }
  }

  /* ======================= sheets ======================= */
  const sheetStack = [];
  function openSheet({ title = '', sub = '', body = '', foot = '', wide = false, cls = '', onClose } = {}) {
    const wrap = document.createElement('div');
    wrap.className = 'sheet-wrap';
    wrap.innerHTML = `<div class="sheet-backdrop"></div>
      <section class="sheet ${wide ? 'wide' : ''} ${cls}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="grabber"></div>
        <header class="sheet-head"><div class="grow"><h3>${title}</h3>${sub ? `<p>${sub}</p>` : ''}</div>
          <button class="icon-btn" data-close aria-label="Đóng">${ic('x')}</button></header>
        <div class="sheet-body">${body}</div>
        ${foot ? `<footer class="sheet-foot">${foot}</footer>` : ''}
      </section>`;
    document.body.appendChild(wrap);
    document.body.style.overflow = 'hidden';
    const api = {
      el: wrap, body: $('.sheet-body', wrap), foot: $('.sheet-foot', wrap),
      close() {
        if (wrap.classList.contains('closing')) return;
        wrap.classList.add('closing');
        $('.sheet', wrap).classList.add('closing');
        setTimeout(() => {
          wrap.remove();
          const i = sheetStack.indexOf(api);
          if (i >= 0) sheetStack.splice(i, 1);
          if (!sheetStack.length) document.body.style.overflow = '';
          onClose && onClose();
        }, 270);
      },
      setTitle(t, s) { $('.sheet-head h3', wrap).innerHTML = t; if (s !== undefined) { let p = $('.sheet-head p', wrap); if (!p) { p = document.createElement('p'); $('.sheet-head .grow', wrap).appendChild(p); } p.innerHTML = s; } }
    };
    $('.sheet-backdrop', wrap).onclick = () => api.close();
    $('[data-close]', wrap).onclick = () => api.close();
    // vuốt xuống để đóng (mobile)
    const sheet = $('.sheet', wrap), head = $('.sheet-head', wrap), grab = $('.grabber', wrap);
    let y0 = null, dy = 0;
    const start = (e) => { y0 = e.touches[0].clientY; dy = 0; sheet.style.transition = 'none'; };
    const move = (e) => { if (y0 === null) return; dy = Math.max(0, e.touches[0].clientY - y0); sheet.style.transform = `translateY(${dy}px)`; };
    const end = () => { if (y0 === null) return; sheet.style.transition = 'transform .3s var(--spring)'; if (dy > 110) api.close(); else sheet.style.transform = ''; y0 = null; };
    [head, grab].forEach((h) => { h.addEventListener('touchstart', start, { passive: true }); h.addEventListener('touchmove', move, { passive: true }); h.addEventListener('touchend', end); });
    sheetStack.push(api);
    return api;
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if ($('.viewer')) $('.viewer').remove();
      else if (sheetStack.length) sheetStack[sheetStack.length - 1].close();
    }
  });

  function viewer(ids, start = 0, labels = []) {
    let i = start;
    const v = document.createElement('div');
    v.className = 'viewer';
    const draw = () => {
      v.innerHTML = `<div class="vt"><button class="icon-btn" data-x aria-label="Đóng">${ic('x')}</button>
        <div class="grow">${esc(labels[i] || '')} ${ids.length > 1 ? `· ${i + 1}/${ids.length}` : ''}</div>
        <a class="icon-btn" href="${fileUrl(ids[i])}" target="_blank" rel="noopener" aria-label="Mở ảnh gốc">${ic('download')}</a></div>
        <div class="vi"><img src="${imgUrl(ids[i], 2000)}" alt="${esc(labels[i] || 'Ảnh')}"></div>`;
      $('[data-x]', v).onclick = () => v.remove();
    };
    draw();
    let x0 = null;
    v.addEventListener('touchstart', (e) => { if (e.touches.length === 1) x0 = e.touches[0].clientX; }, { passive: true });
    v.addEventListener('touchend', (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 60 && ids.length > 1) { i = (i + (dx < 0 ? 1 : -1) + ids.length) % ids.length; draw(); }
    });
    document.body.appendChild(v);
  }

  /* ======================= session ======================= */
  function saveSession(token, user) {
    S.token = token; S.user = user;
    store.set(LS.token, token);
    store.set(LS.user, JSON.stringify(user));
  }
  function logout(expired) {
    store.del(LS.token); store.del(LS.user); store.del(LS.boot); store.del(LS.issues); store.del(LS.det);
    S.token = ''; S.user = null; S.boot = null; S.issues = null; S.users = null; S.details = {};
    sheetStack.slice().forEach((s) => s.close());
    renderLogin(expired ? 'Phiên đăng nhập đã hết hạn, đăng nhập lại nhé.' : '');
  }

  function renderLogin(msg = '') {
    document.body.style.overflow = '';
    $('#app').innerHTML = `
      <main class="login">
        <form class="login-card glass" autocomplete="on" novalidate>
          <div class="logo logo-float">SOS</div>
          <h1>Zone 1 · Hồ Chí Minh - Bình Dương - Đồng Nai</h1>
          <p class="sub">Thông tin cửa hàng, POG và vấn đề cần xử lý.</p>
          <label class="field"><span>Tên đăng nhập</span><input class="input" name="u" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
          <label class="field"><span>Mật khẩu</span><input class="input" name="p" type="password" autocomplete="current-password" required></label>
          <div class="form-error">${esc(msg)}</div>
          <button class="btn btn-primary btn-block" type="submit">Đăng nhập</button>
          ${MOCK ? `<p class="sub" style="margin:14px 0 0;text-align:center">Bản chạy thử: đăng nhập <b>sr</b>, <b>ss</b>, <b>kam</b> hoặc <b>admin</b>, mật khẩu bất kỳ.</p>` : ''}
        </form>
      </main>`;
    const f = $('form');
    f.u.focus();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('button[type=submit]', f), errEl = $('.form-error', f);
      errEl.textContent = '';
      if (!f.u.value.trim() || !f.p.value) { errEl.textContent = 'Nhập tên đăng nhập và mật khẩu'; f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake'); return; }
      busy(btn, true, 'Đang đăng nhập…');
      try {
        const r = await api('login', { username: f.u.value.trim(), password: f.p.value });
        saveSession(r.token, r.user);
        buzz(12);
        if (r.user.mustChange) { busy(btn, false); openChangePassword(true); return; }
        await start();
      } catch (err) {
        busy(btn, false);
        errEl.textContent = err.message;
        f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake');
      }
    };
  }

  function openChangePassword(forced) {
    if ($('.sheet-wrap[data-pw]')) return;
    const sh = openSheet({
      title: forced ? 'Đặt mật khẩu mới' : 'Đổi mật khẩu',
      sub: forced ? 'Lần đầu đăng nhập, bạn cần đổi mật khẩu tạm.' : '',
      body: `<form id="pwf" novalidate>
        <label class="field"><span>Mật khẩu hiện tại</span><input class="input" name="o" type="password" autocomplete="current-password"></label>
        <label class="field"><span>Mật khẩu mới (tối thiểu 6 ký tự)</span><input class="input" name="n" type="password" autocomplete="new-password"></label>
        <label class="field"><span>Nhập lại mật khẩu mới</span><input class="input" name="c" type="password" autocomplete="new-password"></label>
        <div class="form-error"></div></form>`,
      foot: `<button class="btn btn-primary" id="pwSave">${ic('lock', 'icon-sm')} Lưu mật khẩu</button>`,
      onClose: () => { if (forced && S.user && S.user.mustChange) logout(); }
    });
    sh.el.dataset.pw = '1';
    const f = $('#pwf', sh.el), err = $('.form-error', sh.el), btn = $('#pwSave', sh.el);
    btn.onclick = async () => {
      err.textContent = '';
      if (f.n.value.length < 6) { err.textContent = 'Mật khẩu mới tối thiểu 6 ký tự'; return; }
      if (f.n.value !== f.c.value) { err.textContent = 'Hai lần nhập mật khẩu mới chưa khớp'; return; }
      busy(btn, true);
      try {
        const r = await api('changePassword', { oldPassword: f.o.value, newPassword: f.n.value });
        saveSession(r.token, r.user);
        sh.close();
        toast('Đã đổi mật khẩu');
        if (forced) await start();
      } catch (e) { busy(btn, false); err.textContent = e.message; }
    };
  }

  /* ======================= boot ======================= */
  /* Hiện ngay dữ liệu đã lưu trên máy, tải bản mới ở nền rồi cập nhật nhẹ (không vẽ lại cả trang) */
  async function start() {
    const cached = store.get(LS.boot);
    let fromCache = false;
    if (cached && !S.boot) {
      try {
        S.boot = JSON.parse(cached);
        if (S.boot.user && S.user && S.boot.user.username !== S.user.username) S.boot = null;
        else { if (!S.storeMode) S.storeMode = S.user && S.user.role === 'sr' ? 'today' : 'near'; renderShell(); fromCache = true; }
      } catch (e) { S.boot = null; }
    }
    if (!S.issues) { try { const ci = JSON.parse(store.get(LS.issues) || 'null'); if (ci && ci.u === (S.user || {}).username) { S.issues = ci.list; S.issuesStale = true; } } catch (e) {} }
    try { const cd = JSON.parse(store.get(LS.det) || 'null'); if (cd && cd.u === (S.user || {}).username) S.details = Object.assign({}, cd.map, S.details); } catch (e) {}
    if (!S.boot) renderShell(true);
    syncing(true);
    try {
      if (fromCache) await loadBootSoft(); else await loadBoot();
      prefetchDetails();
    } catch (e) {
      if (e.code !== 'AUTH' && e.code !== 'MUST_CHANGE') toast(fromCache ? 'Đang dùng dữ liệu đã lưu — ' + e.message : e.message, fromCache ? 'info' : 'err');
    } finally { syncing(false); }
  }
  // người dùng gõ xong (rời ô nhập) thì mới vẽ lại phần dữ liệu mới về trong lúc gõ
  document.addEventListener('focusout', () => setTimeout(() => {
    if (S.pendingRedraw && !(document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) { S.pendingRedraw = false; softRedraw(); }
  }, 150));
  // nút làm mới xoay nhẹ khi đang đồng bộ ở nền
  function syncing(on) {
    S.syncing = on;
    const b = $('#refreshBtn'); if (b) b.classList.toggle('syncing', on);
  }
  // bootstrap mới về: cập nhật dữ liệu, chỉ vẽ lại phần đang xem nếu người dùng không đang gõ/đang mở bảng
  async function loadBootSoft() {
    const b = await api('bootstrap');
    S.boot = b; S.user = b.user;
    store.set(LS.user, JSON.stringify(b.user));
    try { store.set(LS.boot, JSON.stringify(b)); } catch (e) {}
    updateBadge();
    const mb = $('#meBtn'); if (mb) mb.innerHTML = face(S.user.name);
    softRedraw();
    if (S.issuesStale) loadIssues(true).then(() => softRedraw('issues')).catch(() => {});
  }
  function softRedraw(only) {
    if (only && S.tab !== only) return;
    const busyTyping = document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName) && $('#view').contains(document.activeElement);
    if (busyTyping) { S.pendingRedraw = true; return; }
    const y = scrollY;
    if (S.tab === 'stores') renderStores();
    else if (S.tab === 'issues') { if (S.issues) drawIssues(); }
    else renderProgress(S.tab);
    scrollTo({ top: y });
  }
  // lưu chi tiết cửa hàng trên máy để lần sau mở ngay (tối đa 40 cửa hàng gần nhất)
  function saveDetails() {
    try {
      const keys = Object.keys(S.details).sort((x, y) => (S.details[y]._at || 0) - (S.details[x]._at || 0)).slice(0, 40);
      const map = {}; keys.forEach((k) => (map[k] = S.details[k]));
      store.set(LS.det, JSON.stringify({ u: S.user.username, map }));
    } catch (e) {}
  }
  async function getDetail(code, fresh) {
    const c = S.details[code];
    if (c && !fresh && c._at && Date.now() - c._at < 10 * 60 * 1000) return c;
    const d = await api('storeDetail', { code });
    d._at = Date.now();
    S.details[code] = d;
    saveDetails();
    return d;
  }
  // tải sẵn chi tiết cửa hàng của tuyến hôm nay (SR) hoặc vài cửa hàng gần nhất, 2 luồng song song
  async function prefetchDetails() {
    if (!S.boot || S.prefetched) return;
    S.prefetched = true;
    let codes = [];
    if (isSR()) codes = todayRoute().map((s) => s.code);
    codes = codes.filter((c) => !(S.details[c] && Date.now() - (S.details[c]._at || 0) < 10 * 60 * 1000)).slice(0, 15);
    const run = async () => { while (codes.length) { const c = codes.shift(); try { await getDetail(c, true); } catch (e) { return; } } };
    await Promise.all([run(), run()]);
  }
  async function loadBoot(hard) {
    if (hard) await api('refresh');
    const b = await api('bootstrap');
    S.boot = b; S.user = b.user;
    store.set(LS.user, JSON.stringify(b.user));
    try { store.set(LS.boot, JSON.stringify(b)); } catch (e) {}
    if (!S.storeMode) S.storeMode = b.user.role === 'sr' ? 'today' : 'near';
    renderShell();
  }

  const TABS = [
    { id: 'stores', label: 'Cửa hàng', icon: 'store' },
    { id: 'issues', label: 'Vấn đề', icon: 'issue' },
    { id: 'contact', label: 'Liên hệ', icon: 'contact' },
    { id: 'pog', label: 'POG', icon: 'pog' }
  ];

  function renderShell(loading) {
    const u = S.user || {};
    const badge = S.boot && S.boot.badge ? S.boot.badge.myOpen : 0;
    $('#app').innerHTML = `
      <div class="shell">
        <header class="topbar glass">
          <div class="brand"><b>SOS</b><small>Zone 1 · ${esc(u.roleLabel || '')}</small></div>
          <button class="icon-btn" id="refreshBtn" aria-label="Làm mới dữ liệu">${ic('refresh')}</button>
          <button class="avatar press" id="meBtn" aria-label="Tài khoản">${face(u.name)}</button>
        </header>
        <main class="main" id="view"></main>
        <nav class="tabbar glass" aria-label="Điều hướng">
          <span class="tab-ind"></span>
          ${TABS.map((t) => `<button class="tab ${S.tab === t.id ? 'active' : ''}" data-tab="${t.id}" aria-label="${t.label}">${ic(t.icon)}<span>${t.label}</span>${t.id === 'issues' && badge ? `<span class="badge">${badge}</span>` : ''}</button>`).join('')}
        </nav>
      </div>`;
    $$('.tab').forEach((b) => (b.onclick = () => { buzz(6); setTab(b.dataset.tab); }));
    $('#refreshBtn').onclick = async (e) => {
      const b = e.currentTarget;
      b.style.transition = 'transform .8s var(--ease)'; b.style.transform = 'rotate(360deg)';
      try { await loadBoot(true); S.issues = null; S.details = {}; toast('Đã cập nhật dữ liệu mới nhất'); } catch (err) { toast(err.message, 'err'); }
      setTimeout(() => { b.style.transform = ''; }, 820);
    };
    $('#meBtn').onclick = openMenu;
    moveInd();
    if (loading) { $('#view').innerHTML = `<div class="cards">${'<div class="skel"></div>'.repeat(6)}</div>`; return; }
    renderView();
  }
  function moveInd() {
    const ind = $('.tab-ind'), act = $('.tab.active');
    if (!ind || !act) return;
    const desktop = matchMedia('(min-width:1024px)').matches;
    if (desktop) { ind.style.transform = `translateY(${act.offsetTop}px)`; ind.style.width = ''; }
    else { ind.style.width = act.offsetWidth + 'px'; ind.style.transform = `translateX(${act.offsetLeft - 6}px)`; }
  }
  addEventListener('resize', () => moveInd());
  function setTab(id) {
    if (S.tab === id) { scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (S.tab === 'issues' && id !== 'issues') S.routeIssueCodes = null;
    S.tab = id;
    $$('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === id));
    moveInd();
    scrollTo({ top: 0 });
    renderView();
  }
  function renderView() {
    const v = $('#view');
    if (!v || !S.boot) return;
    v.classList.remove('view-enter'); void v.offsetWidth; v.classList.add('view-enter');
    const fab = $('.fab'); if (fab) fab.remove();
    if (S.tab === 'stores') renderStores();
    else if (S.tab === 'issues') renderIssues();
    else renderProgress(S.tab);
  }
  // số issue đang mở trên thẻ cửa hàng lấy từ máy chủ (đếm mọi issue của cửa hàng), tải lại nền sau khi tạo/đóng/chuyển cấp
  function refreshIssueCounts() {
    api('bootstrap').then((b) => {
      const m = {};
      b.stores.forEach((s) => { m[s.code] = s.issues || 0; });
      S.boot.stores.forEach((s) => { s.issues = m[s.code] || 0; });
      S.boot.badge = b.badge;
      store.set(LS.boot, JSON.stringify(S.boot));
      updateBadge();
      if (S.tab === 'stores' && !sheetStack.length) renderStores();
    }).catch(() => {});
  }
  function updateBadge() {
    const t = $('.tab[data-tab=issues]');
    if (!t) return;
    const n = S.boot.badge.myOpen;
    let b = $('.badge', t);
    if (!n) { b && b.remove(); return; }
    if (!b) { b = document.createElement('span'); b.className = 'badge'; t.appendChild(b); }
    b.textContent = n;
  }

  function openMenu() {
    if ($('.menu')) { $('.menu').remove(); return; }
    const u = S.user;
    const m = document.createElement('div');
    m.className = 'menu glass';
    m.innerHTML = `<div class="me me-row"><span class="avatar me-face">${face(u.name)}</span><span><b>${esc(u.name)}</b><small>${esc(u.roleLabel)} · ${esc(u.username)}</small></span></div>
      <button data-a="avatar">${ic('camera')} Ảnh đại diện</button>
      ${u.can.admin ? `<button data-a="admin">${ic('shield')} Quản lý tài khoản</button>` : ''}
      <button data-a="pw">${ic('lock')} Đổi mật khẩu</button>
      <button data-a="out">${ic('logout')} Đăng xuất</button>`;
    document.body.appendChild(m);
    const off = (e) => { if (!m.contains(e.target) && e.target.id !== 'meBtn') { m.remove(); document.removeEventListener('click', off, true); } };
    setTimeout(() => document.addEventListener('click', off, true));
    m.onclick = (e) => {
      const a = e.target.closest('button'); if (!a) return;
      m.remove();
      if (a.dataset.a === 'pw') openChangePassword(false);
      if (a.dataset.a === 'avatar') openAvatar();
      if (a.dataset.a === 'out') logout();
      if (a.dataset.a === 'admin') openAdmin();
    };
  }

  // đổi ảnh đại diện: cắt vuông giữa ảnh, thu về 320px JPEG rồi mới gửi
  function squareJpeg(file, size = 320) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const s = Math.min(img.naturalWidth, img.naturalHeight);
        const c = document.createElement('canvas'); c.width = c.height = size;
        const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
        g.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size);
        URL.revokeObjectURL(url);
        res(c.toDataURL('image/jpeg', 0.86));
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Không đọc được ảnh này, chọn ảnh JPG/PNG khác')); };
      img.src = url;
    });
  }
  function openAvatar() {
    const u = S.user;
    let dataUrl = '';
    const sh = openSheet({
      title: 'Ảnh đại diện', sub: esc(u.name),
      body: `<div class="av-edit"><div class="av-big" id="avPrev">${face(u.name)}</div></div>
        <div class="drop">
          <label>${ic('camera')}<span>Chụp ảnh</span><input type="file" accept="image/*" capture="user"></label>
          <label>${ic('image')}<span>Chọn từ máy</span><input type="file" accept="image/*"></label>
        </div>
        <p style="color:var(--muted);font-size:12.5px;margin:4px 2px 0;text-align:center">Ảnh được cắt vuông ở giữa. Mọi người trong team sẽ thấy ảnh này.</p>
        <div class="form-error"></div>`,
      foot: `${u.avatar ? `<button class="btn btn-ghost btn-danger" id="avDel">${ic('trash', 'icon-sm')} Xoá ảnh</button>` : `<button class="btn btn-ghost" data-close>Huỷ</button>`}<button class="btn btn-primary" id="avSave" disabled>${ic('check', 'icon-sm')} Lưu ảnh</button>`
    });
    const c = $('.sheet-foot [data-close]', sh.el); if (c) c.onclick = () => sh.close();
    const err = $('.form-error', sh.el), save = $('#avSave', sh.el);
    $$('.drop input', sh.el).forEach((inp) => (inp.onchange = async () => {
      const f = inp.files[0]; inp.value = '';
      if (!f) return;
      err.textContent = '';
      try {
        dataUrl = await squareJpeg(f);
        $('#avPrev', sh.el).innerHTML = `<img class="face" src="${dataUrl}" alt="Ảnh đại diện mới">`;
        save.disabled = false; buzz(8);
      } catch (x) { err.textContent = x.message; }
    }));
    const apply = (nu) => {
      S.user = Object.assign({}, S.user, nu);
      store.set(LS.user, JSON.stringify(S.user));
      if (S.boot) { S.boot.avatars = S.boot.avatars || {}; if (nu.avatar) S.boot.avatars[S.user.name] = nu.avatar; else delete S.boot.avatars[S.user.name]; S.boot.user = S.user; store.set(LS.boot, JSON.stringify(S.boot)); }
      const mb = $('#meBtn'); if (mb) mb.innerHTML = face(S.user.name);
    };
    save.onclick = async () => {
      busy(save, true, 'Đang lưu…');
      try {
        const nu = await api('setAvatar', { data: dataUrl.split(',')[1], mime: 'image/jpeg' });
        apply(nu); sh.close(); toast('Đã cập nhật ảnh đại diện');
      } catch (x) { busy(save, false); err.textContent = x.message; }
    };
    const del = $('#avDel', sh.el);
    if (del) del.onclick = async () => {
      busy(del, true, 'Đang xoá…');
      try { const nu = await api('setAvatar', { remove: true }); apply(nu); sh.close(); toast('Đã xoá ảnh đại diện'); } catch (x) { busy(del, false); err.textContent = x.message; }
    };
  }

  /* ======================= stores ======================= */
  const isSR = () => S.user && S.user.role === 'sr';
  function storeStats(list) {
    const ct = list.filter((s) => s.contact.status === 'done').length;
    const pogApp = list.filter((s) => s.pog !== 'na');
    const pg = pogApp.filter((s) => s.pog === 'done').length;
    return { total: list.length, ct, pogTotal: pogApp.length, pg };
  }
  function todayRoute() {
    const t = S.boot.today;
    return S.boot.stores.filter((s) => same(s.mcp, S.user.name) && s.days.includes(t.weekday) && s.weeks.includes(t.week));
  }
  const WD = { 1: 'Chủ nhật', 2: 'Thứ Hai', 3: 'Thứ Ba', 4: 'Thứ Tư', 5: 'Thứ Năm', 6: 'Thứ Sáu', 7: 'Thứ Bảy' };

  function requestGeo(force) {
    if (S.geoState === 'asking' || (S.geo && !force)) return Promise.resolve(S.geo);
    if (!navigator.geolocation) { S.geoState = 'denied'; return Promise.resolve(null); }
    S.geoState = 'asking';
    return new Promise((res) => {
      navigator.geolocation.getCurrentPosition(
        (p) => { S.geo = { lat: p.coords.latitude, lng: p.coords.longitude, at: Date.now() }; S.geoState = 'ok'; res(S.geo); },
        () => { S.geoState = 'denied'; res(null); },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
      );
    });
  }
  function withDist(list) {
    return list.map((s) => Object.assign({}, s, { km: S.geo && s.lat != null ? haversine(S.geo, s) : null }));
  }

  function renderStores() {
    const v = $('#view');
    const all = S.boot.stores;
    const u = S.user, sr = isSR();
    const t = S.boot.today;
    const scope = sr ? all : all;
    const st = storeStats(scope);
    const route = sr ? todayRoute() : [];
    const k1 = sr ? { v: route.length, l: 'Tuyến hôm nay', c: 'var(--sky)', w: null } : { v: st.total, l: 'Cửa hàng', c: 'var(--sky)', w: null };
    const ctP = pct(st.ct, st.total), pgP = pct(st.pg, st.pogTotal);
    const modes = sr ? [['today', 'Tuyến hôm nay'], ['filter', 'Lọc cửa hàng']] : [['near', 'Gần tôi'], ['filter', 'Lọc cửa hàng']];
    v.innerHTML = `
      <div class="greet"><div><h2>Chào ${esc(firstName(u.name))}</h2><p>${WD[t.weekday]}, ${fmtDT(t.date, false)}</p></div></div>
      <div class="kpis stagger">
        <button class="kpi glass press" style="--i:0;--c:${k1.c}" data-go="${sr ? 'today' : 'filter'}"><div class="v num" data-to="${k1.v}">0</div><div class="l">${k1.l}</div></button>
        <button class="kpi glass press" style="--i:1;--c:var(--mint)" data-go="contact"><div class="v num"><span data-to="${ctP}">0</span><small>%</small></div><div class="l">Liên hệ ${st.ct}/${st.total}</div><div class="bar"><i data-w="${ctP}%"></i></div></button>
        <button class="kpi glass press" style="--i:2;--c:var(--iris)" data-go="pog"><div class="v num"><span data-to="${pgP}">0</span><small>%</small></div><div class="l">POG ${st.pg}/${st.pogTotal}</div><div class="bar"><i data-w="${pgP}%"></i></div></button>
      </div>
      <div class="seg glass" role="tablist">${modes.map(([id, l]) => `<button role="tab" data-mode="${id}" class="${S.storeMode === id ? 'on' : ''}">${l}</button>`).join('')}<span class="thumb"></span></div>
      <div id="storeArea"></div>`;
    $$('.kpi', v).forEach((b) => (b.onclick = () => {
      const g = b.dataset.go;
      if (g === 'contact' || g === 'pog') setTab(g); else { S.storeMode = g; renderStores(); }
    }));
    $$('.seg button', v).forEach((b) => (b.onclick = () => { buzz(6); S.storeMode = b.dataset.mode; S.storeLimit = 40; placeThumb($('.seg', v)); renderStoreArea(); }));
    placeThumb($('.seg', v));
    animateIn(v);
    renderStoreArea();
  }
  function placeThumb(seg) {
    $$('button', seg).forEach((b) => b.classList.toggle('on', b.dataset.mode === S.storeMode));
    const cur = $('button.on', seg), th = $('.thumb', seg);
    if (cur && th) { th.style.width = cur.offsetWidth + 'px'; th.style.transform = `translateX(${cur.offsetLeft - 4}px)`; }
  }

  function storeCard(s, i, showDist) {
    const ctCls = s.contact.status === 'done' ? 'ok' : s.contact.status === 'refused' ? 'warn' : 'bad';
    const ctTip = s.contact.status === 'done' ? 'Đã cập nhật liên hệ' : s.contact.status === 'refused' ? 'Không xin được liên hệ' : 'Chưa có liên hệ';
    const ct = `<span class="ind ${ctCls}" title="${ctTip}" aria-label="${ctTip}">${ic('phone', 'icon-xs')}</span>`;
    const pgTip = s.pog === 'done' ? 'Đã có POG' : s.pog === 'na' ? 'Không áp dụng POG' : 'Chưa có POG';
    const pg = `<span class="ind ${s.pog === 'todo' ? 'bad' : 'ok'}" title="${pgTip}" aria-label="${pgTip}">POG</span>`;
    const n = s.issues || 0;
    const iss = `<span class="ind ${n ? 'warn' : 'muted'}" title="${n} vấn đề đang mở" aria-label="${n} vấn đề đang mở">${ic('issue', 'icon-xs')}${n}</span>`;
    const dist = showDist && s.km != null ? `<div class="dist">${fmtKm(s.km)}<small>cách bạn</small></div>` : `<span style="color:var(--muted)">${ic('chev', 'icon-sm')}</span>`;
    return `<button class="store card" style="--i:${i};--cc:${chainColor(s.chain)}" data-code="${esc(s.code)}">
      <span class="chain-av">${esc(chainAbbr(s.chain))}</span>
      <span class="body"><span class="name" style="display:block">${esc(s.name)}</span>
        <span class="meta" style="display:block">${esc(s.code)} · ${esc(s.district || s.province)}${!isSR() && s.sr ? ' · ' + esc(s.sr) : ''}</span>
        <span class="tags">${ct}${pg}${iss}</span></span>${dist}</button>`;
  }
  function bindStoreCards(root) {
    $$('.store[data-code]', root).forEach((b) => (b.onclick = () => { buzz(6); openStore(b.dataset.code); }));
  }

  async function renderStoreArea() {
    const area = $('#storeArea');
    if (!area) return;
    const mode = S.storeMode;
    if (mode === 'today') {
      const t = S.boot.today;
      let list = todayRoute();
      if (!list.length) {
        area.innerHTML = `<div class="empty">${emptyArt('route')}<b>Hôm nay không có cửa hàng trong tuyến</b>${WD[t.weekday]}, tuần ${t.week}. Chuyển sang "Lọc cửa hàng" để xem toàn bộ cửa hàng của bạn.</div>`;
        return;
      }
      if (S.geoState === 'idle') requestGeo().then(() => S.storeMode === 'today' && renderStoreArea());
      list = withDist(list);
      if (S.geo) list.sort((a, b) => (a.km ?? 1e9) - (b.km ?? 1e9));
      const done = list.filter((s) => s.contact.status === 'done' && (s.pog === 'done' || s.pog === 'na')).length;
      const openIss = list.reduce((n, s) => n + (s.issues || 0), 0);
      area.innerHTML = `
        ${geoNotice()}
        <div class="list-meta"><span><b>${list.length}</b> cửa hàng · ${WD[t.weekday]} tuần ${t.week}</span><span>${done}/${list.length} đủ liên hệ và POG</span></div>
        <div class="route-sum"><span class="ind ${openIss ? 'warn' : 'muted'}">${ic('issue', 'icon-xs')}${openIss}</span><span>${openIss ? openIss + ' vấn đề đang mở trên tuyến hôm nay' : 'Tuyến hôm nay không có vấn đề đang mở'}</span>${openIss ? '<button class="chip" id="routeIss">Xem</button>' : ''}</div>
        <div class="cards grid-2 stagger">${list.map((s, i) => storeCard(s, i, true)).join('')}</div>`;
      bindStoreCards(area); bindGeoNotice(area);
      const ri = $('#routeIss', area);
      if (ri) ri.onclick = () => { const codes = new Set(list.map((s) => s.code)); S.routeIssueCodes = codes; S.issueScope = 'all'; S.issueFilters = { status: OPEN_ST.slice(), type: [], stype: [], chain: [], ss: [], sr: [] }; setTab('issues'); };
      return;
    }
    if (mode === 'near') {
      if (S.geoState === 'idle') {
        area.innerHTML = `<div class="cards">${'<div class="skel"></div>'.repeat(4)}</div>`;
        await requestGeo();
        if (S.storeMode !== 'near') return;
      }
      if (!S.geo) {
        area.innerHTML = geoNotice() + `<div class="empty">${emptyArt('pin')}<b>Cần vị trí để tìm cửa hàng gần bạn</b>Cho phép trình duyệt dùng vị trí, hoặc chuyển sang "Lọc cửa hàng".</div>`;
        bindGeoNotice(area);
        return;
      }
      const list = withDist(S.boot.stores).filter((s) => s.km != null).sort((a, b) => a.km - b.km).slice(0, 10);
      area.innerHTML = `<div class="list-meta"><span><b>10</b> cửa hàng gần bạn nhất</span><button class="chip" id="reGeo">${ic('target', 'icon-sm')} Cập nhật vị trí</button></div>
        <div class="cards grid-2 stagger">${list.map((s, i) => storeCard(s, i, true)).join('')}</div>`;
      $('#reGeo').onclick = async () => { await requestGeo(true); renderStoreArea(); toast('Đã cập nhật vị trí', 'info'); };
      bindStoreCards(area);
      return;
    }
    renderFilterList(area);
  }
  // màn chờ khi mở cửa hàng / vấn đề: 4 chấm màu nhún nhảy + 1 dòng chữ
  const LOADER_ART = {
    // xe máy chạy: bánh xe quay, thân xe nhún, vạch đường trôi ngược
    bike: `<svg class="ld-bike" viewBox="0 0 200 110" aria-hidden="true">
      <g class="road"><rect x="0" y="96" width="34" height="5" rx="2.5"/><rect x="60" y="96" width="34" height="5" rx="2.5"/><rect x="120" y="96" width="34" height="5" rx="2.5"/><rect x="180" y="96" width="34" height="5" rx="2.5"/><rect x="240" y="96" width="34" height="5" rx="2.5"/></g>
      <g class="speed"><rect x="14" y="44" width="26" height="4" rx="2"/><rect x="4" y="58" width="34" height="4" rx="2"/><rect x="18" y="72" width="22" height="4" rx="2"/></g>
      <g class="bike-body">
        <path d="M78 74 L96 52 L128 52 L142 74 Z" fill="var(--iris)"/>
        <path d="M128 52 L138 36" stroke="#1f2430" stroke-width="5" stroke-linecap="round"/>
        <path d="M133 34 h12" stroke="#1f2430" stroke-width="5" stroke-linecap="round"/>
        <rect x="88" y="44" width="30" height="9" rx="4.5" fill="#1f2430"/>
        <rect x="58" y="40" width="26" height="22" rx="5" fill="var(--butter)"/><rect x="58" y="47" width="26" height="4" fill="var(--orange)"/>
        <g class="rider"><path d="M102 44 L110 22 L120 24 L114 46 Z" fill="var(--coral)"/><circle cx="117" cy="14" r="9" fill="var(--mint)"/><path d="M110 12 a9 9 0 0 1 16 -2 l-2 4 h-14z" fill="#fff" opacity=".85"/><path d="M114 26 L134 36" stroke="var(--coral)" stroke-width="5" stroke-linecap="round"/></g>
        <circle cx="146" cy="58" r="4" fill="var(--butter)"/>
      </g>
      <g class="wheel" style="transform-origin:84px 80px"><circle cx="84" cy="80" r="14" fill="#1f2430"/><circle cx="84" cy="80" r="6" fill="#fff"/><rect x="82.5" y="68" width="3" height="24" rx="1.5" fill="#fff" opacity=".7"/></g>
      <g class="wheel" style="transform-origin:140px 80px"><circle cx="140" cy="80" r="14" fill="#1f2430"/><circle cx="140" cy="80" r="6" fill="#fff"/><rect x="138.5" y="68" width="3" height="24" rx="1.5" fill="#fff" opacity=".7"/></g>
      <g class="puff"><circle cx="48" cy="80" r="5"/><circle cx="38" cy="76" r="4"/><circle cx="30" cy="82" r="3"/></g>
    </svg>`,
    // kính lúp soi qua thẻ vấn đề, có tia lấp lánh
    lens: `<svg class="ld-lens" viewBox="0 0 200 120" aria-hidden="true">
      <rect x="36" y="14" width="128" height="92" rx="14" fill="#fff" stroke="rgba(3,126,243,.18)" stroke-width="2"/>
      <rect x="50" y="30" width="44" height="9" rx="4.5" fill="var(--coral)" opacity=".85"/>
      <rect x="50" y="48" width="98" height="7" rx="3.5" fill="#dfe5ee"/><rect x="50" y="62" width="80" height="7" rx="3.5" fill="#dfe5ee"/><rect x="50" y="76" width="90" height="7" rx="3.5" fill="#dfe5ee"/>
      <circle cx="140" cy="34" r="6" fill="var(--butter)"/>
      <g class="glass-move">
        <circle cx="0" cy="0" r="22" fill="rgba(12,185,193,.16)" stroke="var(--iris)" stroke-width="7"/>
        <path d="M-8 -10 a12 12 0 0 1 12 -4" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"/>
        <path d="M16 16 L32 32" stroke="var(--orange)" stroke-width="10" stroke-linecap="round"/>
      </g>
      <g class="spark"><path d="M170 18 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z" fill="var(--butter)"/><path d="M28 92 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" fill="var(--mint)"/></g>
    </svg>`
  };
  function loaderHTML(text, kind) {
    const art = LOADER_ART[kind] || `<div class="hop">${['iris', 'mint', 'butter', 'coral'].map((c, i) => `<i style="--c:var(--${c});--d:${i * 0.12}s"></i>`).join('')}</div>`;
    return `<div class="sos-loader" role="status" aria-live="polite">${art}<span>${esc(text)}</span></div>`;
  }
  function emptyArt(icon) { return `<div class="art">${ic(icon)}</div>`; }
  function geoNotice() {
    if (S.geoState === 'denied') return `<div class="notice warn">${ic('pin')}<span>Chưa bật vị trí nên chưa tính được khoảng cách.</span><button class="chip" data-geo style="margin-left:auto">Thử lại</button></div>`;
    return '';
  }
  function bindGeoNotice(root) {
    const b = $('[data-geo]', root);
    if (b) b.onclick = async () => { S.geoState = 'idle'; await requestGeo(true); renderStoreArea(); };
  }

  const FILTER_DEFS = () => {
    const base = [['chain', 'Chuỗi'], ['province', 'Tỉnh/Thành'], ['district', 'Quận/Huyện']];
    return isSR() ? base : base.concat([['ss', 'Sales Sup'], ['sr', 'Sales Rep']]);
  };
  function filteredStores() {
    const f = S.filters, q = fold(f.q);
    return S.boot.stores.filter((s) => {
      if (f.chain.length && !f.chain.includes(s.chain)) return false;
      if (f.province.length && !f.province.includes(s.province)) return false;
      if (f.district.length && !f.district.includes(s.district)) return false;
      if (f.ss.length && !f.ss.includes(s.ss)) return false;
      if (f.sr.length && !f.sr.includes(s.sr)) return false;
      if (q && !fold(s.name + ' ' + s.code + ' ' + s.street + ' ' + s.district).includes(q)) return false;
      return true;
    });
  }
  function filterOptions(key) {
    let src = S.boot.stores;
    if (key === 'district' && S.filters.province.length) src = src.filter((s) => S.filters.province.includes(s.province));
    return uniq(src.map((s) => s[key]));
  }
  function renderFilterList(area) {
    const list = withDist(filteredStores());
    const shown = list.slice(0, S.storeLimit);
    const f = S.filters;
    area.innerHTML = `
      <div class="search">${ic('search')}<input class="input" id="q" type="search" placeholder="Tìm tên, mã hoặc địa chỉ cửa hàng" value="${esc(f.q)}" autocomplete="off"></div>
      <div class="chips">${FILTER_DEFS().map(([k, l]) => `<button class="chip ${f[k].length ? 'on' : ''}" data-f="${k}">${l}${f[k].length ? ` <span class="n">${f[k].length}</span>` : ''}</button>`).join('')}
        ${Object.keys(f).some((k) => k !== 'q' && f[k].length) ? `<button class="chip" data-clear>${ic('x', 'icon-sm')} Bỏ lọc</button>` : ''}</div>
      <div class="list-meta"><span><b>${list.length}</b> cửa hàng</span>${S.user.can.export ? `<button class="chip" id="expStores">${ic('download', 'icon-sm')} Xuất Excel</button>` : ''}</div>
      <div class="cards grid-2 stagger" id="storeList">${shown.length ? shown.map((s, i) => storeCard(s, i, !!S.geo)).join('') : `<div class="empty">${emptyArt('search')}<b>Không có cửa hàng phù hợp</b>Thử bỏ bớt điều kiện lọc.</div>`}</div>
      ${list.length > shown.length ? `<div style="text-align:center;margin:14px 0"><button class="btn btn-ghost" id="more">Xem thêm ${Math.min(40, list.length - shown.length)} cửa hàng</button></div>` : ''}`;
    const q = $('#q', area);
    let tmr;
    q.oninput = () => { clearTimeout(tmr); tmr = setTimeout(() => { S.filters.q = q.value; S.storeLimit = 40; const pos = q.selectionStart; renderFilterList(area); const nq = $('#q', area); nq.focus(); nq.setSelectionRange(pos, pos); }, 220); };
    $$('[data-f]', area).forEach((b) => (b.onclick = () => openFilterPicker(b.dataset.f, area)));
    const clr = $('[data-clear]', area);
    if (clr) clr.onclick = () => { Object.keys(S.filters).forEach((k) => { if (k !== 'q') S.filters[k] = []; }); renderFilterList(area); };
    const more = $('#more', area);
    if (more) more.onclick = () => { S.storeLimit += 40; renderFilterList(area); };
    const ex = $('#expStores', area);
    if (ex) ex.onclick = () => exportStores(list);
    bindStoreCards(area);
  }
  function openFilterPicker(key, area) {
    const label = FILTER_DEFS().find((d) => d[0] === key)[1];
    const opts = filterOptions(key);
    const sel = new Set(S.filters[key]);
    const counts = {};
    S.boot.stores.forEach((s) => { counts[s[key]] = (counts[s[key]] || 0) + 1; });
    const sh = openSheet({
      title: label, sub: 'Chọn một hoặc nhiều',
      body: `${opts.length > 8 ? `<div class="search">${ic('search')}<input class="input" id="fq" placeholder="Tìm ${label.toLowerCase()}"></div>` : ''}
        <div id="opts">${opts.map((o) => `<button class="pick ${sel.has(o) ? 'on' : ''}" data-v="${esc(o)}"><span class="box">${ic('check')}</span>${esc(o)}<span class="sub">${counts[o] || 0}</span></button>`).join('')}</div>`,
      foot: `<button class="btn btn-ghost" id="fClear">Bỏ chọn</button><button class="btn btn-primary" id="fApply">Áp dụng</button>`
    });
    $$('.pick', sh.el).forEach((b) => (b.onclick = () => { buzz(5); const v = b.dataset.v; sel.has(v) ? sel.delete(v) : sel.add(v); b.classList.toggle('on'); }));
    const fq = $('#fq', sh.el);
    if (fq) fq.oninput = () => { const q = fold(fq.value); $$('.pick', sh.el).forEach((b) => b.classList.toggle('hidden', !fold(b.dataset.v).includes(q))); };
    $('#fClear', sh.el).onclick = () => { sel.clear(); $$('.pick', sh.el).forEach((b) => b.classList.remove('on')); };
    $('#fApply', sh.el).onclick = () => {
      S.filters[key] = Array.from(sel);
      if (key === 'province') S.filters.district = S.filters.district.filter((d) => S.boot.stores.some((s) => s.district === d && (!sel.size || sel.has(s.province))));
      S.storeLimit = 40;
      sh.close();
      renderFilterList(area);
    };
  }

  /* ---------- store detail ---------- */
  function storeByCode(code) { return S.boot.stores.find((s) => String(s.code) === String(code)); }
  function replaceStore(ns) {
    const i = S.boot.stores.findIndex((s) => s.code === ns.code);
    if (i >= 0) S.boot.stores[i] = Object.assign({}, S.boot.stores[i], ns);
    try { store.set(LS.boot, JSON.stringify(S.boot)); } catch (e) {}
  }

  async function openStore(code, tab = 'issues') {
    const s0 = storeByCode(code);
    if (!s0) return;
    const sh = openSheet({ title: '', body: loaderHTML('Đang đi tìm cửa hàng…', 'bike'), cls: 'store-sheet', wide: true });
    $('.sheet-head', sh.el).style.paddingBottom = '0';
    let cur = tab;
    const draw = (d) => {
      const s = storeByCode(code) || s0;
      const addr = [s.street, s.ward, s.district, s.province].filter(Boolean).join(', ');
      const maps = s.lat != null ? `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.name + ' ' + addr)}`;
      const km = S.geo && s.lat != null ? fmtKm(haversine(S.geo, s)) : '';
      sh.body.innerHTML = `
        <div class="hero" style="--cc:${chainColor(s.chain)}">
          <div class="chainname">${esc(s.chain)} · ${esc(s.code)}${s.tier ? ' · hạng ' + esc(s.tier) : ''}</div>
          <h3>${esc(s.name)}</h3>
          <div class="addr">${esc(addr)}${km ? ' · cách ' + km : ''}</div>
          <div class="acts">
            <a href="${maps}" target="_blank" rel="noopener">${ic('nav', 'icon-sm')} Chỉ đường</a>
            ${s.contact.phone ? `<a href="tel:${esc(s.contact.phone)}">${ic('phone', 'icon-sm')} Gọi ${esc(firstName(s.contact.name))}</a>` : ''}
            ${canCreateIssue() ? `<button data-new-issue>${ic('issue', 'icon-sm')} Báo vấn đề</button>` : ''}
          </div>
        </div>
        <div class="tabs2" id="st2">${[['issues', 'Vấn đề'], ['contact', 'Liên hệ'], ['assort', 'Assortment'], ['ctkm', 'CTKM'], ['pog', 'POG']].map(([k, l]) => `<button data-k="${k}" class="${cur === k ? 'on' : ''}">${l}${k === 'issues' && (storeByCode(code) || {}).issues ? ` <span class="tab-n">${storeByCode(code).issues}</span>` : ''}</button>`).join('')}<span class="thumb"></span></div>
        <div id="stPane"></div>`;
      const ni = $('[data-new-issue]', sh.body); if (ni) ni.onclick = () => openIssueCreate(s.code);
      const tabsEl = $('#st2', sh.body);
      const place = () => { const on = $('button.on', tabsEl), th = $('.thumb', tabsEl); th.style.width = on.offsetWidth + 'px'; th.style.transform = `translateX(${on.offsetLeft - 4}px)`; };
      $$('button', tabsEl).forEach((b) => (b.onclick = () => { buzz(5); cur = b.dataset.k; $$('button', tabsEl).forEach((x) => x.classList.toggle('on', x === b)); place(); pane(); }));
      requestAnimationFrame(place);
      const pane = () => {
        const p = $('#stPane', sh.body);
        const st = storeByCode(code) || s0;
        p.className = 'pane'; void p.offsetWidth;
        if (cur === 'contact') p.innerHTML = contactPane(st);
        if (cur === 'assort') p.innerHTML = assortPane(d);
        if (cur === 'ctkm') p.innerHTML = ctkmPane(d);
        if (cur === 'pog') p.innerHTML = pogPane(st, d);
        if (cur === 'issues') { storeIssuesPane(p, st); return; }
        bindPane(p, st, d);
      };
      pane();
      sh.redraw = () => draw(d);
    };
    try {
      const c = S.details[code];
      const fresh = c && c._at && Date.now() - c._at < 10 * 60 * 1000;
      if (c) { if (c.store) replaceStore(c.store); draw(c); }
      if (!fresh) {
        const d = await getDetail(code, true);
        if (d.store) replaceStore(d.store);
        if (sh.el.isConnected && JSON.stringify(Object.assign({}, d, { _at: 0 })) !== JSON.stringify(Object.assign({}, c || {}, { _at: 0 }))) draw(d);
      }
    } catch (e) {
      if (S.details[code]) return sh;
      sh.body.innerHTML = `<div class="empty">${emptyArt('store')}<b>Không tải được cửa hàng</b>${esc(e.message)}</div>`;
    }
    return sh;

    // tab Vấn đề trong cửa hàng: danh sách vấn đề của riêng cửa hàng này
    async function storeIssuesPane(p, st) {
      p.innerHTML = loaderHTML('Đang kiểm tra vấn đề…', 'lens');
      try { await loadIssues(); } catch (e) { p.innerHTML = `<div class="empty"><b>Không tải được vấn đề</b>${esc(e.message)}</div>`; return; }
      if (cur !== 'issues') return;
      const mine = S.issues.filter((i) => String(i.code) === String(st.code));
      const openN = mine.filter(isOpenIssue).length;
      p.innerHTML = `<div class="section-t"><h4>Vấn đề tại cửa hàng</h4><span>${mine.length ? `${openN} đang mở · ${mine.length - openN} đã đóng` : ''}</span></div>
        <div class="cards stagger">${mine.length ? mine.map(issueCard).join('') : `<div class="empty" style="padding:22px 10px">${emptyArt('check')}<b>Cửa hàng chưa có vấn đề nào</b></div>`}</div>
        ${canCreateIssue() ? `<div style="margin-top:14px"><button class="btn btn-primary btn-block" data-store-new>${ic('issue', 'icon-sm')} Báo vấn đề cho cửa hàng này</button></div>` : ''}`;
      $$('.issue', p).forEach((b) => (b.onclick = () => { buzz(6); openIssue(b.dataset.id); }));
      const nb = $('[data-store-new]', p); if (nb) nb.onclick = () => openIssueCreate(st.code);
      animateIn(p);
    }

    function bindPane(p, st, d) {
      const ub = $('[data-upd-contact]', p);
      if (ub) ub.onclick = () => openContactForm(st, () => sh.redraw());
      const ab = $('#aq', p);
      if (ab) ab.oninput = () => { const q = fold(ab.value); $$('.sku', p).forEach((r) => r.classList.toggle('hidden', !fold(r.textContent).includes(q))); $$('.grp', p).forEach((g) => { const any = $$('.sku:not(.hidden)', g).length; g.classList.toggle('hidden', !any); if (q && any) g.open = true; }); $$('.brand-blk', p).forEach((b) => b.classList.toggle('hidden', !$$('.grp:not(.hidden)', b).length)); };
      $$('[data-ctf]', p).forEach((b) => (b.onclick = () => { S.ctkmFilter = b.dataset.ctf; $('#stPane', sh.body).innerHTML = ctkmPane(d); bindPane($('#stPane', sh.body), st, d); }));
      $$('[data-slot]', p).forEach((b) => (b.onclick = () => { const ids = JSON.parse(b.dataset.all); viewer(ids, Number(b.dataset.idx), JSON.parse(b.dataset.labels)); }));
      const pu = $('[data-pog-up]', p);
      if (pu) pu.onclick = () => openPogUpload(st, d, (pog) => { d.pog = Object.assign(d.pog, pog); sh.redraw(); setTimeout(() => { const t2 = $('#st2 button[data-k=pog]', sh.body); t2 && t2.click(); }, 30); });
      const hb = $('[data-hist]', p);
      if (hb) hb.onclick = () => loadHistory(st, $('#histBox', p), hb);
    }
  }

  function contactPane(s) {
    const c = s.contact;
    const tag = c.status === 'done' ? '<span class="tag done">Đã cập nhật</span>' : c.status === 'refused' ? '<span class="tag warn">Không xin được</span>' : '<span class="tag todo">Chưa có</span>';
    return `<div class="section-t"><h4>Người liên hệ</h4>${tag}</div>
      <div class="card"><dl class="kv">
        <dt>Họ tên</dt><dd>${esc(c.name) || '—'}</dd>
        <dt>Số điện thoại</dt><dd>${c.phone ? `<a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>` : '—'}</dd>
        <dt>Chức vụ</dt><dd>${esc(c.title) || '—'}</dd>
        <dt>Ghi chú</dt><dd>${esc(c.note) || '—'}</dd>
        <dt>Cập nhật</dt><dd>${c.at ? esc(c.at) + ' · ' + esc(c.by) : '—'}</dd>
      </dl></div>
      <div class="section-t"><h4>Phụ trách</h4></div>
      <div class="card"><dl class="kv">
        <dt>Sales Rep</dt><dd>${esc(s.sr) || '—'}</dd><dt>Sales Sup</dt><dd>${esc(s.ss) || '—'}</dd><dt>KAM</dt><dd>${esc(s.kam) || '—'}</dd>
        <dt>Tuyến</dt><dd>${s.days.length ? 'Thứ ' + s.days.map((d) => (d === 1 ? 'CN' : d)).join(', ') + ' · tuần ' + s.weeks.join(', ') : 'Chưa xếp tuyến'}</dd>
      </dl></div>
      ${s.canEdit ? `<div style="margin-top:16px"><button class="btn btn-primary btn-block" data-upd-contact>${ic('edit', 'icon-sm')} Cập nhật liên hệ</button></div>` : ''}`;
  }
  const SUB_RULES = [
    ['Bigen', 'BCT Bigen Cream Tone', /cream tone/i], ['Bigen', 'BST Bigen Silk Touch', /silk touch/i],
    ['Bigen', 'BSCC Bigen Speedy', /speedy conditioning/i], ['Bigen', 'BSH Bigen Nhật', /speedy color cream/i],
    ['Bigen', 'BHCC Bigen Xám', /speedy \d{3}/i], ['Bigen', 'BMS Bigen Men', /bigen 10\d/i],
    ['Cleo', 'Cleo Dưỡng sau tẩy lông', /sau tẩy lông/i], ['Cleo', 'Cleo Tẩy lông', /tẩy lông/i],
    ['Cleo', 'Cleo Body Scrub', /tẩy da chết/i], ['Cleo', 'Cleo Body Mist', /xịt thơm/i]
  ];
  function classify(name) {
    const r = SUB_RULES.find((x) => x[2].test(name));
    if (r) return [r[0], r[1]];
    return /cleo/i.test(name) ? ['Cleo', 'Cleo khác'] : /bigen/i.test(name) ? ['Bigen', 'Bigen khác'] : ['Khác', 'Khác'];
  }
  const BRAND_COLOR = { Bigen: 'var(--iris)', Cleo: 'var(--rose)' };
  const brandColor = (b) => BRAND_COLOR[b] || 'var(--muted)';
  // gom nhóm: [{brand, count, subs:[{sub, items}]}]
  function groupBrand(items, brandOf, subOf) {
    const order = (b) => (b === 'Bigen' ? 0 : b === 'Cleo' ? 1 : 2);
    const m = {};
    items.forEach((x) => { const b = brandOf(x) || 'Khác', s = subOf(x) || 'Khác'; ((m[b] = m[b] || {})[s] = m[b][s] || []).push(x); });
    return Object.keys(m).sort((a, b) => order(a) - order(b) || a.localeCompare(b, 'vi')).map((b) => ({
      brand: b, count: Object.values(m[b]).reduce((n, l) => n + l.length, 0),
      subs: Object.keys(m[b]).sort((a, c) => a.localeCompare(c, 'vi')).map((s) => ({ sub: s, items: m[b][s] }))
    }));
  }
  function groupHTML(groups, itemHTML, opts = {}) {
    return groups.map((g) => `<div class="brand-blk" style="--bc:${brandColor(g.brand)}">
      <div class="brand-h"><i></i>${esc(g.brand)}<span>${g.count} ${opts.unit || 'sản phẩm'}</span></div>
      ${g.subs.map((s) => `<details class="card grp" ${opts.collapsed ? '' : 'open'}><summary><span class="sub-dot"></span><span class="sub-n">${esc(s.sub)}</span><span class="tag iris plain">${s.items.length}</span>${ic('chev', 'icon-sm')}</summary>
        <div class="grp-body">${s.items.map(itemHTML).join('')}</div></details>`).join('')}
    </div>`).join('');
  }
  function assortPane(d) {
    const a = (d.assortment || []).map((x) => (x.sub ? x : Object.assign({}, x, { brand: classify(x.name)[0], sub: classify(x.name)[1] })));
    if (!a.length) return `<div class="empty">${emptyArt('pog')}<b>Chưa có assortment</b>Cửa hàng này chưa có danh sách sản phẩm.</div>`;
    const groups = groupBrand(a, (x) => x.brand, (x) => x.sub);
    return `<div class="section-t"><h4>${a.length} sản phẩm</h4><span>${groups.map((g) => esc(g.brand) + ' ' + g.count).join(' · ')}</span></div>
      ${a.length > 8 ? `<div class="search">${ic('search')}<input class="input" id="aq" placeholder="Tìm sản phẩm"></div>` : ''}
      ${groupHTML(groups, (x) => `<div class="sku"><span class="code">${esc(x.id)}</span><span>${esc(x.name)}</span></div>`)}`;
  }
  function ctkmPane(d) {
    const all = d.ctkm || [];
    if (!all.length) return `<div class="empty">${emptyArt('clock')}<b>Chuỗi này chưa có CTKM</b>Khi có chương trình mới sẽ hiện ở đây.</div>`;
    const f = S.ctkmFilter || 'now';
    const cnt = { now: all.filter((c) => c.state === 'active' || c.state === 'unknown').length, next: all.filter((c) => c.state === 'upcoming').length, past: all.filter((c) => c.state === 'ended').length };
    const list = all.filter((c) => (f === 'now' ? c.state === 'active' || c.state === 'unknown' : f === 'next' ? c.state === 'upcoming' : c.state === 'ended'));
    const st = { active: '<span class="tag done">Đang chạy</span>', upcoming: '<span class="tag warn">Sắp tới</span>', ended: '<span class="tag na">Đã kết thúc</span>', unknown: '<span class="tag info">Chưa rõ ngày</span>' };
    return `<div class="chips">
        <button class="chip ${f === 'now' ? 'on' : ''}" data-ctf="now">Đang chạy <span class="n">${cnt.now}</span></button>
        <button class="chip ${f === 'next' ? 'on' : ''}" data-ctf="next">Sắp tới <span class="n">${cnt.next}</span></button>
        <button class="chip ${f === 'past' ? 'on' : ''}" data-ctf="past">Đã kết thúc <span class="n">${cnt.past}</span></button></div>
      ${list.length ? groupHTML(groupBrand(list, (c) => c.brand, (c) => c.sub), (c) => `<div class="promo">
        <div class="top"><div><div class="t">${esc(c.sku)}</div><div style="color:var(--muted);font-size:12.5px;margin-top:2px">${esc(c.deal)}</div></div>${c.pct ? `<div class="pct">-${esc(String(c.pct).replace('-', ''))}</div>` : ''}</div>
        <div class="row">${st[c.state] || ''}<span>${ic('clock', 'icon-sm')} ${esc(c.period)}</span>
          ${c.price ? `<span class="price"><s>${esc(c.price)}</s> → <b>${esc(c.promo)}</b></span>` : ''}
          ${c.offer && c.offer !== 'Không áp dụng' ? `<span>Offer: ${esc(c.offer)}</span>` : ''}
          ${c.barcode ? `<span class="num">${esc(c.barcode)}</span>` : ''}</div>
        ${c.note ? `<div class="row">${esc(c.note)}</div>` : ''}</div>`, { unit: 'chương trình' }) : `<div class="empty"><b>Không có chương trình</b>Thử xem nhóm khác.</div>`}`;
  }
  const POG_LABEL = { bigen: 'POG Bigen', cleo: 'POG Cleo', shelf_bigen: 'Quầy kệ Bigen', shelf_cleo: 'Quầy kệ Cleo' };
  function pogPane(s, d) {
    const p = d.pog || { slots: {} };
    const statusTag = p.status === 'done' ? '<span class="tag done">Đã cập nhật POG</span>' : p.status === 'na' ? '<span class="tag na">Không áp dụng POG</span>' : '<span class="tag todo">Chưa cập nhật POG</span>';
    const slotGrid = (types) => {
      const items = [];
      types.forEach((t) => (p.slots[t] || ['', '']).forEach((id, j) => items.push({ id, label: POG_LABEL[t] + ' ' + (j + 1) })));
      const ids = items.filter((x) => x.id).map((x) => x.id), labels = items.filter((x) => x.id).map((x) => x.label);
      return `<div class="pog-grid stagger">${items.map((x, i) => x.id
        ? `<button class="slot has" style="--i:${i}" data-slot data-idx="${ids.indexOf(x.id)}" data-all='${esc(JSON.stringify(ids))}' data-labels='${esc(JSON.stringify(labels))}'><img loading="lazy" src="${imgUrl(x.id, 700)}" alt="${esc(x.label)}"><span class="lbl">${esc(x.label)}</span></button>`
        : `<div class="slot" style="--i:${i}">${esc(x.label)}<br>chưa có ảnh</div>`).join('')}</div>`;
    };
    const hasShelf = ['shelf_bigen', 'shelf_cleo'].some((t) => (p.slots[t] || []).some(Boolean));
    return `<div class="section-t"><h4>POG chuẩn</h4>${statusTag}</div>
      ${p.note ? `<div class="notice">${ic('chat')}<span>${esc(p.note)}</span></div>` : ''}
      ${slotGrid(['bigen', 'cleo'])}
      ${s.canEdit ? `<div style="margin-top:14px"><button class="btn btn-primary btn-block" data-pog-up>${ic('camera', 'icon-sm')} Cập nhật POG</button></div>` : ''}
      ${hasShelf ? `<div class="section-t"><h4>Ảnh quầy kệ thực tế</h4><span>chỉ xem</span></div>${slotGrid(['shelf_bigen', 'shelf_cleo'])}` : ''}
      <div class="section-t"><h4>Lịch sử ảnh</h4><span>${p.photoCount ? p.photoCount + ' ảnh trên Drive' : ''}</span></div>
      <div id="histBox"><button class="btn btn-ghost btn-block" data-hist>${ic('history', 'icon-sm')} Xem ảnh cũ</button></div>`;
  }
  async function loadHistory(s, box, btn) {
    busy(btn, true, 'Đang tải…');
    try {
      const h = await api('pogHistory', { code: s.code });
      if (!h.files.length) { box.innerHTML = '<div class="empty" style="padding:14px">Chưa có ảnh nào.</div>'; return; }
      const ids = h.files.map((f) => f.id), labels = h.files.map((f) => f.label + ' · ' + f.at + (f.by ? ' · ' + f.by : ''));
      box.innerHTML = `<div class="hist stagger">${h.files.map((f, i) => `<button style="--i:${i}" data-i="${i}"><img loading="lazy" src="${imgUrl(f.id, 300)}" alt=""><span>${esc(f.label)}<br>${esc(f.at.slice(0, 10))}</span></button>`).join('')}</div>`;
      $$('button[data-i]', box).forEach((b) => (b.onclick = () => viewer(ids, Number(b.dataset.i), labels)));
    } catch (e) { busy(btn, false); toast(e.message, 'err'); }
  }

  function openContactForm(s, done, prefill, pmode, preason) {
    const c = prefill && !prefill.refused ? { name: prefill.name, phone: prefill.phone, title: prefill.title, note: prefill.note, status: 'done' } : s.contact;
    const titles = S.boot.contactTitles || [];
    const reasons = S.boot.refuseReasons || ['Chuỗi không cho cung cấp', 'Cửa hàng trưởng không đồng ý', 'Cửa hàng đang đóng cửa', 'Không gặp được người phụ trách', 'Khác'];
    let mode = pmode || (c.status === 'refused' ? 'refused' : 'ok');
    let reason = preason || '';
    const sh = openSheet({
      title: 'Cập nhật liên hệ', sub: esc(s.name),
      body: `<div class="seg glass" id="cmode" style="margin-bottom:14px"><button data-mode="ok">Có thông tin liên hệ</button><button data-mode="refused">Không xin được</button><span class="thumb"></span></div>
        <form id="cf" novalidate>
        <div id="okFields">
          <label class="field"><span>Họ tên người liên hệ</span><input class="input" name="name" value="${esc(c.name)}" autocomplete="off"></label>
          <label class="field"><span>Số điện thoại</span><input class="input" name="phone" type="tel" inputmode="tel" value="${esc(c.phone)}" placeholder="09xx xxx xxx"></label>
          <div class="field"><span>Chức vụ</span><div class="radio-row" id="titles">${titles.map((t) => `<button type="button" class="chip ${c.title === t ? 'on' : ''}" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div>
            <input class="input" name="title" style="margin-top:8px" value="${esc(c.title)}" placeholder="Hoặc nhập chức vụ khác"></div>
        </div>
        <div id="noFields" class="hidden">
          <div class="field"><span>Lý do không xin được</span><div class="radio-row" id="reasons">${reasons.map((t) => `<button type="button" class="chip" data-r="${esc(t)}" ${t === reason ? 'class="chip on"' : ''}>${esc(t)}</button>`).join('')}</div></div>
        </div>
        <label class="field"><span>Ghi chú</span><textarea class="input" name="note" placeholder="Giờ dễ liên hệ, người thay thế…">${c.status === 'refused' ? '' : esc(c.note)}</textarea></label>
        <div class="form-error"></div></form>`,
      foot: `<button class="btn btn-ghost" data-close>Huỷ</button><button class="btn btn-primary" id="cSave">${ic('check', 'icon-sm')} Lưu liên hệ</button>`
    });
    const f = $('#cf', sh.el);
    $('.sheet-foot [data-close]', sh.el).onclick = () => sh.close();
    const seg = $('#cmode', sh.el);
    const setMode = (m) => {
      mode = m;
      $$('button', seg).forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
      const on = $('button.on', seg), th = $('.thumb', seg);
      th.style.width = on.offsetWidth + 'px'; th.style.transform = `translateX(${on.offsetLeft - 4}px)`;
      $('#okFields', sh.el).classList.toggle('hidden', m !== 'ok');
      $('#noFields', sh.el).classList.toggle('hidden', m === 'ok');
    };
    $$('button', seg).forEach((b) => (b.onclick = () => { buzz(5); setMode(b.dataset.mode); }));
    requestAnimationFrame(() => setMode(mode));
    $$('#titles .chip', sh.el).forEach((b) => (b.onclick = () => { buzz(5); $$('#titles .chip', sh.el).forEach((x) => x.classList.toggle('on', x === b)); f.title.value = b.dataset.t; }));
    $$('#reasons .chip', sh.el).forEach((b) => (b.onclick = () => { buzz(5); $$('#reasons .chip', sh.el).forEach((x) => x.classList.toggle('on', x === b)); reason = b.dataset.r; }));
    $('#cSave', sh.el).onclick = async (e) => {
      const btn = e.currentTarget, err = $('.form-error', sh.el);
      err.textContent = '';
      let payload;
      if (mode === 'refused') {
        if (!reason) { err.textContent = 'Chọn lý do không xin được'; return; }
        payload = { code: s.code, refused: true, reason, note: f.note.value.trim() };
      } else {
        const phone = f.phone.value.replace(/[^\d+]/g, '');
        if (!f.name.value.trim()) { err.textContent = 'Nhập họ tên người liên hệ'; f.name.focus(); return; }
        if (!/^(\+?84|0)\d{8,10}$/.test(phone)) { err.textContent = 'Số điện thoại chưa đúng (VD 0901234567)'; f.phone.focus(); return; }
        payload = { code: s.code, name: f.name.value.trim(), phone, title: f.title.value.trim(), note: f.note.value.trim() };
      }
      // phản hồi ngay: cập nhật màn hình trước, gửi server ở nền; lỗi thì hoàn lại và cho thử lại
      const before = storeStats(S.boot.stores);
      const old = JSON.parse(JSON.stringify(storeByCode(s.code) || s));
      const now = new Date();
      const optimistic = Object.assign({}, old, { contact: mode === 'refused'
        ? { name: '', phone: '', title: '', note: 'Không xin được: ' + reason + (payload.note ? ' — ' + payload.note : ''), status: 'refused', at: now.toLocaleDateString('vi-VN'), by: S.user.name }
        : { name: payload.name, phone: payload.phone, title: payload.title, note: payload.note, status: 'done', at: now.toLocaleDateString('vi-VN'), by: S.user.name } });
      replaceStore(optimistic);
      if (S.details[s.code]) S.details[s.code].store = optimistic;
      sh.close();
      if (mode !== 'refused') burst(btn);
      done && done();
      afterProgressChange(before);
      softRedraw();
      const t = pendingToast(mode === 'refused' ? 'Đang ghi nhận…' : 'Đang lưu liên hệ…');
      api('updateContact', payload).then((r) => {
        replaceStore(r.store);
        if (S.details[s.code]) { S.details[s.code].store = r.store; saveDetails(); }
        t.done(mode === 'refused' ? 'Đã ghi nhận không xin được liên hệ' : 'Đã lưu liên hệ');
      }).catch((x) => {
        replaceStore(old);
        if (S.details[s.code]) S.details[s.code].store = old;
        softRedraw();
        done && done();
        t.fail('Chưa lưu được liên hệ ' + s.name + ': ' + x.message, 'Thử lại', () => openContactForm(old, done, payload, mode, reason));
      });
    };
  }
  function renderStoreAreaSoft() {
    // vẽ lại KPI + danh sách, giữ nguyên chế độ đang xem
    if (S.tab === 'stores') renderStores();
  }
  function afterProgressChange(before) {
    const now = storeStats(S.boot.stores);
    if ((before.ct < before.total && now.ct === now.total) || (before.pg < before.pogTotal && now.pg === now.pogTotal)) setTimeout(celebrate, 400);
  }

  // Cập nhật POG: 2 khu riêng cho Bigen và Cleo, mỗi khu tối đa 2 ảnh; điền 1 hoặc cả 2
  function openPogUpload(s, d, done) {
    const TYPES = [['bigen', 'POG Bigen'], ['cleo', 'POG Cleo']];
    const files = { bigen: [], cleo: [] };
    const block = ([t, label]) => `<div class="pog-up" data-t="${t}">
        <div class="pog-up-h"><b>${label}</b><span class="cnt" data-cnt="${t}">0/2 ảnh</span></div>
        <div class="drop">
          <label>${ic('camera')}<span>Chụp ảnh</span><input type="file" accept="image/*" capture="environment" data-t="${t}"></label>
          <label>${ic('image')}<span>Chọn từ máy</span><input type="file" accept="image/*" multiple data-t="${t}"></label>
        </div>
        <div class="previews" data-pv="${t}"></div>
      </div>`;
    const sh = openSheet({
      title: 'Cập nhật POG', sub: esc(s.name) + ' · ảnh gốc, không nén',
      body: `${TYPES.map(block).join('')}
        <p style="color:var(--muted);font-size:12.5px;margin:4px 2px 10px">Chỉ cần chọn ảnh cho loại muốn cập nhật. Mỗi loại tối đa 2 ảnh; ảnh mới thành POG 1, ảnh cũ chuyển xuống POG 2 và vẫn giữ trong lịch sử.</p>
        <label class="field"><span>Ghi chú POG (không bắt buộc)</span><textarea class="input" id="pnote" placeholder="VD: kệ mới, đã đổi vị trí Cleo"></textarea></label>
        <div class="form-error"></div>`,
      foot: `<button class="btn btn-ghost" data-close>Huỷ</button><button class="btn btn-primary" id="pSave" disabled>${ic('up', 'icon-sm')} Tải ảnh lên</button>`
    });
    $('.sheet-foot [data-close]', sh.el).onclick = () => sh.close();
    const saveBtn = $('#pSave', sh.el);
    const total = () => files.bigen.length + files.cleo.length;
    const draw = (t) => {
      const pv = $(`[data-pv="${t}"]`, sh.el);
      pv.innerHTML = files[t].map((f, i) => `<div class="pv" data-i="${i}"><img src="${f.url}" alt=""><button class="x" data-rm="${i}" aria-label="Bỏ ảnh">${ic('x', 'icon-sm')}</button><span class="sz">${fmtSize(f.file.size)}</span><div class="prog"><i></i></div></div>`).join('');
      $$('[data-rm]', pv).forEach((b) => (b.onclick = () => { const i = Number(b.dataset.rm); URL.revokeObjectURL(files[t][i].url); files[t].splice(i, 1); draw(t); }));
      $(`[data-cnt="${t}"]`, sh.el).textContent = files[t].length + '/2 ảnh';
      $(`.pog-up[data-t="${t}"]`, sh.el).classList.toggle('has', files[t].length > 0);
      const n = total();
      saveBtn.disabled = !n;
      saveBtn.innerHTML = `${ic('up', 'icon-sm')} ${n ? 'Tải ' + n + ' ảnh lên' : 'Tải ảnh lên'}`;
    };
    $$('.drop input', sh.el).forEach((inp) => (inp.onchange = () => {
      const t = inp.dataset.t, arr = files[t];
      const picked = Array.from(inp.files).filter((f) => /^image\//.test(f.type || 'image/'));
      let skipped = 0;
      picked.forEach((f) => { if (arr.length < 2) arr.push({ file: f, url: URL.createObjectURL(f) }); else skipped++; });
      if (skipped) toast('Mỗi loại tối đa 2 ảnh', 'info');
      inp.value = '';
      buzz(8);
      draw(t);
    }));
    saveBtn.onclick = async () => {
      const err = $('.form-error', sh.el);
      err.textContent = '';
      busy(saveBtn, true, 'Đang tải ảnh…');
      $$('[data-rm]', sh.el).forEach((b) => b.remove());
      $$('.drop', sh.el).forEach((x) => x.classList.add('locked'));
      const before = storeStats(S.boot.stores);
      const note = $('#pnote', sh.el).value.trim();
      let pog = null, noteSent = false;
      try {
        for (const [t] of TYPES) {
          const arr = files[t];
          // upload ảnh chọn sau trước, để ảnh chọn đầu tiên nằm ở vị trí 1
          for (let i = arr.length - 1; i >= 0; i--) {
            if (arr[i].done) continue;
            const el = $(`[data-pv="${t}"] .pv[data-i="${i}"]`, sh.el), bar = $('.prog i', el);
            const last = !noteSent && i === 0;
            const r = await uploadImage(arr[i].file, { purpose: 'pog', code: s.code, type: t, note: last ? note : '' }, (p) => { bar.style.width = Math.round(p * 100) + '%'; });
            if (last) noteSent = true;
            arr[i].done = true;
            bar.style.width = '100%';
            el.classList.add('ok');
            pog = r.pog;
          }
        }
        if (note && pog) pog.note = note;
        replaceStore({ code: s.code, pog: 'done' });
        S.details[s.code] && (S.details[s.code].store = Object.assign({}, S.details[s.code].store || {}, { pog: 'done' }));
        const doneTypes = TYPES.filter(([t]) => files[t].length).map(([, l]) => l).join(' và ');
        toast('Đã cập nhật ' + doneTypes);
        burst(saveBtn);
        await sleep(650);
        sh.close();
        done && done(pog);
        afterProgressChange(before);
        if (S.tab === 'stores') renderStoreAreaSoft();
      } catch (x) {
        busy(saveBtn, false);
        $$('.drop', sh.el).forEach((el) => el.classList.remove('locked'));
        err.textContent = x.message + ' — ảnh đã tải xong vẫn được giữ, bấm lại để tải tiếp ảnh còn lại.';
      }
    };
  }

  /* ======================= issues ======================= */
  const OOS = 'Hụt hàng', PO_SHIP = 'Có PO đang giao', PO_PART = 'Đã giao xong một phần PO', PO_DONE = 'Đã giao xong PO';
  // các bước PO chỉ có ở case hụt hàng. Trễ hạn là cờ riêng (is.overdue), không phải trạng thái
  const ISSUE_ST = ['Mở', PO_SHIP, PO_PART, PO_DONE, 'Đóng'];
  function issueStatus(is) {
    if (is.status === 'Đóng') return 'Đóng';
    return is.type === OOS && is.po ? (is.poDone ? PO_DONE : is.poPart ? PO_PART : PO_SHIP) : 'Mở';
  }
  const OPEN_ST = ['Mở', PO_SHIP, PO_PART, PO_DONE];
  // hạn hiển thị: hụt hàng đã giao xong PO thì chỉ còn chờ ảnh, không có hạn
  const issueDue = (is) => (is.type === OOS && is.poDone ? { text: 'Chờ ảnh để đóng', cls: '', icon: 'camera' } : relDue(is.deadline));
  // loại cửa hàng theo cơ chế đặt hàng: chuỗi lai = PO, tập trung = non-PO
  const storeType = (is) => {
    if (is.storeType !== undefined) return is.storeType || 'Chưa rõ';
    const o = norm((storeByCode(is.code) || {}).order);
    return o === 'chuỗi lai' ? 'PO' : o === 'tập trung' ? 'non-PO' : 'Chưa rõ';
  };
  const issueVal = (is, k) => (k === 'status' ? issueStatus(is) : k === 'stype' ? storeType(is) : is[k]);
  const ISSUE_SORTS = [['new', 'Mới tạo trước'], ['type', 'Loại case'], ['stype', 'Loại cửa hàng (PO, non-PO)']];
  const typeRank = (t) => { const i = (S.boot.issueTypes || []).indexOf(t); return i < 0 ? 99 : i; };
  const stypeRank = (t) => ({ PO: 0, 'non-PO': 1 })[t] ?? 2;
  function sortIssues(list) {
    const by = S.issueSort;
    if (by !== 'type' && by !== 'stype') return list;
    const rank = by === 'type' ? (i) => typeRank(i.type) : (i) => stypeRank(storeType(i));
    return list.slice().sort((a, b) => rank(a) - rank(b) || new Date(b.created) - new Date(a.created));
  }
  const isOpenIssue = (is) => is.status !== 'Đóng';
  const issueHolder = (is) => is.holder || is.assignee;
  const isMine = (is) => same(is.assignee, S.user.name) || same(issueHolder(is), S.user.name);
  function statusTag(st) {
    const m = { 'Mở': 'iris', 'Có PO đang giao': 'info', 'Đã giao xong một phần PO': 'part', 'Đã giao xong PO': 'warn', 'Đã chuyển cấp': 'warn', 'Đóng': 'done' };
    return `<span class="tag ${m[st] || 'na'}">${esc(st)}</span>`;
  }
  const statusColor = (st) => ({ 'Mở': 'var(--iris)', 'Có PO đang giao': 'var(--sky)', 'Đã giao xong một phần PO': '#7A5BD0', 'Đã giao xong PO': 'var(--orange)', 'Đóng': 'var(--mint)' })[st] || 'var(--muted)';

  async function loadIssues(force) {
    if (S.issues && !force && !S.issuesStale) return S.issues;
    S.issues = await api('issues');
    S.issuesStale = false;
    try { store.set(LS.issues, JSON.stringify({ u: S.user.username, list: S.issues })); } catch (e) {}
    S.boot.badge.myOpen = S.issues.filter((i) => (isMine(i) && isOpenIssue(i)) || i.alert).length;
    updateBadge();
    return S.issues;
  }
  async function renderIssues() {
    const v = $('#view');
    addFab();
    if (S.issues && S.issuesStale) {
      drawIssues();
      loadIssues(true).then(() => softRedraw('issues')).catch(() => {});
      return;
    }
    if (!S.issues) v.innerHTML = `<div class="cards">${'<div class="skel" style="height:110px"></div>'.repeat(4)}</div>`;
    try { await loadIssues(); } catch (e) { v.innerHTML = `<div class="empty">${emptyArt('issue')}<b>Không tải được vấn đề</b>${esc(e.message)}<div style="margin-top:12px"><button class="btn btn-ghost" id="retryIss">${ic('refresh', 'icon-sm')} Thử lại</button></div></div>`; const rb = $('#retryIss', v); if (rb) rb.onclick = () => renderIssues(); return; }
    if (S.tab !== 'issues') return;
    drawIssues();
  }
  // Sales Rep không được tạo vấn đề
  function canCreateIssue() {
    const u = S.user || {};
    return u.group !== 'sr' && u.role !== 'sr' && !(u.can && u.can.createIssue === false);
  }
  function addFab() {
    if (!canCreateIssue()) return;
    if ($('.fab')) return;
    const b = document.createElement('button');
    b.className = 'fab'; b.setAttribute('aria-label', 'Tạo vấn đề'); b.innerHTML = ic('plus');
    b.onclick = () => { buzz(10); openIssueCreate(); };
    document.body.appendChild(b);
  }
  function drawIssues() {
    const v = $('#view');
    const all = S.issues;
    const me = S.user.name;
    const mineAll = all.filter(isMine);
    const open = all.filter(isOpenIssue);
    const late = all.filter((i) => i.overdue);
    const myOpen = mineAll.filter(isOpenIssue);
    const alerts = all.filter((i) => i.alert);
    const waitPhoto = all.filter((i) => issueStatus(i) === PO_DONE && i.can.close);
    const f = S.issueFilters;
    let list = S.issueScope === 'mine' ? mineAll : all;
    if (S.routeIssueCodes) list = list.filter((i) => S.routeIssueCodes.has(i.code));
    if (S.issueLateOnly) list = list.filter((i) => i.overdue);
    if (S.issueAlertOnly) list = list.filter((i) => i.alert);
    list = sortIssues(list.filter((i) => Object.keys(f).every((k) => !f[k].length || f[k].includes(issueVal(i, k)))));
    const sortName = (ISSUE_SORTS.find((x) => x[0] === S.issueSort) || ISSUE_SORTS[0])[1];
    const defs = [['status', 'Trạng thái'], ['type', 'Loại case'], ['stype', 'Loại cửa hàng'], ['chain', 'Chuỗi']].concat(isSR() ? [] : [['ss', 'Sales Sup'], ['sr', 'Sales Rep']]);
    v.innerHTML = `
      <div class="greet"><div><h2>Vấn đề tại cửa hàng</h2><p>${S.issueSort && S.issueSort !== 'new' ? 'Xếp theo ' + sortName.charAt(0).toLowerCase() + sortName.slice(1) : 'Mới tạo hiện trên cùng'}</p></div></div>
      <div class="kpis stagger">
        <button class="kpi glass press" style="--i:0;--c:var(--iris)" data-k="mine"><div class="v num" data-to="${myOpen.length}">0</div><div class="l">Giao cho tôi</div></button>
        <button class="kpi glass press" style="--i:1;--c:var(--sky)" data-k="open"><div class="v num" data-to="${open.length}">0</div><div class="l">Đang mở</div></button>
        <button class="kpi glass press" style="--i:2;--c:var(--coral)" data-k="late"><div class="v num" data-to="${late.length}">0</div><div class="l">Trễ hạn</div></button>
      </div>
      ${alerts.length ? `<button class="case-alert" data-late>${ic('issue')}<span><b>${alerts.length} case hụt hàng quá hạn giao PO</b>Đã tới hạn mà PO chưa giao xong. Bấm để xem.</span></button>` : ''}
      ${waitPhoto.length ? `<button class="case-alert ok" data-wait>${ic('camera')}<span><b>${waitPhoto.length} case đã giao xong PO, chờ ảnh</b>Chụp ảnh tại cửa hàng là đóng được.</span></button>` : ''}
      <div class="seg glass"><button data-mode="mine">Giao cho tôi</button><button data-mode="all">Tất cả</button><span class="thumb"></span></div>
      <div class="search issue-search">${ic('search')}<input class="input" id="isq" type="search" placeholder="Tìm theo tên cửa hàng" value="${esc(S.issueQuery || '')}" autocomplete="off"></div>
      <div class="chips">${defs.map(([k, l]) => `<button class="chip ${f[k].length ? 'on' : ''}" data-f="${k}">${l}${f[k].length ? ` <span class="n">${f[k].length}</span>` : ''}</button>`).join('')}
        ${S.routeIssueCodes ? `<span class="chip on">Tuyến hôm nay</span>` : ''}${S.issueLateOnly ? '<span class="chip on">Trễ hạn</span>' : ''}${S.issueAlertOnly ? '<span class="chip on">Quá hạn giao PO</span>' : ''}${Object.values(f).some((x) => x.length) || S.routeIssueCodes || S.issueAlertOnly || S.issueLateOnly ? `<button class="chip" data-clear>${ic('x', 'icon-sm')} Bỏ lọc</button>` : ''}</div>
      <div class="list-meta"><span id="isCount"></span><button class="chip ${S.issueSort && S.issueSort !== 'new' ? 'on' : ''}" id="sortIssues" style="margin-left:auto">${ic('sort', 'icon-sm')} Sắp xếp</button>${S.user.can.export ? `<button class="chip" id="expIssues">${ic('download', 'icon-sm')} Xuất Excel</button>` : ''}</div>
      <div class="cards stagger" id="isCards"></div>`;
    // tìm theo tên/mã cửa hàng: chỉ vẽ lại danh sách, giữ nguyên ô nhập
    let shown = list;
    const fill = () => {
      const q = fold((S.issueQuery || '').trim());
      shown = q ? list.filter((i) => fold(`${i.store} ${i.code}`).includes(q)) : list;
      $('#isCount', v).innerHTML = `<b>${shown.length}</b> vấn đề`;
      $('#isCards', v).innerHTML = shown.length ? shown.map(issueCard).join('')
        : q ? `<div class="empty">${emptyArt('search')}<b>Không có cửa hàng nào khớp "${esc(S.issueQuery.trim())}"</b>Thử gõ ít chữ hơn, hoặc chuyển sang "Tất cả".</div>`
        : `<div class="empty">${emptyArt('check')}<b>${S.issueScope === 'mine' ? 'Không có vấn đề nào giao cho bạn' : 'Chưa có vấn đề nào'}</b>${canCreateIssue() ? 'Gặp vấn đề tại cửa hàng thì bấm nút + để báo.' : 'Vấn đề của các cửa hàng bạn phụ trách sẽ hiện ở đây.'}</div>`;
      $$('.issue', v).forEach((b) => (b.onclick = () => { buzz(6); openIssue(b.dataset.id); }));
    };
    fill();
    $('#isq', v).oninput = (e) => { S.issueQuery = e.target.value; fill(); };
    const seg = $('.seg', v);
    $$('button', seg).forEach((b) => b.classList.toggle('on', b.dataset.mode === S.issueScope));
    const th = $('.thumb', seg), on = $('button.on', seg);
    requestAnimationFrame(() => { th.style.width = on.offsetWidth + 'px'; th.style.transform = `translateX(${on.offsetLeft - 4}px)`; });
    $$('button', seg).forEach((b) => (b.onclick = () => { buzz(5); S.issueScope = b.dataset.mode; drawIssues(); }));
    $$('.kpi', v).forEach((b) => (b.onclick = () => {
      const k = b.dataset.k;
      S.issueAlertOnly = S.issueLateOnly = false;
      S.issueFilters = { status: [], type: [], stype: [], chain: [], ss: [], sr: [] };
      if (k === 'mine') { S.issueScope = 'mine'; S.issueFilters.status = OPEN_ST.slice(); }
      if (k === 'open') { S.issueScope = 'all'; S.issueFilters.status = OPEN_ST.slice(); }
      if (k === 'late') { S.issueScope = 'all'; S.issueLateOnly = true; }
      drawIssues();
    }));
    $$('[data-f]', v).forEach((b) => (b.onclick = () => issueFilterPicker(b.dataset.f, defs.find((d) => d[0] === b.dataset.f)[1])));
    const clr = $('[data-clear]', v);
    if (clr) clr.onclick = () => { S.issueFilters = { status: [], type: [], stype: [], chain: [], ss: [], sr: [] }; S.routeIssueCodes = null; S.issueAlertOnly = S.issueLateOnly = false; drawIssues(); };
    const jump = (sel, status, alertOnly) => { const b = $(sel, v); if (b) b.onclick = () => { buzz(5); S.issueScope = 'all'; S.issueFilters = { status, type: [], stype: [], chain: [], ss: [], sr: [] }; S.routeIssueCodes = null; S.issueLateOnly = false; S.issueAlertOnly = alertOnly; drawIssues(); }; };
    jump('[data-late]', [], true);
    jump('[data-wait]', [PO_DONE], false);
    $('#sortIssues', v).onclick = issueSortPicker;
    const ex = $('#expIssues', v);
    if (ex) ex.onclick = () => exportIssues(shown);
    animateIn(v);
  }
  function issueCard(is, i) {
    const st = issueStatus(is);
    const due = isOpenIssue(is) ? issueDue(is) : { text: is.status === 'Đóng' ? 'Đóng ' + fmtDT(is.closedAt) : '', cls: '' };
    return `<button class="issue card" style="--i:${i};--sc:${is.overdue ? 'var(--coral)' : statusColor(st)}" data-id="${esc(is.id)}">
      <div class="r1"><span class="id">${esc(is.id)}</span><span class="tag iris plain">${esc(is.type)}</span>${is.level > 1 ? `<span class="tag warn plain">Cấp ${is.level}</span>` : ''}<span style="margin-left:auto">${fmtDT(is.created)}</span></div>
      <div class="t">${esc(is.title)}</div>
      <div class="s">${esc(is.store)} · ${esc(is.chain)}${storeType(is) === 'Chưa rõ' ? '' : ' · ' + storeType(is)}</div>
      <div class="r3">${statusTag(st)}<span class="who"><i style="--wc:${personColor(is.assignee)}">${face(is.assignee)}</i>${esc(is.assignee)}</span>${is.level > 1 ? `<span class="who" title="Đang giữ ở cấp ${is.level}">${ic('up', 'icon-sm')}<i style="--wc:${personColor(issueHolder(is))}">${esc(initials(issueHolder(is)))}</i>${esc(firstName(issueHolder(is)))}</span>` : ''}
        ${due.text ? `<span class="due ${due.cls}">${ic(due.icon || 'clock', 'icon-sm')} ${due.text}</span>` : ''}</div></button>`;
  }
  function issueSortPicker() {
    const now = S.issueSort || 'new';
    const sh = openSheet({ title: 'Sắp xếp', body: ISSUE_SORTS.map(([k, l]) => `<button class="pick ${k === now ? 'on' : ''}" data-v="${k}"><span class="box">${ic('check')}</span>${l}</button>`).join('') });
    $$('.pick', sh.el).forEach((b) => (b.onclick = () => { buzz(5); S.issueSort = b.dataset.v; sh.close(); drawIssues(); }));
  }
  function issueFilterPicker(key, label) {
    const src = S.issueScope === 'mine' ? S.issues.filter(isMine) : S.issues;
    const opts = key === 'status' ? ISSUE_ST : key === 'type' ? S.boot.issueTypes : key === 'stype' ? ['PO', 'non-PO'] : uniq(src.map((i) => i[key]));
    const sel = new Set(S.issueFilters[key]);
    const sh = openSheet({
      title: label,
      body: opts.length ? opts.map((o) => `<button class="pick ${sel.has(o) ? 'on' : ''}" data-v="${esc(o)}"><span class="box">${ic('check')}</span>${esc(o)}</button>`).join('') : '<div class="empty">Chưa có dữ liệu để lọc.</div>',
      foot: `<button class="btn btn-ghost" id="fc">Bỏ chọn</button><button class="btn btn-primary" id="fa">Áp dụng</button>`
    });
    $$('.pick', sh.el).forEach((b) => (b.onclick = () => { buzz(5); const v = b.dataset.v; sel.has(v) ? sel.delete(v) : sel.add(v); b.classList.toggle('on'); }));
    $('#fc', sh.el).onclick = () => { sel.clear(); $$('.pick', sh.el).forEach((b) => b.classList.remove('on')); };
    $('#fa', sh.el).onclick = () => { S.issueFilters[key] = Array.from(sel); sh.close(); drawIssues(); };
  }

  async function getUsers() {
    if (!S.users) S.users = await api('users');
    return S.users;
  }

  async function openIssue(id) {
    const sh = openSheet({ title: esc(id), body: loaderHTML('Đang kiểm tra vấn đề…', 'lens'), wide: true });
    let is;
    try { is = await api('issueGet', { id }); } catch (e) { sh.body.innerHTML = `<div class="empty"><b>Không tải được</b>${esc(e.message)}</div>`; return; }
    const draw = () => {
      const st = issueStatus(is);
      const due = issueDue(is);
      sh.setTitle(esc(is.title), `${esc(is.id)} · ${esc(is.type)}`);
      const lv = is.levels.map((L, i) => {
        const cur = i === is.levels.length - 1;
        const ls = is.status === 'Đóng' ? 'Đóng' : cur ? issueStatus(is) : 'Đã chuyển cấp';
        const who = L.level > 1 && L.escTo ? L.escTo : L.assignee;
        return `<div class="step ${cur && isOpenIssue(is) ? 'cur' : ''}" style="--dc:${ls === 'Đã chuyển cấp' ? 'var(--orange)' : statusColor(ls)}"><span class="dot">${L.level}</span><div class="bd">
          <b>${esc(who)}</b> ${ls === 'Đã chuyển cấp' ? '<span class="tag warn">Đã chuyển cấp</span>' : statusTag(ls)}
          <p>${L.level === 1 ? 'Người phụ trách' : 'Được chuyển cấp đến'} · hạn ${fmtDT(L.deadline, false)}${L.closedAt ? ' · đóng ' + fmtDT(L.closedAt) : ''}</p>
          ${L.escReason ? `<p>Chuyển từ ${esc(L.escBy)}: “${esc(L.escReason)}”</p>` : ''}
          ${L.note ? `<p>Ghi chú: ${esc(L.note)}</p>` : ''}
          ${L.evidence && L.evidence.length ? `<div class="thumbs" style="margin-top:6px">${L.evidence.map((p, k) => `<button data-ev="${i}" data-k="${k}"><img src="${imgUrl(p, 200)}" alt="Bằng chứng"></button>`).join('')}</div>` : ''}
        </div></div>`;
      }).join('');
      const actions = [];
      if (is.can.escalate) actions.push(`<button class="btn btn-ghost" data-act="esc">${ic('up', 'icon-sm')} Chuyển cấp</button>`);
      if (is.can.close) actions.push(`<button class="btn btn-mint" data-act="close">${ic('check', 'icon-sm')} Đóng vấn đề</button>`);
      if (is.can.po && !is.po) actions.push(`<button class="btn btn-ghost po-btn" data-act="po">${ic('file', 'icon-sm')} Đính kèm PO</button>`);
      if (is.can.poDone && is.po && !is.poDone) actions.push(`<button class="btn btn-ghost po-btn" data-act="podone">${ic('check', 'icon-sm')} Đã giao xong PO</button>`);
      if (is.can.edit) actions.push(`<button class="btn btn-ghost" data-act="edit">${ic('edit', 'icon-sm')} Sửa</button>`);
      if (is.can.delete) actions.push(`<button class="btn btn-ghost btn-danger" data-act="del">${ic('trash', 'icon-sm')} Xoá</button>`);
      sh.body.innerHTML = `
        <div class="card" style="padding:14px;margin-bottom:12px">
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">${statusTag(st)}<span class="tag warn plain">Cấp ${is.level}</span>${due.text && isOpenIssue(is) ? `<span class="due ${due.cls}" style="margin-left:auto">${ic(due.icon || 'clock', 'icon-sm')} ${due.text}</span>` : ''}</div>
          <dl class="kv" style="padding:12px 0 0">
            <dt>Cửa hàng</dt><dd><a href="#" data-store="${esc(is.code)}">${esc(is.store)}</a><br><small style="color:var(--muted)">${esc(is.chain)} · ${esc(is.code)}</small></dd>
            ${(is.skus && is.skus.length) || is.sku || is.skuName ? `<dt>SKU</dt><dd>${(is.skus && is.skus.length ? is.skus : [{ id: is.sku, name: is.skuName }]).map((x) => `<div><span style="color:var(--muted);font-variant-numeric:tabular-nums">${esc(x.id)}</span> ${esc(x.name)}</div>`).join('')}</dd>` : ''}
            <dt>Chi tiết</dt><dd style="white-space:pre-wrap">${esc(is.detail) || '—'}</dd>
            <dt>Người phụ trách</dt><dd>${esc(is.assignee)}</dd>
            ${is.level > 1 ? `<dt>Đang ở cấp ${is.level}</dt><dd>${esc(issueHolder(is))}</dd>` : ''}
            <dt>Người tạo</dt><dd>${esc(is.creator)} · ${fmtDT(is.created)}</dd>
            <dt>Theo dõi</dt><dd>${is.followers.length ? is.followers.map(esc).join(', ') : '—'} ${is.can.follow ? `<button class="chip" data-act="follow" style="height:28px;margin-left:4px">${ic('plus', 'icon-sm')} Thêm</button>` : ''}</dd>
          </dl>
          ${is.photos && is.photos.length ? `<div class="thumbs" style="margin-top:12px">${is.photos.map((p, k) => `<button data-ph="${k}"><img src="${imgUrl(p, 200)}" alt="Ảnh vấn đề"></button>`).join('')}</div>` : ''}
        </div>
        ${is.type === OOS ? `<div class="card po-steps">${ISSUE_ST.filter((x) => x !== PO_PART || st === PO_PART).map((x, i, arr) => { const at = arr.indexOf(st); return `<div class="${i < at ? 'past' : i === at ? 'now' : ''}"><i></i>${x}</div>`; }).join('')}</div>` : ''}
        ${is.po ? `<div class="card po-card" style="padding:14px;margin-bottom:12px">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span class="tag po">${ic('file', 'icon-xs')} ${is.type !== OOS ? 'Đã có PO' : is.poDone ? PO_DONE : is.poPart ? PO_PART : PO_SHIP}</span><small style="color:var(--muted)">${esc(is.po.by || '')} · ${fmtDT(is.po.at)}</small>${is.can.po ? `<button class="chip" data-act="po" style="margin-left:auto;height:30px">${ic('edit', 'icon-sm')} Cập nhật</button>` : ''}</div>
          ${is.po.note ? `<p style="margin:10px 0 0;white-space:pre-wrap">${esc(is.po.note)}</p>` : ''}
          ${poFilesHTML(is.po.files)}
          ${is.poPart ? `<p class="po-done part">Đã giao một phần, gần nhất ngày ${fmtDT(is.poPart.at, false)} · ${esc(is.poPart.by || '')}${is.can.poDone ? ' <button class="chip" data-act="poundo">Bỏ đánh dấu</button>' : ''}</p>` : ''}
          ${is.poDone ? `<p class="po-done">Giao xong toàn bộ ngày ${fmtDT(is.poDone.at, false)} · ${esc(is.poDone.by || '')}${is.can.poDone ? ' <button class="chip" data-act="podone">Sửa</button> <button class="chip" data-act="poundo">Bỏ đánh dấu</button>' : ''}</p>` : ''}
        </div>` : ''}
        ${actions.length ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">${actions.join('')}</div>` : ''}
        <div class="section-t"><h4>Các cấp xử lý</h4><span>${is.levels.length} cấp</span></div>
        <div class="card steps" style="padding:14px">${lv}</div>
        <div class="section-t"><h4>Hoạt động</h4></div>
        <div class="card" id="logBox" style="padding:4px 14px">${(is.logs || []).slice().reverse().map((l) => `<div class="log"><span class="who"><i style="--wc:${personColor(l.who)}">${face(l.who)}</i></span><div class="lb"><b>${esc(l.who)}</b> <small>${esc(l.action)} · ${fmtDT(l.at)}</small><p>${esc(l.content)}</p></div></div>`).join('') || '<div class="log">Chưa có hoạt động.</div>'}</div>`;
      sh.foot && sh.foot.remove();
      const foot = document.createElement('footer');
      foot.className = 'sheet-foot';
      foot.innerHTML = `<div class="comment-box" style="flex:1"><textarea class="input" id="cmt" placeholder="Viết bình luận…" rows="1"></textarea><button class="icon-btn send-btn" id="cmtSend" aria-label="Gửi bình luận">${ic('send')}</button></div>`;
      $('.sheet', sh.el).appendChild(foot);
      sh.foot = foot;
      $('#cmtSend', foot).onclick = async (e) => {
        const box = $('#cmt', foot), t = box.value.trim();
        if (!t) return;
        const b = e.currentTarget;
        // hiện ngay trạng thái "Đang gửi…" vì server mất vài giây
        b.disabled = true; box.disabled = true;
        b.classList.add('sending');
        b.innerHTML = '<span class="spin" aria-hidden="true"></span>';
        b.setAttribute('aria-label', 'Đang gửi bình luận');
        foot.classList.add('is-sending');
        const lb = $('#logBox', sh.body);
        const pend = document.createElement('div');
        pend.className = 'log pending';
        pend.innerHTML = `<span class="who"><i style="--wc:${personColor(S.user.name)}">${face(S.user.name)}</i></span><div class="lb"><b>${esc(S.user.name)}</b> <small class="sending-tag"><span class="spin sm" aria-hidden="true"></span>Đang gửi…</small><p>${esc(t)}</p></div>`;
        if (lb) { lb.prepend(pend); pend.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
        try {
          await api('issueComment', { id: is.id, text: t });
          is = await api('issueGet', { id: is.id });
          draw();
          toast('Đã gửi bình luận');
        } catch (x) {
          pend.remove();
          toast('Chưa gửi được: ' + x.message, 'err');
          b.disabled = false; box.disabled = false; b.classList.remove('sending');
          b.innerHTML = ic('send'); b.setAttribute('aria-label', 'Gửi bình luận');
          foot.classList.remove('is-sending');
          box.focus();
        }
      };
      const ph = is.photos || [];
      $$('[data-ph]', sh.body).forEach((b) => (b.onclick = () => viewer(ph, Number(b.dataset.ph))));
      $$('[data-ev]', sh.body).forEach((b) => (b.onclick = () => viewer(is.levels[b.dataset.ev].evidence, Number(b.dataset.k), [], 'Bằng chứng')));
      const sl = $('[data-store]', sh.body);
      if (sl) sl.onclick = (e) => { e.preventDefault(); if (storeByCode(is.code)) openStore(is.code); else toast('Cửa hàng không nằm trong phạm vi của bạn', 'info'); };
      $$('[data-act]', sh.body).forEach((b) => (b.onclick = () => act(b.dataset.act, b)));
    };
    const refresh = async (msg, fx, el) => {
      S.issues = null;
      is = await api('issueGet', { id: is.id });
      draw();
      if (msg) toast(msg);
      if (fx === 'burst') burst(el); else if (fx === 'party') celebrate();
      loadIssues(true).then(() => { if (S.tab === 'issues') drawIssues(); }).catch(() => {});
      refreshIssueCounts();
    };
    const act = async (a, btn) => {
      buzz(8);
      if (a === 'esc') openEscalate(is, (name) => refresh('Đã chuyển cấp cho ' + name));
      if (a === 'close') openCloseIssue(is, () => refresh('Đã đóng vấn đề', 'party'));
      if (a === 'edit') openIssueEdit(is, () => refresh('Đã lưu thay đổi'));
      if (a === 'po') openPo(is, (msg) => refresh(msg));
      if (a === 'podone') openPoDone(is, (msg) => refresh(msg));
      if (a === 'poundo') {
        busy(btn, true, 'Đang lưu…');
        try { await api('issuePoDone', { id: is.id, undo: true }); await refresh('Đã bỏ đánh dấu đã giao'); } catch (e) { busy(btn, false); toast(e.message, 'err'); }
      }
      if (a === 'del') openDeleteIssue(is, () => {
        sh.close();
        toast('Đã xoá ' + is.id);
        S.issues = null;
        if (S.tab === 'issues') renderIssues(); else loadIssues(true).catch(() => {});
        refreshIssueCounts();
      });
      if (a === 'follow') {
        const users = (await getUsers()).filter((u) => !is.followers.includes(u.name) && !same(u.name, is.assignee) && !same(u.name, issueHolder(is)));
        pickUsers('Thêm người theo dõi', users, [], async (sel) => {
          if (!sel.length) return;
          try { await api('issueFollow', { id: is.id, add: sel }); await refresh('Đã thêm người theo dõi'); } catch (e) { toast(e.message, 'err'); }
        });
      }
    };
    draw();
  }

  // chọn nhiều SKU, gom sẵn theo brand → subbrand
  function pickSkus(items, selected, cb) {
    const sel = new Set(selected);
    const groups = groupBrand(items, (x) => x.brand, (x) => x.sub);
    const sh = openSheet({
      title: 'Sản phẩm liên quan', sub: items.length + ' sản phẩm trong assortment', wide: true,
      body: `<div class="search">${ic('search')}<input class="input" id="sq" placeholder="Tìm mã hoặc tên sản phẩm"></div>
        <div id="skuPick">${groupHTML(groups, (x) => `<button type="button" class="pick sku ${sel.has(x.id) ? 'on' : ''}" data-v="${esc(x.id)}"><span class="box">${ic('check')}</span><span class="code">${esc(x.id)}</span><span>${esc(x.name)}</span></button>`, { collapsed: items.length > 30 })}</div>`,
      foot: `<button class="btn btn-ghost" id="sClr">Bỏ chọn</button><button class="btn btn-primary" id="sOk">Xong</button>`
    });
    const p = $('#skuPick', sh.el);
    const count = () => { $('#sOk', sh.el).textContent = sel.size ? `Xong · ${sel.size}` : 'Xong'; };
    $$('.pick', p).forEach((b) => (b.onclick = (e) => { e.preventDefault(); buzz(5); const v = b.dataset.v; sel.has(v) ? sel.delete(v) : sel.add(v); b.classList.toggle('on'); count(); }));
    $('#sq', sh.el).oninput = (e) => {
      const q = fold(e.target.value);
      $$('.sku', p).forEach((r) => r.classList.toggle('hidden', !fold(r.textContent).includes(q)));
      $$('.grp', p).forEach((g) => { const any = $$('.sku:not(.hidden)', g).length; g.classList.toggle('hidden', !any); if (q && any) g.open = true; });
      $$('.brand-blk', p).forEach((b) => b.classList.toggle('hidden', !$$('.grp:not(.hidden)', b).length));
    };
    $('#sClr', sh.el).onclick = () => { sel.clear(); $$('.pick', p).forEach((b) => b.classList.remove('on')); count(); };
    $('#sOk', sh.el).onclick = () => { sh.close(); cb(Array.from(sel)); };
    count();
  }
  function pickUsers(title, users, selected, cb) {
    const sel = new Set(selected);
    const sh = openSheet({
      title,
      body: `<div class="search">${ic('search')}<input class="input" id="uq" placeholder="Tìm tên"></div>
        ${users.map((u) => `<button class="pick ${sel.has(u.username) ? 'on' : ''}" data-v="${esc(u.username)}" data-n="${esc(u.name)}"><span class="box">${ic('check')}</span>${esc(u.name)}<span class="sub">${esc(u.roleLabel)}</span></button>`).join('')}`,
      foot: `<button class="btn btn-primary" id="uOk">Xong</button>`
    });
    $$('.pick', sh.el).forEach((b) => (b.onclick = () => { buzz(5); const v = b.dataset.v; sel.has(v) ? sel.delete(v) : sel.add(v); b.classList.toggle('on'); }));
    $('#uq', sh.el).oninput = (e) => { const q = fold(e.target.value); $$('.pick', sh.el).forEach((b) => b.classList.toggle('hidden', !fold(b.dataset.n).includes(q))); };
    $('#uOk', sh.el).onclick = () => { sh.close(); cb(Array.from(sel)); };
  }

  function photoPicker(container, max = 6) {
    const files = [];
    container.innerHTML = `<div class="drop">
        <label>${ic('camera')}<span>Chụp ảnh</span><input type="file" accept="image/*" capture="environment"></label>
        <label>${ic('image')}<span>Chọn từ máy</span><input type="file" accept="image/*" multiple></label></div>
      <div class="previews"></div>`;
    const pv = $('.previews', container);
    const draw = () => {
      pv.innerHTML = files.map((f, i) => `<div class="pv" data-i="${i}"><img src="${f.url}" alt=""><button class="x" type="button" data-rm="${i}">${ic('x', 'icon-sm')}</button><span class="sz">${fmtSize(f.file.size)}</span><div class="prog"><i></i></div></div>`).join('');
      $$('[data-rm]', pv).forEach((b) => (b.onclick = () => { files.splice(Number(b.dataset.rm), 1); draw(); }));
    };
    $$('input', container).forEach((inp) => (inp.onchange = () => { Array.from(inp.files).forEach((f) => { if (files.length < max) files.push({ file: f, url: URL.createObjectURL(f) }); }); inp.value = ''; buzz(8); draw(); }));
    return {
      files,
      async upload(tag) {
        const ids = [];
        $$('[data-rm]', pv).forEach((b) => b.remove());
        for (let i = 0; i < files.length; i++) {
          const bar = $(`.pv[data-i="${i}"] .prog i`, pv);
          const r = await uploadImage(files[i].file, { purpose: 'issue', tag }, (p) => { bar.style.width = Math.round(p * 100) + '%'; });
          bar.style.width = '100%';
          $(`.pv[data-i="${i}"]`, pv).classList.add('ok');
          ids.push(r.fileId);
        }
        return ids;
      }
    };
  }

  function chainFor(store, users) {
    const pick = (name, role) => users.find((u) => u.role === role && same(u.name, name));
    const out = [];
    const sr = pick(store.sr, 'sr') || pick(store.mcp, 'sr'); if (sr) out.push(sr);
    const ss = pick(store.ss, 'ss'); if (ss) out.push(ss);
    const kam = pick(store.kam, 'kam') || users.find((u) => u.role === 'kam'); if (kam) out.push(kam);
    const sd = users.find((u) => u.role === 'sd'); if (sd) out.push(sd);
    return out;
  }

  async function openIssueCreate(code) {
    const users = await getUsers().catch(() => []);
    let store = code ? storeByCode(code) : null;
    let followers = [];
    let skuList = [], skus = [];
    const types = S.boot.issueTypes;
    const sh = openSheet({
      title: 'Báo vấn đề',
      wide: true,
      body: `<form id="icf" novalidate>
        <div class="field" data-need="store"><span>Cửa hàng</span><button type="button" class="input" id="pickStore" style="text-align:left;display:flex;align-items:center;gap:8px">${store ? esc(store.name) : '<span style="color:var(--muted)">Chọn cửa hàng</span>'}</button></div>
        <div id="dupBox"></div>
        <div class="field" data-need="sku"><span>Sản phẩm liên quan (chọn được nhiều)</span><button type="button" class="input" id="pickSku" style="text-align:left;display:flex;align-items:center;gap:8px"><span style="color:var(--muted)">Chọn sản phẩm</span></button><div class="sku-chips" id="skuChips"></div></div>
        <div class="field"><span>Loại vấn đề</span><div class="radio-row" id="types">${types.map((t, i) => `<button type="button" class="chip ${i === 0 ? 'on' : ''}" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>
        <label class="field" data-need="title"><span>Tên vấn đề</span><input class="input" name="title" placeholder="VD: Hết hàng Bigen Speedy 4"></label>
        <label class="field"><span>Chi tiết</span><textarea class="input" name="detail" placeholder="Mô tả tình trạng, số lượng, đã trao đổi với ai…"></textarea></label>
        <div class="field"><span>Hình ảnh</span><div id="iphotos"></div></div>
        <div class="field"><span>Người được thông báo</span><button type="button" class="input" id="pickF" style="text-align:left">${'<span style="color:var(--muted)">Chọn người</span>'}</button></div>
<label class="field"><span>Người phụ trách</span><select class="input" name="assignee" id="asg"></select><small class="auto-hint" id="asgHint"></small></label>
        <label class="field"><span>Thời hạn xử lý</span><input class="input" type="date" name="deadline" id="dl" min="${dateInput(new Date())}"><small class="auto-hint" id="dlHint"></small></label>
        <div class="form-error"></div></form>`,
      foot: `<button class="btn btn-ghost" data-close>Huỷ</button><button class="btn btn-primary" id="iSave">${ic('check', 'icon-sm')} Tạo vấn đề</button>`
    });
    $('.sheet-foot [data-close]', sh.el).onclick = () => sh.close();
    const f = $('#icf', sh.el);
    let type = types[0];
    $$('#types .chip', sh.el).forEach((b) => (b.onclick = () => { buzz(5); type = b.dataset.t; $$('#types .chip', sh.el).forEach((x) => x.classList.toggle('on', x === b)); drawDl(); drawDup(); }));
    const photos = photoPicker($('#iphotos', sh.el));
    // mặc định: non-PO (tập trung) → KAM chuỗi, PO (chuỗi lai) → SS; hạn theo loại. Người tạo đổi được
    let asgAuto = '', dlTouched = false;
    const hint = (el, text, changed, reset) => {
      el.innerHTML = text + (changed ? ' <button type="button">Về mặc định</button>' : '');
      const b = $('button', el); if (b) b.onclick = (e) => { e.preventDefault(); buzz(5); reset(); };
    };
    const drawAsgHint = () => {
      if (!store) { $('#asgHint', sh.el).textContent = ''; return; }
      const central = norm(store.order) === 'tập trung', to = users.find((u) => u.username === asgAuto);
      const why = central ? 'store non-PO, chuỗi tập trung' : store.order ? 'store PO, chuỗi lai' : 'store chưa có cơ chế đặt hàng';
      hint($('#asgHint', sh.el), `Mặc định: ${to ? esc(to.name) : 'app tự chọn'} (${why})`, f.assignee.value !== asgAuto, () => { f.assignee.value = asgAuto; drawAsgHint(); });
    };
    const fillAsg = () => {
      if (!store) { asgAuto = ''; f.assignee.innerHTML = '<option value="">Chọn cửa hàng trước</option>'; f.assignee.disabled = true; drawAsgHint(); return; }
      const chain = chainFor(store, users), by = (role) => chain.find((u) => u.role === role);
      const to = norm(store.order) === 'tập trung' ? by('kam') || by('ss') : by('ss') || by('kam');
      asgAuto = to ? to.username : '';
      const opts = chain.concat(users.filter((u) => !chain.some((x) => x.username === u.username)));
      f.assignee.disabled = false;
      f.assignee.innerHTML = (to ? '' : '<option value="">App tự chọn</option>') + opts.map((u) => `<option value="${esc(u.username)}">${esc(u.name)} · ${esc(u.roleLabel)}</option>`).join('');
      f.assignee.value = asgAuto;
      drawAsgHint();
    };
    const drawDl = () => {
      const def = dateInput(autoDeadline(type));
      if (!dlTouched) f.deadline.value = def;
      hint($('#dlHint', sh.el), type === OOS ? 'Mặc định: 4 ngày để giao xong PO, không tính Chủ nhật' : 'Mặc định: 3 ngày từ lúc tạo', f.deadline.value !== def, () => { dlTouched = false; drawDl(); });
    };
    f.assignee.onchange = drawAsgHint;
    f.deadline.onchange = () => { dlTouched = !!f.deadline.value && f.deadline.value !== dateInput(autoDeadline(type)); drawDl(); };
    // case đang mở của cửa hàng, để bổ sung case cũ thay vì tạo trùng
    const drawDup = () => {
      const box = $('#dupBox', sh.el);
      const list = store && S.issues ? S.issues.filter((i) => String(i.code) === String(store.code) && isOpenIssue(i)) : [];
      const picked = new Set(skus.map((x) => x.id));
      const hit = (i) => i.type === type && (!picked.size || !(i.skus || []).length || i.skus.some((x) => picked.has(x.id)));
      list.sort((a, b) => hit(b) - hit(a));
      box.innerHTML = list.length ? `<div class="dup-box"><b>Cửa hàng đang có ${list.length} case mở</b><small>Trùng thì mở case cũ để bổ sung, không cần tạo mới.</small>
        ${list.map((i) => `<button type="button" data-dup="${esc(i.id)}"><span><b>${esc(i.title)}</b><small>${esc(i.type)} · ${esc(i.id)} · ${(i.skus || []).length} SKU</small></span>${hit(i) ? '<span class="tag warn plain">Có thể trùng</span>' : ''}</button>`).join('')}</div>` : '';
      $$('[data-dup]', box).forEach((b) => (b.onclick = () => { buzz(6); openIssue(b.dataset.dup); }));
    };
    const clearNeed = (k) => { const el = $(`[data-need="${k}"]`, sh.el); if (el && el.classList.contains('need')) { el.classList.remove('need'); $('.form-error', sh.el).textContent = ''; } };
    f.title.oninput = () => clearNeed('title');
    const fillStore = async () => {
      $('#pickStore', sh.el).innerHTML = store ? `<span class="chain-av" style="--cc:${chainColor(store.chain)};width:26px;height:26px;border-radius:8px;font-size:10px">${esc(chainAbbr(store.chain))}</span>${esc(store.name)}` : '<span style="color:var(--muted)">Chọn cửa hàng</span>';
      fillAsg(); drawDl(); clearNeed('store');
      skus = []; skuList = []; drawSkus();
      if (store && !S.issues) loadIssues().then(drawDup).catch(() => {});
      if (store) {
        const code = store.code;
        try {
          const d = await getDetail(code);
          if (!store || store.code !== code) return;
          skuList = (d.assortment || []).map((x) => (x.sub ? x : Object.assign({}, x, { brand: classify(x.name)[0], sub: classify(x.name)[1] })));
        } catch (e) {}
      }
    };
    const drawSkus = () => {
      drawDup(); if (skus.length) clearNeed('sku');
      $('#pickSku', sh.el).innerHTML = skus.length ? `${ic('check', 'icon-sm')} Đã chọn ${skus.length} sản phẩm` : '<span style="color:var(--muted)">Chọn sản phẩm</span>';
      $('#skuChips', sh.el).innerHTML = skus.map((x) => `<span class="chip on sku-chip">${esc(x.id)} · ${esc(x.name)}<button type="button" data-rm="${esc(x.id)}" aria-label="Bỏ">${ic('x', 'icon-xs')}</button></span>`).join('');
      $$('#skuChips [data-rm]', sh.el).forEach((b) => (b.onclick = () => { skus = skus.filter((x) => x.id !== b.dataset.rm); drawSkus(); }));
    };
    $('#pickSku', sh.el).onclick = () => {
      if (!store) { toast('Chọn cửa hàng trước', 'info'); return; }
      if (!skuList.length) { toast('Cửa hàng này chưa có assortment', 'info'); return; }
      pickSkus(skuList, skus.map((x) => x.id), (sel) => { skus = skuList.filter((x) => sel.includes(x.id)).map((x) => ({ id: x.id, name: x.name })); drawSkus(); });
    };
    fillStore();
    $('#pickStore', sh.el).onclick = () => pickStore((s) => { store = s; fillStore(); });
    $('#pickF', sh.el).onclick = () => pickUsers('Người được thông báo', users.filter((u) => u.username !== S.user.username), followers, (sel) => {
      followers = sel;
      $('#pickF', sh.el).innerHTML = sel.length ? sel.map((un) => esc((users.find((u) => u.username === un) || {}).name || un)).join(', ') : '<span style="color:var(--muted)">Chọn người</span>';
    });
    $('#iSave', sh.el).onclick = async (e) => {
      const btn = e.currentTarget, err = $('.form-error', sh.el);
      err.textContent = '';
      // báo hết các ô còn thiếu một lần, giữ nguyên phần đã điền
      const miss = [];
      if (!store) miss.push(['store', 'cửa hàng']);
      if (type === OOS && skuList.length && !skus.length) miss.push(['sku', 'sản phẩm bị hụt']);
      if (!f.title.value.trim()) miss.push(['title', 'tên vấn đề']);
      $$('[data-need]', sh.el).forEach((x) => x.classList.toggle('need', miss.some((m) => m[0] === x.dataset.need)));
      if (miss.length) {
        err.textContent = 'Còn thiếu: ' + miss.map((m) => m[1]).join(', ');
        $(`[data-need="${miss[0][0]}"]`, sh.el).scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      busy(btn, true, photos.files.length ? 'Đang tải ảnh…' : 'Đang tạo…');
      try {
        const ids = await photos.upload('issue');
        const r = await api('issueCreate', {
          code: store.code, type, title: f.title.value.trim(), detail: f.detail.value.trim(),
          skus,
          followers, photos: ids,
          // chỉ gửi khi người tạo đổi khác mặc định, còn lại máy chủ tự tính
          setAssignee: f.assignee.value && f.assignee.value !== asgAuto ? f.assignee.value : '',
          setDeadline: dlTouched ? f.deadline.value : ''
        });
        sh.close();
        toast('Đã tạo ' + r.id + ', giao ' + r.assignee);
        burst(btn);
        S.issues = null;
        if (S.tab === 'issues') renderIssues(); else loadIssues(true).catch(() => {});
        refreshIssueCounts();
      } catch (x) { busy(btn, false); err.textContent = x.message; }
    };
  }
  function pickStore(cb) {
    const list = S.boot.stores;
    const sh = openSheet({
      title: 'Chọn cửa hàng',
      body: `<div class="search">${ic('search')}<input class="input" id="sq" placeholder="Tên hoặc mã cửa hàng"></div><div id="sl" class="cards"></div>`
    });
    const draw = (q) => {
      const r = list.filter((s) => !q || fold(s.name + ' ' + s.code).includes(fold(q))).slice(0, 40);
      $('#sl', sh.el).innerHTML = r.map((s, i) => storeCard(s, i, false)).join('') || '<div class="empty">Không tìm thấy.</div>';
      $$('.store', sh.el).forEach((b) => (b.onclick = () => { sh.close(); cb(storeByCode(b.dataset.code)); }));
    };
    draw('');
    const q = $('#sq', sh.el);
    q.oninput = () => draw(q.value);
    setTimeout(() => q.focus(), 300);
  }
  function openEscalate(is, done) {
    const opts = is.escalateOptions || [];
    let to = opts.length === 1 ? opts[0].username : '';
    const sh = openSheet({
      title: 'Chuyển cấp', sub: `Lên cấp ${is.level + 1}. Người phụ trách vẫn là ${esc(is.assignee)}`,
      body: `<div class="field"><span>Chuyển cấp đến</span><div class="radio-row" id="eto">${opts.map((u) => `<button type="button" class="chip ${u.username === to ? 'on' : ''}" data-u="${esc(u.username)}">${esc(u.name)} · ${esc(u.roleLabel)}</button>`).join('')}</div></div>
        <label class="field"><span>Lý do chuyển cấp</span><textarea class="input" id="er" placeholder="Đã làm gì, cần cấp trên hỗ trợ gì"></textarea></label>
        <label class="field"><span>Thời hạn cho cấp mới</span><input class="input" type="date" id="ed" value="${dateInput(plus3())}"></label><div class="form-error"></div>`,
      foot: `<button class="btn btn-ghost" data-close>Huỷ</button><button class="btn btn-primary" id="eOk">${ic('up', 'icon-sm')} Chuyển cấp</button>`
    });
    $('.sheet-foot [data-close]', sh.el).onclick = () => sh.close();
    $$('#eto .chip', sh.el).forEach((b) => (b.onclick = () => { buzz(5); to = b.dataset.u; $$('#eto .chip', sh.el).forEach((x) => x.classList.toggle('on', x === b)); }));
    $('#eOk', sh.el).onclick = async (e) => {
      const r = $('#er', sh.el).value.trim(), btn = e.currentTarget, err = $('.form-error', sh.el);
      if (!to) { err.textContent = 'Chọn người nhận chuyển cấp'; return; }
      if (!r) { err.textContent = 'Nhập lý do chuyển cấp'; return; }
      busy(btn, true, 'Đang chuyển…');
      try {
        await api('issueEscalate', { id: is.id, to, reason: r, deadline: $('#ed', sh.el).value || '' });
        sh.close();
        done((opts.find((u) => u.username === to) || {}).name || '');
      } catch (x) { busy(btn, false); err.textContent = x.message; }
    };
  }
  // sửa vấn đề: người tạo, Admin, KAM
  async function openIssueEdit(is, done) {
    const users = await getUsers().catch(() => []);
    const types = S.boot.issueTypes;
    const open = isOpenIssue(is);
    let type = is.type;
    let skus = (is.skus && is.skus.length ? is.skus : (is.sku ? [{ id: is.sku, name: is.skuName }] : [])).map((x) => ({ id: x.id, name: x.name }));
    let keep = (is.photos || []).slice();
    let skuList = [];
    const store = storeByCode(is.code);
    const asgOpts = (store ? chainFor(store, users) : []).slice();
    const cur = users.find((u) => same(u.name, is.assignee));
    if (cur && !asgOpts.some((u) => u.username === cur.username)) asgOpts.unshift(cur);
    users.forEach((u) => { if (!asgOpts.some((x) => x.username === u.username)) asgOpts.push(u); });
    const sh = openSheet({
      title: 'Sửa vấn đề', sub: `${esc(is.id)} · ${esc(is.store)}`, wide: true,
      body: `<form id="ief" novalidate>
        <div class="field"><span>Loại vấn đề</span><div class="radio-row" id="etypes">${types.map((t) => `<button type="button" class="chip ${t === type ? 'on' : ''}" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>
        <label class="field"><span>Tên vấn đề</span><input class="input" name="title" value="${esc(is.title)}"></label>
        <div class="field"><span>Sản phẩm liên quan</span><button type="button" class="input" id="pickSku" style="text-align:left;display:flex;align-items:center;gap:8px"></button><div class="sku-chips" id="skuChips"></div></div>
        <label class="field"><span>Chi tiết</span><textarea class="input" name="detail">${esc(is.detail || '')}</textarea></label>
        <div class="field"><span>Hình ảnh hiện có</span><div class="thumbs" id="keepPh"></div></div>
        <div class="field"><span>Thêm ảnh</span><div id="addPh"></div></div>
        <label class="field"><span>Người phụ trách</span><select class="input" name="assignee">${asgOpts.map((u) => `<option value="${esc(u.username)}" ${same(u.name, is.assignee) ? 'selected' : ''}>${esc(u.name)} · ${esc(u.roleLabel)}</option>`).join('')}</select></label>
        ${open ? `<label class="field"><span>Thời hạn cấp hiện tại (cấp ${is.level})</span><input class="input" type="date" name="deadline" value="${is.deadline ? dateInput(new Date(is.deadline)) : ''}"></label>` : ''}
        <div class="form-error"></div></form>`,
      foot: `<button class="btn btn-ghost" data-close>Huỷ</button><button class="btn btn-primary" id="eSave">${ic('check', 'icon-sm')} Lưu thay đổi</button>`
    });
    $('.sheet-foot [data-close]', sh.el).onclick = () => sh.close();
    const f = $('#ief', sh.el);
    $$('#etypes .chip', sh.el).forEach((b) => (b.onclick = () => { buzz(5); type = b.dataset.t; $$('#etypes .chip', sh.el).forEach((x) => x.classList.toggle('on', x === b)); }));
    const drawSkus = () => {
      $('#pickSku', sh.el).innerHTML = skus.length ? `${ic('check', 'icon-sm')} Đã chọn ${skus.length} sản phẩm` : '<span style="color:var(--muted)">Chọn sản phẩm</span>';
      $('#skuChips', sh.el).innerHTML = skus.map((x) => `<span class="chip on sku-chip">${esc(x.id)} · ${esc(x.name)}<button type="button" data-rm="${esc(x.id)}" aria-label="Bỏ">${ic('x', 'icon-xs')}</button></span>`).join('');
      $$('#skuChips [data-rm]', sh.el).forEach((b) => (b.onclick = () => { skus = skus.filter((x) => x.id !== b.dataset.rm); drawSkus(); }));
    };
    const drawKeep = () => {
      $('#keepPh', sh.el).innerHTML = keep.length ? keep.map((p) => `<span class="ph-keep"><img src="${imgUrl(p, 200)}" alt="Ảnh vấn đề"><button type="button" data-rmp="${esc(p)}" aria-label="Bỏ ảnh">${ic('x', 'icon-xs')}</button></span>`).join('') : '<span style="color:var(--muted);font-size:13px">Không có ảnh</span>';
      $$('[data-rmp]', sh.el).forEach((b) => (b.onclick = () => { keep = keep.filter((x) => x !== b.dataset.rmp); drawKeep(); }));
    };
    drawSkus(); drawKeep();
    const add = photoPicker($('#addPh', sh.el), 6);
    (async () => {
      try {
        const d = await getDetail(is.code);
        skuList = (d.assortment || []).map((x) => (x.sub ? x : Object.assign({}, x, { brand: classify(x.name)[0], sub: classify(x.name)[1] })));
      } catch (e) {}
    })();
    $('#pickSku', sh.el).onclick = () => {
      if (!skuList.length) { toast('Chưa tải được assortment của cửa hàng', 'info'); return; }
      pickSkus(skuList, skus.map((x) => x.id), (sel) => {
        const old = new Map(skus.map((x) => [x.id, x]));
        skus = sel.map((id) => { const x = skuList.find((y) => y.id === id) || old.get(id); return { id, name: x ? x.name : '' }; });
        drawSkus();
      });
    };
    $('#eSave', sh.el).onclick = async (e) => {
      const btn = e.currentTarget, err = $('.form-error', sh.el);
      err.textContent = '';
      if (!f.title.value.trim()) { err.textContent = 'Nhập tên vấn đề'; f.title.focus(); return; }
      busy(btn, true, add.files.length ? 'Đang tải ảnh…' : 'Đang lưu…');
      try {
        const newIds = await add.upload('issue');
        const body = { id: is.id, type, title: f.title.value.trim(), detail: f.detail.value.trim(), skus, photos: keep.concat(newIds), assignee: f.assignee.value };
        if (open && f.deadline && f.deadline.value) body.deadline = f.deadline.value;
        await api('issueEdit', body);
        sh.close();
        done();
      } catch (x) { busy(btn, false); err.textContent = x.message; }
    };
  }
  const isImgName = (n) => /\.(jpe?g|png|webp|heic|heif|gif)$/i.test(n || '');
  function poFilesHTML(files) {
    if (!files || !files.length) return '<p style="margin:10px 0 0;color:var(--muted);font-size:13px">Không đính kèm file.</p>';
    const imgs = files.filter((f) => isImgName(f.name) || !f.name), docs = files.filter((f) => f.name && !isImgName(f.name));
    return `${imgs.length ? `<div class="thumbs" style="margin-top:10px">${imgs.map((f) => `<a href="https://drive.google.com/file/d/${esc(f.id)}/view" target="_blank" rel="noopener"><img src="${imgUrl(f.id, 200)}" alt="${esc(f.name || 'Ảnh PO')}"></a>`).join('')}</div>` : ''}
      ${docs.map((f) => `<a class="po-file" href="https://drive.google.com/file/d/${esc(f.id)}/view" target="_blank" rel="noopener">${ic('file', 'icon-sm')}<span>${esc(f.name)}</span>${ic('download', 'icon-sm')}</a>`).join('')}`;
  }
  // Đã có PO: đính kèm ảnh hoặc file PO (PDF, Excel…), không bắt buộc để đóng vấn đề
  function openPo(is, done) {
    let keep = (is.po && is.po.files ? is.po.files : []).slice();
    const add = [];
    const sh = openSheet({
      title: is.po ? 'Cập nhật PO' : 'Đính kèm PO', sub: esc(is.id) + ' · ' + esc(is.store),
      body: `<div class="field"><span>File PO hiện có</span><div id="poKeep"></div></div>
        <div class="field"><span>Đính kèm ảnh hoặc file PO (không bắt buộc)</span>
          <div class="drop">
            <label>${ic('camera')}<span>Chụp ảnh</span><input type="file" accept="image/*" capture="environment"></label>
            <label>${ic('file')}<span>Chọn file</span><input type="file" multiple accept="image/*,application/pdf,.pdf,.xls,.xlsx,.csv,.doc,.docx"></label>
          </div><div id="poAdd"></div></div>
        <label class="field"><span>Số PO / ghi chú (không bắt buộc)</span><input class="input" id="poNote" value="${esc(is.po ? is.po.note || '' : '')}" placeholder="VD: PO 4500123456, giao 28/12"></label>
        <div class="form-error"></div>`,
      foot: `${is.po ? `<button class="btn btn-ghost btn-danger" id="poDel">Bỏ đánh dấu PO</button>` : `<button class="btn btn-ghost" data-close>Huỷ</button>`}<button class="btn btn-primary" id="poSave">${ic('check', 'icon-sm')} Lưu PO</button>`
    });
    const c = $('.sheet-foot [data-close]', sh.el); if (c) c.onclick = () => sh.close();
    const err = $('.form-error', sh.el);
    const drawKeep = () => {
      $('#poKeep', sh.el).innerHTML = keep.length ? keep.map((f) => `<div class="po-file static">${ic('file', 'icon-sm')}<span>${esc(f.name || 'Ảnh PO')}</span><button type="button" data-rm="${esc(f.id)}" aria-label="Bỏ file">${ic('x', 'icon-sm')}</button></div>`).join('') : '<p style="margin:4px 0 0;color:var(--muted);font-size:13px">Chưa có file.</p>';
      $$('[data-rm]', $('#poKeep', sh.el)).forEach((b) => (b.onclick = () => { keep = keep.filter((f) => f.id !== b.dataset.rm); drawKeep(); }));
    };
    const drawAdd = () => {
      $('#poAdd', sh.el).innerHTML = add.map((f, i) => `<div class="po-file static" data-i="${i}">${ic(f.type.startsWith('image/') ? 'image' : 'file', 'icon-sm')}<span>${esc(f.name)} <small>${fmtSize(f.size)}</small></span><button type="button" data-rmn="${i}" aria-label="Bỏ file">${ic('x', 'icon-sm')}</button><i class="bar"></i></div>`).join('');
      $$('[data-rmn]', $('#poAdd', sh.el)).forEach((b) => (b.onclick = () => { add.splice(Number(b.dataset.rmn), 1); drawAdd(); }));
    };
    if (!is.po) $('#poKeep', sh.el).closest('.field').remove(); else drawKeep();
    $$('.drop input', sh.el).forEach((inp) => (inp.onchange = () => {
      Array.from(inp.files).forEach((f) => { if (keep.length + add.length < 10) add.push(f); });
      inp.value = ''; buzz(8); drawAdd();
    }));
    $('#poSave', sh.el).onclick = async (e) => {
      const btn = e.currentTarget;
      err.textContent = '';
      busy(btn, true, add.length ? 'Đang tải file…' : 'Đang lưu…');
      try {
        const files = [];
        for (let i = 0; i < add.length; i++) {
          const f = add[i], bar = $(`#poAdd [data-i="${i}"] .bar`, sh.el);
          const r = await uploadImage(f, { purpose: 'issue', tag: 'po' }, (p) => { if (bar) bar.style.width = Math.round(p * 100) + '%'; });
          files.push({ id: r.fileId, name: f.name || ('PO_' + (i + 1)) });
        }
        await api('issuePo', { id: is.id, files, keep: keep.map((f) => f.id), note: $('#poNote', sh.el).value.trim() });
        sh.close();
        done(is.po ? 'Đã cập nhật PO' : PO_SHIP);
      } catch (x) { busy(btn, false); err.textContent = x.message; }
    };
    const del = $('#poDel', sh.el);
    if (del) del.onclick = async () => {
      busy(del, true, 'Đang bỏ…');
      try { await api('issuePo', { id: is.id, remove: true }); sh.close(); done('Đã bỏ đánh dấu PO'); } catch (x) { busy(del, false); err.textContent = x.message; }
    };
  }
  // Đã giao xong PO: nhập ngày giao xong, mặc định hôm nay
  function openPoDone(is, done) {
    const old = is.poDone && is.poDone.at ? dateInput(new Date(is.poDone.at)) : dateInput(new Date());
    const min = is.created ? dateInput(new Date(is.created)) : '';
    let part = is.poDone ? false : null;            // chưa chọn thì bắt chọn, tránh bấm nhầm làm mất cảnh báo trễ
    const sh = openSheet({
      title: 'Đã giao xong PO', sub: esc(is.id) + ' · ' + esc(is.store),
      body: `<div class="field"><span>Đã giao tới đâu</span>
          <button type="button" class="pick" data-part="1"><span class="box">${ic('check')}</span><span>Đã giao một phần<small class="pick-sub">Còn PO chưa giao, vẫn tính hạn</small></span></button>
          <button type="button" class="pick ${part === false ? 'on' : ''}" data-part=""><span class="box">${ic('check')}</span><span>Đã giao toàn bộ<small class="pick-sub">Chỉ còn chờ ảnh để đóng</small></span></button></div>
        <label class="field"><span>Ngày giao</span><input class="input" type="date" id="pdAt" value="${old}" ${min ? `min="${min}"` : ''} max="${dateInput(new Date())}"></label><div class="form-error"></div>`,
      foot: `<button class="btn btn-ghost" data-close>Huỷ</button><button class="btn btn-primary" id="pdOk">${ic('check', 'icon-sm')} Lưu</button>`
    });
    $('.sheet-foot [data-close]', sh.el).onclick = () => sh.close();
    const at = $('#pdAt', sh.el), err = $('.form-error', sh.el);
    at.oninput = () => { err.textContent = ''; };
    $$('[data-part]', sh.el).forEach((b) => (b.onclick = () => { buzz(5); part = !!b.dataset.part; err.textContent = ''; $$('[data-part]', sh.el).forEach((x) => x.classList.toggle('on', x === b)); }));
    $('#pdOk', sh.el).onclick = async (e) => {
      const btn = e.currentTarget, d = at.value;
      if (part === null) { err.textContent = 'Chọn đã giao một phần hay toàn bộ'; return; }
      if (!d) { err.textContent = 'Nhập ngày giao'; at.focus(); return; }
      if (d > dateInput(new Date())) { err.textContent = 'Ngày giao xong không được sau hôm nay'; return; }
      if (min && d < min) { err.textContent = 'Ngày giao xong không được trước ngày tạo case'; return; }
      busy(btn, true, 'Đang lưu…');
      try { await api('issuePoDone', { id: is.id, at: d, partial: part }); sh.close(); done(part ? 'Đã giao xong một phần PO' : 'Đã giao xong PO, chờ ảnh để đóng'); } catch (x) { busy(btn, false); err.textContent = x.message; }
    };
  }
  function openDeleteIssue(is, done) {
    const reasons = (S.boot.deleteReasons && S.boot.deleteReasons.length ? S.boot.deleteReasons : ['Sai thông tin', 'Tạo trùng']).concat(['Lý do khác']);
    let pick = reasons[0];
    const sh = openSheet({
      title: 'Xoá vấn đề', sub: `${esc(is.id)} · không hoàn tác được`,
      body: `<div class="field"><span>Lý do xoá</span><div class="radio-row" id="dr">${reasons.map((r, i) => `<button type="button" class="chip ${i === 0 ? 'on' : ''}" data-r="${esc(r)}">${esc(r)}</button>`).join('')}</div></div>
        <label class="field" id="drOther" hidden><span>Nhập lý do</span><textarea class="input" id="drText" placeholder="Vì sao xoá vấn đề này"></textarea></label><div class="form-error"></div>`,
      foot: `<button class="btn btn-ghost" data-close>Huỷ</button><button class="btn btn-danger" id="dOk">${ic('trash', 'icon-sm')} Xoá vấn đề</button>`
    });
    $('.sheet-foot [data-close]', sh.el).onclick = () => sh.close();
    $$('#dr .chip', sh.el).forEach((b) => (b.onclick = () => {
      buzz(5); pick = b.dataset.r;
      $$('#dr .chip', sh.el).forEach((x) => x.classList.toggle('on', x === b));
      $('#drOther', sh.el).hidden = pick !== 'Lý do khác';
      if (pick === 'Lý do khác') $('#drText', sh.el).focus();
    }));
    $('#dOk', sh.el).onclick = async (e) => {
      const btn = e.currentTarget, err = $('.form-error', sh.el);
      const reason = pick === 'Lý do khác' ? $('#drText', sh.el).value.trim() : pick;
      if (!reason) { err.textContent = 'Nhập lý do xoá'; return; }
      busy(btn, true, 'Đang xoá…');
      try { await api('issueDelete', { id: is.id, reason }); sh.close(); done(); } catch (x) { busy(btn, false); err.textContent = x.message; }
    };
  }
  function openCloseIssue(is, done) {
    const optional = is.type === 'Assortment';
    const sh = openSheet({
      title: 'Đóng vấn đề', sub: optional ? 'Ảnh bằng chứng không bắt buộc' : 'Cần ít nhất 1 ảnh chụp tại cửa hàng',
      body: `<div class="field"><span>Ảnh tại cửa hàng${optional ? ' (không bắt buộc)' : ''}</span><div id="evp"></div></div>
        <label class="field"><span>Kết quả xử lý</span><textarea class="input" id="cn" placeholder="Đã xử lý thế nào"></textarea></label><div class="form-error"></div>`,
      foot: `<button class="btn btn-ghost" data-close>Huỷ</button><button class="btn btn-mint" id="cOk">${ic('check', 'icon-sm')} Đóng vấn đề</button>`
    });
    $('.sheet-foot [data-close]', sh.el).onclick = () => sh.close();
    const ph = photoPicker($('#evp', sh.el), 4);
    $('#cOk', sh.el).onclick = async (e) => {
      const btn = e.currentTarget, err = $('.form-error', sh.el);
      if (!ph.files.length && !optional) { err.textContent = 'Thêm ít nhất 1 ảnh chụp tại cửa hàng'; return; }
      busy(btn, true, ph.files.length ? 'Đang tải ảnh…' : 'Đang đóng…');
      try {
        const ids = ph.files.length ? await ph.upload('evidence') : [];
        await api('issueClose', { id: is.id, evidence: ids, note: $('#cn', sh.el).value.trim() });
        sh.close();
        done();
      } catch (x) { busy(btn, false); err.textContent = x.message; }
    };
  }

  /* ======================= progress ======================= */
  function renderProgress(kind) {
    const v = $('#view');
    const isPog = kind === 'pog';
    const stores = S.boot.stores;
    const app = isPog ? stores.filter((s) => s.pog !== 'na') : stores;
    const doneFn = isPog ? (s) => s.pog === 'done' : (s) => s.contact.status === 'done';
    const na = stores.length - app.length;
    const refused = isPog ? 0 : stores.filter((s) => s.contact.status === 'refused').length;
    const d = app.filter(doneFn).length, t = app.length, p = pct(d, t);
    const R = 52, Cc = 2 * Math.PI * R;
    const u = S.user;
    const group = (list, key) => {
      const m = {};
      list.forEach((s) => { const k = s[key] || '(Chưa phân)'; (m[k] = m[k] || []).push(s); });
      return Object.keys(m).map((k) => ({ name: k, list: m[k], done: m[k].filter(doneFn).length, total: m[k].length })).sort((a, b) => pct(b.done, b.total) - pct(a.done, a.total) || b.total - a.total);
    };
    let level1, level1Label, childKey;
    if (u.role === 'sr') { level1 = group(app, 'chain'); level1Label = 'Theo chuỗi'; }
    else if (u.role === 'ss') { level1 = group(app, 'sr'); level1Label = 'Theo Sales Rep'; }
    else { level1 = group(app, 'ss'); level1Label = 'Theo Sales Sup'; childKey = 'sr'; }
    const rowHTML = (g, i, kids) => {
      const pp = pct(g.done, g.total);
      const id = kind + ':' + g.name;
      return `<div class="pipe-row ${pp === 100 ? 'full' : ''} ${S.expand[id] ? 'open' : ''}" style="--i:${i};--pc:${pp === 100 ? 'var(--mint)' : pp < 40 ? 'var(--coral)' : pp < 70 ? 'var(--orange)' : 'var(--iris)'}">
        <div class="pipe-head"><span class="nm">${pp === 100 ? `<span class="trophy">${ic('trophy', 'icon-sm')}</span> ` : ''}${esc(g.name)}</span><span class="ct">${g.done}/${g.total}</span><span class="pc">${pp}%</span></div>
        <div class="pipe ${pp === 0 ? 'zero' : ''}"><i data-w="${pp}%"></i></div>
        ${kids ? `<button class="expander" data-exp="${esc(id)}">${ic('chev', 'icon-sm')} ${S.expand[id] ? 'Thu gọn' : 'Xem theo Sales Rep'}</button>${S.expand[id] ? `<div class="kids">${group(g.list, childKey).map((k, j) => rowHTML(k, j, false)).join('')}</div>` : ''}` : ''}
      </div>`;
    };
    v.innerHTML = `
      <div class="greet"><div><h2>${isPog ? 'Tiến độ POG' : 'Tiến độ thông tin liên hệ'}</h2><p>${isPog ? 'Không tính ' + na + ' cửa hàng không áp dụng POG' : 'Cửa hàng đã có người liên hệ trên tổng cửa hàng'}</p></div>
        ${u.can.export ? `<button class="btn btn-ghost btn-sm" id="expP">${ic('download', 'icon-sm')} Xuất Excel</button>` : ''}</div>
      <div class="progress-wrap">
        <div>
          <div class="section-t desk-only" style="margin-top:0"><h4>Tổng quan</h4><span>${t} cửa hàng</span></div>
          <div class="ring-card glass">
            <div class="ring"><svg viewBox="0 0 120 120"><circle class="trk" cx="60" cy="60" r="${R}" fill="none" stroke-width="12"/>
              <defs><linearGradient id="rg" x1="0" x2="1"><stop offset="0" stop-color="${isPog ? '#037EF3' : '#00C16E'}"/><stop offset="1" stop-color="${isPog ? '#7552CC' : '#0CB9C1'}"/></linearGradient></defs>
              <circle class="val" cx="60" cy="60" r="${R}" fill="none" stroke="url(#rg)" stroke-width="12" stroke-linecap="round" stroke-dasharray="${Cc}" style="stroke-dashoffset:${Cc}" data-off="${Cc * (1 - p / 100)}"/></svg>
              <div class="c"><div><b data-to="${p}" data-suffix="%">0%</b><small>${d}/${t}</small></div></div></div>
            <div class="ring-side"><h3>${p === 100 ? 'Hoàn thành!' : 'Còn ' + (t - d) + ' cửa hàng'}</h3><p>${p === 100 ? 'Toàn bộ cửa hàng đã cập nhật.' : isPog ? 'chưa có ảnh POG chuẩn' : 'chưa có người liên hệ'}</p>
              <div class="mini ${!isPog && refused ? 'four' : ''}"><div><b class="num">${t}</b>Tổng</div><div><b class="num" style="color:var(--mint)">${d}</b>Đã xong</div><div><b class="num" style="color:var(--coral)">${t - d}</b>Còn lại</div>${!isPog && refused ? `<div><b class="num" style="color:#C2641A">${refused}</b>Không xin được</div>` : ''}</div></div>
          </div>
          ${p < 100 && t ? `<button class="btn btn-soft btn-block" id="goTodo" style="margin-bottom:14px">${ic('store', 'icon-sm')} Xem ${t - d} cửa hàng chưa cập nhật</button>` : ''}
        </div>
        <div>
          <div class="section-t" style="margin-top:0"><h4>${level1Label}</h4><span>${level1.length} nhóm</span></div>
          <div class="card stagger">${level1.map((g, i) => rowHTML(g, i, !!childKey)).join('') || '<div class="empty">Chưa có dữ liệu.</div>'}</div>
        </div>
      </div>`;
    animateIn(v);
    $$('[data-exp]', v).forEach((b) => (b.onclick = () => { S.expand[b.dataset.exp] = !S.expand[b.dataset.exp]; buzz(5); renderProgress(kind); }));
    const go = $('#goTodo', v);
    if (go) go.onclick = () => openTodoList(kind, app.filter((s) => !doneFn(s)));
    const ex = $('#expP', v);
    if (ex) ex.onclick = () => exportProgress(kind, level1, app, doneFn, childKey);
    const key = kind + ':' + u.username;
    if (p === 100 && t && !S.celebrated[key]) { S.celebrated[key] = 1; setTimeout(celebrate, 700); }
  }
  function openTodoList(kind, list) {
    const sh = openSheet({ title: kind === 'pog' ? 'Cửa hàng chưa có POG' : 'Cửa hàng chưa có liên hệ', sub: list.length + ' cửa hàng', body: `<div class="cards stagger">${withDist(list).map((s, i) => storeCard(s, i, !!S.geo)).join('')}</div>` });
    $$('.store', sh.el).forEach((b) => (b.onclick = () => openStore(b.dataset.code, kind === 'pog' ? 'pog' : 'contact')));
  }

  /* ======================= export ======================= */
  async function xlsx() {
    if (window.XLSX) return window.XLSX;
    await new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
      s.onload = res; s.onerror = () => rej(new Error('Không tải được thư viện Excel'));
      document.head.appendChild(s);
    });
    return window.XLSX;
  }
  async function saveXlsx(sheets, name) {
    try {
      const X = await xlsx();
      const wb = X.utils.book_new();
      sheets.forEach(([title, rows]) => {
        const ws = X.utils.json_to_sheet(rows);
        const keys = rows[0] ? Object.keys(rows[0]) : [];
        ws['!cols'] = keys.map((k) => ({ wch: Math.min(48, Math.max(k.length, ...rows.slice(0, 200).map((r) => String(r[k] == null ? '' : r[k]).length)) + 2) }));
        X.utils.book_append_sheet(wb, ws, title.slice(0, 31));
      });
      const d = new Date();
      X.writeFile(wb, `${name}_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.xlsx`);
      toast('Đã xuất file Excel');
    } catch (e) { toast(e.message, 'err'); }
  }
  const POG_TXT = { done: 'Đã cập nhật POG', todo: 'Chưa cập nhật POG', na: 'Không áp dụng POG' };
  function storeRow(s) {
    return {
      'Mã điểm bán': s.code, 'Tên điểm bán': s.name, 'Chuỗi': s.chain, 'Phân hạng': s.tier, 'Quận/Huyện': s.district, 'Tỉnh/Thành': s.province,
      'SS': s.ss, 'SR': s.sr, 'KAM': s.kam, 'Người liên hệ': s.contact.name, 'SĐT liên hệ': s.contact.phone, 'Chức vụ': s.contact.title,
      'Trạng thái liên hệ': s.contact.status === 'done' ? 'Đã cập nhật' : s.contact.status === 'refused' ? 'Không xin được' : 'Chưa có', 'Ghi chú liên hệ': s.contact.note, 'Cập nhật liên hệ lúc': s.contact.at, 'Người cập nhật': s.contact.by,
      'Trạng thái POG': POG_TXT[s.pog] || ''
    };
  }
  function exportStores(list) { saveXlsx([['Cửa hàng', list.map(storeRow)]], 'SOS_CuaHang'); }
  // 1 dòng / vấn đề: lấy cấp hiện tại, lịch sử chuyển cấp gom vào 1 ô
  function exportIssues(list) {
    const rows = list.map((is) => {
      const first = is.levels[0], cur = is.levels[is.levels.length - 1];
      const hist = is.levels.slice(1).map((L) => `Cấp ${L.level} · ${fmtDT(L.created)} · ${L.escBy || ''} → ${L.escTo || ''}${L.escReason ? ': ' + L.escReason : ''}`).join('\n');
      return {
        'Mã issue': is.id, 'Thời gian tạo': fmtDT(first.created), 'Loại vấn đề': is.type, 'Tên vấn đề': is.title,
        'Mã cửa hàng': is.code, 'Tên cửa hàng': is.store, 'Chuỗi': is.chain, 'Loại cửa hàng': storeType(is), 'SS': is.ss, 'SR': is.sr, 'Mã SKU': is.sku, 'Tên SKU': is.skuName,
        'Chi tiết': is.detail, 'Người tạo': is.creator, 'Người phụ trách': is.assignee || first.assignee,
        'Cấp hiện tại': cur.level, 'Người đang xử lý': is.holder || cur.escTo || cur.assignee, 'Thời hạn': fmtDT(cur.deadline, false), 'Đã có PO': is.po ? 'Có' : '', 'Ngày giao PO gần nhất': is.poDone || is.poPart ? fmtDT((is.poDone || is.poPart).at, false) : '', 'File PO': is.po ? (is.po.files || []).map((f) => (f.name ? f.name + ': ' : '') + 'https://drive.google.com/file/d/' + f.id + '/view').join('\n') : '',
        'Trạng thái': issueStatus(is), 'Trễ hạn?': is.overdue ? 'Có' : '', 'Thời gian đóng': fmtDT(cur.closedAt),
        'Số lần chuyển cấp': is.levels.length - 1, 'Lịch sử chuyển cấp': hist, 'Người được thông báo': is.followers.join(', ')
      };
    });
    saveXlsx([['Vấn đề', rows]], 'SOS_VanDe');
  }
  function exportProgress(kind, level1, app, doneFn, childKey) {
    const name = kind === 'pog' ? 'POG' : 'Liên hệ';
    const sum = [];
    const add = (g, lvl, parent) => sum.push({ 'Cấp': lvl, 'Nhóm': g.name, 'Thuộc': parent || '', 'Tổng': g.total, 'Đã xong': g.done, 'Còn lại': g.total - g.done, '% hoàn thành': pct(g.done, g.total) });
    const total = { name: 'Tổng', total: app.length, done: app.filter(doneFn).length };
    add(total, 'Tổng');
    level1.forEach((g) => {
      add(g, 'Nhóm 1');
      if (childKey) {
        const m = {};
        g.list.forEach((s) => { const k = s[childKey] || '(Chưa phân)'; (m[k] = m[k] || []).push(s); });
        Object.keys(m).forEach((k) => add({ name: k, total: m[k].length, done: m[k].filter(doneFn).length }, 'Nhóm 2', g.name));
      }
    });
    saveXlsx([['Tổng hợp ' + name, sum], ['Chi tiết', app.map(storeRow)]], 'SOS_TienDo_' + (kind === 'pog' ? 'POG' : 'LienHe'));
  }

  /* ======================= admin ======================= */
  async function openAdmin() {
    const sh = openSheet({ title: 'Quản lý tài khoản', sub: 'Đặt lại mật khẩu khi nhân viên quên', body: loaderHTML('Đang tải tài khoản…'), wide: true });
    try {
      const list = await api('adminUsers');
      sh.body.innerHTML = `<div class="card">${list.map((u) => `<div class="urow"><span class="avatar" style="width:34px;height:34px;font-size:12px;background:${personColor(u.name)}">${face(u.name)}</span>
        <div class="grow"><b>${esc(u.name)}</b><small>${esc(u.username)} · ${esc(u.roleLabel)}${u.lastLogin ? ' · vào lần cuối ' + esc(u.lastLogin) : ' · chưa đăng nhập'}</small></div>
        ${!u.active ? '<span class="tag na">Đã khoá</span>' : u.mustChange ? '<span class="tag warn">Chờ đổi MK</span>' : ''}
        <button class="btn btn-ghost btn-sm" data-reset="${esc(u.username)}">Đặt lại</button></div>`).join('')}</div>`;
      $$('[data-reset]', sh.body).forEach((b) => (b.onclick = async () => {
        if (!confirm('Đặt lại mật khẩu cho ' + b.dataset.reset + '? Người này sẽ bị đăng xuất.')) return;
        busy(b, true, '…');
        try {
          const r = await api('adminResetPassword', { username: b.dataset.reset });
          busy(b, false);
          openSheet({ title: 'Mật khẩu tạm', sub: 'Gửi cho ' + esc(r.username) + '. Lần đăng nhập đầu sẽ phải đổi.', body: `<div class="temp-pw">${esc(r.tempPassword)}</div><p style="color:var(--muted);font-size:13px;text-align:center">Mật khẩu này chỉ hiện một lần.</p>` });
        } catch (e) { busy(b, false); toast(e.message, 'err'); }
      }));
    } catch (e) { sh.body.innerHTML = `<div class="empty"><b>Không tải được</b>${esc(e.message)}</div>`; }
  }

  /* ======================= init ======================= */
  function offlineBanner() {
    let b = $('.offline');
    if (navigator.onLine) { b && b.remove(); return; }
    if (!b) { b = document.createElement('div'); b.className = 'offline'; b.textContent = 'Đang mất mạng — dữ liệu hiển thị là bản đã lưu trên máy'; document.body.appendChild(b); }
  }
  addEventListener('online', offlineBanner);
  addEventListener('offline', offlineBanner);
  offlineBanner();

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

  async function init() {
    if (MOCK && !window.SOSMock) {
      await new Promise((res) => { const s = document.createElement('script'); s.src = 'mock.js'; s.onload = res; document.head.appendChild(s); });
    }
    if (S.token && S.user && !S.user.mustChange) start();
    else if (S.token && S.user && S.user.mustChange) { renderLogin(); openChangePassword(true); }
    else renderLogin();
  }
  window.SOS = { S, api };
  init();
})();

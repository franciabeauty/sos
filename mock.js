// Dữ liệu giả để chạy thử giao diện (?mock=1 hoặc khi chưa có API_URL). Tên người và cửa hàng đều là giả.
(function () {
  const chains = ['Aeon', 'Guardian', 'Hasaki', 'CoopMart, Extra', 'Watson', 'BigC', 'Lotte', 'Kohnan', 'Vinmart', 'Matsumoto'];
  const districts = [['Quận 7', 10.733, 106.72], ['Quận 1', 10.776, 106.70], ['Quận 3', 10.783, 106.686], ['Bình Thạnh', 10.81, 106.71], ['Phú Nhuận', 10.80, 106.68], ['Tân Bình', 10.80, 106.65], ['Thủ Đức', 10.85, 106.77], ['Gò Vấp', 10.84, 106.67]];
  const people = { sr: 'Trần Minh Anh', sr2: 'Lê Hoàng Phúc', ss: 'Lý Thu Hà', ss2: 'Võ Ngọc Trâm', kam: 'Đỗ Quang Huy', sd: 'Sales Director' };
  const USERS = [
    { username: 'admin', name: 'Admin', role: 'admin' }, { username: 'sd', name: people.sd, role: 'sd' },
    { username: 'kam', name: people.kam, role: 'kam' }, { username: 'ss', name: people.ss, role: 'ss' }, { username: 'ss2', name: people.ss2, role: 'ss' },
    { username: 'sr', name: people.sr, role: 'sr' }, { username: 'sr2', name: people.sr2, role: 'sr' }, { username: 'fin', name: 'Finance', role: 'fin' }, { username: 'so', name: 'SO/Trade', role: 'so_trade' }
  ];
  const LABEL = { admin: 'Admin', kam: 'KAM', sd: 'Sales Director', so_trade: 'SO/Trade', fin: 'Finance', audit: 'Audit', hr: 'HR', ss: 'Sales Sup', sr: 'Sales Rep' };
  const GROUP = { admin: 'full', kam: 'full', so_trade: 'full', sd: 'viewall', fin: 'viewall', ss: 'ss', sr: 'sr' };
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const now = new Date();
  const dow = now.getDay() === 0 ? 1 : now.getDay() + 1;
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  const week = Math.floor((now.getDate() - 1 + ((first.getDay() + 6) % 7)) / 7) + 1;
  const names = ['Sunrise', 'Riverside', 'Nguyễn Thị Thập', 'Phú Mỹ Hưng', 'Lê Văn Sỹ', 'Hai Bà Trưng', 'Cộng Hoà', 'Phan Xích Long', 'Võ Văn Ngân', 'Quang Trung', 'Nam Kỳ Khởi Nghĩa', 'Huỳnh Tấn Phát', 'Điện Biên Phủ', 'Hoàng Văn Thụ', 'Lý Thường Kiệt', 'Trần Não', 'Xa Lộ Hà Nội', 'Phạm Văn Đồng'];
  const STORES = [];
  for (let i = 0; i < 44; i++) {
    const ch = chains[i % chains.length], dd = districts[i % districts.length];
    const sr = i % 2 ? people.sr : people.sr2, ss = i % 4 < 2 ? people.ss : people.ss2;
    const done = rnd() < 0.45;
    const refused = !done && i % 5 === 2;
    STORES.push({
      code: String(200100 + i * 7), name: ch + ' ' + names[i % names.length] + (i > 17 ? ' ' + (i % 3 + 1) : ''), chain: ch, tier: 'ABC'[i % 3], state: 'Active',
      street: (10 + i) + ' ' + names[(i + 3) % names.length], ward: 'Phường ' + (i % 12 + 1), district: dd[0], province: 'Thành phố Hồ Chí Minh',
      lat: dd[1] + (rnd() - 0.5) * 0.03, lng: dd[2] + (rnd() - 0.5) * 0.03, kam: people.kam, order: ['Guardian', 'Hasaki', 'Watson', 'Vinmart'].includes(ch) ? 'Tập trung' : 'Chuỗi lai', ss, sr, srRaw: sr, mcp: sr,
      days: i % 3 === 0 ? [dow] : i % 3 === 1 ? [2, 4, 6] : [3, 5, 7], weeks: [1, 2, 3, 4, 5, 6],
      contact: done ? { name: 'Chị ' + ['Lan', 'Mai', 'Hương', 'Thảo', 'Ngân'][i % 5], phone: '09' + String(10000000 + i * 1234567).slice(0, 8), title: 'Cửa hàng trưởng', note: '', status: 'done', at: '15/12/2026 10:2' + (i % 10), by: sr } : refused ? { name: '', phone: '', title: '', note: 'Không xin được: Chuỗi không cho cung cấp', status: 'refused', at: '16/12/2026 13:41', by: sr } : { name: '', phone: '', title: '', note: '', status: 'none', at: '', by: '' },
      pog: ch === 'Hasaki' ? 'na' : (rnd() < 0.4 ? 'done' : 'todo'), pogNote: ''
    });
  }
  const POG = {};
  STORES.forEach((s, i) => { POG[s.code] = { status: s.pog, note: '', slots: { bigen: s.pog === 'done' ? ['mock-b' + i, i % 2 ? 'mock-c' + i : ''] : ['', ''], cleo: s.pog === 'done' ? ['mock-d' + i, ''] : ['', ''], shelf_bigen: i % 3 === 0 ? ['mock-e' + i, ''] : ['', ''], shelf_cleo: ['', ''] }, photoCount: s.pog === 'done' ? 3 : 0 }; });
  const ASSORT = ['Kem nhuộm tóc Bigen Speedy Color Cream 3', 'Kem nhuộm tóc Bigen Speedy Color Cream 4', 'Kem nhuộm tóc Bigen Speedy 881', 'Kem nhuộm tóc Bigen Speedy 882', 'Kem nhuộm tóc Bigen Silk Touch 5B Nâu socola', 'Kem nhuộm tóc Bigen Cream Tone 4G Nâu Sáng', 'Kem nhuộm tóc Bigen 101- Đen', 'Cleo kem tẩy lông da thường 50g', 'Cleo kem tẩy lông da nhạy cảm 100g', 'Cleo gel dưỡng dịu da sau tẩy lông 20g', 'Cleo tẩy da chết sữa chua dâu (Yogurt Strawberry) 200ml', 'Cleo xịt thơm cơ thể hương kem lê (Pear Gelato) 100ml'];
  const iso = (d) => d.toISOString().slice(0, 10);
  const day = (n) => new Date(Date.now() + n * 86400000);
  const CTKM = [];
  chains.forEach((c, k) => {
    CTKM.push({ chain: c, brand: 'Bigen', sub: 'BSH Bigen Nhật', sku: 'Kem nhuộm Bigen Speedy Color Cream 4', barcode: '49872050411' + k, deal: 'Giảm giá trực tiếp', pct: '15%', price: '250.363', promo: '212.809', offer: '', period: '1/12 - 31/12', scope: 'All store', note: '', from: iso(day(-10)), to: iso(day(12)), state: 'active' });
    CTKM.push({ chain: c, brand: 'Bigen', sub: 'BST Bigen Silk Touch', sku: 'Kem nhuộm tóc Bigen Silk Touch 5B Nâu socola', barcode: '', deal: 'Post Tết', pct: '12%', price: '189.000', promo: '166.320', offer: '', period: '1/12 - 31/12', scope: 'All store', note: '', from: iso(day(-10)), to: iso(day(12)), state: 'active' });
    CTKM.push({ chain: c, brand: 'Cleo', sub: 'Cleo Body Mist', sku: 'Cleo xịt thơm cơ thể Pear Gelato 100ml', barcode: '', deal: 'Mua 1 tặng 1', pct: '', price: '119.000', promo: '119.000', offer: 'Tặng 1 chai 30ml', period: '5/12 - 25/12', scope: 'All store', note: '', from: iso(day(-5)), to: iso(day(8)), state: 'active' });
    CTKM.push({ chain: c, brand: 'Cleo', sub: 'Cleo Tẩy lông', sku: 'Combo 2 kem tẩy lông Cleo da thường', barcode: '89357000' + k, deal: 'Mua 2 giảm thêm', pct: '20%', price: '89.000', promo: '71.200', offer: 'Tặng bông tẩy trang', period: '28/12 - 30/1', scope: 'All store', note: 'Trưng bày ụ đầu kệ', from: iso(day(9)), to: iso(day(42)), state: 'upcoming' });
    CTKM.push({ chain: c, brand: 'Bigen', sub: 'BHCC Bigen Xám', sku: 'Kem nhuộm tóc Bigen Speedy 881', barcode: '', deal: 'BLACK FRIDAY', pct: '10%', price: '250.363', promo: '225.327', offer: '', period: '19/11 - 2/12', scope: 'All store', note: '', from: iso(day(-30)), to: iso(day(-16)), state: 'ended' });
  });
  const ISSUES = [];
  const mkIssue = (id, code, type, title, levels, extra) => {
    const s = STORES.find((x) => x.code === code);
    const created = levels[0].created;
    ISSUES.push(Object.assign({ id, created, type, title, code, store: s.name, chain: s.chain, ss: s.ss, sr: s.sr, creator: s.sr, sku: '', skuName: '', detail: 'Kệ trống 2 tầng, CHT báo chưa nhận hàng từ DC.', photos: ['mock-f1'], followers: [people.ss], logs: [] }, extra || {}, { levels }));
  };
  mkIssue('SOS2612-0003', STORES[1].code, 'Hụt hàng', 'Hết Bigen Speedy 4 trên kệ', [{ level: 1, assignee: STORES[1].sr, deadline: day(-1).toISOString(), status: 'Mở', created: day(-4).toISOString() }]);
  mkIssue('SOS2612-0002', STORES[3].code, 'Sai giá/CTKM', 'Giá Cleo Avocado chưa giảm theo CTKM', [{ level: 1, assignee: STORES[3].sr, deadline: day(-2).toISOString(), status: 'Mở', created: day(-5).toISOString() }, { level: 2, assignee: STORES[3].sr, escTo: STORES[3].ss, deadline: day(2).toISOString(), status: 'Mở', created: day(-1).toISOString(), escBy: STORES[3].sr, escReason: 'CHT cần công văn từ chuỗi' }]);
  mkIssue('SOS2612-0001', STORES[5].code, 'Hàng date', 'Lô Bigen 77 cận date 2 tháng', [{ level: 1, assignee: STORES[5].sr, deadline: day(-6).toISOString(), status: 'Đóng', created: day(-9).toISOString(), closedAt: day(-7).toISOString(), evidence: ['mock-g1'], note: 'Đã đổi lô mới' }]);
  ISSUES.forEach((is) => { is.logs = [{ at: is.created, level: 1, who: is.creator, action: 'Tạo', content: is.title }]; });
  let seq = 4;

  let me = null;
  const same = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();
  const visible = (s) => !me || GROUP[me.role] === 'full' || GROUP[me.role] === 'viewall' || (me.role === 'ss' && s.ss === me.name) || (me.role === 'sr' && (s.sr === me.name || s.mcp === me.name));
  const pub = (u) => ({ username: u.username, name: u.name, role: u.role, roleLabel: LABEL[u.role], group: GROUP[u.role], mustChange: false, can: { editAllStores: GROUP[u.role] === 'full', editOwnStores: ['full', 'ss', 'sr'].includes(GROUP[u.role]), export: u.role !== 'sr', admin: u.role === 'admin', editAllIssues: GROUP[u.role] === 'full', createIssue: GROUP[u.role] !== 'sr' } });
  const canEdit = (s) => GROUP[me.role] === 'full' || ((me.role === 'ss' || me.role === 'sr') && visible(s));
  const chainOf = (s) => [USERS.find((u) => u.role === 'sr' && u.name === s.sr), USERS.find((u) => u.role === 'ss' && u.name === s.ss), USERS.find((u) => u.role === 'kam'), USERS.find((u) => u.role === 'sd')].filter(Boolean);
  const holderOf = (is) => { const c = is.levels[is.levels.length - 1]; return c.level > 1 && c.escTo ? c.escTo : c.assignee; };
  const optsOf = (is) => {
    const h = USERS.find((u) => u.name === holderOf(is));
    if (!h) return [];
    const s = STORES.find((x) => x.code === is.code);
    if (h.role === 'sr') return USERS.filter((u) => u.role === 'ss' && u.name === s.ss);
    if (h.role === 'ss') return USERS.filter((u) => u.role === 'kam').concat([{ username: 'kam2', name: 'Trương Bảo Ngọc', role: 'kam' }]);
    if (h.role === 'kam') return USERS.filter((u) => u.role === 'sd');
    return [];
  };
  const out = (is) => {
    const cur = is.levels[is.levels.length - 1];
    const open = cur.status !== 'Đóng';
    const oos = is.type === 'Hụt hàng';
    const overdue = open && !(oos && is.poDone) && new Date(cur.deadline) < new Date();
    const role = me.role, mySs = role === 'ss' && same(is.ss, me.name);
    const holder = holderOf(is);
    const meHolder = same(holder, me.name);
    const opts = open ? optsOf(is) : [];
    return Object.assign({}, is, {
      level: cur.level, assignee: cur.assignee, holder, deadline: cur.deadline, status: open ? (oos && is.po ? (is.poDone ? 'Đã giao xong PO' : is.poPart ? 'Đã giao xong một phần PO' : 'Có PO đang giao') : 'Mở') : 'Đóng', closedAt: cur.closedAt || '',
      overdue, po: is.po || null, poDone: is.poDone || null, poPart: is.poPart || null, alert: oos && overdue && (role === 'kam' || role === 'so_trade' || mySs), skus: is.skus || (is.sku ? [{ id: is.sku, name: is.skuName }] : []),
      levels: is.levels.map((L) => Object.assign({ evidence: [], escBy: '', escReason: '', escTo: '', note: '', closedAt: '' }, L)),
      can: { escalate: open && meHolder && opts.length > 0, close: open && (role === 'kam' || role === 'so_trade' || mySs), follow: true, comment: true, delete: same(is.creator, me.name), po: open && oos && ['kam', 'so_trade', 'ss'].includes(role), poDone: open && oos && ['kam', 'so_trade', 'ss'].includes(role), edit: same(is.creator, me.name) || GROUP[me.role] === 'full' },
      escalateOptions: meHolder ? opts.map((u) => ({ username: u.username, name: u.name, roleLabel: LABEL[u.role] })) : []
    });
  };
  const issueVisible = (is) => (me.role === 'sr' ? (() => { const s = STORES.find((x) => x.code === is.code); return !!s && (same(s.sr, me.name) || same(s.mcp, me.name)); })() : GROUP[me.role] === 'full' || GROUP[me.role] === 'viewall' || (me.role === 'ss' && is.ss === me.name) || is.creator === me.name || is.levels.some((L) => L.assignee === me.name || L.escTo === me.name) || is.followers.includes(me.name));
  const ok = (data) => ({ ok: true, data });
  const no = (error) => ({ ok: false, error });
  const COLS = ['#9FCDFA', '#9DE3E6', '#FBC99A', '#FCB5A8', '#C4B4EC', '#9FE6C5'];

  window.SOSMock = {
    img(id) {
      const n = id.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
      const a = COLS[n % COLS.length], b = COLS[(n + 2) % COLS.length];
      const shelves = [0, 1, 2, 3].map((k) => `<rect x="30" y="${40 + k * 62}" width="340" height="8" rx="3" fill="#52565E" opacity=".55"/>` + [0, 1, 2, 3, 4, 5, 6].map((j) => `<rect x="${40 + j * 46}" y="${8 + k * 62}" width="36" height="32" rx="4" fill="${COLS[(n + j + k) % COLS.length]}" stroke="#fff" stroke-width="2"/>`).join('')).join('');
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="400" height="300" fill="url(#g)"/>${shelves}</svg>`);
    },
    async handle(b) {
      const a = b.action;
      if (a === 'login') {
        const u = USERS.find((x) => x.username === String(b.username).toLowerCase());
        if (!u) return no('Sai tên đăng nhập hoặc mật khẩu');
        me = u;
        return ok({ token: 'mock.' + u.username, user: pub(u) });
      }
      if (!me && b.token && b.token.startsWith('mock.')) me = USERS.find((x) => x.username === b.token.slice(5));
      if (!me) return { ok: false, error: 'Phiên đăng nhập không hợp lệ', code: 'AUTH' };
      if (a === 'changePassword') return ok({ token: b.token, user: pub(me) });
      if (a === 'refresh') return ok({});
      if (a === 'bootstrap') {
        const cnt = {}; ISSUES.forEach((is) => { if (is.levels[is.levels.length - 1].status !== 'Đóng') cnt[is.code] = (cnt[is.code] || 0) + 1; });
        const vis = STORES.filter(visible).map((s) => Object.assign({}, JSON.parse(JSON.stringify(s)), { canEdit: canEdit(s), issues: cnt[s.code] || 0 }));
        const mine = ISSUES.filter(issueVisible).map(out).filter((i) => (same(i.assignee, me.name) || same(i.holder, me.name) || i.alert) && i.status !== 'Đóng');
        return ok({ user: pub(me), today: { weekday: dow, week, date: iso(now) }, stores: vis, issueTypes: ['Hụt hàng', 'Sai giá/CTKM', 'Hàng date', 'Tồn cao', 'Assortment', 'Khác'], deleteReasons: ['Sai thông tin', 'Tạo trùng'], contactTitles: ['Cửa hàng trưởng', 'Phó cửa hàng trưởng', 'Quản lý ngành hàng', 'Nhân viên', 'Khác'], badge: { myOpen: mine.length, myOverdue: mine.filter((i) => i.overdue).length } });
      }
      if (a === 'storeDetail') {
        const s = STORES.find((x) => x.code === b.code);
        if (!s || !visible(s)) return no('Không tìm thấy cửa hàng');
        return ok({ store: Object.assign({}, s, { canEdit: canEdit(s) }), assortment: ASSORT.map((n, i) => ({ id: 'P' + (9660 + i), name: n })), ctkm: CTKM.filter((c) => c.chain === s.chain), pog: JSON.parse(JSON.stringify(POG[s.code])) });
      }
      if (a === 'pogHistory') {
        const p = POG[b.code];
        const files = [];
        ['bigen', 'cleo', 'shelf_bigen'].forEach((t) => p.slots[t].forEach((id, i) => id && files.push({ id, type: t, label: { bigen: 'POG Bigen', cleo: 'POG Cleo', shelf_bigen: 'Quầy kệ Bigen' }[t], at: iso(day(-i * 20 - 3)) + ' 09:30', by: me.name })));
        files.push({ id: 'mock-old1', type: 'bigen', label: 'POG Bigen', at: '2026-08-17 13:46', by: people.sr2 });
        return ok({ files, folderUrl: '#' });
      }
      if (a === 'updateContact') {
        const s = STORES.find((x) => x.code === b.code);
        if (!canEdit(s)) return no('Bạn không có quyền cập nhật cửa hàng này');
        const d = new Date();
        s.contact = b.refused ? { name: '', phone: '', title: '', note: 'Không xin được: ' + b.reason, status: 'refused', at: d.toLocaleDateString('vi-VN'), by: me.name } : { name: b.name, phone: b.phone, title: b.title, note: b.note, status: 'done', at: d.toLocaleDateString('vi-VN') + ' ' + d.toTimeString().slice(0, 5), by: me.name };
        return ok({ store: Object.assign({}, s, { canEdit: true }) });
      }
      if (a === 'uploadFile' || a === 'uploadFinish') {
        const id = 'mock-up' + Date.now() + Math.round(Math.random() * 99);
        if (b.purpose !== 'pog') return ok({ fileId: id });
        const s = STORES.find((x) => x.code === b.code);
        const p = POG[s.code];
        p.slots[b.type] = [id, p.slots[b.type][0]];
        p.status = 'done'; s.pog = 'done'; p.photoCount++;
        if (b.note) p.note = b.note;
        return ok({ fileId: id, pog: JSON.parse(JSON.stringify(p)) });
      }
      if (a === 'setAvatar') { me.avatar = b.remove ? '' : 'data:image/jpeg;base64,' + b.data; return ok(Object.assign(pub(me), { avatar: me.avatar })); }
      if (a === 'issues') return ok(ISSUES.filter(issueVisible).map(out).sort((x, y) => new Date(y.created) - new Date(x.created)));
      if (a === 'issueGet') { const is = ISSUES.find((x) => x.id === b.id); return is ? ok(out(is)) : no('Không tìm thấy'); }
      if (a === 'users') return ok(USERS.filter((u) => u.role !== 'admin' && !(me.role === 'sr' && u.role === 'sr' && u.username !== me.username)).map((u) => ({ username: u.username, name: u.name, role: u.role, roleLabel: LABEL[u.role] })));
      if (a === 'issueCreate') {
        if (me.role === 'sr') return no('Sales Rep không được tạo vấn đề. Báo Sales Sup để tạo giúp.');
        const s = STORES.find((x) => x.code === b.code);
        const asg = USERS.find((u) => u.username === b.setAssignee) || chainOf(s).find((u) => u.role === (s.order === 'Tập trung' ? 'kam' : 'ss'));
        const dl = new Date(); for (let n = b.type === 'Hụt hàng' ? 4 : 3; n > 0;) { dl.setDate(dl.getDate() + 1); if (b.type !== 'Hụt hàng' || dl.getDay() !== 0) n--; } dl.setHours(23, 59, 0, 0);
        const id = 'SOS2612-' + String(seq++).padStart(4, '0');
        const t = new Date().toISOString();
        ISSUES.unshift({ id, created: t, type: b.type, title: b.title, code: s.code, store: s.name, chain: s.chain, ss: s.ss, sr: s.sr, creator: me.name, skus: b.skus || [], sku: (b.skus || []).map((x) => x.id).join('\n'), skuName: (b.skus || []).map((x) => x.name).join('\n'), detail: b.detail, photos: b.photos, followers: (b.followers || []).map((un) => USERS.find((u) => u.username === un).name), levels: [{ level: 1, assignee: asg.name, deadline: b.setDeadline ? new Date(b.setDeadline + 'T23:59:00').toISOString() : dl.toISOString(), status: 'Mở', created: t }], logs: [{ at: t, level: 1, who: me.name, action: 'Tạo', content: b.title + ' → giao ' + asg.name }] });
        return ok(out(ISSUES[0]));
      }
      const is = ISSUES.find((x) => x.id === b.id);
      if (!is) return no('Không tìm thấy vấn đề');
      const cur = is.levels[is.levels.length - 1];
      const log = (action, content) => is.logs.push({ at: new Date().toISOString(), level: cur.level, who: me.name, action, content });
      if (a === 'issuePo') {
        if (b.remove) { is.po = null; is.poDone = null; is.poPart = null; }
        else { const keep = (is.po && is.po.files || []).filter((f) => (b.keep || []).includes(f.id)); is.po = { files: keep.concat(b.files || []), at: new Date().toISOString(), by: me.name, note: b.note || '' }; }
        return ok(out(is));
      }
      if (a === 'issuePoDone') { if (!is.po) return no('Case chưa có PO'); const rec = { at: b.at, by: me.name }; is.poDone = b.undo || b.partial ? null : rec; is.poPart = !b.undo && b.partial ? rec : null; log(b.undo ? 'Bỏ đánh dấu đã giao' : b.partial ? 'Đã giao xong một phần PO' : 'Đã giao xong PO', b.at || ''); return ok(out(is)); }
      if (a === 'issueEdit') {
        if (!(same(is.creator, me.name) || GROUP[me.role] === 'full')) return no('Chỉ người tạo, Admin hoặc KAM được sửa vấn đề');
        if (!b.title) return no('Nhập tên vấn đề');
        Object.assign(is, { type: b.type, title: b.title, detail: b.detail, skus: b.skus || [], photos: b.photos || is.photos });
        if (b.assignee) { const u = USERS.find((x) => x.username === b.assignee); if (u) is.levels.forEach((L) => (L.assignee = u.name)); }
        if (b.deadline) is.levels[is.levels.length - 1].deadline = b.deadline;
        return ok(out(is));
      }
      if (a === 'issueDelete') {
        if (!same(is.creator, me.name)) return no('Chỉ người tạo mới xoá được vấn đề');
        if (!b.reason) return no('Chọn hoặc nhập lý do xoá');
        ISSUES.splice(ISSUES.indexOf(is), 1);
        return ok({ id: is.id, deleted: true });
      }
      if (a === 'issueUpdate') { log('Cập nhật', ''); return ok(out(is)); }
      if (a === 'issueComment') { log('Bình luận', b.text); return ok(out(is)); }
      if (a === 'issueEscalate') {
        const opts = optsOf(is);
        const to = opts.find((u) => u.username === b.to) || (opts.length === 1 ? opts[0] : null);
        if (!to) return no('Chọn người nhận chuyển cấp');
        is.levels.push({ level: cur.level + 1, assignee: is.levels[0].assignee, escTo: to.name, deadline: b.deadline, status: 'Mở', created: new Date().toISOString(), escBy: me.name, escReason: b.reason });
        log('Chuyển cấp', 'Cấp ' + (cur.level + 1) + ' → ' + to.name + '. Lý do: ' + b.reason);
        return ok(out(is));
      }
      if (a === 'issueClose') { is.levels.forEach((L) => { L.status = 'Đóng'; }); cur.closedAt = new Date().toISOString(); cur.evidence = b.evidence; cur.note = b.note; log('Đóng', b.note || 'Đã xử lý'); return ok(out(is)); }
      if (a === 'issueFollow') { (b.add || []).forEach((un) => { const n = USERS.find((u) => u.username === un).name; if (!is.followers.includes(n)) is.followers.push(n); }); log('Thêm người theo dõi', ''); return ok(out(is)); }
      if (a === 'adminUsers') return ok(USERS.map((u) => ({ username: u.username, name: u.name, role: u.role, roleLabel: LABEL[u.role], active: true, mustChange: u.role === 'fin', lastLogin: u.role === 'fin' ? '' : '17/12/2026 08:1' + u.name.length % 10 })));
      if (a === 'adminResetPassword') return ok({ username: b.username, tempPassword: 'k7mq2vxa' });
      return no('Chưa hỗ trợ: ' + a);
    }
  };
})();

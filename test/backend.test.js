// Chạy: node test/backend.test.js
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const M = require('./gas-mock');

const STORE_HDR = ['Mã điểm bán', 'Tên điểm bán', 'Chuỗi', 'Phân hạng', 'Trạng thái', 'Số nhà, tên đường', 'Phường/Xã', 'Quận/Huyện', 'Tỉnh/Thành', 'Latitude', 'Longitude', 'KAM', 'TOM', 'Cơ chế đặt hàng', 'SS', 'SR / PG Full-Time', 'SR/PG', 'Tuyến thứ', 'Tuần', 'Người liên hệ', 'SĐT liên hệ', 'Chức vụ liên hệ', 'Ghi chú liên hệ', 'Trạng thái liên hệ', 'Ngày cập nhật liên hệ', 'Người cập nhật liên hệ', 'Trạng thái POG'];
function store(code, name, chain, ss, owner, mcp, kam, days, weeks, order = 'Chuỗi lai') {
  return [code, name, chain, 'B', 'Active', '1 Đường A', 'Phường 1', 'Quận 7', 'Thành phố Hồ Chí Minh', '10.7300000', '106.7200000', kam, kam, order, ss, owner, mcp, days, weeks, '', '', '', '', 'Chưa có', '', '', 'Chưa cập nhật POG'];
}
const POG_HDR = ['Mã điểm bán', 'Mã chuỗi', 'Tên điểm bán', 'Chuỗi', 'SS', 'SR/PG', 'POG Bigen 1', 'POG Bigen 2', 'POG Cleo 1', 'POG Cleo 2', 'Quầy kệ Bigen 1', 'Quầy kệ Bigen 2', 'Quầy kệ Cleo 1', 'Quầy kệ Cleo 2', 'Ảnh gốc (Drive)', 'Tình trạng POG', 'Ghi chú POG'];
const ISSUE_HDR = ['Mã issue', 'Thời gian tạo', 'Loại vấn đề', 'Tên vấn đề', 'Mã cửa hàng', 'Tên cửa hàng', 'Mã SKU', 'Tên SKU', 'Chi tiết', 'Người phụ trách', 'Người được thông báo', 'Hình ảnh', 'Thời hạn xử lý', 'Đã chuyển cấp?', 'Trạng thái', 'Thời gian đóng', 'Bằng chứng', 'Cấp', 'Chuỗi', 'SS', 'SR', 'Người tạo', 'Người chuyển cấp', 'Lý do chuyển cấp', 'Ghi chú xử lý', 'Cập nhật lúc', 'Chuyển cấp đến'];
const USER_HDR = ['USER_NAME', 'role', '', 'QUYỀN VỚI CỬA HÀNG', 'QUYỀN VỚI TRACKER', 'HO_TEN', 'ACTIVE', 'MUST_CHANGE', 'PASS_HASH', 'SALT', 'PV', 'LAST_LOGIN'];
const u = (un, role, name, active = true) => [un, role, '1234', '', '', name, active, '', '', '', '', ''];

function seed() {
  const OLD = 'OLDFILE00000000000000000001';
  const pog = new M.Sheet('POG', [POG_HDR,
    ['S001', 'AEON', 'Aeon Test 1', 'Aeon', 'Trần Thị Mai', 'Nguyễn Văn Hào', '', '', '', '', '', '', '', '', 'Xem ảnh gốc (1)', 'Đã cập nhật POG', ''],
    ['S003', 'HSK', 'Hasaki Y', 'Hasaki', 'Nguyễn Thị Xuân Lan', 'Phan Hà My', '', '', '', '', '', '', '', '', '', 'Không áp dụng POG', '']]);
  pog.formulas['2:7'] = '=IMAGE("https://lh3.googleusercontent.com/d/' + OLD + '=w300")';
  M.BOOKS.SM = new M.Book({
    'Store list': new M.Sheet('Store list', [STORE_HDR,
      store('S001', 'Aeon Test 1', 'Aeon', 'Trần Thị Mai', 'Nguyễn Văn Hào', 'Nguyễn Văn Hào', 'Lê Công Minh', '6', '1,2,3,4,5,6'),
      store('S002', 'Guardian X', 'Guardian', 'Trần Thị Mai', 'Nguyễn Văn Hào_BD,DN', 'Chưa xếp MCP', 'Lê Công Minh', '', ''),
      store('S003', 'Hasaki Y', 'Hasaki', 'Nguyễn Thị Xuân Lan', 'Phan Hà My', 'Phan Hà My', 'Nguyễn Trí Khánh', '2,4,6', '1,3,5', 'Tập trung'),
      store('S004', 'Coop Z', 'CoopMart, Extra', 'Nguyễn Thị Xuân Lan', 'SR đang tuyển, dự kiến tuyển xong ngày 15/12', '', 'Nguyễn Trí Khánh', '', '')]),
    'Issue tracker': new M.Sheet('Issue tracker', [ISSUE_HDR]),
    'Contact_Log': new M.Sheet('Contact_Log', [['Thời gian', 'Mã', 'Tên', 'Người', 'LH', 'SĐT', 'CV', 'GC']]),
    'Issue_Log': new M.Sheet('Issue_Log', [['Thời gian', 'Mã issue', 'Cấp', 'Người', 'Hành động', 'Nội dung']]),
    'App_Log': new M.Sheet('App_Log', [['Thời gian', 'User', 'Hành động', 'Chi tiết']])
  });
  M.BOOKS.CN = new M.Book({
    'POG': pog,
    'ASSORTMENT': new M.Sheet('ASSORTMENT', [['StoreChain', 'StoreCode', 'StoreName', 'SS', 'SR/PG', 'ProductId', 'ProductName'], ['Aeon', 'S001', 'Aeon Test 1', '', '', 'P1', 'Bigen Speedy 4'], ['Aeon', 'S001', 'Aeon Test 1', '', '', 'P2', 'Cleo kem']]),
    'CTKM': new M.Sheet('CTKM', [['Chuỗi', 'Brand', 'Subbrand', 'SKU / Deal', 'Barcode', 'Loại deal/Post', 'CTKM (giảm %)', 'Giá NTD gốc', 'Giá sau giảm', 'SL offer', 'Thời gian áp dụng NTD', 'Áp dụng', 'Note', 'Từ ngày', 'Đến ngày'],
      ['Coop', 'Bigen', 'X', 'Deal A', '1', 'Post', '10%', '100', '90', '', '1/12 - 31/12', 'All store', '', new Date('2026-12-01T00:00:00+07:00'), new Date('2026-12-31T00:00:00+07:00')],
      ['Coop', 'Cleo', 'Y', 'Deal B', '2', 'Post', '20%', '100', '80', '', '1/1 - 31/1', 'All store', '', new Date('2027-01-01T00:00:00+07:00'), new Date('2027-01-31T00:00:00+07:00')],
      ['Aeon', 'Cleo', 'Y', 'Deal C', '3', 'Post', '20%', '100', '80', '', '1/11 - 10/11', 'All store', '', new Date('2026-11-01T00:00:00+07:00'), new Date('2026-11-10T00:00:00+07:00')]]),
    'MAP_CHUOI': new M.Sheet('MAP_CHUOI', [['Chuỗi (CTKM)', 'Chuỗi (Store list)', 'Ghi chú'], ['Coop', 'CoopMart, Extra', ''], ['Aeon', 'Aeon', '']])
  });
  M.BOOKS.US = new M.Book({
    'Trang tính1': new M.Sheet('Trang tính1', [USER_HDR, u('admin', 'admin', 'Admin'), u('sd', 'sd', 'Sales Director'), u('kam1', 'kam', 'Lê Công Minh'), u('kam2', 'kam', 'Nguyễn Trí Khánh'),
      u('ss1.1', 'ss', 'Trần Thị Mai'), u('ss1.2', 'ss', 'Nguyễn Thị Xuân Lan'), u('fin', 'fin', 'Finance'), u('so', 'so_trade', 'SO/Trade'), u('nguyen_van_hao', 'sr', 'Nguyễn Văn Hào'), u('phan_ha_my', 'sr', 'Phan Hà My'), u('phan_ha_my', 'sr', 'Phan Hà My dup', false)])
  });
  new M.DFolder('POG_AnhGoc', 'ROOTFOLDER');
}

seed();
const ctx = vm.createContext(Object.assign({ console, Date, JSON, Math, Number, String, Object, Array, isNaN, isFinite, parseFloat, Error }, M));
vm.runInContext(fs.readFileSync(path.join(__dirname, '../backend/Code.gs'), 'utf8'), ctx);
vm.runInContext("var SOS_IDS = { STORE_MASTER: 'SM', CAM_NANG: 'CN', USERS: 'US', POG_ROOT: 'ROOTFOLDER' };", ctx);

let pass = 0, fail = 0;
function ok(cond, msg) { if (cond) { pass++; } else { fail++; console.log('  ✗ ' + msg); } }
function call(action, payload, token) { return ctx.handle_(Object.assign({ action, token }, payload || {})); }
function must(r, msg) { if (!r.ok) { console.log('  ✗ ' + msg + ' -> ' + r.error); fail++; return null; } pass++; return r.data; }
function bad(r, msg, needle) { ok(!r.ok && (!needle || String(r.error).includes(needle)), msg + ' (got: ' + (r.ok ? 'ok' : r.error) + ')'); }
function freshMemo() { vm.runInContext('MEMO_ = {}; SS_CACHE_ = {};', ctx); }

console.log('— setup');
const setupOut = ctx.setup();
ok(/mã hoá mật khẩu: 11/.test(setupOut), 'setup hashes all 11 users with temp (got ' + setupOut.split('\n')[1] + ')');
const US = M.BOOKS.US.getSheetByName('Trang tính1');
ok(US.data[1][2] === '' && US.data[1][8].length === 64, 'plaintext cleared + hash stored');
ok(US.data[0][2] === 'MẬT KHẨU TẠM', 'password column renamed');

console.log('— week of month');
const ti = (s) => ctx.todayInfo_(new Date(s));
ok(ti('2026-12-18T09:00:00+07:00').week === 3 && ti('2026-12-18T09:00:00+07:00').weekday === 6, '18/12/2026 = tuần 3, thứ 6');
ok(ti('2026-12-07T09:00:00+07:00').week === 2, '07/12 (T2) = tuần 2');
ok(ti('2026-12-06T09:00:00+07:00').week === 1 && ti('2026-12-06T09:00:00+07:00').weekday === 1, '06/12 (CN) = tuần 1, thứ=1');
ok(ti('2026-11-30T09:00:00+07:00').week === 6, '30/11/2026 = tuần 6');

console.log('— login & password');
bad(call('login', { username: 'nguyen_van_hao', password: 'sai' }), 'wrong password rejected');
let r = must(call('login', { username: 'nguyen_van_hao', password: '1234' }), 'SR login');
ok(r.user.mustChange === true, 'must change after setup');
bad(call('bootstrap', {}, r.token), 'bootstrap blocked until change', 'đổi mật khẩu');
r = must(call('changePassword', { oldPassword: '1234', newPassword: 'hao123456' }, r.token), 'change password');
const tHao = r.token;
bad(call('bootstrap', {}, call('login', { username: 'nguyen_van_hao', password: '1234' }).data && 'x'), 'old password dead');
function loginNew(un) {
  let x = call('login', { username: un, password: '1234' }).data;
  x = call('changePassword', { oldPassword: '1234', newPassword: un + '-pw-new' }, x.token).data;
  return x.token;
}
const tMai = loginNew('ss1.1'), tLan = loginNew('ss1.2'), tMinh = loginNew('kam1'), tSd = loginNew('sd'), tFin = loginNew('fin'), tMy = loginNew('phan_ha_my'), tAdmin = loginNew('admin'), tSo = loginNew('so');

console.log('— store scope');
const bHao = must(call('bootstrap', {}, tHao), 'SR bootstrap');
ok(bHao.stores.map(s => s.code).join() === 'S001,S002', 'SR sees own stores incl. _BD,DN suffix: ' + bHao.stores.map(s => s.code));
ok(bHao.stores[0].days.join() === '6' && bHao.stores[0].weeks.length === 6, 'days/weeks parsed');
ok(bHao.user.can.export === false, 'SR cannot export');
ok(must(call('bootstrap', {}, tMai), 'SS').stores.length === 2, 'SS Mai sees 2');
ok(must(call('bootstrap', {}, tLan), 'SS').stores.map(s => s.code).join() === 'S003,S004', 'SS Lan sees S003,S004');
const bFin = must(call('bootstrap', {}, tFin), 'fin');
ok(bFin.stores.length === 4 && bFin.stores.every(s => !s.canEdit), 'fin sees all, edits none');
ok(bFin.stores.find(s => s.code === 'S003').pog === 'na' && bFin.stores.find(s => s.code === 'S001').pog === 'done', 'pog status mapped');

console.log('— store detail');
const d = must(call('storeDetail', { code: 'S004' }, tLan), 'detail S004');
ok(d.ctkm.length === 2 && d.ctkm[0].state === 'active' && d.ctkm[1].state === 'upcoming', 'CTKM mapped Coop→CoopMart, Extra with states');
bad(call('storeDetail', { code: 'S003' }, tHao), 'SR cannot open other SR store');
const d1 = must(call('storeDetail', { code: 'S001' }, tHao), 'detail S001');
ok(d1.assortment.length === 2 && d1.pog.slots.bigen[0] === 'OLDFILE00000000000000000001', 'assortment + pog slots');

console.log('— contact');
must(call('updateContact', { code: 'S001', name: 'Chị Lan', phone: '0901 234 567', title: 'Cửa hàng trưởng', note: '' }, tHao), 'SR update contact');
const SL = M.BOOKS.SM.getSheetByName('Store list');
ok(SL.data[1][19] === 'Chị Lan' && SL.data[1][20] === '0901234567' && SL.data[1][23] === 'Đã cập nhật' && SL.data[1][25] === 'Nguyễn Văn Hào', 'contact written to Store list');
ok(M.BOOKS.SM.getSheetByName('Contact_Log').data.length === 2, 'contact log appended');
bad(call('updateContact', { code: 'S001', name: 'x', phone: '0901234567' }, tFin), 'fin cannot update', 'quyền');
must(call('updateContact', { code: 'S002', refused: true, reason: 'Chuỗi không cho cung cấp' }, tHao), 'refused contact');
ok(SL.data[2][23] === 'Không xin được' && SL.data[2][22] === 'Không xin được: Chuỗi không cho cung cấp' && SL.data[2][20] === '', 'refused written');
bad(call('updateContact', { code: 'S002', refused: true }, tHao), 'refused needs reason', 'lý do');
bad(call('updateContact', { code: 'S001', name: 'x', phone: '12' }, tHao), 'bad phone rejected');
freshMemo();
const bb = must(call('bootstrap', {}, tHao), 'b'); ok(bb.stores[0].contact.status === 'done' && bb.stores[1].contact.status === 'refused', 'bootstrap reflects contact statuses');

console.log('— POG upload');
const img = Buffer.from('fakejpeg').toString('base64');
let up = must(call('uploadFile', { purpose: 'pog', code: 'S001', type: 'bigen', name: 'a.jpg', mime: 'image/jpeg', data: img }, tHao), 'upload pog');
const POG = M.BOOKS.CN.getSheetByName('POG');
ok(POG.formulas['2:7'].includes(up.fileId) && POG.formulas['2:8'].includes('OLDFILE'), 'new → slot1, old → slot2');
ok(up.pog.slots.bigen[0] === up.fileId, 'response slots updated');
bad(call('uploadFile', { purpose: 'pog', code: 'S001', type: 'shelf_bigen', name: 'a.jpg', data: img }, tHao), 'shelf slot readonly');
up = must(call('uploadFile', { purpose: 'pog', code: 'S002', type: 'cleo', name: 'b.jpg', mime: 'image/jpeg', data: img }, tHao), 'upload pog S002 (no row yet)');
const row = POG.data.findIndex(r => r[0] === 'S002') + 1;
ok(row > 0 && POG.formulas[row + ':9'] && POG.data[row - 1][15] === 'Đã cập nhật POG', 'POG row appended for S002');
ok(SL.data[2][26] === 'Đã cập nhật POG', 'Store list POG status synced');
const fileName = M.DRIVE[up.fileId].getName();
ok(/^S002_POG-Cleo_\d{12}_[0-9a-f]{8}\.jpg$/.test(fileName), 'file naming convention: ' + fileName);
const hist = must(call('pogHistory', { code: 'S002' }, tHao), 'history');
ok(hist.files.length === 1 && hist.files[0].type === 'cleo' && hist.files[0].by === 'Nguyễn Văn Hào', 'history parsed');

console.log('— issues');
bad(call('issueCreate', { code: 'S001', type: 'Hụt hàng', title: 'Hết Bigen 4' }, tHao), 'SR cannot create issue', 'không được tạo');
ok(must(call('me', {}, tHao), 'me').can.createIssue === false && must(call('me', {}, tMai), 'me2').can.createIssue === true, 'can.createIssue flag');
const ph = must(call('uploadFile', { purpose: 'issue', name: 'x.jpg', mime: 'image/jpeg', data: img }, tHao), 'issue photo');
let is1 = must(call('issueCreate', { code: 'S001', type: 'Hụt hàng', title: 'Hết Bigen 4', followers: ['fin', 'admin'], photos: [ph.fileId], skus: [{ id: 'P1', name: 'Bigen Speedy 4' }, { id: 'P2', name: 'Bigen Speedy 5' }] }, tMai), 'SS creates issue');
ok(is1.skus.length === 2 && is1.skus[1].id === 'P2' && is1.skus[1].name === 'Bigen Speedy 5', 'multi sku returned');
{ const T = M.BOOKS.SM.getSheetByName('Issue tracker').data; ok(T[0][6] === 'Brand' && T[1][6] === 'Bigen\nBigen' && T[1][7] === 'P1\nP2', 'brand column after store name: ' + T[1][6]); }
ok( M.BOOKS.SM.getSheetByName('Issue_Levels').data[1][6] === 'P1\nP2', 'multi sku stored one per line');
ok(must(call('issueGet', { id: is1.id }, tHao), 'SR store sees').id === is1.id, 'SR sees issue of own store without being creator');
ok(!is1.can.delete === false, 'creator can delete');
ok(is1.assignee === 'Trần Thị Mai' && is1.level === 1 && is1.status === 'Mở' && is1.holder === 'Trần Thị Mai', 'PO store auto-assigned to SS');
is1 = must(call('issueEdit', { id: is1.id, assignee: 'nguyen_van_hao' }, tMai), 'reassign to SR');
ok(!is1.followers.includes('Admin'), 'admin dropped from followers');
ok(/^SOS\d{4}-0001$/.test(is1.id), 'issue id ' + is1.id);
const hv = must(call('issueGet', { id: is1.id }, tHao), 'hao view');
ok(hv.escalateOptions.length === 1 && hv.escalateOptions[0].name === 'Trần Thị Mai' && !hv.can.close && hv.can.escalate, 'SR holder escalates to store SS');
ok(hv.can.update === undefined, 'no start/update button');
const users = must(call('users', {}, tHao), 'users');
ok(!users.some(x => x.username === 'phan_ha_my') && !users.some(x => x.role === 'admin'), 'user list excludes other SRs and admin');
ok(must(call('users', {}, tMai), 'u').every(x => x.role !== 'admin'), 'admin hidden for SS too');
ok(must(call('issues', {}, tMy), 'My list').length === 0, 'other SR cannot see');
ok(must(call('issues', {}, tLan), 'Lan list').length === 0, 'other SS cannot see');
ok(must(call('issues', {}, tMai), 'Mai list').length === 1, 'store SS sees');
ok(must(call('issueGet', { id: is1.id }, tHao), 'h').can.delete === false, 'non-creator cannot delete');
bad(call('issueEscalate', { id: is1.id, reason: 'x' }, tMai), 'SS not holder yet cannot escalate', 'người đang giữ');
is1 = must(call('issueEscalate', { id: is1.id, reason: 'Cần SS đặt hàng' }, tHao), 'escalate 1→2');
ok(is1.level === 2 && is1.assignee === 'Nguyễn Văn Hào' && is1.holder === 'Trần Thị Mai' && is1.status === 'Mở', 'assignee unchanged, holder = SS');
ok(is1.levels[1].escTo === 'Trần Thị Mai' && is1.levels[1].escBy === 'Nguyễn Văn Hào', 'level 2 records escTo');
ok(must(call('issueGet', { id: is1.id }, tHao), 'g').can.close === false, 'SR cannot close');
bad(call('issueEscalate', { id: is1.id, reason: 'x' }, tHao), 'SR cannot escalate again', 'người đang giữ');
const mai = must(call('issueGet', { id: is1.id }, tMai), 'mai get');
ok(mai.can.escalate && mai.escalateOptions.map(x => x.name).sort().join() === 'Lê Công Minh,Nguyễn Trí Khánh', 'SS chooses among 2 KAMs');
bad(call('issueEscalate', { id: is1.id, reason: 'x' }, tMai), 'SS must pick a KAM', 'Chọn');
bad(call('issueEscalate', { id: is1.id, reason: 'x', to: 'sd' }, tMai), 'SS cannot skip to SD', 'không hợp lệ');
is1 = must(call('issueEscalate', { id: is1.id, reason: 'KAM 2 làm với chuỗi', to: 'kam2' }, tMai), 'escalate 2→3 to kam2');
ok(is1.holder === 'Nguyễn Trí Khánh' && is1.assignee === 'Nguyễn Văn Hào', 'level 3 = chosen KAM');
bad(call('issueEscalate', { id: is1.id, reason: 'x' }, tMinh), 'other KAM (not holder) cannot escalate');
const tKhanh = loginNew('kam2');
is1 = must(call('issueEscalate', { id: is1.id, reason: 'SD', to: 'sd' }, tKhanh), 'escalate 3→4');
ok(is1.holder === 'Sales Director' && is1.level === 4, 'level 4 = SD');
const sdv = must(call('issueGet', { id: is1.id }, tSd), 'sd');
ok(!sdv.can.escalate && !sdv.can.close, 'SD top: no escalate, cannot close');
bad(call('issueClose', { id: is1.id, evidence: [] }, tSd), 'close needs evidence', 'bằng chứng');
bad(call('issueClose', { id: is1.id, evidence: [ph.fileId] }, tHao), 'SR close blocked', 'Chỉ SS');
bad(call('issueClose', { id: is1.id, evidence: [ph.fileId] }, tSd), 'SD close blocked', 'Chỉ SS');
must(call('issueComment', { id: is1.id, text: 'Đã chốt với chuỗi' }, tFin), 'viewer comments');
is1 = must(call('issueClose', { id: is1.id, evidence: [ph.fileId], note: 'Đã giao hàng' }, tMai), 'SS (escalated-to at level 2) closes');
{ const ia = must(call('issueCreate', { code: 'S001', type: 'Assortment', title: 'Thiếu SKU' }, tMai), 'create assortment');
  const ca = must(call('issueClose', { id: ia.id, evidence: [], note: 'Đã listing' }, tMai), 'assortment closes without photo');
  ok(ca.status === 'Đóng', 'assortment closed'); must(call('issueDelete', { id: ia.id, reason: 'Tạo trùng' }, tMai), 'cleanup'); }
ok(is1.status === 'Đóng' && is1.levels.every(L => L.status === 'Đóng'), 'all levels closed');
const g = must(call('issueGet', { id: is1.id }, tHao), 'get');
ok(g.logs.length >= 6 && g.logs.some(l => l.action === 'Bình luận'), 'logs: ' + g.logs.map(l => l.action).join(','));

// thứ tự sheet + trễ hạn
let is2 = must(call('issueCreate', { code: 'S003', type: 'Sai giá/CTKM', title: 'Sai giá' }, tLan), 'SS Lan creates');
ok(is2.assignee === 'Nguyễn Trí Khánh', 'central store auto-assigned to its KAM, got ' + is2.assignee);
is2 = must(call('issueEdit', { id: is2.id, assignee: 'phan_ha_my', deadline: new Date(Date.now() - 2 * 864e5).toISOString() }, tLan), 'make overdue');
ok(is2.status === 'Mở' && is2.overdue, 'overdue is a flag, status stays Mở');
const IT = M.BOOKS.SM.getSheetByName('Issue tracker');
const LV = M.BOOKS.SM.getSheetByName('Issue_Levels');
ok(LV && LV.hidden, 'levels storage sheet exists and is hidden');
const order = LV.data.slice(1).filter(r => r[0]).map(r => r[0] + '#' + r[17]);
ok(order.join() === [is2.id + '#1', is1.id + '#1', is1.id + '#2', is1.id + '#3', is1.id + '#4'].join(), 'levels order: ' + order.join());
ok(LV.data[1][14] === 'Mở', 'levels: overdue row keeps status Mở');
ok(LV.data[2][13] === 'Có' && LV.data[2][9] === 'Nguyễn Văn Hào' && LV.data[3][26] === 'Trần Thị Mai', 'levels: escalated row flagged, assignee kept, escTo');
const rep = IT.data.slice(1).filter(r => r[0]);
const hc = IT.data[0].indexOf('Lịch sử chuyển cấp');
ok(rep.length === 2 && rep[0][0] === is2.id && rep[1][0] === is1.id, 'tracker report: 1 row per issue, newest first');
ok(rep[1][18] === 4 && rep[1][15] === 'Đóng' && rep[1][10] === 'Nguyễn Văn Hào' && rep[1][14] === 'Có (3 lần)' && rep[0][15] === 'Mở' && rep[0][IT.data[0].indexOf('Trễ hạn?')] === 'Có' && rep[1][IT.data[0].indexOf('Trễ hạn?')] === '', 'report row: current level, status, assignee kept');
ok(IT.data[0].indexOf('PO lúc') < 0 && IT.data[0].indexOf('Đã có PO') > 0, 'tracker has no PO lúc column');
ok(hc > 0 && rep[1][hc].split('\n').length === 3 && rep[1][hc].startsWith('Cấp 2 ·') && rep[0][hc] === '', 'history column');
ok(String(rep[1][12]).includes('drive.google.com/file/d/' + ph.fileId), 'photo link stored');
freshMemo();
ok(must(call('bootstrap', {}, tMy), 'my b').badge.myOpen === 1, 'badge counts assignee');

console.log('— PO & date-only deadline');
{
  const isP = must(call('issueCreate', { code: 'S001', type: 'Hụt hàng', title: 'Chờ PO' }, tMai), 'create with date');
  must(call('issueEdit', { id: isP.id, deadline: '2027-01-05' }, tMai), 'set date');
  isP.deadline = must(call('issueGet', { id: isP.id }, tMai), 'g').deadline;
  const dl = new Date(isP.deadline);
  ok(dl.toLocaleString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh' }).startsWith('05/01/2027, 23:59'), 'deadline = end of day VN: ' + dl.toISOString());
  ok(isP.po === null && isP.can.po === true, 'no PO yet, creator can set PO');
  bad(call('issuePo', { id: isP.id, files: [] }, tMy), 'other SR cannot set PO', 'quyền');
  let r = must(call('issuePo', { id: isP.id, files: [{ id: 'x'.repeat(28), name: 'PO_123.pdf' }], note: 'PO 4500123' }, tMai), 'set PO');
  ok(r.po && r.po.files.length === 1 && r.po.files[0].name === 'PO_123.pdf' && r.po.note === 'PO 4500123' && r.po.by === 'Trần Thị Mai', 'PO stored');
  r = must(call('issuePo', { id: isP.id, files: [{ id: 'y'.repeat(28), name: 'anh.jpg' }] }, tMai), 'add PO file');
  ok(r.po.files.length === 2, 'PO files appended');
  const IT3 = M.BOOKS.SM.getSheetByName('Issue tracker');
  const ci = IT3.data[0].indexOf('File PO'), pc = IT3.data[0].indexOf('Đã có PO');
  const row = IT3.data.find(x => x[0] === isP.id);
  ok(ci > 0 && row[pc] === 'Có' && row[ci].split('\n')[0].startsWith('PO_123.pdf: https://drive.google.com/file/d/'), 'tracker PO columns');
  r = must(call('issuePo', { id: isP.id, remove: true }, tMai), 'remove PO');
  ok(r.po === null, 'PO removed');
  must(call('issueDelete', { id: isP.id, reason: 'Tạo trùng' }, tMai), 'cleanup isP');
}

console.log('— case flow');
{
  const vn = (iso) => new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh' });
  const dl = (t, from) => vn(ctx.autoDeadline_(t, new Date(from + 'T10:00:00+07:00')));
  ok(dl('Hụt hàng', '2026-12-28') === '01/01/2027, 23:59:00', 'OOS Mon → Fri: ' + dl('Hụt hàng', '2026-12-28'));
  ok(dl('Hụt hàng', '2026-12-31').startsWith('05/01/2027'), 'OOS Thu → Tue, skips Sunday');
  ok(dl('Hụt hàng', '2027-01-03').startsWith('07/01/2027'), 'OOS created Sunday → Thu');
  ok(dl('Khác', '2026-12-31').startsWith('03/01/2027'), 'other types 3 calendar days');
  const get = (id, t) => must(call('issueGet', { id }, t), 'get');
  const mk = (over) => must(call('issueCreate', Object.assign({ code: 'S003', type: 'Hụt hàng', title: 'OOS', assignee: 'phan_ha_my', deadline: '2030-01-01' }, over), tLan), 'create').id;
  const id = mk(), T = M.BOOKS.SM.getSheetByName('Issue tracker');
  const cell = (i, h) => T.data.find(r => r[0] === i)[T.data[0].indexOf(h)];
  ok(get(id, tLan).assignee === 'Nguyễn Trí Khánh' && !get(id, tLan).deadline.startsWith('2030'), 'client assignee & deadline ignored');
  ok(get(id, tLan).status === 'Mở', 'no PO = Mở');
  bad(call('issuePoDone', { id }, tSo), 'delivered needs PO', 'chưa có PO');
  bad(call('issuePo', { id, files: [] }, tMy), 'SR of store cannot attach PO', 'không cập nhật');
  must(call('issuePo', { id, files: [{ id: 'z'.repeat(28), name: 'po.pdf' }] }, tKhanh), 'KAM attaches PO');
  ok(get(id, tSo).status === 'Có PO đang giao' && cell(id, 'Trạng thái') === 'Có PO đang giao', 'status shipping in app + sheet');
  bad(call('issuePoDone', { id, at: new Date().toISOString() }, tMy), 'SR cannot mark delivered', 'Chỉ SO/Trade');
  ok(get(id, tKhanh).can.poDone === true, 'KAM can mark delivered');
  bad(call('issuePoDone', { id }, tSo), 'date required', 'Nhập ngày');
  bad(call('issuePoDone', { id, at: new Date(Date.now() + 864e5).toISOString() }, tSo), 'future rejected', 'sau hôm nay');
  bad(call('issuePoDone', { id, at: new Date(Date.now() - 3 * 864e5).toISOString() }, tSo), 'before case rejected', 'trước ngày tạo');
  const doneAt = vn(new Date()).slice(0, 10).split('/').reverse().join('-');
  must(call('issueEdit', { id, deadline: '2026-01-05' }, tLan), 'force overdue');
  ok(get(id, tLan).status === 'Có PO đang giao' && get(id, tLan).overdue && cell(id, 'Trễ hạn?') === 'Có', 'late + shipping keeps status, flag separate');
  {
    // dữ liệu cũ trên sheet: có PO nhưng trạng thái còn Mở/Trễ hạn → tự cập nhật khi mở app
    const LV9 = M.BOOKS.SM.getSheetByName('Issue_Levels'), rowL = LV9.data.find(r => r[0] === id), si = LV9.data[0].indexOf('Trạng thái');
    const n0 = LV9.data.filter(r => r[0]).length;
    rowL[si] = 'Trễ hạn'; T.data.find(r => r[0] === id)[T.data[0].indexOf('Trạng thái')] = 'Trễ hạn';
    ctx.PropertiesService.getScriptProperties().setProperty('STATUS_V', '');
    must(call('bootstrap', {}, tLan), 'bootstrap migrates');
    ok(cell(id, 'Trạng thái') === 'Có PO đang giao' && LV9.data.find(r => r[0] === id)[si] === 'Có PO đang giao', 'old PO case migrated in both sheets');
    ok(LV9.data.filter(r => r[0]).length === n0, 'migration keeps every row');
    ok(T.data.slice(1).filter(r => r[0]).every(r => ['Mở', 'Có PO đang giao', 'Đã giao xong một phần PO', 'Đã giao xong PO', 'Đóng'].includes(r[T.data[0].indexOf('Trạng thái')])), 'only 4 statuses in tracker');
  }
  for (const [n, t, want] of [['SS', tLan, true], ['KAM chuỗi', tKhanh, true], ['SO/Trade', tSo, true], ['KAM khác', tMinh, false], ['SR', tMy, false], ['SD', tSd, false]]) ok(get(id, t).alert === want, 'late alert ' + n);
  for (const by of [tSo, tLan]) must(call('issuePoDone', { id, at: doneAt, partial: true }, by), 'partial delivery');
  { const y = get(id, tLan);
    ok(y.status === 'Đã giao xong một phần PO' && cell(id, 'Trạng thái') === 'Đã giao xong một phần PO' && cell(id, 'Đã giao xong PO') === 'Một phần', 'partial status in app + sheet');
    ok(y.poDone === null && y.poPart && y.poPart.by === 'Nguyễn Thị Xuân Lan', 'partial record = latest');
    ok(y.overdue && y.alert && cell(id, 'Trễ hạn?') === 'Có', 'partial still counts as late');
    ok(y.logs.filter(l => l.action === 'Đã giao xong một phần PO').length === 2, 'each partial delivery logged'); }
  must(call('issuePoDone', { id, at: doneAt }, tSo), 'SO marks delivered');
  ok(get(id, tSo).poPart === null, 'full clears partial');
  ok([get(id, tSo).poDone.at, cell(id, 'Giao xong lúc')].every(x => vn(x).slice(0, 10).split('/').reverse().join('-') === doneAt), 'entered date stored in app + sheet');
  let x = get(id, tLan);
  ok(x.status === 'Đã giao xong PO' && !x.overdue && !x.alert && x.poDone.by === 'SO/Trade' && cell(id, 'Trạng thái') === 'Đã giao xong PO', 'delivered: no longer late');
  must(call('issueEscalate', { id, reason: 'thử', to: 'sd' }, tKhanh), 'escalate keeps PO');
  x = get(id, tLan); ok(x.poDone && x.poDone.at && x.po.at, 'PO dates survive escalation');
  must(call('issuePoDone', { id, undo: true }, tLan), 'undo'); ok(get(id, tLan).status === 'Có PO đang giao', 'undone');
  bad(call('issueClose', { id, evidence: [] }, tLan), 'photo required', 'ảnh');
  must(call('issueClose', { id, evidence: ['p'.repeat(28)] }, tSo), 'close before delivered, by SO/Trade');
  ok(get(id, tLan).status === 'Đóng' && !get(id, tLan).can.po && cell(id, 'Trạng thái') === 'Đóng', 'closed');
  {
    const far = '2099-03-05', i3 = mk({ setAssignee: 'ss1.2', setDeadline: far }), g3 = get(i3, tLan);
    ok(g3.assignee === 'Nguyễn Thị Xuân Lan' && vn(g3.deadline).startsWith('05/03/2099'), 'creator overrides assignee & deadline');
    ok(g3.logs.some(l => l.action === 'Tạo' && l.content.includes('mặc định: Nguyễn Trí Khánh') && l.content.includes('hạn tự chọn 05/03/2099')), 'override logged');
    const base = { code: 'S003', type: 'Khác', title: 'x' };
    bad(call('issueCreate', Object.assign({ setDeadline: '2020-01-01' }, base), tLan), 'past deadline rejected', 'hôm nay');
    bad(call('issueCreate', Object.assign({ setAssignee: 'khongco' }, base), tLan), 'unknown assignee rejected', 'không hợp lệ');
    bad(call('issueCreate', Object.assign({ setAssignee: 'admin' }, base), tLan), 'admin rejected', 'Admin');
    must(call('issueDelete', { id: i3, reason: 'Tạo trùng' }, tLan), 'cleanup');
  }
  ok(get(id, tLan).storeType === 'non-PO' && is1.storeType === 'PO', 'store type PO / non-PO');
  const id2 = mk({ type: 'Khác' });
  bad(call('issuePo', { id: id2, files: [] }, tSo), 'PO only for OOS');
  const before = get(id2, tLan);
  const after = must(call('issueEdit', { id: id2, type: 'Hụt hàng', deadline: before.deadline }, tLan), 'type change');
  ok(after.deadline === ctx.autoDeadline_('Hụt hàng', new Date(before.created)).toISOString(), 'deadline recomputed on type change');
  [id, id2].forEach((i) => must(call('issueDelete', { id: i, reason: 'Tạo trùng' }, tLan), 'cleanup'));
}

console.log('— avatar');
{
  const png = Buffer.from('fakejpegbytes').toString('base64');
  const r1 = must(call('setAvatar', { data: png, mime: 'image/jpeg' }, tMai), 'set avatar');
  ok(r1.avatar && r1.username === 'ss1.1', 'avatar id returned');
  const U = M.BOOKS.US.getSheetByName('Trang tính1');
  const ac = U.data[0].indexOf('AVATAR');
  ok(ac > 0 && U.data.find(r => r[0] === 'ss1.1')[ac] === r1.avatar, 'AVATAR column written');
  ok(must(call('bootstrap', {}, tHao), 'b').avatars['Trần Thị Mai'] === r1.avatar, 'bootstrap avatars map');
  ok(must(call('me', {}, tMai), 'me').avatar === r1.avatar, 'me has avatar');
  const r2 = must(call('setAvatar', { data: png, mime: 'image/jpeg' }, tMai), 'replace avatar');
  ok(r2.avatar !== r1.avatar, 'new id on replace');
  ok(must(call('setAvatar', { remove: true }, tMai), 'remove').avatar === '', 'removed');
  bad(call('setAvatar', {}, tMai), 'no data rejected', 'Chưa chọn ảnh');
}

console.log('— comments in tracker');
{
  const IT2 = M.BOOKS.SM.getSheetByName('Issue tracker');
  must(call('issueComment', { id: is2.id, text: 'đã gọi CHT' }, tLan), 'c1');
  must(call('issueComment', { id: is2.id, text: 'chờ PO' }, tLan), 'c2');
  const ci = IT2.data[0].indexOf('Bình luận');
  const row = IT2.data.find(r => r[0] === is2.id);
  ok(ci > 0 && row[ci].split('\n').length >= 2 && row[ci].endsWith('Nguyễn Thị Xuân Lan: chờ PO'), 'comments column, oldest first: ' + (row && row[ci]));
}

console.log('— edit');
{
  const is4 = must(call('issueCreate', { code: 'S001', type: 'Hụt hàng', title: 'Ban đầu', skus: [{ id: 'P1', name: 'A' }] }, tMai), 'create is4');
  ok(is4.can.edit === true, 'creator can edit');
  ok(must(call('issueGet', { id: is4.id }, tHao), 'h').can.edit === false, 'SR (not creator) cannot edit');
  ok(must(call('issueGet', { id: is4.id }, tMinh), 'k').can.edit === true, 'KAM can edit');
  bad(call('issueEdit', { id: is4.id, title: 'x' }, tHao), 'SR edit blocked', 'Chỉ người tạo');
  bad(call('issueEdit', { id: is4.id, title: '' }, tMai), 'empty title rejected', 'tên');
  let e = must(call('issueEdit', { id: is4.id, type: 'Khác', title: 'Đã sửa', detail: 'chi tiết mới', skus: [{ id: 'P2', name: 'B' }, { id: 'P3', name: 'C' }], assignee: 'ss1.1' }, tMai), 'creator edits');
  ok(e.type === 'Khác' && e.title === 'Đã sửa' && e.skus.length === 2 && e.assignee === 'Trần Thị Mai', 'edit applied');
  must(call('issueEscalate', { id: is4.id, reason: 'lên KAM', to: 'kam1' }, tMai), 'escalate is4');
  e = must(call('issueEdit', { id: is4.id, title: 'Sửa sau chuyển cấp', deadline: new Date(Date.now() + 864e5).toISOString() }, tMinh), 'KAM edits after escalation');
  ok(e.title === 'Sửa sau chuyển cấp' && e.levels.length === 2 && e.level === 2, 'edit keeps levels');
  const lvRows = M.BOOKS.SM.getSheetByName('Issue_Levels').data.filter(r => r[0] === is4.id);
  ok(lvRows.length === 2 && lvRows.every(r => r[3] === 'Sửa sau chuyển cấp'), 'title updated on every level row');
  ok(must(call('issueGet', { id: is4.id }, tMai), 'g').logs.some(l => l.action === 'Sửa'), 'edit logged');
  bad(call('issueEdit', { id: is4.id, assignee: 'admin' }, tMinh), 'cannot assign admin', 'Admin');
  must(call('issueDelete', { id: is4.id, reason: 'Tạo trùng' }, tMai), 'cleanup is4');
}

console.log('— delete & SR scope');
const is3 = must(call('issueCreate', { code: 'S003', type: 'Khác', title: 'Tạo nhầm', assignee: 'ss1.2' }, tLan), 'Lan creates is3');
ok(must(call('issues', {}, tMy), 'my').some(x => x.id === is3.id), 'SR My sees is3 on own store (not assignee)');
ok(!must(call('issues', {}, tHao), 'hao').some(x => x.id === is3.id), 'SR Hao does not see other store');
bad(call('issueDelete', { id: is3.id, reason: 'Tạo trùng' }, tMy), 'non-creator cannot delete', 'người tạo');
bad(call('issueDelete', { id: is3.id }, tLan), 'reason required', 'lý do');
must(call('issueDelete', { id: is3.id, reason: 'Tạo trùng' }, tLan), 'creator deletes');
ok(!IT.data.some(r => r[0] === is3.id) && !LV.data.some(r => r[0] === is3.id), 'removed from tracker and levels');
const DEL = M.BOOKS.SM.getSheetByName('Issue_Deleted');
ok(DEL && DEL.data.some(r => r[0] === is3.id && r[DEL.data[0].length - 1] === 'Tạo trùng'), 'archived with reason');
ok(LV.data.filter(r => r[0]).length === 6 && IT.data.filter(r => r[0]).length === 3, 'other issues kept');
bad(call('issueGet', { id: is3.id }, tLan), 'deleted issue gone', 'Không tìm thấy');

console.log('— admin');
bad(call('adminUsers', {}, tFin), 'non-admin blocked');
const reset = must(call('adminResetPassword', { username: 'phan_ha_my' }, tAdmin), 'reset');
bad(call('bootstrap', {}, tMy), 'old token invalid after reset');
const relog = must(call('login', { username: 'phan_ha_my', password: reset.tempPassword }), 'login with temp');
ok(relog.user.mustChange, 'temp forces change');
ok(must(call('adminUsers', {}, tAdmin), 'list').length === 11, 'admin user list');

console.log('— migration from old multi-row tracker');
{
  const SM = M.BOOKS.SM;
  const lvRows = SM.getSheetByName('Issue_Levels').data.map(r => r.slice());
  const oldTracker = new M.Sheet('Issue tracker', lvRows);          // định dạng cũ: mỗi cấp 1 dòng, chưa có cột lịch sử
  SM.sheets['Issue tracker'] = oldTracker; delete SM.sheets['Issue_Levels'];
  freshMemo();
  const list = must(call('issues', {}, tMinh), 'issues after migration');
  const LV2 = SM.getSheetByName('Issue_Levels');
  ok(LV2 && LV2.data.slice(1).filter(r => r[0]).length === lvRows.slice(1).filter(r => r[0]).length, 'all level rows copied to Issue_Levels');
  ok(oldTracker.data.slice(1).filter(r => r[0]).length === new Set(lvRows.slice(1).filter(r => r[0]).map(r => r[0])).size, 'tracker rewritten 1 row per issue');
  ok(list.length >= 1 && list.some(x => x.levels.length === 4), 'issues still have full level history');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

/**
 * SOS API — Zone 1 (HCM) sales team
 * Google Apps Script Web App. Front-end chạy trên GitHub Pages, gọi vào đây bằng POST (text/plain JSON).
 *
 * ID các file đặt trong Config.gs (KHÔNG đưa lên GitHub):
 *   var SOS_IDS = { STORE_MASTER: '...', CAM_NANG: '...', USERS: '...', POG_ROOT: '...' };
 *
 * Lần đầu: chạy hàm setup() trong trình chỉnh sửa để cấp quyền + mã hoá mật khẩu + tạo folder ảnh issue.
 */

var TZ = 'Asia/Ho_Chi_Minh';
var TOKEN_DAYS = 30;
var CACHE_TTL = 600;          // 10 phút; trigger warmCache làm mới mỗi 5 phút trong giờ làm việc
var HASH_ROUNDS = 200;
var DEFAULT_DEADLINE_DAYS = 3;  // case thường: 3 ngày kể từ lúc tạo
var OOS_DEADLINE_DAYS = 4;      // case hụt hàng: 4 ngày để giao xong PO, không tính Chủ nhật
var CHUNK_BYTES = 8 * 1024 * 1024;

var SH = {
  STORES: 'Store list', ISSUES: 'Issue tracker', ISSUE_LEVELS: 'Issue_Levels', CONFIG: 'Config',
  CONTACT_LOG: 'Contact_Log', ISSUE_LOG: 'Issue_Log', APP_LOG: 'App_Log',
  USERS: 'Trang tính1',
  ASSORT: 'ASSORTMENT', CTKM: 'CTKM', POG: 'POG', MAP_CHUOI: 'MAP_CHUOI'
};

var ROLE_GROUP = { admin: 'full', kam: 'full', sd: 'viewall', so_trade: 'full', fin: 'viewall', audit: 'viewall', hr: 'viewall', ss: 'ss', sr: 'sr' };
var ROLE_LABEL = { admin: 'Admin', kam: 'KAM', sd: 'Sales Director', so_trade: 'SO/Trade', fin: 'Finance', audit: 'Audit', hr: 'HR', ss: 'Sales Sup', sr: 'Sales Rep' };
var CHAIN_RANK = { sr: 0, ss: 1, kam: 2, sd: 3 };

// Trạng thái của case: Mở → Có PO đang giao → (Đã giao xong một phần PO) → Đã giao xong PO → Đóng. Các bước PO chỉ có ở case hụt hàng.
// Trễ hạn không phải trạng thái, chỉ là cờ tính theo hạn của cấp hiện tại
var ST = { OPEN: 'Mở', SHIPPING: 'Có PO đang giao', PARTIAL: 'Đã giao xong một phần PO', DELIVERED: 'Đã giao xong PO', CLOSED: 'Đóng' };
var ISSUE_TYPES = ['Hụt hàng', 'Sai giá/CTKM', 'Hàng date', 'Tồn cao', 'Assortment', 'Khác'];
var OOS_TYPE = 'Hụt hàng';
var PO_FULL = 'Có', PO_PART = 'Một phần';   // giá trị cột "Đã giao xong PO"
var POG_DONE = 'Đã cập nhật POG', POG_TODO = 'Chưa cập nhật POG', POG_NA = 'Không áp dụng POG';
var CONTACT_DONE = 'Đã cập nhật', CONTACT_NONE = 'Chưa có', CONTACT_REFUSED = 'Không xin được';
var REFUSE_REASONS = ['Chuỗi không cho cung cấp', 'Cửa hàng trưởng không đồng ý', 'Cửa hàng đang đóng cửa', 'Không gặp được người phụ trách', 'Khác'];

var POG_TYPES = {
  bigen:       { label: 'POG Bigen',     file: 'POG-Bigen',    cols: ['POG Bigen 1', 'POG Bigen 2'] },
  cleo:        { label: 'POG Cleo',      file: 'POG-Cleo',     cols: ['POG Cleo 1', 'POG Cleo 2'] },
  shelf_bigen: { label: 'Quầy kệ Bigen', file: 'QuayKe-Bigen', cols: ['Quầy kệ Bigen 1', 'Quầy kệ Bigen 2'], readonly: true },
  shelf_cleo:  { label: 'Quầy kệ Cleo',  file: 'QuayKe-Cleo',  cols: ['Quầy kệ Cleo 1', 'Quầy kệ Cleo 2'], readonly: true }
};
var FILE_TO_TYPE = { 'POG-Bigen': 'bigen', 'POG-Cleo': 'cleo', 'QuayKe-Bigen': 'shelf_bigen', 'QuayKe-Cleo': 'shelf_cleo', 'QuayKe': 'shelf' };

// Cột trong Store list (theo tên header)
var C = {
  code: 'Mã điểm bán', name: 'Tên điểm bán', chain: 'Chuỗi', tier: 'Phân hạng', state: 'Trạng thái',
  street: 'Số nhà, tên đường', ward: 'Phường/Xã', district: 'Quận/Huyện', province: 'Tỉnh/Thành',
  lat: 'Latitude', lng: 'Longitude', kam: 'KAM', tom: 'TOM', order: 'Cơ chế đặt hàng',
  ss: 'SS', owner: 'SR / PG Full-Time', mcp: 'SR/PG', days: 'Tuyến thứ', weeks: 'Tuần',
  ctName: 'Người liên hệ', ctPhone: 'SĐT liên hệ', ctTitle: 'Chức vụ liên hệ', ctNote: 'Ghi chú liên hệ',
  ctStatus: 'Trạng thái liên hệ', ctAt: 'Ngày cập nhật liên hệ', ctBy: 'Người cập nhật liên hệ', pog: 'Trạng thái POG'
};

// Cột trong Issue tracker
var IC = {
  id: 'Mã issue', created: 'Thời gian tạo', type: 'Loại vấn đề', title: 'Tên vấn đề', code: 'Mã cửa hàng',
  store: 'Tên cửa hàng', sku: 'Mã SKU', skuName: 'Tên SKU', detail: 'Chi tiết', assignee: 'Người phụ trách',
  followers: 'Người được thông báo', photos: 'Hình ảnh', deadline: 'Thời hạn xử lý', escalated: 'Đã chuyển cấp?',
  status: 'Trạng thái', closedAt: 'Thời gian đóng', evidence: 'Bằng chứng', level: 'Cấp', chain: 'Chuỗi',
  ss: 'SS', sr: 'SR', creator: 'Người tạo', escBy: 'Người chuyển cấp', escReason: 'Lý do chuyển cấp',
  note: 'Ghi chú xử lý', updatedAt: 'Cập nhật lúc', escTo: 'Chuyển cấp đến',
  po: 'Đã có PO', poFiles: 'File PO', poAt: 'PO lúc', poBy: 'Người cập nhật PO', poNote: 'Ghi chú PO',
  poDone: 'Đã giao xong PO', poDoneAt: 'Giao xong lúc', poDoneBy: 'Người xác nhận giao'
};
var PO_COLS = ['po', 'poFiles', 'poAt', 'poBy', 'poNote', 'poDone', 'poDoneAt', 'poDoneBy'];

/* ============================== ROUTER ============================== */

var ROUTES = {
  ping:               { pub: true, fn: function () { return { time: new Date().toISOString() }; } },
  login:              { pub: true, fn: apiLogin_ },
  changePassword:     { fn: apiChangePassword_, mustOk: true },
  setAvatar:          { fn: apiSetAvatar_ },
  me:                 { fn: function (ctx) { return publicUser_(ctx.user); }, mustOk: true },
  bootstrap:          { fn: apiBootstrap_ },
  refresh:            { fn: apiRefresh_ },
  storeDetail:        { fn: apiStoreDetail_ },
  pogHistory:         { fn: apiPogHistory_ },
  updateContact:      { fn: apiUpdateContact_ },
  uploadFile:         { fn: apiUploadFile_ },
  uploadInit:         { fn: apiUploadInit_ },
  uploadChunk:        { fn: apiUploadChunk_ },
  uploadFinish:       { fn: apiUploadFinish_ },
  issues:             { fn: apiIssues_ },
  issueGet:           { fn: apiIssueGet_ },
  issueCreate:        { fn: apiIssueCreate_ },
  issueUpdate:        { fn: apiIssueUpdate_ },
  issueComment:       { fn: apiIssueComment_ },
  issueEscalate:      { fn: apiIssueEscalate_ },
  issueClose:         { fn: apiIssueClose_ },
  issueFollow:        { fn: apiIssueFollow_ },
  issueDelete:        { fn: apiIssueDelete_ },
  issueEdit:          { fn: apiIssueEdit_ },
  issuePo:            { fn: apiIssuePo_ },
  issuePoDone:        { fn: apiIssuePoDone_ },
  users:              { fn: apiUsers_ },
  adminUsers:         { fn: apiAdminUsers_ },
  adminResetPassword: { fn: apiAdminResetPassword_ }
};

function doGet() {
  return json_({ ok: true, app: 'SOS API', time: new Date().toISOString() });
}

function doPost(e) {
  var req = {};
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (x) {
    return json_({ ok: false, error: 'Dữ liệu gửi lên không hợp lệ' });
  }
  return json_(handle_(req));
}

function handle_(req) {
  try {
    var route = ROUTES[String(req.action || '')];
    if (!route) throw uerr_('Không rõ thao tác: ' + req.action);
    var ctx = { req: req };
    if (!route.pub) ctx.user = auth_(req.token, route.mustOk);
    return { ok: true, data: route.fn(ctx, req) };
  } catch (err) {
    if (!err || !err.userMsg) {
      try { log_('system', 'ERROR ' + req.action, String((err && err.stack) || err)); } catch (x) {}
    }
    return { ok: false, error: (err && err.userMsg) || ('Lỗi hệ thống: ' + ((err && err.message) || err)), code: (err && err.code) || '' };
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function uerr_(msg, code) {
  var e = new Error(msg);
  e.userMsg = msg;
  e.code = code || '';
  return e;
}

/* ============================== HELPERS ============================== */

function ids_() {
  if (typeof SOS_IDS === 'undefined') throw new Error('Thiếu Config.gs (SOS_IDS)');
  return SOS_IDS;
}
var SS_CACHE_ = {};
function book_(key) {
  if (!SS_CACHE_[key]) SS_CACHE_[key] = SpreadsheetApp.openById(ids_()[key]);
  return SS_CACHE_[key];
}
function sheet_(key, name) {
  var sh = book_(key).getSheetByName(name);
  if (!sh) throw new Error('Không tìm thấy sheet ' + name);
  return sh;
}
function headerMap_(row) {
  var m = {};
  for (var i = 0; i < row.length; i++) {
    var k = String(row[i] || '').trim();
    if (k && m[k] === undefined) m[k] = i;
  }
  return m;
}
function col_(H, name, required) {
  if (H[name] === undefined) {
    if (required === false) return -1;
    throw new Error('Thiếu cột "' + name + '"');
  }
  return H[name];
}
function norm_(s) {
  return String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
}
function cleanPerson_(s) {
  // "Nguyễn Văn Hào_BD,DN" -> "Nguyễn Văn Hào"
  return String(s || '').split('_')[0].trim();
}
function eqName_(a, b) {
  return !!a && !!b && norm_(cleanPerson_(a)) === norm_(cleanPerson_(b));
}
function str_(v) {
  return v === null || v === undefined ? '' : String(v).trim();
}
function nums_(s) {
  return String(s || '').split(/[^0-9]+/).filter(function (x) { return x !== ''; }).map(Number);
}
function fmt_(d, p) {
  return d ? Utilities.formatDate(d, TZ, p || 'dd/MM/yyyy HH:mm') : '';
}
function iso_(d) {
  return d instanceof Date && !isNaN(d) ? d.toISOString() : '';
}
function addDays_(d, n) {
  return new Date(d.getTime() + n * 86400000);
}
function parseDate_(v) {
  if (!v) return null;
  if (v instanceof Date) return isNaN(v) ? null : v;
  var d = new Date(v);
  return isNaN(d) ? null : d;
}
var LOCK_HELD_ = false;
function withLock_(fn) {
  if (LOCK_HELD_) return fn();                             // đã giữ khoá trong lượt chạy này
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  LOCK_HELD_ = true;
  try { return fn(); } finally { LOCK_HELD_ = false; lock.releaseLock(); }
}
function todayInfo_(now) {
  now = now || new Date();
  var u = Number(Utilities.formatDate(now, TZ, 'u'));      // 1=Thứ 2 ... 7=CN
  var weekday = u === 7 ? 1 : u + 1;                       // CN=1, T2=2 ... T7=7
  var day = Number(Utilities.formatDate(now, TZ, 'd'));
  var firstMon0 = (u - 1 - ((day - 1) % 7) + 7) % 7;       // thứ của ngày 1 (T2=0)
  var week = Math.floor((day - 1 + firstMon0) / 7) + 1;   // tuần lịch, bắt đầu thứ 2
  return { weekday: weekday, week: week, date: Utilities.formatDate(now, TZ, 'yyyy-MM-dd'), now: now.toISOString() };
}
function driveIdFrom_(s) {
  var m = String(s || '').match(/(?:\/d\/|[?&]id=|file\/d\/)([\w-]{20,})/);
  return m ? m[1] : '';
}
function idsFromCell_(s) {
  return String(s || '').split(/[\n,; ]+/).map(driveIdFrom_).filter(function (x) { return x; });
}
function fileLink_(id) {
  return 'https://drive.google.com/file/d/' + id + '/view';
}
function imageFormula_(id) {
  return '=IMAGE("https://lh3.googleusercontent.com/d/' + id + '=w300")';
}
function log_(who, action, detail) {
  try {
    sheet_('STORE_MASTER', SH.APP_LOG).appendRow([new Date(), who, action, String(detail || '').slice(0, 1000)]);
  } catch (e) {}
}

/* ---------- cache (gzip + chia khúc để vượt giới hạn 100KB/khoá) ---------- */

function cacheGet_(key) {
  try {
    var c = CacheService.getScriptCache();
    var n = c.get(key + ':n');
    if (!n) return null;
    var keys = [];
    for (var i = 0; i < Number(n); i++) keys.push(key + ':' + i);
    var parts = c.getAll(keys), s = '';
    for (i = 0; i < keys.length; i++) {
      if (parts[keys[i]] == null) return null;
      s += parts[keys[i]];
    }
    var blob = Utilities.newBlob(Utilities.base64Decode(s), 'application/x-gzip', 'c.gz');
    return JSON.parse(Utilities.ungzip(blob).getDataAsString('UTF-8'));
  } catch (e) {
    return null;
  }
}
function cachePut_(key, obj, ttl) {
  try {
    var gz = Utilities.gzip(Utilities.newBlob(JSON.stringify(obj), 'application/json', 'c.json'));
    var s = Utilities.base64Encode(gz.getBytes());
    var size = 90000, n = Math.ceil(s.length / size), m = {};
    for (var i = 0; i < n; i++) m[key + ':' + i] = s.substr(i * size, size);
    m[key + ':n'] = String(n);
    CacheService.getScriptCache().putAll(m, ttl || CACHE_TTL);
  } catch (e) {}
}
var MEMO_ = {};
function cacheDel_(keys) {
  keys.forEach(function (k) { delete MEMO_[k]; });
  try { CacheService.getScriptCache().removeAll(keys.map(function (k) { return k + ':n'; })); } catch (e) {}
}
function cached_(key, builder, ttl) {
  if (MEMO_[key]) return MEMO_[key];
  var v = cacheGet_(key);
  if (!v) {
    v = builder();
    cachePut_(key, v, ttl);
  }
  MEMO_[key] = v;
  return v;
}

/* ============================== AUTH ============================== */

function secret_() {
  var p = PropertiesService.getScriptProperties();
  var s = p.getProperty('TOKEN_SECRET');
  if (!s) {
    s = Utilities.getUuid() + Utilities.getUuid();
    p.setProperty('TOKEN_SECRET', s);
  }
  return s;
}
function hex_(bytes) {
  return bytes.map(function (b) { var v = (b < 0 ? b + 256 : b).toString(16); return v.length === 1 ? '0' + v : v; }).join('');
}
function hashPw_(pw, salt) {
  var h = salt + ':' + pw;
  for (var i = 0; i < HASH_ROUNDS; i++) {
    h = hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + ':' + salt, Utilities.Charset.UTF_8));
  }
  return h;
}
function sign_(payload) {
  var body = Utilities.base64EncodeWebSafe(JSON.stringify(payload), Utilities.Charset.UTF_8).replace(/=+$/, '');
  var sig = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(body, secret_())).replace(/=+$/, '');
  return body + '.' + sig;
}
function verify_(token) {
  var parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  var sig = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(parts[0], secret_())).replace(/=+$/, '');
  if (sig !== parts[1]) return null;
  try {
    var pad = parts[0] + '==='.slice((parts[0].length + 3) % 4);
    return JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(pad)).getDataAsString('UTF-8'));
  } catch (e) {
    return null;
  }
}

function readUsers_() {
  var sh = sheet_('USERS', SH.USERS);
  var v = sh.getDataRange().getValues();
  var H = headerMap_(v[0]);
  var pwCol = H['MẬT KHẨU TẠM'] !== undefined ? H['MẬT KHẨU TẠM'] : 2;
  var list = [];
  for (var i = 1; i < v.length; i++) {
    var r = v[i];
    var un = str_(r[H['USER_NAME']]);
    if (!un) continue;
    var role = str_(r[H['role']]).toLowerCase();
    var act = r[H['ACTIVE']];
    var must = r[H['MUST_CHANGE']];
    list.push({
      row: i + 1,
      username: un,
      role: role,
      group: ROLE_GROUP[role] || 'none',
      name: str_(r[H['HO_TEN']]) || un,
      active: !(act === false || String(act).toUpperCase() === 'FALSE'),
      mustChange: must === true || String(must).toUpperCase() === 'TRUE',
      hash: str_(r[H['PASS_HASH']]),
      salt: str_(r[H['SALT']]),
      pv: Number(r[H['PV']] || 0),
      temp: str_(r[pwCol]),
      avatar: H['AVATAR'] === undefined ? '' : str_(r[H['AVATAR']]),
      lastLogin: r[H['LAST_LOGIN']] instanceof Date ? fmt_(r[H['LAST_LOGIN']]) : str_(r[H['LAST_LOGIN']])
    });
  }
  return { sheet: sh, H: H, pwCol: pwCol, list: list };
}
function usersCached_() {
  return cached_('users', function () {
    return readUsers_().list.map(function (u) {
      return { username: u.username, role: u.role, group: u.group, name: u.name, active: u.active, mustChange: u.mustChange, pv: u.pv, avatar: u.avatar };
    });
  }, 120);
}
function findUser_(list, username) {
  var k = norm_(username);
  for (var i = 0; i < list.length; i++) if (norm_(list[i].username) === k && list[i].active) return list[i];
  return null;
}
function userByName_(list, name, role) {
  for (var i = 0; i < list.length; i++) {
    var u = list[i];
    if (u.active && eqName_(u.name, name) && (!role || u.role === role)) return u;
  }
  return null;
}
// Sales Rep không được tạo vấn đề; các vai trò khác tạo được trên cửa hàng mình thấy
function canCreateIssue_(u) {
  return u.group !== 'sr' && u.group !== 'none';
}
function publicUser_(u) {
  return {
    username: u.username, name: u.name, role: u.role, roleLabel: ROLE_LABEL[u.role] || u.role, group: u.group,
    mustChange: !!u.mustChange, avatar: u.avatar || '',
    can: {
      editAllStores: u.group === 'full',
      editOwnStores: u.group === 'full' || u.group === 'ss' || u.group === 'sr',
      export: u.group !== 'sr',
      admin: u.role === 'admin',
      editAllIssues: u.group === 'full',
      createIssue: canCreateIssue_(u)
    }
  };
}

function auth_(token, mustOk) {
  var p = verify_(token);
  if (!p || !p.u) throw uerr_('Phiên đăng nhập không hợp lệ, vui lòng đăng nhập lại', 'AUTH');
  if (p.exp < Date.now()) throw uerr_('Phiên đăng nhập đã hết hạn', 'AUTH');
  var u = findUser_(usersCached_(), p.u);
  if (!u || Number(u.pv) !== Number(p.pv)) throw uerr_('Tài khoản đã thay đổi, vui lòng đăng nhập lại', 'AUTH');
  if (u.mustChange && !mustOk) throw uerr_('Bạn cần đổi mật khẩu trước khi dùng', 'MUST_CHANGE');
  return u;
}

function setUserCells_(U, row, values) {
  Object.keys(values).forEach(function (k) {
    var c = k === '__temp' ? U.pwCol : U.H[k];
    if (c === undefined) return;
    U.sheet.getRange(row, c + 1).setValue(values[k]);
  });
  cacheDel_(['users']);
}

function apiLogin_(ctx, req) {
  var username = str_(req.username), pw = String(req.password || '');
  if (!username || !pw) throw uerr_('Nhập tên đăng nhập và mật khẩu');
  var cache = CacheService.getScriptCache();
  var failKey = 'fail:' + norm_(username);
  var fails = Number(cache.get(failKey) || 0);
  if (fails >= 6) throw uerr_('Đăng nhập sai quá nhiều lần. Thử lại sau 10 phút.');

  return withLock_(function () {
    var U = readUsers_();
    var u = findUser_(U.list, username);
    var ok = false;
    if (u) {
      if (u.temp && pw === u.temp) {
        // mật khẩu tạm (admin đặt) -> mã hoá, bắt đổi
        var salt = Utilities.getUuid();
        u.pv = u.pv + 1;
        u.mustChange = true;
        setUserCells_(U, u.row, { PASS_HASH: hashPw_(pw, salt), SALT: salt, __temp: '', MUST_CHANGE: true, PV: u.pv });
        ok = true;
      } else if (u.hash && u.salt && hashPw_(pw, u.salt) === u.hash) {
        ok = true;
      }
    }
    if (!ok) {
      cache.put(failKey, String(fails + 1), 600);
      throw uerr_('Sai tên đăng nhập hoặc mật khẩu');
    }
    cache.remove(failKey);
    setUserCells_(U, u.row, { LAST_LOGIN: new Date() });
    log_(u.username, 'login', '');
    return { token: sign_({ u: u.username, pv: u.pv, exp: Date.now() + TOKEN_DAYS * 86400000 }), user: publicUser_(u) };
  });
}

function apiChangePassword_(ctx, req) {
  var oldPw = String(req.oldPassword || ''), newPw = String(req.newPassword || '');
  if (newPw.length < 6) throw uerr_('Mật khẩu mới tối thiểu 6 ký tự');
  if (newPw === oldPw) throw uerr_('Mật khẩu mới phải khác mật khẩu cũ');
  return withLock_(function () {
    var U = readUsers_();
    var u = findUser_(U.list, ctx.user.username);
    if (!u || !u.hash || hashPw_(oldPw, u.salt) !== u.hash) throw uerr_('Mật khẩu hiện tại không đúng');
    var salt = Utilities.getUuid();
    u.pv = u.pv + 1;
    setUserCells_(U, u.row, { PASS_HASH: hashPw_(newPw, salt), SALT: salt, MUST_CHANGE: false, PV: u.pv, __temp: '' });
    u.mustChange = false;
    log_(u.username, 'changePassword', '');
    return { token: sign_({ u: u.username, pv: u.pv, exp: Date.now() + TOKEN_DAYS * 86400000 }), user: publicUser_(u) };
  });
}

function apiAdminUsers_(ctx) {
  if (ctx.user.role !== 'admin') throw uerr_('Chỉ admin');
  return readUsers_().list.map(function (u) {
    return { username: u.username, name: u.name, role: u.role, roleLabel: ROLE_LABEL[u.role] || u.role, active: u.active, mustChange: u.mustChange, lastLogin: u.lastLogin, hasTemp: !!u.temp };
  });
}

function apiAdminResetPassword_(ctx, req) {
  if (ctx.user.role !== 'admin') throw uerr_('Chỉ admin');
  var alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  var temp = '';
  for (var i = 0; i < 8; i++) temp += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
  return withLock_(function () {
    var U = readUsers_();
    var u = findUser_(U.list, req.username);
    if (!u) throw uerr_('Không tìm thấy user');
    setUserCells_(U, u.row, { __temp: temp, PASS_HASH: '', SALT: '', MUST_CHANGE: true, PV: u.pv + 1 });
    log_(ctx.user.username, 'resetPassword', u.username);
    return { username: u.username, tempPassword: temp };
  });
}

/* ============================== AVATAR ============================== */
function avatarMap_() {
  var m = {};
  usersCached_().forEach(function (u) { if (u.active && u.avatar) m[u.name] = u.avatar; });
  return m;
}
function avatarFolder_() {
  var id = PropertiesService.getScriptProperties().getProperty('AVATAR_FOLDER');
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) {}
  }
  var f = DriveApp.createFolder('SOS_Avatars');
  f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  PropertiesService.getScriptProperties().setProperty('AVATAR_FOLDER', f.getId());
  return f;
}
// Ảnh đại diện: app đã cắt vuông + thu nhỏ (~320px JPEG) trước khi gửi. req.remove = true để xoá ảnh.
function apiSetAvatar_(ctx, req) {
  var u = ctx.user;
  var id = '';
  if (!req.remove) {
    if (!req.data) throw uerr_('Chưa chọn ảnh');
    var bytes = Utilities.base64Decode(req.data);
    if (bytes.length > 600 * 1024) throw uerr_('Ảnh quá lớn, chọn ảnh khác');
    var mime = /^image\/(jpeg|png|webp)$/.test(req.mime) ? req.mime : 'image/jpeg';
    var f = avatarFolder_().createFile(Utilities.newBlob(bytes, mime, 'avatar_' + u.username + '_' + Utilities.formatDate(new Date(), TZ, 'yyyyMMddHHmmss') + '.jpg'));
    f.setDescription('SOS avatar | ' + u.username + ' | ' + u.name);
    id = f.getId();
  }
  return withLock_(function () {
    var U = readUsers_();
    if (U.H['AVATAR'] === undefined) {
      U.sheet.getRange(1, U.sheet.getLastColumn() + 1).setValue('AVATAR');
      U = readUsers_();
    }
    var me = findUser_(U.list, u.username);
    if (!me) throw uerr_('Không tìm thấy tài khoản');
    var old = me.avatar;
    setUserCells_(U, me.row, { AVATAR: id });
    if (old && old !== id) { try { DriveApp.getFileById(old).setTrashed(true); } catch (e) {} }
    log_(u.username, 'avatar', id ? 'đổi ảnh đại diện' : 'xoá ảnh đại diện');
    me.avatar = id;
    return publicUser_(me);
  });
}

function apiUsers_(ctx) {
  var me = ctx.user;
  return usersCached_().filter(function (u) {
    if (!u.active || u.group === 'none' || u.role === 'admin') return false;
    if (me.role === 'sr' && u.role === 'sr' && u.username !== me.username) return false; // SR không chọn SR khác
    return true;
  }).map(function (u) {
    return { username: u.username, name: u.name, role: u.role, roleLabel: ROLE_LABEL[u.role] || u.role, avatar: u.avatar || '' };
  });
}

/* ============================== STORES ============================== */

function readStores_() {
  return cached_('stores2', function () {
    var v = sheet_('STORE_MASTER', SH.STORES).getDataRange().getDisplayValues();
    var H = headerMap_(v[0]);
    var g = function (r, k) { var c = H[C[k]]; return c === undefined ? '' : str_(r[c]); };
    var out = [];
    for (var i = 1; i < v.length; i++) {
      var r = v[i];
      var code = g(r, 'code');
      if (!code) continue;
      var lat = parseFloat(g(r, 'lat').replace(',', '.'));
      var lng = parseFloat(g(r, 'lng').replace(',', '.'));
      out.push({
        code: code, name: g(r, 'name'), chain: g(r, 'chain'), tier: g(r, 'tier'), state: g(r, 'state'),
        street: g(r, 'street'), ward: g(r, 'ward'), district: g(r, 'district'), province: g(r, 'province'),
        lat: isFinite(lat) ? lat : null, lng: isFinite(lng) ? lng : null,
        kam: g(r, 'kam'), order: g(r, 'order'), ss: g(r, 'ss'), srRaw: g(r, 'owner'), sr: cleanPerson_(g(r, 'owner')), mcp: cleanPerson_(g(r, 'mcp')),
        days: nums_(g(r, 'days')), weeks: nums_(g(r, 'weeks')),
        contact: {
          name: g(r, 'ctName'), phone: g(r, 'ctPhone'), title: g(r, 'ctTitle'), note: g(r, 'ctNote'),
          status: g(r, 'ctStatus') === CONTACT_DONE ? 'done' : (g(r, 'ctStatus') === CONTACT_REFUSED ? 'refused' : 'none'), at: g(r, 'ctAt'), by: g(r, 'ctBy')
        }
      });
    }
    return out;
  });
}

function readPog_() {
  return cached_('pog', function () {
    var sh = sheet_('CAM_NANG', SH.POG);
    var rng = sh.getDataRange();
    var v = rng.getDisplayValues();
    var f = rng.getFormulas();
    var H = headerMap_(v[0]);
    var map = {};
    for (var i = 1; i < v.length; i++) {
      var code = str_(v[i][H['Mã điểm bán']]);
      if (!code) continue;
      var slots = {};
      Object.keys(POG_TYPES).forEach(function (t) {
        slots[t] = POG_TYPES[t].cols.map(function (cn) {
          var c = H[cn];
          return c === undefined ? '' : driveIdFrom_(f[i][c]);
        });
      });
      var st = str_(v[i][H['Tình trạng POG']]);
      map[code] = {
        status: st === POG_DONE ? 'done' : (st === POG_NA ? 'na' : 'todo'),
        statusText: st, note: str_(v[i][H['Ghi chú POG']]), slots: slots,
        photoCount: (str_(v[i][H['Ảnh gốc (Drive)']]).match(/\((\d+)\)/) || [0, 0])[1] * 1
      };
    }
    return map;
  });
}

function storeVisible_(u, s) {
  if (u.group === 'full' || u.group === 'viewall') return true;
  if (u.group === 'ss') return eqName_(s.ss, u.name);
  if (u.group === 'sr') return eqName_(s.sr, u.name) || eqName_(s.mcp, u.name);
  return false;
}
function canEditStore_(u, s) {
  if (u.group === 'full') return true;
  if (u.group === 'ss' || u.group === 'sr') return storeVisible_(u, s);
  return false;
}
function findStore_(code) {
  var list = readStores_();
  for (var i = 0; i < list.length; i++) if (String(list[i].code) === String(code)) return list[i];
  return null;
}
function storeFor_(u, code, forEdit) {
  var s = findStore_(code);
  if (!s || !storeVisible_(u, s)) throw uerr_('Không tìm thấy cửa hàng hoặc bạn không có quyền');
  if (forEdit && !canEditStore_(u, s)) throw uerr_('Bạn không có quyền cập nhật cửa hàng này');
  return s;
}
function decorateStore_(s, pogMap) {
  var p = pogMap[s.code];
  var o = JSON.parse(JSON.stringify(s));
  o.pog = p ? p.status : 'todo';
  o.pogNote = p ? p.note : '';
  return o;
}

function apiBootstrap_(ctx) {
  var u = ctx.user;
  migrateStatus_();
  var pogMap = readPog_();
  var stores = readStores_().filter(function (s) { return storeVisible_(u, s); }).map(function (s) {
    var o = decorateStore_(s, pogMap);
    o.canEdit = canEditStore_(u, s);
    return o;
  });
  var allIssues = loadIssues_();
  var openByStore = {};
  allIssues.forEach(function (is) { if (isOpen_(is.current)) openByStore[is.code] = (openByStore[is.code] || 0) + 1; });
  stores.forEach(function (o) { o.issues = openByStore[o.code] || 0; });
  var issues = allIssues.filter(function (is) { return issueVisible_(u, is); });
  var mine = issues.filter(function (is) { return isOpen_(is.current) && (eqName_(is.current.assignee, u.name) || eqName_(holderName_(is), u.name) || lateAlert_(u, is)); });
  return {
    user: publicUser_(u),
    today: todayInfo_(),
    stores: stores,
    issueTypes: ISSUE_TYPES, deleteReasons: DELETE_REASONS, avatars: avatarMap_(),
    contactTitles: ['Cửa hàng trưởng', 'Phó cửa hàng trưởng', 'Quản lý ngành hàng', 'Trưởng ca', 'Nhân viên', 'Khác'],
    refuseReasons: REFUSE_REASONS,
    badge: { myOpen: mine.length, myOverdue: mine.filter(function (is) { return is.overdue; }).length }
  };
}

function apiRefresh_() {
  cacheDel_(['stores2', 'pog', 'users', 'assort2', 'ctkm']);
  return { ok: true };
}

// Phân brand/subbrand theo sheet PRODUCT_MAP, thiếu thì đoán theo tên (cùng tên subbrand với sheet CTKM)
var SUB_RULES = [
  ['Bigen', 'BCT Bigen Cream Tone', /cream tone/i], ['Bigen', 'BST Bigen Silk Touch', /silk touch/i],
  ['Bigen', 'BSCC Bigen Speedy', /speedy conditioning/i], ['Bigen', 'BSH Bigen Nhật', /speedy color cream/i],
  ['Bigen', 'BHCC Bigen Xám', /speedy \d{3}/i], ['Bigen', 'BMS Bigen Men', /bigen 10\d/i],
  ['Cleo', 'Cleo Dưỡng sau tẩy lông', /sau tẩy lông/i], ['Cleo', 'Cleo Tẩy lông', /tẩy lông/i],
  ['Cleo', 'Cleo Body Scrub', /tẩy da chết/i], ['Cleo', 'Cleo Body Mist', /xịt thơm/i]
];
function classify_(name, pmap) {
  var hit = pmap && pmap[norm_(name)];
  if (hit) return hit;
  for (var i = 0; i < SUB_RULES.length; i++) if (SUB_RULES[i][2].test(name)) return [SUB_RULES[i][0], SUB_RULES[i][1]];
  if (/cleo/i.test(name)) return ['Cleo', 'Cleo khác'];
  if (/bigen/i.test(name)) return ['Bigen', 'Bigen khác'];
  return ['Khác', 'Khác'];
}
function productMap_() {
  var pmap = {};
  var ps = book_('CAM_NANG').getSheetByName('PRODUCT_MAP');
  if (ps) ps.getDataRange().getDisplayValues().slice(1).forEach(function (r) {
    if (str_(r[0])) pmap[norm_(r[0])] = [str_(r[1]) || 'Khác', str_(r[2]) || 'Khác'];
  });
  return pmap;
}
function readAssort_() {
  return cached_('assort2', function () {
    var pmap = productMap_();
    var v = sheet_('CAM_NANG', SH.ASSORT).getDataRange().getDisplayValues();
    var H = headerMap_(v[0]);
    var cCode = H['StoreCode'] !== undefined ? H['StoreCode'] : 1;
    var map = {};
    for (var i = 1; i < v.length; i++) {
      var code = str_(v[i][cCode]);
      if (!code) continue;
      var name = str_(v[i][H['ProductName']]);
      var bs = classify_(name, pmap);
      (map[code] = map[code] || []).push([str_(v[i][H['ProductId']]), name, bs[0], bs[1]]);
    }
    return map;
  }, 1800);
}

function readCtkm_() {
  return cached_('ctkm', function () {
    var sh = sheet_('CAM_NANG', SH.CTKM);
    var rng = sh.getDataRange();
    var v = rng.getValues(), d = rng.getDisplayValues();
    var H = headerMap_(d[0]);
    var chainMap = {};
    var ms = book_('CAM_NANG').getSheetByName(SH.MAP_CHUOI);
    if (ms) {
      ms.getDataRange().getDisplayValues().slice(1).forEach(function (r) {
        if (str_(r[0]) && str_(r[1])) chainMap[norm_(r[0])] = str_(r[1]);
      });
    }
    var g = function (i, k) { var c = H[k]; return c === undefined ? '' : str_(d[i][c]); };
    var out = [];
    for (var i = 1; i < d.length; i++) {
      var chain = g(i, 'Chuỗi');
      if (!chain) continue;
      var from = H['Từ ngày'] !== undefined ? parseDate_(v[i][H['Từ ngày']]) : null;
      var to = H['Đến ngày'] !== undefined ? parseDate_(v[i][H['Đến ngày']]) : null;
      out.push({
        chain: chainMap[norm_(chain)] || chain, brand: g(i, 'Brand'), sub: g(i, 'Subbrand'), sku: g(i, 'SKU / Deal'),
        barcode: g(i, 'Barcode'), deal: g(i, 'Loại deal/Post'), pct: g(i, 'CTKM (giảm %)'), price: g(i, 'Giá NTD gốc'),
        promo: g(i, 'Giá sau giảm'), offer: g(i, 'SL offer'), period: g(i, 'Thời gian áp dụng NTD'),
        scope: g(i, 'Áp dụng'), note: g(i, 'Note'),
        from: from ? Utilities.formatDate(from, TZ, 'yyyy-MM-dd') : '', to: to ? Utilities.formatDate(to, TZ, 'yyyy-MM-dd') : ''
      });
    }
    return out;
  }, 900);
}

function apiStoreDetail_(ctx, req) {
  var u = ctx.user;
  var s = storeFor_(u, req.code);
  var pogMap = readPog_();
  var p = pogMap[s.code] || { status: 'todo', statusText: '', note: '', slots: {}, photoCount: 0 };
  var today = todayInfo_().date;
  var ctkm = readCtkm_().filter(function (c) { return eqName_(c.chain, s.chain); }).map(function (c) {
    var o = JSON.parse(JSON.stringify(c));
    o.state = !c.from || !c.to ? 'unknown' : (today < c.from ? 'upcoming' : (today > c.to ? 'ended' : 'active'));
    return o;
  });
  var store = decorateStore_(s, pogMap);
  store.canEdit = canEditStore_(u, s);
  return {
    store: store,
    assortment: (readAssort_()[s.code] || []).map(function (a) { return { id: a[0], name: a[1], brand: a[2], sub: a[3] }; }),
    ctkm: ctkm,
    pog: { status: p.status, statusText: p.statusText, note: p.note, slots: p.slots, photoCount: p.photoCount }
  };
}

function apiUpdateContact_(ctx, req) {
  var u = ctx.user;
  var refused = !!req.refused;
  var name = str_(req.name), phone = str_(req.phone).replace(/[^\d+]/g, ''), title = str_(req.title), note = str_(req.note);
  if (refused) {
    var reason = str_(req.reason);
    if (!reason) throw uerr_('Chọn lý do không xin được');
    name = ''; phone = ''; title = '';
    note = 'Không xin được: ' + reason + (note ? ' — ' + note : '');
  } else {
    if (!name) throw uerr_('Nhập tên người liên hệ');
    if (!/^(\+?84|0)\d{8,10}$/.test(phone)) throw uerr_('Số điện thoại không hợp lệ');
  }
  var status = refused ? CONTACT_REFUSED : CONTACT_DONE;
  var s = storeFor_(u, req.code, true);
  return withLock_(function () {
    var sh = sheet_('STORE_MASTER', SH.STORES);
    var codes = sh.getRange(1, 1, sh.getLastRow(), 1).getDisplayValues();
    var H = headerMap_(sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0]);
    var row = -1;
    for (var i = 1; i < codes.length; i++) if (str_(codes[i][0]) === String(s.code)) { row = i + 1; break; }
    if (row < 0) throw uerr_('Không tìm thấy dòng của cửa hàng');
    var now = new Date(), when = fmt_(now);
    var set = function (k, val, text) {
      var c = H[C[k]];
      if (c === undefined) return;
      var cell = sh.getRange(row, c + 1);
      if (text) cell.setNumberFormat('@');
      cell.setValue(val);
    };
    set('ctName', name); set('ctPhone', phone, true); set('ctTitle', title); set('ctNote', note);
    set('ctStatus', status); set('ctAt', when, true); set('ctBy', u.name);
    sheet_('STORE_MASTER', SH.CONTACT_LOG).appendRow([now, s.code, s.name, u.name, name, phone ? "'" + phone : '', title, note]);
    cacheDel_(['stores2']);
    log_(u.username, 'updateContact', s.code);
    var o = decorateStore_(s, readPog_());
    o.contact = { name: name, phone: phone, title: title, note: note, status: refused ? 'refused' : 'done', at: when, by: u.name };
    o.canEdit = true;
    return { store: o };
  });
}

/* ============================== POG / UPLOAD ============================== */

function childFolder_(parent, name, prefix) {
  var it = parent.getFolders();
  while (it.hasNext()) {
    var f = it.next();
    var n = f.getName();
    if (n === name || (prefix && n.indexOf(prefix) === 0)) return f;
  }
  return parent.createFolder(name);
}
function storeFolder_(s) {
  var key = 'fold:' + s.code;
  var cache = CacheService.getScriptCache();
  var id = cache.get(key);
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) {}
  }
  var root = DriveApp.getFolderById(ids_().POG_ROOT);
  var chain = childFolder_(root, s.chain || 'Khác');
  var folder = childFolder_(chain, s.code + ' - ' + s.name, s.code + ' - ');
  cache.put(key, folder.getId(), 21600);
  return folder;
}
function issueFolder_() {
  var id = PropertiesService.getScriptProperties().getProperty('ISSUE_FOLDER');
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) {}
  }
  var f = DriveApp.createFolder('SOS_Issue_Photos');
  f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  PropertiesService.getScriptProperties().setProperty('ISSUE_FOLDER', f.getId());
  return f;
}
function extOf_(mime, name) {
  var m = String(name || '').match(/\.([a-z0-9]{2,5})$/i);
  if (m) return m[1].toLowerCase();
  var map = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/heic': 'heic', 'image/heif': 'heif', 'image/webp': 'webp' };
  return map[String(mime || '').toLowerCase()] || 'jpg';
}
function pogFileMeta_(u, s, type, mime, origName) {
  var T = POG_TYPES[type];
  if (!T || T.readonly) throw uerr_('Loại ảnh POG không hợp lệ');
  var now = new Date();
  var name = s.code + '_' + T.file + '_' + Utilities.formatDate(now, TZ, 'yyyyMMddHHmm') + '_' + Utilities.getUuid().slice(0, 8) + '.' + extOf_(mime, origName);
  var desc = [s.code, s.name, T.label, u.name, Utilities.formatDate(now, TZ, 'yyyy-MM-dd HH:mm:ss'), 'photo_id=' + Utilities.getUuid()].join(' | ');
  return { name: name, desc: desc };
}
function issueFileMeta_(u, mime, origName, tag) {
  var now = new Date();
  return {
    name: (tag || 'issue') + '_' + Utilities.formatDate(now, TZ, 'yyyyMMddHHmmss') + '_' + Utilities.getUuid().slice(0, 6) + '.' + extOf_(mime, origName),
    desc: 'SOS issue photo | ' + u.name + ' | ' + Utilities.formatDate(now, TZ, 'yyyy-MM-dd HH:mm:ss')
  };
}
function uploadTarget_(u, req) {
  if (req.purpose === 'pog') {
    var s = storeFor_(u, req.code, true);
    var meta = pogFileMeta_(u, s, req.type, req.mime, req.name);
    return { store: s, folder: storeFolder_(s), name: meta.name, desc: meta.desc };
  }
  var m = issueFileMeta_(u, req.mime, req.name, req.tag);
  return { folder: issueFolder_(), name: m.name, desc: m.desc };
}

// Ảnh <= ~15MB: gửi 1 lần
function apiUploadFile_(ctx, req) {
  var u = ctx.user;
  if (!req.data) throw uerr_('Không có dữ liệu ảnh');
  var t = uploadTarget_(u, req);
  var blob = Utilities.newBlob(Utilities.base64Decode(req.data), req.mime || 'image/jpeg', t.name);
  var file = t.folder.createFile(blob);
  file.setDescription(t.desc);
  return afterUpload_(u, req, t, file.getId());
}

// Ảnh lớn: upload resumable lên Drive, từng khúc 8MB
function apiUploadInit_(ctx, req) {
  var u = ctx.user;
  var size = Number(req.size || 0);
  if (!size) throw uerr_('Thiếu dung lượng file');
  var t = uploadTarget_(u, req);
  var res = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id', {
    method: 'post',
    contentType: 'application/json; charset=UTF-8',
    headers: {
      Authorization: 'Bearer ' + ScriptApp.getOAuthToken(),
      'X-Upload-Content-Type': req.mime || 'image/jpeg',
      'X-Upload-Content-Length': String(size)
    },
    payload: JSON.stringify({ name: t.name, parents: [t.folder.getId()], description: t.desc }),
    muteHttpExceptions: true
  });
  if (res.getResponseCode() >= 300) throw new Error('Drive init ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200));
  var hdr = res.getAllHeaders();
  var loc = hdr.Location || hdr.location;
  var uploadId = Utilities.getUuid();
  CacheService.getScriptCache().put('up:' + uploadId, JSON.stringify({
    session: loc, size: size, user: u.username, req: { purpose: req.purpose, code: req.code, type: req.type, name: req.name, mime: req.mime, tag: req.tag },
    storeCode: t.store ? t.store.code : '', fileId: ''
  }), 21600);
  return { uploadId: uploadId, chunkBytes: CHUNK_BYTES };
}

function apiUploadChunk_(ctx, req) {
  var cache = CacheService.getScriptCache();
  var raw = cache.get('up:' + req.uploadId);
  if (!raw) throw uerr_('Phiên upload đã hết hạn, chụp/chọn lại ảnh');
  var up = JSON.parse(raw);
  if (up.user !== ctx.user.username) throw uerr_('Phiên upload không hợp lệ');
  var bytes = Utilities.base64Decode(req.data);
  var start = Number(req.offset || 0), end = start + bytes.length - 1;
  var res = UrlFetchApp.fetch(up.session, {
    method: 'put',
    contentType: up.req.mime || 'image/jpeg',
    headers: { 'Content-Range': 'bytes ' + start + '-' + end + '/' + up.size },
    payload: bytes,
    muteHttpExceptions: true
  });
  var code = res.getResponseCode();
  if (code === 308) return { done: false, next: end + 1 };
  if (code === 200 || code === 201) {
    up.fileId = JSON.parse(res.getContentText()).id;
    cache.put('up:' + req.uploadId, JSON.stringify(up), 21600);
    return { done: true };
  }
  throw new Error('Drive chunk ' + code + ': ' + res.getContentText().slice(0, 200));
}

function apiUploadFinish_(ctx, req) {
  var u = ctx.user;
  var raw = CacheService.getScriptCache().get('up:' + req.uploadId);
  if (!raw) throw uerr_('Phiên upload đã hết hạn');
  var up = JSON.parse(raw);
  if (!up.fileId) throw uerr_('Ảnh chưa upload xong');
  var r = up.req;
  r.note = req.note;
  var t = r.purpose === 'pog' ? { store: storeFor_(u, up.storeCode, true) } : {};
  if (t.store) t.folder = storeFolder_(t.store);
  return afterUpload_(u, r, t, up.fileId);
}

function afterUpload_(u, req, t, fileId) {
  if (req.purpose !== 'pog') return { fileId: fileId };
  var pog = withLock_(function () { return writePogSlot_(u, t.store, req.type, fileId, t.folder, req.note); });
  log_(u.username, 'uploadPog', t.store.code + ' ' + req.type + ' ' + fileId);
  return { fileId: fileId, pog: pog };
}

function writePogSlot_(u, s, type, fileId, folder, note) {
  var sh = sheet_('CAM_NANG', SH.POG);
  var lastCol = sh.getLastColumn();
  var H = headerMap_(sh.getRange(1, 1, 1, lastCol).getDisplayValues()[0]);
  var codes = sh.getRange(1, H['Mã điểm bán'] + 1, Math.max(sh.getLastRow(), 1), 1).getDisplayValues();
  var row = -1;
  for (var i = 1; i < codes.length; i++) if (str_(codes[i][0]) === String(s.code)) { row = i + 1; break; }
  if (row < 0) {
    var nr = [];
    for (var c = 0; c < lastCol; c++) nr.push('');
    nr[H['Mã điểm bán']] = s.code;
    if (H['Tên điểm bán'] !== undefined) nr[H['Tên điểm bán']] = s.name;
    if (H['Chuỗi'] !== undefined) nr[H['Chuỗi']] = s.chain;
    if (H['SS'] !== undefined) nr[H['SS']] = s.ss;
    if (H['SR/PG'] !== undefined) nr[H['SR/PG']] = s.srRaw;
    sh.appendRow(nr);
    row = sh.getLastRow();
    sh.setRowHeight(row, 100);
  }
  var T = POG_TYPES[type];
  var c1 = H[T.cols[0]] + 1, c2 = H[T.cols[1]] + 1;
  var oldFirst = driveIdFrom_(sh.getRange(row, c1).getFormula());
  sh.getRange(row, c1).setFormula(imageFormula_(fileId));
  if (oldFirst && oldFirst !== fileId) sh.getRange(row, c2).setFormula(imageFormula_(oldFirst));
  if (H['Tình trạng POG'] !== undefined) sh.getRange(row, H['Tình trạng POG'] + 1).setValue(POG_DONE);
  if (note && H['Ghi chú POG'] !== undefined) sh.getRange(row, H['Ghi chú POG'] + 1).setValue(note);
  if (H['Ảnh gốc (Drive)'] !== undefined && folder) {
    var n = 0, it = folder.getFiles();
    while (it.hasNext()) { it.next(); n++; }
    sh.getRange(row, H['Ảnh gốc (Drive)'] + 1).setRichTextValue(
      SpreadsheetApp.newRichTextValue().setText('Xem ảnh gốc (' + n + ')').setLinkUrl(folder.getUrl()).build());
  }
  // đồng bộ trạng thái POG sang Store list
  var ss = sheet_('STORE_MASTER', SH.STORES);
  var sH = headerMap_(ss.getRange(1, 1, 1, ss.getLastColumn()).getDisplayValues()[0]);
  if (sH[C.pog] !== undefined) {
    var sc = ss.getRange(1, 1, ss.getLastRow(), 1).getDisplayValues();
    for (var j = 1; j < sc.length; j++) {
      if (str_(sc[j][0]) === String(s.code)) { ss.getRange(j + 1, sH[C.pog] + 1).setValue(POG_DONE); break; }
    }
  }
  cacheDel_(['pog', 'stores2']);
  var p = readPog_()[s.code];
  return { status: p ? p.status : 'done', note: p ? p.note : '', slots: p ? p.slots : {}, photoCount: p ? p.photoCount : 0 };
}

function apiPogHistory_(ctx, req) {
  var s = storeFor_(ctx.user, req.code);
  var folder = storeFolder_(s);
  var it = folder.getFiles(), out = [];
  while (it.hasNext()) {
    var f = it.next();
    var m = f.getName().match(/^[^_]+_([A-Za-z-]+)_(\d{12})_/);
    var desc = String(f.getDescription() || '').split('|').map(function (x) { return x.trim(); });
    var type = m ? (FILE_TO_TYPE[m[1]] || 'other') : 'other';
    var at = m ? m[2].replace(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})$/, '$1-$2-$3 $4:$5') : fmt_(f.getDateCreated(), 'yyyy-MM-dd HH:mm');
    out.push({ id: f.getId(), type: type, label: (POG_TYPES[type] || {}).label || 'Ảnh', at: at, by: desc[3] || '' });
  }
  out.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
  return { files: out, folderUrl: folder.getUrl() };
}

/* ============================== ISSUES ============================== */

function issueSheet_() {
  var sh = sheet_('STORE_MASTER', SH.ISSUES);
  var lastCol = sh.getLastColumn();
  var H = headerMap_(sh.getRange(1, 1, 1, lastCol).getDisplayValues()[0]);
  return { sh: sh, H: H, width: lastCol };
}

function rowToLevel_(r, H, rowNo) {
  var g = function (k) { var c = H[IC[k]]; return c === undefined ? '' : r[c]; };
  return {
    row: rowNo, id: str_(g('id')), created: parseDate_(g('created')), type: str_(g('type')), title: str_(g('title')),
    code: str_(g('code')), store: str_(g('store')), sku: str_(g('sku')), skuName: str_(g('skuName')), detail: str_(g('detail')),
    assignee: str_(g('assignee')), followers: str_(g('followers')).split(/\s*[,\n]\s*/).filter(function (x) { return x; }),
    photos: idsFromCell_(g('photos')), deadline: endOfDay_(g('deadline')), escalated: str_(g('escalated')),
    status: str_(g('status')) === ST.CLOSED ? ST.CLOSED : ST.OPEN, closedAt: parseDate_(g('closedAt')), evidence: idsFromCell_(g('evidence')),
    level: Number(g('level')) || 1, chain: str_(g('chain')), ss: str_(g('ss')), sr: str_(g('sr')), creator: str_(g('creator')),
    escBy: str_(g('escBy')), escReason: str_(g('escReason')), note: str_(g('note')), updatedAt: parseDate_(g('updatedAt')),
    escTo: str_(g('escTo')),
    po: str_(g('po')), poFiles: poFromCell_(g('poFiles')), poAt: parseDate_(g('poAt')), poBy: str_(g('poBy')), poNote: str_(g('poNote')),
    poDone: str_(g('poDone')), poDoneAt: parseDate_(g('poDoneAt')), poDoneBy: str_(g('poDoneBy'))
  };
}
// File PO: mỗi dòng "tên file: link Drive"
function poToCell_(files) {
  return (files || []).map(function (f) { return (f.name ? f.name + ': ' : '') + fileLink_(f.id); }).join('\n');
}
function poFromCell_(v) {
  return String(v || '').split('\n').map(function (line) {
    var id = driveIdFrom_(line);
    if (!id) return null;
    var m = line.match(/^(.*?):\s*https?:/);
    return { id: id, name: m ? m[1].trim() : '' };
  }).filter(function (x) { return x; });
}
// thời hạn chỉ tính theo ngày: luôn là cuối ngày (23:59) theo giờ VN
function endOfDay_(v) {
  if (!v) return null;
  var m = typeof v === 'string' && v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  var d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : parseDate_(v);
  if (!d) return null;
  var ymd = Utilities.formatDate(d, TZ, 'yyyy-MM-dd').split('-');
  var out = new Date(Number(ymd[0]), Number(ymd[1]) - 1, Number(ymd[2]), 23, 59, 0);
  // Date() theo múi giờ của project; đảm bảo khớp giờ VN
  var shift = Number(Utilities.formatDate(out, TZ, 'H')) - 23;
  if (shift) out = new Date(out.getTime() - shift * 3600000);
  return out;
}
function levelToRow_(L, H, width) {
  var r = [];
  for (var i = 0; i < width; i++) r.push('');
  var put = function (k, v) { var c = H[IC[k]]; if (c !== undefined) r[c] = v === null || v === undefined ? '' : v; };
  put('id', L.id); put('created', L.created); put('type', L.type); put('title', L.title); put('code', L.code);
  put('store', L.store); put('sku', L.sku); put('skuName', L.skuName); put('detail', L.detail); put('assignee', L.assignee);
  put('followers', (L.followers || []).join(', ')); put('photos', (L.photos || []).map(fileLink_).join('\n'));
  put('deadline', L.deadline); put('escalated', L.escalated); put('status', L.status); put('closedAt', L.closedAt);
  put('evidence', (L.evidence || []).map(fileLink_).join('\n')); put('level', L.level); put('chain', L.chain);
  put('ss', L.ss); put('sr', L.sr); put('creator', L.creator); put('escBy', L.escBy); put('escReason', L.escReason);
  put('note', L.note); put('updatedAt', L.updatedAt); put('escTo', L.escTo);
  put('po', L.po); put('poFiles', poToCell_(L.poFiles)); put('poAt', L.poAt); put('poBy', L.poBy); put('poNote', L.poNote);
  put('poDone', L.poDone); put('poDoneAt', L.poDoneAt); put('poDoneBy', L.poDoneBy);
  return r;
}
function isOpen_(L) {
  return !!L && L.status !== ST.CLOSED;
}
// Người đang giữ vấn đề ở cấp hiện tại: cấp 1 là người phụ trách, cấp >1 là người được chuyển cấp đến
function holderName_(is) {
  var cur = is.current;
  return cur.level > 1 && cur.escTo ? cur.escTo : cur.assignee;
}
// SS đang quản lý cửa hàng của case (theo Store list hiện tại, hoặc SS ghi trên case)
function isStoreSs_(u, is) {
  if (u.role !== 'ss') return false;
  var s = storeIndex_()[String(is.code)];
  return eqName_(is.ss, u.name) || (!!s && eqName_(s.ss, u.name));
}
// Đóng case: SS quản lý cửa hàng, KAM, SO/Trade
function canClose_(u, is) {
  if (!isOpen_(is.current)) return false;
  return u.role === 'kam' || u.role === 'so_trade' || isStoreSs_(u, is);
}
// Trễ hạn: còn mở và quá hạn. Case hụt hàng đã giao xong PO chỉ còn chờ ảnh nên không tính trễ nữa
function isLate_(L, now) {
  if (!isOpen_(L) || !L.deadline) return false;
  if (L.type === OOS_TYPE && L.poDone && L.poDone !== PO_PART) return false;   // giao một phần vẫn tính hạn
  return L.deadline.getTime() < now;
}
function caseStatus_(L) {
  if (!isOpen_(L)) return ST.CLOSED;
  if (L.type !== OOS_TYPE || !L.po) return ST.OPEN;
  return !L.poDone ? ST.SHIPPING : (L.poDone === PO_PART ? ST.PARTIAL : ST.DELIVERED);
}
// Hụt hàng quá hạn giao PO: báo cho SS của cửa hàng, KAM của chuỗi và SO/Trade
function lateAlert_(u, is) {
  if (is.type !== OOS_TYPE || !is.overdue) return false;
  if (u.role === 'so_trade' || isStoreSs_(u, is)) return true;
  if (u.role !== 'kam') return false;
  var s = storeIndex_()[String(is.code)];
  return !s || !s.kam || eqName_(s.kam, u.name);
}
function groupIssues_(levels) {
  var by = {}, order = [];
  levels.forEach(function (L) {
    if (!L.id) return;
    if (!by[L.id]) { by[L.id] = []; order.push(L.id); }
    by[L.id].push(L);
  });
  var now = Date.now();
  return order.map(function (id) {
    var lv = by[id].sort(function (a, b) { return a.level - b.level; });
    var cur = lv[lv.length - 1];
    var first = lv[0];
    return {
      id: id, levels: lv, current: cur, created: first.created, type: first.type, title: first.title, code: first.code,
      store: first.store, chain: first.chain, ss: first.ss, sr: first.sr, creator: first.creator,
      overdue: isLate_(cur, now)
    };
  });
}
function sortLevels_(levels) {
  // thời gian của nhóm = thời gian tạo cấp 1 (nếu thiếu thì lấy dòng sớm nhất)
  var groupTime = {}, hasL1 = {};
  levels.forEach(function (L) {
    var t = L.created ? L.created.getTime() : 0;
    if (L.level === 1) { groupTime[L.id] = t; hasL1[L.id] = true; }
    else if (!hasL1[L.id] && (groupTime[L.id] === undefined || t < groupTime[L.id])) groupTime[L.id] = t;
  });
  return levels.slice().sort(function (a, b) {
    var ga = groupTime[a.id] || 0, gb = groupTime[b.id] || 0;
    if (ga !== gb) return gb - ga;                 // nhóm mới nhất lên trên
    if (a.id !== b.id) return a.id < b.id ? 1 : -1;
    return a.level - b.level;                      // cấp 1 ở trên
  });
}
/*
 * Lưu trữ: sheet ẩn Issue_Levels giữ mỗi cấp 1 dòng (dữ liệu gốc).
 * Issue tracker là báo cáo: mỗi vấn đề 1 dòng, ghi lại toàn bộ mỗi khi có thay đổi.
 * Lần đầu chạy: chép nguyên Issue tracker cũ (nhiều dòng/vấn đề) sang Issue_Levels rồi viết lại báo cáo.
 */
var HISTORY_COL = 'Lịch sử chuyển cấp';
var COMMENT_COL = 'Bình luận';
var LATE_COL = 'Trễ hạn?';
function levelsSheet_() {
  if (MEMO_.levelsSheet) return MEMO_.levelsSheet;
  var book = book_('STORE_MASTER');
  var sh = book.getSheetByName(SH.ISSUE_LEVELS);
  if (!sh) {
    withLock_(function () {
      sh = book.getSheetByName(SH.ISSUE_LEVELS);
      if (sh) return;
      var src = issueSheet_();
      var head = src.sh.getRange(1, 1, 1, src.width).getDisplayValues()[0];
      var keep = head.map(function (h, i) { return h === HISTORY_COL ? -1 : i; }).filter(function (i) { return i >= 0; });
      var last = src.sh.getLastRow();
      var body = last >= 2 ? src.sh.getRange(2, 1, last - 1, src.width).getValues() : [];
      sh = book.insertSheet(SH.ISSUE_LEVELS);
      var rows = [keep.map(function (i) { return head[i]; })].concat(body.map(function (r) { return keep.map(function (i) { return r[i]; }); }));
      sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
      sh.setFrozenRows(1);
      var H = headerMap_(rows[0]);
      [IC.created, IC.deadline, IC.closedAt, IC.updatedAt].forEach(function (h) {
        if (H[h] !== undefined) sh.getRange(2, H[h] + 1, Math.max(sh.getMaxRows() - 1, 1), 1).setNumberFormat('dd/MM/yyyy HH:mm');
      });
      try { sh.hideSheet(); } catch (e) {}
      var lv = [];
      for (var i = 1; i < rows.length; i++) { var L = rowToLevel_(rows[i], H, i + 1); if (L.id) lv.push(L); }
      writeTrackerReport_(sortLevels_(lv));
    });
  }
  ensureCols_(sh, PO_COLS.map(function (k) { return IC[k]; }));
  var w = sh.getLastColumn();
  MEMO_.levelsSheet = { sh: sh, H: headerMap_(sh.getRange(1, 1, 1, w).getDisplayValues()[0]), width: w };
  return MEMO_.levelsSheet;
}
// Issue tracker: 1 dòng / vấn đề — thông tin gốc ở cấp 1, tình trạng theo cấp hiện tại
// Bình luận của từng vấn đề (cũ trên, mới dưới), lấy từ Issue_Log
function commentsByIssue_() {
  var sh = sheet_('STORE_MASTER', SH.ISSUE_LOG), last = sh.getLastRow(), out = {};
  if (last < 2) return out;
  sh.getRange(2, 1, last - 1, 6).getValues().forEach(function (r) {
    if (r[4] !== 'Bình luận' || !r[1]) return;
    var id = String(r[1]);
    (out[id] = out[id] || []).push((r[0] instanceof Date ? fmt_(r[0], 'dd/MM HH:mm') : String(r[0])) + ' · ' + r[3] + ': ' + r[5]);
  });
  return out;
}
var BRAND_COL = 'Brand';
function writeTrackerReport_(sorted) {
  var t = issueSheet_();
  if (t.H[IC.poAt] !== undefined) { t.sh.deleteColumn(t.H[IC.poAt] + 1); t = issueSheet_(); }
  PO_COLS.filter(function (k) { return k !== 'poAt'; }).map(function (k) { return IC[k]; }).concat([HISTORY_COL, COMMENT_COL, LATE_COL]).forEach(function (col) {
    if (t.H[col] === undefined) {
      t.sh.getRange(1, t.width + 1).setValue(col);
      t = issueSheet_();
    }
  });
  if (t.H[BRAND_COL] === undefined) {
    var after = t.H[IC.store] !== undefined ? t.H[IC.store] + 1 : t.width;
    t.sh.insertColumnAfter(after);
    t.sh.getRange(1, after + 1).setValue(BRAND_COL);
    t = issueSheet_();
  }
  var pmap = productMap_();
  var cmts = commentsByIssue_();
  var rows = groupIssues_(sorted).map(function (is) {
    var first = is.levels[0], cur = is.current;
    var R = JSON.parse(JSON.stringify(first));
    ['created', 'deadline', 'closedAt', 'updatedAt'].forEach(function (k) { R[k] = first[k]; });
    var fol = [];
    is.levels.forEach(function (L) { (L.followers || []).forEach(function (f) { if (fol.indexOf(f) < 0) fol.push(f); }); });
    R.followers = fol;
    R.po = first.po; R.poFiles = first.poFiles; R.poAt = first.poAt; R.poBy = first.poBy; R.poNote = first.poNote;
    R.poDone = first.poDone; R.poDoneAt = first.poDoneAt; R.poDoneBy = first.poDoneBy;
    R.deadline = cur.deadline; R.closedAt = cur.closedAt; R.updatedAt = cur.updatedAt || first.updatedAt;
    R.evidence = cur.evidence; R.level = cur.level; R.note = cur.note;
    R.escBy = cur.level > 1 ? cur.escBy : ''; R.escReason = cur.level > 1 ? cur.escReason : ''; R.escTo = cur.level > 1 ? cur.escTo : '';
    R.escalated = cur.level > 1 ? 'Có (' + (cur.level - 1) + ' lần)' : '';
    R.status = caseStatus_(cur);
    var row = levelToRow_(R, t.H, t.width);
    row[t.H[LATE_COL]] = is.overdue ? 'Có' : '';
    row[t.H[HISTORY_COL]] = is.levels.slice(1).map(function (L) {
      return 'Cấp ' + L.level + ' · ' + fmt_(L.created, 'dd/MM HH:mm') + ' · ' + (L.escBy || '') + ' → ' + (L.escTo || '') + (L.escReason ? ': ' + L.escReason : '');
    }).join('\n');
    row[t.H[COMMENT_COL]] = (cmts[is.id] || []).join('\n');
    var brands = [];
    String(first.skuName || '').split('\n').forEach(function (n) {
      n = n.trim(); if (!n) return;
      brands.push(classify_(n, pmap)[0]);
    });
    row[t.H[BRAND_COL]] = brands.join('\n');
    return row;
  });
  var last = t.sh.getLastRow();
  if (last >= 2) t.sh.getRange(2, 1, last - 1, t.width).clearContent();
  if (rows.length) {
    t.sh.getRange(2, 1, rows.length, t.width).setValues(rows);
    t.sh.getRange(2, t.H[IC.deadline] + 1, rows.length, 1).setNumberFormat('dd/MM/yyyy');
    t.sh.getRange(2, t.H[IC.poDoneAt] + 1, rows.length, 1).setNumberFormat('dd/MM/yyyy');
  }
}
function ensureCols_(sh, names) {
  var w = sh.getLastColumn();
  var head = sh.getRange(1, 1, 1, w).getDisplayValues()[0];
  var miss = names.filter(function (n) { return head.indexOf(n) < 0; });
  if (miss.length) sh.getRange(1, w + 1, 1, miss.length).setValues([miss]);
}
function loadIssueLevels_() {
  var t = levelsSheet_();
  var last = t.sh.getLastRow();
  if (last < 2) return { t: t, levels: [] };
  var v = t.sh.getRange(2, 1, last - 1, t.width).getValues();
  var levels = [];
  for (var i = 0; i < v.length; i++) {
    var L = rowToLevel_(v[i], t.H, i + 2);
    if (L.id) levels.push(L);
  }
  return { t: t, levels: levels };
}
function loadIssues_() {
  return groupIssues_(loadIssueLevels_().levels);
}
function saveIssueLevels_(t, levels) {
  var sorted = sortLevels_(levels);
  var last = t.sh.getLastRow();
  if (last >= 2) t.sh.getRange(2, 1, last - 1, t.width).clearContent();
  if (!sorted.length) { writeTrackerReport_(sorted); return; }
  var latest = {};
  sorted.forEach(function (L) { if (!latest[L.id] || L.level > latest[L.id].level) latest[L.id] = L; });
  var rows = sorted.map(function (L) {
    var out = L;
    if (latest[L.id] === L && caseStatus_(L) !== L.status) {
      out = JSON.parse(JSON.stringify(L));
      ['created', 'deadline', 'closedAt', 'updatedAt', 'poAt', 'poDoneAt'].forEach(function (k) { out[k] = L[k]; });
      out.status = caseStatus_(L);
    }
    return levelToRow_(out, t.H, t.width);
  });
  t.sh.getRange(2, 1, rows.length, t.width).setValues(rows);
  writeTrackerReport_(sorted);
}
function issueLog_(id, level, who, action, content) {
  sheet_('STORE_MASTER', SH.ISSUE_LOG).appendRow([new Date(), id, level, who, action, String(content || '').slice(0, 2000)]);
}
function involved_(u, is) {
  if (eqName_(is.creator, u.name)) return true;
  return is.levels.some(function (L) {
    return eqName_(L.assignee, u.name) || eqName_(L.escTo, u.name) || L.followers.some(function (f) { return eqName_(f, u.name); });
  });
}
function storeIndex_() {
  if (MEMO_.storeIndex) return MEMO_.storeIndex;
  var m = {};
  readStores_().forEach(function (s) { m[String(s.code)] = s; });
  MEMO_.storeIndex = m;
  return m;
}
// Sales Rep chỉ thấy vấn đề của cửa hàng mình phụ trách (theo Store list, hoặc SR ghi trên vấn đề)
function srOwnsIssue_(u, is) {
  if (eqName_(is.sr, u.name)) return true;
  var s = storeIndex_()[String(is.code)];
  return !!s && (eqName_(s.sr, u.name) || eqName_(s.mcp, u.name));
}
// Đính kèm PO: SO/Trade, KAM, SS thấy được case (chỉ case hụt hàng còn mở)
function canPo_(u, is) {
  if (is.type !== OOS_TYPE || !isOpen_(is.current)) return false;
  return u.role === 'so_trade' || u.role === 'kam' || (u.role === 'ss' && issueVisible_(u, is));
}
// Đánh dấu đã giao xong PO: SO/Trade, SS, KAM (như quyền đính kèm PO)
function canPoDone_(u, is) {
  return canPo_(u, is);
}
function issueVisible_(u, is) {
  if (u.group === 'full' || u.group === 'viewall') return true;
  if (u.group === 'sr') return srOwnsIssue_(u, is);
  if (u.group === 'ss' && eqName_(is.ss, u.name)) return true;
  return involved_(u, is);
}
function splitSkus_(L) {
  var ids = String(L.sku || '').split(/\s*[\n,;]\s*/).filter(function (x) { return x; });
  var names = String(L.skuName || '').split(/\n/).map(function (x) { return x.trim(); }).filter(function (x) { return x; });
  if (ids.length <= 1 && names.length > 1 && !ids.length) return names.map(function (n) { return { id: '', name: n }; });
  var n = Math.max(ids.length, names.length), out = [];
  for (var i = 0; i < n; i++) out.push({ id: ids[i] || '', name: names[i] || '' });
  return out;
}
// Loại cửa hàng theo cơ chế đặt hàng: Chuỗi lai = PO, Tập trung = non-PO
function storeType_(is) {
  var s = storeIndex_()[String(is.code)], o = s ? norm_(s.order) : '';
  return o === norm_('Chuỗi lai') ? 'PO' : (o === norm_('Tập trung') ? 'non-PO' : '');
}
function issueOut_(u, is) {
  var cur = is.current;
  var open = isOpen_(cur);
  var holder = holderName_(is);
  var meHolder = eqName_(holder, u.name);
  var opts = open ? escalateOptions_(is) : [];
  var lv = function (L) {
    return {
      level: L.level, assignee: L.assignee, escTo: L.escTo, deadline: iso_(L.deadline), status: L.status, created: iso_(L.created),
      closedAt: iso_(L.closedAt), escBy: L.escBy, escReason: L.escReason, note: L.note, evidence: L.evidence
    };
  };
  return {
    id: is.id, created: iso_(is.created), type: is.type, title: is.title, code: is.code, store: is.store, chain: is.chain,
    ss: is.ss, sr: is.sr, creator: is.creator,
    po: is.levels[0].po ? { files: is.levels[0].poFiles || [], at: iso_(is.levels[0].poAt), by: is.levels[0].poBy, note: is.levels[0].poNote } : null,
    poDone: is.levels[0].poDone && is.levels[0].poDone !== PO_PART ? { at: iso_(is.levels[0].poDoneAt), by: is.levels[0].poDoneBy } : null,
    poPart: is.levels[0].poDone === PO_PART ? { at: iso_(is.levels[0].poDoneAt), by: is.levels[0].poDoneBy } : null,
    alert: lateAlert_(u, is), storeType: storeType_(is),
    sku: is.levels[0].sku, skuName: is.levels[0].skuName, skus: splitSkus_(is.levels[0]),
    detail: is.levels[0].detail, photos: is.levels[0].photos, followers: cur.followers,
    level: cur.level, assignee: cur.assignee, holder: holder, deadline: iso_(cur.deadline),
    status: caseStatus_(cur),
    overdue: !!is.overdue, closedAt: iso_(cur.closedAt), updatedAt: iso_(cur.updatedAt), levels: is.levels.map(lv),
    can: {
      escalate: open && meHolder && opts.length > 0,
      close: canClose_(u, is),
      follow: eqName_(cur.assignee, u.name) || meHolder || eqName_(is.creator, u.name) || u.group === 'full',
      comment: true,
      delete: eqName_(is.creator, u.name),
      po: canPo_(u, is),
      poDone: canPoDone_(u, is),
      edit: canEditIssue_(u, is)
    },
    escalateOptions: meHolder ? opts.map(function (x) { return { username: x.username, name: x.name, roleLabel: ROLE_LABEL[x.role] || x.role }; }) : []
  };
}

function apiIssues_(ctx) {
  var u = ctx.user;
  return loadIssues_().filter(function (is) { return issueVisible_(u, is); })
    .sort(function (a, b) { return (b.created ? b.created.getTime() : 0) - (a.created ? a.created.getTime() : 0); })
    .map(function (is) { return issueOut_(u, is); });
}

function getIssueFor_(u, id) {
  var all = loadIssues_();
  for (var i = 0; i < all.length; i++) {
    if (all[i].id === id) {
      if (!issueVisible_(u, all[i])) throw uerr_('Bạn không có quyền xem vấn đề này');
      return all[i];
    }
  }
  throw uerr_('Không tìm thấy vấn đề ' + id);
}

function apiIssueGet_(ctx, req) {
  var u = ctx.user;
  var is = getIssueFor_(u, req.id);
  var logs = [];
  var sh = sheet_('STORE_MASTER', SH.ISSUE_LOG);
  if (sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 6).getValues().forEach(function (r) {
      if (str_(r[1]) === is.id) logs.push({ at: iso_(parseDate_(r[0])), level: r[2], who: str_(r[3]), action: str_(r[4]), content: str_(r[5]) });
    });
  }
  var out = issueOut_(u, is);
  out.logs = logs;
  return out;
}

function chainUsers_(store) {
  // Tuyến chuyển cấp cố định: SR -> SS -> KAM -> SD
  var users = usersCached_();
  var list = [];
  var sr = userByName_(users, store.sr, 'sr') || userByName_(users, store.mcp, 'sr');
  if (sr) list.push(sr);
  var ss = userByName_(users, store.ss, 'ss');
  if (ss) list.push(ss);
  var kam = userByName_(users, store.kam, 'kam') || users.filter(function (x) { return x.active && x.role === 'kam'; })[0];
  if (kam) list.push(kam);
  var sd = users.filter(function (x) { return x.active && x.role === 'sd'; })[0];
  if (sd) list.push(sd);
  return list;
}
function storeLite_(is) {
  var s = findStore_(is.code);
  return s || { code: is.code, name: is.store, chain: is.chain, ss: is.ss, sr: is.sr, mcp: '', kam: '' };
}
// Tuyến chuyển cấp: SR/PG -> SS của cửa hàng; SS -> chọn 1 trong các KAM; KAM -> Sales Director
function escalateOptions_(is) {
  var users = usersCached_();
  var holder = userByName_(users, holderName_(is));
  if (!holder) return [];
  var active = function (role) { return users.filter(function (x) { return x.active && x.role === role; }); };
  if (holder.role === 'sr') {
    var st = storeLite_(is);
    var ss = userByName_(users, st.ss || is.ss, 'ss');
    return ss ? [ss] : active('ss');
  }
  if (holder.role === 'ss') return active('kam');
  if (holder.role === 'kam') return active('sd').concat(active('so_trade'));
  if (holder.role === 'so_trade') return active('sd');
  return [];
}
function namesFromUsernames_(arr, me) {
  var users = usersCached_(), out = [];
  (arr || []).forEach(function (un) {
    var x = findUser_(users, un);
    if (!x || x.role === 'admin') return;
    if (me.role === 'sr' && x.role === 'sr' && x.username !== me.username) throw uerr_('Sales Rep không được thêm Sales Rep khác vào thông báo');
    if (out.indexOf(x.name) < 0) out.push(x.name);
  });
  return out;
}
function nextIssueId_() {
  var p = PropertiesService.getScriptProperties();
  var ym = Utilities.formatDate(new Date(), TZ, 'yyMM');
  var key = 'ISSUE_SEQ_' + ym;
  var n = Number(p.getProperty(key) || 0) + 1;
  p.setProperty(key, String(n));
  return 'SOS' + ym + '-' + ('000' + n).slice(-4);
}
// Cộng n ngày, bỏ qua Chủ nhật
function addDaysNoSunday_(d, n) {
  var out = d;
  while (n > 0) {
    out = addDays_(out, 1);
    if (Utilities.formatDate(out, TZ, 'u') !== '7') n--;
  }
  return out;
}
// Thời hạn tự động theo loại case, tính từ lúc tạo
function autoDeadline_(type, from) {
  return endOfDay_(type === OOS_TYPE ? addDaysNoSunday_(from, OOS_DEADLINE_DAYS) : addDays_(from, DEFAULT_DEADLINE_DAYS));
}
// Tự động giao: store non-PO (chuỗi tập trung) → KAM của chuỗi; store PO (chuỗi lai) → SS của cửa hàng
function autoAssignee_(s, u) {
  var chain = chainUsers_(s);
  var pick = function (role) { return chain.filter(function (x) { return x.role === role; })[0]; };
  var ss = pick('ss'), kam = pick('kam');
  return (norm_(s.order) === norm_('Tập trung') ? (kam || ss) : (ss || kam)) || u;
}
function deadlineFrom_(v) {
  return endOfDay_(v) || endOfDay_(addDays_(new Date(), DEFAULT_DEADLINE_DAYS));
}

function apiIssueCreate_(ctx, req) {
  var u = ctx.user;
  if (!canCreateIssue_(u)) throw uerr_('Sales Rep không được tạo vấn đề. Báo Sales Sup để tạo giúp.');
  var s = storeFor_(u, req.code);
  var skus = (Array.isArray(req.skus) ? req.skus : []).map(function (x) { return { id: str_(x && x.id), name: str_(x && x.name) }; })
    .filter(function (x) { return x.id || x.name; });
  if (!skus.length && (req.sku || req.skuName)) skus = [{ id: str_(req.sku), name: str_(req.skuName) }];
  if (skus.length > 50) throw uerr_('Chọn tối đa 50 SKU');
  var type = str_(req.type), title = str_(req.title);
  if (ISSUE_TYPES.indexOf(type) < 0) throw uerr_('Chọn loại vấn đề');
  if (!title) throw uerr_('Nhập tên vấn đề');
  // Mặc định theo rule; người tạo đổi được. Chỉ nhận setAssignee/setDeadline (bản app cũ luôn gửi kèm assignee/deadline nên bỏ qua)
  var assignee = autoAssignee_(s, u), autoName = assignee.name;
  if (req.setAssignee) {
    assignee = findUser_(usersCached_(), req.setAssignee);
    if (!assignee) throw uerr_('Người phụ trách không hợp lệ');
  }
  var ownDeadline = null;
  if (req.setDeadline) {
    ownDeadline = endOfDay_(req.setDeadline);
    if (!ownDeadline || ownDeadline.getTime() < Date.now()) throw uerr_('Thời hạn phải từ hôm nay trở đi');
  }
  if (assignee.role === 'admin') throw uerr_('Không giao vấn đề cho Admin');
  var followers = namesFromUsernames_(req.followers, u);
  return withLock_(function () {
    var data = loadIssueLevels_();
    var now = new Date();
    var L = {
      id: nextIssueId_(), created: now, type: type, title: title, code: s.code, store: s.name, sku: skus.map(function (x) { return x.id; }).join('\n'),
      skuName: skus.map(function (x) { return x.name; }).join('\n'), detail: str_(req.detail), assignee: assignee.name, followers: followers,
      photos: (req.photos || []).filter(function (x) { return /^[\w-]{20,}$/.test(x); }), deadline: ownDeadline || autoDeadline_(type, now),
      escalated: '', status: ST.OPEN, closedAt: '', evidence: [], level: 1, chain: s.chain, ss: s.ss, sr: s.sr,
      creator: u.name, escBy: '', escReason: '', note: '', updatedAt: now, escTo: ''
    };
    data.levels.push(L);
    saveIssueLevels_(data.t, data.levels);
    issueLog_(L.id, 1, u.name, 'Tạo', title + ' → giao ' + assignee.name + (assignee.name !== autoName ? ' (mặc định: ' + autoName + ')' : '') + (ownDeadline ? ' · hạn tự chọn ' + fmt_(ownDeadline, 'dd/MM/yyyy') : ''));
    return issueOut_(u, groupIssues_(data.levels.filter(function (x) { return x.id === L.id; }))[0]);
  });
}

function mutateIssue_(ctx, id, fn) {
  var u = ctx.user;
  return withLock_(function () {
    var data = loadIssueLevels_();
    var is = groupIssues_(data.levels).filter(function (x) { return x.id === id; })[0];
    if (!is) throw uerr_('Không tìm thấy vấn đề ' + id);
    if (!issueVisible_(u, is)) throw uerr_('Bạn không có quyền với vấn đề này');
    var extra = fn(is, data.levels, u) || [];
    extra.forEach(function (L) { data.levels.push(L); });
    saveIssueLevels_(data.t, data.levels);
    var fresh = groupIssues_(data.levels).filter(function (x) { return x.id === id; })[0];
    return issueOut_(u, fresh);
  });
}

function apiIssueUpdate_(ctx, req) {
  return mutateIssue_(ctx, str_(req.id), function (is, levels, u) {
    var cur = is.current;
    if (!isOpen_(cur)) throw uerr_('Vấn đề đã đóng');
    if (!eqName_(holderName_(is), u.name) && !eqName_(cur.assignee, u.name) && u.group !== 'full') throw uerr_('Bạn không cập nhật được vấn đề này');
    var changes = [];
    if (req.deadline) {
      var d = endOfDay_(req.deadline);
      if (d) { changes.push('Thời hạn → ' + fmt_(d, 'dd/MM/yyyy')); cur.deadline = d; }
    }
    if (req.note !== undefined && str_(req.note) !== cur.note) {
      cur.note = str_(req.note);
      changes.push('Ghi chú: ' + cur.note);
    }
    cur.updatedAt = new Date();
    if (changes.length) issueLog_(is.id, cur.level, u.name, 'Cập nhật', changes.join('; '));
  });
}

// Sửa vấn đề sau khi tạo: người tạo, Admin, KAM
function canEditIssue_(u, is) {
  return eqName_(is.creator, u.name) || u.group === 'full';
}
function apiIssueEdit_(ctx, req) {
  return mutateIssue_(ctx, str_(req.id), function (is, levels, u) {
    if (!canEditIssue_(u, is)) throw uerr_('Chỉ người tạo, Admin hoặc KAM được sửa vấn đề');
    var first = is.levels[0], cur = is.current, changes = [], typeWas = is.levels[0].type;
    var all = levels.filter(function (L) { return L.id === is.id; });
    var setAll = function (k, v) { all.forEach(function (L) { L[k] = v; }); };
    if (req.type !== undefined) {
      var type = str_(req.type);
      if (ISSUE_TYPES.indexOf(type) < 0) throw uerr_('Chọn loại vấn đề');
      if (type !== first.type) { changes.push('Loại: ' + first.type + ' → ' + type); setAll('type', type); }
    }
    if (req.title !== undefined) {
      var title = str_(req.title);
      if (!title) throw uerr_('Nhập tên vấn đề');
      if (title !== first.title) { changes.push('Tên: ' + title); setAll('title', title); }
    }
    if (req.detail !== undefined && str_(req.detail) !== first.detail) { changes.push('Chi tiết'); setAll('detail', str_(req.detail)); }
    if (Array.isArray(req.skus)) {
      var skus = req.skus.map(function (x) { return { id: str_(x && x.id), name: str_(x && x.name) }; }).filter(function (x) { return x.id || x.name; });
      if (skus.length > 50) throw uerr_('Chọn tối đa 50 SKU');
      var ids = skus.map(function (x) { return x.id; }).join('\n');
      if (ids !== first.sku) { changes.push('SKU: ' + (skus.length ? skus.map(function (x) { return x.id; }).join(', ') : 'bỏ hết')); setAll('sku', ids); setAll('skuName', skus.map(function (x) { return x.name; }).join('\n')); }
    }
    if (Array.isArray(req.photos)) {
      var ph = req.photos.filter(function (x) { return /^[\w-]{20,}$/.test(x); });
      if (ph.length > 10) throw uerr_('Tối đa 10 ảnh');
      if (ph.join() !== (first.photos || []).join()) { changes.push('Ảnh: ' + ph.length + ' ảnh'); setAll('photos', ph); }
    }
    if (req.assignee) {
      var a = findUser_(usersCached_(), req.assignee);
      if (!a) throw uerr_('Người phụ trách không hợp lệ');
      if (a.role === 'admin') throw uerr_('Không giao vấn đề cho Admin');
      if (!eqName_(a.name, first.assignee)) { changes.push('Người phụ trách: ' + first.assignee + ' → ' + a.name); setAll('assignee', a.name); }
    }
    // đổi loại qua/lại Hụt hàng mà không tự chỉnh hạn: tính lại hạn theo loại mới
    var oldDl = cur.deadline ? cur.deadline.getTime() : 0, reqDl = req.deadline ? endOfDay_(req.deadline) : null;
    if (typeWas !== first.type && (typeWas === OOS_TYPE || first.type === OOS_TYPE) && isOpen_(cur) && cur.level === 1 && first.created && (!reqDl || reqDl.getTime() === oldDl)) {
      cur.deadline = autoDeadline_(first.type, first.created);
      changes.push('Thời hạn → ' + fmt_(cur.deadline, 'dd/MM/yyyy'));
    } else if (req.deadline) {
      var d = reqDl;
      if (d && isOpen_(cur) && (!cur.deadline || d.getTime() !== cur.deadline.getTime())) { changes.push('Thời hạn cấp ' + cur.level + ' → ' + fmt_(d, 'dd/MM/yyyy')); cur.deadline = d; }
    }
    if (!changes.length) return;
    cur.updatedAt = new Date();
    issueLog_(is.id, cur.level, u.name, 'Sửa', changes.join('; '));
  });
}

// Có PO đang giao: đính kèm file/ảnh PO (không bắt buộc để đóng vấn đề). req.remove = true để bỏ đánh dấu
function apiIssuePo_(ctx, req) {
  return mutateIssue_(ctx, str_(req.id), function (is, levels, u) {
    if (!canPo_(u, is)) throw uerr_('Bạn không cập nhật PO cho vấn đề này được');
    var all = levels.filter(function (L) { return L.id === is.id; });
    var now = new Date();
    if (req.remove) {
      all.forEach(function (L) { L.po = ''; L.poFiles = []; L.poAt = ''; L.poBy = ''; L.poNote = ''; L.poDone = ''; L.poDoneAt = ''; L.poDoneBy = ''; });
      is.current.updatedAt = now;
      issueLog_(is.id, is.current.level, u.name, 'Bỏ PO', '');
      return;
    }
    var files = (Array.isArray(req.files) ? req.files : []).map(function (f) { return { id: str_(f && f.id), name: str_(f && f.name).replace(/[:\n]/g, ' ') }; })
      .filter(function (f) { return /^[\w-]{20,}$/.test(f.id); });
    if (files.length > 10) throw uerr_('Tối đa 10 file PO');
    var keep = Array.isArray(req.keep) ? req.keep : (is.levels[0].poFiles || []).map(function (f) { return f.id; });
    var old = (is.levels[0].poFiles || []).filter(function (f) { return keep.indexOf(f.id) >= 0; });
    var merged = old.concat(files);
    all.forEach(function (L) { L.po = 'Có'; L.poFiles = merged; L.poAt = now; L.poBy = u.name; L.poNote = str_(req.note); });
    is.current.updatedAt = now;
    issueLog_(is.id, is.current.level, u.name, 'Đã có PO', (merged.length ? merged.length + ' file' : 'không đính kèm') + (req.note ? ' · ' + str_(req.note) : ''));
  });
}

// Đánh dấu PO đã giao: req.partial = true là mới giao một phần, không có là giao toàn bộ (req.undo = true để bỏ).
// Case nhiều PO giao lần lượt thì đánh dấu một phần nhiều lần, mỗi lần 1 dòng lịch sử. Sau bước này case chỉ còn chờ ảnh tại cửa hàng để đóng
function apiIssuePoDone_(ctx, req) {
  return mutateIssue_(ctx, str_(req.id), function (is, levels, u) {
    if (!canPoDone_(u, is)) throw uerr_('Chỉ SO/Trade, SS hoặc KAM đánh dấu được đã giao xong PO');
    if (!is.levels[0].po) throw uerr_('Case chưa có PO');
    var now = new Date(), done = !req.undo, at = null, part = !!req.partial;
    if (done) {
      at = endOfDay_(req.at);                          // chỉ tính theo ngày
      if (!at) throw uerr_('Nhập ngày giao xong. Nếu không thấy ô nhập, đóng app rồi mở lại để cập nhật');
      if (fmt_(at, 'yyyyMMdd') > fmt_(now, 'yyyyMMdd')) throw uerr_('Ngày giao xong không được sau hôm nay');
      if (is.created && fmt_(at, 'yyyyMMdd') < fmt_(is.created, 'yyyyMMdd')) throw uerr_('Ngày giao xong không được trước ngày tạo case');
    }
    levels.filter(function (L) { return L.id === is.id; }).forEach(function (L) {
      L.poDone = done ? (part ? PO_PART : PO_FULL) : ''; L.poDoneAt = at || ''; L.poDoneBy = done ? u.name : '';
    });
    is.current.updatedAt = now;
    issueLog_(is.id, is.current.level, u.name, done ? (part ? ST.PARTIAL : ST.DELIVERED) : 'Bỏ đánh dấu đã giao',
      done ? 'Giao ngày ' + fmt_(at, 'dd/MM/yyyy') + (part ? ', còn PO chưa giao xong' : ', chờ ảnh tại cửa hàng để đóng') : '');
  });
}

function apiIssueComment_(ctx, req) {
  var text = str_(req.text);
  if (!text) throw uerr_('Nhập nội dung bình luận');
  return mutateIssue_(ctx, str_(req.id), function (is, levels, u) {
    is.current.updatedAt = new Date();
    issueLog_(is.id, is.current.level, u.name, 'Bình luận', text);
  });
}

function apiIssueEscalate_(ctx, req) {
  var reason = str_(req.reason);
  if (!reason) throw uerr_('Nhập lý do chuyển cấp');
  return mutateIssue_(ctx, str_(req.id), function (is, levels, u) {
    var cur = is.current;
    if (!isOpen_(cur)) throw uerr_('Vấn đề đã đóng');
    if (!eqName_(holderName_(is), u.name)) throw uerr_('Chỉ người đang giữ vấn đề ở cấp hiện tại mới chuyển cấp được');
    var opts = escalateOptions_(is);
    if (!opts.length) throw uerr_('Đã ở cấp cao nhất, không chuyển tiếp được');
    var to = req.to ? opts.filter(function (x) { return norm_(x.username) === norm_(req.to); })[0] : (opts.length === 1 ? opts[0] : null);
    if (!to) throw uerr_(req.to ? 'Người nhận chuyển cấp không hợp lệ' : 'Chọn người nhận chuyển cấp');
    var now = new Date();
    cur.escalated = 'Có';
    cur.updatedAt = now;
    var first = is.levels[0];
    var L = JSON.parse(JSON.stringify(cur));
    L.created = now; L.deadline = deadlineFrom_(req.deadline); L.closedAt = ''; L.updatedAt = now;
    L.level = cur.level + 1; L.assignee = first.assignee; L.escTo = to.name; L.status = ST.OPEN; L.escalated = '';
    L.escBy = u.name; L.escReason = reason; L.note = ''; L.evidence = [];
    L.poAt = cur.poAt; L.poDoneAt = cur.poDoneAt;
    L.photos = first.photos; L.followers = cur.followers.slice();
    issueLog_(is.id, L.level, u.name, 'Chuyển cấp', 'Cấp ' + L.level + ' → ' + to.name + '. Lý do: ' + reason);
    return [L];
  });
}

var DELETE_REASONS = ['Sai thông tin', 'Tạo trùng'];
var DELETED_SHEET = 'Issue_Deleted';
// Người tạo xoá vấn đề: bỏ khỏi Issue tracker, lưu bản sao sang sheet Issue_Deleted kèm lý do
function apiIssueDelete_(ctx, req) {
  var u = ctx.user, id = str_(req.id), reason = str_(req.reason);
  if (!reason) throw uerr_('Chọn hoặc nhập lý do xoá');
  return withLock_(function () {
    var data = loadIssueLevels_();
    var mine = data.levels.filter(function (L) { return L.id === id; });
    if (!mine.length) throw uerr_('Không tìm thấy vấn đề ' + id);
    var is = groupIssues_(mine)[0];
    if (!issueVisible_(u, is)) throw uerr_('Bạn không có quyền với vấn đề này');
    if (!eqName_(is.creator, u.name)) throw uerr_('Chỉ người tạo mới xoá được vấn đề');
    var book = book_('STORE_MASTER');
    var del = book.getSheetByName(DELETED_SHEET);
    var head = data.t.sh.getRange(1, 1, 1, data.t.width).getDisplayValues()[0];
    if (!del) {
      del = book.insertSheet(DELETED_SHEET);
      del.getRange(1, 1, 1, head.length + 3).setValues([head.concat(['Xoá lúc', 'Người xoá', 'Lý do xoá'])]).setFontWeight('bold');
      del.setFrozenRows(1);
    }
    var now = new Date();
    var rows = mine.map(function (L) { return levelToRow_(L, data.t.H, data.t.width).concat([now, u.name, reason]); });
    del.getRange(del.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
    saveIssueLevels_(data.t, data.levels.filter(function (L) { return L.id !== id; }));
    issueLog_(id, is.current.level, u.name, 'Xoá', reason);
    return { id: id, deleted: true };
  });
}

// Loại vấn đề đóng không cần ảnh bằng chứng
var NO_EVIDENCE_TYPES = { 'Assortment': true };
function apiIssueClose_(ctx, req) {
  var ev = (req.evidence || []).filter(function (x) { return /^[\w-]{20,}$/.test(x); });
  return mutateIssue_(ctx, str_(req.id), function (is, levels, u) {
    var cur = is.current;
    if (!ev.length && !NO_EVIDENCE_TYPES[is.type]) throw uerr_('Cần ít nhất 1 ảnh chụp tại cửa hàng (bằng chứng) để đóng');
    if (!isOpen_(cur)) throw uerr_('Vấn đề đã đóng');
    if (!canClose_(u, is)) throw uerr_('Chỉ SS quản lý cửa hàng, KAM hoặc SO/Trade đóng được vấn đề');
    var now = new Date();
    is.levels.forEach(function (L) { L.status = ST.CLOSED; });
    cur.closedAt = now; cur.evidence = ev; cur.updatedAt = now;
    if (req.note) cur.note = str_(req.note);
    issueLog_(is.id, cur.level, u.name, 'Đóng', str_(req.note) || 'Đã xử lý');
  });
}

function apiIssueFollow_(ctx, req) {
  return mutateIssue_(ctx, str_(req.id), function (is, levels, u) {
    var cur = is.current;
    if (!(eqName_(cur.assignee, u.name) || eqName_(holderName_(is), u.name) || eqName_(is.creator, u.name) || u.group === 'full')) throw uerr_('Bạn không thêm người theo dõi được');
    var add = namesFromUsernames_(req.add, u);
    var before = cur.followers.slice();
    add.forEach(function (n) { if (cur.followers.indexOf(n) < 0) cur.followers.push(n); });
    if (req.remove) {
      var rm = namesFromUsernames_(req.remove, u);
      cur.followers = cur.followers.filter(function (n) { return rm.indexOf(n) < 0; });
    }
    cur.updatedAt = new Date();
    var added = cur.followers.filter(function (n) { return before.indexOf(n) < 0; });
    if (added.length) issueLog_(is.id, cur.level, u.name, 'Thêm người theo dõi', added.join(', '));
  });
}

/* ============================== SETUP ============================== */

/** Chạy 1 lần trong trình chỉnh sửa Apps Script. Chạy lại cũng an toàn. */
function setup() {
  var out = [];
  secret_();
  out.push('Token secret: OK');

  // 1) Mã hoá mật khẩu đang để dạng chữ
  var U = readUsers_();
  U.sheet.getRange(1, U.pwCol + 1).setValue('MẬT KHẨU TẠM');
  var n = 0;
  U.list.forEach(function (u) {
    if (u.temp && !u.hash) {
      var salt = Utilities.getUuid();
      setUserCells_(U, u.row, { PASS_HASH: hashPw_(u.temp, salt), SALT: salt, __temp: '', MUST_CHANGE: true, PV: (u.pv || 0) + 1 });
      n++;
    }
  });
  out.push('Đã mã hoá mật khẩu: ' + n + ' user');

  // 2) Định dạng cột
  var st = sheet_('STORE_MASTER', SH.STORES);
  var sH = headerMap_(st.getRange(1, 1, 1, st.getLastColumn()).getDisplayValues()[0]);
  [C.ctPhone, C.ctAt].forEach(function (h) {
    if (sH[h] !== undefined) st.getRange(2, sH[h] + 1, Math.max(st.getMaxRows() - 1, 1), 1).setNumberFormat('@');
  });
  var t = issueSheet_();
  [IC.created, IC.deadline, IC.closedAt, IC.updatedAt].forEach(function (h) {
    if (t.H[h] !== undefined) t.sh.getRange(2, t.H[h] + 1, Math.max(t.sh.getMaxRows() - 1, 1), 1).setNumberFormat('dd/MM/yyyy HH:mm');
  });
  out.push('Định dạng cột: OK');

  // 3) Folder ảnh
  var f = issueFolder_();
  f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  out.push('Folder ảnh issue: ' + f.getUrl());
  var root = DriveApp.getFolderById(ids_().POG_ROOT);
  root.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  out.push('Folder ảnh POG: ' + root.getName() + ' (link xem: bật)');

  // 4) Thử kết nối Drive API cho upload ảnh lớn
  var r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/about?fields=user', {
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true
  });
  out.push('Drive API: ' + r.getResponseCode());

  apiRefresh_();
  out.push('Stores: ' + readStores_().length + ' | POG rows: ' + Object.keys(readPog_()).length + ' | Users: ' + usersCached_().length);
  Logger.log(out.join('\n'));
  return out.join('\n');
}

/** Chạy tay trong trình chỉnh sửa: viết lại sheet Issue tracker (1 dòng / vấn đề) từ Issue_Levels. */
function rebuildIssueReport() {
  MEMO_ = {};
  return withLock_(function () {
    var d = loadIssueLevels_();
    writeTrackerReport_(sortLevels_(d.levels));
    var n = groupIssues_(d.levels).length;
    Logger.log('Issue tracker: ' + n + ' vấn đề, Issue_Levels: ' + d.levels.length + ' dòng');
    return n;
  });
}

/**
 * Giữ sẵn bộ nhớ đệm để người mở app đầu tiên không phải chờ đọc lại toàn bộ sheet.
 * Chạy 6h–22h mỗi 5 phút (trigger tạo bằng installWarmTrigger, chạy tay 1 lần trong trình chỉnh sửa).
 */
function warmCache() {
  var h = Number(Utilities.formatDate(new Date(), TZ, 'H'));
  if (h < 6 || h >= 22) return;
  MEMO_ = {};
  migrateStatus_();
  cacheDel_(['users', 'stores2', 'pog', 'assort2', 'ctkm']);
  usersCached_(); readStores_(); readPog_(); readAssort_(); readCtkm_();
}
/**
 * Chạy 1 lần sau khi cập nhật bản 4 trạng thái: viết lại Issue_Levels + Issue tracker,
 * case hụt hàng đang mở đã có PO tự chuyển thành "Có PO đang giao". Tự chạy khi có người mở app.
 */
function migrateStatus_() {
  var p = PropertiesService.getScriptProperties();
  if (p.getProperty('STATUS_V') === '4') return;
  withLock_(function () {
    if (p.getProperty('STATUS_V') === '4') return;
    var d = loadIssueLevels_();
    saveIssueLevels_(d.t, d.levels);
    p.setProperty('STATUS_V', '4');
  });
}
function installWarmTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'warmCache') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('warmCache').timeBased().everyMinutes(5).create();
  warmCache();
  Logger.log('Đã tạo trigger warmCache mỗi 5 phút');
}

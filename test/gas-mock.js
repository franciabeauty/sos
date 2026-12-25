// Giả lập tối thiểu môi trường Google Apps Script để test Code.gs bằng Node
const crypto = require('crypto');
const zlib = require('zlib');

function toSigned(buf) { return Array.from(buf).map(b => (b > 127 ? b - 256 : b)); }
function toBuf(bytes) { return Buffer.from(bytes.map(b => (b < 0 ? b + 256 : b))); }

const TZ_OFFSET_MIN = 7 * 60;
function partsVN(d) {
  const t = new Date(d.getTime() + TZ_OFFSET_MIN * 60000);
  return { y: t.getUTCFullYear(), M: t.getUTCMonth() + 1, d: t.getUTCDate(), H: t.getUTCHours(), m: t.getUTCMinutes(), s: t.getUTCSeconds(), dow: t.getUTCDay() };
}
const p2 = n => String(n).padStart(2, '0');
function formatDate(d, tz, pat) {
  const p = partsVN(d);
  const u = p.dow === 0 ? 7 : p.dow;
  return pat.replace(/yyyy|yy|MM|M|dd|d|HH|mm|ss|u/g, tok => ({
    yyyy: p.y, yy: String(p.y).slice(-2), MM: p2(p.M), M: p.M, dd: p2(p.d), d: p.d, HH: p2(p.H), mm: p2(p.m), ss: p2(p.s), u
  })[tok]);
}

class Blob {
  constructor(bytes, type, name) { this.buf = Buffer.isBuffer(bytes) ? bytes : (typeof bytes === 'string' ? Buffer.from(bytes, 'utf8') : toBuf(bytes)); this.type = type; this.name = name; }
  getBytes() { return toSigned(this.buf); }
  getDataAsString() { return this.buf.toString('utf8'); }
  setName(n) { this.name = n; return this; }
  getName() { return this.name; }
  getContentType() { return this.type; }
}

const Utilities = {
  DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
  formatDate,
  computeDigest: (alg, str) => toSigned(crypto.createHash('sha256').update(str, 'utf8').digest()),
  computeHmacSha256Signature: (val, key) => toSigned(crypto.createHmac('sha256', key).update(val, 'utf8').digest()),
  base64EncodeWebSafe: (v) => (typeof v === 'string' ? Buffer.from(v, 'utf8') : toBuf(v)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
  base64DecodeWebSafe: (s) => toSigned(Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64')),
  base64Encode: (v) => (typeof v === 'string' ? Buffer.from(v, 'utf8') : toBuf(v)).toString('base64'),
  base64Decode: (s) => toSigned(Buffer.from(s, 'base64')),
  newBlob: (data, type, name) => new Blob(data, type, name),
  gzip: (b) => new Blob(zlib.gzipSync(b.buf), 'application/x-gzip', 'x.gz'),
  ungzip: (b) => new Blob(zlib.gunzipSync(b.buf), 'application/octet-stream', 'x'),
  getUuid: () => crypto.randomUUID()
};

function display(v, fmt) {
  if (v instanceof Date) return fmt === '@' ? String(v) : formatDate(v, '', 'dd/MM/yyyy HH:mm');
  if (v === null || v === undefined) return '';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  return String(v);
}

class Sheet {
  constructor(name, rows) { this.name = name; this.data = (rows || []).map(r => r.slice()); this.formulas = {}; this.rich = {}; this.fmt = {}; }
  getName() { return this.name; }
  width() { return this.data.reduce((m, r) => Math.max(m, r.length), 0); }
  getLastRow() { for (let i = this.data.length - 1; i >= 0; i--) if (this.data[i].some(v => v !== '' && v !== null && v !== undefined) || Object.keys(this.formulas).some(k => k.startsWith((i + 1) + ':'))) return i + 1; return 0; }
  getLastColumn() { return this.width(); }
  insertColumnAfter(c) { this.data.forEach(r => { while (r.length < c) r.push(''); r.splice(c, 0, ''); }); return this; }
  deleteColumn(c) { this.data.forEach(r => { if (r.length >= c) r.splice(c - 1, 1); }); return this; }
  getMaxRows() { return Math.max(1000, this.data.length); }
  ensure(r, c) { while (this.data.length < r) this.data.push([]); for (let i = 0; i < this.data.length; i++) while (this.data[i].length < c) this.data[i].push(''); }
  getRange(r, c, nr, nc) { return new Range(this, r, c, nr || 1, nc || 1); }
  getDataRange() { return new Range(this, 1, 1, Math.max(this.getLastRow(), 1), Math.max(this.width(), 1)); }
  appendRow(row) { const r = this.getLastRow() + 1; this.ensure(r, row.length); row.forEach((v, i) => { this.data[r - 1][i] = (typeof v === 'string' && v.startsWith("'")) ? v.slice(1) : v; }); }
  setRowHeight() {}
  setFrozenRows() {}
  hideSheet() { this.hidden = true; }
}
class Range {
  constructor(sh, r, c, nr, nc) { this.sh = sh; this.r = r; this.c = c; this.nr = nr; this.nc = nc; }
  cells(fn) { const out = []; for (let i = 0; i < this.nr; i++) { const row = []; for (let j = 0; j < this.nc; j++) row.push(fn(this.r + i, this.c + j)); out.push(row); } return out; }
  raw(r, c) { const row = this.sh.data[r - 1]; return row && row[c - 1] !== undefined ? row[c - 1] : ''; }
  getValues() { return this.cells((r, c) => this.raw(r, c)); }
  getDisplayValues() { return this.cells((r, c) => this.sh.rich[r + ':' + c] ? this.sh.rich[r + ':' + c].text : display(this.raw(r, c), this.sh.fmt[c])); }
  getFormulas() { return this.cells((r, c) => this.sh.formulas[r + ':' + c] || ''); }
  getFormula() { return this.sh.formulas[this.r + ':' + this.c] || ''; }
  setValues(vals) { this.sh.ensure(this.r + vals.length - 1, this.c + vals[0].length - 1); vals.forEach((row, i) => row.forEach((v, j) => { this.sh.data[this.r - 1 + i][this.c - 1 + j] = v; delete this.sh.formulas[(this.r + i) + ':' + (this.c + j)]; })); return this; }
  setValue(v) { return this.setValues([[v]]); }
  setFormula(f) { this.sh.ensure(this.r, this.c); this.sh.formulas[this.r + ':' + this.c] = f; this.sh.data[this.r - 1][this.c - 1] = ''; return this; }
  setFontWeight() { return this; }
  setNumberFormat(f) { for (let j = 0; j < this.nc; j++) this.sh.fmt[this.c + j] = f; return this; }
  clearContent() { for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) { const row = this.sh.data[this.r - 1 + i]; if (row) row[this.c - 1 + j] = ''; delete this.sh.formulas[(this.r + i) + ':' + (this.c + j)]; } return this; }
  setRichTextValue(rt) { this.sh.ensure(this.r, this.c); this.sh.rich[this.r + ':' + this.c] = rt; this.sh.data[this.r - 1][this.c - 1] = rt.text; return this; }
}
class Book {
  constructor(sheets) { this.sheets = sheets; }
  getSheetByName(n) { return this.sheets[n] || null; }
  insertSheet(n) { const sh = new Sheet(n, []); this.sheets[n] = sh; return sh; }
}

const BOOKS = {};
const SpreadsheetApp = {
  openById: (id) => { if (!BOOKS[id]) throw new Error('no book ' + id); return BOOKS[id]; },
  newRichTextValue: () => { const o = { text: '', url: '' }; const b = { setText: t => { o.text = t; return b; }, setLinkUrl: u => { o.url = u; return b; }, build: () => o }; return b; }
};

class Store { constructor() { this.m = {}; } get(k) { return this.m[k] === undefined ? null : this.m[k]; } put(k, v) { this.m[k] = String(v); } getAll(keys) { const o = {}; keys.forEach(k => { if (this.m[k] !== undefined) o[k] = this.m[k]; }); return o; } putAll(o) { Object.assign(this.m, o); } remove(k) { delete this.m[k]; } removeAll(ks) { ks.forEach(k => delete this.m[k]); } }
const scriptCache = new Store();
const props = new Store();
props.getProperty = props.get; props.setProperty = props.put;
const CacheService = { getScriptCache: () => scriptCache };
const PropertiesService = { getScriptProperties: () => props };
const LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };

let fileSeq = 0;
class DFile { constructor(blob, parent) { this.id = 'FILE' + String(++fileSeq).padStart(22, '0'); this.blob = blob; this.parent = parent; this.desc = ''; this.created = new Date(); } getId() { return this.id; } getName() { return this.blob.name; } setDescription(d) { this.desc = d; return this; } getDescription() { return this.desc; } getDateCreated() { return this.created; } setTrashed(t) { this.trashed = t; return this; } }
class DFolder {
  constructor(name, id) { this.name = name; this.id = id || ('FOLD' + String(++fileSeq).padStart(22, '0')); this.folders = []; this.files = []; DRIVE[this.id] = this; }
  getId() { return this.id; } getName() { return this.name; } getUrl() { return 'https://drive.google.com/drive/folders/' + this.id; }
  getFolders() { const a = this.folders.slice(); return { hasNext: () => a.length > 0, next: () => a.shift() }; }
  getFiles() { const a = this.files.slice(); return { hasNext: () => a.length > 0, next: () => a.shift() }; }
  createFolder(n) { const f = new DFolder(n); this.folders.push(f); return f; }
  createFile(blob) { const f = new DFile(blob, this); this.files.push(f); DRIVE[f.id] = f; ALLFILES[f.id] = f; return f; }
  setSharing() { this.shared = true; return this; }
}
const DRIVE = {};
const ALLFILES = {};
const DriveApp = { getFileById: (id) => { if (!ALLFILES[id]) throw new Error('no file'); return ALLFILES[id]; }, getFolderById: (id) => { if (!DRIVE[id]) throw new Error('no folder'); return DRIVE[id]; }, createFolder: (n) => new DFolder(n), Access: { ANYONE_WITH_LINK: 'A' }, Permission: { VIEW: 'V' } };
const ContentService = { createTextOutput: (s) => ({ s, setMimeType() { return this; } }), MimeType: { JSON: 'json' } };
const UrlFetchApp = { fetch: () => ({ getResponseCode: () => 200, getContentText: () => '{}', getAllHeaders: () => ({}) }) };
const ScriptApp = { getOAuthToken: () => 'tok' };
const Logger = { log: (s) => console.log('[Logger]', s) };

module.exports = { Utilities, SpreadsheetApp, CacheService, PropertiesService, LockService, DriveApp, ContentService, UrlFetchApp, ScriptApp, Logger, Sheet, Book, BOOKS, DFolder, DRIVE, scriptCache, formatDate };

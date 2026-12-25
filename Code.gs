/**
 * KMB Scheme of Work & Lesson Plan Generator — Apps Script backend
 * Developed by Digitalization in Teaching & Learning Unit
 *
 * Deploy: Deploy → New deployment → Web app → Execute as: Me → Who has access: Anyone.
 * Run setup() once first to create the sheet tabs.
 */

const SHEET_ID = ''; // leave empty if this script is bound to the Sheet; otherwise paste the Sheet ID
const CALENDAR_API_DEFAULT = 'https://script.google.com/macros/s/AKfycbwbbz_Qqtczs1J5zKFgxR2GMOeqfeuzKcAsV0c4g181nTxs8vuvaQrlizHEGf8NRnOQCA/exec';
const TOKEN_HOURS = 6;

const TABS = {
  Staff:      ['staffNo','name','post','department','unit','role','pinHash','salt','lastLogin'],
  Subjects:   ['subject','programme','department','unit','clo','refs','hodName','hodPost','updatedBy','updatedAt','info'],
  Syllabus:   ['subject','topics','updatedBy','updatedAt'],
  SOW:        ['id','subject','programme','department','unit','year','semester','batch','termId','termLabel','rows','coordinatorNo','coordinatorName','status','publishedAt','updatedAt','info'],
  Classes:    ['class','students','year'],
  Timetables: ['staffNo','classes','slots','updatedAt'],
  Plans:      ['id','staffNo','sowId','cls','week','part','data','updatedAt'],
  Settings:   ['key','value']
};
const JSON_COLS = {clo:1, refs:1, topics:1, rows:1, classes:1, slots:1, data:1, info:1};

/* ---------------- setup ---------------- */
function setup() {
  const ss = book_();
  Object.keys(TABS).forEach(name => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, TABS[name].length).setValues([TABS[name]]).setFontWeight('bold');
      sh.setFrozenRows(1);
    } else addCols_(sh, name);
  });
  const st = ss.getSheetByName('Settings');
  if (st.getLastRow() < 2) st.getRange(2, 1, 2, 2).setValues([['CALENDAR_API', CALENDAR_API_DEFAULT], ['FET_TEMPLATE', 'coming']]);
  ss.getSheetByName('Staff').getRange('A:A').setNumberFormat('@'); // keep staff numbers as text
}

/* ---------------- router ---------------- */
function doGet() { return out_({ ok: true, app: 'KMB SOW & LP Generator' }); }

function doPost(e) {
  let req = {};
  try { req = JSON.parse(e.postData.contents || '{}'); } catch (err) { return out_({ ok: false, error: 'Bad request' }); }
  try {
    const a = req.action, p = req.payload || {};
    if (a === 'login') return out_({ ok: true, data: login_(p) });
    if (a === 'setPin') return out_({ ok: true, data: setPin_(p) });
    const me = auth_(req.token);
    const fn = ACTIONS[a];
    if (!fn) throw new Error('Unknown action: ' + a);
    return out_({ ok: true, data: fn(p, me) });
  } catch (err) {
    return out_({ ok: false, error: String(err && err.message || err) });
  }
}

const ACTIONS = {
  meta: (p, me) => {
    const staff = rows_('Staff');
    return { me: pub_(me), subjects: rows_('Subjects'), departments: hods_(staff), units: units_(staff), teachers: staff.filter(s => s.name).map(s => ({ name: s.name, department: s.department, unit: s.unit })), staffCount: staff.length, fetTemplate: setting_('FET_TEMPLATE'),
      classes: book_().getSheetByName('Classes') ? rows_('Classes').filter(c => c['class']).map(c => ({ cls: c['class'], size: c.students, year: c.year })) : [] };
  },
  calendar: () => calendar_(),
  saveSubject: (p, me) => {
    if (!p.subject) throw new Error('Subject name is required.');
    upsert_('Subjects', 'subject', Object.assign({}, p, { subject: clean_(p.subject).toUpperCase(), updatedBy: me.name, updatedAt: now_() }));
    return rows_('Subjects');
  },
  getSyllabus: p => find_('Syllabus', 'subject', p.subject) || { subject: p.subject, topics: [] },
  saveSyllabus: (p, me) => { upsert_('Syllabus', 'subject', { subject: p.subject, topics: p.topics || [], updatedBy: me.name, updatedAt: now_() }); return true; },
  listSOW: (p, me) => rows_('SOW').filter(r => canSee_(r, me) && (!p.department || r.department === p.department) && (!p.unit || r.unit === p.unit) && (!p.subject || r.subject === p.subject))
                 .map(r => { const o = Object.assign({}, r); o.weeks = (r.rows || []).filter(x => x.week).length; delete o.rows; return o; }),
  getSOW: (p, me) => { const r = find_('SOW', 'id', p.id); if (!r) throw new Error('Scheme of work not found.'); if (!canSee_(r, me)) throw new Error('This scheme of work belongs to another unit.'); return r; },
  saveSOW: (p, me) => {
    const lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      if (!p.id) {
        const dup = rows_('SOW').filter(s => s.subject === p.subject && String(s.year) === String(p.year) && String(s.semester) === String(p.semester) && s.termId === p.termId)[0];
        if (dup) {
          if (dup.coordinatorNo !== me.staffNo && me.role !== 'admin') throw new Error(dup.coordinatorName + ' has already published ' + dup.subject + ' Year ' + dup.year + ' Semester ' + dup.semester + ' for ' + dup.termLabel + '. Open it from the library instead.');
          p.id = dup.id;
        }
      }
      const old = p.id ? find_('SOW', 'id', p.id) : null;
      if (old && old.coordinatorNo !== me.staffNo && me.role !== 'admin') throw new Error('Only ' + old.coordinatorName + ' or an admin can change this scheme of work.');
      const rec = Object.assign({}, p, {
        id: p.id || Utilities.getUuid(), coordinatorNo: old ? old.coordinatorNo : me.staffNo, coordinatorName: old ? old.coordinatorName : me.name,
        status: 'Published', publishedAt: old && old.publishedAt ? old.publishedAt : now_(), updatedAt: now_()
      });
      upsert_('SOW', 'id', rec);
      return rec;
    } finally { lock.releaseLock(); }
  },
  deleteSOW: (p, me) => {
    const old = find_('SOW', 'id', p.id); if (!old) return true;
    if (old.coordinatorNo !== me.staffNo && me.role !== 'admin') throw new Error('Only the coordinator or an admin can delete this.');
    remove_('SOW', 'id', p.id); return true;
  },
  getTimetable: (p, me) => find_('Timetables', 'staffNo', me.staffNo) || { staffNo: me.staffNo, classes: [], slots: [] },
  saveTimetable: (p, me) => { upsert_('Timetables', 'staffNo', { staffNo: me.staffNo, classes: p.classes || [], slots: p.slots || [], updatedAt: now_() }); return true; },
  listPlans: (p, me) => rows_('Plans').filter(r => r.staffNo === me.staffNo).map(r => ({ id: r.id, sowId: r.sowId, cls: r.cls, week: r.week, part: r.part, topic: (r.data || {}).topic || '', updatedAt: r.updatedAt })),
  getPlan: (p, me) => { const r = find_('Plans', 'id', p.id); if (!r || r.staffNo !== me.staffNo) throw new Error('Plan not found.'); return r; },
  savePlan: (p, me) => {
    const id = [me.staffNo, p.sowId, p.cls, p.week, p.part || 0].join('|'); // always the signed-in lecturer's own plan
    upsert_('Plans', 'id', { id: id, staffNo: me.staffNo, sowId: p.sowId, cls: p.cls, week: p.week, part: p.part || 0, data: p.data, updatedAt: now_() });
    return { id: id };
  },
  resetPin: (p, me) => {
    if (me.role !== 'admin') throw new Error('Admins only.');
    const r = find_('Staff', 'staffNo', p.staffNo); if (!r) throw new Error('Staff number not found.');
    r.pinHash = ''; r.salt = ''; upsert_('Staff', 'staffNo', r); return true;
  }
};

/* ---------------- auth ---------------- */
function login_(p) {
  const r = find_('Staff', 'staffNo', clean_(p.staffNo));
  if (!r) throw new Error('Staff number not found. Ask the Digitalization Unit to add you.');
  if (!r.pinHash) return { needPin: true, name: r.name };
  if (hash_(String(p.pin || ''), r.salt) !== r.pinHash) throw new Error('Wrong PIN.');
  r.lastLogin = now_(); upsert_('Staff', 'staffNo', r);
  return { token: token_(r.staffNo), me: pub_(r) };
}
function setPin_(p) {
  const r = find_('Staff', 'staffNo', clean_(p.staffNo));
  if (!r) throw new Error('Staff number not found.');
  if (r.pinHash) throw new Error('A PIN is already set. Ask an admin to reset it.');
  if (!/^\d{4,6}$/.test(String(p.pin || ''))) throw new Error('PIN must be 4 to 6 digits.');
  r.salt = Utilities.getUuid(); r.pinHash = hash_(String(p.pin), r.salt); r.lastLogin = now_();
  upsert_('Staff', 'staffNo', r);
  return { token: token_(r.staffNo), me: pub_(r) };
}
function token_(staffNo) {
  const t = Utilities.getUuid();
  CacheService.getScriptCache().put('tok_' + t, String(staffNo), TOKEN_HOURS * 3600);
  return t;
}
function auth_(t) {
  const no = t && CacheService.getScriptCache().get('tok_' + t);
  if (!no) throw new Error('SESSION_EXPIRED');
  const r = find_('Staff', 'staffNo', no);
  if (!r) throw new Error('SESSION_EXPIRED');
  return r;
}
function pub_(r) { return { staffNo: r.staffNo, name: r.name, post: r.post, department: r.department, unit: r.unit, role: r.role || 'user' }; }
function hash_(pin, salt) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, pin + '|' + salt).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}

/* ---------------- KMB Calendar ---------------- */
function calendar_() {
  const c = CacheService.getScriptCache(), hit = c.get('calendar');
  if (hit) return JSON.parse(hit);
  const url = setting_('CALENDAR_API') || CALENDAR_API_DEFAULT;
  const res = UrlFetchApp.fetch(url, { method: 'post', contentType: 'text/plain;charset=utf-8', payload: JSON.stringify({ fn: 'muatData', args: [] }), muteHttpExceptions: true, followRedirects: true });
  const j = JSON.parse(res.getContentText());
  if (!j.ok) throw new Error('KMB Calendar: ' + (j.error || 'not available'));
  const data = { minggu: j.data.minggu || [], acara: (j.data.acara || []).map(a => ({ tajuk: a.tajuk, mula: a.mula, tamat: a.tamat || a.mula, kat: a.kat || '' })), tetapan: j.data.tetapan || {} };
  try { c.put('calendar', JSON.stringify(data), 3600); } catch (e) {}
  return data;
}

/* Head of Department = the Staff row whose post says HOD (or Head of Department / Ketua Jabatan), matched by department */
const isHod_ = post => /\bHOD\b|head of (the )?([\w&]+ )*department|ketua jabatan/i.test(post || '') && !/deputy|assistant|acting for|timbalan|penolong/i.test(post || '');
function hods_(staff) { return staff.filter(s => isHod_(s.post)).map(s => ({ department: s.department, hodName: s.name })); }
/* SOCIAL SCIENCE = SOCIAL SCIENCES, Science Department = SCIENCE, MATHS = MATHEMATICS */
const deptKey_ = d => String(d || '').toUpperCase().replace(/\bDEPARTMENT\b|\bOF\b/g, ' ').split(/[^A-Z]+/).filter(Boolean).map(w => w.replace(/S$/, '').replace(/^MATH$/, 'MATHEMATIC')).join(' ');
/* who can see a scheme of work: its own unit, the teachers ticked in it, its coordinator, the HOD of that department, and admins */
function canSee_(s, me) {
  const nm = x => String(x || '').trim().replace(/\s+/g, ' ').toUpperCase();
  if (me.role === 'admin' || s.coordinatorNo === me.staffNo) return true;
  if (deptKey_(s.department) === deptKey_(me.department) && (nm(s.unit) === nm(me.unit) || isHod_(me.post))) return true;
  return ((s.info || {}).teachers || []).some(n => nm(n) === nm(me.name));
}
/* units per department, from the Staff tab */
function units_(staff) {
  const seen = {};
  return staff.filter(s => s.unit && !seen[s.department + '|' + s.unit] && (seen[s.department + '|' + s.unit] = 1)).map(s => ({ department: s.department, unit: s.unit }));
}

/* ---------------- sheet helpers ---------------- */
function book_() { return SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet(); }
function sheet_(name) { const sh = book_().getSheetByName(name); if (!sh) throw new Error('Run setup() first: tab ' + name + ' is missing.'); return sh; }
function rows_(name) {
  const sh = sheet_(name), v = sh.getDataRange().getValues(), h = v.shift() || [];
  return v.filter(r => r.some(x => x !== '')).map(r => {
    const o = {};
    h.forEach((k, i) => { let x = r[i]; if (JSON_COLS[k]) { try { x = x ? JSON.parse(x) : []; } catch (e) { x = []; } } else if (x instanceof Date) x = Utilities.formatDate(x, 'Asia/Kuala_Lumpur', 'yyyy-MM-dd HH:mm'); else x = String(x); o[k] = x; });
    return o;
  });
}
function find_(name, key, val) { return rows_(name).filter(r => String(r[key]) === String(val))[0] || null; }
/* add any new columns (from TABS) to the end of an existing tab, so old data keeps working */
function addCols_(sh, name) {
  const h = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(String);
  const miss = (TABS[name] || []).filter(k => h.indexOf(k) < 0);
  if (miss.length) sh.getRange(1, h.length + 1, 1, miss.length).setValues([miss]).setFontWeight('bold');
}
function upsert_(name, key, obj) {
  addCols_(sheet_(name), name);
  const sh = sheet_(name), v = sh.getDataRange().getValues(), h = v[0];
  const row = h.map(k => { const x = obj[k]; return x === undefined ? '' : (JSON_COLS[k] ? JSON.stringify(x) : x); });
  const i = v.findIndex((r, j) => j > 0 && String(r[h.indexOf(key)]) === String(obj[key]));
  if (i > 0) {
    const cur = v[i];
    h.forEach((k, j) => { if (obj[k] === undefined) row[j] = cur[j]; });
    sh.getRange(i + 1, 1, 1, h.length).setValues([row]);
  } else sh.appendRow(row);
  if (name === 'Staff') sh.getRange(2, 1, Math.max(1, sh.getLastRow() - 1), 1).setNumberFormat('@');
}
function remove_(name, key, val) {
  const sh = sheet_(name), v = sh.getDataRange().getValues(), k = v[0].indexOf(key);
  for (let i = v.length - 1; i > 0; i--) if (String(v[i][k]) === String(val)) sh.deleteRow(i + 1);
}
function setting_(k) { const r = find_('Settings', 'key', k); return r ? r.value : ''; }
function clean_(s) { return String(s || '').trim(); }
function now_() { return Utilities.formatDate(new Date(), 'Asia/Kuala_Lumpur', 'yyyy-MM-dd HH:mm'); }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

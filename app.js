/* سجل المهام: التطبيق الرئيسي (سجل شخصي، أو سجل مشترك لفريق القسم عبر Supabase) */
(function(){
  'use strict';

  /* ---------- config ---------- */
  var CONFIG = {
    url: 'https://knuhupebngqksilctwsh.supabase.co',
    key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtudWh1cGVibmdxa3NpbGN0d3NoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY4ODIxMTIsImV4cCI6MjExMjQ1ODExMn0.PjBHN7uRNEbErrl2nasqVzT41D8bQghhJ2F0nYdlUV0',
    vapid: 'BOcGFuNbwhc6vkKY5c9zFagA_8WLuMKYrvHz9k1d1e0AuAHObh9I1DF0iZOHW9w_YyCQ6KofQQnMe_sLQ6lb3UU',
    realtime: true
  };
  if (window.__TASKLOG_CONFIG) Object.assign(CONFIG, window.__TASKLOG_CONFIG);

  var $ = function(s){ return document.querySelector(s); };
  var MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  var DAYS = ['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];

  var STATUS = {
    pending:  { label: 'لم تتم',          report: 'المهام غير المنجزة', mark: '❌', icon: '' },
    progress: { label: 'قيد الإجراء',      report: 'قيد الإجراء',        mark: '⏳', icon: '<path d="M12 7.5V12l3 2"/>' },
    sent:     { label: 'تم إرسال رسالة',  report: 'تم إرسال رسالة',     mark: '📨', icon: '<rect x="4.5" y="6.5" width="15" height="11" rx="1.5"/><path d="M5 8l7 4.6L19 8"/>' },
    replied:  { label: 'تم الرد',          report: 'تم الرد',            mark: '💬', icon: '<path d="M5 6.5h14v9H10l-4 3.2V15.5H5z"/>' },
    done:     { label: 'تمت',             report: 'المهام المنجزة',     mark: '✅', icon: '<path d="M5.5 12.5l4 4L18.5 7.5"/>' }
  };
  var SCREEN_ORDER = ['pending','progress','sent','replied','done'];
  var REPORT_ORDER = ['done','replied','sent','progress','pending'];
  var ICON_EDIT = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>';
  var DEFAULT_INC = { done:true, replied:true, sent:true, progress:true, pending:true };
  var DEFAULTS = { title:'تقرير المهام', author:'', phone:'', inc: DEFAULT_INC, incNotes:true, incRate:true };
  var KEY = 'task-log:v3', OLD_KEY = 'task-log-offline:v1';
  var isTouch = /iPad|iPhone|iPod|Android/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;

  /* ---------- dates ---------- */
  function pad(n){ return (n < 10 ? '0' : '') + n; }
  function isoOf(d){ return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s){ var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function todayIso(){ return (typeof window.__taskLogToday === 'string' && window.__taskLogToday) || isoOf(new Date()); }
  function monthOf(iso){ return iso.slice(0, 7); }
  function curMonth(){ return monthOf(todayIso()); }
  function monthStart(m){ return m + '-01'; }
  function monthName(m){ var p = m.split('-'); return MONTHS[+p[1] - 1] + ' ' + p[0]; }
  function monthOnly(m){ return MONTHS[+m.split('-')[1] - 1]; }
  function nextMonth(m){ var p = m.split('-'), d = new Date(+p[0], +p[1], 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); }
  function prevMonth(m){ var p = m.split('-'), d = new Date(+p[0], +p[1] - 2, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); }
  function nTasks(n){ return n === 0 ? 'لا مهام' : n === 1 ? 'مهمة واحدة' : n === 2 ? 'مهمتان' : n <= 10 ? n + ' مهام' : n + ' مهمة'; }
  function addDays(s, n){ var d = parse(s); d.setDate(d.getDate() + n); return isoOf(d); }
  function validIso(s){ return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(parse(s).getTime()); }
  function fmtLong(s){ var d = parse(s); return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
  function fmtShort(s){ var d = parse(s); return d.getDate() + ' ' + MONTHS[d.getMonth()]; }
  function fmtDayShort(s){ var d = parse(s); return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; }
  function fmtTime(ms){ var d = new Date(ms); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }

  function rangeOf(period, anchor){
    var d = parse(anchor), s, e;
    if (period === 'day') return { start: anchor, end: anchor };
    if (period === 'week'){
      s = new Date(d); s.setDate(d.getDate() - d.getDay());
      e = new Date(s); e.setDate(s.getDate() + 6);
      return { start: isoOf(s), end: isoOf(e) };
    }
    s = new Date(d.getFullYear(), d.getMonth(), 1);
    e = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    return { start: isoOf(s), end: isoOf(e) };
  }
  function spanText(r){
    var a = parse(r.start), b = parse(r.end);
    if (a.getFullYear() !== b.getFullYear()) return 'من ' + fmtShort(r.start) + ' ' + a.getFullYear() + ' إلى ' + fmtShort(r.end) + ' ' + b.getFullYear();
    if (a.getMonth() !== b.getMonth()) return 'من ' + fmtShort(r.start) + ' إلى ' + fmtShort(r.end) + ' ' + b.getFullYear();
    return 'من ' + a.getDate() + ' إلى ' + b.getDate() + ' ' + MONTHS[b.getMonth()] + ' ' + b.getFullYear();
  }
  function periodTitle(){
    var p = state.period, a = state.anchor;
    if (p === 'day') return fmtLong(a);
    if (p === 'week') return spanText(rangeOf('week', a));
    return monthName(monthOf(a));
  }
  function periodLine(){
    var p = state.period;
    if (p === 'day') return 'التاريخ: ' + fmtLong(state.anchor);
    if (p === 'week') return 'الأسبوع: ' + spanText(rangeOf('week', state.anchor));
    return 'الشهر: ' + periodTitle();
  }

  /* ---------- state ---------- */
  var state = {
    tasks: {}, outbox: {}, settings: JSON.parse(JSON.stringify(DEFAULTS)),
    saved: {}, dismissed: {}, carried: {}, seen: {}, stash: null,
    team: null,
    period: 'day', anchor: todayIso(), newStatus: 'pending', newAssign: '', view: 'all',
    editing: null, draft: null, picking: null, confirmDel: false, confirm: null,
    lastBackup: null, tipHidden: false, nudgeHidden: false,
    setup: { step: 'choose', hidden: false, busy: false, err: '', peek: null, code: '', teamName: '', name: '', joinName: '', after: null, localCount: 0 },
    fresh: {}, pendingOpen: null,
    canStore: true, offlineReady: false, online: navigator.onLine !== false,
    sync: { busy: false, again: false, error: null, lastOk: 0, p: null }
  };

  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]; }); }
  function isUuid(s){ return typeof s === 'string' && /^[0-9a-f-]{36}$/i.test(s); }
  function normTask(t){
    t = t || {};
    var st = STATUS[t.status] ? t.status : (t.done ? 'done' : 'pending');
    var o = {
      title: String(t.title || '').slice(0, 300),
      note: String(t.note || '').slice(0, 1000),
      date: validIso(t.date) ? t.date : todayIso(),
      status: st,
      createdAt: Number(t.createdAt) || 0,
      statusAt: Number(t.statusAt) || Number(t.doneAt) || Number(t.createdAt) || 0,
      updatedAt: Number(t.updatedAt) || Number(t.createdAt) || 0
    };
    if (typeof t.carriedFrom === 'string' && /^\d{4}-\d{2}$/.test(t.carriedFrom)) o.carriedFrom = t.carriedFrom;
    if (isUuid(t.createdBy)) o.createdBy = t.createdBy;
    if (isUuid(t.assignedTo)) o.assignedTo = t.assignedTo;
    if (isUuid(t.updatedBy)) o.updatedBy = t.updatedBy;
    if (t.deleted) o.deleted = true;
    return o;
  }
  function fromServer(s){
    return normTask({
      title: s.title, note: s.note, date: s.date, status: s.status,
      createdAt: s.created_at, statusAt: s.status_at, updatedAt: s.updated_at,
      carriedFrom: s.carried_from, createdBy: s.created_by, assignedTo: s.assigned_to, updatedBy: s.updated_by,
      deleted: s.deleted
    });
  }
  function toServer(id, t){
    return {
      id: id, title: t.title, note: t.note || '', date: t.date, status: t.status,
      created_by: t.createdBy || null, assigned_to: t.assignedTo || null,
      created_at: t.createdAt || 0, status_at: t.statusAt || 0, updated_at: t.updatedAt || 0,
      carried_from: t.carriedFrom || null, deleted: !!t.deleted
    };
  }
  function normSettings(s){
    s = s || {};
    var o = JSON.parse(JSON.stringify(DEFAULTS));
    ['title','author','phone'].forEach(function(k){ if (typeof s[k] === 'string') o[k] = s[k].slice(0, 120); });
    if (s.inc && typeof s.inc === 'object') Object.keys(DEFAULT_INC).forEach(function(k){ if (typeof s.inc[k] === 'boolean') o.inc[k] = s.inc[k]; });
    if (typeof s.incDone === 'boolean') o.inc.done = s.incDone;
    if (typeof s.incPending === 'boolean') o.inc.pending = s.incPending;
    ['incNotes','incRate'].forEach(function(k){ if (typeof s[k] === 'boolean') o[k] = s[k]; });
    return o;
  }
  function uid(){
    try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, ''); } catch(e){}
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  function normTaskMap(src){
    var out = {};
    Object.keys(src || {}).forEach(function(id){
      if (!/^[A-Za-z0-9_~-]{1,80}$/.test(id)) return;
      var t = normTask(src[id]);
      if (t.title) out[id] = t;
    });
    return out;
  }

  /* older versions kept month archives apart: bring everything into one task map */
  function migrateOld(){
    try {
      var raw = localStorage.getItem(OLD_KEY);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return null;
      var tasks = Object.assign({}, o.tasks || {}), saved = {}, dismissed = {}, carried = {};
      Object.keys(o.archive || {}).forEach(function(m){
        var a = o.archive[m] || {};
        Object.assign(tasks, a.tasks || {});
        if (a.savedAt) saved[m] = a.savedAt;
        if (a.dismissed) dismissed[m] = true;
        if (a.carried) carried[m] = true;
      });
      return { v: 3, tasks: tasks, settings: o.settings, ui: o.ui, lastBackup: o.lastBackup, saved: saved, dismissed: dismissed, carried: carried };
    } catch(e){ return null; }
  }

  function load(){
    var p = null;
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) p = JSON.parse(raw);
    } catch(e){ state.canStore = false; }
    if (!p) p = migrateOld();
    if (!p || typeof p !== 'object') return;
    state.tasks = normTaskMap(p.tasks);
    state.outbox = {};
    Object.keys(p.outbox || {}).forEach(function(id){ if (state.tasks[id] || (p.outbox[id] && p.outbox[id].deleted)) state.outbox[id] = normTask(p.outbox[id]); });
    Object.keys(state.outbox).forEach(function(id){ if (state.tasks[id]) state.outbox[id] = state.tasks[id]; });
    state.settings = normSettings(p.settings);
    state.saved = p.saved || {}; state.dismissed = p.dismissed || {}; state.carried = p.carried || {}; state.seen = p.seen || {};
    if (p.stash && p.stash.tasks) state.stash = { tasks: normTaskMap(p.stash.tasks) };
    if (p.team && p.team.token && p.team.team && p.team.me){
      state.team = {
        token: String(p.team.token), team: p.team.team, me: p.team.me, members: Array.isArray(p.team.members) ? p.team.members : [],
        lastSync: p.team.lastSync || null, lastFull: Number(p.team.lastFull) || 0, push: !!p.team.push
      };
    }
    if (p.ui){
      if (['day','week','month'].indexOf(p.ui.period) >= 0) state.period = p.ui.period;
      else if (p.ui.period === 'all') state.period = 'month';
      if (STATUS[p.ui.newStatus]) state.newStatus = p.ui.newStatus;
      else if (p.ui.newDone) state.newStatus = 'done';
      if (typeof p.ui.newAssign === 'string') state.newAssign = p.ui.newAssign;
      if (['all','mine','byme'].indexOf(p.ui.view) >= 0) state.view = p.ui.view;
      state.tipHidden = !!p.ui.tipHidden;
      state.nudgeHidden = !!p.ui.nudgeHidden;
      state.setup.hidden = !!p.ui.setupHidden;
    }
    state.lastBackup = p.lastBackup || null;
    var cutoff = Date.now() - 60 * 864e5;
    Object.keys(state.seen).forEach(function(id){ if (state.seen[id] < cutoff) delete state.seen[id]; });
  }
  function save(){
    try {
      var t = state.team;
      localStorage.setItem(KEY, JSON.stringify({
        v: 3, tasks: state.tasks, outbox: state.outbox, settings: state.settings, lastBackup: state.lastBackup,
        saved: state.saved, dismissed: state.dismissed, carried: state.carried, seen: state.seen, stash: state.stash,
        team: t ? { token: t.token, team: t.team, me: t.me, members: t.members, lastSync: t.lastSync, lastFull: t.lastFull, push: t.push } : null,
        ui: { period: state.period, newStatus: state.newStatus, newAssign: state.newAssign, view: state.view, tipHidden: state.tipHidden, nudgeHidden: state.nudgeHidden, setupHidden: state.setup.hidden }
      }));
      if (!state.canStore){ state.canStore = true; renderSync(); }
    } catch(e){
      if (state.canStore){ state.canStore = false; renderSync(); toast('تعذّر الحفظ على الجهاز، احفظ نسخة احتياطية الآن'); }
    }
  }

  /* ---------- team helpers ---------- */
  function me(){ return state.team ? state.team.me : null; }
  function meId(){ return state.team ? state.team.me.id : null; }
  function member(id){
    if (!state.team || !id) return null;
    for (var i = 0; i < state.team.members.length; i++) if (state.team.members[i].id === id) return state.team.members[i];
    return null;
  }
  function memberName(id){ var m = member(id); return m ? m.name : 'عضو سابق'; }
  function activeMembers(){ return state.team ? state.team.members.filter(function(m){ return !m.removed; }) : []; }
  function codeFmt(c){ c = String(c || ''); return c.length === 6 ? c.slice(0, 3) + '-' + c.slice(3) : c; }
  function appUrl(){ return location.origin + location.pathname.replace(/index\.html$/, ''); }

  /* ---------- task changes ---------- */
  function readOnlyDate(date){ return date < monthStart(curMonth()); }
  function commit(id, t){
    state.tasks[id] = t;
    if (state.team){ state.outbox[id] = t; scheduleSync(500); }
    delete state.fresh[id];
    save(); render(); updateBadge();
  }
  function addTask(fields){
    var now = Date.now();
    var t = Object.assign({ note: '', createdAt: now, statusAt: now, updatedAt: now }, fields);
    if (state.team){ t.createdBy = meId(); t.updatedBy = meId(); }
    commit(uid(), normTask(t));
  }
  function updateTask(id, patch){
    var prev = state.tasks[id];
    if (!prev) return;
    var now = Math.max(Date.now(), (prev.updatedAt || 0) + 1);
    var next = Object.assign({}, prev, patch, { updatedAt: now });
    if (patch.status && patch.status !== prev.status) next.statusAt = now;
    if ('assignedTo' in patch && !patch.assignedTo) delete next.assignedTo;
    if (state.team) next.updatedBy = meId();
    commit(id, normTask(next));
  }
  function removeTask(id){
    if (state.team){ updateTask(id, { deleted: true }); return; }
    delete state.tasks[id]; save(); render();
  }

  function viewOk(t){
    if (!state.team || state.view === 'all') return true;
    var mid = meId();
    if (state.view === 'mine') return t.assignedTo === mid;
    return t.createdBy === mid && !!t.assignedTo && t.assignedTo !== mid;
  }
  /* tasks in the shown period (and view): live ones editable, past-month ones read-only */
  function visible(){
    var r = rangeOf(state.period, state.anchor), out = [];
    Object.keys(state.tasks).forEach(function(id){
      var t = state.tasks[id];
      if (t.deleted || t.date < r.start || t.date > r.end || !viewOk(t)) return;
      out.push({ id: id, t: t, ro: readOnlyDate(t.date) });
    });
    out.sort(function(a, b){ return a.t.date < b.t.date ? -1 : a.t.date > b.t.date ? 1 : (a.t.createdAt - b.t.createdAt); });
    var by = {}; SCREEN_ORDER.forEach(function(k){ by[k] = []; });
    out.forEach(function(e){ by[e.t.status].push(e); });
    by.all = out;
    return by;
  }
  function rangeEditable(){ return rangeOf(state.period, state.anchor).end >= monthStart(curMonth()); }
  function monthTasks(m){
    var out = [];
    Object.keys(state.tasks).forEach(function(id){ var t = state.tasks[id]; if (!t.deleted && monthOf(t.date) === m) out.push({ id: id, t: t }); });
    return out;
  }
  function pastMonths(){
    var cur = curMonth(), set = {};
    Object.keys(state.tasks).forEach(function(id){ var t = state.tasks[id]; if (!t.deleted){ var m = monthOf(t.date); if (m < cur) set[m] = true; } });
    return Object.keys(set).sort().reverse();
  }
  function monthStats(entries){
    var c = { total: entries.length }; SCREEN_ORDER.forEach(function(k){ c[k] = 0; });
    entries.forEach(function(e){ c[e.t.status]++; });
    c.rate = c.total ? Math.round(c.done * 100 / c.total) : 0;
    return c;
  }
  function carriedAlready(m){
    if (state.carried[m]) return true;
    var cur = curMonth();
    return Object.keys(state.tasks).some(function(id){ var t = state.tasks[id]; return t.carriedFrom === m && monthOf(t.date) === cur; });
  }

  /* ---------- sync with the team ---------- */
  function rpc(fn, args){
    return fetch(CONFIG.url + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': CONFIG.key, 'Authorization': 'Bearer ' + CONFIG.key },
      body: JSON.stringify(args || {})
    }).then(function(r){
      return r.text().then(function(txt){
        var data = null;
        try { data = txt ? JSON.parse(txt) : null; } catch(e){}
        if (!r.ok){
          var err = new Error((data && data.message) || ('http_' + r.status));
          err.code = (data && data.message) || ('http_' + r.status);
          throw err;
        }
        return data;
      });
    }, function(){
      var err = new Error('offline'); err.code = 'offline'; throw err;
    });
  }
  function callNotify(team){
    try {
      fetch(CONFIG.url + '/functions/v1/notify', {
        method: 'POST', keepalive: true,
        headers: { 'Content-Type': 'application/json', 'apikey': CONFIG.key },
        body: JSON.stringify({ token: team.token })
      }).catch(function(){});
    } catch(e){}
  }

  var syncTimer = null;
  function scheduleSync(ms){ clearTimeout(syncTimer); syncTimer = setTimeout(function(){ syncNow(); }, ms == null ? 400 : ms); }
  function flush(team){
    var ids = Object.keys(state.outbox);
    if (!ids.length) return Promise.resolve();
    var batch = ids.slice(0, 200).map(function(id){ return { id: id, t: state.outbox[id] }; });
    return rpc('push_tasks', { p_token: team.token, p_tasks: batch.map(function(x){ return toServer(x.id, x.t); }) }).then(function(r){
      if (state.team !== team) return;
      batch.forEach(function(x){ if (state.outbox[x.id] === x.t) delete state.outbox[x.id]; });
      save();
      if (r && r.pending_notifications > 0) callNotify(team);
      if (ids.length > batch.length) return flush(team);
    });
  }
  function syncNow(opts){
    opts = opts || {};
    if (!state.team) return Promise.resolve();
    if (state.sync.busy){ state.sync.again = true; return state.sync.p; }
    var team = state.team;
    state.sync.busy = true;
    var p = flush(team).then(function(){
      if (state.team !== team) return;
      var full = !!opts.full || !team.lastSync || (Date.now() - (team.lastFull || 0) > 6 * 3600e3);
      var since = full ? null : new Date(new Date(team.lastSync).getTime() - 60000).toISOString();
      return rpc('get_state', { p_token: team.token, p_since: since }).then(function(s){
        if (state.team === team && s) applyState(s, full);
      });
    }).then(function(){
      state.sync.error = null; state.sync.lastOk = Date.now(); state.online = true;
    }, function(e){
      handleSyncError(e, team);
    }).then(function(){
      state.sync.busy = false;
      save(); render();
      if (state.pendingOpen && state.tasks[state.pendingOpen]) openTask(state.pendingOpen);
      if (state.sync.again){ state.sync.again = false; scheduleSync(150); }
    });
    state.sync.p = p;
    return p;
  }
  function applyState(s, full){
    var team = state.team;
    var firstSync = !team.lastSync;
    if (s.team) team.team = s.team;
    if (s.me) team.me = s.me;
    if (Array.isArray(s.members)) team.members = s.members;
    team.push = !!s.push;
    var got = {}, fresh = [], mid = team.me.id;
    (s.tasks || []).forEach(function(st){
      got[st.id] = true;
      if (state.outbox[st.id]) return;
      var t = fromServer(st), prev = state.tasks[st.id];
      if (t.deleted){ delete state.tasks[st.id]; return; }
      state.tasks[st.id] = t;
      if (t.assignedTo === mid && t.updatedBy !== mid && t.status !== 'done' && !state.seen[st.id] && (!prev || prev.assignedTo !== mid)) fresh.push(st.id);
    });
    if (full) Object.keys(state.tasks).forEach(function(id){ if (!got[id] && !state.outbox[id]) delete state.tasks[id]; });
    team.lastSync = s.server_time || new Date().toISOString();
    if (full) team.lastFull = Date.now();
    /* a device that just joined does not need month-end reminders for months it never worked in */
    if (firstSync) pastMonths().forEach(function(m){ if (!state.saved[m]) state.dismissed[m] = true; });
    if (fresh.length){
      fresh.forEach(function(id){ state.seen[id] = Date.now(); });
      if (!firstSync) announce(fresh);
    }
    if (state.editing && !state.tasks[state.editing]){ state.editing = null; state.draft = null; }
    if (state.picking && !state.tasks[state.picking]) state.picking = null;
    updateBadge();
  }
  function announce(ids){
    ids.forEach(function(id){ state.fresh[id] = true; });
    var t = state.tasks[ids[0]];
    if (ids.length === 1 && t) toast('لديك مهمة جديدة من ' + memberName(t.createdBy) + ': ' + t.title);
    else toast('وصلتك ' + nTasks(ids.length) + ' جديدة');
  }
  function handleSyncError(e, team){
    var code = e && e.code;
    if (code === 'not_member'){ if (state.team === team) leaveLocal('removed'); return; }
    if (code === 'offline'){ state.online = false; state.sync.error = null; return; }
    state.sync.error = code || 'error';
  }
  function leaveLocal(reason){
    rtClose();
    state.team = null;
    state.outbox = {};
    state.tasks = state.stash ? state.stash.tasks : {};
    state.stash = null;
    state.view = 'all'; state.newAssign = ''; state.fresh = {}; state.confirm = null;
    state.setup.step = 'choose'; state.setup.hidden = false; state.setup.err = '';
    resetRowUI();
    save(); render(); updateBadge();
    toast(reason === 'removed' ? 'أُخرج هذا الجهاز من الفريق، يمكنك الانضمام من جديد بالكود' : 'غادرت الفريق على هذا الجهاز');
  }

  /* live change pings (Supabase Realtime broadcast), with polling as a fallback */
  var rt = { ws: null, ref: 0, joinRef: null, joined: false, hb: null, retry: 0, reconnect: null };
  function rtConnect(){
    if (!CONFIG.realtime || !state.team || !('WebSocket' in window) || document.hidden) return;
    if (rt.ws && (rt.ws.readyState === 0 || rt.ws.readyState === 1)) return;
    clearTimeout(rt.reconnect);
    var topic = 'realtime:team-' + state.team.team.id, ws;
    try { ws = new WebSocket(CONFIG.url.replace(/^http/, 'ws') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(CONFIG.key) + '&vsn=1.0.0'); }
    catch(e){ return; }
    rt.ws = ws; rt.joined = false;
    ws.onopen = function(){
      rt.joinRef = String(++rt.ref);
      ws.send(JSON.stringify({ topic: topic, event: 'phx_join', ref: rt.joinRef, join_ref: rt.joinRef,
        payload: { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, private: false }, access_token: CONFIG.key } }));
      clearInterval(rt.hb);
      rt.hb = setInterval(function(){ if (ws.readyState === 1) ws.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++rt.ref) })); }, 25000);
    };
    ws.onmessage = function(e){
      var m; try { m = JSON.parse(e.data); } catch(x){ return; }
      if (m.event === 'phx_reply' && m.ref === rt.joinRef){
        rt.joined = !!(m.payload && m.payload.status === 'ok');
        if (rt.joined){ rt.retry = 0; scheduleSync(100); }
      } else if (m.topic === topic && m.event === 'broadcast'){
        scheduleSync(250);
      }
    };
    ws.onclose = function(){
      clearInterval(rt.hb); rt.joined = false;
      if (rt.ws === ws) rt.ws = null;
      if (state.team && !document.hidden){
        var d = Math.min(60000, 2000 * Math.pow(2, rt.retry++));
        rt.reconnect = setTimeout(rtConnect, d);
      }
    };
    ws.onerror = function(){ try { ws.close(); } catch(x){} };
  }
  function rtClose(){
    clearTimeout(rt.reconnect); clearInterval(rt.hb);
    if (rt.ws){ var ws = rt.ws; rt.ws = null; try { ws.close(); } catch(e){} }
    rt.joined = false;
  }
  setInterval(function(){
    if (!state.team || document.hidden) return;
    var gap = Date.now() - state.sync.lastOk;
    if (Object.keys(state.outbox).length || !rt.joined || gap > 120000) syncNow();
  }, 20000);

  /* ---------- notifications ---------- */
  function b64uToBytes(s){
    var b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
    var out = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
    return out;
  }
  function pushCapable(){ return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && location.protocol === 'https:'; }
  function pushStatus(){
    if (!state.team) return 'none';
    var perm = ('Notification' in window) ? Notification.permission : 'default';
    if (state.team.push && perm === 'granted') return 'on';
    if (isIOS && !standalone) return 'install';
    if (!pushCapable()) return 'unsupported';
    if (perm === 'denied') return 'denied';
    return 'off';
  }
  function subscribe(){
    return navigator.serviceWorker.ready.then(function(reg){
      return reg.pushManager.getSubscription().then(function(s){
        return s || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(CONFIG.vapid) });
      });
    }).then(function(sub){
      var team = state.team;
      if (!team) return;
      return rpc('set_push', { p_token: team.token, p_sub: JSON.parse(JSON.stringify(sub)) }).then(function(){ team.push = true; save(); });
    });
  }
  function enablePush(){
    var st = pushStatus();
    if (st === 'install'){ toast('ثبّت التطبيق على الشاشة الرئيسية أولاً، ثم افتحه من الأيقونة وفعّل الإشعارات'); return; }
    if (st === 'unsupported'){ toast('هذا المتصفح لا يدعم الإشعارات'); return; }
    if (st === 'denied'){ toast('الإشعارات مرفوضة، فعّلها من إعدادات الجهاز لهذا التطبيق'); return; }
    var ask;
    try { ask = Notification.requestPermission(); } catch(e){ ask = null; }
    Promise.resolve(ask).then(function(perm){
      perm = perm || Notification.permission;
      if (perm !== 'granted'){ toast('لم تُفعَّل الإشعارات'); render(); return; }
      return subscribe().then(function(){ render(); toast('فُعّلت الإشعارات على هذا الجهاز'); });
    }).catch(function(e){
      render();
      toast(e && e.code === 'offline' ? 'تحتاج اتصالاً بالإنترنت لتفعيل الإشعارات' : 'تعذّر تفعيل الإشعارات، حاول مرة أخرى');
    });
  }
  function refreshPush(){
    if (!state.team || !pushCapable() || Notification.permission !== 'granted' || state.team.push) return;
    subscribe().then(render, function(){});
  }
  function updateBadge(){
    if (!('setAppBadge' in navigator)) return;
    try {
      if (!state.team){ navigator.clearAppBadge && navigator.clearAppBadge(); return; }
      var mid = meId(), n = 0;
      Object.keys(state.tasks).forEach(function(id){ var t = state.tasks[id]; if (!t.deleted && t.assignedTo === mid && t.status !== 'done' && !readOnlyDate(t.date)) n++; });
      if (n) navigator.setAppBadge(n).catch(function(){}); else navigator.clearAppBadge().catch(function(){});
    } catch(e){}
  }

  /* ---------- rendering ---------- */
  function renderSync(){
    var el = $('#sync'), txt, st = 'wait', pending = Object.keys(state.outbox).length;
    if (!state.canStore){ txt = 'الحفظ على الجهاز غير متاح، احفظ نسخة احتياطية'; st = 'warn'; }
    else if (state.team){
      if (!state.online){ txt = pending ? 'دون اتصال · ' + nTasks(pending) + ' بانتظار الإرسال حين يعود الإنترنت' : 'دون اتصال · تُحفظ تغييراتك وتُرسل لاحقاً'; st = 'warn'; }
      else if (state.sync.error){ txt = 'تعذّر الاتصال بالفريق، سأعيد المحاولة تلقائياً'; st = 'warn'; }
      else if (pending){ txt = 'جارٍ إرسال ' + nTasks(pending) + ' إلى الفريق'; }
      else if (state.sync.lastOk){ txt = 'متصل بالفريق · آخر تحديث ' + fmtTime(state.sync.lastOk); st = 'ready'; }
      else txt = 'جارٍ الاتصال بالفريق';
    }
    else if (!('serviceWorker' in navigator) || location.protocol === 'file:'){ txt = 'المهام محفوظة على هذا الجهاز'; st = 'ready'; }
    else if (state.offlineReady){ txt = state.online ? 'محفوظة على هذا الجهاز · يعمل دون إنترنت' : 'دون اتصال الآن · كل شيء يعمل'; st = 'ready'; }
    else txt = 'المهام محفوظة على هذا الجهاز · جارٍ تجهيزه للعمل دون إنترنت';
    el.dataset.state = st;
    $('#sync-text').textContent = txt;
    var tl = $('#team-line');
    if (state.team){
      tl.hidden = false;
      tl.innerHTML = 'فريق <b>' + esc(state.team.team.name) + '</b> · أنت <b>' + esc(state.team.me.name) + '</b> · ' + nMembers(activeMembers().length);
    } else tl.hidden = true;
  }
  function nMembers(n){ return n === 1 ? 'عضو واحد' : n === 2 ? 'عضوان' : n <= 10 ? n + ' أعضاء' : n + ' عضواً'; }

  function chipsHTML(current, act){
    return SCREEN_ORDER.map(function(k){
      return '<button type="button" class="chip" data-st="' + k + '" data-act="' + act + '" aria-pressed="' + (k === current) + '">' + STATUS[k].label + '</button>';
    }).join('');
  }
  function assignChipsHTML(current, act){
    var mid = meId();
    var list = [{ id: '', name: 'بدون تحديد' }, { id: mid, name: 'أنا' }].concat(activeMembers().filter(function(m){ return m.id !== mid; }));
    if (current && !list.some(function(m){ return m.id === current; })) list.push({ id: current, name: memberName(current) });
    return list.map(function(m){
      return '<button type="button" class="chip plain" data-act="' + act + '" data-m="' + esc(m.id) + '" aria-pressed="' + ((current || '') === m.id) + '">' + esc(m.name) + '</button>';
    }).join('');
  }

  function newTaskDate(){
    if (state.period === 'day') return state.anchor;
    var t = todayIso(), r = rangeOf(state.period, state.anchor), lo = r.start, ms = monthStart(curMonth());
    if (lo < ms) lo = ms;
    if (t < lo) return lo;
    if (t > r.end) return r.end;
    return t;
  }

  function renderPeriod(){
    document.querySelectorAll('#period-seg button').forEach(function(b){ b.setAttribute('aria-pressed', String(b.dataset.period === state.period)); });
    var r = rangeOf(state.period, state.anchor);
    var lbl = esc(periodTitle());
    if (state.period === 'day' && state.anchor === todayIso()) lbl += '<span class="tag today">اليوم</span>';
    if (r.end < monthStart(curMonth())) lbl += '<span class="tag arch">مؤرشف</span>';
    $('#plabel').innerHTML = lbl;
    $('#pick').value = state.anchor;
    $('#to-today').hidden = todayIso() >= r.start && todayIso() <= r.end;

    var editable = rangeEditable();
    $('#add-form').hidden = !editable;
    var ro = $('#ro-note');
    if (!editable){
      ro.hidden = false;
      ro.textContent = 'هذه الفترة من شهر مؤرشف، تُعرض للاطلاع وإرسال تقريرها فقط';
    } else if (r.start < monthStart(curMonth())){
      ro.hidden = false;
      ro.textContent = 'مهام الأيام السابقة لهذا الشهر مؤرشفة وتُعرض للاطلاع فقط';
    } else ro.hidden = true;

    if (editable){
      var addDate = newTaskDate(), hint = '';
      if (state.period !== 'day') hint = 'تُضاف بتاريخ ' + fmtDayShort(addDate);
      else if (addDate !== todayIso()) hint = 'تُضاف بتاريخ اليوم المعروض';
      $('#add-hint').hidden = !hint;
      $('#add-hint').textContent = hint;
      $('#new-status').innerHTML = chipsHTML(state.newStatus, 'new-status');
      $('#assign-wrap').hidden = !state.team;
      if (state.team){
        if (state.newAssign && !member(state.newAssign)) state.newAssign = '';
        $('#new-assign').innerHTML = assignChipsHTML(state.newAssign, 'new-assign');
      }
    }
  }

  function renderViews(){
    var v = $('#views');
    v.hidden = !state.team;
    if (!state.team) return;
    var r = rangeOf(state.period, state.anchor), mid = meId(), mine = 0, byme = 0;
    Object.keys(state.tasks).forEach(function(id){
      var t = state.tasks[id];
      if (t.deleted || t.date < r.start || t.date > r.end || t.status === 'done') return;
      if (t.assignedTo === mid) mine++;
      if (t.createdBy === mid && t.assignedTo && t.assignedTo !== mid) byme++;
    });
    $('#n-mine').textContent = mine; $('#n-byme').textContent = byme;
    v.querySelectorAll('button').forEach(function(b){ b.setAttribute('aria-pressed', String(b.dataset.view === state.view)); });
  }

  function renderSummary(v){
    var tot = v.all.length, rate = tot ? Math.round(v.done.length * 100 / tot) : 0;
    $('#rate').innerHTML = rate + '<small>%</small>';
    $('#bar').innerHTML = tot ? REPORT_ORDER.filter(function(k){ return v[k].length; }).map(function(k){
      return '<span data-st="' + k + '" style="flex-basis:calc(' + (v[k].length * 100 / tot).toFixed(3) + '% - 2px)"></span>';
    }).join('') : '';
    $('#counts').innerHTML = REPORT_ORDER.map(function(k){
      return '<span class="cnt" data-st="' + k + '"><i></i><b>' + v[k].length + '</b> ' + STATUS[k].label + '</span>';
    }).join('');
  }

  function ringHTML(st){
    return '<span class="ring">' + (STATUS[st].icon ? '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">' + STATUS[st].icon + '</svg>' : '') + '</span>';
  }

  function rowHTML(e){
    var id = e.id, t = e.t;
    var editing = !e.ro && state.editing === id, picking = !e.ro && state.picking === id;
    var meta = [];
    if (state.period !== 'day') meta.push('<span>' + esc(fmtDayShort(t.date)) + '</span>');
    if (state.team){
      var mid = meId();
      if (t.assignedTo) meta.push('<span class="who' + (t.assignedTo === mid ? ' me' : '') + '">' + (t.assignedTo === mid ? 'لك' : 'لـ ' + esc(memberName(t.assignedTo))) + '</span>');
      if (t.createdBy && t.createdBy !== mid) meta.push('<span class="who by">من ' + esc(memberName(t.createdBy)) + '</span>');
    }
    if (t.carriedFrom) meta.push('<span>مُرحّلة من ' + esc(monthOnly(t.carriedFrom)) + '</span>');
    if (t.note && t.note.trim()) meta.push('<span class="t-note">' + esc(t.note.trim()) + '</span>');
    var label = 'الحالة: ' + STATUS[t.status].label;
    return '<li class="task' + (state.fresh[id] ? ' is-new' : '') + '" data-st="' + t.status + '" data-id="' + esc(id) + '"' + (e.ro ? ' data-ro="1"' : '') + '>' +
      '<div class="task-row">' +
        '<button type="button" class="check" data-act="pick"' + (e.ro ? ' disabled' : '') + ' aria-expanded="' + picking + '" aria-label="' + esc(label + (e.ro ? '' : '، اضغط لتغييرها') + ': ' + t.title) + '">' + ringHTML(t.status) + '</button>' +
        '<div class="t-body"><p class="t-title">' + esc(t.title) + '</p>' + (meta.length ? '<p class="t-meta">' + meta.join('<span aria-hidden="true">·</span>') + '</p>' : '') + '</div>' +
        (e.ro ? '<span></span>' : '<button type="button" class="icon-btn ghost" data-act="edit" aria-expanded="' + editing + '" aria-label="تعديل: ' + esc(t.title) + '">' + ICON_EDIT + '</button>') +
      '</div>' +
      (picking ? '<div class="picker"><p>اختر حالة المهمة</p><div class="chips" role="group" aria-label="حالة المهمة">' + chipsHTML(t.status, 'set-status') + '</div></div>' : '') +
      (editing ? editorHTML(t) : '') +
    '</li>';
  }

  function editorHTML(t){
    var d = state.draft;
    var carry = t.status !== 'done' && t.date < todayIso();
    return '<div class="editor">' +
      '<div class="field"><label for="ed-title">المهمة</label><input id="ed-title" type="text" maxlength="300" data-draft="title" enterkeyhint="done" value="' + esc(d.title) + '"></div>' +
      '<div class="field"><label for="ed-note">ملاحظة <span class="opt">(اختيارية، مثل سبب عدم الإنجاز أو خلاصة الرد)</span></label><textarea id="ed-note" rows="2" maxlength="1000" data-draft="note">' + esc(d.note) + '</textarea></div>' +
      '<div class="field"><span class="lbl" id="ed-status-lbl">الحالة</span><div class="chips" role="group" aria-labelledby="ed-status-lbl">' + chipsHTML(d.status, 'ed-status') + '</div></div>' +
      (state.team ? '<div class="field"><span class="lbl" id="ed-assign-lbl">لمن المهمة؟</span><div class="chips" role="group" aria-labelledby="ed-assign-lbl">' + assignChipsHTML(d.assignedTo || '', 'ed-assign') + '</div></div>' : '') +
      '<div class="field ed-date"><label for="ed-date">التاريخ</label><input id="ed-date" type="date" data-draft="date" min="' + monthStart(curMonth()) + '" value="' + esc(d.date) + '"></div>' +
      '<div class="ed-actions">' +
        '<button type="button" class="btn primary" data-act="save">حفظ</button>' +
        '<button type="button" class="btn" data-act="cancel">إلغاء</button>' +
        (carry ? '<button type="button" class="btn" data-act="carry">ترحيل إلى اليوم</button>' : '') +
        '<button type="button" class="btn danger' + (state.confirmDel ? ' armed' : '') + '" data-act="delete">' + (state.confirmDel ? 'اضغط مرة أخرى للحذف' : 'حذف') + '</button>' +
      '</div>' +
    '</div>';
  }

  function emptyHTML(){
    var any = Object.keys(state.tasks).some(function(id){ return !state.tasks[id].deleted; });
    if (state.team && state.view !== 'all'){
      return '<div class="empty"><p class="empty-t">' + (state.view === 'mine' ? 'لا توجد مهام مسندة لك في هذه الفترة' : 'لم تُسند مهام لزملائك في هذه الفترة') + '</p><p class="empty-s">اختر (كل المهام) لترى مهام الفريق كلها.</p></div>';
    }
    if (any || !rangeEditable()){
      var where = { day: state.anchor === todayIso() ? 'اليوم' : 'هذا اليوم', week: 'هذا الأسبوع', month: 'هذا الشهر' }[state.period];
      return '<div class="empty"><p class="empty-t">لا توجد مهام في ' + where + '</p><p class="empty-s">' + (rangeEditable() ? 'اكتب مهمة في الحقل أعلاه لإضافتها، أو انتقل إلى فترة أخرى.' : 'لم تُسجَّل مهام في هذه الفترة.') + '</p></div>';
    }
    return '<div class="empty"><p class="empty-t">ابدأ سجلك</p><ol class="steps">' +
      '<li><span><b>اكتب المهمة</b> في الحقل أعلاه، واختر حالتها' + (state.team ? ' ولمن هي' : '') + '، ثم اضغط (إضافة).</span></li>' +
      '<li><span><b>اضغط الدائرة</b> بجانب أي مهمة لتغيير حالتها: قيد الإجراء، تم إرسال رسالة، تم الرد، أو تمت.</span></li>' +
      '<li><span><b>أرسل التقرير</b> عبر واتساب، أو انسخه، أو احفظه ملف Excel.</span></li>' +
    '</ol></div>';
  }

  function renderLists(v){
    var host = $('#lists');
    var ae = document.activeElement, fid = null, ss = null, se = null;
    if (ae && host.contains(ae) && ae.id){ fid = ae.id; try { ss = ae.selectionStart; se = ae.selectionEnd; } catch(e){} }
    if (!v.all.length){ host.innerHTML = emptyHTML(); return; }
    host.innerHTML = SCREEN_ORDER.filter(function(k){ return v[k].length; }).map(function(k){
      return '<section class="group" data-st="' + k + '" aria-labelledby="h-' + k + '"><h2 class="group-h" id="h-' + k + '">' + STATUS[k].label + ' <span class="pill">' + v[k].length + '</span></h2>' +
        '<ul class="tasks">' + v[k].map(rowHTML).join('') + '</ul></section>';
    }).join('');
    if (fid){
      var el = document.getElementById(fid);
      if (el){ el.focus({ preventScroll: true }); try { if (ss != null) el.setSelectionRange(ss, se); } catch(e){} }
    }
  }

  function viewLabel(){
    if (!state.team || state.view === 'all') return '';
    return state.view === 'mine' ? 'المهام المسندة إلى ' + state.team.me.name : 'المهام التي أسندها ' + state.team.me.name + ' لزملائه';
  }
  function reportText(v, opts){
    v = v || visible();
    opts = opts || {};
    var st = state.settings, L = [];
    var multi = opts.multi != null ? opts.multi : state.period !== 'day';
    var team = !!state.team;
    L.push('*' + (opts.title || (st.title || '').trim() || 'تقرير المهام') + '*');
    L.push(opts.line || periodLine());
    if (team && !opts.line) L.push('الفريق: ' + state.team.team.name);
    var vl = opts.line ? '' : viewLabel();
    if (vl) L.push(vl);
    var author = (st.author || '').trim() || (team ? state.team.me.name : '');
    if (author) L.push('المُعِد: ' + author);
    function item(e, i){
      var t = e.t, l = (i + 1) + '. ' + t.title, extra = [];
      if (multi) extra.push(fmtShort(t.date));
      if (team && t.assignedTo) extra.push('لـ ' + memberName(t.assignedTo));
      if (extra.length) l += ' (' + extra.join('، ') + ')';
      if (st.incNotes && t.note && t.note.trim()) l += '\n    ملاحظة: ' + t.note.trim().replace(/\s*\n\s*/g, ' ');
      return l;
    }
    var any = false;
    REPORT_ORDER.forEach(function(k){
      if (!st.inc[k] || !v[k].length) return;
      any = true;
      L.push(''); L.push('*' + STATUS[k].mark + ' ' + STATUS[k].report + ' (' + v[k].length + ')*');
      v[k].forEach(function(e, i){ L.push(item(e, i)); });
    });
    if (!any){ L.push(''); L.push('لا توجد مهام مسجّلة في هذه الفترة'); }
    var tot = v.all.length;
    if (st.incRate && tot){
      L.push(''); L.push('نسبة الإنجاز: ' + Math.round(v.done.length * 100 / tot) + '% (' + v.done.length + ' من ' + tot + ')');
    }
    return L.join('\n');
  }
  function phoneDigits(){ return (state.settings.phone || '').replace(/\D/g, '').replace(/^00/, ''); }
  function waHref(text, phone){
    var p = phone == null ? phoneDigits() : phone;
    if (isTouch) return 'whatsapp://send?' + (p ? 'phone=' + p + '&' : '') + 'text=' + encodeURIComponent(text);
    return 'https://wa.me/' + p + '?text=' + encodeURIComponent(text);
  }
  function waFormat(text){ return esc(text).replace(/\*([^*\n]+)\*/g, '<strong>$1</strong>'); }

  function renderReport(v){
    var text = reportText(v);
    $('#preview').innerHTML = waFormat(text);
    var href = waHref(text);
    $('#wa-link').href = href; $('#dock-wa').href = href;
    var p = phoneDigits();
    $('#wa-to').textContent = p ? ('يفتح واتساب على المحادثة مع الرقم ' + p + '، راجع الرسالة ثم اضغط إرسال') : 'يفتح واتساب لتختار جهة الاتصال أو المجموعة، ثم تراجع الرسالة وترسلها، وإن لم يكن هناك اتصال تُرسل حين يعود';
    $('#share-sub').textContent = state.team && state.view !== 'all' ? 'يُبنى التقرير من المهام المعروضة: ' + viewLabel() + '.' : 'يُبنى التقرير من مهام الفترة المعروضة.';
    if (!$('#copy-fallback').hidden) $('#copy-fallback').value = text;
  }

  function renderIncChecks(){
    var host = $('#inc-checks');
    if (host.dataset.built){
      REPORT_ORDER.forEach(function(k){ document.getElementById('inc-' + k).checked = !!state.settings.inc[k]; });
      $('#inc-notes').checked = !!state.settings.incNotes; $('#inc-rate').checked = !!state.settings.incRate;
      return;
    }
    host.dataset.built = '1';
    host.insertAdjacentHTML('beforeend', REPORT_ORDER.map(function(k){
      return '<label><input type="checkbox" id="inc-' + k + '" data-inc="' + k + '"' + (state.settings.inc[k] ? ' checked' : '') + '> ' + STATUS[k].label + '</label>';
    }).join('') +
      '<label><input type="checkbox" id="inc-notes"' + (state.settings.incNotes ? ' checked' : '') + '> الملاحظات</label>' +
      '<label><input type="checkbox" id="inc-rate"' + (state.settings.incRate ? ' checked' : '') + '> نسبة الإنجاز</label>');
  }

  /* team setup card: create a team, join by code, move personal tasks */
  var setupKey = '';
  function renderSetup(){
    var el = $('#team-setup'), s = state.setup;
    var show = (!state.team && !s.hidden) || (state.team && (s.step === 'migrate' || s.step === 'share'));
    if (!show){ el.hidden = true; setupKey = ''; return; }
    var key = [s.step, s.busy, s.err, s.peek ? s.peek.name : '', state.team ? state.team.team.code : ''].join('|');
    el.hidden = false;
    if (key === setupKey) return;
    setupKey = key;
    var busy = s.busy ? ' disabled' : '';
    var err = s.err ? '<p class="err" role="alert">' + esc(s.err) + '</p>' : '';
    var h = '';
    if (s.step === 'create'){
      h = '<h2>إنشاء فريق جديد</h2>' +
        '<form class="fields" id="f-create"><div class="field"><label for="st-team">اسم الفريق</label><input id="st-team" type="text" maxlength="80" placeholder="مثل: قسم التسليح" value="' + esc(s.teamName) + '"></div>' +
        '<div class="field"><label for="st-name">اسمك</label><input id="st-name" type="text" maxlength="60" placeholder="الاسم الذي يراه زملاؤك" value="' + esc(s.name) + '"></div>' + err +
        '<div class="row"><button type="submit" class="btn primary"' + busy + '>' + (s.busy ? 'جارٍ الإنشاء…' : 'إنشاء الفريق') + '</button><button type="button" class="btn" data-setup="back">رجوع</button></div></form>';
    } else if (s.step === 'join'){
      h = '<h2>الانضمام إلى فريق</h2><p>اكتب الكود الذي أرسله لك زميلك.</p>' +
        '<form class="fields" id="f-join"><div class="field"><label for="j-code">كود الفريق</label><input id="j-code" type="text" maxlength="9" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="ABC-123" value="' + esc(s.code) + '"></div>' + err +
        '<div class="row"><button type="submit" class="btn primary"' + busy + '>' + (s.busy ? 'جارٍ البحث…' : 'متابعة') + '</button><button type="button" class="btn" data-setup="back">رجوع</button></div></form>';
    } else if (s.step === 'pick'){
      var ms = (s.peek && s.peek.members) || [];
      h = '<h2>فريق ' + esc(s.peek.name) + '</h2>' +
        (ms.length ? '<p>إن كنت مسجلاً في الفريق من قبل، اضغط اسمك:</p><div class="chips">' + ms.map(function(m){ return '<button type="button" class="chip plain" data-setup="pick" data-m="' + esc(m.id) + '"' + busy + '>' + esc(m.name) + '</button>'; }).join('') + '</div>' : '') +
        '<form class="fields" id="f-pick"><div class="field"><label for="j-name">' + (ms.length ? 'أو اكتب اسمك إن كنت جديداً' : 'اسمك') + '</label><input id="j-name" type="text" maxlength="60" placeholder="الاسم الذي يراه زملاؤك" value="' + esc(s.joinName) + '"></div>' + err +
        '<div class="row"><button type="submit" class="btn primary"' + busy + '>' + (s.busy ? 'جارٍ الانضمام…' : 'انضمام') + '</button><button type="button" class="btn" data-setup="join">رجوع</button></div></form>';
    } else if (s.step === 'migrate'){
      h = '<h2>مهامك السابقة على هذا الجهاز</h2>' +
        '<p>سجّلت ' + nTasks(s.localCount) + ' قبل الانضمام، هل تنقلها إلى الفريق ليراها زملاؤك؟</p>' +
        '<div class="row"><button type="button" class="btn primary" data-setup="migrate-yes">نقلها إلى الفريق</button><button type="button" class="btn" data-setup="migrate-no">إبقاؤها خارج الفريق</button></div>' +
        '<p class="note sm">إن أبقيتها تبقى محفوظة في هذا الجهاز، وتعود إليك إذا غادرت الفريق.</p>';
    } else if (s.step === 'share'){
      h = '<h2>أُنشئ فريق ' + esc(state.team.team.name) + '</h2>' +
        '<p>أرسل هذا الكود لزملائك، وكل واحد يفتح التطبيق ويختار (الانضمام بكود):</p>' +
        '<div class="code-big" dir="ltr">' + esc(codeFmt(state.team.team.code)) + '</div>' +
        '<div class="row"><a class="btn wa" id="setup-wa" href="' + esc(waHref(inviteText(), '')) + '">إرسال الكود عبر واتساب</a><button type="button" class="btn" data-setup="copy-code">نسخ الكود</button><button type="button" class="btn" data-setup="done">تم</button></div>';
    } else {
      h = '<h2>شارك المهام مع زملاء القسم</h2>' +
        '<p>أنشئ فريقاً وأرسل كوده لزملائك، أو انضم إلى فريق أنشأه أحدهم، فتظهر المهام عند الجميع، ويصل إشعار لمن تُسند إليه مهمة.</p>' +
        '<div class="row"><button type="button" class="btn primary" data-setup="create">إنشاء فريق جديد</button><button type="button" class="btn" data-setup="join">الانضمام بكود</button><button type="button" class="btn" data-setup="hide">لاحقاً</button></div>';
    }
    el.innerHTML = h;
  }
  function inviteText(){
    if (!state.team) return '';
    return 'انضم إلى فريق (' + state.team.team.name + ') في تطبيق سجل المهام:\n1. افتح الرابط: ' + appUrl() + '\n2. اختر (الانضمام بكود) واكتب الكود: ' + codeFmt(state.team.team.code);
  }

  function renderNudge(){
    var el = $('#push-nudge'), st = pushStatus();
    var show = state.team && !state.nudgeHidden && (st === 'off' || st === 'install') && state.setup.step !== 'migrate' && state.setup.step !== 'share';
    if (!show){ el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = st === 'install'
      ? '<p><b>لتصلك الإشعارات:</b> ثبّت التطبيق على الشاشة الرئيسية من زر المشاركة في Safari، ثم افتحه من الأيقونة وفعّل الإشعارات.</p><button type="button" class="icon-btn" data-nudge="hide" aria-label="إخفاء"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>'
      : '<p><b>فعّل الإشعارات</b> ليصلك تنبيه حين يسند لك زميل مهمة، وحين تُنجز مهمة أسندتها.</p><button type="button" class="btn primary sm" data-nudge="enable">تفعيل الإشعارات</button><button type="button" class="icon-btn" data-nudge="hide" aria-label="إخفاء"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
  }

  function renderTeamPanel(){
    var el = $('#team-panel');
    el.hidden = false;
    if (!state.team){
      el.innerHTML = '<h2 id="team-h">فريق القسم</h2><p class="note">هذا الجهاز غير مرتبط بفريق، والمهام محفوظة عليه وحده.</p>' +
        '<div class="row-btns"><button type="button" class="btn" data-team="open-create">إنشاء فريق</button><button type="button" class="btn" data-team="open-join">الانضمام بكود</button></div>';
      return;
    }
    var t = state.team, owner = !!t.me.is_owner, c = state.confirm, st = pushStatus();
    var pushTxt = {
      on: 'الإشعارات مفعّلة على هذا الجهاز',
      off: 'الإشعارات غير مفعّلة على هذا الجهاز',
      install: 'لتفعيل الإشعارات ثبّت التطبيق على الشاشة الرئيسية وافتحه من الأيقونة',
      denied: 'الإشعارات مرفوضة، فعّلها من إعدادات الجهاز لهذا التطبيق',
      unsupported: 'هذا المتصفح لا يدعم الإشعارات، وتظهر المهام الجديدة عند فتح التطبيق'
    }[st] || '';
    el.innerHTML = '<h2 id="team-h">فريق ' + esc(t.team.name) + '</h2>' +
      '<div class="field"><span class="lbl">كود الانضمام</span><div class="code-row"><span class="code" dir="ltr">' + esc(codeFmt(t.team.code)) + '</span></div></div>' +
      '<div class="row-btns"><a class="btn wa" id="team-wa" href="' + esc(waHref(inviteText(), '')) + '">دعوة عبر واتساب</a><button type="button" class="btn" data-team="copy-code">نسخ الكود</button></div>' +
      (owner ? '<div class="row-btns"><button type="button" class="btn' + (c === 'rotate' ? ' danger armed' : '') + '" data-team="rotate">' + (c === 'rotate' ? 'اضغط مرة أخرى لتغيير الكود' : 'تغيير الكود') + '</button></div><p class="note sm">بعد تغيير الكود لا يعمل القديم، ويبقى الأعضاء الحاليون في الفريق.</p>' : '') +
      '<div class="field"><span class="lbl">الأعضاء</span><ul class="members">' + activeMembers().map(function(m){
        var self = m.id === t.me.id;
        var sub = [self ? 'أنت' : '', m.is_owner ? 'منشئ الفريق' : ''].filter(Boolean).join(' · ');
        var btn = owner && !self ? '<button type="button" class="btn sm' + (c === 'remove:' + m.id ? ' danger armed' : '') + '" data-team="remove" data-m="' + esc(m.id) + '">' + (c === 'remove:' + m.id ? 'تأكيد الإزالة' : 'إزالة') + '</button>' : '';
        return '<li><span class="nm">' + esc(m.name) + (sub ? '<span class="sub">' + sub + '</span>' : '') + '</span>' + btn + '</li>';
      }).join('') + '</ul></div>' +
      '<div class="push-state" data-on="' + (st === 'on' ? 1 : 0) + '"><i></i><span>' + esc(pushTxt) + '</span></div>' +
      (st === 'off' ? '<div class="row-btns"><button type="button" class="btn primary" data-team="push">تفعيل الإشعارات</button></div>' : '') +
      '<div class="row-btns"><button type="button" class="btn' + (c === 'leave' ? ' danger armed' : '') + '" data-team="leave">' + (c === 'leave' ? 'اضغط مرة أخرى للمغادرة' : 'مغادرة الفريق على هذا الجهاز') + '</button></div>';
  }

  function renderArchive(){
    var months = pastMonths();
    var host = $('#arch-list');
    if (!months.length){ host.innerHTML = '<li class="note sm" style="padding:4px 0">لا توجد أشهر مؤرشفة بعد، وأول أرشيف يظهر في ' + fmtLong(monthStart(nextMonth(curMonth()))) + '.</li>'; return; }
    host.innerHTML = months.map(function(m){
      var c = monthStats(monthTasks(m)), saved = state.saved[m];
      return '<li class="arch-item" data-m="' + m + '">' +
        '<p class="arch-name">' + monthName(m) + '</p>' +
        '<p class="arch-meta">' + nTasks(c.total) + ' · أُنجز ' + c.done + ' (' + c.rate + '%)</p>' +
        '<p class="arch-saved' + (saved ? '' : ' no') + '">' + (saved ? 'حُفظ ملفه في ' + fmtShort(isoOf(new Date(saved))) : 'لم يُحفظ ملفه في جهازك بعد') + '</p>' +
        '<div class="arch-btns"><button type="button" class="btn sm" data-arch="view">عرض</button><button type="button" class="btn sm" data-arch="save">حفظ الملف</button></div>' +
      '</li>';
    }).join('');
  }

  function renderBanner(){
    var el = $('#month-banner');
    var m = pastMonths().find(function(k){ return !state.saved[k] && !state.dismissed[k]; });
    if (!m){ el.hidden = true; el.innerHTML = ''; return; }
    var entries = monthTasks(m), c = monthStats(entries);
    var un = entries.filter(function(e){ return e.t.status !== 'done'; }).length;
    el.hidden = false;
    el.dataset.m = m;
    el.innerHTML =
      '<h2>انتهى شهر ' + monthName(m) + '</h2>' +
      '<p>أُرشفت مهامه (' + nTasks(c.total) + '، أُنجز منها ' + c.done + ')، وبدأ سجل ' + monthName(curMonth()) + ' من جديد، فاحفظ ملف الشهر في جهازك ليبقى عندك.</p>' +
      '<div class="row">' +
        '<button type="button" class="btn primary" data-banner="save">حفظ ملف ' + monthOnly(m) + ' في الجهاز</button>' +
        (un && !carriedAlready(m) && m === prevMonth(curMonth()) ? '<button type="button" class="btn" data-banner="carry">ترحيل غير المنجزة (' + un + ') إلى ' + monthOnly(curMonth()) + '</button>' : '') +
        '<button type="button" class="btn" data-banner="later">لاحقاً</button>' +
      '</div>' +
      '<p class="hint">بعد الضغط تظهر قائمة المشاركة، فاختر (حفظ في الملفات) ثم المجلد الذي تريده.</p>';
  }

  function renderBackup(){
    $('#backup-note').textContent = state.team
      ? 'مهام الفريق محفوظة في قاعدة البيانات المشتركة، والنسخة الاحتياطية تحفظ نسخة منها في ملف على جهازك.'
      : 'النسخة الاحتياطية تحفظ كل المهام في ملف واحد، وتستخدمها أيضاً لنقل السجل إلى جهاز آخر: احفظها هنا ثم استرجعها هناك.';
    $('#bk-last').textContent = state.lastBackup ? ('آخر نسخة احتياطية: ' + fmtLong(isoOf(new Date(state.lastBackup)))) : 'لم تُحفظ نسخة احتياطية بعد.';
  }

  function renderTip(){
    var show = !standalone && !state.tipHidden && (isIOS || !!deferredInstall);
    $('#install-tip').hidden = !show;
    $('#install-btn').hidden = !deferredInstall;
    if (deferredInstall && !isIOS) $('#install-text').innerHTML = '<b>ثبّته كتطبيق</b> ليظهر على الشاشة ويعمل دون إنترنت.';
  }

  function render(){
    var v = visible();
    renderSync(); renderSetup(); renderNudge(); renderBanner(); renderPeriod(); renderViews(); renderSummary(v); renderLists(v); renderReport(v);
    renderTeamPanel(); renderArchive(); renderBackup(); renderTip();
  }

  /* ---------- Excel ---------- */
  function workbook(entries, heading, sub){
    var S = Xlsx.S, team = !!state.team;
    entries = entries.slice().sort(function(a, b){ return a.t.date < b.t.date ? -1 : a.t.date > b.t.date ? 1 : a.t.createdAt - b.t.createdAt; });
    var head = ['م', 'التاريخ', 'اليوم', 'المهمة', 'الحالة'].concat(team ? ['المسؤول', 'أضافها'] : []).concat(['ملاحظات']);
    var rows = [{ ht: 24, cells: head.map(function(h){ return { v: h, s: S.header }; }) }];
    entries.forEach(function(e, i){
      var t = e.t, d = parse(t.date);
      var cells = [
        { v: i + 1, s: S.center },
        { v: d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear(), s: S.center },
        { v: DAYS[d.getDay()], s: S.center },
        { v: t.title + (t.carriedFrom ? ' (مُرحّلة من ' + monthOnly(t.carriedFrom) + ')' : ''), s: S.text },
        { v: STATUS[t.status].label, s: S.st[t.status] }
      ];
      if (team) cells.push({ v: t.assignedTo ? memberName(t.assignedTo) : '', s: S.center }, { v: t.createdBy ? memberName(t.createdBy) : '', s: S.center });
      cells.push({ v: t.note || '', s: S.text });
      rows.push({ cells: cells });
    });
    var lastCol = String.fromCharCode(64 + head.length);
    var tasksSheet = { name: 'المهام', cols: [6, 13, 12, 52, 18].concat(team ? [16, 16] : []).concat([42]), rows: rows, freeze: 1, autoFilter: 'A1:' + lastCol + Math.max(1, rows.length), tab: true };

    var c = monthStats(entries);
    var srows = [
      { ht: 30, cells: [{ v: heading, s: S.title }, { v: '' }] },
      { cells: [{ v: sub, s: S.sub }, { v: '' }] },
      { cells: [{ v: '' }, { v: '' }] },
      { cells: [{ v: 'إجمالي المهام', s: S.label }, { v: c.total, s: S.num }] }
    ];
    REPORT_ORDER.forEach(function(k){ srows.push({ cells: [{ v: STATUS[k].label, s: S.st[k] }, { v: c[k], s: S.num }] }); });
    srows.push({ cells: [{ v: 'نسبة الإنجاز', s: S.label }, { v: c.total ? Math.round(c.done * 1000 / c.total) / 1000 : 0, s: S.pct }] });
    if (team) srows.push({ cells: [{ v: 'الفريق', s: S.label }, { v: state.team.team.name, s: S.num }] });
    var author = (state.settings.author || '').trim() || (team ? state.team.me.name : '');
    if (author) srows.push({ cells: [{ v: 'المُعِد', s: S.label }, { v: author, s: S.num }] });
    srows.push({ cells: [{ v: 'تاريخ الحفظ', s: S.label }, { v: fmtLong(todayIso()), s: S.num }] });
    var sumSheet = { name: 'الملخص', cols: [26, 30], rows: srows, merges: ['A1:B1', 'A2:B2'] };
    return Xlsx.build([tasksSheet, sumSheet]);
  }

  /* ---------- settings inputs ---------- */
  var FIELDS = { 's-title': 'title', 's-author': 'author', 's-phone': 'phone' };
  function applySettings(){
    Object.keys(FIELDS).forEach(function(id){ document.getElementById(id).value = state.settings[FIELDS[id]] || ''; });
    renderIncChecks();
  }
  var saveTimer = null;
  function saveSoon(){ clearTimeout(saveTimer); saveTimer = setTimeout(save, 400); }
  Object.keys(FIELDS).forEach(function(id){
    document.getElementById(id).addEventListener('input', function(e){ state.settings[FIELDS[id]] = e.target.value; renderReport(visible()); saveSoon(); });
  });
  $('#inc-checks').addEventListener('change', function(e){
    var el = e.target; if (!el || el.type !== 'checkbox') return;
    if (el.dataset.inc) state.settings.inc[el.dataset.inc] = el.checked;
    else if (el.id === 'inc-notes') state.settings.incNotes = el.checked;
    else if (el.id === 'inc-rate') state.settings.incRate = el.checked;
    renderReport(visible()); save();
  });

  /* ---------- toast ---------- */
  var toastTimer = null;
  function toast(msg){
    var t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function(){ t.classList.remove('show'); }, 3200);
  }
  function copyText(text, okMsg){
    try {
      if (navigator.clipboard && navigator.clipboard.writeText){
        return navigator.clipboard.writeText(text).then(function(){ toast(okMsg); return true; }, function(){ return false; });
      }
    } catch(e){}
    return Promise.resolve(false);
  }

  /* ---------- period & view controls ---------- */
  function resetRowUI(){ state.editing = null; state.draft = null; state.picking = null; state.confirmDel = false; }
  $('#period-seg').addEventListener('click', function(e){
    var b = e.target.closest('button[data-period]'); if (!b) return;
    state.period = b.dataset.period; resetRowUI(); save(); render();
  });
  $('#views').addEventListener('click', function(e){
    var b = e.target.closest('button[data-view]'); if (!b) return;
    state.view = b.dataset.view; resetRowUI(); save(); render();
  });
  function shift(dir){
    var p = state.period;
    if (p === 'day') state.anchor = addDays(state.anchor, dir);
    else if (p === 'week') state.anchor = addDays(state.anchor, 7 * dir);
    else { var d = parse(state.anchor); state.anchor = isoOf(new Date(d.getFullYear(), d.getMonth() + dir, 1)); }
    resetRowUI(); render();
  }
  $('#prev').addEventListener('click', function(){ shift(-1); });
  $('#next').addEventListener('click', function(){ shift(1); });
  $('#to-today').addEventListener('click', function(){ state.anchor = todayIso(); resetRowUI(); render(); });
  var pick = $('#pick');
  pick.addEventListener('click', function(){ try { if (pick.showPicker) pick.showPicker(); } catch(e){} });
  pick.addEventListener('change', function(){ if (validIso(pick.value)){ state.anchor = pick.value; resetRowUI(); render(); } });

  /* ---------- add ---------- */
  $('#new-status').addEventListener('click', function(e){
    var b = e.target.closest('button[data-st]'); if (!b) return;
    state.newStatus = b.dataset.st; save();
    this.querySelectorAll('button').forEach(function(x){ x.setAttribute('aria-pressed', String(x === b)); });
  });
  $('#new-assign').addEventListener('click', function(e){
    var b = e.target.closest('button[data-m]'); if (!b) return;
    state.newAssign = b.dataset.m; save();
    this.querySelectorAll('button').forEach(function(x){ x.setAttribute('aria-pressed', String(x === b)); });
  });
  $('#add-form').addEventListener('submit', function(e){
    e.preventDefault();
    if (!rangeEditable()) return;
    var inp = $('#new-title'), title = inp.value.trim();
    if (!title){ inp.focus(); return; }
    var fields = { title: title.slice(0, 300), date: newTaskDate(), status: state.newStatus };
    if (state.team && state.newAssign && member(state.newAssign)) fields.assignedTo = state.newAssign;
    addTask(fields);
    if (fields.assignedTo && fields.assignedTo !== meId()){
      toast('أُسندت إلى ' + memberName(fields.assignedTo) + '، وسيصله إشعار');
      state.newAssign = ''; save(); renderPeriod();
    }
    inp.value = '';
    inp.focus();
  });

  /* ---------- list interactions ---------- */
  var lists = $('#lists');
  lists.addEventListener('click', function(e){
    var b = e.target.closest('[data-act]'); if (!b) return;
    var li = b.closest('li[data-id]'); if (!li || li.dataset.ro) return;
    var id = li.dataset.id, t = state.tasks[id]; if (!t) return;
    var act = b.dataset.act;
    if (act === 'pick'){
      state.picking = state.picking === id ? null : id;
      if (state.picking){ state.editing = null; state.draft = null; }
      if (state.fresh[id]){ delete state.fresh[id]; }
      render();
    } else if (act === 'set-status'){
      state.picking = null;
      if (b.dataset.st !== t.status){ updateTask(id, { status: b.dataset.st }); toast('الحالة الآن: ' + STATUS[b.dataset.st].label); }
      else render();
    } else if (act === 'edit'){
      if (state.editing === id){ resetRowUI(); render(); return; }
      state.editing = id; state.picking = null; state.confirmDel = false;
      state.draft = { title: t.title, note: t.note || '', date: t.date, status: t.status, assignedTo: t.assignedTo || '' };
      render();
      var f = document.getElementById('ed-title');
      if (f && !isTouch){ f.focus(); try { f.setSelectionRange(f.value.length, f.value.length); } catch(err){} }
    } else if (act === 'ed-status'){
      state.draft.status = b.dataset.st; render();
    } else if (act === 'ed-assign'){
      state.draft.assignedTo = b.dataset.m; render();
    } else if (act === 'cancel'){
      resetRowUI(); render();
    } else if (act === 'save'){
      saveEdit(id, t);
    } else if (act === 'carry'){
      resetRowUI();
      updateTask(id, { date: todayIso() });
      toast('رُحّلت المهمة إلى اليوم');
    } else if (act === 'delete'){
      if (!state.confirmDel){ state.confirmDel = true; render(); return; }
      resetRowUI();
      removeTask(id);
      toast('حُذفت المهمة');
    }
  });
  function saveEdit(id, t){
    var d = state.draft, title = (d.title || '').trim();
    if (!title){ var f = document.getElementById('ed-title'); if (f) f.focus(); toast('اكتب اسم المهمة قبل الحفظ'); return; }
    var date = validIso(d.date) ? d.date : t.date;
    if (date < monthStart(curMonth())){ toast('اختر تاريخاً من ' + monthName(curMonth()) + '، فالأشهر السابقة مؤرشفة'); return; }
    var patch = { title: title.slice(0, 300), note: (d.note || '').trim().slice(0, 1000), date: date, status: d.status };
    if (state.team) patch.assignedTo = d.assignedTo && member(d.assignedTo) ? d.assignedTo : '';
    var reassigned = state.team && patch.assignedTo && patch.assignedTo !== (t.assignedTo || '') && patch.assignedTo !== meId();
    resetRowUI();
    updateTask(id, patch);
    if (reassigned) toast('أُسندت إلى ' + memberName(patch.assignedTo) + '، وسيصله إشعار');
  }
  lists.addEventListener('input', function(e){
    var k = e.target.dataset && e.target.dataset.draft;
    if (k && state.draft){ state.draft[k] = e.target.value; state.confirmDel = false; }
  });
  lists.addEventListener('keydown', function(e){
    if (!state.editing && !state.picking) return;
    if (e.key === 'Escape'){ resetRowUI(); render(); }
    else if (e.key === 'Enter' && e.target.id === 'ed-title'){ e.preventDefault(); var t = state.tasks[state.editing]; if (t) saveEdit(state.editing, t); }
  });

  function openTask(id){
    var t = state.tasks[id];
    if (!t || t.deleted){ state.pendingOpen = id; return; }
    state.pendingOpen = null;
    state.period = 'day'; state.anchor = t.date; state.view = 'all';
    resetRowUI(); render();
    var el = null;
    document.querySelectorAll('#lists li[data-id]').forEach(function(x){ if (x.dataset.id === id) el = x; });
    if (el){ el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('flash'); }
  }

  /* ---------- team setup & panel ---------- */
  function setupErr(e){
    var code = e && e.code;
    var msg = {
      offline: 'لا يوجد اتصال بالإنترنت، والانضمام إلى الفريق يحتاج اتصالاً مرة واحدة',
      bad_code: 'لم أجد فريقاً بهذا الكود، تأكد منه أو اطلب من زميلك الكود الجديد',
      bad_name: 'اكتب اسمك (حتى 60 حرفاً)',
      bad_team_name: 'اكتب اسم الفريق (حتى 80 حرفاً)',
      bad_member: 'هذا الاسم لم يعد في الفريق، اكتب اسمك من جديد',
      team_full: 'الفريق ممتلئ'
    }[code] || 'تعذّر الاتصال، حاول مرة أخرى';
    state.setup.busy = false; state.setup.err = msg; render();
  }
  function normCode(s){ return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function joined(r, after){
    state.team = { token: r.token, team: r.team, me: r.me, members: r.members || [], lastSync: null, lastFull: 0, push: false };
    state.setup.busy = false; state.setup.err = ''; state.setup.after = after; state.setup.peek = null;
    state.view = 'all'; state.newAssign = '';
    var localCount = Object.keys(state.tasks).filter(function(id){ return !state.tasks[id].deleted; }).length;
    if (localCount){ state.setup.step = 'migrate'; state.setup.localCount = localCount; }
    else finishJoin();
    save(); render();
  }
  function finishJoin(){
    state.setup.step = state.setup.after || null;
    state.setup.after = null;
    save(); render();
    if (state.setup.step !== 'share') toast('انضممت إلى فريق ' + state.team.team.name);
    startTeam();
  }
  function startTeam(){
    syncNow({ full: true });
    rtConnect();
    refreshPush();
  }
  function migrate(yes){
    var mid = meId();
    if (yes){
      Object.keys(state.tasks).forEach(function(id){
        var t = state.tasks[id];
        if (t.deleted){ delete state.tasks[id]; return; }
        var n = normTask(Object.assign({}, t, { createdBy: mid, updatedBy: mid, updatedAt: Math.max(Date.now(), t.updatedAt || 0) }));
        state.tasks[id] = n; state.outbox[id] = n;
      });
      toast('نُقلت ' + nTasks(Object.keys(state.outbox).length) + ' إلى الفريق');
    } else {
      state.stash = { tasks: state.tasks };
      state.tasks = {};
    }
    finishJoin();
  }
  $('#team-setup').addEventListener('input', function(e){
    var id = e.target.id, s = state.setup;
    if (id === 'st-team') s.teamName = e.target.value;
    else if (id === 'st-name') s.name = e.target.value;
    else if (id === 'j-code') s.code = e.target.value;
    else if (id === 'j-name') s.joinName = e.target.value;
  });
  $('#team-setup').addEventListener('submit', function(e){
    e.preventDefault();
    var s = state.setup;
    if (s.busy) return;
    if (e.target.id === 'f-create'){
      var tn = s.teamName.trim(), mn = s.name.trim();
      if (!tn){ s.err = 'اكتب اسم الفريق'; render(); return; }
      if (!mn){ s.err = 'اكتب اسمك'; render(); return; }
      s.busy = true; s.err = ''; render();
      rpc('create_team', { p_team_name: tn, p_member_name: mn }).then(function(r){ joined(r, 'share'); }, setupErr);
    } else if (e.target.id === 'f-join'){
      var code = normCode(s.code);
      if (code.length !== 6){ s.err = 'الكود من 6 خانات، مثل ABC-123'; render(); return; }
      s.busy = true; s.err = ''; render();
      rpc('peek_team', { p_code: code }).then(function(r){ s.busy = false; s.peek = r; s.code = codeFmt(code); s.step = 'pick'; render(); }, setupErr);
    } else if (e.target.id === 'f-pick'){
      var name = s.joinName.trim();
      if (!name){ s.err = 'اكتب اسمك أو اضغط اسمك من القائمة'; render(); return; }
      s.busy = true; s.err = ''; render();
      rpc('join_team', { p_code: normCode(s.code), p_name: name, p_member_id: null }).then(function(r){ joined(r, null); }, setupErr);
    }
  });
  $('#team-setup').addEventListener('click', function(e){
    var b = e.target.closest('[data-setup]'); if (!b) return;
    var s = state.setup, a = b.dataset.setup;
    if (a === 'create' || a === 'join'){ s.step = a; s.err = ''; s.busy = false; render(); var f = document.querySelector(a === 'create' ? '#st-team' : '#j-code'); if (f && !isTouch) f.focus(); }
    else if (a === 'back'){ s.step = 'choose'; s.err = ''; render(); }
    else if (a === 'hide'){ s.hidden = true; save(); render(); toast('تجد خيار الفريق في لوحة (فريق القسم)'); }
    else if (a === 'pick'){
      if (s.busy) return;
      s.busy = true; s.err = ''; render();
      rpc('join_team', { p_code: normCode(s.code), p_name: '', p_member_id: b.dataset.m }).then(function(r){ joined(r, null); }, setupErr);
    }
    else if (a === 'migrate-yes') migrate(true);
    else if (a === 'migrate-no') migrate(false);
    else if (a === 'copy-code') copyText(codeFmt(state.team.team.code), 'نُسخ الكود');
    else if (a === 'done'){ s.step = null; save(); render(); toast('جاهز، أضف أول مهمة للفريق'); }
  });
  function openSetup(step){
    state.setup.hidden = false; state.setup.step = step; state.setup.err = ''; save(); render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  $('#team-panel').addEventListener('click', function(e){
    var b = e.target.closest('[data-team]'); if (!b) return;
    var a = b.dataset.team, t = state.team;
    if (a === 'open-create') return openSetup('create');
    if (a === 'open-join') return openSetup('join');
    if (!t) return;
    if (a === 'copy-code'){ copyText(codeFmt(t.team.code), 'نُسخ الكود'); return; }
    if (a === 'push'){ enablePush(); return; }
    var key = a === 'remove' ? 'remove:' + b.dataset.m : a;
    if (state.confirm !== key){ state.confirm = key; render(); return; }
    state.confirm = null;
    if (a === 'rotate'){
      rpc('rotate_code', { p_token: t.token }).then(function(r){ if (state.team === t){ t.team = r.team; t.members = r.members; save(); render(); toast('الكود الجديد: ' + codeFmt(r.team.code)); } },
        function(e){ render(); toast(e.code === 'offline' ? 'تحتاج اتصالاً بالإنترنت لتغيير الكود' : 'تعذّر تغيير الكود'); });
    } else if (a === 'remove'){
      var name = memberName(b.dataset.m);
      rpc('remove_member', { p_token: t.token, p_member_id: b.dataset.m }).then(function(r){ if (state.team === t){ t.members = r.members; save(); render(); toast('أُزيل ' + name + ' من الفريق'); } },
        function(e){ render(); toast(e.code === 'offline' ? 'تحتاج اتصالاً بالإنترنت لإزالة عضو' : 'تعذّرت الإزالة'); });
    } else if (a === 'leave'){
      var pending = Object.keys(state.outbox).length;
      var go = function(){ rpc('leave_team', { p_token: t.token }).catch(function(){}); leaveLocal('left'); };
      if (pending) syncNow().then(go); else go();
    }
  });
  document.addEventListener('click', function(e){
    if (!state.confirm) return;
    if (e.target.closest('[data-team]')) return;
    state.confirm = null; renderTeamPanel();
  });
  $('#push-nudge').addEventListener('click', function(e){
    var b = e.target.closest('[data-nudge]'); if (!b) return;
    if (b.dataset.nudge === 'enable') enablePush();
    else { state.nudgeHidden = true; save(); render(); }
  });

  /* ---------- files ---------- */
  function deliverFile(name, blob){
    function download(){
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click();
      setTimeout(function(){ URL.revokeObjectURL(url); a.remove(); }, 2000);
    }
    if (isTouch && navigator.canShare){
      try {
        var file = new File([blob], name, { type: blob.type });
        if (navigator.canShare({ files: [file] })){
          return navigator.share({ files: [file] }).then(function(){ return true; }, function(e){
            if (e && e.name === 'AbortError') return false;
            download(); return true;
          });
        }
      } catch(e){}
    }
    download();
    return Promise.resolve(true);
  }
  function fileStamp(){
    var r = rangeOf(state.period, state.anchor);
    if (state.period === 'day') return r.start;
    if (state.period === 'month') return monthOnly(monthOf(r.start)) + '-' + r.start.slice(0, 4);
    return r.start + '_' + r.end;
  }
  function saveMonthFile(m){
    var entries = monthTasks(m);
    var blob = workbook(entries, 'سجل مهام شهر ' + monthName(m), 'من 1 ' + monthName(m) + ' إلى نهاية الشهر · ' + nTasks(entries.length));
    deliverFile('سجل-المهام-' + monthOnly(m) + '-' + m.slice(0, 4) + '.xlsx', blob).then(function(ok){
      if (!ok) return;
      state.saved[m] = Date.now(); save(); render();
      toast('جُهّز ملف ' + monthName(m));
    });
  }

  /* ---------- share & export ---------- */
  function copyReport(){
    var text = reportText();
    var fb = $('#copy-fallback');
    copyText(text, 'نُسخ التقرير، الصقه في واتساب').then(function(ok){
      if (ok) return;
      fb.hidden = false; fb.value = text;
      document.getElementById('share').scrollIntoView({ behavior: 'smooth', block: 'end' });
      fb.focus(); fb.select();
      toast('النص محدّد أدناه، انسخه يدوياً');
    });
  }
  $('#copy-btn').addEventListener('click', copyReport);
  $('#dock-copy').addEventListener('click', copyReport);
  $('#dock-more').addEventListener('click', function(){ document.getElementById('share').scrollIntoView({ behavior: 'smooth', block: 'start' }); });

  if (navigator.share){
    $('#share-btn').hidden = false;
    $('#share-btn').addEventListener('click', function(){ navigator.share({ text: reportText() }).catch(function(){}); });
  } else {
    $('#share-row').style.gridTemplateColumns = '1fr';
  }
  $('#dl-xlsx').addEventListener('click', function(){
    var v = visible();
    var sub = periodLine() + (viewLabel() ? ' · ' + viewLabel() : '');
    deliverFile('سجل-المهام-' + fileStamp() + '.xlsx', workbook(v.all, ((state.settings.title || '').trim() || 'تقرير المهام'), sub));
  });
  $('#dl-txt').addEventListener('click', function(){
    var blob = new Blob([reportText().replace(/\*([^*\n]+)\*/g, '$1')], { type: 'text/plain' });
    deliverFile('تقرير-المهام-' + fileStamp() + '.txt', blob);
  });

  /* ---------- month banner & archive panel ---------- */
  $('#month-banner').addEventListener('click', function(e){
    var b = e.target.closest('[data-banner]'); if (!b) return;
    var m = this.dataset.m;
    if (b.dataset.banner === 'save') saveMonthFile(m);
    else if (b.dataset.banner === 'later'){ state.dismissed[m] = true; save(); render(); toast('تجده في (أرشيف الأشهر) متى أردت حفظه'); }
    else if (b.dataset.banner === 'carry'){
      var cur = curMonth(), t0 = todayIso(), now = Date.now(), n = 0;
      monthTasks(m).forEach(function(e, i){
        var t = e.t;
        if (t.status === 'done') return;
        var nid = (e.id + '~' + cur).slice(-80);
        if (state.tasks[nid]) return;
        var copy = normTask({ title: t.title, note: t.note, date: t0, status: t.status, createdAt: now + i, statusAt: t.statusAt, updatedAt: now + i, carriedFrom: m,
          createdBy: t.createdBy || (state.team ? meId() : undefined), assignedTo: t.assignedTo, updatedBy: state.team ? meId() : undefined });
        state.tasks[nid] = copy;
        if (state.team) state.outbox[nid] = copy;
        n++;
      });
      state.carried[m] = true; save(); render();
      if (state.team) scheduleSync(300);
      toast('رُحّلت ' + nTasks(n) + ' إلى اليوم');
    }
  });
  $('#arch-list').addEventListener('click', function(e){
    var b = e.target.closest('[data-arch]'); if (!b) return;
    var m = b.closest('[data-m]').dataset.m;
    if (b.dataset.arch === 'save') saveMonthFile(m);
    else { state.period = 'month'; state.anchor = monthStart(m); state.view = 'all'; resetRowUI(); render(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  });

  /* ---------- backup ---------- */
  $('#bk-save').addEventListener('click', function(){
    var tasks = {};
    Object.keys(state.tasks).forEach(function(id){ if (!state.tasks[id].deleted) tasks[id] = state.tasks[id]; });
    var data = JSON.stringify({ app: 'task-log', v: 3, exportedAt: new Date().toISOString(), team: state.team ? state.team.team.name : null, tasks: tasks, settings: state.settings });
    deliverFile('نسخة-سجل-المهام-' + todayIso() + '.json', new Blob([data], { type: 'application/json' })).then(function(ok){
      if (ok){ state.lastBackup = Date.now(); save(); renderBackup(); toast('جُهّزت النسخة الاحتياطية'); }
    });
  });
  $('#bk-load').addEventListener('click', function(){ $('#bk-file').click(); });
  $('#bk-file').addEventListener('change', function(e){
    var f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function(){
      var p;
      try { p = JSON.parse(String(reader.result)); } catch(err){ toast('هذا الملف ليس نسخة احتياطية صالحة'); return; }
      if (!p || p.app !== 'task-log' || typeof p.tasks !== 'object'){ toast('هذا الملف ليس نسخة احتياطية من سجل المهام'); return; }
      var incoming = normTaskMap(p.tasks);
      Object.keys(p.archive || {}).forEach(function(m){ Object.assign(incoming, normTaskMap((p.archive[m] || {}).tasks)); });
      var hadNothing = !Object.keys(state.tasks).length;
      var added = 0, updated = 0, mid = meId();
      Object.keys(incoming).forEach(function(id){
        var inc = incoming[id], cur = state.tasks[id];
        if (state.team){
          if (!member(inc.createdBy)) inc.createdBy = mid;
          if (inc.assignedTo && !member(inc.assignedTo)) delete inc.assignedTo;
          inc.updatedBy = mid;
        }
        if (!cur){ state.tasks[id] = inc; added++; }
        else if (inc.updatedAt > cur.updatedAt){ state.tasks[id] = inc; updated++; }
        else return;
        if (state.team) state.outbox[id] = state.tasks[id];
      });
      if (p.settings && hadNothing){ state.settings = normSettings(p.settings); applySettings(); }
      save(); render();
      if (state.team && (added || updated)) scheduleSync(300);
      toast(added || updated ? ('أُضيفت ' + added + ' وحُدّثت ' + updated + ' من المهام') : 'كل المهام في النسخة موجودة مسبقاً');
    };
    reader.onerror = function(){ toast('تعذّرت قراءة الملف'); };
    reader.readAsText(f);
  });

  /* ---------- install & offline ---------- */
  var deferredInstall = null;
  window.addEventListener('beforeinstallprompt', function(e){ e.preventDefault(); deferredInstall = e; renderTip(); });
  $('#install-btn').addEventListener('click', function(){
    if (!deferredInstall) return;
    deferredInstall.prompt();
    deferredInstall.userChoice.finally(function(){ deferredInstall = null; renderTip(); });
  });
  $('#tip-close').addEventListener('click', function(){ state.tipHidden = true; save(); renderTip(); });

  window.addEventListener('online', function(){ state.online = true; renderSync(); syncNow(); rtConnect(); });
  window.addEventListener('offline', function(){ state.online = false; renderSync(); });

  if ('serviceWorker' in navigator && location.protocol !== 'file:'){
    var hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('./sw.js').catch(function(){});
    navigator.serviceWorker.ready.then(function(){ state.offlineReady = true; renderSync(); refreshPush(); });
    navigator.serviceWorker.addEventListener('controllerchange', function(){
      if (hadController) toast('وصل تحديث للبرنامج، يظهر عند فتحه مرة أخرى');
      hadController = true;
    });
    navigator.serviceWorker.addEventListener('message', function(e){
      var d = e.data || {};
      if (d.type === 'sync') syncNow();
      else if (d.type === 'open-task'){
        var m = /[?&]task=([^&]+)/.exec(d.url || '');
        syncNow();
        if (m) openTask(decodeURIComponent(m[1]));
      }
    });
  }
  if (navigator.storage && navigator.storage.persist){ navigator.storage.persist().catch(function(){}); }

  /* new day / new month while the app stays open; reconnect when it comes back */
  var lastToday = todayIso();
  function checkDay(){
    var t = todayIso();
    if (t !== lastToday){
      if (state.anchor === lastToday || monthOf(state.anchor) < monthOf(t)) state.anchor = t;
      lastToday = t;
      if (state.editing && state.tasks[state.editing] && readOnlyDate(state.tasks[state.editing].date)) resetRowUI();
      render(); updateBadge();
    }
  }
  document.addEventListener('visibilitychange', function(){
    if (document.hidden){ rtClose(); return; }
    checkDay();
    if (state.team){ syncNow(); rtConnect(); }
  });
  setInterval(checkDay, 60000);
  window.__taskLogCheckDay = checkDay;
  window.__taskLog = { state: state, syncNow: syncNow, render: render };

  /* ---------- start ---------- */
  load();
  applySettings();
  render();
  updateBadge();
  (function(){
    var m = /[?&]task=([^&]+)/.exec(location.search);
    if (m){
      try { history.replaceState(null, '', location.pathname); } catch(e){}
      openTask(decodeURIComponent(m[1]));
    }
  })();
  if (state.team) startTeam();
})();

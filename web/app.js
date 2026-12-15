/* 할 일 — Microsoft To Do 스타일 할 일 앱 (웹 · 모바일 · Electron 데스크탑 공용)
   데이터: Supabase(todo_lists, todo_tasks) + 기기별 캐시(localStorage) + 오프라인 대기열 */
(function () {
  'use strict';

  var CFG = window.APP_CONFIG || {};
  var sb = window.supabase.createClient(CFG.url, CFG.key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'todo-auth' }
  });
  var DESKTOP = window.desktop || null;
  // '나의 기록' 앱 안에서 열렸는지 (같은 주소 jsephkafka.github.io 의 iframe)
  var EMBED = (function () { try { return window.parent !== window && window.parent.location.origin === location.origin; } catch (e) { return false; } })();
  if (EMBED) document.documentElement.classList.add('embed');
  function toParent(msg) { if (EMBED) window.parent.postMessage(msg, location.origin); }

  /* ================= 유틸 ================= */
  function $(s, r) { return (r || document).querySelector(s); }
  function el(tag, attrs) {
    var n = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
      else if (k === 'style') n.style.cssText = v;
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (var i = 2; i < arguments.length; i++) add(n, arguments[i]);
    return n;
  }
  function add(n, c) {
    if (arguments.length > 2) { for (var j = 1; j < arguments.length; j++) add(n, arguments[j]); return; }
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { add(n, x); }); return; }
    n.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16);
    });
  }
  function nowIso() { return new Date().toISOString(); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dstr(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { return dstr(new Date()); }
  function parseD(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(s, n) { var d = parseD(s); d.setDate(d.getDate() + n); return dstr(d); }
  var WD = ['일', '월', '화', '수', '목', '금', '토'];
  function fmtDate(s, long) {
    var t = today();
    if (s === t) return '오늘';
    if (s === addDays(t, 1)) return '내일';
    if (s === addDays(t, -1)) return '어제';
    var d = parseD(s), now = new Date();
    var base = (d.getFullYear() !== now.getFullYear() ? d.getFullYear() + '년 ' : '') + (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
    return long ? base + ' (' + WD[d.getDay()] + ')' : base + ' ' + WD[d.getDay()] + '요일';
  }
  function fmtTime(iso) {
    var d = new Date(iso), h = d.getHours(), m = d.getMinutes();
    return (h < 12 ? '오전 ' : '오후 ') + ((h % 12) || 12) + ':' + pad(m);
  }
  function fmtRemind(iso) { return fmtTime(iso) + ' 알림'; }
  function fmtRemindLong(iso) { return fmtDate(dstr(new Date(iso)), true) + ' ' + fmtTime(iso); }
  function longToday() {
    var d = new Date();
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + WD[d.getDay()] + '요일';
  }
  function debounce(fn, ms) { var t; return function () { var a = arguments, s = this; clearTimeout(t); t = setTimeout(function () { fn.apply(s, a); }, ms); }; }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  /* ================= 아이콘 ================= */
  var P = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
    starF: '<path fill="currentColor" d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    inf: '<path d="M7 8.5c-2 0-3.5 1.6-3.5 3.5s1.5 3.5 3.5 3.5c3 0 7-7 10-7 2 0 3.5 1.6 3.5 3.5s-1.5 3.5-3.5 3.5c-3 0-7-7-10-7z"/>',
    done: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.8"/>',
    home: '<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    left: '<path d="M15 6l-6 6 6 6"/>',
    right: '<path d="M9 6l6 6-6 6"/>',
    more: '<path stroke-width="2.6" d="M5 12h.01M12 12h.01M19 12h.01"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0"/>',
    repeat: '<path d="M4 12V9a3 3 0 0 1 3-3h12l-3-3M20 12v3a3 3 0 0 1-3 3H5l3 3"/>',
    note: '<path d="M5 4h14v16H5zM8 9h8M8 13h8M8 17h5"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    sort: '<path d="M7 4v16M4 17l3 3 3-3M17 20V4M14 7l3-3 3 3"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
    logout: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
    move: '<path d="M4 7h11M4 12h8M4 17h8M15 14l4 3-4 3M19 17h-6"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>',
    sync: '<path d="M20 11a8 8 0 0 0-14-4.5L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4.5L20 15M20 20v-5h-5"/>'
  };
  function ico(name, cls) {
    return '<svg class="ico' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + P[name] + '</svg>';
  }
  function icoEl(name) { var s = document.createElement('span'); s.style.display = 'contents'; s.innerHTML = ico(name); return s.firstChild; }

  /* ================= 테마 / 스마트 목록 ================= */
  var THEMES = {
    blue: '#2564cf', purple: '#8764b8', pink: '#c239b3', red: '#d13438', orange: '#ca5010',
    green: '#107c10', teal: '#038387', slate: '#486860', gray: '#69797e', navy: '#1b3a6b'
  };
  var SMART = [
    { id: 'myday', name: '오늘 할 일', icon: 'sun', theme: 'blue', c: '#797775' },
    { id: 'important', name: '중요', icon: 'star', theme: 'pink', c: '#c239b3' },
    { id: 'planned', name: '계획된 일정', icon: 'cal', theme: 'teal', c: '#038387' },
    { id: 'all', name: '모두', icon: 'inf', theme: 'gray', c: '#69797e' },
    { id: 'completed', name: '완료됨', icon: 'done', theme: 'green', c: '#107c10' },
    { id: 'inbox', name: '작업', icon: 'home', theme: 'blue', c: '#2564cf' }
  ];
  var SMART_BY = {}; SMART.forEach(function (s) { SMART_BY[s.id] = s; });
  var SORTS = [
    { id: 'custom', name: '사용자 지정' },
    { id: 'important', name: '중요도' },
    { id: 'due', name: '기한' },
    { id: 'myday', name: '오늘 할 일에 추가됨' },
    { id: 'alpha', name: '이름순' },
    { id: 'created', name: '만든 날짜' }
  ];
  var EMOJIS = ['📋', '🏠', '💼', '🛒', '📚', '✈️', '🎯', '💡', '🏃', '🍳', '💰', '🎁', '📞', '🧹', '🎮', '🎵',
    '❤️', '⭐', '📌', '🔥', '🌱', '🐶', '🚗', '🏥', '📦', '📝', '📅', '🎓', '🧾', '🛠️', '☕', '🎉'];
  var REPEATS = [
    { id: 'daily', name: '매일' }, { id: 'weekdays', name: '평일' }, { id: 'weekly', name: '매주' },
    { id: 'monthly', name: '매월' }, { id: 'yearly', name: '매년' }
  ];
  function repeatName(r) { for (var i = 0; i < REPEATS.length; i++) if (REPEATS[i].id === r) return REPEATS[i].name; return ''; }
  function nextDue(due, r) {
    var d = parseD(due);
    if (r === 'daily') d.setDate(d.getDate() + 1);
    else if (r === 'weekdays') { do { d.setDate(d.getDate() + 1); } while (d.getDay() === 0 || d.getDay() === 6); }
    else if (r === 'weekly') d.setDate(d.getDate() + 7);
    else if (r === 'monthly') { var day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + 1); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); }
    else if (r === 'yearly') d.setFullYear(d.getFullYear() + 1);
    return dstr(d);
  }

  /* ================= 상태 ================= */
  var S = {
    mode: null,          // 'cloud' | 'local'
    user: null,          // { id, email }
    lists: {},           // id -> row
    tasks: {},           // id -> row
    queue: [],           // 서버에 아직 못 보낸 변경
    online: navigator.onLine,
    syncing: false,
    needSchema: false,
    lastSync: null
  };
  var UI = lsGet('todo.ui', {});
  UI.view = UI.view || 'myday';
  UI.sorts = UI.sorts || {};
  UI.closed = UI.closed || {};
  UI.sel = null;
  UI.search = '';
  UI.pane = 'home';
  UI.addText = '';
  UI.draft = {};
  UI.suggest = false;
  UI.renaming = false;
  function saveUI() { lsSet('todo.ui', { view: UI.view, sorts: UI.sorts, closed: UI.closed }); }

  function uid() { return S.user ? S.user.id : 'local'; }
  function cacheKey() { return 'todo.cache.' + uid(); }
  function queueKey() { return 'todo.queue.' + uid(); }
  var saveCache = debounce(function () {
    lsSet(cacheKey(), { lists: S.lists, tasks: S.tasks, lastSync: S.lastSync });
    // '나의 기록' 홈 카드용 요약
    var t = today(), open = allTasks().filter(function (x) { return !x.done; });
    var sum = { open: open.length, dueToday: open.filter(function (x) { return x.due && x.due <= t; }).length, myDay: open.filter(function (x) { return x.my_day === t; }).length, at: Date.now() };
    lsSet('todo.summary', sum);
    toParent({ type: 'todo-summary', summary: sum });
  }, 300);

  // '나의 기록'에 예전에 적어 둔 할 일(mylog.todo.v1)을 한 번만 '작업' 목록으로 가져옴. 원본은 그대로 둠
  function importMyLog() {
    if (localStorage.getItem('todo.imported.mylog')) return 0;
    var old = lsGet('mylog.todo.v1', null), items = old && Array.isArray(old.items) ? old.items : [];
    var n = 0, base = minPos();
    items.forEach(function (x, i) {
      if (!x || !String(x.text || '').trim()) return;
      var created = x.ts ? new Date(x.ts).toISOString() : nowIso();
      var t = {
        id: uuid(), list_id: null, title: String(x.text).trim(), note: x.memo || '', done: !!x.done,
        done_at: x.done ? new Date(x.doneAt || x.ts || Date.now()).toISOString() : null, important: false, my_day: null,
        due: /^\d{4}-\d{2}-\d{2}$/.test(x.due || '') ? x.due : null, remind_at: null, repeat: null, steps: [],
        position: base - items.length + i, created_at: created, updated_at: nowIso()
      };
      if (S.user) t.user_id = S.user.id;
      S.tasks[t.id] = t;
      enqueue({ table: 'todo_tasks', id: t.id, kind: 'upsert', row: clone(t) });
      n++;
    });
    localStorage.setItem('todo.imported.mylog', String(Date.now()));
    if (n) { saveCache(); setTimeout(function () { toast("'나의 기록'에 있던 할 일 " + n + "개를 '작업' 목록으로 가져왔습니다"); }, 900); }
    return n;
  }
  function saveQueue() { if (S.mode === 'cloud') lsSet(queueKey(), S.queue); }
  function loadCache() {
    var c = lsGet(cacheKey(), null);
    S.lists = (c && c.lists) || {};
    S.tasks = (c && c.tasks) || {};
    S.lastSync = c && c.lastSync;
    S.queue = S.mode === 'cloud' ? lsGet(queueKey(), []) : [];
  }

  /* ================= 변경 & 동기화 ================= */
  function enqueue(op) {
    if (S.mode !== 'cloud') return;
    var i = S.queue.findIndex(function (o) { return o.table === op.table && o.id === op.id; });
    if (i >= 0) S.queue[i] = op; else S.queue.push(op);   // 자리 유지 (목록 → 작업 순서 보장)
    saveQueue();
    flushSoon();
  }
  function putTask(t, noRender) {
    t.updated_at = nowIso();
    S.tasks[t.id] = t;
    saveCache();
    enqueue({ table: 'todo_tasks', id: t.id, kind: 'upsert', row: clone(t) });
    if (!noRender) render();
  }
  function delTask(id) {
    delete S.tasks[id];
    if (UI.sel === id) { UI.sel = null; if (UI.pane === 'detail') UI.pane = 'list'; }
    saveCache();
    enqueue({ table: 'todo_tasks', id: id, kind: 'delete' });
    render();
  }
  function putList(l, noRender) {
    l.updated_at = nowIso();
    S.lists[l.id] = l;
    saveCache();
    enqueue({ table: 'todo_lists', id: l.id, kind: 'upsert', row: clone(l) });
    if (!noRender) render();
  }
  function delList(id) {
    delete S.lists[id];
    Object.keys(S.tasks).forEach(function (k) { if (S.tasks[k].list_id === id) delete S.tasks[k]; });
    // 작업은 서버에서 on delete cascade 로 같이 지워짐. 대기열의 해당 작업 변경은 버림
    S.queue = S.queue.filter(function (o) { return !(o.table === 'todo_tasks' && o.row && o.row.list_id === id); });
    saveCache();
    enqueue({ table: 'todo_lists', id: id, kind: 'delete' });
    if (UI.view === id) UI.view = 'inbox';
    UI.sel = null;
    render();
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  var lazyPut = debounce(function (t) { if (S.tasks[t.id]) putTask(S.tasks[t.id], true); }, 500);

  var flushTimer = null;
  function flushSoon(ms) { clearTimeout(flushTimer); flushTimer = setTimeout(flush, ms == null ? 250 : ms); }
  function isNetErr(err) {
    var m = String((err && (err.message || err)) || '');
    return /fetch|network|Failed|timeout|ECONN|offline/i.test(m) && !err.code;
  }
  async function flush() {
    if (S.mode !== 'cloud' || S.syncing || !S.queue.length || S.needSchema) return renderSync();
    if (!navigator.onLine) { S.online = false; return renderSync(); }
    S.syncing = true; renderSync();
    try {
      while (S.queue.length) {
        var op = S.queue[0], res, n = 1;
        if (op.kind === 'upsert') {
          // 같은 표의 연속 upsert 는 한 번에
          var rows = [op.row];
          while (n < S.queue.length && n < 200 && S.queue[n].kind === 'upsert' && S.queue[n].table === op.table) { rows.push(S.queue[n].row); n++; }
          rows.forEach(function (r) { r.user_id = S.user.id; });
          res = await sb.from(op.table).upsert(rows);
        } else {
          res = await sb.from(op.table).delete().eq('id', op.id);
        }
        if (res.error) {
          var e = res.error;
          if (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(e.message || '')) {
            S.needSchema = true; break;
          }
          if (isNetErr(e) || e.status === 0 || e.status >= 500) { S.online = false; flushSoon(5000); break; }
          console.warn('동기화 실패, 건너뜀', op, e);
          toast('동기화 오류: ' + (e.message || e.code));
          S.queue.splice(0, n);
        } else {
          S.queue.splice(0, n);
          S.online = true;
        }
        saveQueue();
      }
    } catch (err) {
      S.online = false; flushSoon(5000);
    }
    S.syncing = false;
    renderSync();
    if (S.needSchema) render();
  }

  async function pull() {
    if (S.mode !== 'cloud') return;
    try {
      var a = await sb.from('todo_lists').select('*');
      var b = await sb.from('todo_tasks').select('*');
      var e = a.error || b.error;
      if (e) {
        if (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(e.message || '')) { S.needSchema = true; render(); }
        else S.online = false;
        renderSync();
        return;
      }
      S.needSchema = false;
      var lists = {}, tasks = {};
      a.data.forEach(function (r) { lists[r.id] = r; });
      b.data.forEach(function (r) { tasks[r.id] = r; });
      // 아직 못 보낸 내 변경은 그대로 덮어씀
      S.queue.forEach(function (o) {
        var m = o.table === 'todo_lists' ? lists : tasks;
        if (o.kind === 'upsert') m[o.id] = o.row; else delete m[o.id];
      });
      S.lists = lists; S.tasks = tasks; S.online = true; S.lastSync = nowIso();
      if (UI.sel && !S.tasks[UI.sel]) UI.sel = null;
      if (!SMART_BY[UI.view] && !S.lists[UI.view]) UI.view = 'myday';
      saveCache();
      render();
      flush();
    } catch (err) { S.online = false; renderSync(); }
  }

  var channel = null;
  function subscribe() {
    if (channel) { sb.removeChannel(channel); channel = null; }
    channel = sb.channel('todo-' + S.user.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'todo_lists' }, function (p) { onRemote('todo_lists', p); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'todo_tasks' }, function (p) { onRemote('todo_tasks', p); })
      .subscribe(function (status) {
        if (status === 'SUBSCRIBED') { S.online = true; renderSync(); }
      });
  }
  function onRemote(table, p) {
    var row = p.new && p.new.id ? p.new : null, id = row ? row.id : (p.old && p.old.id);
    if (!id) return;
    if (row && row.user_id && row.user_id !== S.user.id) return;
    if (S.queue.some(function (o) { return o.table === table && o.id === id; })) return; // 내 변경이 우선
    var m = table === 'todo_lists' ? S.lists : S.tasks;
    if (p.eventType === 'DELETE') {
      if (!m[id]) return;
      delete m[id];
      if (table === 'todo_lists') {
        Object.keys(S.tasks).forEach(function (k) { if (S.tasks[k].list_id === id) delete S.tasks[k]; });
        if (UI.view === id) UI.view = 'inbox';
      }
      if (UI.sel && !S.tasks[UI.sel]) { UI.sel = null; if (UI.pane === 'detail') UI.pane = 'list'; }
    } else {
      var cur = m[id];
      if (cur && cur.updated_at && row.updated_at && cur.updated_at > row.updated_at) return;
      m[id] = row;
    }
    saveCache();
    render();
  }

  /* ================= 조회 ================= */
  function listName(id) { if (!id) return '작업'; var l = S.lists[id]; return l ? l.name : '작업'; }
  function sortedLists() {
    return Object.values(S.lists).sort(function (a, b) { return a.position - b.position || (a.created_at < b.created_at ? -1 : 1); });
  }
  function allTasks() { return Object.values(S.tasks); }
  function viewInfo(v) {
    if (SMART_BY[v]) return SMART_BY[v];
    var l = S.lists[v];
    return l ? { id: l.id, name: l.name, emoji: l.emoji, theme: l.theme || 'blue', list: l } : SMART_BY.inbox;
  }
  function tasksFor(v) {
    var t = today();
    return allTasks().filter(function (x) {
      switch (v) {
        case 'myday': return x.my_day === t;
        case 'important': return x.important && !x.done;
        case 'planned': return !!x.due && !x.done;
        case 'all': return !x.done;
        case 'completed': return x.done;
        case 'inbox': return !x.list_id;
        default: return x.list_id === v;
      }
    });
  }
  function countFor(v) { return tasksFor(v).filter(function (x) { return !x.done; }).length; }
  function sortKey(v) {
    var l = S.lists[v];
    if (l) return l.sort || 'custom';
    return UI.sorts[v] || (v === 'planned' ? 'due' : v === 'completed' ? 'done' : 'custom');
  }
  function sortTasks(arr, k) {
    var f;
    var pos = function (a, b) { return a.position - b.position || (a.created_at > b.created_at ? -1 : 1); };
    if (k === 'important') f = function (a, b) { return (b.important - a.important) || pos(a, b); };
    else if (k === 'due') f = function (a, b) { return (a.due || '9999') < (b.due || '9999') ? -1 : (a.due || '9999') > (b.due || '9999') ? 1 : pos(a, b); };
    else if (k === 'myday') f = function (a, b) { return ((b.my_day === today()) - (a.my_day === today())) || pos(a, b); };
    else if (k === 'alpha') f = function (a, b) { return a.title.localeCompare(b.title, 'ko') || pos(a, b); };
    else if (k === 'created') f = function (a, b) { return a.created_at > b.created_at ? -1 : 1; };
    else if (k === 'done') f = function (a, b) { return (a.done_at || '') > (b.done_at || '') ? -1 : 1; };
    else f = pos;
    return arr.slice().sort(f);
  }
  function minPos() {
    var m = 0; allTasks().forEach(function (t) { if (t.position < m) m = t.position; }); return m;
  }

  /* ================= 작업 동작 ================= */
  function newTask(title, extra) {
    var v = UI.view, t = {
      id: uuid(), list_id: S.lists[v] ? v : null, title: title, note: '', done: false, done_at: null,
      important: v === 'important', my_day: v === 'myday' ? today() : null, due: v === 'planned' ? today() : null,
      remind_at: null, repeat: null, steps: [], position: minPos() - 1, created_at: nowIso(), updated_at: nowIso()
    };
    if (extra) for (var k in extra) if (extra[k] != null) t[k] = extra[k];
    if (t.repeat && !t.due) t.due = today();
    if (S.user) t.user_id = S.user.id;
    putTask(t);
    return t;
  }
  function toggleDone(t) {
    t.done = !t.done;
    t.done_at = t.done ? nowIso() : null;
    putTask(t, true);
    if (t.done) {
      playDing();
      if (t.repeat) {
        var base = t.due || today(), nd = nextDue(base, t.repeat);
        var rem = null;
        if (t.remind_at) { var diff = parseD(nd) - parseD(base); rem = new Date(new Date(t.remind_at).getTime() + diff).toISOString(); }
        var n = clone(t);
        n.id = uuid(); n.done = false; n.done_at = null; n.due = nd; n.remind_at = rem; n.my_day = null;
        n.steps = (n.steps || []).map(function (s) { return { id: uuid(), title: s.title, done: false }; });
        n.created_at = nowIso();
        putTask(n, true);
        toast('반복 작업이 ' + fmtDate(nd) + '로 다시 만들어졌습니다');
      }
    }
    render();
  }
  function toggleImportant(t) { t.important = !t.important; putTask(t); }
  function toggleMyDay(t) { t.my_day = t.my_day === today() ? null : today(); putTask(t); }
  function removeTask(t) {
    var copy = clone(t);
    delTask(t.id);
    toast('"' + (copy.title || '제목 없음') + '" 작업을 삭제했습니다', '실행 취소', function () { putTask(copy); });
  }

  /* ================= 알림 ================= */
  var notified = lsGet('todo.notified', {});
  function askNotify() { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); }
  function checkReminders() {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    var now = Date.now(), changed = false;
    allTasks().forEach(function (t) {
      if (!t.remind_at || t.done) return;
      var at = new Date(t.remind_at).getTime(), key = t.id + '|' + t.remind_at;
      if (at > now || notified[key]) return;
      notified[key] = 1; changed = true;
      if (now - at > 6 * 3600e3) return; // 오래된 알림은 건너뜀
      try {
        var n = new Notification(t.title || '할 일', { body: '미리 알림 · ' + listName(t.list_id), tag: key, icon: 'icon-192.png' });
        n.onclick = function () {
          if (DESKTOP) DESKTOP.focus(); else window.focus();
          UI.sel = t.id; UI.pane = 'detail'; render();
        };
      } catch (e) {}
    });
    if (changed) lsSet('todo.notified', notified);
  }
  var actx = null;
  function playDing() {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      var o = actx.createOscillator(), g = actx.createGain(), t0 = actx.currentTime;
      o.type = 'sine'; o.frequency.setValueAtTime(880, t0); o.frequency.exponentialRampToValueAtTime(1320, t0 + .08);
      g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(.08, t0 + .01); g.gain.exponentialRampToValueAtTime(.0001, t0 + .25);
      o.connect(g); g.connect(actx.destination); o.start(t0); o.stop(t0 + .26);
    } catch (e) {}
  }

  /* ================= 토스트 / 팝업 ================= */
  var toastTimer;
  function toast(msg, act, fn) {
    var t = $('#toast');
    t.innerHTML = '';
    add(t, el('span', { text: msg }));
    if (act) add(t, el('button', { text: act, onclick: function () { t.hidden = true; fn(); } }));
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, act ? 6000 : 3000);
  }
  function closePop() { var l = $('.pop-layer'); if (l) l.remove(); var p = $('.pop'); if (p) p.remove(); }
  function pop(at, build) {
    closePop();
    var layer = el('div', { class: 'pop-layer', onclick: closePop, oncontextmenu: function (e) { e.preventDefault(); closePop(); } });
    var box = el('div', { class: 'pop' });
    build(box);
    document.body.appendChild(layer);
    document.body.appendChild(box);
    var r = at.getBoundingClientRect ? at.getBoundingClientRect() : { left: at.x, right: at.x, top: at.y, bottom: at.y };
    var w = box.offsetWidth, hh = box.offsetHeight, vw = innerWidth, vh = innerHeight;
    var x = Math.min(Math.max(8, r.left), vw - w - 8), y = r.bottom + 4;
    if (y + hh > vh - 8) y = Math.max(8, r.top - hh - 4);
    box.style.left = x + 'px'; box.style.top = y + 'px';
    return box;
  }
  function mi(icon, label, fn, opts) {
    opts = opts || {};
    return el('button', { class: 'mi' + (opts.danger ? ' danger' : '') + (opts.on ? ' on' : ''), onclick: function (e) { e.stopPropagation(); if (!opts.keep) closePop(); fn(e); } },
      icon ? icoEl(icon) : el('span', { style: 'width:18px' }), el('span', { text: label }), opts.hint ? el('span', { class: 'hint', text: opts.hint }) : null);
  }
  function sep() { return el('div', { class: 'sep' }); }
  function confirmSheet(title, body, okText, fn) {
    var wrap = el('div', { class: 'sheet-wrap', onclick: function (e) { if (e.target === wrap) wrap.remove(); } },
      el('div', { class: 'sheet' }, el('h3', { text: title }), el('p', { text: body }),
        el('div', { class: 'btns' },
          el('button', { class: 'btn', text: '취소', onclick: function () { wrap.remove(); } }),
          el('button', { class: 'btn danger', text: okText, onclick: function () { wrap.remove(); fn(); } }))));
    document.body.appendChild(wrap);
    wrap.querySelector('.btn.danger').focus();
  }

  /* 날짜 / 알림 / 반복 선택 팝업 (cb(value) — null 은 제거) */
  function nextMonday() { var d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); return dstr(d); }
  function duePop(anchor, cur, cb) {
    pop(anchor, function (b) {
      add(b, el('h4', { text: '기한' }));
      add(b, mi('cal', '오늘', function () { cb(today()); }, { hint: WD[new Date().getDay()] }));
      add(b, mi('cal', '내일', function () { cb(addDays(today(), 1)); }, { hint: WD[parseD(addDays(today(), 1)).getDay()] }));
      add(b, mi('cal', '다음 주', function () { cb(nextMonday()); }, { hint: '월' }));
      add(b, sep());
      var inp = el('input', { type: 'date', value: cur || today() });
      add(b, el('div', { class: 'pick', onclick: function (e) { e.stopPropagation(); } }, inp,
        el('button', { text: '저장', onclick: function () { if (inp.value) { closePop(); cb(inp.value); } } })));
      if (cur) { add(b, sep()); add(b, mi('trash', '기한 제거', function () { cb(null); }, { danger: true })); }
    });
  }
  function remindPop(anchor, cur, cb) {
    var later = new Date(); later.setHours(later.getHours() + 3, 0, 0, 0);
    var tom = new Date(); tom.setDate(tom.getDate() + 1); tom.setHours(9, 0, 0, 0);
    var nw = parseD(nextMonday()); nw.setHours(9, 0, 0, 0);
    pop(anchor, function (b) {
      add(b, el('h4', { text: '미리 알림' }));
      if (later.getDate() === new Date().getDate()) add(b, mi('bell', '오늘 나중에', function () { cb(later.toISOString()); }, { hint: fmtTime(later) }));
      add(b, mi('bell', '내일', function () { cb(tom.toISOString()); }, { hint: WD[tom.getDay()] + ' ' + fmtTime(tom) }));
      add(b, mi('bell', '다음 주', function () { cb(nw.toISOString()); }, { hint: WD[nw.getDay()] + ' ' + fmtTime(nw) }));
      add(b, sep());
      var d0 = cur ? new Date(cur) : tom;
      var v = dstr(d0) + 'T' + pad(d0.getHours()) + ':' + pad(d0.getMinutes());
      var inp = el('input', { type: 'datetime-local', value: v });
      add(b, el('div', { class: 'pick', onclick: function (e) { e.stopPropagation(); } }, inp,
        el('button', { text: '저장', onclick: function () { if (inp.value) { closePop(); cb(new Date(inp.value).toISOString()); } } })));
      if (cur) { add(b, sep()); add(b, mi('trash', '알림 제거', function () { cb(null); }, { danger: true })); }
    });
    askNotify();
  }
  function repeatPop(anchor, cur, cb) {
    pop(anchor, function (b) {
      add(b, el('h4', { text: '반복' }));
      REPEATS.forEach(function (r) { add(b, mi('repeat', r.name, function () { cb(r.id); }, { on: cur === r.id })); });
      if (cur) { add(b, sep()); add(b, mi('trash', '반복 안 함', function () { cb(null); }, { danger: true })); }
    });
  }
  function movePop(anchor, t) {
    pop(anchor, function (b) {
      add(b, el('h4', { text: '목록으로 이동' }));
      add(b, mi('home', '작업', function () { t.list_id = null; putTask(t); }, { on: !t.list_id }));
      sortedLists().forEach(function (l) {
        add(b, mi(null, (l.emoji ? l.emoji + ' ' : '') + l.name, function () { t.list_id = l.id; putTask(t); toast('"' + l.name + '"(으)로 옮겼습니다'); }, { on: t.list_id === l.id }));
      });
    });
  }
  function taskMenu(at, t) {
    pop(at, function (b) {
      add(b, mi('sun', t.my_day === today() ? '오늘 할 일에서 제거' : '오늘 할 일에 추가', function () { toggleMyDay(t); }));
      add(b, mi(t.important ? 'starF' : 'star', t.important ? '중요 표시 제거' : '중요로 표시', function () { toggleImportant(t); }));
      add(b, mi('done', t.done ? '완료되지 않음으로 표시' : '완료됨으로 표시', function () { toggleDone(t); }));
      add(b, sep());
      add(b, mi('cal', '오늘까지', function () { t.due = today(); putTask(t); }));
      add(b, mi('cal', '내일까지', function () { t.due = addDays(today(), 1); putTask(t); }));
      if (t.due) add(b, mi('x', '기한 제거', function () { t.due = null; putTask(t); }));
      add(b, sep());
      add(b, mi('move', '다른 목록으로 이동…', function () { movePop(at, t); }, { keep: true }));
      add(b, mi('plus', '복제', function () {
        var n = clone(t); n.id = uuid(); n.created_at = nowIso(); n.position = t.position + 0.001;
        n.steps = (n.steps || []).map(function (s) { return { id: uuid(), title: s.title, done: s.done }; });
        putTask(n);
      }));
      add(b, sep());
      add(b, mi('trash', '작업 삭제', function () { removeTask(t); }, { danger: true }));
    });
  }

  /* ================= 화면: 로그인 ================= */
  function renderLogin(msg) {
    var app = $('#app'); app.innerHTML = '';
    var err = el('div', { class: 'err', text: msg || '' });
    var email = el('input', { type: 'email', name: 'email', autocomplete: 'username', required: true });
    var pw = el('input', { type: 'password', name: 'pw', autocomplete: 'current-password', required: true });
    var btn = el('button', { class: 'btn primary', type: 'submit', text: '로그인' });
    var form = el('form', {
      onsubmit: async function (e) {
        e.preventDefault(); err.textContent = ''; btn.disabled = true; btn.textContent = '로그인 중…';
        var r = await sb.auth.signInWithPassword({ email: email.value.trim(), password: pw.value });
        btn.disabled = false; btn.textContent = '로그인';
        if (r.error) { err.textContent = /Invalid login/i.test(r.error.message) ? '이메일 또는 비밀번호가 맞지 않습니다.' : r.error.message; return; }
        localStorage.removeItem('todo.mode');
        startCloud(r.data.session.user);
      }
    },
      el('img', { class: 'logo', src: 'icon.svg', alt: '' }),
      el('h2', { text: '할 일' }),
      el('p', { text: '로그인하면 PC 앱과 휴대폰에서 할 일이 자동으로 동기화됩니다. 대시보드와 같은 계정을 사용합니다.' }),
      el('label', { text: '이메일' }), email,
      el('label', { text: '비밀번호' }), pw,
      btn, err,
      /^https?:/.test(location.protocol) ? el('button', {
        type: 'button', class: 'alt', text: '비밀번호를 잊으셨나요?', onclick: async function () {
          if (!email.value.trim()) { err.textContent = '이메일을 먼저 입력하세요.'; return; }
          var r = await sb.auth.resetPasswordForEmail(email.value.trim(), { redirectTo: location.origin + location.pathname });
          err.textContent = r.error ? r.error.message : '비밀번호 재설정 메일을 보냈습니다.';
        }
      }) : null,
      el('button', { type: 'button', class: 'alt', text: '로그인 없이 이 기기에서만 사용', onclick: function () { localStorage.setItem('todo.mode', 'local'); startLocal(); } })
    );
    add(app, el('div', { class: 'login' }, EMBED ? el('button', { type: 'button', class: 'to-mylog on-login', html: ico('left') + '<span>나의 기록</span>', onclick: function () { toParent({ type: 'mylog-home' }); } }) : null, form));
    email.focus();
  }

  /* ================= 화면: 앱 ================= */
  var built = false;
  function buildShell() {
    var app = $('#app'); app.innerHTML = '';
    add(app, el('div', { class: 'shell', id: 'shell' },
      el('aside', { class: 'side', id: 'side' }),
      el('main', { class: 'main', id: 'main' }),
      el('section', { class: 'detail', id: 'detail' })));
    built = true;
  }

  function render() {
    if (!built) return;
    // 포커스 보존
    var a = document.activeElement, fk = a && a.getAttribute && a.getAttribute('data-k'), ss = null, se = null;
    if (fk && 'selectionStart' in a) { try { ss = a.selectionStart; se = a.selectionEnd; } catch (e) {} }
    var scrolls = {};
    ['.tasks', '.nav', '.d-scroll'].forEach(function (s) { var n = $(s); if (n) scrolls[s] = n.scrollTop; });

    renderSide(); renderMain(); renderDetail();
    var sh = $('#shell');
    sh.className = 'shell v-' + UI.pane + (UI.sel && S.tasks[UI.sel] ? '' : ' no-detail');

    for (var s in scrolls) { var n = $(s); if (n) n.scrollTop = scrolls[s]; }
    if (fk) {
      var f = document.querySelector('[data-k="' + fk + '"]');
      if (f) { f.focus({ preventScroll: true }); if (ss != null) try { f.setSelectionRange(ss, se); } catch (e) {} }
    }
    if (typeof autosize === 'function') document.querySelectorAll('textarea.auto').forEach(autosize);
  }
  function autosize(t) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }

  function syncState() {
    if (S.mode === 'local') return { cls: 'off', text: '이 기기에만 저장' };
    if (S.needSchema) return { cls: 'busy', text: 'DB 설정 필요' };
    if (S.syncing || S.queue.length && S.online) return { cls: 'busy', text: '동기화 중…' };
    if (!S.online) return { cls: 'off', text: '오프라인' + (S.queue.length ? ' · 대기 ' + S.queue.length : '') };
    return { cls: '', text: '동기화됨' };
  }
  function renderSync() {
    var n = $('#sync'); if (!n) return;
    var s = syncState();
    n.innerHTML = '<span class="sync-dot ' + s.cls + '"></span>' + s.text;
  }

  function navItem(id, label, iconHtml, color, count) {
    var active = UI.view === id && !UI.search;
    var b = el('button', {
      class: 'nav-item' + (active ? ' active' : ''), style: color ? '--c:' + color : null, 'data-view': id,
      onclick: function () { go(id); },
      ondragover: function (e) { if (dragId) { e.preventDefault(); b.classList.add('drop'); } },
      ondragleave: function () { b.classList.remove('drop'); },
      ondrop: function (e) { e.preventDefault(); b.classList.remove('drop'); dropOnList(id); }
    });
    b.innerHTML = iconHtml;
    add(b, el('span', { class: 'label', text: label }));
    if (count) add(b, el('span', { class: 'count', text: count }));
    return b;
  }
  function go(id) {
    UI.view = id; UI.search = ''; UI.sel = null; UI.pane = 'list'; UI.suggest = false; UI.renaming = false;
    saveUI(); pushNav(); render();
    if (innerWidth > 760) { var i = $('[data-k="add"]'); if (i) i.focus(); }
  }

  function renderSide() {
    var side = $('#side'); side.innerHTML = '';
    if (EMBED) add(side, el('button', { class: 'to-mylog', html: ico('left') + '<span>나의 기록</span>', onclick: function () { toParent({ type: 'mylog-home' }); } }));
    var name = S.user ? (S.user.email || '').split('@')[0] : '내 할 일';
    var me = el('button', { class: 'me', style: 'text-align:left;width:100%', onclick: function (e) { profileMenu(me); } },
      el('div', { class: 'avatar', text: (name[0] || '나').toUpperCase() }),
      el('div', { class: 'me-text' },
        el('div', { class: 'me-name', text: name }),
        el('div', { class: 'me-mail', id: 'sync' })));
    add(side, me);
    var q = el('input', {
      type: 'search', placeholder: '검색', value: UI.search, 'data-k': 'search',
      oninput: function () { UI.search = q.value; UI.sel = null; UI.pane = UI.search ? 'list' : UI.pane; render(); }
    });
    add(side, el('div', { class: 'search', html: ico('search') }, q,
      UI.search ? el('button', { class: 'clear', html: ico('x'), onclick: function () { UI.search = ''; render(); } }) : null));

    var nav = el('nav', { class: 'nav' });
    SMART.forEach(function (s) {
      if (s.id === 'inbox') return;
      var c = s.id === 'completed' ? 0 : countFor(s.id);
      add(nav, navItem(s.id, s.name, ico(s.icon), s.c, c || ''));
    });
    add(nav, navItem('inbox', '작업', ico('home'), SMART_BY.inbox.c, countFor('inbox') || ''));
    var ls = sortedLists();
    if (ls.length) add(nav, el('div', { class: 'nav-sep' }));
    ls.forEach(function (l) {
      var iconHtml = l.emoji ? '<span class="emoji">' + l.emoji + '</span>' : ico('list');
      add(nav, navItem(l.id, l.name, iconHtml, THEMES[l.theme] || THEMES.blue, countFor(l.id) || ''));
    });
    add(side, nav);
    add(side, el('button', { class: 'new-list', onclick: createList, html: ico('plus') + '<span>새 목록</span>' }));
    renderSync();
  }
  function profileMenu(anchor) {
    pop(anchor, function (b) {
      if (S.mode === 'cloud') {
        add(b, el('h4', { text: S.user.email }));
        add(b, mi('sync', '지금 동기화', function () { pull(); }));
        add(b, mi('logout', '로그아웃', async function () {
          if (S.queue.length && !confirm('아직 서버에 보내지 못한 변경 ' + S.queue.length + '건이 있습니다. 로그아웃할까요?')) return;
          await sb.auth.signOut(); location.reload();
        }));
      } else {
        add(b, el('h4', { text: '이 기기에만 저장 중' }));
        add(b, mi('sync', '로그인해서 동기화', function () { localStorage.removeItem('todo.mode'); renderLogin(); built = false; }));
      }
    });
  }
  function createList() {
    var l = { id: uuid(), name: uniqueName('제목 없는 목록'), emoji: null, theme: 'blue', sort: 'custom', position: sortedLists().length ? sortedLists().slice(-1)[0].position + 1 : 0, created_at: nowIso() };
    if (S.user) l.user_id = S.user.id;
    putList(l, true);
    UI.view = l.id; UI.sel = null; UI.search = ''; UI.pane = 'list'; UI.renaming = true;
    saveUI(); pushNav(); render();
  }
  function uniqueName(base) {
    var names = sortedLists().map(function (l) { return l.name; }), n = base, i = 1;
    while (names.indexOf(n) >= 0) n = base + ' (' + (i++) + ')';
    return n;
  }

  /* --- 메인 --- */
  function themeVars(theme) {
    var c = THEMES[theme] || THEMES.blue;
    return '--theme-fg:' + c + ';--theme-check:' + c + ';--accent:' + c + ';--theme-bg:color-mix(in srgb,' + c + ' 9%, #faf9f8);--theme-sub:color-mix(in srgb,' + c + ' 70%, #605e5c)';
  }
  function renderMain() {
    var main = $('#main'); main.innerHTML = '';
    var searching = !!UI.search.trim();
    var v = UI.view, info = viewInfo(v), list = info.list;
    main.style.cssText = themeVars(searching ? 'blue' : info.theme);
    add(main, el('div', { class: 'main-bg' }));

    // 머리글
    var head = el('div', { class: 'head' });
    add(head, el('button', { class: 'back', html: ico('left'), 'aria-label': '뒤로', onclick: function () { UI.pane = 'home'; UI.sel = null; render(); } }));
    var title = el('div', { class: 'head-title' });
    var h1 = el('h1');
    if (searching) { add(h1, el('span', { class: 't', text: '"' + UI.search.trim() + '" 검색' })); }
    else {
      if (list && list.emoji) add(h1, el('span', { text: list.emoji }));
      else if (!list) { var ih = el('span', { html: ico(info.icon) }); ih.firstChild.style.cssText = 'width:24px;height:24px'; add(h1, ih); }
      var t = el('span', { class: 't', text: info.name, 'data-k': 'listname' });
      if (list) {
        t.ondblclick = function () { UI.renaming = true; render(); };
        if (UI.renaming) {
          t.contentEditable = 'true';
          t.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); t.blur(); } if (e.key === 'Escape') { t.textContent = list.name; t.blur(); } };
          t.onblur = function () {
            UI.renaming = false;
            var nm = t.textContent.trim() || list.name;
            if (nm !== list.name) { list.name = nm; putList(list); } else render();
          };
          setTimeout(function () { t.focus(); var r = document.createRange(); r.selectNodeContents(t); var s = getSelection(); s.removeAllRanges(); s.addRange(r); }, 0);
        }
      }
      add(h1, t);
    }
    add(title, h1);
    if (!searching && v === 'myday') add(title, el('div', { class: 'sub', text: longToday() }));
    add(head, title);
    if (!searching && v === 'myday') add(head, el('button', { class: 'head-btn', html: ico('bulb') + '<span class="hide-m">제안</span>', title: '제안', onclick: function () { UI.suggest = !UI.suggest; render(); } }));
    if (!searching && v !== 'completed') add(head, el('button', { class: 'head-btn', html: ico('sort') + '<span class="hide-m">정렬</span>', title: '정렬', onclick: function (e) { sortMenu(e.currentTarget); } }));
    if (!searching && list) add(head, el('button', { class: 'head-btn', html: ico('more'), title: '목록 옵션', onclick: function (e) { listMenu(e.currentTarget, list); } }));
    add(main, head);

    if (S.needSchema) {
      add(main, el('div', { class: 'sortbar', style: 'color:#a4262c;display:block;line-height:1.5' },
        'Supabase에 할 일 테이블이 아직 없습니다. supabase/todo_schema.sql 을 SQL Editor에서 한 번 실행하면 동기화가 시작됩니다. (그때까지는 이 기기에 저장됩니다)'));
    }

    // 정렬 표시
    var sk = sortKey(v);
    if (!searching && sk !== 'custom' && !(v === 'planned' && sk === 'due') && v !== 'completed') {
      var sname = (SORTS.filter(function (s) { return s.id === sk; })[0] || {}).name;
      add(main, el('div', { class: 'sortbar' }, el('span', { text: '정렬 기준: ' + sname }),
        el('button', { html: ico('x'), title: '정렬 해제', onclick: function () { setSort(v, 'custom'); } })));
    }

    // 작업 목록
    var box = el('div', { class: 'tasks' });
    var items;
    if (searching) {
      var q = UI.search.trim().toLowerCase();
      items = allTasks().filter(function (t) {
        return (t.title || '').toLowerCase().indexOf(q) >= 0 || (t.note || '').toLowerCase().indexOf(q) >= 0 ||
          (t.steps || []).some(function (s) { return (s.title || '').toLowerCase().indexOf(q) >= 0; });
      });
      groupedRender(box, items, 'search', 'created');
      if (!items.length) add(box, emptyBox('🔍', '검색 결과가 없습니다'));
    } else {
      items = tasksFor(v);
      if (v === 'planned') plannedRender(box, items);
      else if (v === 'completed') {
        sortTasks(items, 'done').forEach(function (t) { add(box, taskRow(t, v)); });
      } else groupedRender(box, items, v, sk);
      if (!items.length) add(box, emptyFor(v));
    }
    add(main, box);

    // 추가 입력줄
    if (!searching && v !== 'completed') add(main, addBar(v));
    if (UI.suggest && v === 'myday' && !searching) add(main, suggestPanel());
  }
  function emptyBox(big, text) { return el('div', { class: 'empty' }, el('div', { class: 'big', text: big }), el('div', { text: text })); }
  function emptyFor(v) {
    var m = {
      myday: ['☀️', '오늘에 집중하세요. 할 일을 추가하거나 💡 제안에서 골라 보세요.'],
      important: ['⭐', '별표를 누른 작업이 여기에 모입니다.'],
      planned: ['📅', '기한이나 미리 알림이 있는 작업이 여기에 표시됩니다.'],
      all: ['📋', '완료되지 않은 모든 작업이 여기에 표시됩니다.'],
      completed: ['✅', '완료한 작업이 여기에 표시됩니다.'],
      inbox: ['🏠', '목록에 넣지 않은 작업이 여기에 저장됩니다.']
    }[v] || ['📝', '작업을 추가해 보세요.'];
    return emptyBox(m[0], m[1]);
  }
  function groupedRender(box, items, v, sk) {
    var open = sortTasks(items.filter(function (t) { return !t.done; }), sk);
    var done = sortTasks(items.filter(function (t) { return t.done; }), 'done');
    open.forEach(function (t) { add(box, taskRow(t, v, sk === 'custom' && v !== 'search')); });
    if (done.length && v !== 'important' && v !== 'all') {
      add(box, groupHead('done:' + v, '완료됨', done.length));
      if (!UI.closed['done:' + v]) done.forEach(function (t) { add(box, taskRow(t, v)); });
    }
  }
  function plannedRender(box, items) {
    var t = today(), tm = addDays(t, 1), wk = addDays(t, 7);
    var groups = [['earlier', '이전', function (d) { return d < t; }], ['today', '오늘', function (d) { return d === t; }],
      ['tomorrow', '내일', function (d) { return d === tm; }], ['week', '이번 주', function (d) { return d > tm && d <= wk; }],
      ['later', '나중에', function (d) { return d > wk; }]];
    groups.forEach(function (g) {
      var arr = sortTasks(items.filter(function (x) { return g[2](x.due); }), 'due');
      if (!arr.length) return;
      add(box, groupHead('planned:' + g[0], g[1], arr.length));
      if (!UI.closed['planned:' + g[0]]) arr.forEach(function (x) { add(box, taskRow(x, 'planned')); });
    });
  }
  function groupHead(key, label, n) {
    return el('button', { class: 'group-h' + (UI.closed[key] ? ' closed' : ''), onclick: function () { UI.closed[key] = !UI.closed[key]; saveUI(); render(); }, html: ico('down') + '<span>' + label + '</span><span style="font-weight:400">' + n + '</span>' });
  }

  var dragId = null;
  function taskRow(t, v, draggable) {
    var row = el('div', {
      class: 'task' + (t.done ? ' done' : '') + (UI.sel === t.id ? ' sel' : ''), 'data-id': t.id,
      draggable: innerWidth > 760 ? 'true' : null,
      onclick: function () { UI.sel = t.id; UI.pane = 'detail'; pushNav(); render(); },
      oncontextmenu: function (e) { e.preventDefault(); taskMenu({ x: e.clientX, y: e.clientY }, t); }
    });
    // 드래그: 목록 이동(사이드바) + 순서 바꾸기(사용자 지정 정렬)
    row.addEventListener('dragstart', function (e) { dragId = t.id; row.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', t.title); } catch (x) {} });
    row.addEventListener('dragend', function () { dragId = null; row.classList.remove('dragging'); document.querySelectorAll('.over-top,.over-bottom').forEach(function (n) { n.classList.remove('over-top', 'over-bottom'); }); });
    if (draggable) {
      row.addEventListener('dragover', function (e) {
        if (!dragId || dragId === t.id) return; e.preventDefault();
        var r = row.getBoundingClientRect(), top = e.clientY < r.top + r.height / 2;
        row.classList.toggle('over-top', top); row.classList.toggle('over-bottom', !top);
      });
      row.addEventListener('dragleave', function () { row.classList.remove('over-top', 'over-bottom'); });
      row.addEventListener('drop', function (e) {
        e.preventDefault();
        var top = row.classList.contains('over-top'); row.classList.remove('over-top', 'over-bottom');
        reorder(dragId, t.id, top);
      });
    }
    longPress(row, function (x, y) { taskMenu({ x: x, y: y }, t); });

    var chk = el('button', { class: 'check' + (t.done ? ' on' : ''), title: t.done ? '완료되지 않음으로 표시' : '완료됨으로 표시', html: ico('check'), onclick: function (e) { e.stopPropagation(); toggleDone(t); } });
    var body = el('div', { class: 'task-body' }, el('div', { class: 'task-title', text: t.title || '제목 없음' }));
    var meta = metaLine(t, v);
    if (meta.childNodes.length) add(body, meta);
    var star = el('button', { class: 'star', title: t.important ? '중요 표시 제거' : '중요로 표시', html: ico(t.important ? 'starF' : 'star'), onclick: function (e) { e.stopPropagation(); toggleImportant(t); } });
    add(row, chk, body, star);
    return row;
  }
  function metaLine(t, v) {
    var m = el('div', { class: 'meta' }), parts = [];
    var td = today();
    if (t.my_day === td && v !== 'myday') parts.push(el('span', { html: ico('sun') + '오늘 할 일' }));
    if (v !== 'inbox' && !S.lists[v] || v === 'search') parts.push(el('span', { text: listName(t.list_id) }));
    var st = t.steps || [];
    if (st.length) parts.push(el('span', { text: st.filter(function (s) { return s.done; }).length + '/' + st.length }));
    if (t.due) {
      var cls = !t.done && t.due < td ? 'over' : t.due === td ? 'today' : '';
      parts.push(el('span', { class: cls, html: ico('cal') + (t.due < td && !t.done ? '기한 지남, ' : '') + fmtDate(t.due) + (t.repeat ? ' ' + ico('repeat') : '') }));
    } else if (t.repeat) parts.push(el('span', { html: ico('repeat') + repeatName(t.repeat) }));
    if (t.remind_at) parts.push(el('span', { html: ico('bell') + (dstr(new Date(t.remind_at)) === td ? fmtRemind(t.remind_at) : fmtDate(dstr(new Date(t.remind_at)))) }));
    if (t.note && t.note.trim()) parts.push(el('span', { html: ico('note') + '메모' }));
    parts.forEach(function (p, i) { if (i) add(m, el('span', { class: 'sep' })); add(m, p); });
    return m;
  }
  function reorder(dragged, target, before) {
    var v = UI.view, items = sortTasks(tasksFor(v).filter(function (x) { return !x.done; }), 'custom');
    var d = S.tasks[dragged]; if (!d) return;
    items = items.filter(function (x) { return x.id !== dragged; });
    var i = items.findIndex(function (x) { return x.id === target; });
    if (i < 0) return;
    var idx = before ? i : i + 1;
    var prev = items[idx - 1], next = items[idx];
    d.position = prev && next ? (prev.position + next.position) / 2 : prev ? prev.position + 1 : next ? next.position - 1 : 0;
    // 같은 목록이 아닌데 다른 목록 작업 사이로 놓으면 목록도 옮김
    if (S.lists[v]) d.list_id = v; else if (v === 'inbox') d.list_id = null;
    putTask(d);
  }
  function dropOnList(view) {
    var t = S.tasks[dragId]; dragId = null; if (!t) return;
    if (view === 'myday') { t.my_day = today(); toast('오늘 할 일에 추가했습니다'); }
    else if (view === 'important') t.important = true;
    else if (view === 'planned') { if (!t.due) t.due = today(); }
    else if (view === 'completed') { if (!t.done) { toggleDone(t); return; } }
    else if (view === 'all') return;
    else if (view === 'inbox') { t.list_id = null; toast('"작업"(으)로 옮겼습니다'); }
    else if (S.lists[view]) { t.list_id = view; toast('"' + S.lists[view].name + '"(으)로 옮겼습니다'); }
    putTask(t);
  }
  function longPress(node, fn) {
    var timer, sx, sy;
    node.addEventListener('touchstart', function (e) {
      var p = e.touches[0]; sx = p.clientX; sy = p.clientY;
      timer = setTimeout(function () { timer = null; node._lp = true; if (navigator.vibrate) navigator.vibrate(15); fn(sx, sy); }, 500);
    }, { passive: true });
    node.addEventListener('touchmove', function (e) { var p = e.touches[0]; if (Math.abs(p.clientX - sx) > 8 || Math.abs(p.clientY - sy) > 8) clearTimeout(timer); }, { passive: true });
    node.addEventListener('touchend', function (e) { clearTimeout(timer); if (node._lp) { e.preventDefault(); node._lp = false; } });
    node.addEventListener('contextmenu', function (e) { if ('ontouchstart' in window && e.pointerType !== 'mouse') { e.preventDefault(); } }, true);
  }

  function addBar(v) {
    var d = UI.draft;
    var inp = el('input', {
      type: 'text', placeholder: '작업 추가', value: UI.addText, 'data-k': 'add', enterkeyhint: 'done',
      oninput: function () { UI.addText = inp.value; },
      onkeydown: function (e) {
        if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); submit(); }
        if (e.key === 'Escape') { inp.value = ''; UI.addText = ''; UI.draft = {}; inp.blur(); render(); }
      }
    });
    function submit() {
      var title = inp.value.trim(); if (!title) return;
      UI.addText = ''; var dr = UI.draft; UI.draft = {};
      newTask(title, { due: dr.due, remind_at: dr.remind_at, repeat: dr.repeat });
    }
    var wrap = el('div', { class: 'add' },
      el('div', { class: 'add-row' }, el('span', { class: 'plus', html: ico('plus') }), inp));
    var tools = el('div', { class: 'add-tools' },
      el('button', { class: d.due ? 'set' : '', title: '기한 추가', html: ico('cal') + (d.due ? fmtDate(d.due) : ''), onclick: function (e) { duePop(e.currentTarget, d.due, function (x) { d.due = x; render(); }); } }),
      el('button', { class: d.remind_at ? 'set' : '', title: '미리 알림', html: ico('bell') + (d.remind_at ? fmtRemindLong(d.remind_at) : ''), onclick: function (e) { remindPop(e.currentTarget, d.remind_at, function (x) { d.remind_at = x; render(); }); } }),
      el('button', { class: d.repeat ? 'set' : '', title: '반복', html: ico('repeat') + (d.repeat ? repeatName(d.repeat) : ''), onclick: function (e) { repeatPop(e.currentTarget, d.repeat, function (x) { d.repeat = x; render(); }); } }),
      el('button', { class: 'go', text: '추가', onclick: submit }));
    add(wrap, tools);
    return wrap;
  }
  function sortMenu(anchor) {
    var v = UI.view, cur = sortKey(v);
    pop(anchor, function (b) {
      add(b, el('h4', { text: '정렬 기준' }));
      SORTS.forEach(function (s) {
        if (s.id === 'myday' && v === 'myday') return;
        add(b, mi(s.id === cur ? 'check' : null, s.name, function () { setSort(v, s.id); }, { on: s.id === cur }));
      });
    });
  }
  function setSort(v, k) {
    if (S.lists[v]) { S.lists[v].sort = k; putList(S.lists[v]); }
    else { UI.sorts[v] = k; saveUI(); render(); }
  }
  function listMenu(anchor, l) {
    pop(anchor, function (b) {
      add(b, el('h4', { text: '목록 옵션' }));
      add(b, mi('edit', '목록 이름 바꾸기', function () { UI.renaming = true; render(); }));
      add(b, sep());
      add(b, el('h4', { text: '테마' }));
      var th = el('div', { class: 'themes' });
      Object.keys(THEMES).forEach(function (k) {
        add(th, el('button', { class: l.theme === k ? 'on' : '', style: 'background:' + THEMES[k], title: k, onclick: function (e) { e.stopPropagation(); l.theme = k; putList(l); closePop(); } }));
      });
      add(b, th);
      add(b, el('h4', { text: '아이콘' }));
      var em = el('div', { class: 'emojis' });
      EMOJIS.forEach(function (x) { add(em, el('button', { text: x, onclick: function (e) { e.stopPropagation(); l.emoji = x; putList(l); closePop(); } })); });
      add(b, em);
      if (l.emoji) add(b, mi('x', '아이콘 제거', function () { l.emoji = null; putList(l); }));
      add(b, sep());
      add(b, mi('trash', '목록 삭제', function () {
        var n = tasksFor(l.id).length;
        confirmSheet('"' + l.name + '" 목록을 삭제할까요?', n ? '이 목록의 작업 ' + n + '개도 함께 영구 삭제됩니다. 되돌릴 수 없습니다.' : '되돌릴 수 없습니다.', '목록 삭제', function () { delList(l.id); });
      }, { danger: true }));
    });
  }
  function suggestPanel() {
    var td = today();
    var cand = allTasks().filter(function (t) { return !t.done && t.my_day !== td; });
    var groups = [
      ['기한 지남', cand.filter(function (t) { return t.due && t.due < td; })],
      ['오늘까지', cand.filter(function (t) { return t.due === td; })],
      ['예전 오늘 할 일', cand.filter(function (t) { return t.my_day && t.my_day < td && !(t.due && t.due <= td); })],
      ['최근 추가', sortTasks(cand.filter(function (t) { return !t.due && !t.my_day; }), 'created').slice(0, 8)]
    ];
    var body = el('div', { class: 'suggest-b' }), any = false;
    groups.forEach(function (g) {
      if (!g[1].length) return; any = true;
      add(body, el('div', { class: 'group-h', text: g[0] }));
      g[1].forEach(function (t) {
        add(body, el('div', { class: 'sg' },
          el('div', { class: 'task-body' }, el('div', { class: 'task-title', text: t.title }), metaLine(t, 'search')),
          el('button', { class: 'addmd', title: '오늘 할 일에 추가', html: ico('plus'), onclick: function () { t.my_day = td; putTask(t); } })));
      });
    });
    if (!any) add(body, emptyBox('✨', '지금은 제안할 작업이 없습니다'));
    return el('div', { class: 'suggest' },
      el('div', { class: 'suggest-h' }, el('h3', { text: '💡 제안' }), el('button', { class: 'head-btn', style: 'color:var(--muted)', html: ico('x'), onclick: function () { UI.suggest = false; render(); } })),
      body);
  }

  /* --- 상세 --- */
  function renderDetail() {
    var d = $('#detail'); d.innerHTML = '';
    var t = UI.sel && S.tasks[UI.sel];
    if (!t) return;
    var info = viewInfo(t.list_id || 'inbox');
    d.style.cssText = themeVars(S.lists[t.list_id] ? S.lists[t.list_id].theme : 'blue');

    add(d, el('div', { class: 'd-close-top' },
      el('button', { class: 'hide-d', html: ico('left'), 'aria-label': '뒤로', onclick: closeDetail }),
      el('button', { class: 'hide-m', html: ico('x'), title: '닫기 (Esc)', onclick: closeDetail })));
    var sc = el('div', { class: 'd-scroll' });

    add(sc, el('div', { class: 'd-list', html: (info.emoji ? info.emoji + ' ' : ico(t.list_id ? 'list' : 'home')) + '<span>' + escapeHtml(info.name) + '</span>' }));
    // 제목 + 단계
    var card = el('div', { class: 'card' });
    var ta = el('textarea', { class: 'auto', rows: 1, 'data-k': 'd-title', placeholder: '작업 제목' });
    ta.value = t.title;
    ta.oninput = function () { t.title = ta.value.replace(/\n/g, ' '); autosize(ta); lazyPut(t); renderSideMainOnly(); };
    ta.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); ta.blur(); } };
    add(card, el('div', { class: 'd-title' + (t.done ? ' done' : '') },
      el('button', { class: 'check' + (t.done ? ' on' : ''), html: ico('check'), onclick: function () { toggleDone(t); } }),
      ta,
      el('button', { class: 'star', html: ico(t.important ? 'starF' : 'star'), onclick: function () { toggleImportant(t); } })));
    (t.steps || []).forEach(function (s, i) {
      var si = el('input', { type: 'text', value: s.title, 'data-k': 'step-' + s.id });
      si.oninput = function () { s.title = si.value; lazyPut(t); };
      si.onkeydown = function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); var n = $('[data-k="step-new"]'); if (n) n.focus(); } };
      si.onblur = function () { if (!si.value.trim()) { t.steps.splice(t.steps.indexOf(s), 1); putTask(t); } };
      add(card, el('div', { class: 'step' + (s.done ? ' done' : '') },
        el('button', { class: 'check' + (s.done ? ' on' : ''), html: ico('check'), onclick: function () { s.done = !s.done; if (s.done) playDing(); putTask(t); } }),
        si,
        el('button', { class: 'x', html: ico('x'), title: '단계 삭제', onclick: function () { t.steps.splice(t.steps.indexOf(s), 1); putTask(t); } })));
    });
    var ns = el('input', { type: 'text', placeholder: (t.steps && t.steps.length ? '다음 단계' : '단계 추가'), 'data-k': 'step-new', enterkeyhint: 'enter' });
    ns.onkeydown = function (e) {
      if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229 && ns.value.trim()) {
        e.preventDefault(); t.steps = t.steps || []; t.steps.push({ id: uuid(), title: ns.value.trim(), done: false }); putTask(t);
      }
    };
    add(card, el('div', { class: 'step-add' }, el('span', { html: ico('plus') }), ns));
    add(sc, card);

    // 오늘 할 일
    var md = t.my_day === today();
    add(sc, el('div', { class: 'card' }, rowBtn('sun', md ? '오늘 할 일에 추가됨' : '오늘 할 일에 추가', null, md, function () { toggleMyDay(t); }, md ? function () { t.my_day = null; putTask(t); } : null)));
    // 알림 / 기한 / 반복
    var c2 = el('div', { class: 'card' });
    add(c2, rowBtn('bell', t.remind_at ? fmtTime(t.remind_at) + ' 알림' : '미리 알림', t.remind_at ? fmtDate(dstr(new Date(t.remind_at)), true) : null, !!t.remind_at,
      function (e) { remindPop(e.currentTarget, t.remind_at, function (x) { t.remind_at = x; putTask(t); }); }, t.remind_at ? function () { t.remind_at = null; putTask(t); } : null));
    add(c2, rowBtn('cal', t.due ? fmtDate(t.due, true) + ' 까지' : '기한 설정', null, !!t.due,
      function (e) { duePop(e.currentTarget, t.due, function (x) { t.due = x; if (!x) t.repeat = null; putTask(t); }); }, t.due ? function () { t.due = null; t.repeat = null; putTask(t); } : null));
    add(c2, rowBtn('repeat', t.repeat ? repeatName(t.repeat) : '반복', null, !!t.repeat,
      function (e) { repeatPop(e.currentTarget, t.repeat, function (x) { t.repeat = x; if (x && !t.due) t.due = today(); putTask(t); }); }, t.repeat ? function () { t.repeat = null; putTask(t); } : null));
    add(sc, c2);
    // 목록
    add(sc, el('div', { class: 'card' }, rowBtn('move', '목록: ' + listName(t.list_id), null, false, function (e) { movePop(e.currentTarget, t); })));
    // 메모
    var note = el('textarea', { placeholder: '메모 추가', 'data-k': 'd-note', class: 'auto' });
    note.value = t.note || '';
    note.oninput = function () { t.note = note.value; autosize(note); lazyPut(t); };
    note.onblur = function () { renderSideMainOnly(); };
    add(sc, el('div', { class: 'card note' }, note));
    add(d, sc);

    var created = new Date(t.created_at);
    add(d, el('div', { class: 'd-foot' },
      el('button', { class: 'hide-m', html: ico('right'), title: '닫기', onclick: closeDetail }),
      el('span', { class: 'grow', text: t.done && t.done_at ? fmtDate(dstr(new Date(t.done_at))) + ' 완료됨' : (dstr(created) === today() ? '오늘' : fmtDate(dstr(created))) + ' 만듦' }),
      el('button', { class: 'del', html: ico('trash'), title: '작업 삭제', onclick: function () { removeTask(t); } })));
  }
  function rowBtn(icon, label, small, set, fn, clear) {
    var b = el('button', { class: 'row-btn' + (set ? ' set' : ''), onclick: fn });
    b.innerHTML = ico(icon);
    add(b, el('span', { class: 'val' }, label, small ? el('small', { text: small }) : null));
    if (clear) add(b, el('span', { class: 'x', html: ico('x'), title: '제거', onclick: function (e) { e.stopPropagation(); clear(); } }));
    return b;
  }
  function closeDetail() { UI.sel = null; UI.pane = 'list'; render(); }
  function escapeHtml(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var renderSideMainOnly = debounce(function () {
    var a = document.activeElement;
    if (a && $('#detail').contains(a)) { renderSide(); renderMainKeep(); } else render();
  }, 200);
  function renderMainKeep() {
    var n = $('.tasks'), st = n ? n.scrollTop : 0; renderMain(); var m = $('.tasks'); if (m) m.scrollTop = st;
  }

  /* ================= 모바일 뒤로가기 ================= */
  function pushNav() { if (innerWidth <= 760) history.pushState({ pane: UI.pane }, ''); }
  window.addEventListener('popstate', function () {
    if (UI.pane === 'detail') { UI.pane = 'list'; UI.sel = null; }
    else if (UI.pane === 'list') { UI.pane = 'home'; }
    render();
  });

  /* ================= 단축키 ================= */
  document.addEventListener('keydown', function (e) {
    if (!built) return;
    var mod = e.ctrlKey || e.metaKey;
    if (mod && (e.key === 'n' || e.key === 'N')) { e.preventDefault(); var a = $('[data-k="add"]'); if (a) a.focus(); }
    else if (mod && (e.key === 'f' || e.key === 'F')) { e.preventDefault(); $('[data-k="search"]').focus(); }
    else if (mod && e.shiftKey && (e.key === 'L' || e.key === 'l')) { e.preventDefault(); createList(); }
    else if (e.key === 'Escape') {
      if ($('.pop')) closePop(); else if ($('.sheet-wrap')) $('.sheet-wrap').remove();
      else if (UI.suggest) { UI.suggest = false; render(); }
      else if (UI.sel) closeDetail();
    }
    else if (e.key === 'Delete' && UI.sel && !/INPUT|TEXTAREA/.test(document.activeElement.tagName) && !document.activeElement.isContentEditable) {
      removeTask(S.tasks[UI.sel]);
    }
  });

  /* ================= 시작 ================= */
  function startCommon() {
    if (!built) buildShell();
    UI.pane = innerWidth <= 760 ? 'home' : 'list';
    if (!SMART_BY[UI.view] && !S.lists[UI.view]) UI.view = 'myday';
    render();
    clearInterval(startCommon.t);
    startCommon.t = setInterval(function () { checkReminders(); if (startCommon.day !== today()) { startCommon.day = today(); render(); } }, 20000);
    startCommon.day = today();
    setTimeout(checkReminders, 1500);
    if ('Notification' in window && Notification.permission === 'default' && allTasks().some(function (t) { return t.remind_at && !t.done; })) askNotify();
  }
  function startLocal() {
    S.mode = 'local'; S.user = null; loadCache(); importMyLog(); startCommon();
  }
  function startCloud(user) {
    S.mode = 'cloud'; S.user = { id: user.id, email: user.email };
    loadCache();
    // 로그인 없이 쓰던 할 일이 있으면 계정으로 옮김
    var local = lsGet('todo.cache.local', null);
    if (local && (Object.keys(local.lists || {}).length || Object.keys(local.tasks || {}).length)) {
      var n = 0;
      Object.values(local.lists || {}).forEach(function (l) { l.user_id = user.id; S.lists[l.id] = l; S.queue.push({ table: 'todo_lists', id: l.id, kind: 'upsert', row: l }); });
      Object.values(local.tasks || {}).forEach(function (t) { t.user_id = user.id; S.tasks[t.id] = t; S.queue.push({ table: 'todo_tasks', id: t.id, kind: 'upsert', row: t }); n++; });
      saveQueue(); saveCache(); localStorage.removeItem('todo.cache.local');
      if (n) setTimeout(function () { toast('이 기기에만 있던 작업 ' + n + '개를 계정으로 옮겼습니다'); }, 800);
    }
    importMyLog();
    startCommon();
    pull();
    subscribe();
  }

  window.addEventListener('online', function () { S.online = true; flush(); pull(); });
  window.addEventListener('offline', function () { S.online = false; renderSync(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && S.mode === 'cloud') { pull(); } });
  window.addEventListener('resize', debounce(function () { if (built) render(); }, 150));

  sb.auth.onAuthStateChange(function (ev, session) {
    if (ev === 'PASSWORD_RECOVERY') {
      var p = prompt('새 비밀번호를 입력하세요 (8자 이상)');
      if (p && p.length >= 8) sb.auth.updateUser({ password: p }).then(function (r) { alert(r.error ? r.error.message : '비밀번호를 바꿨습니다.'); });
    }
    if (ev === 'SIGNED_OUT' && S.mode === 'cloud') location.reload();
  });

  (async function boot() {
    if ('serviceWorker' in navigator && /^https?:/.test(location.protocol) && location.hostname !== 'localhost') {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
    var r = await sb.auth.getSession();
    var session = r.data && r.data.session;
    if (session) return startCloud(session.user);
    if (localStorage.getItem('todo.mode') === 'local') return startLocal();
    renderLogin();
  })();

  // 디버그/테스트용
  window.__todo = { S: S, UI: UI, render: render };
})();

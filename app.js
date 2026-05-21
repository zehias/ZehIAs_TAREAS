/* ══════════════════════════════════════════════════════════════════
   ZehIAs — Upgraded Frontend Application
   ══════════════════════════════════════════════════════════════════ */

// ─── STATE ────────────────────────────────────────────────────────
const STATE = {
  projects: [],
  tasks: [],
  blocks: [],
  currentWeekStart: startOfWeek(new Date()),
  activePanel: 'calendar',
  activeProjectFilter: null,
  sidebarCollapsed: false,
  // Drag-to-create state
  dragState: null,
  // Attachments (in-memory for current modal)
  attachments: { block: [], project: [], task: [] },
  
  // Popup tracking
  activePopupAnchor: null,
  activePopupBlock: null,

  // Netlify LocalStorage fallback mode
  isLocalStorageMode: false
};

const HOUR_H = 60;
const DAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const DAYS_FULL = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

// ─── UTILS ────────────────────────────────────────────────────────
function startOfWeek(d) {
  const day = new Date(d);
  day.setDate(day.getDate() - day.getDay());
  day.setHours(0, 0, 0, 0);
  return day;
}

function addDays(d, n) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

function fmt(d) {
  return d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', hour12: false });
}

function fmtDate(d) {
  return d.toLocaleDateString('es', { day: '2-digit', month: 'short' });
}

function toLocalISO(d) {
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function parseLocalDT(str) {
  if (!str) return new Date();
  return new Date(str.endsWith('Z') ? str : str + 'Z');
}

function minutesToTop(h, m) {
  return (h + m / 60) * HOUR_H;
}

function topToSlot(px) {
  const totalMin = Math.round((px / HOUR_H) * 60 / 15) * 15;
  return { h: Math.floor(totalMin / 60) % 24, m: totalMin % 60 };
}

function slotToMinutes(slot) {
  return slot.h * 60 + slot.m;
}

function toast(msg, duration = 2200) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.add('hidden'), duration);
}

function hexAlpha(hex, alpha) {
  const r = parseInt(hex.slice(1,3),16);
  const g = parseInt(hex.slice(3,5),16);
  const b = parseInt(hex.slice(5,7),16);
  return `rgba(${r},${g},${b},${alpha})`;
}

// ─── LOCAL STORAGE DATABASE MOCK (NETLIFY COMPATIBILITY) ────────────
function initLocalStorageData() {
  if (!localStorage.getItem('zehias_projects')) {
    const defaultProj = [
      {
        id: 1,
        title: "Planificación de Lanzamiento",
        color: "#3B82F6",
        status: "en_progreso",
        description: "Proyecto semilla cargado de forma local para explorar todas las características de la aplicación.",
        created_at: new Date().toISOString(),
        progress: 0.0
      }
    ];
    localStorage.setItem('zehias_projects', JSON.stringify(defaultProj));
  }
  if (!localStorage.getItem('zehias_tasks')) {
    const defaultTasks = [
      {
        id: 1,
        title: "Revisar agenda de la semana y auto-programar",
        priority: "alta",
        status: "pendiente",
        project_id: 1,
        created_at: new Date().toISOString(),
        subtasks: [
          { id: 1, title: "Probar el arrastre para crear bloques", completed: false, task_id: 1 },
          { id: 2, title: "Activar el Modo Enfoque", completed: false, task_id: 1 }
        ]
      }
    ];
    localStorage.setItem('zehias_tasks', JSON.stringify(defaultTasks));
  }
  if (!localStorage.getItem('zehias_blocks')) {
    const now = new Date();
    const start1 = new Date(now); start1.setHours(10, 0, 0, 0);
    const end1 = new Date(now); end1.setHours(11, 30, 0, 0);
    const defaultBlocks = [
      {
        id: 1,
        title: "Sesión de Enfoque Inicial",
        start_time: start1.toISOString(),
        end_time: end1.toISOString(),
        project_id: 1,
        notes: "Usa este bloque para experimentar con el cronograma y activar el Modo Enfoque con sonidos relajantes.",
        alert_sent: false
      }
    ];
    localStorage.setItem('zehias_blocks', JSON.stringify(defaultBlocks));
  }
}

function localApi(method, path, body) {
  const getProjects = () => JSON.parse(localStorage.getItem('zehias_projects') || '[]');
  const setProjects = (arr) => localStorage.setItem('zehias_projects', JSON.stringify(arr));
  const getTasks = () => JSON.parse(localStorage.getItem('zehias_tasks') || '[]');
  const setTasks = (arr) => localStorage.setItem('zehias_tasks', JSON.stringify(arr));
  const getBlocks = () => JSON.parse(localStorage.getItem('zehias_blocks') || '[]');
  const setBlocks = (arr) => localStorage.setItem('zehias_blocks', JSON.stringify(arr));

  const calcProjectProgress = (pid, tasksList) => {
    const projTasks = tasksList.filter(t => t.project_id === pid);
    if (!projTasks.length) return 0.0;
    const completed = projTasks.filter(t => t.status === 'completada').length;
    return Math.round((completed / projTasks.length) * 100 * 10) / 10;
  };

  // Route matches
  if (method === 'GET' && path === '/projects') {
    const projs = getProjects();
    const ts = getTasks();
    return projs.map(p => {
      p.progress = calcProjectProgress(p.id, ts);
      p.tasks = ts.filter(t => t.project_id === p.id);
      return p;
    });
  }

  if (method === 'POST' && path === '/projects') {
    const projs = getProjects();
    const newId = projs.length ? Math.max(...projs.map(p => p.id)) + 1 : 1;
    const newProj = {
      id: newId,
      title: body.title,
      color: body.color || '#3B82F6',
      status: body.status || 'en_progreso',
      description: body.description || '',
      created_at: new Date().toISOString(),
      progress: 0.0,
      tasks: []
    };
    projs.push(newProj);
    setProjects(projs);
    return newProj;
  }

  if (method === 'PUT' && path.startsWith('/projects/')) {
    const pid = parseInt(path.split('/')[2]);
    const projs = getProjects();
    const pIdx = projs.findIndex(p => p.id === pid);
    if (pIdx === -1) throw new Error("Project not found");
    projs[pIdx] = { ...projs[pIdx], ...body };
    setProjects(projs);
    const ts = getTasks();
    projs[pIdx].progress = calcProjectProgress(pid, ts);
    projs[pIdx].tasks = ts.filter(t => t.project_id === pid);
    return projs[pIdx];
  }

  if (method === 'DELETE' && path.startsWith('/projects/')) {
    const pid = parseInt(path.split('/')[2]);
    const projs = getProjects().filter(p => p.id !== pid);
    setProjects(projs);
    const ts = getTasks().filter(t => t.project_id !== pid);
    setTasks(ts);
    const bs = getBlocks().filter(b => b.project_id !== pid);
    setBlocks(bs);
    return null;
  }

  if (method === 'GET' && path === '/tasks') {
    return getTasks().sort((a,b) => new Date(b.created_at) - new Date(a.created_at));
  }

  if (method === 'POST' && path === '/tasks') {
    const ts = getTasks();
    const newId = ts.length ? Math.max(...ts.map(t => t.id)) + 1 : 1;
    const subtasks = (body.subtasks || []).map((s, idx) => ({
      id: idx + 1,
      title: s.title,
      completed: s.completed || false,
      task_id: newId
    }));
    const newTask = {
      id: newId,
      title: body.title,
      priority: body.priority || 'media',
      status: 'pendiente',
      project_id: body.project_id,
      created_at: new Date().toISOString(),
      subtasks: subtasks
    };
    ts.push(newTask);
    setTasks(ts);
    return newTask;
  }

  if (method === 'PUT' && path.startsWith('/tasks/') && path.endsWith('/toggle')) {
    const tid = parseInt(path.split('/')[2]);
    const ts = getTasks();
    const tIdx = ts.findIndex(t => t.id === tid);
    if (tIdx === -1) throw new Error("Task not found");
    ts[tIdx].status = ts[tIdx].status === 'pendiente' ? 'completada' : 'pendiente';
    setTasks(ts);
    return ts[tIdx];
  }

  if (method === 'PUT' && path.startsWith('/tasks/')) {
    const tid = parseInt(path.split('/')[2]);
    const ts = getTasks();
    const tIdx = ts.findIndex(t => t.id === tid);
    if (tIdx === -1) throw new Error("Task not found");
    ts[tIdx] = { ...ts[tIdx], ...body };
    setTasks(ts);
    return ts[tIdx];
  }

  if (method === 'DELETE' && path.startsWith('/tasks/')) {
    const tid = parseInt(path.split('/')[2]);
    const ts = getTasks().filter(t => t.id !== tid);
    setTasks(ts);
    return null;
  }

  if (method === 'PUT' && path.startsWith('/subtasks/') && path.endsWith('/toggle')) {
    const sid = parseInt(path.split('/')[2]);
    const ts = getTasks();
    let found = false;
    for (let t of ts) {
      const sIdx = (t.subtasks || []).findIndex(s => s.id === sid);
      if (sIdx !== -1) {
        t.subtasks[sIdx].completed = !t.subtasks[sIdx].completed;
        found = true;
        break;
      }
    }
    if (!found) throw new Error("Subtask not found");
    setTasks(ts);
    return null;
  }

  if (method === 'POST' && path.startsWith('/tasks/') && path.endsWith('/subtasks')) {
    const tid = parseInt(path.split('/')[2]);
    const ts = getTasks();
    const tIdx = ts.findIndex(t => t.id === tid);
    if (tIdx === -1) throw new Error("Task not found");
    const subtasks = ts[tIdx].subtasks || [];
    const newSid = Date.now();
    const newSub = {
      id: newSid,
      title: body.title,
      completed: false,
      task_id: tid
    };
    subtasks.push(newSub);
    ts[tIdx].subtasks = subtasks;
    setTasks(ts);
    return newSub;
  }

  if (method === 'GET' && path === '/blocks') {
    const bs = getBlocks();
    const projs = getProjects();
    return bs.map(b => {
      const p = projs.find(x => x.id === b.project_id);
      if (p) {
        b.project_color = p.color;
        b.project_title = p.title;
      }
      return b;
    }).sort((a,b) => new Date(a.start_time) - new Date(b.start_time));
  }

  if (method === 'POST' && path === '/blocks') {
    const bs = getBlocks();
    const newId = bs.length ? Math.max(...bs.map(b => b.id)) + 1 : 1;
    const newBlock = {
      id: newId,
      title: body.title,
      start_time: body.start_time,
      end_time: body.end_time,
      project_id: body.project_id,
      notes: body.notes || '',
      alert_sent: false
    };
    bs.push(newBlock);
    setBlocks(bs);
    return newBlock;
  }

  if (method === 'PUT' && path.startsWith('/blocks/')) {
    const bid = parseInt(path.split('/')[2]);
    const bs = getBlocks();
    const bIdx = bs.findIndex(b => b.id === bid);
    if (bIdx === -1) throw new Error("Block not found");
    bs[bIdx] = { ...bs[bIdx], ...body };
    setBlocks(bs);
    return bs[bIdx];
  }

  if (method === 'DELETE' && path.startsWith('/blocks/')) {
    const bid = parseInt(path.split('/')[2]);
    const bs = getBlocks().filter(b => b.id !== bid);
    setBlocks(bs);
    return null;
  }

  throw new Error(`Mock endpoint not supported: ${method} ${path}`);
}

// ─── API INTERCEPTOR ──────────────────────────────────────────────
async function api(method, path, body) {
  if (STATE.isLocalStorageMode) {
    await new Promise(r => setTimeout(r, 60)); // Simular latencia de red sutil
    try {
      return localApi(method, path, body);
    } catch (e) {
      console.error("Local DB Error:", e);
      throw e;
    }
  }

  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch('/api' + path, opts);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

// ─── DATA LOADING ─────────────────────────────────────────────────
async function loadAll() {
  // Comprobar si el backend responde localmente
  try {
    const testRes = await fetch('/api/projects');
    if (testRes.ok) {
      STATE.isLocalStorageMode = false;
      console.log("ZehIAs: Servidor de base de datos conectado.");
    } else {
      STATE.isLocalStorageMode = true;
      console.log("ZehIAs: Modo estático de LocalStorage activado.");
    }
  } catch (e) {
    STATE.isLocalStorageMode = true;
    console.log("ZehIAs: Modo de almacenamiento local activado (Netlify/Offline).");
  }

  // Inicializar arrays en local si corresponde
  if (STATE.isLocalStorageMode) {
    initLocalStorageData();
  }

  const storagePill = document.getElementById('storage-mode-pill');
  if (storagePill) {
    storagePill.textContent = STATE.isLocalStorageMode ? 'LOCAL' : 'SERVIDOR';
    storagePill.className = `storage-mode-pill ${STATE.isLocalStorageMode ? 'bg-amber-900/40 text-amber-400 border border-amber-800/60' : 'bg-green-900/40 text-green-400 border border-green-800/60'}`;
  }

  const [projects, tasks] = await Promise.all([
    api('GET', '/projects'),
    api('GET', '/tasks'),
  ]);
  STATE.projects = projects;
  STATE.tasks = tasks;
  await loadBlocks();
  renderAll();

  // Iniciar alertas visuales en cliente
  initClientAlerts();
}

async function loadBlocks() {
  STATE.blocks = await api('GET', '/blocks');
}

function renderAll() {
  renderSidebarProjects();
  renderCalendar();
  renderMiniCal();
  renderProjectsPanel();
  renderTasksPanel();
  renderAnalyticsPanel();
  renderTodayStats();
  updateProjectSelects();
}

// ─── SIDEBAR TOGGLE ───────────────────────────────────────────────
function toggleSidebar() {
  STATE.sidebarCollapsed = !STATE.sidebarCollapsed;
  const sidebar = document.getElementById('sidebar');
  sidebar.classList.toggle('collapsed', STATE.sidebarCollapsed);
  const btn = document.getElementById('sidebar-toggle');
  btn.title = STATE.sidebarCollapsed ? 'Expandir panel' : 'Contraer panel';
  btn.style.opacity = STATE.sidebarCollapsed ? '0.5' : '1';
}

// ─── TODAY STATS (sidebar) ────────────────────────────────────────
function renderTodayStats() {
  const el = document.getElementById('today-stats');
  if (!el) return;
  const today = new Date();
  const todayStr = today.toISOString().split('T')[0];

  const todayBlocks = STATE.blocks.filter(b => {
    const d = parseLocalDT(b.start_time);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` === todayStr;
  });

  const pendingTasks = STATE.tasks.filter(t => t.status === 'pendiente').length;
  const totalMinutes = todayBlocks.reduce((acc, b) => {
    const s = parseLocalDT(b.start_time), e = parseLocalDT(b.end_time);
    return acc + (e - s) / 60000;
  }, 0);
  const hours = (totalMinutes / 60).toFixed(1);

  el.innerHTML = `
    <div class="today-stat-box">
      <div class="today-stat-label">Bloques</div>
      <div class="today-stat-val">${todayBlocks.length}</div>
    </div>
    <div class="today-stat-box">
      <div class="today-stat-label">Horas</div>
      <div class="today-stat-val">${hours}</div>
    </div>
    <div class="today-stat-box" style="grid-column:span 2">
      <div class="today-stat-label">Tareas pendientes</div>
      <div class="today-stat-val" style="font-size:18px">${pendingTasks}</div>
    </div>`;
}

// ─── SIDEBAR PROJECTS ─────────────────────────────────────────────
function renderSidebarProjects() {
  const el = document.getElementById('sidebar-projects');
  if (!STATE.projects.length) {
    el.innerHTML = '<div style="font-size:11px;color:var(--muted-2);padding:4px 6px;">Sin proyectos aún.</div>';
    return;
  }
  el.innerHTML = STATE.projects.map(p => `
    <div class="sidebar-project ${STATE.activeProjectFilter === p.id ? 'active' : ''}"
         data-pid="${p.id}" onclick="toggleProjectFilter(${p.id})">
      <div class="dot" style="background:${p.color}; box-shadow:0 0 5px ${hexAlpha(p.color, 0.5)}"></div>
      <span class="name">${p.title}</span>
      <span class="progress-mini">${p.progress}%</span>
    </div>
  `).join('');
}

function toggleProjectFilter(pid) {
  STATE.activeProjectFilter = STATE.activeProjectFilter === pid ? null : pid;
  renderSidebarProjects();
  renderCalendar();
}

// ─── MINI CALENDAR ────────────────────────────────────────────────
function renderMiniCal() {
  const container = document.getElementById('mini-calendar');
  const today = new Date(); today.setHours(0,0,0,0);
  const ws = STATE.currentWeekStart;
  const we = addDays(ws, 6);
  const ref = new Date(ws); ref.setDate(1);
  const firstDow = ref.getDay();
  const daysInMonth = new Date(ref.getFullYear(), ref.getMonth()+1, 0).getDate();
  const dayNames = ['D','L','M','X','J','V','S'];
  let html = dayNames.map(d => `<div class="day-name">${d}</div>`).join('');
  for (let i = 0; i < firstDow; i++) html += `<div></div>`;
  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(ref.getFullYear(), ref.getMonth(), d);
    const isToday = date.getTime() === today.getTime();
    const inWeek = date >= ws && date <= we;
    html += `<div class="day-num ${isToday ? 'today' : ''} ${inWeek && !isToday ? 'in-week' : ''}"
              onclick="jumpToDay(new Date('${date.toISOString().split('T')[0]}'))">${d}</div>`;
  }
  container.innerHTML = html;
  document.getElementById('week-label').textContent = `${fmtDate(ws)} – ${fmtDate(addDays(ws, 6))}`;
}

function jumpToDay(d) {
  STATE.currentWeekStart = startOfWeek(d);
  renderMiniCal();
  renderCalendar();
}

// ─── CALENDAR ─────────────────────────────────────────────────────
function renderCalendar() {
  const ws = STATE.currentWeekStart;
  const today = new Date();

  // Day headers
  const headersEl = document.getElementById('day-headers');
  headersEl.innerHTML = Array.from({length:7}, (_, i) => {
    const d = addDays(ws, i);
    const isToday = d.toDateString() === today.toDateString();
    return `<div class="day-header-cell ${isToday ? 'is-today' : ''}">
      ${DAYS[d.getDay()]}
      <span class="day-num-header">${d.getDate()}</span>
    </div>`;
  }).join('');

  // Time axis
  const axisEl = document.getElementById('time-axis');
  axisEl.style.position = 'relative';
  axisEl.style.minHeight = HOUR_H * 24 + 'px';
  let axisHtml = '';
  for (let h = 0; h <= 24; h++) {
    axisHtml += `<div class="hour-label" style="top:${h * HOUR_H}px">${h === 24 ? '' : String(h).padStart(2,'0') + ':00'}</div>`;
  }
  axisEl.innerHTML = axisHtml;

  const gridEl = document.getElementById('calendar-grid');
  gridEl.innerHTML = '';
  gridEl.style.minHeight = HOUR_H * 24 + 'px';
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i);
    gridEl.appendChild(buildDayColumn(d, i));
  }
  updateNowLine();
}

function buildDayColumn(date, dayIndex) {
  const col = document.createElement('div');
  col.className = 'day-col';
  col.dataset.date = date.toISOString().split('T')[0];
  col.dataset.dayIndex = dayIndex;

  const bg = document.createElement('div');
  bg.className = 'col-bg';
  col.appendChild(bg);

  for (let h = 0; h < 24; h++) {
    const line = document.createElement('div');
    line.className = 'hour-line';
    line.style.top = h * HOUR_H + 'px';
    col.appendChild(line);
    const half = document.createElement('div');
    half.className = 'half-line';
    half.style.top = (h + 0.5) * HOUR_H + 'px';
    col.appendChild(half);
  }

  const dayStr = date.toISOString().split('T')[0];
  const dayBlocks = STATE.blocks.filter(b => {
    const bDate = parseLocalDT(b.start_time);
    const bStr = `${bDate.getFullYear()}-${String(bDate.getMonth()+1).padStart(2,'0')}-${String(bDate.getDate()).padStart(2,'0')}`;
    if (bStr !== dayStr) return false;
    if (STATE.activeProjectFilter && b.project_id !== STATE.activeProjectFilter) return false;
    return true;
  });

  dayBlocks.forEach(b => col.appendChild(buildBlockEl(b)));

  // Ghost + drag-selection elements
  const ghost = document.createElement('div');
  ghost.className = 'ghost-block hidden';
  ghost.id = `ghost-${dayIndex}`;
  col.appendChild(ghost);

  const dragHighlight = document.createElement('div');
  dragHighlight.className = 'drag-selection-highlight hidden';
  dragHighlight.id = `drag-hl-${dayIndex}`;
  col.appendChild(dragHighlight);

  // ── DRAG & DROP FROM TASK LIST EVENTS ──
  col.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    col.classList.add('drag-over');
  });

  col.addEventListener('dragenter', (e) => {
    e.preventDefault();
    col.classList.add('drag-over');
  });

  col.addEventListener('dragleave', () => {
    col.classList.remove('drag-over');
  });

  col.addEventListener('drop', async (e) => {
    col.classList.remove('drag-over');
    const taskIdStr = e.dataTransfer.getData('text/plain');
    if (!taskIdStr) return;
    const taskId = parseInt(taskIdStr);
    if (isNaN(taskId)) return;

    const task = STATE.tasks.find(t => t.id === taskId);
    if (!task) return;

    const y = getColY(e, col);
    const slot = topToSlot(y);
    const startTime = new Date(date);
    startTime.setHours(slot.h, slot.m, 0, 0);
    const endTime = new Date(startTime.getTime() + 60 * 60 * 1000); // 1 hour standard

    const payload = {
      title: `Enfoque: ${task.title}`,
      start_time: startTime.toISOString(),
      end_time: endTime.toISOString(),
      project_id: task.project_id,
      notes: task.notes || `Sesión de enfoque para la tarea: ${task.title}`
    };

    try {
      await api('POST', '/blocks', payload);
      toast('✓ Bloque programado desde tarea');
      await loadBlocks();
      renderCalendar();
      renderTodayStats();
    } catch (err) {
      toast('✗ Error al programar: ' + err.message);
    }
  });

  // ── MOUSE EVENTS ──
  col.addEventListener('mouseenter', (e) => {
    if (STATE.dragState && STATE.dragState.active) {
      STATE.dragState.currentDayIndex = dayIndex;
      STATE.dragState.currentDate = date;
    }
  });

  col.addEventListener('mousemove', (e) => {
    const y = getColY(e, col);
    if (STATE.dragState && STATE.dragState.active) {
      const slot = topToSlot(y);
      STATE.dragState.endSlot = slot;
      updateDragHighlight(dayIndex, STATE.dragState.startSlot, slot);
    } else {
      const ghost = document.getElementById(`ghost-${dayIndex}`);
      if (!ghost) return;
      const slot = topToSlot(y);
      const snapTop = minutesToTop(slot.h, slot.m);
      ghost.style.top = snapTop + 'px';
      ghost.style.height = HOUR_H + 'px';
      ghost.classList.remove('hidden');
    }
  });

  col.addEventListener('mouseleave', () => {
    const g = document.getElementById(`ghost-${dayIndex}`);
    if (g) g.classList.add('hidden');
  });

  col.addEventListener('mousedown', (e) => {
    if (e.target.closest('.time-block')) return;
    if (e.button !== 0) return;
    const y = getColY(e, col);
    const slot = topToSlot(y);
    STATE.dragState = {
      active: true,
      startSlot: slot,
      endSlot: slot,
      startDayIndex: dayIndex,
      startDate: date,
      currentDayIndex: dayIndex,
      currentDate: date,
    };
    const ghost = document.getElementById(`ghost-${dayIndex}`);
    if (ghost) ghost.classList.add('hidden');
    e.preventDefault();
  });

  col.addEventListener('mouseup', (e) => {
    if (!STATE.dragState || !STATE.dragState.active) return;
    finishDrag(date, dayIndex);
  });

  return col;
}

function getColY(e, col) {
  const rect = col.getBoundingClientRect();
  return e.clientY - rect.top;
}

function updateDragHighlight(dayIndex, startSlot, endSlot) {
  const hl = document.getElementById(`drag-hl-${dayIndex}`);
  if (!hl) return;
  const startMin = slotToMinutes(startSlot);
  const endMin = slotToMinutes(endSlot);
  const topMin = Math.min(startMin, endMin);
  const botMin = Math.max(startMin, endMin) + 15;
  hl.style.top = (topMin / 60) * HOUR_H + 'px';
  hl.style.height = Math.max(((botMin - topMin) / 60) * HOUR_H, 15) + 'px';
  hl.classList.remove('hidden');
}

function clearAllDragHighlights() {
  document.querySelectorAll('.drag-selection-highlight').forEach(el => el.classList.add('hidden'));
}

function finishDrag(date, dayIndex) {
  if (!STATE.dragState) return;
  const ds = STATE.dragState;
  STATE.dragState = null;
  clearAllDragHighlights();

  const startMin = slotToMinutes(ds.startSlot);
  const endMin = slotToMinutes(ds.endSlot);
  const minA = Math.min(startMin, endMin);
  const minB = Math.max(startMin, endMin) + 15;

  const start = new Date(ds.startDate);
  start.setHours(Math.floor(minA / 60), minA % 60, 0, 0);
  const end = new Date(ds.startDate);
  end.setHours(Math.floor(minB / 60), minB % 60, 0, 0);

  if (Math.abs(minB - minA) <= 15) {
    openBlockModal(null, start, new Date(start.getTime() + 3600000));
  } else {
    openBlockModal(null, start, end);
  }
}

function buildBlockEl(b) {
  const start = parseLocalDT(b.start_time);
  const end = parseLocalDT(b.end_time);
  const topPx = minutesToTop(start.getHours(), start.getMinutes());
  const durMin = (end - start) / 60000;
  const heightPx = Math.max((durMin / 60) * HOUR_H, 22);

  const project = STATE.projects.find(p => p.id === b.project_id);
  const color = b.project_color || (project ? project.color : '#3B82F6');

  const el = document.createElement('div');
  el.className = 'time-block';
  el.dataset.bid = b.id;
  el.style.top = topPx + 'px';
  el.style.height = heightPx + 'px';
  el.style.background = hexAlpha(color, 0.18);
  el.style.borderTopColor = hexAlpha(color, 0.7);
  el.style.borderLeftColor = hexAlpha(color, 0.4);
  el.style.boxShadow = `0 2px 12px ${hexAlpha(color, 0.15)}, inset 0 1px 0 ${hexAlpha(color, 0.2)}`;

  const showTime = heightPx > 32;
  el.innerHTML = `
    <div class="time-block-inner">
      <div class="time-block-title">${b.title}</div>
      ${showTime ? `<div class="time-block-time">${fmt(start)} – ${fmt(end)}</div>` : ''}
    </div>`;

  el.addEventListener('mousedown', (e) => e.stopPropagation());
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    showBlockPopup(b, el);
  });

  return el;
}

document.addEventListener('mouseup', () => {
  if (STATE.dragState && STATE.dragState.active) {
    STATE.dragState = null;
    clearAllDragHighlights();
  }
});

// ─── NOW LINE ─────────────────────────────────────────────────────
function updateNowLine() {
  document.querySelectorAll('.now-line').forEach(e => e.remove());
  const now = new Date();
  const ws = STATE.currentWeekStart;
  const today = new Date(now); today.setHours(0,0,0,0);
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i);
    if (d.toDateString() === today.toDateString()) {
      const cols = document.querySelectorAll('.day-col');
      if (cols[i]) {
        const line = document.createElement('div');
        line.className = 'now-line';
        line.style.top = minutesToTop(now.getHours(), now.getMinutes()) + 'px';
        cols[i].appendChild(line);
        const scrollEl = document.getElementById('calendar-scroll');
        if (scrollEl && !scrollEl._scrolled) {
          scrollEl._scrolled = true;
          setTimeout(() => {
            scrollEl.scrollTop = Math.max(0, minutesToTop(now.getHours(), now.getMinutes()) - 200);
          }, 100);
        }
      }
      break;
    }
  }
}

// ─── LIVE CLOCK ───────────────────────────────────────────────────
function startClock() {
  const el = document.getElementById('live-clock');
  function tick() {
    const now = new Date();
    el.textContent = now.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    updateNowLine();
  }
  tick();
  setInterval(tick, 1000);
}

// ─── SCROLL PINNED BLOCK POPUP ─────────────────────────────────────
function showBlockPopup(b, anchorEl) {
  const popup = document.getElementById('block-popup');
  const project = STATE.projects.find(p => p.id === b.project_id);
  const color = b.project_color || (project?.color ?? '#3B82F6');
  const start = parseLocalDT(b.start_time);
  const end = parseLocalDT(b.end_time);
  const durMin = Math.round((end - start) / 60000);

  popup.innerHTML = `
    <div class="popup-project-tag" style="color:${color}">
      <div style="width:6px;height:6px;border-radius:50%;background:${color}"></div>
      ${b.project_title || project?.title || '—'}
    </div>
    <div class="popup-title">${b.title}</div>
    <div class="popup-time">${fmt(start)} – ${fmt(end)} · ${durMin}min</div>
    ${b.notes ? `<div style="font-size:11px;color:var(--muted);border-top:1px solid var(--edge);padding-top:7px;margin-top:5px;">${b.notes}</div>` : ''}
    <div class="popup-actions">
      <button class="btn-ghost" style="font-size:11px;padding:4px 10px" onclick="openBlockModal(${b.id}); closePopup();">Editar</button>
      <button class="btn-danger" style="padding:4px 10px;font-size:11px" onclick="deleteBlock(${b.id}); closePopup();">Eliminar</button>
      <button class="btn-ghost" style="font-size:11px;padding:4px 10px;margin-left:auto" onclick="closePopup()">✕</button>
    </div>`;

  STATE.activePopupAnchor = anchorEl;
  STATE.activePopupBlock = b;

  repositionPopup();
  popup.classList.remove('hidden');
  setTimeout(() => document.addEventListener('click', closePopup, { once: true }), 10);
}

function repositionPopup() {
  const popup = document.getElementById('block-popup');
  if (!popup || popup.classList.contains('hidden') || !STATE.activePopupAnchor) return;

  const rect = STATE.activePopupAnchor.getBoundingClientRect();
  const calendarScroll = document.getElementById('calendar-scroll');
  const scrollRect = calendarScroll.getBoundingClientRect();

  // Si el bloque se sale del área visible del scroll, cerramos el popup
  if (rect.bottom < scrollRect.top || rect.top > scrollRect.bottom) {
    closePopup();
    return;
  }

  let left = rect.right + 8;
  if (left + 265 > window.innerWidth) {
    left = rect.left - 275;
  }
  left = Math.max(8, left);

  let top = rect.top - 20;
  const popupHeight = popup.offsetHeight || 150;
  top = Math.max(scrollRect.top + 4, Math.min(top, window.innerHeight - popupHeight - 8));

  popup.style.left = left + 'px';
  popup.style.top = top + 'px';
}

function closePopup() {
  document.getElementById('block-popup').classList.add('hidden');
  STATE.activePopupAnchor = null;
  STATE.activePopupBlock = null;
}

// ─── ATTACHMENTS HANDLER ──────────────────────────────────────────
function initAttachmentZone(zoneType, fileInputId, listId) {
  const input = document.getElementById(fileInputId);
  if (!input) return;
  STATE.attachments[zoneType] = [];

  input.addEventListener('change', () => {
    Array.from(input.files).forEach(file => {
      const reader = new FileReader();
      reader.onload = (e) => {
        STATE.attachments[zoneType].push({ name: file.name, type: file.type, data: e.target.result });
        renderAttachmentList(zoneType, listId);
      };
      if (file.type.startsWith('image/')) reader.readAsDataURL(file);
      else reader.readAsText(file);
    });
    input.value = '';
  });

  const zone = document.getElementById(zoneType === 'block' ? 'block-attach-zone' : zoneType === 'project' ? 'project-attach-zone' : 'task-attach-zone');
  if (zone) {
    zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.style.borderColor = 'var(--muted)'; });
    zone.addEventListener('dragleave', () => { zone.style.borderColor = 'var(--edge-bright)'; });
    zone.addEventListener('drop', (e) => {
      e.preventDefault();
      zone.style.borderColor = 'var(--edge-bright)';
      Array.from(e.dataTransfer.files).forEach(file => {
        const reader = new FileReader();
        reader.onload = (ev) => {
          STATE.attachments[zoneType].push({ name: file.name, type: file.type, data: ev.target.result });
          renderAttachmentList(zoneType, listId);
        };
        if (file.type.startsWith('image/')) reader.readAsDataURL(file);
        else reader.readAsText(file);
      });
    });
  }
}

function renderAttachmentList(zoneType, listId) {
  const el = document.getElementById(listId);
  if (!el) return;
  const list = STATE.attachments[zoneType];
  el.innerHTML = list.map((att, i) => {
    const isImage = att.type && att.type.startsWith('image/');
    return `<div class="attachment-chip">
      ${isImage ? `<img src="${att.data}" alt="${att.name}">` : `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`}
      <span style="max-width:80px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${att.name}</span>
      <button class="attachment-chip-remove" onclick="removeAttachment('${zoneType}', ${i}, '${listId}')">✕</button>
    </div>`;
  }).join('');
}

function removeAttachment(zoneType, idx, listId) {
  STATE.attachments[zoneType].splice(idx, 1);
  renderAttachmentList(zoneType, listId);
}

// ─── BLOCK MODAL ──────────────────────────────────────────────────
function openBlockModal(bid = null, defaultStart = null, defaultEnd = null) {
  const modal = document.getElementById('modal-block');
  document.getElementById('modal-block-title').textContent = bid ? 'Editar Bloque' : 'Nuevo Bloque';
  document.getElementById('btn-delete-block').classList.toggle('hidden', !bid);
  document.getElementById('block-edit-id').value = bid || '';
  STATE.attachments.block = [];
  renderAttachmentList('block', 'block-attachments-list');

  if (bid) {
    const b = STATE.blocks.find(x => x.id === bid);
    if (b) {
      document.getElementById('block-title').value = b.title;
      document.getElementById('block-start').value = toLocalISO(parseLocalDT(b.start_time));
      document.getElementById('block-end').value = toLocalISO(parseLocalDT(b.end_time));
      document.getElementById('block-project').value = b.project_id;
      document.getElementById('block-notes').value = b.notes || '';
    }
  } else {
    document.getElementById('block-title').value = '';
    const s = defaultStart || new Date();
    const e = defaultEnd || new Date(s.getTime() + 3600000);
    document.getElementById('block-start').value = toLocalISO(s);
    document.getElementById('block-end').value = toLocalISO(e);
    document.getElementById('block-project').value = STATE.projects[0]?.id || '';
    document.getElementById('block-notes').value = '';
  }
  modal.classList.remove('hidden');
  document.getElementById('block-title').focus();
}

async function saveBlock() {
  const bid = document.getElementById('block-edit-id').value;
  const title = document.getElementById('block-title').value.trim();
  const startStr = document.getElementById('block-start').value;
  const endStr = document.getElementById('block-end').value;
  const project_id = parseInt(document.getElementById('block-project').value);
  const notes = document.getElementById('block-notes').value;

  if (!title || !startStr || !endStr || !project_id) { toast('⚠ Completa todos los campos requeridos'); return; }
  const startDt = new Date(startStr), endDt = new Date(endStr);
  if (endDt <= startDt) { toast('⚠ El fin debe ser posterior al inicio'); return; }

  const payload = { title, start_time: startDt.toISOString(), end_time: endDt.toISOString(), project_id, notes };
  try {
    if (bid) { await api('PUT', `/blocks/${bid}`, payload); toast('✓ Bloque actualizado'); }
    else { await api('POST', '/blocks', payload); toast('✓ Bloque creado'); }
    closeModal('modal-block');
    await loadBlocks();
    renderCalendar();
    renderMiniCal();
    renderTodayStats();
  } catch (e) { toast('✗ Error: ' + e.message); }
}

async function deleteBlock(bid) {
  if (!confirm('¿Eliminar este bloque?')) return;
  await api('DELETE', `/blocks/${bid}`);
  toast('✓ Bloque eliminado');
  await loadBlocks();
  renderCalendar();
  renderTodayStats();
  closeModal('modal-block');
}

// ─── PROJECT MODAL ────────────────────────────────────────────────
function openProjectModal(pid = null) {
  const modal = document.getElementById('modal-project');
  document.getElementById('modal-project-title').textContent = pid ? 'Editar Proyecto' : 'Nuevo Proyecto';
  document.getElementById('btn-delete-project').classList.toggle('hidden', !pid);
  document.getElementById('project-edit-id').value = pid || '';
  STATE.attachments.project = [];
  renderAttachmentList('project', 'project-attachments-list');

  if (pid) {
    const p = STATE.projects.find(x => x.id === pid);
    if (p) {
      document.getElementById('project-title-input').value = p.title;
      document.getElementById('project-color').value = p.color;
      document.getElementById('project-color-hex').textContent = p.color;
      document.getElementById('project-status').value = p.status;
      document.getElementById('project-description').value = p.description || '';
      document.getElementById('project-deadline').value = '';
    }
  } else {
    document.getElementById('project-title-input').value = '';
    document.getElementById('project-color').value = '#3B82F6';
    document.getElementById('project-color-hex').textContent = '#3B82F6';
    document.getElementById('project-status').value = 'en_progreso';
    document.getElementById('project-description').value = '';
    document.getElementById('project-deadline').value = '';
  }
  modal.classList.remove('hidden');
  document.getElementById('project-title-input').focus();
}

async function saveProject() {
  const pid = document.getElementById('project-edit-id').value;
  const title = document.getElementById('project-title-input').value.trim();
  const color = document.getElementById('project-color').value;
  const status = document.getElementById('project-status').value;
  const description = document.getElementById('project-description').value;
  if (!title) { toast('⚠ El título es requerido'); return; }
  const payload = { title, color, status, description };
  try {
    if (pid) { await api('PUT', `/projects/${pid}`, payload); toast('✓ Proyecto actualizado'); }
    else { await api('POST', '/projects', payload); toast('✓ Proyecto creado'); }
    closeModal('modal-project');
    await loadAll();
  } catch (e) { toast('✗ Error: ' + e.message); }
}

async function deleteProject(pid) {
  if (!confirm('¿Eliminar este proyecto y todos sus datos?')) return;
  await api('DELETE', `/projects/${pid}`);
  toast('✓ Proyecto eliminado');
  closeModal('modal-project');
  STATE.activeProjectFilter = null;
  await loadAll();
}

// ─── TASK MODAL ───────────────────────────────────────────────────
let pendingSubtasks = [];

function openTaskModal(tid = null) {
  pendingSubtasks = [];
  const modal = document.getElementById('modal-task');
  document.getElementById('modal-task-title').textContent = tid ? 'Editar Tarea' : 'Nueva Tarea';
  document.getElementById('btn-delete-task').classList.toggle('hidden', !tid);
  document.getElementById('task-edit-id').value = tid || '';
  STATE.attachments.task = [];
  renderAttachmentList('task', 'task-attachments-list');

  if (tid) {
    const t = STATE.tasks.find(x => x.id === tid);
    if (t) {
      document.getElementById('task-title-input').value = t.title;
      document.getElementById('task-priority').value = t.priority;
      document.getElementById('task-project').value = t.project_id;
      document.getElementById('task-due-date').value = '';
      document.getElementById('task-notes-input').value = t.notes || '';
      pendingSubtasks = (t.subtasks || []).map(s => ({ ...s }));
    }
  } else {
    document.getElementById('task-title-input').value = '';
    document.getElementById('task-priority').value = 'media';
    document.getElementById('task-project').value = STATE.projects[0]?.id || '';
    document.getElementById('task-due-date').value = '';
    document.getElementById('task-notes-input').value = '';
  }
  renderSubtaskInputs();
  modal.classList.remove('hidden');
  document.getElementById('task-title-input').focus();
}

function renderSubtaskInputs() {
  const container = document.getElementById('subtasks-container');
  container.innerHTML = pendingSubtasks.map((s, i) => `
    <div class="subtask-row ${s.completed ? 'done' : ''}">
      <input type="checkbox" class="subtask-checkbox-btn" style="width:13px;height:13px" ${s.completed ? 'checked' : ''}
             onchange="pendingSubtasks[${i}].completed=this.checked;renderSubtaskInputs()"
             onclick="event.stopPropagation()">
      <span style="flex:1;font-size:11px;color:var(--ghost);margin-left:4px;">${s.title}</span>
      <button onclick="pendingSubtasks.splice(${i},1);renderSubtaskInputs()"
              style="background:none;border:none;color:var(--muted);cursor:pointer;font-size:12px">✕</button>
    </div>`).join('');
}

function addSubtask() {
  const inp = document.getElementById('new-subtask-input');
  const val = inp.value.trim();
  if (!val) return;
  pendingSubtasks.push({ title: val, completed: false });
  inp.value = '';
  renderSubtaskInputs();
}

async function saveTask() {
  const tid = document.getElementById('task-edit-id').value;
  const title = document.getElementById('task-title-input').value.trim();
  const priority = document.getElementById('task-priority').value;
  const project_id = parseInt(document.getElementById('task-project').value);
  const notes = document.getElementById('task-notes-input').value.trim();
  if (!title) { toast('⚠ El título es requerido'); return; }
  if (!project_id) { toast('⚠ Selecciona un proyecto'); return; }
  try {
    if (tid) {
      await api('PUT', `/tasks/${tid}`, { title, priority, notes });
      const newSubs = pendingSubtasks.filter(s => !s.id);
      for (const s of newSubs) await api('POST', `/tasks/${tid}/subtasks`, { title: s.title });
      toast('✓ Tarea actualizada');
    } else {
      await api('POST', '/tasks', { title, priority, project_id, notes, subtasks: pendingSubtasks });
      toast('✓ Tarea creada');
    }
    closeModal('modal-task');
    await loadAll();
  } catch (e) { toast('✗ Error: ' + e.message); }
}

async function deleteTask(tid) {
  if (!confirm('¿Eliminar esta tarea?')) return;
  await api('DELETE', `/tasks/${tid}`);
  toast('✓ Tarea eliminada');
  closeModal('modal-task');
  await loadAll();
}

async function toggleTask(taskId) {
  try {
    const updated = await api('PUT', `/tasks/${taskId}/toggle`);
    const idx = STATE.tasks.findIndex(t => t.id === taskId);
    if (idx >= 0) STATE.tasks[idx] = updated;
    const project = STATE.projects.find(p => p.id === updated.project_id);
    if (project) {
      const tasks = STATE.tasks.filter(t => t.project_id === project.id);
      const done = tasks.filter(t => t.status === 'completada').length;
      project.progress = tasks.length ? Math.round((done/tasks.length)*100*10)/10 : 0;
    }
    renderTasksPanel();
    renderProjectsPanel();
    renderSidebarProjects();
    renderTodayStats();
  } catch(e) { toast('✗ Error: ' + e.message); }
}

async function toggleSubtask(sid) {
  await api('PUT', `/subtasks/${sid}/toggle`);
  await loadAll();
}

// ─── PROJECTS PANEL (DUAL ACTION CARDS) ───────────────────────────
function renderProjectsPanel() {
  const summaryEl = document.getElementById('project-summary-row');
  if (summaryEl) {
    const total = STATE.projects.length;
    const active = STATE.projects.filter(p => p.status === 'en_progreso').length;
    const totalTasks = STATE.tasks.length;
    const completedTasks = STATE.tasks.filter(t => t.status === 'completada').length;
    const avgProgress = total ? Math.round(STATE.projects.reduce((a, p) => a + p.progress, 0) / total) : 0;
    summaryEl.innerHTML = `
      <div class="summary-stat-card">
        <div class="summary-stat-label">Total proyectos</div>
        <div class="summary-stat-val">${total}</div>
        <div class="summary-stat-sub">${active} activos</div>
      </div>
      <div class="summary-stat-card">
        <div class="summary-stat-label">Progreso promedio</div>
        <div class="summary-stat-val">${avgProgress}%</div>
        <div class="summary-stat-sub">Del total de proyectos</div>
      </div>
      <div class="summary-stat-card">
        <div class="summary-stat-label">Tareas</div>
        <div class="summary-stat-val">${completedTasks}/${totalTasks}</div>
        <div class="summary-stat-sub">completadas</div>
      </div>`;
  }

  const el = document.getElementById('projects-grid');
  if (!STATE.projects.length) {
    el.innerHTML = '<div class="empty-state" style="grid-column:span 2">Sin proyectos. Crea el primero.</div>';
    return;
  }
  el.innerHTML = STATE.projects.map(p => {
    const tasks = STATE.tasks.filter(t => t.project_id === p.id);
    const done = tasks.filter(t => t.status === 'completada').length;
    const statusLabel = { en_progreso: 'En Progreso', pausado: 'Pausado', completado: 'Completado' }[p.status] || p.status;
    const pendingTasksPreview = tasks.filter(t => t.status === 'pendiente').slice(0, 3);

    return `
    <div class="project-card" style="--project-color:${p.color}">
      <div class="project-card-header">
        <div class="project-color-pill" style="background:${p.color};box-shadow:0 0 8px ${hexAlpha(p.color,0.4)}"></div>
        <div class="project-title">${p.title}</div>
        <span class="status-badge status-${p.status}">${statusLabel}</span>
      </div>
      <div class="progress-bar-wrap">
        <div class="progress-bar-fill" style="width:${p.progress}%;background:${p.color}"></div>
      </div>
      <div class="progress-label">
        <span>${done}/${tasks.length} tareas</span>
        <span style="color:${p.color}">${p.progress}%</span>
      </div>
      ${p.description ? `<div class="project-desc">${p.description}</div>` : ''}
      ${pendingTasksPreview.length > 0 ? `
        <div class="project-tasks-preview">
          ${pendingTasksPreview.map(t => {
            const pc = { alta:'var(--red)', media:'var(--amber)', baja:'var(--green)' }[t.priority];
            return `<div class="project-task-chip">
              <div style="width:5px;height:5px;border-radius:50%;background:${pc};flex-shrink:0"></div>
              <span style="flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${t.title}</span>
            </div>`;
          }).join('')}
          ${tasks.filter(t => t.status === 'pendiente').length > 3 ? `<div style="font-size:10px;color:var(--muted);padding:2px 0">+${tasks.filter(t=>t.status==='pendiente').length - 3} más pendientes</div>` : ''}
        </div>` : ''}
      
      <!-- BOTONES DE DOBLE ACCIÓN -->
      <div class="project-card-actions mt-4 pt-3 border-t border-edge flex gap-2">
        <button class="project-action-btn view-tasks" onclick="viewProjectTasks(event, ${p.id})">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
          Ver tareas
        </button>
        <button class="project-action-btn edit-project" onclick="event.stopPropagation(); openProjectModal(${p.id})">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 02 2h14a2 2 0 0 02-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          Editar
        </button>
      </div>
    </div>`;
  }).join('');
}

function viewProjectTasks(event, pid) {
  if (event) event.stopPropagation();
  const filterEl = document.getElementById('task-filter-project');
  if (filterEl) {
    filterEl.value = pid;
    const statusFilter = document.getElementById('task-filter-status');
    if (statusFilter) statusFilter.value = '';
  }
  renderTasksPanel();
  switchPanel('tasks');
  toast('Filtro aplicado por proyecto');
}

// ─── TASKS GRID PANEL REDESIGN (INNOVACIÓN) ───────────────────────
function renderTasksPanel() {
  const statsEl = document.getElementById('task-stats-row');
  if (statsEl) {
    const total = STATE.tasks.length;
    const pending = STATE.tasks.filter(t => t.status === 'pendiente').length;
    const completed = STATE.tasks.filter(t => t.status === 'completada').length;
    const highPrio = STATE.tasks.filter(t => t.priority === 'alta' && t.status === 'pendiente').length;
    statsEl.innerHTML = `
      <div class="summary-stat-card" style="flex:none;min-width:100px;padding:10px 14px">
        <div class="summary-stat-label">Total</div>
        <div class="summary-stat-val" style="font-size:20px">${total}</div>
      </div>
      <div class="summary-stat-card" style="flex:none;min-width:100px;padding:10px 14px">
        <div class="summary-stat-label">Pendientes</div>
        <div class="summary-stat-val" style="font-size:20px;color:var(--amber)">${pending}</div>
      </div>
      <div class="summary-stat-card" style="flex:none;min-width:100px;padding:10px 14px">
        <div class="summary-stat-label">Completadas</div>
        <div class="summary-stat-val" style="font-size:20px;color:var(--green)">${completed}</div>
      </div>
      <div class="summary-stat-card" style="flex:none;min-width:100px;padding:10px 14px">
        <div class="summary-stat-label">Alta prioridad</div>
        <div class="summary-stat-val" style="font-size:20px;color:var(--red)">${highPrio}</div>
      </div>`;
  }

  const el = document.getElementById('tasks-list');
  const filterPid = document.getElementById('task-filter-project').value;
  const filterStatus = document.getElementById('task-filter-status')?.value || '';

  let tasks = [...STATE.tasks];
  if (filterPid) tasks = tasks.filter(t => t.project_id === parseInt(filterPid));
  if (filterStatus) tasks = tasks.filter(t => t.status === filterStatus);

  if (!tasks.length) {
    el.innerHTML = '<div class="empty-state" style="grid-column:span 3">Sin tareas que coincidan con los filtros. Crea una nueva.</div>';
    return;
  }

  el.className = 'tasks-grid-layout';

  el.innerHTML = tasks.map(t => {
    const project = STATE.projects.find(p => p.id === t.project_id) || { title: 'Sin Proyecto', color: '#6B7280' };
    const isDone = t.status === 'completada';
    const priorityColors = { alta: 'var(--red)', media: 'var(--amber)', baja: 'var(--green)' };
    const priorityLabels = { alta: 'Alta', media: 'Media', baja: 'Baja' };
    const priorityColor = priorityColors[t.priority] || '#6B7280';
    const subtasks = t.subtasks || [];
    const doneSubtasks = subtasks.filter(s => s.completed).length;
    const subtaskPercent = subtasks.length ? Math.round((doneSubtasks / subtasks.length) * 100) : 0;

    return `
    <div class="task-card ${isDone ? 'done' : ''}" ${isDone ? '' : 'draggable="true"'} data-drag-tid="${t.id}" style="--project-color:${project.color}">
      <div class="task-card-header flex items-center justify-between gap-2 mb-3">
        <span class="project-tag" style="color:${project.color}; border-color:${hexAlpha(project.color, 0.3)}; background:${hexAlpha(project.color, 0.05)}">
          <span class="project-tag-dot" style="background:${project.color}"></span>
          ${project.title}
        </span>
        <span class="task-priority-badge" style="background:${hexAlpha(priorityColor, 0.12)}; color:${priorityColor}; border: 1px solid ${hexAlpha(priorityColor, 0.25)}">
          ${priorityLabels[t.priority] || t.priority}
        </span>
      </div>
      
      <div class="task-card-body flex-1">
        <h3 class="task-card-title mb-1.5">${t.title}</h3>
        ${t.notes ? `<p class="task-card-notes mt-1.5">${t.notes}</p>` : ''}
      </div>

      ${subtasks.length > 0 ? `
      <div class="task-card-subtasks mt-4">
        <div class="flex justify-between items-center text-[10px] text-muted mb-1.5">
          <span>Subtareas</span>
          <span>${doneSubtasks}/${subtasks.length} (${subtaskPercent}%)</span>
        </div>
        <div class="progress-bar-wrap" style="height:3px; margin: 4px 0 8px;">
          <div class="progress-bar-fill" style="width:${subtaskPercent}%; background:${project.color}"></div>
        </div>
        <div class="subtask-list custom-scroll max-h-24 overflow-y-auto">
          ${subtasks.map(s => `
            <div class="subtask-row flex items-center gap-2 ${s.completed ? 'done' : ''}">
              <input type="checkbox" class="subtask-checkbox-btn" ${s.completed ? 'checked' : ''}
                     data-subtask-id="${s.id}" onclick="event.stopPropagation()">
              <span class="subtask-title-text">${s.title}</span>
            </div>`).join('')}
        </div>
      </div>` : ''}

      <div class="task-card-footer mt-4 pt-3 border-t border-edge flex items-center justify-between">
        <button class="task-check-btn ${isDone ? 'checked' : ''}" data-task-id="${t.id}" onclick="event.stopPropagation()">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg>
          ${isDone ? 'Completada' : 'Completar'}
        </button>
        <div class="flex gap-1">
          <button data-edit-task="${t.id}" class="task-icon-btn" title="Editar Tarea" onclick="event.stopPropagation()">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 02 2h14a2 2 0 0 02-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button data-delete-task="${t.id}" class="task-icon-btn delete" title="Eliminar Tarea" onclick="event.stopPropagation()">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </div>
      </div>
    </div>`;
  }).join('');

  // Drag & drop event listeners on task cards
  el.querySelectorAll('.task-card[draggable="true"]').forEach(card => {
    card.addEventListener('dragstart', (e) => {
      card.classList.add('dragging');
      e.dataTransfer.setData('text/plain', card.dataset.dragTid);
      e.dataTransfer.effectAllowed = 'move';
    });

    card.addEventListener('dragend', () => {
      card.classList.remove('dragging');
    });
  });

  // Attach events
  el.querySelectorAll('button[data-task-id]').forEach(btn => {
    btn.addEventListener('click', function() {
      const id = parseInt(this.dataset.taskId);
      toggleTask(id);
    });
  });

  el.querySelectorAll('input[data-subtask-id]').forEach(cb => {
    cb.addEventListener('change', function() {
      const id = parseInt(this.dataset.subtaskId);
      toggleSubtask(id);
    });
  });

  el.querySelectorAll('button[data-edit-task]').forEach(btn => {
    btn.addEventListener('click', function() {
      openTaskModal(parseInt(this.dataset.editTask));
    });
  });

  el.querySelectorAll('button[data-delete-task]').forEach(btn => {
    btn.addEventListener('click', function() {
      deleteTask(parseInt(this.dataset.deleteTask));
    });
  });
}

// ─── ANALYTICS PANEL & PRODUCTIVITY FOCUS SCORE ───────────────────
function renderAnalyticsPanel() {
  const el = document.getElementById('analytics-content');
  if (!el) return;

  const totalProjects = STATE.projects.length;
  const activeProjects = STATE.projects.filter(p => p.status === 'en_progreso').length;
  const totalTasks = STATE.tasks.length;
  const completedTasks = STATE.tasks.filter(t => t.status === 'completada').length;
  const completionRate = totalTasks ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const ws = STATE.currentWeekStart;
  const we = addDays(ws, 7);
  const weekBlocks = STATE.blocks.filter(b => {
    const d = parseLocalDT(b.start_time);
    return d >= ws && d < we;
  });
  const weekHours = weekBlocks.reduce((acc, b) => {
    const s = parseLocalDT(b.start_time), e = parseLocalDT(b.end_time);
    return acc + (e - s) / 3600000;
  }, 0);

  const byPriority = { alta: 0, media: 0, baja: 0 };
  STATE.tasks.filter(t => t.status === 'pendiente').forEach(t => { byPriority[t.priority]++; });

  // FOCUS SCORE CALCULATION
  const today = new Date();
  const todayStr = today.toISOString().split('T')[0];
  const todayBlocks = STATE.blocks.filter(b => {
    const d = parseLocalDT(b.start_time);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` === todayStr;
  });
  const todayHours = todayBlocks.reduce((acc, b) => {
    const s = parseLocalDT(b.start_time), e = parseLocalDT(b.end_time);
    return acc + (e - s) / 3600000;
  }, 0);

  const taskWeight = totalTasks ? (completedTasks / totalTasks) * 40 : 20;
  const hoursWeight = Math.min(40, (todayHours / 4) * 40);
  const subtaskWeight = STATE.tasks.some(t => t.subtasks?.length) 
    ? (() => {
        let totalSubs = 0, doneSubs = 0;
        STATE.tasks.forEach(t => {
          totalSubs += (t.subtasks || []).length;
          doneSubs += (t.subtasks || []).filter(s => s.completed).length;
        });
        return totalSubs ? (doneSubs / totalSubs) * 20 : 10;
      })()
    : 10;
    
  const focusScore = Math.min(100, Math.round(taskWeight + hoursWeight + subtaskWeight + 20));

  el.innerHTML = `
    <div class="analytics-grid">
      <!-- FOCUS SCORE CARD -->
      <div class="analytics-card" style="background: linear-gradient(135deg, rgba(255,255,255,0.02) 0%, transparent 100%);">
        <div class="analytics-card-title flex items-center justify-between">
          <span>Focus Score Diario</span>
          <span class="storage-mode-pill" style="background: rgba(59, 130, 246, 0.12); color: #3B82F6; border: 1px solid rgba(59, 130, 246, 0.2)">Premium</span>
        </div>
        <div class="flex items-center gap-4 mt-2">
          <div class="analytics-big-num" style="color:var(--white); text-shadow: 0 0 15px rgba(255,255,255,0.05)">${focusScore}<span style="font-size:18px;color:var(--muted)">/100</span></div>
          <div class="text-xs text-left">
            <div style="font-weight:700; color:${focusScore >= 80 ? 'var(--green)' : focusScore >= 50 ? 'var(--amber)' : 'var(--red)'}">
              ${focusScore >= 80 ? 'Productividad Excelente' : focusScore >= 50 ? 'Enfoque Moderado' : 'Es hora de Enfocarse'}
            </div>
            <div class="text-muted" style="margin-top:2.5px">${todayHours.toFixed(1)}h programadas hoy</div>
          </div>
        </div>
        <div style="margin-top:14px">
          <div class="progress-bar-wrap" style="height:5px">
            <div class="progress-bar-fill" style="width:${focusScore}%; background: linear-gradient(90deg, #3B82F6, #10B981)"></div>
          </div>
        </div>
      </div>

      <div class="analytics-card">
        <div class="analytics-card-title">Tasa de completado</div>
        <div class="analytics-big-num">${completionRate}%</div>
        <div class="analytics-sub">${completedTasks} de ${totalTasks} tareas</div>
        <div style="margin-top:14px">
          <div class="progress-bar-wrap" style="height:5px">
            <div class="progress-bar-fill" style="width:${completionRate}%;background:var(--green)"></div>
          </div>
        </div>
      </div>
      <div class="analytics-card">
        <div class="analytics-card-title">Horas bloqueadas esta semana</div>
        <div class="analytics-big-num">${weekHours.toFixed(1)}h</div>
        <div class="analytics-sub">${weekBlocks.length} bloques planificados</div>
      </div>
      <div class="analytics-card">
        <div class="analytics-card-title">Proyectos activos</div>
        <div class="analytics-big-num">${activeProjects}</div>
        <div class="analytics-sub">de ${totalProjects} proyectos totales</div>
      </div>
    </div>

    <!-- CANVAS FOCUS HOURS CHART -->
    <div class="analytics-card mb-4" style="background: var(--surface-1); border: 1px solid var(--edge);">
      <div class="analytics-card-title flex items-center justify-between">
        <span>Horas de Enfoque Diario (Semana Actual)</span>
        <span class="text-muted text-[10px]" id="chart-week-label">${fmtDate(ws)} – ${fmtDate(addDays(ws, 6))}</span>
      </div>
      <div style="position: relative; width: 100%; height: 200px; margin-top: 10px;">
        <canvas id="analytics-chart-canvas" style="display: block; width: 100%; height: 100%;"></canvas>
      </div>
    </div>

    <!-- Project progress bars -->
    <div class="analytics-card" style="margin-bottom:16px">
      <div class="analytics-card-title">Progreso por proyecto</div>
      <div style="margin-top:10px">
        ${STATE.projects.map(p => `
          <div class="project-bar-row">
            <div class="project-bar-label">${p.title}</div>
            <div class="project-bar-track">
              <div class="project-bar-fill" style="width:${p.progress}%;background:${p.color}"></div>
            </div>
            <div class="project-bar-pct" style="color:${p.color}">${p.progress}%</div>
          </div>`).join('')}
      </div>
    </div>`;

  setTimeout(renderFocusHoursChart, 50);
}

// ─── SELECTS ──────────────────────────────────────────────────────
function updateProjectSelects() {
  const selects = ['block-project', 'task-project', 'task-filter-project', 'quick-add-task-project'];
  selects.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const currentVal = el.value;
    const isFilter = id === 'task-filter-project';
    el.innerHTML = (isFilter ? '<option value="">Todos los proyectos</option>' : '') +
      STATE.projects.map(p => `<option value="${p.id}" ${currentVal == p.id ? 'selected' : ''}>${p.title}</option>`).join('');
  });
}

// ─── PANEL NAVIGATION ─────────────────────────────────────────────
function switchPanel(name) {
  const panels = ['calendar', 'projects', 'tasks', 'analytics'];
  panels.forEach(p => {
    document.getElementById(`panel-${p}`)?.classList.toggle('hidden', p !== name);
    document.getElementById(`panel-${p}`)?.classList.toggle('flex', p === name && p === 'calendar');
  });
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.panel === name);
  });
  STATE.activePanel = name;
  closePopup();
}

// ─── MODAL CLOSE ──────────────────────────────────────────────────
function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

// ─── BACKUP / EXPORT & IMPORT ─────────────────────────────────────
function exportData() {
  const backup = {
    projects: JSON.parse(localStorage.getItem('zehias_projects') || '[]'),
    tasks: JSON.parse(localStorage.getItem('zehias_tasks') || '[]'),
    blocks: JSON.parse(localStorage.getItem('zehias_blocks') || '[]'),
    exported_at: new Date().toISOString(),
    version: '1.0'
  };

  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backup, null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", `zehias_backup_${new Date().toISOString().split('T')[0]}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
  toast('✓ Copia de seguridad exportada');
}

function importData(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async function(e) {
    try {
      const data = JSON.parse(e.target.result);
      if (!data.projects || !data.tasks || !data.blocks) {
        toast('⚠ Formato de copia de seguridad inválido');
        return;
      }

      if (confirm('¿Importar respaldo? Los datos locales actuales se sobrescribirán.')) {
        localStorage.setItem('zehias_projects', JSON.stringify(data.projects));
        localStorage.setItem('zehias_tasks', JSON.stringify(data.tasks));
        localStorage.setItem('zehias_blocks', JSON.stringify(data.blocks));
        toast('✓ Respaldo restaurado');
        await loadAll();
      }
    } catch (err) {
      toast('✗ Error al importar: ' + err.message);
    }
  };
  reader.readAsText(file);
  event.target.value = '';
}

// ─── BROWSER NOTIFICATIONS & CLIENT ALERTS ──────────────────────────
function initClientAlerts() {
  if ('Notification' in window) {
    if (Notification.permission === 'default') {
      document.addEventListener('click', () => {
        Notification.requestPermission();
      }, { once: true });
    }
  }
  setInterval(checkClientAlerts, 30000);
}

function checkClientAlerts() {
  if (!STATE.blocks || !STATE.blocks.length) return;
  const now = new Date();
  const tenMinutesFromNow = new Date(now.getTime() + 10 * 60 * 1000);

  STATE.blocks.forEach(b => {
    const start = parseLocalDT(b.start_time);
    if (start > now && start <= tenMinutesFromNow && !b._client_alert_sent) {
      b._client_alert_sent = true;
      sendBrowserNotification(b);
    }
  });
}

function sendBrowserNotification(block) {
  const project = STATE.projects.find(p => p.id === block.project_id);
  const title = `⏰ Próximo bloque: ${block.title}`;
  const body = `Proyecto: ${project?.title || '—'}\nInicia a las ${fmt(parseLocalDT(block.start_time))}`;
  
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(title, { body: body });
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5
      osc.frequency.setValueAtTime(880, audioCtx.currentTime + 0.12); // A5
      gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.4);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.4);
    } catch (e) {}
  } else {
    toast(`⏰ Próximo bloque: "${block.title}" inicia pronto.`);
  }
}

// ─── AUTO-SCHEDULE ENGINE (MOTION STYLE) ──────────────────────────
async function autoScheduleTasks() {
  const pendingTasks = STATE.tasks.filter(t => t.status === 'pendiente');
  if (!pendingTasks.length) {
    toast('✓ No hay tareas pendientes para programar');
    return;
  }

  const workStartHour = 9;
  const workEndHour = 18;
  let scheduledCount = 0;
  let busySlots = [];

  STATE.blocks.forEach(b => {
    busySlots.push({
      start: parseLocalDT(b.start_time),
      end: parseLocalDT(b.end_time)
    });
  });

  const overlaps = (startA, endA, startB, endB) => startA < endB && startB < endA;

  const findNextFreeSlot = (durationMs) => {
    let currentCandidate = new Date();
    currentCandidate.setMinutes(Math.ceil(currentCandidate.getMinutes() / 15) * 15, 0, 0);

    for (let day = 0; day < 3; day++) {
      let testStart = new Date(currentCandidate);
      testStart.setDate(testStart.getDate() + day);
      
      if (day > 0 || testStart.getHours() < workStartHour) {
        testStart.setHours(workStartHour, 0, 0, 0);
      }
      
      let testEnd = new Date(testStart.getTime() + durationMs);
      
      while (testEnd.getHours() < workEndHour || (testEnd.getHours() === workEndHour && testEnd.getMinutes() === 0)) {
        let isOverlapping = false;
        for (const busy of busySlots) {
          if (overlaps(testStart, testEnd, busy.start, busy.end)) {
            isOverlapping = true;
            break;
          }
        }

        if (!isOverlapping) {
          return { start: testStart, end: testEnd };
        }

        testStart = new Date(testStart.getTime() + 30 * 60 * 1000);
        testEnd = new Date(testStart.getTime() + durationMs);
      }
    }
    return null;
  };

  const tasksToSchedule = pendingTasks.slice(0, 5);
  toast('⚙ Analizando agenda y auto-programando...');

  for (const task of tasksToSchedule) {
    const alreadyBlocked = STATE.blocks.some(b => b.title.includes(task.title));
    if (alreadyBlocked) continue;

    const duration = 60 * 60 * 1000; // 1 Hora
    const slot = findNextFreeSlot(duration);
    
    if (slot) {
      const payload = {
        title: `Enfoque: ${task.title}`,
        start_time: slot.start.toISOString(),
        end_time: slot.end.toISOString(),
        project_id: task.project_id,
        notes: `Programado automáticamente para resolver: "${task.title}".`
      };
      
      await api('POST', '/blocks', payload);
      busySlots.push({ start: slot.start, end: slot.end });
      scheduledCount++;
    }
  }

  if (scheduledCount > 0) {
    toast(`✓ Se auto-programaron ${scheduledCount} tareas en tu agenda`);
    await loadBlocks();
    renderCalendar();
    renderTodayStats();
  } else {
    toast('✓ Todas tus tareas ya están programadas o agenda llena');
  }
}

// ─── FOCUS MODE TIMER & AUDIO SYNTHESIS ───────────────────────────
let focusInterval = null;
let focusTimeRemaining = 25 * 60;
let focusTimerRunning = false;
let ambientAudioNodes = null;

function openFocusMode() {
  const overlay = document.getElementById('focus-overlay');
  overlay.classList.remove('hidden');
  
  const now = new Date();
  const currentBlock = STATE.blocks.find(b => {
    const s = parseLocalDT(b.start_time);
    const e = parseLocalDT(b.end_time);
    return now >= s && now < e;
  });

  const titleEl = document.getElementById('focus-block-title');
  const projectTag = document.getElementById('focus-project-tag');
  const sublist = document.getElementById('focus-subtasks-list');
  const subtitleEl = document.getElementById('focus-block-subtitle');

  if (currentBlock) {
    titleEl.textContent = currentBlock.title;
    const project = STATE.projects.find(p => p.id === currentBlock.project_id);
    const color = currentBlock.project_color || (project?.color ?? '#3B82F6');
    projectTag.textContent = project?.title || 'PROYECTO';
    projectTag.style.color = color;
    projectTag.style.borderColor = hexAlpha(color, 0.3);
    projectTag.style.background = hexAlpha(color, 0.08);
    subtitleEl.textContent = currentBlock.notes || 'Bloque planificado en ejecución';

    const projTasks = STATE.tasks.filter(t => t.project_id === currentBlock.project_id && t.status === 'pendiente');
    if (projTasks.length) {
      const task = projTasks[0];
      const subs = task.subtasks || [];
      if (subs.length) {
        sublist.innerHTML = subs.map(s => `
          <div class="subtask-row flex items-center gap-2 ${s.completed ? 'done' : ''}">
            <input type="checkbox" class="subtask-checkbox-btn" ${s.completed ? 'checked' : ''}
                   onchange="toggleSubtask(${s.id}).then(() => openFocusMode())">
            <span class="subtask-title-text" style="color:var(--ghost); font-size:12px;">${s.title}</span>
          </div>`).join('');
      } else {
        sublist.innerHTML = `<div class="text-xs text-muted py-2">No hay subtareas en "${task.title}"</div>`;
      }
    } else {
      sublist.innerHTML = `<div class="text-xs text-muted py-2">Sin tareas pendientes para este proyecto</div>`;
    }

    const msLeft = parseLocalDT(currentBlock.end_time) - now;
    const minutesLeft = Math.min(25, Math.ceil(msLeft / 60000));
    focusTimeRemaining = minutesLeft * 60;
  } else {
    titleEl.textContent = 'Sesión de Enfoque Profundo';
    projectTag.textContent = 'ENFOQUE';
    projectTag.style.color = 'var(--ghost)';
    projectTag.style.borderColor = 'var(--edge-bright)';
    projectTag.style.background = 'var(--surface-3)';
    subtitleEl.textContent = 'Bloquea distracciones y mantente productivo.';
    sublist.innerHTML = `<div class="text-xs text-muted py-2">Crea un bloque en el cronograma para cargar sus subtareas</div>`;
    focusTimeRemaining = 25 * 60;
  }

  updateFocusTimerDisplay();
}

function updateFocusTimerDisplay() {
  const display = document.getElementById('focus-timer-display');
  const min = String(Math.floor(focusTimeRemaining / 60)).padStart(2, '0');
  const sec = String(focusTimeRemaining % 60).padStart(2, '0');
  display.textContent = `${min}:${sec}`;
}

function toggleFocusTimer() {
  const btn = document.getElementById('btn-focus-toggle');
  if (focusTimerRunning) {
    clearInterval(focusInterval);
    focusTimerRunning = false;
    btn.textContent = 'Reanudar';
    btn.className = "action-btn-primary px-6 py-2.5 text-xs font-700 bg-amber-500 hover:bg-amber-400";
  } else {
    focusTimerRunning = true;
    btn.textContent = 'Pausar';
    btn.className = "action-btn-primary px-6 py-2.5 text-xs font-700 bg-white hover:bg-slate-200 text-black";

    focusInterval = setInterval(() => {
      focusTimeRemaining--;
      updateFocusTimerDisplay();
      if (focusTimeRemaining <= 0) {
        clearInterval(focusInterval);
        focusTimerRunning = false;
        btn.textContent = 'Iniciar';
        btn.className = "action-btn-primary px-6 py-2.5 text-xs font-700";
        playTimerDoneSound();
        toast('✓ ¡Sesión finalizada con éxito!');
        focusTimeRemaining = 25 * 60;
        updateFocusTimerDisplay();
      }
    }, 1000);
  }
}

function resetFocusTimer() {
  clearInterval(focusInterval);
  focusTimerRunning = false;
  focusTimeRemaining = 25 * 60;
  updateFocusTimerDisplay();
  const btn = document.getElementById('btn-focus-toggle');
  btn.textContent = 'Iniciar';
  btn.className = "action-btn-primary px-6 py-2.5 text-xs font-700";
}

function playTimerDoneSound() {
  try {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(523.25, audioCtx.currentTime); // C5
    osc.frequency.setValueAtTime(659.25, audioCtx.currentTime + 0.15); // E5
    osc.frequency.setValueAtTime(783.99, audioCtx.currentTime + 0.3); // G5
    osc.frequency.setValueAtTime(1046.50, audioCtx.currentTime + 0.45); // C6
    gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.9);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.9);
  } catch (e) {}
}

function closeFocusMode() {
  document.getElementById('focus-overlay').classList.add('hidden');
  resetFocusTimer();
  changeFocusSound('none');
  document.getElementById('focus-sound').value = 'none';
}

function changeFocusSound(type) {
  if (ambientAudioNodes) {
    try {
      ambientAudioNodes.nodes.forEach(n => n.stop());
      ambientAudioNodes.ctx.close();
    } catch (e) {}
    ambientAudioNodes = null;
  }

  if (type === 'none') return;

  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const nodes = [];

    if (type === 'brown') {
      const bufferSize = 10 * ctx.sampleRate;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let lastOut = 0.0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        output[i] = (lastOut + (0.025 * white)) / 1.025;
        lastOut = output[i];
        output[i] *= 3.8;
      }

      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;
      whiteNoise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 350;

      const gain = ctx.createGain();
      gain.gain.value = 0.12;

      whiteNoise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      whiteNoise.start();
      nodes.push(whiteNoise);
    } 
    else if (type === 'space') {
      const gainNode = ctx.createGain();
      gainNode.gain.value = 0.05;
      gainNode.connect(ctx.destination);

      const drone = ctx.createOscillator();
      drone.type = 'sine';
      drone.frequency.value = 110;
      
      const droneFilter = ctx.createBiquadFilter();
      droneFilter.type = 'lowpass';
      droneFilter.frequency.value = 200;
      
      drone.connect(droneFilter);
      droneFilter.connect(gainNode);
      drone.start();
      nodes.push(drone);

      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.06;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 60;
      lfo.connect(lfoGain);
      lfoGain.connect(droneFilter.frequency);
      lfo.start();
      nodes.push(lfo);

      const chimeGain = ctx.createGain();
      chimeGain.gain.value = 0.0;
      chimeGain.connect(ctx.destination);

      const chime = ctx.createOscillator();
      chime.type = 'sine';
      chime.frequency.value = 440;
      chime.connect(chimeGain);
      chime.start();
      nodes.push(chime);

      let chimeInterval = setInterval(() => {
        if (ctx.state === 'closed') { clearInterval(chimeInterval); return; }
        const notes = [440, 554.37, 659.25, 880];
        const nextFreq = notes[Math.floor(Math.random() * notes.length)];
        chime.frequency.setValueAtTime(nextFreq, ctx.currentTime);
        chimeGain.gain.setValueAtTime(0.015, ctx.currentTime);
        chimeGain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 3.0);
      }, 5000);
      
      nodes.push({ stop: () => clearInterval(chimeInterval) });
    }
    else if (type === 'pulse') {
      const merger = ctx.createChannelMerger(2);
      
      const oscL = ctx.createOscillator();
      oscL.type = 'sine';
      oscL.frequency.value = 190;
      
      const oscR = ctx.createOscillator();
      oscR.type = 'sine';
      oscR.frequency.value = 230;

      const gainL = ctx.createGain();
      gainL.gain.value = 0.025;
      const gainR = ctx.createGain();
      gainR.gain.value = 0.025;

      oscL.connect(gainL).connect(merger, 0, 0);
      oscR.connect(gainR).connect(merger, 0, 1);
      merger.connect(ctx.destination);
      
      oscL.start();
      oscR.start();
      nodes.push(oscL, oscR);
    }

    ambientAudioNodes = { ctx, nodes };
  } catch (e) {
    console.error(e);
  }
}

// ─── INIT ─────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Sidebar toggle
  document.getElementById('sidebar-toggle').addEventListener('click', toggleSidebar);

  // Nav
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => switchPanel(btn.dataset.panel));
  });

  // Week nav
  document.getElementById('prev-week').addEventListener('click', () => {
    STATE.currentWeekStart = addDays(STATE.currentWeekStart, -7);
    renderMiniCal(); renderCalendar();
  });
  document.getElementById('next-week').addEventListener('click', () => {
    STATE.currentWeekStart = addDays(STATE.currentWeekStart, 7);
    renderMiniCal(); renderCalendar();
  });

  // New block button
  document.getElementById('btn-new-block').addEventListener('click', () => openBlockModal());

  // Block modal
  document.getElementById('btn-save-block').addEventListener('click', saveBlock);
  document.getElementById('btn-delete-block').addEventListener('click', () => {
    const bid = document.getElementById('block-edit-id').value;
    if (bid) deleteBlock(parseInt(bid));
  });

  // Project modal
  document.getElementById('btn-new-project').addEventListener('click', () => openProjectModal());
  document.getElementById('btn-new-project-2').addEventListener('click', () => openProjectModal());
  document.getElementById('btn-save-project').addEventListener('click', saveProject);
  document.getElementById('btn-delete-project').addEventListener('click', () => {
    const pid = document.getElementById('project-edit-id').value;
    if (pid) deleteProject(parseInt(pid));
  });

  // Task modal
  document.getElementById('btn-new-task').addEventListener('click', () => openTaskModal());
  document.getElementById('btn-save-task').addEventListener('click', saveTask);
  document.getElementById('btn-delete-task').addEventListener('click', () => {
    const tid = document.getElementById('task-edit-id').value;
    if (tid) deleteTask(parseInt(tid));
  });
  document.getElementById('btn-add-subtask').addEventListener('click', addSubtask);
  document.getElementById('new-subtask-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); addSubtask(); }
  });

  // Project color picker
  document.getElementById('project-color').addEventListener('input', e => {
    document.getElementById('project-color-hex').textContent = e.target.value.toUpperCase();
  });

  // Task filter
  document.getElementById('task-filter-project').addEventListener('change', () => renderTasksPanel());
  document.getElementById('task-filter-status')?.addEventListener('change', () => renderTasksPanel());

  // Close modals on overlay click
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', e => {
      if (e.target === overlay) {
        if (overlay.id === 'focus-overlay') {
          closeFocusMode();
        } else {
          closeModal(overlay.id);
        }
      }
    });
  });

  // Modal close buttons
  document.querySelectorAll('.modal-close, [data-modal]').forEach(btn => {
    btn.addEventListener('click', () => {
      const modalId = btn.dataset.modal || btn.closest('.modal-overlay').id;
      if (modalId === 'focus-overlay') {
        closeFocusMode();
      } else {
        closeModal(modalId);
      }
    });
  });

  // ESC to close
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(m => {
        if (m.id === 'focus-overlay') {
          closeFocusMode();
        } else {
          closeModal(m.id);
        }
      });
      closePopup();
    }
  });

  // Reposition popup on scroll of calendar
  const calendarScroll = document.getElementById('calendar-scroll');
  if (calendarScroll) {
    calendarScroll.addEventListener('scroll', repositionPopup);
  }

  // Attachments
  initAttachmentZone('block', 'block-file-input', 'block-attachments-list');
  initAttachmentZone('project', 'project-file-input', 'project-attachments-list');
  initAttachmentZone('task', 'task-file-input', 'task-attachments-list');

  // Clock
  startClock();

  // Theme selector change
  const themeSelector = document.getElementById('theme-selector');
  if (themeSelector) {
    themeSelector.addEventListener('change', (e) => {
      setTheme(e.target.value);
    });
  }

  // Quick add input keydown
  const quickAddInput = document.getElementById('quick-add-task-input');
  if (quickAddInput) {
    quickAddInput.addEventListener('keydown', handleQuickAddTaskEnter);
  }

  // Command palette input keydown
  const cpInput = document.getElementById('command-palette-input');
  if (cpInput) {
    cpInput.addEventListener('input', (e) => {
      filterCommands(e.target.value);
    });
    
    cpInput.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        selectedCommandIdx = (selectedCommandIdx + 1) % filteredCommands.length;
        renderCommandList();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        selectedCommandIdx = (selectedCommandIdx - 1 + filteredCommands.length) % filteredCommands.length;
        renderCommandList();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        executeCommand(selectedCommandIdx);
      }
    });
  }

  // Global keydown listeners
  document.addEventListener('keydown', (e) => {
    // Check Ctrl+K
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      const overlay = document.getElementById('command-palette-overlay');
      const isHidden = overlay.classList.contains('hidden');
      toggleCommandPalette(isHidden);
      return;
    }

    // If focused on input/textarea/select, do NOT trigger single key shortcuts
    const active = document.activeElement;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT' || active.isContentEditable)) {
      return;
    }

    // If focus mode overlay or command palette is visible, let's not trigger global single keys
    const cpOverlay = document.getElementById('command-palette-overlay');
    if (cpOverlay && !cpOverlay.classList.contains('hidden')) {
      return;
    }

    const key = e.key.toLowerCase();
    // Navegación con números
    if (key === '1') { switchPanel('calendar'); }
    else if (key === '2') { switchPanel('projects'); }
    else if (key === '3') { switchPanel('tasks'); }
    else if (key === '4') { switchPanel('analytics'); }
    else if (key === 'f') { e.preventDefault(); openFocusMode(); }
    else if (key === 't') { e.preventDefault(); openTaskModal(); }
    else if (key === 'p') { e.preventDefault(); openProjectModal(); }
    else if (key === 'b') { e.preventDefault(); openBlockModal(); }
    else if (key === 'a') { e.preventDefault(); autoScheduleTasks(); }
  });

  // Load and apply theme at start
  const activeTheme = localStorage.getItem('zehias_theme') || 'void';
  setTheme(activeTheme);

  // Load data
  loadAll();
});

// ─── THEME MANAGER ────────────────────────────────────────────────
function setTheme(themeName) {
  const themes = ['void', 'cyberpunk', 'nord', 'emerald'];
  themes.forEach(t => document.body.classList.remove(`theme-${t}`));
  
  if (themeName !== 'void') {
    document.body.classList.add(`theme-${themeName}`);
  }
  
  localStorage.setItem('zehias_theme', themeName);
  
  const selector = document.getElementById('theme-selector');
  if (selector) {
    selector.value = themeName;
  }
  
  if (STATE.activePanel === 'analytics') {
    renderFocusHoursChart();
  }
}

// ─── CANVAS FOCUS HOURS CHART ──────────────────────────────────────
function renderFocusHoursChart(hoverIdx = -1) {
  const canvas = document.getElementById('analytics-chart-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);

  const width = rect.width;
  const height = rect.height;

  const ws = STATE.currentWeekStart;
  const dailyHours = [];
  for (let i = 0; i < 7; i++) {
    const day = addDays(ws, i);
    const dayStr = day.toISOString().split('T')[0];
    const dayBlocks = STATE.blocks.filter(b => {
      const bDate = parseLocalDT(b.start_time);
      const bStr = `${bDate.getFullYear()}-${String(bDate.getMonth()+1).padStart(2,'0')}-${String(bDate.getDate()).padStart(2,'0')}`;
      return bStr === dayStr;
    });
    const hours = dayBlocks.reduce((acc, b) => {
      const s = parseLocalDT(b.start_time), e = parseLocalDT(b.end_time);
      return acc + (e - s) / 3600000;
    }, 0);
    dailyHours.push({
      label: DAYS[day.getDay()],
      hours: hours,
      dateStr: day.getDate()
    });
  }

  const paddingLeft = 30;
  const paddingRight = 10;
  const paddingTop = 20;
  const paddingBottom = 25;
  const chartW = width - paddingLeft - paddingRight;
  const chartH = height - paddingTop - paddingBottom;

  ctx.clearRect(0, 0, width, height);

  const maxHours = Math.max(8, ...dailyHours.map(d => d.hours));

  const body = document.body;
  let gradStart = '#3B82F6';
  let gradEnd = '#10B981';
  let textMuted = '#4a4a4a';
  let textGhost = '#c8c8c8';
  let gridColor = '#1f1f1f';

  if (body.classList.contains('theme-cyberpunk')) {
    gradStart = '#00f0ff';
    gradEnd = '#ff007f';
    textMuted = '#ff007f';
    textGhost = '#00f0ff';
    gridColor = '#ff007f20';
  } else if (body.classList.contains('theme-nord')) {
    gradStart = '#81a1c1';
    gradEnd = '#88c0d0';
    textMuted = '#4c566a';
    textGhost = '#d8dee9';
    gridColor = '#434c5e';
  } else if (body.classList.contains('theme-emerald')) {
    gradStart = '#10b981';
    gradEnd = '#34d399';
    textMuted = '#0b5e3c';
    textGhost = '#e6fcf5';
    gridColor = '#0c613c50';
  }

  const ticks = [0, maxHours / 2, maxHours];
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 1;
  ctx.fillStyle = textMuted;
  ctx.font = '10px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  ticks.forEach(t => {
    const y = paddingTop + chartH - (t / maxHours) * chartH;
    ctx.beginPath();
    ctx.moveTo(paddingLeft, y);
    ctx.lineTo(width - paddingRight, y);
    ctx.stroke();
    ctx.fillText(`${t.toFixed(0)}h`, paddingLeft - 5, y);
  });

  const barWidth = Math.min(40, (chartW / 7) * 0.6);
  const colWidth = chartW / 7;
  const barCoordinates = [];

  dailyHours.forEach((d, idx) => {
    const colX = paddingLeft + idx * colWidth;
    const barX = colX + (colWidth - barWidth) / 2;
    const barH = (d.hours / maxHours) * chartH;
    const barY = paddingTop + chartH - barH;

    barCoordinates.push({ x: barX, y: barY, w: barWidth, h: barH, index: idx });

    ctx.fillStyle = gridColor;
    ctx.fillRect(barX, paddingTop, barWidth, chartH);

    const grad = ctx.createLinearGradient(0, barY, 0, paddingTop + chartH);
    grad.addColorStop(0, gradStart);
    grad.addColorStop(1, gradEnd);

    ctx.fillStyle = grad;
    ctx.fillRect(barX, barY, barWidth, Math.max(2, barH));

    if (hoverIdx === idx) {
      ctx.strokeStyle = textGhost;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(barX - 1, barY - 1, barWidth + 2, Math.max(2, barH) + 2);
    }

    ctx.fillStyle = textGhost;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillText(d.label, colX + colWidth / 2, paddingTop + chartH + 5);
  });

  if (hoverIdx >= 0 && hoverIdx < dailyHours.length) {
    const d = dailyHours[hoverIdx];
    const coords = barCoordinates[hoverIdx];
    const tooltipText = `${d.hours.toFixed(1)} horas de enfoque`;
    ctx.font = 'bold 11px "JetBrains Mono", monospace';
    const textW = ctx.measureText(tooltipText).width;
    const boxW = textW + 16;
    const boxH = 24;

    let boxX = coords.x + coords.w / 2 - boxW / 2;
    boxX = Math.max(5, Math.min(width - boxW - 5, boxX));
    const boxY = Math.max(5, coords.y - boxH - 6);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.strokeStyle = gradStart;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(boxX, boxY, boxW, boxH, 4) : ctx.rect(boxX, boxY, boxW, boxH);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tooltipText, boxX + boxW / 2, boxY + boxH / 2);
  }

  if (!canvas._hasEvents) {
    canvas._hasEvents = true;

    const getMouseIndex = (e) => {
      const cRect = canvas.getBoundingClientRect();
      const mouseX = e.clientX - cRect.left;
      const mouseY = e.clientY - cRect.top;

      for (let i = 0; i < 7; i++) {
        const colX = paddingLeft + i * colWidth;
        const barX = colX + (colWidth - barWidth) / 2;
        if (mouseX >= barX && mouseX <= barX + barWidth && mouseY >= paddingTop && mouseY <= paddingTop + chartH) {
          return i;
        }
      }
      return -1;
    };

    canvas.addEventListener('mousemove', (e) => {
      const idx = getMouseIndex(e);
      renderFocusHoursChart(idx);
    });

    canvas.addEventListener('mouseleave', () => {
      renderFocusHoursChart(-1);
    });
  }
}

// ─── COMMAND PALETTE FLOATING OVERLAY ──────────────────────────────
let selectedCommandIdx = 0;
let filteredCommands = [];

const COMMANDS = [
  { name: 'Ir a Cronograma', key: '1', action: () => switchPanel('calendar') },
  { name: 'Ir a Proyectos', key: '2', action: () => switchPanel('projects') },
  { name: 'Ir a Tareas', key: '3', action: () => switchPanel('tasks') },
  { name: 'Ir a Analíticas', key: '4', action: () => switchPanel('analytics') },
  { name: 'Nuevo Bloque', key: 'B', action: () => openBlockModal() },
  { name: 'Nuevo Proyecto', key: 'P', action: () => openProjectModal() },
  { name: 'Nueva Tarea', key: 'T', action: () => openTaskModal() },
  { name: 'Modo Enfoque', key: 'F', action: () => openFocusMode() },
  { name: 'Auto-programar Tareas', key: 'A', action: () => autoScheduleTasks() },
  { name: 'Aplicar Tema Void', key: '', action: () => setTheme('void') },
  { name: 'Aplicar Tema Cyberpunk', key: '', action: () => setTheme('cyberpunk') },
  { name: 'Aplicar Tema Nord', key: '', action: () => setTheme('nord') },
  { name: 'Aplicar Tema Emerald', key: '', action: () => setTheme('emerald') },
  { name: 'Exportar Datos (JSON)', key: '', action: () => exportData() },
  { name: 'Importar Datos (JSON)', key: '', action: () => document.getElementById('import-file-input').click() }
];

function toggleCommandPalette(show) {
  const overlay = document.getElementById('command-palette-overlay');
  if (!overlay) return;
  
  if (show) {
    overlay.classList.remove('hidden');
    const input = document.getElementById('command-palette-input');
    input.value = '';
    input.focus();
    filterCommands('');
  } else {
    overlay.classList.add('hidden');
  }
}

function filterCommands(query) {
  const q = query.toLowerCase().trim();
  filteredCommands = COMMANDS.filter(c => c.name.toLowerCase().includes(q));
  selectedCommandIdx = 0;
  renderCommandList();
}

function renderCommandList() {
  const container = document.getElementById('command-palette-list');
  if (!container) return;
  
  if (!filteredCommands.length) {
    container.innerHTML = `<div class="text-xs text-muted text-center py-4">No se encontraron comandos para esa búsqueda</div>`;
    return;
  }
  
  container.innerHTML = filteredCommands.map((c, i) => `
    <div class="command-option ${i === selectedCommandIdx ? 'selected' : ''}" data-idx="${i}" onclick="executeCommand(${i})">
      <span class="command-option-label">${c.name}</span>
      ${c.key ? `<span class="command-option-shortcut">${c.key}</span>` : ''}
    </div>
  `).join('');
}

function executeCommand(idx) {
  const cmd = filteredCommands[idx];
  if (cmd) {
    toggleCommandPalette(false);
    cmd.action();
  }
}

// ─── QUICK ADD TASK ────────────────────────────────────────────────
async function handleQuickAddTaskEnter(e) {
  if (e.key !== 'Enter') return;
  const input = document.getElementById('quick-add-task-input');
  const title = input.value.trim();
  if (!title) return;

  const project_id = parseInt(document.getElementById('quick-add-task-project').value);
  const priority = document.getElementById('quick-add-task-priority').value;

  if (!project_id) {
    toast('⚠ Selecciona un proyecto para la tarea');
    return;
  }

  try {
    await api('POST', '/tasks', { title, priority, project_id, subtasks: [] });
    toast('✓ Tarea agregada al Inbox');
    input.value = '';
    await loadAll();
  } catch (err) {
    toast('✗ Error al agregar tarea: ' + err.message);
  }
}

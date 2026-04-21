'use strict';

// ─── Config ───────────────────────────────────────────────
const USER_ID = 1;

const API = {
  exercises: '/api/exercises.php',
  workouts:  '/api/workouts.php',
  routines:  '/api/routines.php',
  ollama:    '/api/ollama.php',
};

// ─── State ────────────────────────────────────────────────
const S = {
  exercises:      [],   // all available exercises
  todayWorkouts:  [],   // workouts for selected date
  currentRoutine: null, // last AI-generated routine object
  volumeChart:    null, // Chart.js instance
};

// ═══════════════════════════════════════════════════════════
//  Utilities
// ═══════════════════════════════════════════════════════════

/** YYYY-MM-DD for today */
function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

/** Generic fetch wrapper — throws on API error */
async function apiFetch(url, opts = {}) {
  const res  = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

/** Transient bottom toast */
let _toastTimer;
function toast(msg, type = 'info') {
  const el = document.getElementById('toast');
  clearTimeout(_toastTimer);
  el.textContent = msg;
  el.className   = `toast ${type} show`;
  _toastTimer = setTimeout(() => { el.className = 'toast'; }, 3000);
}

// ═══════════════════════════════════════════════════════════
//  Tab Switching
// ═══════════════════════════════════════════════════════════

function initTabs() {
  const btns   = document.querySelectorAll('.tab-btn');
  const panels = document.querySelectorAll('.tab-content');

  btns.forEach(btn => {
    btn.addEventListener('click', () => {
      btns.forEach  (b => b.classList.remove('active'));
      panels.forEach(p => p.classList.remove('active'));

      btn.classList.add('active');
      const panel = document.getElementById(`tab-${btn.dataset.tab}`);
      panel.classList.add('active');

      if (btn.dataset.tab === 'stats') loadStats();
      if (btn.dataset.tab === 'ai') loadSavedRoutines();
    });
  });
}

// ═══════════════════════════════════════════════════════════
//  Toggle Button Groups
// ═══════════════════════════════════════════════════════════

function initToggleGroups() {
  document.querySelectorAll('.btn-group').forEach(group => {
    group.querySelectorAll('.toggle-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        group.querySelectorAll('.toggle-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });
  });
}

/** Returns data-value of the active toggle inside #groupId */
function toggleVal(groupId) {
  const active = document.querySelector(`#${groupId} .toggle-btn.active`);
  return active?.dataset.value ?? null;
}

// ═══════════════════════════════════════════════════════════
//  Exercises (dropdown population)
// ═══════════════════════════════════════════════════════════

async function loadExercises() {
  try {
    S.exercises = await apiFetch(API.exercises);
  } catch (e) {
    console.error('운동 목록 로드 실패:', e);
    return;
  }

  const sel = document.getElementById('exercise-select');
  sel.innerHTML = '<option value="">-- 운동 선택 --</option>';

  const CAT_LABEL = { strength:'웨이트', cardio:'유산소', flexibility:'유연성', core:'코어' };
  const groups = {};
  S.exercises.forEach(e => {
    (groups[e.category] ??= []).push(e);
  });

  const ORDER = ['strength', 'core', 'cardio', 'flexibility'];
  ORDER.forEach(cat => {
    if (!groups[cat]) return;
    const og = Object.assign(document.createElement('optgroup'), { label: CAT_LABEL[cat] || cat });
    groups[cat].forEach(e => {
      og.appendChild(Object.assign(document.createElement('option'), {
        value:       e.id,
        textContent: `${e.name}  (${e.muscle_group})`,
      }));
    });
    sel.appendChild(og);
  });
}

// ═══════════════════════════════════════════════════════════
//  Tab 1 — 오늘의 운동
// ═══════════════════════════════════════════════════════════

function selectedDate() {
  return document.getElementById('workout-date').value;
}

async function loadTodayWorkouts() {
  const date = selectedDate();
  try {
    S.todayWorkouts = await apiFetch(`${API.workouts}?user_id=${USER_ID}&date=${date}`);
    renderTodayWorkouts();
  } catch (e) {
    toast('기록을 불러오지 못했습니다.', 'error');
  }
}

function renderTodayWorkouts() {
  const el = document.getElementById('today-list');

  if (!S.todayWorkouts.length) {
    el.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">🏋️</div>
        <p>이 날의 운동 기록이 없습니다.</p>
      </div>`;
    return;
  }

  el.innerHTML = S.todayWorkouts.map(w => {
    const vol = (w.sets * w.reps * (w.weight || 0)).toLocaleString();
    return `
      <div class="workout-item">
        <div class="workout-info">
          <div class="workout-name">${w.exercise_name}</div>
          <div class="workout-muscle">${w.muscle_group}</div>
        </div>
        <div class="workout-stats">
          <div class="stat-pill">
            <span class="val">${w.sets}</span>
            <span class="lbl">세트</span>
          </div>
          <div class="stat-pill">
            <span class="val">${w.reps}</span>
            <span class="lbl">회</span>
          </div>
          <div class="stat-pill">
            <span class="val">${w.weight}</span>
            <span class="lbl">kg</span>
          </div>
          <div class="stat-pill">
            <span class="val">${vol}</span>
            <span class="lbl">볼륨</span>
          </div>
        </div>
        <button class="btn btn-danger" onclick="deleteWorkout(${w.id})">삭제</button>
      </div>`;
  }).join('');
}

async function addWorkout() {
  const exercise_id = document.getElementById('exercise-select').value;
  const sets        = document.getElementById('sets-input').value;
  const reps        = document.getElementById('reps-input').value;
  const weight      = document.getElementById('weight-input').value;

  if (!exercise_id) { toast('운동 종목을 선택하세요.', 'error'); return; }
  if (!sets || !reps) { toast('세트와 횟수를 입력하세요.', 'error'); return; }

  const btn = document.getElementById('add-workout-btn');
  btn.disabled = true;

  try {
    await apiFetch(API.workouts, {
      method: 'POST',
      body: JSON.stringify({
        user_id:     USER_ID,
        exercise_id: Number(exercise_id),
        date:        selectedDate(),
        sets:        Number(sets),
        reps:        Number(reps),
        weight:      Number(weight) || 0,
      }),
    });

    // Reset inputs (keep exercise selection)
    ['sets-input', 'reps-input', 'weight-input'].forEach(id => {
      document.getElementById(id).value = '';
    });

    toast('운동 기록 저장!', 'success');
    await loadTodayWorkouts();
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

async function deleteWorkout(id) {
  if (!confirm('이 기록을 삭제할까요?')) return;
  try {
    await apiFetch(API.workouts, {
      method: 'DELETE',
      body: JSON.stringify({ id, user_id: USER_ID }),
    });
    toast('삭제되었습니다.', 'success');
    await loadTodayWorkouts();
  } catch (e) {
    toast(e.message, 'error');
  }
}

// ═══════════════════════════════════════════════════════════
//  Tab 2 — AI 루틴
// ═══════════════════════════════════════════════════════════

async function generateRoutine() {
  const goal          = toggleVal('goal-group');
  const days_per_week = Number(toggleVal('days-group'));

  if (!goal || !days_per_week) {
    toast('목표와 운동일을 선택하세요.', 'error');
    return;
  }

  const btn     = document.getElementById('generate-btn');
  const btnText = document.getElementById('generate-btn-text');
  const spinner = document.getElementById('generate-spinner');
  const result  = document.getElementById('routine-result');

  btn.disabled         = true;
  btnText.textContent  = '분석 중...';
  spinner.classList.remove('hidden');

  result.innerHTML = `
    <div class="card ai-loading">
      <div class="loading-title">AI가 루틴을 설계 중...</div>
      <div class="loading-sub">llama3.2 가 최적의 운동 조합을 생성하고 있습니다 (최대 2분 소요)</div>
    </div>`;

  try {
    const data = await apiFetch(API.ollama, {
      method: 'POST',
      body: JSON.stringify({ goal, days_per_week, user_id: USER_ID }),
    });
    S.currentRoutine = data.routine;
    renderRoutine(data.routine);
    toast('루틴이 생성되었습니다!', 'success');
  } catch (e) {
    result.innerHTML = `
      <div class="card" style="text-align:center;color:var(--danger);padding:36px">
        ⚠️ ${e.message}
      </div>`;
    toast(e.message, 'error');
  } finally {
    btn.disabled        = false;
    btnText.textContent = '루틴 생성';
    spinner.classList.add('hidden');
  }
}

function renderRoutine(routine) {
  const result = document.getElementById('routine-result');

  // exercise_id → 한글 이름 맵 (S.exercises는 이미 DB에서 한글로 로드됨)
  const exNameMap = Object.fromEntries(S.exercises.map(e => [e.id, e.name]));

  const daysHTML = (routine.weekly_plan ?? []).map(day => {
    const exHTML = (day.exercises ?? []).map(ex => {
      const name = exNameMap[ex.exercise_id] ?? ex.exercise_name;
      return `
      <div class="day-ex">
        <span class="day-ex-name">${name}</span>
        <span class="day-ex-detail">${ex.sets}×${ex.reps}${ex.weight_kg > 0 ? ` · ${ex.weight_kg}kg` : ''}</span>
      </div>`;
    }).join('');

    return `
      <div class="day-card">
        <h4>${day.day}</h4>
        <div class="day-focus">${day.focus}</div>
        ${exHTML || '<div style="color:var(--text-3);font-size:.8rem">운동 없음</div>'}
      </div>`;
  }).join('');

  result.innerHTML = `
    <div class="card">
      <div class="routine-meta">
        <div class="routine-name">${routine.routine_name ?? '주간 루틴'}</div>
        <p class="routine-summary">${routine.goal_summary ?? ''}</p>
      </div>
      <div class="days-grid">${daysHTML}</div>
      <button class="btn btn-success" id="save-routine-btn" onclick="saveRoutine()">
        루틴 저장하기
      </button>
    </div>`;
}

async function saveRoutine() {
  if (!S.currentRoutine) return;

  const seen      = new Set();
  const exercises = [];

  (S.currentRoutine.weekly_plan ?? []).forEach(day => {
    (day.exercises ?? []).forEach(ex => {
      const eid = Number(ex.exercise_id);
      if (!eid) return;
      if (!seen.has(eid)) {
        seen.add(eid);
        exercises.push({
          exercise_id: eid,
          sets:        ex.sets,
          reps:        ex.reps,
          weight:      ex.weight_kg ?? 0,
        });
      }
    });
  });

  if (!exercises.length) { toast('저장할 운동이 없습니다.', 'error'); return; }

  const btn = document.getElementById('save-routine-btn');
  btn.disabled = true;

  try {
    await apiFetch(API.routines, {
      method: 'POST',
      body: JSON.stringify({
        user_id:      USER_ID,
        name:         S.currentRoutine.routine_name ?? 'AI 생성 루틴',
        ai_generated: true,
        exercises,
      }),
    });
    toast('루틴이 저장되었습니다!', 'success');
    btn.textContent = '✓ 저장 완료';
    await loadSavedRoutines();
  } catch (e) {
    toast(e.message, 'error');
    btn.disabled = false;
  }
}

// ═══════════════════════════════════════════════════════════
//  Saved Routines
// ═══════════════════════════════════════════════════════════

async function loadSavedRoutines() {
  const el = document.getElementById('saved-routines-list');
  try {
    const routines = await apiFetch(`${API.routines}?user_id=${USER_ID}`);
    renderSavedRoutines(routines);
  } catch (e) {
    el.innerHTML = '<p style="color:var(--text-3);text-align:center;padding:16px">루틴을 불러오지 못했습니다.</p>';
  }
}

function renderSavedRoutines(routines) {
  const el = document.getElementById('saved-routines-list');

  if (!routines.length) {
    el.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📋</div>
        <p>저장된 루틴이 없습니다.</p>
      </div>`;
    return;
  }

  el.innerHTML = routines.map(r => `
    <div class="workout-item" id="saved-routine-${r.id}">
      <div class="workout-info" style="cursor:pointer" onclick="showRoutineDetail(${r.id})">
        <div class="workout-name">${r.name}</div>
        <div class="workout-muscle">
          ${r.ai_generated ? 'AI 생성' : '직접 생성'} · 운동 ${r.exercise_count}종
          · ${new Date(r.created_at).toLocaleDateString('ko-KR')}
          <span style="color:var(--accent);margin-left:6px">▶ 눌러서 보기</span>
        </div>
      </div>
      <button class="btn btn-danger" onclick="deleteRoutine(${r.id})">삭제</button>
    </div>`).join('');
}

async function showRoutineDetail(id) {
  try {
    const data = await apiFetch(`${API.routines}?user_id=${USER_ID}&routine_id=${id}`);
    renderSavedRoutineDetail(data);
    // 화면 상단으로 스크롤
    document.getElementById('routine-result').scrollIntoView({ behavior: 'smooth' });
  } catch (e) {
    toast(e.message, 'error');
  }
}

function renderSavedRoutineDetail(data) {
  const result = document.getElementById('routine-result');

  const exHTML = data.exercises.map(ex => `
    <div class="day-ex">
      <span class="day-ex-name">${ex.exercise_name}</span>
      <span class="day-ex-detail">${ex.sets}×${ex.reps}${ex.weight > 0 ? ` · ${ex.weight}kg` : ''}</span>
    </div>`).join('');

  result.innerHTML = `
    <div class="card">
      <div class="routine-meta">
        <div class="routine-name">${data.routine_name}</div>
        <p class="routine-summary">${data.ai_generated ? 'AI 생성 루틴' : '저장된 루틴'} · ${data.exercises.length}종 운동</p>
      </div>
      <div class="day-card" style="margin-top:12px">
        <h4>운동 목록</h4>
        ${exHTML}
      </div>
    </div>`;
}

async function deleteRoutine(id) {
  if (!confirm('이 루틴을 삭제할까요?')) return;
  try {
    await apiFetch(`${API.routines}?id=${id}&user_id=${USER_ID}`, { method: 'DELETE' });
    toast('루틴이 삭제되었습니다.', 'success');
    await loadSavedRoutines();
  } catch (e) {
    toast(e.message, 'error');
  }
}

// ═══════════════════════════════════════════════════════════
//  Tab 3 — 통계
// ═══════════════════════════════════════════════════════════

async function loadStats() {
  try {
    const workouts = await apiFetch(`${API.workouts}?user_id=${USER_ID}`);
    renderSummary(workouts);
    renderVolumeChart(workouts);
    renderBestLifts(workouts);
  } catch (e) {
    toast('통계를 불러오지 못했습니다.', 'error');
  }
}

function renderSummary(workouts) {
  const days   = new Set(workouts.map(w => w.date)).size;
  const volume = workouts.reduce((s, w) => s + w.sets * w.reps * (w.weight || 0), 0);
  const latest = workouts.length ? workouts[0].date : null;

  document.getElementById('stat-days').textContent =
    days;
  document.getElementById('stat-volume').textContent =
    volume >= 1000 ? `${(volume / 1000).toFixed(1)}K` : volume.toFixed(0);
  document.getElementById('stat-last').textContent =
    latest
      ? new Date(latest + 'T00:00:00').toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' })
      : '-';
}

function renderVolumeChart(workouts) {
  // Build last-30-days date map
  const volMap = {};
  const labels = [];

  for (let i = 29; i >= 0; i--) {
    const d   = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    volMap[key] = 0;
    labels.push(key.slice(5));   // MM-DD
  }

  workouts.forEach(w => {
    if (volMap[w.date] !== undefined)
      volMap[w.date] += w.sets * w.reps * (w.weight || 0);
  });

  const data   = Object.values(volMap);
  const maxVal = Math.max(...data);

  // destroy previous chart
  if (S.volumeChart) { S.volumeChart.destroy(); S.volumeChart = null; }

  const ctx = document.getElementById('volume-chart').getContext('2d');
  S.volumeChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: '볼륨 (kg)',
        data,
        backgroundColor: data.map(v =>
          v > 0
            ? v === maxVal
              ? 'rgba(255,77,0,1)'
              : 'rgba(255,77,0,0.65)'
            : 'rgba(255,77,0,0.12)'
        ),
        borderColor:  'rgba(255,77,0,0.9)',
        borderWidth:  1,
        borderRadius: 4,
        borderSkipped: false,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1a1a1a',
          borderColor:     '#ff4d00',
          borderWidth:     1,
          titleColor:      '#ff4d00',
          bodyColor:       '#ffffff',
          padding:         10,
          callbacks: {
            title: items => items[0].label,
            label: ctx  => ` ${ctx.parsed.y.toLocaleString()} kg`,
          },
        },
      },
      scales: {
        x: {
          grid:  { color: '#222' },
          ticks: { color: '#555', font: { size: 10 }, maxTicksLimit: 12 },
        },
        y: {
          grid:       { color: '#222' },
          ticks:      { color: '#555', font: { size: 10 } },
          beginAtZero: true,
        },
      },
    },
  });
}

function renderBestLifts(workouts) {
  const best = {};
  workouts.forEach(w => {
    const wt = Number(w.weight) || 0;
    if (wt > 0 && (best[w.exercise_name] == null || wt > best[w.exercise_name])) {
      best[w.exercise_name] = wt;
    }
  });

  const entries = Object.entries(best).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const el      = document.getElementById('best-lifts');

  if (!entries.length) {
    el.innerHTML = '<p style="color:var(--text-3);text-align:center;padding:20px 0">기록이 없습니다.</p>';
    return;
  }

  el.innerHTML = `<div class="best-lifts-list">${
    entries.map(([name, wt]) => `
      <div class="lift-row">
        <span class="lift-name">${name}</span>
        <span class="lift-weight">${wt} kg</span>
      </div>`).join('')
  }</div>`;
}

// ═══════════════════════════════════════════════════════════
//  Init
// ═══════════════════════════════════════════════════════════

async function init() {
  // Date picker
  const datePicker = document.getElementById('workout-date');
  datePicker.value = todayStr();
  datePicker.addEventListener('change', loadTodayWorkouts);

  // Enter key in form
  ['sets-input', 'reps-input', 'weight-input'].forEach(id => {
    document.getElementById(id).addEventListener('keydown', e => {
      if (e.key === 'Enter') addWorkout();
    });
  });

  initTabs();
  initToggleGroups();

  document.getElementById('add-workout-btn').addEventListener('click', addWorkout);
  document.getElementById('generate-btn').addEventListener('click', generateRoutine);

  // Load data
  await loadExercises();
  await loadTodayWorkouts();
  await loadSavedRoutines();
}

document.addEventListener('DOMContentLoaded', init);

/* =====================================================
   app.js  -  makes the tracker interactive

   index.html = the skeleton, style.css = the look,
   app.js = the behaviour (this file).

   Everything you type or tick is saved on your phone with
   localStorage, one record per day. Sections:
     1 Saved data     2 Dates        3 Screens
     4 Today          5 Workout      6 Progress
     7 Themes         8 History      9 Backup
   ===================================================== */


/* ---------- Small helpers ----------
   $('.card')  finds ONE element, $$('.card') finds ALL of them. */
const $  = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];

// Make a new element: el('div', 'card', 'hello')
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

// Turn "Bench Press " and "bench press" into the same text for comparing
const norm = name => String(name).trim().toLowerCase();


/* =====================================================
   1. SAVED DATA
   Four things live in localStorage (stored as text with JSON):
   - settings : name, goals and theme
   - meals    : your list of meals
   - plan     : the exercises you usually do on Push / Pull / Legs days
   - days     : one record per date, like days['2026-12-11']
   ===================================================== */
const KEY = { settings: 'gdt:settings', meals: 'gdt:meals', plan: 'gdt:plan', days: 'gdt:days' };
const THEMES = ['wine', 'emerald', 'midnight'];
const SPLITS = ['Push', 'Pull', 'Legs', 'Custom'];

function load(key, fallback) {
  try {
    const text = localStorage.getItem(key);
    return text ? JSON.parse(text) : fallback;
  } catch (e) {
    return fallback;          // storage blocked: start fresh
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    // Private mode or full storage: the app still works, it just can't save.
  }
}

const DEFAULT_SETTINGS = { name: 'Mahesh', protein: 110, calories: 2200, water: 8, theme: 'wine' };
const DEFAULT_MEALS = [
  { id: 1, name: 'Breakfast', food: 'Eggs, oats',         p: 28, k: 520 },
  { id: 2, name: 'Lunch',     food: 'Rice, dal, chicken', p: 38, k: 650 },
  { id: 3, name: 'Snack',     food: 'Curd, peanuts',      p: 14, k: 320 },
  { id: 4, name: 'Dinner',    food: 'Roti, paneer',       p: 30, k: 600 }
];
const DEFAULT_PLAN = {
  Push:   ['Bench press', 'Incline dumbbell press', 'Shoulder press', 'Triceps pushdown'],
  Pull:   ['Lat pulldown', 'Barbell row', 'Biceps curl', 'Face pull'],
  Legs:   ['Squat', 'Leg press', 'Romanian deadlift', 'Calf raise'],
  Custom: []
};

let settings = Object.assign({}, DEFAULT_SETTINGS, load(KEY.settings, {}));
if (!THEMES.includes(settings.theme)) settings.theme = 'wine';
let meals = load(KEY.meals, null) || JSON.parse(JSON.stringify(DEFAULT_MEALS));
let plan  = Object.assign(JSON.parse(JSON.stringify(DEFAULT_PLAN)), load(KEY.plan, {}));
let days  = load(KEY.days, {});
let editingMeals = false;
let progressExercise = '';          // which exercise the Progress chart shows


/* =====================================================
   2. DATES
   We use the phone's LOCAL date, so your day changes at midnight in
   your own time zone (toISOString would use UTC and reset at 5:30 am in India).
   ===================================================== */
function dateKey(daysAgo = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.getFullYear() + '-' +
         String(d.getMonth() + 1).padStart(2, '0') + '-' +
         String(d.getDate()).padStart(2, '0');
}
let shownDate = dateKey();

// "2026-12-11" -> "11 Dec"
function shortDate(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

// Today's record. Created the first time you open the app each day,
// which is why water, meals and workout start fresh every 24 hours.
function newDay() {
  return { done: [], water: 0, bed: '', wake: '', p: 0, k: 0, hit: false,
           workout: { type: '', exercises: [] } };
}
function todayRec() {
  const k = dateKey();
  if (!days[k]) days[k] = newDay();
  if (!days[k].workout) days[k].workout = { type: '', exercises: [] };   // older saved days
  return days[k];
}

// Did you train on this day? Yes if at least one set is ticked.
function trained(rec) {
  return Boolean(rec && rec.workout &&
    rec.workout.exercises.some(ex => ex.sets.some(s => s.done)));
}

// Add up today's protein and calories from the ticked meals, and decide
// if today counts as a "hit" day: protein goal reached AND at least 90% of the calorie goal.
function recompute() {
  const rec = todayRec();
  rec.p = 0;
  rec.k = 0;
  meals.forEach(m => {
    if (rec.done.includes(m.id)) { rec.p += m.p; rec.k += m.k; }
  });
  rec.hit = rec.p >= settings.protein && rec.k >= settings.calories * 0.9;
  save(KEY.days, days);
}


/* =====================================================
   3. SWITCHING SCREENS (Today / Workout / Progress / History)
   ===================================================== */
function go(button) {
  $$('.screen').forEach(screen => {
    screen.classList.toggle('on', screen.id === button.dataset.s);
  });
  $$('nav button').forEach(b => {
    b.classList.toggle('on', b === button);
  });
  $('.screen.on').scrollTop = 0;
}


/* =====================================================
   4. TODAY SCREEN
   ===================================================== */
function renderGreeting() {
  const hour = new Date().getHours();
  $('#greet').textContent =
    (hour < 12 ? 'Good morning,' : hour < 17 ? 'Good afternoon,' : 'Good evening,');
  $('#nameEm').textContent = settings.name + '.';
  const label = new Date()
    .toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })
    .toUpperCase();
  $('#dateLab').textContent = label;
  $('#wDate').textContent = label;
}

// Sleep: minutes between bedtime and wake-up (wake-up can be the next morning)
function sleepMinutes(bed, wake) {
  if (!bed || !wake) return null;
  const [bh, bm] = bed.split(':').map(Number);
  const [wh, wm] = wake.split(':').map(Number);
  let diff = (wh * 60 + wm) - (bh * 60 + bm);
  if (diff <= 0) diff += 24 * 60;
  return diff;
}

const hm = mins => Math.floor(mins / 60) + 'h ' + String(mins % 60).padStart(2, '0') + 'm';

function paintSleep() {
  const rec = todayRec();
  const mins = sleepMinutes(rec.bed, rec.wake);
  $('#sleepH').textContent = mins === null ? '--' : hm(mins);
  $('#sleepB').style.width = mins === null ? '0%' : Math.min(100, mins / 480 * 100) + '%';
}

// Update every number and gauge from the saved data
function paintNumbers() {
  const rec = todayRec();

  $('#pv').textContent = rec.p;
  $('#kv').textContent = rec.k.toLocaleString('en-IN');
  $('#wv').textContent = rec.water;

  $('#gp').textContent = settings.protein;
  $('#gk').textContent = settings.calories.toLocaleString('en-IN');
  $('#gw').textContent = settings.water;

  $('#pb').style.width = Math.min(100, rec.p / settings.protein * 100) + '%';
  $('#kb').style.width = Math.min(100, rec.k / settings.calories * 100) + '%';
  $('#wb').style.width = Math.min(100, rec.water / settings.water * 100) + '%';

  paintSleep();

  const history = historyArray();
  $('#streakPill').textContent = currentStreak(history) + ' DAY STREAK';
  renderHistory(history);
  renderProgress();
}

// A labelled box in the meal editor. Typing saves and updates the totals.
function field(type, value, label, onChange) {
  const wrap = el('label', 'fl');
  wrap.appendChild(el('small', '', label));
  const input = document.createElement('input');
  input.type = type;
  input.value = value;
  input.setAttribute('aria-label', label);
  if (type === 'number') { input.min = 0; input.inputMode = 'numeric'; }
  input.addEventListener('input', () => {
    onChange(type === 'number' ? Math.max(0, Number(input.value) || 0) : input.value);
    save(KEY.meals, meals);
    recompute();
    paintNumbers();
  });
  wrap.appendChild(input);
  return wrap;
}

function renderMeals() {
  const box = $('#meals');
  box.innerHTML = '';
  const rec = todayRec();

  meals.forEach(m => {
    if (!editingMeals) {
      // Normal mode: tap a meal to tick it
      const b = el('button', 'meal' + (rec.done.includes(m.id) ? ' done' : ''));
      const info = el('div');
      info.append(el('b', '', m.name), el('span', 'd', m.food));
      const macros = el('div', 'm');
      macros.append(el('b', '', m.p + ' g'), document.createTextNode(m.k + ' kcal'));
      b.append(el('span', 'ck'), info, macros);

      b.addEventListener('click', () => {
        const r = todayRec();
        const i = r.done.indexOf(m.id);
        if (i === -1) r.done.push(m.id); else r.done.splice(i, 1);
        b.classList.toggle('done');
        recompute();
        paintNumbers();
      });
      box.appendChild(b);
    } else {
      // Edit mode: change name, food, protein and calories
      const row = el('div', 'medit');
      row.append(
        field('text',   m.name, 'Meal name',    v => { m.name = v; }),
        field('text',   m.food, 'What you eat', v => { m.food = v; }),
        field('number', m.p,    'Protein (g)',  v => { m.p = v; }),
        field('number', m.k,    'Calories',     v => { m.k = v; })
      );
      const del = el('button', 'del', 'DELETE');
      del.addEventListener('click', () => {
        meals = meals.filter(x => x.id !== m.id);
        Object.values(days).forEach(d => { d.done = d.done.filter(id => id !== m.id); });
        save(KEY.meals, meals);
        recompute();
        renderMeals();
        paintNumbers();
      });
      row.appendChild(del);
      box.appendChild(row);
    }
  });
}

$('#mealEdit').addEventListener('click', () => {
  editingMeals = !editingMeals;
  $('#mealEdit').textContent = editingMeals ? 'DONE' : 'EDIT MEALS';
  $('#addMeal').classList.toggle('hidden', !editingMeals);
  renderMeals();
});

$('#addMeal').addEventListener('click', () => {
  const id = Math.max(0, ...meals.map(m => m.id)) + 1;
  meals.push({ id: id, name: 'New meal', food: '', p: 0, k: 0 });
  save(KEY.meals, meals);
  renderMeals();
});

// Water bars: tap the Nth bar to set the count to N. Tap the last filled bar to undo one.
function renderWater() {
  const rec = todayRec();
  const tk = $('#tk');
  tk.innerHTML = '';
  for (let i = 0; i < settings.water; i++) {
    const bar = el('button', i < rec.water ? 'on' : '');
    bar.setAttribute('aria-label', 'Glass ' + (i + 1));
    bar.addEventListener('click', () => {
      const r = todayRec();
      r.water = (r.water === i + 1) ? i : i + 1;
      save(KEY.days, days);
      renderWater();
      paintNumbers();
    });
    tk.appendChild(bar);
  }
}

// Sleep times
['bed', 'wake'].forEach(id => {
  $('#' + id).addEventListener('input', () => {
    todayRec()[id] = $('#' + id).value;
    save(KEY.days, days);
    paintSleep();
    renderProgress();
  });
});

// Settings panel: name and goals
function clampNum(value, min, max, fallback) {
  const n = Number(value);
  if (value === '' || !Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

$('#settingsBtn').addEventListener('click', () => {
  const box = $('#settings');
  box.classList.toggle('hidden');
  if (!box.classList.contains('hidden')) {        // opened: fill the boxes
    $('#sName').value     = settings.name;
    $('#sProtein').value  = settings.protein;
    $('#sCalories').value = settings.calories;
    $('#sWater').value    = settings.water;
  }
});

$('#sSave').addEventListener('click', () => {
  settings.name     = $('#sName').value.trim() || 'Friend';
  settings.protein  = clampNum($('#sProtein').value, 1, 500, settings.protein);
  settings.calories = clampNum($('#sCalories').value, 500, 10000, settings.calories);
  settings.water    = clampNum($('#sWater').value, 1, 20, settings.water);
  save(KEY.settings, settings);
  todayRec().water = Math.min(todayRec().water, settings.water);
  $('#settings').classList.add('hidden');
  refreshAll();
});


/* =====================================================
   5. WORKOUT SCREEN
   Each day can have one workout: a split (Push, Pull, Legs or Custom)
   and a list of exercises. Each exercise has sets with kg and reps.
   Tick a set when you finish it. The app then shows what you did
   last time, and a NEW PR tag when you lift heavier than ever before.
   ===================================================== */

// All finished sets of an exercise from days BEFORE today, newest day first
function pastSessions(name) {
  const today = dateKey();
  return Object.keys(days)
    .filter(k => k < today)
    .sort()
    .reverse()
    .map(k => {
      const ex = (days[k].workout ? days[k].workout.exercises : [])
        .find(e => norm(e.name) === norm(name));
      const sets = ex ? ex.sets.filter(s => s.done && s.kg !== '' && s.reps !== '') : [];
      return { date: k, sets: sets };
    })
    .filter(s => s.sets.length > 0);
}

const bestKg = sets => Math.max(0, ...sets.map(s => Number(s.kg)));

// Build a new exercise. Sets start filled with last time's numbers, to save typing.
function makeExercise(name) {
  const last = pastSessions(name)[0];
  const sets = last
    ? last.sets.map(s => ({ kg: s.kg, reps: s.reps, done: false }))
    : [1, 2, 3].map(() => ({ kg: '', reps: '', done: false }));
  return { id: Date.now() + Math.floor(Math.random() * 1000), name: name, sets: sets };
}

function saveWorkout() {
  const w = todayRec().workout;
  if (w.type) plan[w.type] = w.exercises.map(e => e.name);   // remember your usual exercises
  save(KEY.plan, plan);
  save(KEY.days, days);
}

// Pick Push / Pull / Legs / Custom for today
function chooseSplit(type) {
  const w = todayRec().workout;
  const started = w.exercises.some(e => e.sets.some(s => s.done));
  w.type = type;
  if (!started) {                                   // nothing ticked yet: load that day's usual exercises
    w.exercises = (plan[type] || []).map(makeExercise);
  }
  saveWorkout();
  renderWorkout();
  paintNumbers();
}

$$('#split button').forEach(b => {
  b.addEventListener('click', () => chooseSplit(b.dataset.t));
});

function addExercise() {
  const input = $('#exName');
  const name = input.value.trim();
  if (!name) return;
  const w = todayRec().workout;
  if (!w.type) w.type = 'Custom';
  w.exercises.push(makeExercise(name));
  input.value = '';
  saveWorkout();
  renderWorkout();
}
$('#exAdd').addEventListener('click', addExercise);
$('#exName').addEventListener('keydown', e => { if (e.key === 'Enter') addExercise(); });

// The line under an exercise name: last time, and the PR tag if you beat your best
function metaFor(ex) {
  const meta = el('p', 'muted exmeta');
  const past = pastSessions(ex.name);
  if (past.length) {
    const s = past[0];
    const top = s.sets.reduce((a, b) => (Number(b.kg) >= Number(a.kg) ? b : a));
    meta.textContent = 'Last ' + shortDate(s.date) + ': ' + top.kg + ' kg × ' + top.reps +
                       ' · best ever ' + bestKg(past.flatMap(p => p.sets)) + ' kg';
    const before = bestKg(past.flatMap(p => p.sets));
    const nowSets = ex.sets.filter(x => x.done && x.kg !== '');
    if (nowSets.length && bestKg(nowSets) > before) meta.appendChild(el('span', 'tag', 'NEW PR'));
  } else {
    meta.textContent = 'First time logging this one';
  }
  return meta;
}

function renderWorkout() {
  const rec = todayRec();
  const w = rec.workout;

  $$('#split button').forEach(b => b.classList.toggle('on', b.dataset.t === w.type));

  const list = $('#exList');
  list.innerHTML = '';
  if (!w.type) {
    list.appendChild(el('p', 'muted', 'Pick today’s split above to load your usual exercises.'));
  }

  w.exercises.forEach(ex => {
    const card = el('div', 'ex');

    // Header: editable name + remove button
    const head = el('div', 'exh');
    const nameBox = document.createElement('input');
    nameBox.type = 'text';
    nameBox.className = 'exn';
    nameBox.value = ex.name;
    nameBox.setAttribute('aria-label', 'Exercise name');
    nameBox.addEventListener('change', () => {
      ex.name = nameBox.value.trim() || ex.name;
      saveWorkout();
      renderWorkout();
    });
    const remove = el('button', 'del', 'REMOVE');
    remove.addEventListener('click', () => {
      w.exercises = w.exercises.filter(x => x.id !== ex.id);
      saveWorkout();
      renderWorkout();
      paintNumbers();
    });
    head.append(nameBox, remove);
    card.append(head, metaFor(ex));

    // Column titles
    const hd = el('div', 'hd');
    ['SET', 'KG', 'REPS', ''].forEach(t => hd.appendChild(el('span', '', t)));
    card.appendChild(hd);

    // One row per set
    ex.sets.forEach((s, i) => {
      const row = el('div', 'srow' + (s.done ? ' done' : ''));
      const kg = document.createElement('input');
      kg.type = 'number'; kg.inputMode = 'decimal'; kg.min = 0; kg.step = '0.5';
      kg.value = s.kg; kg.placeholder = '0';
      kg.setAttribute('aria-label', 'Set ' + (i + 1) + ' weight in kg');
      const reps = document.createElement('input');
      reps.type = 'number'; reps.inputMode = 'numeric'; reps.min = 0;
      reps.value = s.reps; reps.placeholder = '0';
      reps.setAttribute('aria-label', 'Set ' + (i + 1) + ' reps');

      kg.addEventListener('input',   () => { s.kg   = kg.value === ''   ? '' : Number(kg.value);   save(KEY.days, days); paintWorkoutSummary(); });
      reps.addEventListener('input', () => { s.reps = reps.value === '' ? '' : Number(reps.value); save(KEY.days, days); paintWorkoutSummary(); });

      const tick = el('button', 'tick');
      tick.setAttribute('aria-label', 'Mark set ' + (i + 1) + ' done');
      tick.appendChild(document.createElement('i'));
      tick.addEventListener('click', () => {
        if (!s.done && (s.kg === '' || s.reps === '')) return;   // need weight and reps first
        s.done = !s.done;
        saveWorkout();
        renderWorkout();
        paintNumbers();
      });

      row.append(el('span', 'n', i + 1), kg, reps, tick);
      card.appendChild(row);
    });

    // Add or remove a set
    const tools = el('div', 'settools');
    const add = el('button', 'linkbtn', '+ ADD SET');
    add.addEventListener('click', () => {
      const last = ex.sets[ex.sets.length - 1];
      ex.sets.push({ kg: last ? last.kg : '', reps: last ? last.reps : '', done: false });
      saveWorkout();
      renderWorkout();
    });
    const less = el('button', 'linkbtn', '− REMOVE LAST SET');
    less.addEventListener('click', () => {
      if (ex.sets.length > 1) ex.sets.pop();
      saveWorkout();
      renderWorkout();
      paintNumbers();
    });
    tools.append(add, less);
    card.appendChild(tools);

    list.appendChild(card);
  });

  // Suggestions for the "add exercise" box: everything you have ever logged
  const names = new Set();
  Object.values(plan).forEach(a => a.forEach(n => names.add(n)));
  Object.values(days).forEach(d => (d.workout ? d.workout.exercises : []).forEach(e => names.add(e.name)));
  $('#exSuggest').innerHTML = '';
  names.forEach(n => { const o = document.createElement('option'); o.value = n; $('#exSuggest').appendChild(o); });

  paintWorkoutSummary();
}

// "3 exercises · 9 sets · 4,200 kg lifted" and the pill at the top
function paintWorkoutSummary() {
  const rec = todayRec();
  const w = rec.workout;
  let sets = 0, volume = 0, exercises = 0;
  w.exercises.forEach(ex => {
    const done = ex.sets.filter(s => s.done);
    if (done.length) exercises++;
    done.forEach(s => { sets++; volume += Number(s.kg) * Number(s.reps); });
  });
  $('#wSummary').textContent = sets
    ? exercises + (exercises === 1 ? ' exercise · ' : ' exercises · ') + sets + (sets === 1 ? ' set · ' : ' sets · ') + Math.round(volume).toLocaleString('en-IN') + ' kg lifted'
    : '';
  $('#wPill').textContent = sets ? (w.type || 'WORKOUT').toUpperCase() + ' LOGGED' : 'NOT STARTED';
}

// Rest timer: counts down from 90 seconds. Tap again to reset.
const REST_SECONDS = 90;
let secondsLeft = REST_SECONDS;
let timer = null;

function showTime() {
  const minutes = Math.floor(secondsLeft / 60);
  const seconds = String(secondsLeft % 60).padStart(2, '0');
  $('#rt').textContent = minutes + ':' + seconds;
}

function stopTimer() {
  clearInterval(timer);
  timer = null;
  secondsLeft = REST_SECONDS;
  showTime();
}

$('#rest').addEventListener('click', () => {
  if (timer) { stopTimer(); return; }      // already running: reset it
  timer = setInterval(() => {
    secondsLeft--;
    showTime();
    if (secondsLeft <= 0) stopTimer();
  }, 1000);
});


/* =====================================================
   6. PROGRESS SCREEN
   Everything here is built from the days you saved.
   ===================================================== */

// Best weight per session for one exercise, oldest first
function seriesFor(name) {
  return Object.keys(days).sort().map(k => {
    const ex = (days[k].workout ? days[k].workout.exercises : [])
      .find(e => norm(e.name) === norm(name));
    const sets = ex ? ex.sets.filter(s => s.done && s.kg !== '') : [];
    return sets.length ? { date: k, kg: bestKg(sets) } : null;
  }).filter(Boolean);
}

// Exercises you have logged, most recently used first
function loggedExercises() {
  const seen = new Map();
  Object.keys(days).sort().forEach(k => {
    (days[k].workout ? days[k].workout.exercises : []).forEach(e => {
      if (e.sets.some(s => s.done)) seen.set(norm(e.name), e.name);
    });
  });
  return [...seen.values()].reverse().slice(0, 8);
}

// A smooth line chart as SVG text (numbers only, so it is safe to build as a string)
function chartSvg(points) {
  const vals = points.map(p => p.kg);
  let min = Math.min(...vals), max = Math.max(...vals);
  if (min === max) { min -= 2.5; max += 2.5; }
  const x = i => 20 + i * (280 / (points.length - 1));
  const y = v => 120 - (v - min) / (max - min) * 90;

  let d = 'M' + x(0) + ' ' + y(vals[0]);
  for (let i = 1; i < vals.length; i++) {
    const mid = (x(i) - x(i - 1)) / 2;
    d += ' C' + (x(i - 1) + mid) + ' ' + y(vals[i - 1]) + ' ' + (x(i) - mid) + ' ' + y(vals[i]) + ' ' + x(i) + ' ' + y(vals[i]);
  }
  const last = points.length - 1;
  return '<svg class="chart" viewBox="0 0 320 150" role="img" aria-label="Best weight per session">' +
    '<defs><linearGradient id="gf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--gold);stop-opacity:.35"/><stop offset="1" style="stop-color:var(--gold);stop-opacity:0"/></linearGradient></defs>' +
    '<path class="area" d="' + d + ' L' + x(last) + ' 125 L' + x(0) + ' 125 Z" fill="url(#gf)"/>' +
    '<path class="line" pathLength="100" d="' + d + '"/>' +
    points.map((p, i) => '<circle cx="' + x(i) + '" cy="' + y(p.kg) + '" r="' + (i === last ? 5 : 3) + '" style="fill:var(--gold)"/>').join('') +
    '<text x="' + x(last) + '" y="' + (y(vals[last]) - 12) + '" style="fill:var(--tx)" font-size="11" font-weight="700" text-anchor="middle" font-family="Manrope,sans-serif">' + vals[last] + '</text>' +
    '<g style="fill:var(--mut)" font-size="9" font-weight="700" font-family="Manrope,sans-serif" letter-spacing="1">' +
    '<text x="' + x(0) + '" y="143" text-anchor="start">' + shortDate(points[0].date).toUpperCase() + '</text>' +
    '<text x="' + x(last) + '" y="143" text-anchor="end">' + shortDate(points[last].date).toUpperCase() + '</text></g></svg>';
}

function renderProgress() {
  const names = loggedExercises();
  const chips = $('#pgChips');
  chips.innerHTML = '';

  if (!names.length) {
    $('#pgBig').innerHTML = '<em>--</em>';
    $('#pgSub').textContent = 'Tick your first sets on the Workout tab to see your progress here.';
    $('#pgPill').textContent = 'NO DATA YET';
    $('#pgChart').innerHTML = '';
  } else {
    if (!names.some(n => norm(n) === norm(progressExercise))) progressExercise = names[0];
    names.forEach(n => {
      const c = el('button', 'chip' + (norm(n) === norm(progressExercise) ? ' on' : ''), n);
      c.addEventListener('click', () => { progressExercise = n; renderProgress(); });
      chips.appendChild(c);
    });

    const pts = seriesFor(progressExercise).slice(-12);
    $('#pgPill').textContent = progressExercise.toUpperCase();
    const first = pts[0].kg, latest = pts[pts.length - 1].kg, diff = latest - first;
    if (pts.length < 2) {
      $('#pgBig').innerHTML = '<em>' + latest + '</em> kg';
      $('#pgSub').textContent = 'Log this exercise on another day and your line will appear.';
      $('#pgChart').innerHTML = '';
    } else {
      $('#pgBig').innerHTML = '<em>' + (diff >= 0 ? '+' : '−') + Math.abs(diff) + '</em> kg';
      $('#pgSub').textContent = 'From ' + first + ' to ' + latest + ' kg across ' + pts.length + ' sessions.';
      $('#pgChart').innerHTML = chartSvg(pts);
    }
  }

  // This week, Monday to Sunday: gold = you trained, ring = today
  const week = $('#week');
  week.innerHTML = '';
  const todayIdx = (new Date().getDay() + 6) % 7;            // Monday = 0
  ['M', 'T', 'W', 'T', 'F', 'S', 'S'].forEach((letter, c) => {
    const rec = days[dateKey(todayIdx - c)];
    const cell = el('div', (trained(rec) ? 'y' : '') + (c === todayIdx ? ' t' : ''));
    cell.append(document.createElement('i'), document.createTextNode(letter));
    week.appendChild(cell);
  });

  // Last 7 days at a glance
  let sleepTotal = 0, sleepDays = 0, proteinDays = 0, workouts = 0;
  for (let i = 0; i < 7; i++) {
    const rec = days[dateKey(i)];
    if (!rec) continue;
    const mins = sleepMinutes(rec.bed, rec.wake);
    if (mins !== null) { sleepTotal += mins; sleepDays++; }
    if (rec.p >= settings.protein) proteinDays++;
    if (trained(rec)) workouts++;
  }
  $('#stSleep').textContent   = sleepDays ? hm(Math.round(sleepTotal / sleepDays)) : '--';
  $('#stProtein').textContent = proteinDays + ' / 7';
  $('#stWork').textContent    = workouts + ' / 7';
}


/* =====================================================
   7. THEMES (wine, emerald, midnight)
   Each theme is a block of colours in style.css that starts with
   .app[data-skin="name"]. Changing data-skin changes every colour.
   Your choice is saved, so it is still there tomorrow.
   ===================================================== */
function applyTheme() {
  $('.app').dataset.skin = settings.theme;
  $$('.skins button').forEach(b => b.classList.toggle('on', b.dataset.k === settings.theme));
}

$$('.skins button').forEach(button => {
  button.addEventListener('click', () => {
    settings.theme = button.dataset.k;
    save(KEY.settings, settings);
    applyTheme();
  });
});


/* =====================================================
   8. HISTORY SCREEN: streaks, calendar, recent days
   ===================================================== */

// A list of the last 62 days: true = you hit your goals that day.
// Index 0 is today, index 1 is yesterday, and so on going back.
function historyArray(count = 62) {
  const list = [];
  for (let i = 0; i < count; i++) {
    const rec = days[dateKey(i)];
    list.push(Boolean(rec && rec.hit));
  }
  return list;
}

// How many days in a row you hit your goals.
// If today is not done yet, we start from yesterday, because today
// is still in progress and should not break your streak (Loop does this too).
function currentStreak(list) {
  let count = 0;
  const start = list[0] ? 0 : 1;
  for (let i = start; i < list.length; i++) {
    if (!list[i]) break;
    count++;
  }
  return count;
}

// The longest run of hit days anywhere in the history
function bestStreak(list) {
  let best = 0, run = 0;
  for (const hit of list) {
    run = hit ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

// Habit strength: every day nudges a score up or down, so one missed day
// hurts a little but does not wipe out weeks of work (the idea behind Loop).
function habitStrength(list) {
  let score = 0;
  [...list].reverse().forEach(hit => {
    score = hit ? score + (1 - score) * 0.08 : score * 0.92;
  });
  return Math.round(score * 100);
}

function renderHistory(list) {
  $('#curStreak').textContent  = currentStreak(list);
  $('#bestStreak').textContent = bestStreak(list);
  $('#strength').textContent   = habitStrength(list) + '%';

  // Calendar for this month
  const now = new Date();
  const year = now.getFullYear(), month = now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDay = new Date(year, month, 1).getDay();   // 0 = Sunday

  $('#calTitle').textContent =
    now.toLocaleString('en-IN', { month: 'long', year: 'numeric' }).toUpperCase();

  const cal = $('#cal');
  cal.innerHTML = '';
  ['S', 'M', 'T', 'W', 'T', 'F', 'S'].forEach(d => {
    cal.appendChild(el('div', 'dow', d));
  });
  for (let i = 0; i < firstDay; i++) cal.appendChild(document.createElement('div'));

  for (let d = 1; d <= daysInMonth; d++) {
    const cell = el('div', 'day', d);
    cell.title = d + ' ' + now.toLocaleString('en-IN', { month: 'long' });
    const daysAgo = now.getDate() - d;        // 0 = today
    if (daysAgo < 0) cell.classList.add('future');
    else if (list[daysAgo]) cell.classList.add('hit');
    if (daysAgo === 0) cell.classList.add('today');
    cal.appendChild(cell);
  }

  // Recent days list (last 7), with the workout if you trained
  const box = $('#recent');
  box.innerHTML = '';
  for (let i = 0; i < 7; i++) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    const rec = days[dateKey(i)];
    const row = el('div', 'recent' + (list[i] ? ' hit' : ''));
    const name = i === 0 ? 'Today' : i === 1 ? 'Yesterday'
      : date.toLocaleString('en-IN', { weekday: 'long' });
    let sub = date.toLocaleString('en-IN', { day: 'numeric', month: 'short' });
    if (trained(rec)) sub += ' · ' + (rec.workout.type || 'Workout') + ' day';
    const left = el('div');
    left.append(el('b', '', name), el('small', '', sub));
    row.append(left, el('span', 'tag2', list[i] ? 'GOALS HIT' : (i === 0 ? 'IN PROGRESS' : 'MISSED')));
    box.appendChild(row);
  }
}


/* =====================================================
   9. BACKUP AND RESTORE
   Your data lives only in this browser, so download a backup
   file now and then. You can restore it on any phone.
   ===================================================== */
$('#exp').addEventListener('click', () => {
  const data = {
    app: 'gym-diet-tracker', version: 1, exported: new Date().toISOString(),
    settings: settings, meals: meals, plan: plan, days: days
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'gym-tracker-backup-' + dateKey() + '.json';
  a.click();
  $('#bkMsg').textContent = 'Backup downloaded. Keep the file somewhere safe.';
});

$('#imp').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (data.app !== 'gym-diet-tracker' || typeof data.days !== 'object') throw new Error('bad file');
      if (!confirm('Replace the data on this phone with this backup?')) return;

      settings = Object.assign({}, DEFAULT_SETTINGS, data.settings || {});
      if (!THEMES.includes(settings.theme)) settings.theme = 'wine';
      meals = Array.isArray(data.meals) && data.meals.length
        ? data.meals.filter(m => m && typeof m.id === 'number')
        : JSON.parse(JSON.stringify(DEFAULT_MEALS));
      plan = Object.assign(JSON.parse(JSON.stringify(DEFAULT_PLAN)), data.plan || {});
      days = data.days;
      [[KEY.settings, settings], [KEY.meals, meals], [KEY.plan, plan], [KEY.days, days]]
        .forEach(([k, v]) => save(k, v));
      applyTheme();
      refreshAll();
      $('#bkMsg').textContent = 'Backup restored.';
    } catch (err) {
      $('#bkMsg').textContent = 'That file is not a valid backup.';
    }
    e.target.value = '';
  };
  reader.readAsText(file);
});


/* =====================================================
   START
   Draw every screen from the saved data.
   ===================================================== */
function refreshAll() {
  shownDate = dateKey();
  const rec = todayRec();
  $('#bed').value  = rec.bed;
  $('#wake').value = rec.wake;
  renderGreeting();
  renderMeals();
  renderWater();
  renderWorkout();
  recompute();
  paintNumbers();
}

// If the page stays open past midnight, start the new day when you come back to it
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && dateKey() !== shownDate) refreshAll();
});

applyTheme();
refreshAll();
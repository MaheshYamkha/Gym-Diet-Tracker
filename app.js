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
const KEY = { settings: 'gdt:settings', meals: 'gdt:meals', plan: 'gdt:plan2', days: 'gdt:days' };
const THEMES = ['wine', 'emerald', 'midnight'];
const MUSCLES  = ['Chest', 'Triceps', 'Shoulders', 'Back', 'Biceps', 'Legs'];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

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

const DEFAULT_SETTINGS = { name: 'Friend', protein: 110, calories: 2200, water: 8, theme: 'wine' };
const DEFAULT_MEALS = [
  { id: 1, name: 'Breakfast', food: 'Eggs, oats',         p: 28, k: 520 },
  { id: 2, name: 'Lunch',     food: 'Rice, dal, chicken', p: 38, k: 650 },
  { id: 3, name: 'Snack',     food: 'Curd, peanuts',      p: 14, k: 320 },
  { id: 4, name: 'Dinner',    food: 'Roti, paneer',       p: 30, k: 600 }
];
// The exercises you usually do for each muscle (you can change them any time)
const DEFAULT_PLAN = {
  Chest:     ['Bench press', 'Incline dumbbell press', 'Cable fly'],
  Triceps:   ['Triceps pushdown', 'Overhead extension'],
  Shoulders: ['Shoulder press', 'Lateral raise', 'Rear delt fly'],
  Back:      ['Lat pulldown', 'Barbell row', 'Seated cable row'],
  Biceps:    ['Barbell curl', 'Hammer curl'],
  Legs:      ['Squat', 'Leg press', 'Romanian deadlift', 'Calf raise']
};

// Your week: which muscles on which day. Sunday is always a rest day.
const DEFAULT_WEEK = {
  Mon: ['Chest', 'Triceps'],
  Tue: ['Back', 'Biceps'],
  Wed: ['Legs'],
  Thu: ['Shoulders', 'Triceps'],
  Fri: ['Chest', 'Back'],
  Sat: ['Legs', 'Biceps'],
  Sun: []
};

// More variations to pick from when you add an exercise
const LIBRARY = {
  Chest:     ['Bench press', 'Incline dumbbell press', 'Incline barbell press', 'Decline press', 'Dumbbell press', 'Cable fly', 'Pec deck', 'Push-ups'],
  Triceps:   ['Triceps pushdown', 'Overhead extension', 'Skull crusher', 'Close-grip bench', 'Dips', 'Rope pushdown'],
  Shoulders: ['Shoulder press', 'Lateral raise', 'Front raise', 'Rear delt fly', 'Arnold press', 'Upright row'],
  Back:      ['Lat pulldown', 'Barbell row', 'Seated cable row', 'Pull-ups', 'Dumbbell row', 'Deadlift', 'T-bar row'],
  Biceps:    ['Barbell curl', 'Dumbbell curl', 'Hammer curl', 'Preacher curl', 'Incline curl', 'Cable curl'],
  Legs:      ['Squat', 'Leg press', 'Romanian deadlift', 'Leg extension', 'Leg curl', 'Calf raise', 'Lunges', 'Hack squat']
};

// Make sure saved settings have a complete week and a valid theme
function normalizeSettings(s) {
  s.week = Object.assign(JSON.parse(JSON.stringify(DEFAULT_WEEK)), s.week || {});
  WEEKDAYS.forEach(d => {
    s.week[d] = Array.isArray(s.week[d]) ? s.week[d].filter(m => MUSCLES.includes(m)) : [];
  });
  s.week.Sun = [];
  if (!THEMES.includes(s.theme)) s.theme = 'wine';
  return s;
}

// Brand-new visitors (nothing saved yet) see the welcome screen first
function stored(key) {
  try { return localStorage.getItem(key) !== null; } catch (e) { return false; }
}
const needsSetup = !stored('gdt:setup') && !stored(KEY.settings) && !stored(KEY.days);

let settings = normalizeSettings(Object.assign({}, DEFAULT_SETTINGS, load(KEY.settings, {})));
let meals = load(KEY.meals, null) || JSON.parse(JSON.stringify(DEFAULT_MEALS));
let plan  = Object.assign(JSON.parse(JSON.stringify(DEFAULT_PLAN)), load(KEY.plan, {}));
let days  = load(KEY.days, {});
let editingMeals = false;
let progressMuscle = '';            // which muscle the Progress screen shows
let progressPinned = false;         // true once you tap a muscle yourself
let progressExercise = '';          // which exercise of that muscle


/* =====================================================
   2. DATES
   We use the phone's LOCAL date, so your day changes at midnight in
   your own time zone (toISOString would use UTC and reset at 5:30 am in India).
   ===================================================== */
function keyFromDate(d) {
  return d.getFullYear() + '-' +
         String(d.getMonth() + 1).padStart(2, '0') + '-' +
         String(d.getDate()).padStart(2, '0');
}
function dateKey(daysAgo = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return keyFromDate(d);
}
// Monday = 0 ... Sunday = 6
function todayIdx() {
  return (new Date().getDay() + 6) % 7;
}
// The 7 date keys of a week, Monday first (0 = this week, 1 = last week)
function weekDates(offsetWeeks = 0) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - todayIdx() - 7 * offsetWeeks);
  return [0, 1, 2, 3, 4, 5, 6].map(i => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return keyFromDate(d);
  });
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
           workout: { muscles: [], rest: false, init: false, exercises: [] } };
}
function todayRec() {
  const k = dateKey();
  if (!days[k]) days[k] = newDay();
  const w = days[k].workout || (days[k].workout = { exercises: [] });   // older saved days
  if (!Array.isArray(w.muscles)) w.muscles = [];
  w.rest = Boolean(w.rest);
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
   You train Monday to Saturday. Sunday is always a rest day, plus
   one more rest day a week is fine. For every weekday you choose the
   muscles you train (chest, triceps, shoulders, back, biceps, legs).
   Each exercise belongs to a muscle. Log kg and reps for every set and
   tick it. The app shows what you did last time, and a NEW PR tag when
   you lift heavier than ever before.
   ===================================================== */

// Which muscle an exercise trains (older saved data had no muscle)
function muscleOf(ex) {
  if (ex.muscle) return ex.muscle;
  for (const m of MUSCLES) {
    if ((LIBRARY[m] || []).some(n => norm(n) === norm(ex.name))) return m;
  }
  return 'Other';
}

// "Chest + Triceps" for a day you trained
function workoutLabel(rec) {
  const ms = [...new Set(rec.workout.exercises
    .filter(e => e.sets.some(s => s.done)).map(muscleOf))];
  return ms.length ? ms.join(' + ') : 'Workout';
}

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
function makeExercise(name, muscle) {
  const last = pastSessions(name)[0];
  const sets = last
    ? last.sets.map(s => ({ kg: s.kg, reps: s.reps, done: false }))
    : [1, 2, 3].map(() => ({ kg: '', reps: '', done: false }));
  return { id: Date.now() + Math.floor(Math.random() * 100000), name: name, muscle: muscle, sets: sets };
}

const started = w => w.exercises.some(e => e.sets.some(s => s.done));

// Fill today's workout from the plan for a weekday
function loadPlanFor(idx) {
  const w = todayRec().workout;
  const muscles = settings.week[WEEKDAYS[idx]] || [];
  w.muscles = muscles.slice();
  w.exercises = [];
  muscles.forEach(m => (plan[m] || []).forEach(n => w.exercises.push(makeExercise(n, m))));
}

// Runs once per day: load the plan for today's weekday
function initToday() {
  const w = todayRec().workout;
  if (w.init) return;
  w.init = true;
  if (w.exercises.length) {                      // data saved by an older version
    w.muscles = [...new Set(w.exercises.map(muscleOf))];
  } else {
    loadPlanFor(todayIdx());
    w.rest = w.muscles.length === 0;             // an empty plan means a rest day
  }
  save(KEY.days, days);
}

function saveWorkout() {
  const w = todayRec().workout;
  // Remember your usual exercises for each muscle
  w.muscles.forEach(m => {
    plan[m] = w.exercises.filter(e => e.muscle === m).map(e => e.name);
  });
  // Remember your usual muscles for this weekday (Sunday stays a rest day)
  const idx = todayIdx();
  if (idx < 6 && w.muscles.length) settings.week[WEEKDAYS[idx]] = w.muscles.slice();
  save(KEY.plan, plan);
  save(KEY.settings, settings);
  save(KEY.days, days);
}

function note(text) { $('#wNote').textContent = text; }

// Tap a muscle to add or remove it from today's workout
function toggleMuscle(m) {
  const w = todayRec().workout;
  if (w.muscles.includes(m)) {
    if (w.exercises.some(e => e.muscle === m && e.sets.some(s => s.done))) {
      renderWorkout();
      note('You already logged ' + m.toLowerCase() + ' sets today. Remove those sets first.');
      return;
    }
    w.muscles = w.muscles.filter(x => x !== m);
    w.exercises = w.exercises.filter(e => e.muscle !== m);
  } else {
    w.rest = false;
    w.muscles.push(m);
    (plan[m] || []).forEach(n => w.exercises.push(makeExercise(n, m)));
  }
  saveWorkout();
  renderWorkout();
  paintNumbers();
}

// Turn today into a rest day, or back into a training day
function toggleRest() {
  const w = todayRec().workout;
  if (started(w)) {
    renderWorkout();
    note('You already logged sets today, so this is not a rest day.');
    return;
  }
  if (w.rest) {
    w.rest = false;
    loadPlanFor(todayIdx());
  } else {
    w.rest = true;
    w.muscles = [];
    w.exercises = [];
  }
  save(KEY.days, days);
  renderWorkout();
  paintNumbers();
}

function addExercise() {
  const name = $('#exName').value.trim();
  const m = $('#exMuscle').value;
  if (!name) return;
  const w = todayRec().workout;
  w.rest = false;
  if (!w.muscles.includes(m)) w.muscles.push(m);
  w.exercises.push(makeExercise(name, m));
  $('#exName').value = '';
  saveWorkout();
  renderWorkout();
}
$('#exAdd').addEventListener('click', addExercise);
$('#exName').addEventListener('keydown', e => { if (e.key === 'Enter') addExercise(); });
$('#exMuscle').addEventListener('change', fillSuggestions);

// The line under an exercise name: last time, and the PR tag if you beat your best
function metaFor(ex) {
  const meta = el('p', 'muted exmeta');
  const past = pastSessions(ex.name);
  if (past.length) {
    const s = past[0];
    const top = s.sets.reduce((a, b) => (Number(b.kg) >= Number(a.kg) ? b : a));
    const before = bestKg(past.flatMap(p => p.sets));
    meta.textContent = 'Last ' + shortDate(s.date) + ': ' + top.kg + ' kg × ' + top.reps +
                       ' · best ever ' + before + ' kg';
    const nowSets = ex.sets.filter(x => x.done && x.kg !== '');
    if (nowSets.length && bestKg(nowSets) > before) meta.appendChild(el('span', 'tag', 'NEW PR'));
  } else {
    meta.textContent = 'First time logging this one';
  }
  return meta;
}

// One exercise: name, last time, and a row for every set
function exerciseCard(ex) {
  const w = todayRec().workout;
  const card = el('div', 'ex');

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

  const hd = el('div', 'hd');
  ['SET', 'KG', 'REPS', ''].forEach(t => hd.appendChild(el('span', '', t)));
  card.appendChild(hd);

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
  return card;
}

// Names you can pick from in the "add exercise" box, for the chosen muscle
function fillSuggestions() {
  const m = $('#exMuscle').value;
  const names = new Set([...(LIBRARY[m] || []), ...(plan[m] || [])]);
  Object.values(days).forEach(d => (d.workout ? d.workout.exercises : [])
    .forEach(e => { if (muscleOf(e) === m) names.add(e.name); }));
  const box = $('#exSuggest');
  box.innerHTML = '';
  names.forEach(n => { const o = document.createElement('option'); o.value = n; box.appendChild(o); });
}

function fillMuscleSelect() {
  const sel = $('#exMuscle');
  const cur = sel.value;
  const w = todayRec().workout;
  if (!sel.options.length) {
    MUSCLES.forEach(m => { const o = document.createElement('option'); o.value = m; o.textContent = m; sel.appendChild(o); });
  }
  sel.value = (cur && MUSCLES.includes(cur)) ? cur : (w.muscles[0] || 'Chest');
  fillSuggestions();
}

function renderWorkout() {
  const w = todayRec().workout;

  // Muscle chips + Rest day chip
  const chips = $('#muscles');
  chips.innerHTML = '';
  MUSCLES.forEach(m => {
    const c = el('button', 'chip' + (w.muscles.includes(m) ? ' on' : ''), m);
    c.addEventListener('click', () => toggleMuscle(m));
    chips.appendChild(c);
  });
  const rest = el('button', 'chip restc' + (w.rest ? ' on' : ''), 'Rest day');
  rest.addEventListener('click', toggleRest);
  chips.appendChild(rest);

  note(w.rest
    ? 'Rest day. Recover well. Sunday is always free, plus one more rest day a week.'
    : w.muscles.length
      ? WEEKDAYS[todayIdx()] + ' plan: ' + w.muscles.join(' + ') + '. Change the muscles above if you train something else today.'
      : 'Pick the muscles you are training today.');

  // Exercises grouped by muscle
  const list = $('#exList');
  list.innerHTML = '';
  const groups = w.muscles.slice();
  w.exercises.forEach(e => { if (!groups.includes(e.muscle)) groups.push(e.muscle); });
  groups.forEach(m => {
    list.appendChild(el('p', 'lab mg', m.toUpperCase()));
    const mine = w.exercises.filter(e => e.muscle === m);
    if (!mine.length) list.appendChild(el('p', 'muted', 'No exercises yet. Add one below.'));
    mine.forEach(ex => list.appendChild(exerciseCard(ex)));
  });

  fillMuscleSelect();
  paintWorkoutSummary();
}

// "3 exercises · 9 sets · 4,200 kg lifted" and the pill at the top
function paintWorkoutSummary() {
  const w = todayRec().workout;
  let sets = 0, volume = 0, exercises = 0;
  w.exercises.forEach(ex => {
    const done = ex.sets.filter(s => s.done);
    if (done.length) exercises++;
    done.forEach(s => { sets++; volume += Number(s.kg) * Number(s.reps); });
  });
  $('#wSummary').textContent = sets
    ? exercises + (exercises === 1 ? ' exercise · ' : ' exercises · ') + sets + (sets === 1 ? ' set · ' : ' sets · ') +
      Math.round(volume).toLocaleString('en-IN') + ' kg lifted'
    : '';
  $('#wPill').textContent = w.rest ? 'REST DAY'
    : sets ? 'LOGGED'
    : w.muscles.length ? w.muscles.join(' + ').toUpperCase() : 'NOT STARTED';
}

// ---------- Your week: the muscles for every weekday ----------
function rebuildTodayIfNotStarted(dayIndex) {
  const w = todayRec().workout;
  if (dayIndex !== todayIdx() || started(w)) return;
  loadPlanFor(dayIndex);
  w.rest = w.muscles.length === 0;
  save(KEY.days, days);
}

function togglePlanMuscle(day, m) {
  const list = settings.week[day];
  const i = list.indexOf(m);
  if (i === -1) list.push(m); else list.splice(i, 1);
  save(KEY.settings, settings);
  rebuildTodayIfNotStarted(WEEKDAYS.indexOf(day));
  $('#planMsg').textContent = '';
  renderWeekPlan();
  renderWorkout();
  paintNumbers();
}

function togglePlanRest(day) {
  if (settings.week[day].length === 0) {            // it is a rest day: bring back a plan
    settings.week[day] = DEFAULT_WEEK[day].length ? DEFAULT_WEEK[day].slice() : ['Chest'];
  } else {
    const otherRests = WEEKDAYS.slice(0, 6).filter(d => d !== day && settings.week[d].length === 0);
    if (otherRests.length >= 1) {
      $('#planMsg').textContent = 'Only one extra rest day a week. Sunday is always free.';
      return;
    }
    settings.week[day] = [];
  }
  $('#planMsg').textContent = '';
  save(KEY.settings, settings);
  rebuildTodayIfNotStarted(WEEKDAYS.indexOf(day));
  renderWeekPlan();
  renderWorkout();
  paintNumbers();
}

function renderWeekPlan() {
  const box = $('#weekPlan');
  box.innerHTML = '';
  WEEKDAYS.forEach((d, i) => {
    const row = el('div', 'wp' + (i === todayIdx() ? ' now' : ''));
    row.appendChild(el('span', 'wd', d.toUpperCase()));
    const chips = el('div', 'chips');
    if (i === 6) {
      chips.appendChild(el('span', 'muted', 'Rest day, always'));
    } else {
      MUSCLES.forEach(m => {
        const c = el('button', 'chip sm' + (settings.week[d].includes(m) ? ' on' : ''), m);
        c.addEventListener('click', () => togglePlanMuscle(d, m));
        chips.appendChild(c);
      });
      const r = el('button', 'chip sm restc' + (settings.week[d].length === 0 ? ' on' : ''), 'Rest');
      r.addEventListener('click', () => togglePlanRest(d));
      chips.appendChild(r);
    }
    row.appendChild(chips);
    box.appendChild(row);
  });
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
   Pick a muscle, then an exercise. You see your best weight in
   every session, and this week compared with last week.
   Everything is built from the days you saved.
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

// Exercises you have logged for one muscle, most recently used first
function loggedExercises(muscle) {
  const seen = new Map();
  Object.keys(days).sort().forEach(k => {
    (days[k].workout ? days[k].workout.exercises : []).forEach(e => {
      if (muscleOf(e) === muscle && e.sets.some(s => s.done)) seen.set(norm(e.name), e.name);
    });
  });
  return [...seen.values()].reverse().slice(0, 8);
}

// The muscle you trained most recently (the Progress screen opens on it)
function latestMuscle() {
  const keys = Object.keys(days).sort().reverse();
  for (const k of keys) {
    const ex = (days[k].workout ? days[k].workout.exercises : []).find(e => e.sets.some(s => s.done));
    if (ex) return muscleOf(ex);
  }
  return 'Chest';
}

// Sessions, sets and total kg lifted for one muscle in a week (0 = this week, 1 = last week)
function muscleWeek(muscle, offsetWeeks) {
  let sessions = 0, sets = 0, volume = 0;
  weekDates(offsetWeeks).forEach(k => {
    const rec = days[k];
    if (!rec || !rec.workout) return;
    let any = false;
    rec.workout.exercises.forEach(e => {
      if (muscleOf(e) !== muscle) return;
      e.sets.forEach(s => {
        if (s.done) { any = true; sets++; volume += Number(s.kg) * Number(s.reps); }
      });
    });
    if (any) sessions++;
  });
  return { sessions: sessions, sets: sets, volume: Math.round(volume) };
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

// Last week against this week, for the chosen muscle
function renderVs() {
  const a = muscleWeek(progressMuscle, 1);
  const b = muscleWeek(progressMuscle, 0);
  $('#vsTitle').textContent = progressMuscle.toUpperCase() + ' · LAST WEEK VS THIS WEEK';
  const box = $('#vs');
  box.innerHTML = '';
  ['', 'LAST WEEK', 'THIS WEEK', 'CHANGE'].forEach(t => box.appendChild(el('div', 'h', t)));
  [['Sessions', a.sessions, b.sessions], ['Sets', a.sets, b.sets], ['Kg lifted', a.volume, b.volume]]
    .forEach(([label, last, now]) => {
      let change = '—', cls = '';
      if (last > 0) {
        const pct = Math.round((now - last) / last * 100);
        change = pct === 0 ? 'same' : (pct > 0 ? '▲ ' : '▼ ') + Math.abs(pct) + '%';
        cls = pct > 0 ? 'up' : 'dn';
      } else if (now > 0) {
        change = 'new'; cls = 'up';
      }
      box.append(el('div', 'k', label), el('div', '', last.toLocaleString('en-IN')),
                 el('div', '', now.toLocaleString('en-IN')), el('div', cls, change));
    });
}

// This week, Monday to Sunday.
// gold = trained, dashed = rest day, × = missed, ring = today.
// Rest allowance: Sunday is always free, plus ONE more rest day a week.
function weekStatus() {
  const idx = todayIdx();
  const keys = weekDates(0);
  const firstKey = Object.keys(days).sort()[0];
  let extraRestUsed = false;
  return keys.map((k, c) => {
    if (c > idx) return 'future';
    if (k < firstKey) return 'none';                       // before you started using the app
    if (trained(days[k])) return 'trained';
    if (c === idx) return 'today';                         // today, not trained yet
    if (c === 6) return 'rest';                            // Sunday
    if (!extraRestUsed) { extraRestUsed = true; return 'rest'; }
    return 'missed';
  });
}

function renderWeek() {
  const status = weekStatus();
  const todayI = todayIdx();
  const week = $('#week');
  week.innerHTML = '';
  ['M', 'T', 'W', 'T', 'F', 'S', 'S'].forEach((letter, c) => {
    const s = status[c];
    const cls = { trained: 'y', rest: 'r', missed: 'm', future: 'f', none: 'f', today: '' }[s];
    const cell = el('div', cls + (c === todayI ? ' t' : ''));
    cell.append(document.createElement('i'), document.createTextNode(letter));
    week.appendChild(cell);
  });
  const missed = status.filter(s => s === 'missed').length;
  $('#weekNote').textContent = missed
    ? missed + (missed === 1 ? ' missed day' : ' missed days') + ' this week. Sunday plus one more rest day is allowed.'
    : 'On track. Sunday plus one more rest day a week is allowed.';
  return status.filter(s => s === 'trained').length;
}

function renderProgress() {
  // Until you tap a muscle yourself, follow the muscle you trained most recently
  if (!progressPinned || !progressMuscle) progressMuscle = latestMuscle();

  // Muscle chips
  const mbox = $('#pgMuscles');
  mbox.innerHTML = '';
  MUSCLES.forEach(m => {
    const c = el('button', 'chip' + (m === progressMuscle ? ' on' : ''), m);
    c.addEventListener('click', () => { progressMuscle = m; progressPinned = true; progressExercise = ''; renderProgress(); });
    mbox.appendChild(c);
  });

  // Exercise chips for that muscle
  const names = loggedExercises(progressMuscle);
  const chips = $('#pgChips');
  chips.innerHTML = '';
  $('#pgPill').textContent = progressMuscle.toUpperCase();

  if (!names.length) {
    $('#pgBig').innerHTML = '<em>--</em>';
    $('#pgSub').textContent = 'No ' + progressMuscle.toLowerCase() + ' sets yet. Tick your sets on the Workout tab and they appear here.';
    $('#pgChart').innerHTML = '';
  } else {
    if (!names.some(n => norm(n) === norm(progressExercise))) progressExercise = names[0];
    names.forEach(n => {
      const c = el('button', 'chip sm' + (norm(n) === norm(progressExercise) ? ' on' : ''), n);
      c.addEventListener('click', () => { progressExercise = n; renderProgress(); });
      chips.appendChild(c);
    });

    const pts = seriesFor(progressExercise).slice(-12);
    const first = pts[0].kg, latest = pts[pts.length - 1].kg, diff = latest - first;
    if (pts.length < 2) {
      $('#pgBig').innerHTML = '<em>' + latest + '</em> kg';
      $('#pgSub').textContent = progressExercise + ': log it on another day and your line will appear.';
      $('#pgChart').innerHTML = '';
    } else {
      $('#pgBig').innerHTML = '<em>' + (diff >= 0 ? '+' : '−') + Math.abs(diff) + '</em> kg';
      $('#pgSub').textContent = progressExercise + ': from ' + first + ' to ' + latest + ' kg across ' + pts.length + ' sessions.';
      $('#pgChart').innerHTML = chartSvg(pts);
    }
  }

  renderVs();
  const workoutsThisWeek = renderWeek();

  // Last 7 days at a glance
  let sleepTotal = 0, sleepDays = 0, proteinDays = 0;
  for (let i = 0; i < 7; i++) {
    const rec = days[dateKey(i)];
    if (!rec) continue;
    const mins = sleepMinutes(rec.bed, rec.wake);
    if (mins !== null) { sleepTotal += mins; sleepDays++; }
    if (rec.p >= settings.protein) proteinDays++;
  }
  $('#stSleep').textContent   = sleepDays ? hm(Math.round(sleepTotal / sleepDays)) : '--';
  $('#stProtein').textContent = proteinDays + ' / 7';
  $('#stWork').textContent    = workoutsThisWeek + ' / 6';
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
    if (trained(rec)) sub += ' · ' + workoutLabel(rec);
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

      settings = normalizeSettings(Object.assign({}, DEFAULT_SETTINGS, data.settings || {}));
      meals = Array.isArray(data.meals) && data.meals.length
        ? data.meals.filter(m => m && typeof m.id === 'number')
        : JSON.parse(JSON.stringify(DEFAULT_MEALS));
      plan = Object.assign(JSON.parse(JSON.stringify(DEFAULT_PLAN)), data.plan || {});
      days = data.days;
      [[KEY.settings, settings], [KEY.meals, meals], [KEY.plan, plan], [KEY.days, days]]
        .forEach(([k, v]) => save(k, v));
      applyTheme();
      refreshAll();
      try { localStorage.setItem('gdt:setup', '1'); } catch (e) { /* ignore */ }
      $('#setup').classList.add('hidden');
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
  initToday();
  $('#bed').value  = rec.bed;
  $('#wake').value = rec.wake;
  renderGreeting();
  renderMeals();
  renderWater();
  renderWorkout();
  renderWeekPlan();
  recompute();
  paintNumbers();
}

// If the page stays open past midnight, start the new day when you come back to it
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && dateKey() !== shownDate) refreshAll();
});

/* =====================================================
   10. WELCOME SCREEN, INSTALL AND SHARE
   ===================================================== */
function finishSetup() {
  settings.name     = $('#uName').value.trim() || 'Friend';
  settings.protein  = clampNum($('#uProtein').value, 1, 500, DEFAULT_SETTINGS.protein);
  settings.calories = clampNum($('#uCalories').value, 500, 10000, DEFAULT_SETTINGS.calories);
  settings.water    = clampNum($('#uWater').value, 1, 20, DEFAULT_SETTINGS.water);
  save(KEY.settings, settings);
  try { localStorage.setItem('gdt:setup', '1'); } catch (e) { /* ignore */ }
  $('#setup').classList.add('hidden');
  refreshAll();
}
$('#uStart').addEventListener('click', finishSetup);
$('#uRestore').addEventListener('click', () => $('#imp').click());

// "Install app" button: browsers on Android show this prompt
let installEvent = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  installEvent = e;
  $('#installBtn').classList.remove('hidden');
});
$('#installBtn').addEventListener('click', async () => {
  if (!installEvent) return;
  installEvent.prompt();
  await installEvent.userChoice;
  installEvent = null;
  $('#installBtn').classList.add('hidden');
});
window.addEventListener('appinstalled', () => {
  $('#installBtn').classList.add('hidden');
  $('#installNote').textContent = 'Installed. Open it from your home screen.';
});
if (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone) {
  $('#installNote').textContent = 'You are using the installed app.';
}

// "Share with a friend": the phone's share sheet, or copy the link
$('#shareBtn').addEventListener('click', async () => {
  const data = {
    title: 'Gym & Diet Tracker',
    text: 'A free gym and diet tracker. Your data stays on your phone.',
    url: location.href.split('#')[0]
  };
  try {
    if (navigator.share) { await navigator.share(data); return; }
  } catch (e) { return; }                         // you closed the share sheet
  try {
    await navigator.clipboard.writeText(data.url);
    $('#installNote').textContent = 'Link copied. Paste it to a friend.';
  } catch (e) {
    $('#installNote').textContent = 'Copy this link: ' + data.url;
  }
});

// Offline support: see sw.js
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

applyTheme();
if (needsSetup) $('#setup').classList.remove('hidden'); else refreshAll();
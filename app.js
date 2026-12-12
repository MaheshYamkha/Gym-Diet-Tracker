/* =====================================================
   app.js  -  makes the tracker interactive

   index.html = the skeleton, style.css = the look,
   app.js = the behaviour (this file).

   Everything you type or tick on the TODAY screen is saved
   on your phone with localStorage, one record per day.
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


/* ---------- 1. Saved data ----------
   We keep three things in localStorage (as text, using JSON):
   - settings : your name and goals
   - meals    : your list of meals (name, food, protein, calories)
   - days     : one record per date, like days['2026-12-11'] */
const KEY = { settings: 'gdt:settings', meals: 'gdt:meals', days: 'gdt:days' };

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

const DEFAULT_SETTINGS = { name: 'Mahesh', protein: 110, calories: 2200, water: 8 };
const DEFAULT_MEALS = [
  { id: 1, name: 'Breakfast', food: 'Eggs, oats',         p: 28, k: 520 },
  { id: 2, name: 'Lunch',     food: 'Rice, dal, chicken', p: 38, k: 650 },
  { id: 3, name: 'Snack',     food: 'Curd, peanuts',      p: 14, k: 320 },
  { id: 4, name: 'Dinner',    food: 'Roti, paneer',       p: 30, k: 600 }
];

let settings = Object.assign({}, DEFAULT_SETTINGS, load(KEY.settings, {}));
let meals    = load(KEY.meals, null) || JSON.parse(JSON.stringify(DEFAULT_MEALS));
let days     = load(KEY.days, {});
let editingMeals = false;


/* ---------- 2. Dates ----------
   We use the phone's LOCAL date, so your day changes at midnight in
   your own time zone (toISOString would use UTC and reset at 5:30 am in India). */
function dateKey(daysAgo = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.getFullYear() + '-' +
         String(d.getMonth() + 1).padStart(2, '0') + '-' +
         String(d.getDate()).padStart(2, '0');
}
let shownDate = dateKey();

// Today's record. Created the first time you open the app each day,
// which is why the water and meals start fresh every 24 hours.
function todayRec() {
  const k = dateKey();
  if (!days[k]) days[k] = { done: [], water: 0, bed: '', wake: '', p: 0, k: 0, hit: false };
  return days[k];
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


/* ---------- 3. Switching screens (Today / Workout / Progress / History) ---------- */
function go(button) {
  $$('.screen').forEach(screen => {
    screen.classList.toggle('on', screen.id === button.dataset.s);
  });
  $$('nav button').forEach(b => {
    b.classList.toggle('on', b === button);
  });
  $('.screen.on').scrollTop = 0;
}


/* ---------- 4. TODAY screen ---------- */

function renderGreeting() {
  const hour = new Date().getHours();
  $('#greet').textContent =
    (hour < 12 ? 'Good morning,' : hour < 17 ? 'Good afternoon,' : 'Good evening,');
  $('#nameEm').textContent = settings.name + '.';
  $('#dateLab').textContent = new Date()
    .toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })
    .toUpperCase();
}

// Sleep: hours between bedtime and wake-up (wake-up can be the next morning)
function sleepMinutes(bed, wake) {
  if (!bed || !wake) return null;
  const [bh, bm] = bed.split(':').map(Number);
  const [wh, wm] = wake.split(':').map(Number);
  let diff = (wh * 60 + wm) - (bh * 60 + bm);
  if (diff <= 0) diff += 24 * 60;
  return diff;
}

function paintSleep() {
  const rec = todayRec();
  const mins = sleepMinutes(rec.bed, rec.wake);
  $('#sleepH').textContent = mins === null ? '--' : Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm';
  $('#sleepB').style.width = mins === null ? '0%' : Math.min(100, mins / 480 * 100) + '%';
}

// Update every number and gauge on screen from today's record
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
}

// A number box in the meal editor. When you type, we save and update the totals.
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

// Draw the whole Today screen from the saved data
function refreshAll() {
  shownDate = dateKey();
  const rec = todayRec();
  $('#bed').value  = rec.bed;
  $('#wake').value = rec.wake;
  renderGreeting();
  renderMeals();
  renderWater();
  recompute();
  paintNumbers();
}

// If the page stays open past midnight, start the new day when you come back to it
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && dateKey() !== shownDate) refreshAll();
});


/* ---------- 5. Workout screen (not saved yet) ---------- */

// Tap a set to mark it done
$$('.set').forEach(set => {
  set.addEventListener('click', () => set.classList.toggle('done'));
});

// Push / Pull / Legs tabs: highlight the tapped one
$$('.tabs button').forEach(tab => {
  tab.addEventListener('click', () => {
    $$('.tabs button').forEach(t => t.classList.toggle('on', t === tab));
  });
});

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


/* ---------- 6. Theme switcher ----------
   Each theme is a block of colours in style.css that starts with
   .app[data-skin="name"]. Changing data-skin changes every colour. */
$$('.skins button').forEach(button => {
  button.addEventListener('click', () => {
    $('.app').dataset.skin = button.dataset.k;
    $$('.skins button').forEach(b => b.classList.toggle('on', b === button));
    // LESSON 2: remember the chosen theme with localStorage too.
  });
});


/* ---------- 7. History screen: streaks, calendar, recent days ----------
   This now reads your REAL saved days. */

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

  // Recent days list (last 7)
  const box = $('#recent');
  box.innerHTML = '';
  for (let i = 0; i < 7; i++) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    const row = el('div', 'recent' + (list[i] ? ' hit' : ''));
    const name = i === 0 ? 'Today' : i === 1 ? 'Yesterday'
      : date.toLocaleString('en-IN', { weekday: 'long' });
    const left = el('div');
    left.append(el('b', '', name),
      el('small', '', date.toLocaleString('en-IN', { day: 'numeric', month: 'short' })));
    row.append(left, el('span', 'tag2', list[i] ? 'GOALS HIT' : (i === 0 ? 'IN PROGRESS' : 'MISSED')));
    box.appendChild(row);
  }
}


/* ---------- Start ---------- */
refreshAll();
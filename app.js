/* =====================================================
   app.js  -  makes the tracker interactive
   The HTML (index.html) is the skeleton, the CSS (style.css)
   is the look, and this file is the behaviour.
   ===================================================== */


/* ---------- Small helpers ----------
   $('.card')  finds ONE element, $$('.card') finds ALL of them. */
const $  = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];


/* ---------- Your daily goals ----------
   TRY CHANGING: set your own protein, calories and water goals. */
const GOAL = { protein: 110, calories: 2200, water: 8 };


/* ---------- 1. Switching screens (Today / Workout / Progress) ----------
   The bottom menu buttons in index.html call go(this). */
function go(button) {
  // Show only the screen whose id matches the button's data-s value
  $$('.screen').forEach(screen => {
    screen.classList.toggle('on', screen.id === button.dataset.s);
  });
  // Highlight the tapped menu button
  $$('nav button').forEach(b => {
    b.classList.toggle('on', b === button);
  });
  // Start the new screen from the top
  $('.screen.on').scrollTop = 0;
}


/* ---------- 2. Today screen: meals, water and the gauges ---------- */

// Add up protein and calories from every meal marked "done",
// then fill the thin gold gauges.
function update() {
  let protein = 0;
  let calories = 0;

  $$('.meal.done').forEach(meal => {
    protein  += Number(meal.dataset.p);   // data-p="28" in index.html
    calories += Number(meal.dataset.k);   // data-k="420" in index.html
  });

  const glasses = $$('#tk .on').length;   // water bars that are filled

  // Numbers on screen
  $('#pv').textContent = protein;
  $('#kv').textContent = calories.toLocaleString('en-IN');
  $('#wv').textContent = glasses;

  // Gauge widths, never more than 100%
  $('#pb').style.width = Math.min(100, protein  / GOAL.protein  * 100) + '%';
  $('#kb').style.width = Math.min(100, calories / GOAL.calories * 100) + '%';
  $('#wb').style.width = Math.min(100, glasses  / GOAL.water    * 100) + '%';
}

// Tapping a meal ticks or unticks it, then recalculates
$$('.meal').forEach(meal => {
  meal.addEventListener('click', () => {
    meal.classList.toggle('done');
    update();
  });
});

// Build the 8 water bars (the first 3 start filled)
const today = new Date().toISOString().slice(0, 10);
const saved=Number(localStorage.getItem('water'));
for (let i = 0; i < GOAL.water; i++) {
  const bar = document.createElement('button');
  bar.setAttribute('aria-label', 'Glass ' + (i + 1));
  if (i < saved) bar.className = 'on';

  bar.addEventListener('click', () => {
    bar.classList.toggle('on');
localStorage.setItem('water', document.querySelectorAll('#tk .on').length);
    update();
    // LESSON 1 (your first coding task): save the water count here
    // with localStorage so it survives closing the page.
  });

  $('#tk').appendChild(bar);
}

// Run once after load; the short delay lets the gauges animate in
setTimeout(update, 250);


/* ---------- 3. Workout screen ---------- */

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


/* ---------- 4. Theme switcher ----------
   Each theme is a block of colours in style.css that starts with
   .app[data-skin="name"]. Changing data-skin changes every colour. */
$$('.skins button').forEach(button => {
  button.addEventListener('click', () => {
    $('.app').dataset.skin = button.dataset.k;
    $$('.skins button').forEach(b => b.classList.toggle('on', b === button));
    // LESSON 2: remember the chosen theme with localStorage too.
  });
});


/* ---------- 5. History screen: streaks, calendar, recent days ----------
   Right now this uses SAMPLE data so you can see how it looks.
   LESSON 3: replace SAMPLE_HISTORY with days you saved in localStorage. */

// Each entry is one day: true means you hit your goals that day.
// Index 0 is today, index 1 is yesterday, and so on going back.
const SAMPLE_HISTORY = [
  true, true, true, true, true, true,          // last 6 days: a 6-day streak
  false, true, true, false, true, true, true,  // the week before
  true, false, true, true, true, true, false,
  true, true, true, true, false, true, true, true, true
];

// How many days in a row you hit your goals.
// If today is not done yet, we start from yesterday, because today
// is still in progress and should not break your streak (Loop does this too).
function currentStreak(days) {
  let count = 0;
  const start = days[0] ? 0 : 1;      // skip today if it is not done yet
  for (let i = start; i < days.length; i++) {
    if (!days[i]) break;              // stop at the first missed day
    count++;
  }
  return count;
}

// The longest run of hit days anywhere in the history
function bestStreak(days) {
  let best = 0, run = 0;
  for (const hit of days) {
    run = hit ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

// Habit strength: every day nudges a score up or down, so one missed day
// hurts a little but does not wipe out weeks of work (the idea behind Loop).
// We read the history from oldest to newest.
function habitStrength(days) {
  let score = 0;
  [...days].reverse().forEach(hit => {
    score = hit ? score + (1 - score) * 0.08 : score * 0.92;
  });
  return Math.round(score * 100);
}

function renderHistory(days) {
  // Streak numbers
  $('#curStreak').textContent  = currentStreak(days);
  $('#bestStreak').textContent = bestStreak(days);
  $('#strength').textContent   = habitStrength(days) + '%';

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
    const h = document.createElement('div');
    h.className = 'dow'; h.textContent = d;
    cal.appendChild(h);
  });
  for (let i = 0; i < firstDay; i++) cal.appendChild(document.createElement('div'));

  for (let d = 1; d <= daysInMonth; d++) {
    const cell = document.createElement('div');
    cell.className = 'day';
    cell.textContent = d;
    cell.title = d + ' ' + now.toLocaleString('en-IN', { month: 'long' });
    const daysAgo = now.getDate() - d;        // 0 = today
    if (daysAgo < 0) cell.classList.add('future');
    else if (days[daysAgo]) cell.classList.add('hit');
    if (daysAgo === 0) cell.classList.add('today');
    cal.appendChild(cell);
  }

  // Recent days list (last 7)
  const list = $('#recent');
  list.innerHTML = '';
  for (let i = 0; i < 7; i++) {
    const date = new Date(); date.setDate(date.getDate() - i);
    const row = document.createElement('div');
    row.className = 'recent' + (days[i] ? ' hit' : '');
    const name = i === 0 ? 'Today' : i === 1 ? 'Yesterday'
      : date.toLocaleString('en-IN', { weekday: 'long' });
    row.innerHTML = '<div><b>' + name + '</b><small>' +
      date.toLocaleString('en-IN', { day: 'numeric', month: 'short' }) +
      '</small></div><span class="tag2">' + (days[i] ? 'GOALS HIT' : 'MISSED') + '</span>';
    list.appendChild(row);
  }
}

renderHistory(SAMPLE_HISTORY);
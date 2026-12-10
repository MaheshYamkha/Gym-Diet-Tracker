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
for (let i = 0; i < GOAL.water; i++) {
  const bar = document.createElement('button');
  bar.setAttribute('aria-label', 'Glass ' + (i + 1));
  if (i < 3) bar.className = 'on';

  bar.addEventListener('click', () => {
    bar.classList.toggle('on');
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

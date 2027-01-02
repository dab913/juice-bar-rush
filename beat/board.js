'use strict';

const $ = id => document.getElementById(id);
const letters = 'RYBWOKGDM';
const symbol = f => `symbol ${letters.indexOf(f) + 1}`;
const instruction = 'Tap a crate to send its pieces around the belt.';
let challenge, round, loop, paint;
let lastFrame, pace, fraction;
let played; // milliseconds on screen: a phone call mid-puzzle doesn't count, the same as in the app

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function fruit(f) {
  const img = element('img', 'fruit');
  img.alt = '';
  img.draggable = false;
  img.src = 'art/' + f + '.webp';
  return img;
}

const view = painter($('paint'));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const words = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// The picture is one canvas, so what's on it is also said in words, on the real buttons and lists over it.
function crateLabel(code, S, front, lid = 0) {
  if (!code) return 'Empty crate lane';
  if (code.includes('?') && !front) return 'Mystery';
  const now = rules.holds(code, S), next = code.includes('/') && code.split('/').find(side => side !== now), ice = rules.frozen(S, code);
  return [...Array.from(now, symbol), ice && `Frozen for ${words(ice, 'more crate', 'more crates')}`,
    code.includes('!') && !rules.unlocked(challenge.level, S) && 'Locked',
    front && lid > 0 && `Funnel shut until ${words(lid, 'more glass fills', 'more glasses fill')}`,
    rules.tieOf(code) && `Sticky, pair ${rules.tieOf(code) === '&' ? 'A' : 'B'}`,
    next && `Flips to ${symbol(next)} when another crate opens`].filter(Boolean).join(', ');
}

function glassLabel(code, S, g, front) {
  const L = challenge.level, need = front ? S.need[g] : rules.needs(code), sleep = front ? S.sleep[g] : rules.sleepLeft(code, L, S), rush = front ? S.rush[g] : rules.rushOf(code);
  const any = code.includes('#') && Object.keys(need).length > 1;
  if (front && S.rest[g]) return 'Served';
  if (front && rules.waits(L, S, g)) return 'Full, waiting to clink';
  return [code.includes('+') && 'Big jug',
    any ? 'Any one kind' : !front && code.includes('?') ? 'Covered glass' : Object.keys(need).map(f => `${need[f]} more of ${symbol(f)}`).join(', '),
    sleep && `Asleep until ${words(sleep, 'more glass fills', 'more glasses fill')}`, rush >= 0 && `Rush, ${words(rush, 'crate', 'crates')} left`,
    code.includes('*') && 'Holds the key', code.includes('^') && 'Cheers pair'].filter(Boolean).join(', ');
}

function place() { // the buttons go over the crates and funnels they open
  const at = view.size(), width = $('board').clientWidth / challenge.level.crates.length;
  $('spaces').style.top = at.middle + 'px';
  const counter = $('board').offsetTop + at.middle, wide = Math.max(innerWidth > 500 ? 500 : innerWidth, ($('challenge').offsetHeight - counter + 40) * 1152 / 1480, counter * 1.152); // the scene's counter top goes behind the belt, as in the game
  Object.assign($('place').style, { width: wide + 2 + 'px', top: counter - wide * 1000 / 1152 + 'px' });
  at.crates.forEach(({ x, top, bottom }, c) => Object.assign($('crates').children[c].style, { left: x + 'px', top: top + 'px', height: bottom - top + 'px', width: Math.min(width, 88 * at.scale) + 'px' }));
  awning($('awning'));
}

function board() {
  const L = challenge.level, S = round.state;
  view.begin(L, S);
  $('crates').replaceChildren(...L.crates.map((_, c) => {
    const button = element('button', 'crate');
    button.type = 'button';
    button.addEventListener('click', () => openCrate(c));
    return button;
  }));
  $('glasses').replaceChildren(...L.cups.map(() => { const p = element('p'); p.setAttribute('role', 'img'); return p; }));
  return () => {
    L.crates.forEach((col, c) => {
      const button = $('crates').children[c], behind = col.length - S.ci[c] - 1;
      button.disabled = S.ci[c] >= col.length;
      button.setAttribute('aria-disabled', String(!rules.canTap(L, S, c)));
      const label = crateLabel(col[S.ci[c]], S, true, rules.shutFor(L, S, c)) + (behind > 0 ? `. Behind it: ${col.slice(S.ci[c] + 1).map(code => crateLabel(code, S, false)).join('; ')}` : '');
      if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
    });
    L.cups.forEach((col, g) => {
      const label = S.gi[g] >= col.length ? 'All served' : col.slice(S.gi[g]).map((code, i) => glassLabel(code, S, g, i === 0)).join('. Then: ');
      const p = $('glasses').children[g];
      if (p.getAttribute('aria-label') !== label) p.setAttribute('aria-label', label);
    });
    $('spaces').textContent = `${words(rules.room(S), 'space', 'spaces')} free`;
    $('left').textContent = `${words(L.cups.reduce((n, col, g) => n + col.length - S.gi[g], 0), 'glass', 'glasses')} left`;
    $('clock').textContent = clock(round.elapsed(played));
  };
}

function advance(now) {
  const elapsed = Math.min(60, Math.max(0, now - lastFrame));
  lastFrame = Math.max(lastFrame, now);
  played += elapsed;
  const L = challenge.level, S = round.state;
  const allOpened = L.crates.every((col, c) => S.ci[c] === col.length);
  pace = beltPace(pace, elapsed, rules.settled(S), allOpened);
  fraction += elapsed / pace;
  while (fraction >= 1) {
    fraction -= 1;
    view.shift();
    if (round.result || round.lost) S.belt.unshift(S.belt.pop()); // over, but the belt turns until the last glass has flown off
    else round.step(played, view.on);
    paint();
  }
  view.paint(now / 1000, fraction, calm.matches);
  if ((round.result || round.lost) && !view.busy) {
    finish();
    return;
  }
  loop = requestAnimationFrame(advance);
}

function openCrate(c) {
  const L = challenge.level, S = round.state, code = L.crates[c][S.ci[c]], pair = code && rules.partner(L, S, c);
  if (round.open(c, played)) {
    $('tip').textContent = instruction;
    view.opened([...new Set([c, pair])]);
    paint();
    return;
  }
  if (!code || round.result || round.lost) return;
  view.refuse(c);
  $('tip').textContent = rules.shutFor(L, S, c) ? `Fill ${words(rules.shutFor(L, S, c), 'more glass', 'more glasses')} to open this funnel.`
    : rules.isLocked(L, S, c) ? 'Fill the glass with the key to unlock this crate.'
    : rules.frozen(S, code) ? 'Open other crates to thaw this one.'
    : pair < 0 ? 'Bring the crate it’s stuck to up to the front first.'
    : S.rush.includes(0) ? 'The rush glass needs what’s already on the belt.'
    : pair !== c ? 'Sticky crates need 12 free belt spaces.'
    : 'A crate needs 6 free belt spaces.';
}

function stars(node, count) {
  node.textContent = '★'.repeat(count) + '☆'.repeat(3 - count);
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', `${count} of 3 stars`);
}

function finish() {
  stopLoop();
  $('playing').hidden = true;
  $('finish').hidden = false;
  const result = round.result;
  $('scores').hidden = !result;
  $('loss').hidden = !!result;
  $('splash').hidden = !result || compare(result, challenge) < 0;
  $('cheer').replaceChildren(...(result ? Array.from(letters, fruit) : []));
  if (result) {
    $('splash').src = 'art/splash.webp';
    $('retry').before($('links'));
    $('verdict').textContent = ['Your friend wins this one', 'It’s a tie!', 'You beat them!'][1 + compare(result, challenge)];
    stars($('your-stars'), result.stars);
    stars($('friend-stars'), challenge.stars);
    $('your-time').textContent = clock(result.seconds);
    $('friend-time').textContent = clock(challenge.seconds);
  } else {
    const rush = round.state.rush.includes(0);
    $('verdict').textContent = rush ? 'Rush glass missed' : 'Belt’s jammed';
    $('loss').textContent = rush ? 'Fill the rush glass before you run out of crates to open.' : 'No glass wants what’s on the belt and no more crates can open.';
  }
  $('verdict').focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function stopLoop() {
  cancelAnimationFrame(loop);
  loop = null;
}

function startRound() {
  stopLoop();
  pace = idleTickMs;
  fraction = played = 0;
  round = attempt(rules, challenge.level);
  paint = board();
  $('tip').textContent = instruction;
  $('finish').hidden = true;
  $('challenge').append($('links'));
  $('playing').hidden = false;
  paint();
  place();
  lastFrame = performance.now();
  loop = requestAnimationFrame(advance);
}

function loadLink() {
  stopLoop();
  challenge = readChallenge(location.hash, campaign, specials);
  $('challenge').hidden = !challenge;
  $('fallback').hidden = !!challenge;
  if (!challenge) return;
  $('puzzle').textContent = challenge.title;
  $('place').src = `art/places/${placeIndex(challenge, campaign.length, placeSize, placeCount)}.webp`;
  $('target').textContent = `Your friend: ${clock(challenge.seconds)} · `;
  const marks = element('span', 'star');
  stars(marks, challenge.stars);
  $('target').append(marks);
  $('play').href = 'juicebarrush://beat' + challenge.hash;
  startRound();
}

$('restart').addEventListener('click', startRound);
$('retry').addEventListener('click', () => {
  startRound();
  $('crates').querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
});
window.addEventListener('hashchange', loadLink);
window.addEventListener('resize', () => { if (loop != null) place(); });
loadLink();

'use strict';

const $ = id => document.getElementById(id);
const letters = 'RYBWOKGDM';
const colors = ['#ff927e', '#ffe56e', '#9da8fa', '#fff2dd', '#ffaf65', '#c4e56c', '#cf9bf3', '#ff9ed2', '#a2e3a7'];
const juice = f => colors[letters.indexOf(f)] || '#d5f0ff';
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

const badge = (text, variant = '') => element('span', `badge ${variant}`, text);

function beltPoint(i) {
  if (i <= 9) return [14 + 8 * i, 29];
  if (i >= 12 && i <= 21) return [86 - 8 * (i - 12), 71];
  const right = i < 12, angle = ((i - (right ? 9 : 21)) / 3) * Math.PI;
  return [right ? 86 + 7 * Math.sin(angle) : 14 - 7 * Math.sin(angle), 50 + (right ? -21 : 21) * Math.cos(angle)];
}

const slots = Array.from({ length: rules.N }, (_, i) => {
  const cell = element('span', 'slot');
  cell.setAttribute('aria-hidden', 'true');
  const [x, y] = beltPoint(i);
  cell.style.setProperty('--x', x + '%');
  cell.style.setProperty('--y', y + '%');
  $('belt').append(cell);
  return cell;
});

function lane(container, x) {
  const node = element('div', 'lane');
  node.style.setProperty('--x', x + '%');
  container.append(node);
  return node;
}

function crate(node, code, S, front) {
  const kind = [];
  const contents = element('span', 'contents');
  const labels = [];
  node.replaceChildren(contents);
  if (!code) {
    node.dataset.kind = '';
    node.disabled = true;
    node.setAttribute('aria-label', 'Empty crate lane');
    contents.textContent = '–';
    return;
  }
  if (front) node.disabled = false;
  if (code.includes('?') && !front) {
    contents.textContent = '?';
    kind.push('mystery');
    labels.push('Mystery');
  } else {
    const shown = rules.holds(code, S);
    const pieces = shown.length === 2
      ? shown[0].repeat(rules.CUP / 2) + shown[1].repeat(rules.CUP / 2)
      : shown.repeat(rules.CUP / shown.length);
    contents.append(...Array.from(pieces, fruit));
    labels.push(...Array.from(shown, symbol));
  }
  const ice = rules.frozen(S, code), tie = rules.tieOf(code);
  if (ice) {
    kind.push('frozen');
    node.append(badge(`❄ ${ice}`, 'ice'));
    labels.push(`Frozen for ${ice} more crates`);
  }
  if (code.includes('!') && !rules.unlocked(challenge.level, S)) {
    kind.push('locked');
    node.append(badge(front ? '🔒 Locked' : '🔒'));
    labels.push('Locked');
  }
  if (tie) {
    const mark = tie === '&' ? 'A' : 'B';
    const bow = badge(front ? `Tied ${mark}` : mark);
    bow.dataset.tie = tie;
    node.append(bow);
    labels.push(`Tied ${mark}`);
  }
  if (code.includes('/')) {
    const current = rules.holds(code, S);
    const next = code.split('/').find(side => side !== current);
    if (next) {
      const flip = badge('', 'flip');
      flip.append(element('span', '', front ? '↻ Flip' : '↻'), fruit(next));
      node.append(flip);
      labels.push(`Flips to ${symbol(next)} when another crate opens`);
    }
  }
  node.dataset.kind = kind.join(' ');
  node.setAttribute('aria-label', labels.join(', '));
}

function glass(code, S, g, front) {
  const L = challenge.level, node = element('div', front ? 'glass' : 'glass mini');
  const need = front ? S.need[g] : null;
  const any = code.includes('#') && (!front || Object.keys(need).length > 1);
  const covered = !front && code.includes('?');
  const kinds = [], labels = [];
  const shown = covered || any ? '' : code.includes('#') ? Object.keys(need).join('') : rules.fruits(code);
  const sleep = front ? S.sleep[g] : rules.sleepLeft(code, L, S);
  const rush = front ? S.rush[g] : rules.rushOf(code);
  const jug = code.includes('+');
  const capacity = jug ? 2 * rules.CUP : rules.CUP;
  node.style.setProperty('--juice', juice(shown[0]));
  if (front) {
    const pool = element('span', 'pool');
    const initial = rules.needs(code);
    for (const f of shown) {
      const served = initial[f] - need[f];
      if (!served) continue;
      const layer = element('span', 'juice-layer');
      layer.style.setProperty('--juice', juice(f));
      layer.style.height = (served / capacity) * 100 + '%';
      pool.append(layer);
    }
    node.append(pool);
  }
  if (jug) {
    kinds.push('jug');
    labels.push('Big jug');
  }
  if (any) {
    kinds.push('any');
    labels.push('Any one kind');
    node.append(badge('Any'));
  } else if (covered) {
    kinds.push('covered');
    labels.push('Covered glass');
    node.append(badge('?'));
  } else if (front && (S.rest[g] || rules.waits(L, S, g))) {
    labels.push(S.rest[g] ? 'Served' : 'Full, waiting to clink');
    node.append(badge(S.rest[g] ? '✓ Served' : '✓ Waiting'));
  } else {
    const label = element('div', 'need');
    for (const f of shown) {
      const part = element('span');
      part.append(fruit(f));
      if (front) {
        part.append(need[f] ? String(need[f]) : '✓');
        labels.push(`${need[f]} more of ${symbol(f)}`);
      } else {
        labels.push(symbol(f));
      }
      label.append(part);
    }
    node.append(label);
  }
  if (sleep) {
    kinds.push('sleep');
    labels.push(`Asleep until ${sleep} more ${sleep === 1 ? 'glass fills' : 'glasses fill'}`);
    node.append(badge(`Zz ${sleep}`));
  }
  if (rush >= 0) {
    labels.push(`Rush, ${rush} ${rush === 1 ? 'crate' : 'crates'} left`);
    node.append(badge(front ? `${rush} ${rush === 1 ? 'crate' : 'crates'}` : String(rush), 'hot'));
  }
  if (code.includes('*')) {
    labels.push('Holds the key');
    node.append(badge('🔑'));
  }
  if (code.includes('^')) {
    labels.push('Cheers pair');
    node.append(badge(front ? 'Cheers' : '🥂'));
  }
  node.dataset.kind = kinds.join(' ');
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', labels.join(', '));
  return node;
}

function board() {
  const L = challenge.level, S = round.state;
  $('glasses').replaceChildren();
  $('crates').replaceChildren();
  $('funnels').replaceChildren();
  $('crates').style.setProperty('--rows', Math.max(...L.crates.map(col => col.length)) - 1);
  const glasses = rules.BOT[L.cups.length].map(i => lane($('glasses'), beltPoint(i)[0]));
  const crates = rules.TOP[L.crates.length].map((i, c) => {
    const x = beltPoint(i)[0], holder = lane($('crates'), x);
    const funnel = element('img', 'funnel');
    funnel.alt = '';
    funnel.src = 'art/funnel.svg';
    funnel.style.setProperty('--x', x + '%');
    $('funnels').append(funnel);
    const button = element('button', 'crate');
    button.type = 'button';
    button.addEventListener('click', () => openCrate(c));
    const queue = element('div', 'crate-queue');
    holder.append(queue, button);
    return { button, queue };
  });
  let glassState, crateState;
  return () => {
    for (let i = 0; i < slots.length; i++) {
      if (slots[i].dataset.fruit !== String(S.belt[i])) {
        slots[i].dataset.fruit = S.belt[i];
        slots[i].replaceChildren(...(S.belt[i] ? [fruit(S.belt[i])] : []));
      }
    }
    const gKey = JSON.stringify([S.gi, S.need, S.sleep, S.rest.map(Boolean), S.rush]);
    if (gKey !== glassState) {
      glassState = gKey;
      L.cups.forEach((col, g) => {
        const index = S.gi[g];
        glasses[g].replaceChildren();
        if (index >= col.length) return;
        const upcoming = element('div', 'queue');
        upcoming.append(...col.slice(index + 1, index + 3).map(code => glass(code, S, g, false)));
        const extra = col.length - index - 3;
        if (extra > 0) {
          const more = element('span', 'more', `+${extra}`);
          more.title = `${extra} more glasses`;
          upcoming.append(more);
        }
        glasses[g].append(glass(col[index], S, g, true), upcoming);
      });
    }
    const available = L.crates.map((_, c) => rules.canTap(L, S, c));
    const cKey = JSON.stringify([S.ci, S.gi, available]);
    if (cKey !== crateState) {
      crateState = cKey;
      L.crates.forEach((col, c) => {
        const { button, queue } = crates[c], remaining = col.slice(S.ci[c]);
        crate(button, remaining[0], S, true);
        button.setAttribute('aria-disabled', String(!available[c]));
        queue.replaceChildren(...remaining.slice(1).map(code => {
          const node = element('div', 'crate preview');
          crate(node, code, S, false);
          node.setAttribute('role', 'img');
          return node;
        }));
      });
    }
    const empty = rules.room(S);
    $('spaces').textContent = `${empty} spaces free`;
    $('clock').textContent = clock(round.elapsed(played));
  };
}

function beltEvent(event, column, value) {
  if (event === 'drop') {
    slots[value].animate([{ transform: 'translate(-50%, -105%)' }, { transform: 'translate(-50%, -50%)' }], 105);
  } else if (event === 'fall' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const piece = fruit(value);
    piece.classList.add('falling');
    piece.style.left = beltPoint(rules.BOT[challenge.level.cups.length][column])[0] + '%';
    $('glasses').append(piece);
    piece.addEventListener('animationend', () => piece.remove(), { once: true });
  }
}

function advance(now) {
  const elapsed = Math.min(60, Math.max(0, now - lastFrame));
  lastFrame = Math.max(lastFrame, now);
  played += elapsed;
  const L = challenge.level, S = round.state;
  const allOpened = L.crates.every((col, c) => S.ci[c] === col.length);
  pace = beltPace(pace, elapsed, rules.settled(S), allOpened);
  fraction += elapsed / pace;
  if (fraction >= 1) {
    while (fraction >= 1) {
      fraction -= 1;
      round.step(played, beltEvent);
    }
    if (round.result || round.lost) {
      finish();
      return;
    }
    paint();
  }
  loop = requestAnimationFrame(advance);
}

function openCrate(c) {
  const L = challenge.level, S = round.state, code = L.crates[c][S.ci[c]];
  const now = performance.now();
  if (round.open(c, played)) {
    $('tip').textContent = instruction;
    paint();
    if (loop == null) {
      lastFrame = now;
      loop = requestAnimationFrame(advance);
    }
    return;
  }
  if (!code) return;
  const message = rules.isLocked(L, S, c) ? 'Fill the glass with the key to unlock this crate.'
    : rules.frozen(S, code) ? 'Open other crates to thaw this one.'
    : rules.partner(L, S, c) < 0 ? 'Bring the matching tied crate to the front first.'
    : S.rush.includes(0) ? 'The rush glass needs what’s already on the belt.'
    : rules.partner(L, S, c) !== c ? 'Tied crates need 12 free belt spaces.'
    : 'A crate needs 6 free belt spaces.';
  $('tip').textContent = message;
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
  $('finish-level').textContent = challenge.title;
  const result = round.result;
  $('scores').hidden = !result;
  $('loss').hidden = !!result;
  $('splash').hidden = !result || compare(result, challenge) < 0;
  $('cheer').replaceChildren(...(result ? Array.from(letters, fruit) : []));
  if (result) {
    $('splash').src = 'art/splash.svg';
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
loadLink();

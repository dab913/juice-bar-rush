const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, statSync } = require('node:fs');
const { join } = require('node:path');
const { gameData } = require('./build');
const { readChallenge, clock, compare, placeIndex, idleTickMs, beltPace, attempt } = require('./challenge');

const read = file => readFileSync(join(__dirname, file), 'utf8');
const { rules, campaign, specials, placeSize, placeCount } = new Function(read('game-data.js') + 'return { rules, campaign, specials, placeSize, placeCount };')();
const solve = new Function(read('../../../src/engine.js') + 'return solve;')();
const challenge = hash => readChallenge(hash, campaign, specials);

test('checked-in challenges use the current game engine and puzzle data', () => {
  assert.ok(read('game-data.js') === gameData(), 'Run node store/site/beat/build.js');
  assert.doesNotMatch(read('index.html') + read('board.js'), /\b(?:mila|bramble|zest|indigo|coco|clem|kiki|gigi|pip|strawberry|lemon|blueberry|coconut|orange|kiwi|grapes?|dragon ?fruit|watermelon)\b/i);
});

test('existing ordinary and daily links address the exact challenge', () => {
  assert.deepEqual(challenge('#5-60-3'), { level: campaign[4], title: 'Level 5', seconds: 60, stars: 3, hash: '#5-60-3' });
  assert.deepEqual(challenge('#d1-45-2'), { level: specials[0], title: 'Daily special', seconds: 45, stars: 2, hash: '#d1-45-2' });
  assert.equal(challenge('#2200-35999-3').level, campaign.at(-1));
  assert.equal(challenge('#d366-1-1').level, specials.at(-1));
});

test('empty and invalid links have no challenge', () => {
  for (const hash of ['', '#', '#0-60-3', '#2201-60-3', '#d367-60-3', '#5-0-3', '#5-36000-3', '#5-60-4', '#5-60-3x']) {
    assert.equal(challenge(hash), null, hash);
  }
});

test('campaign and daily links select the game’s painted places', () => {
  const place = id => placeIndex(challenge(`#${id}-60-3`), campaign.length, placeSize, placeCount);
  assert.deepEqual([1, 10, 11, 1001, 2200, 'd1', 'd220', 'd221', 'd366'].map(place), [0, 0, 1, 100, 219, 0, 219, 0, 145]);
  for (let i = 0; i < placeCount; i++) assert.ok(statSync(join(__dirname, 'art/places', i + '.webp')).size > 0);
});

for (const id of ['5', '13', '21', '31', '51', '101', '501', '601', '701', '801', '901', '1001', 'd1']) {
  test(`plays and wins challenge ${id} with the real rules`, () => {
    const { level } = challenge(`#${id}-60-3`);
    const game = attempt(rules, level);
    const moves = solve(level, game.state);
    let now = 10000;
    game.step(now);
    assert.equal(game.elapsed(now), 0);
    assert.equal(game.open(-1, now), false);
    assert.ok(moves.length);
    for (const c of moves) {
      assert.ok(game.open(c, now));
      for (let i = 0; !rules.settled(game.state) && i < 1000; i++) game.step(now += 75);
      assert.ok(rules.settled(game.state));
    }
    assert.equal(game.lost, false);
    assert.deepEqual(game.result, { stars: 3, seconds: Math.round((now - 10000) / 1000) });
    assert.equal(game.open(moves[0], now), false);
  });
}

test('a frozen crate rejects a tap and does not start the clock', () => {
  const { level } = challenge('#51-60-3');
  const game = attempt(rules, level);
  assert.equal(game.open(1, 1000), false);
  game.step(11000);
  assert.equal(game.elapsed(11000), 0);
  assert.equal(game.state.ci[1], 0);
});

test('a missed rush ends the attempt without a score', () => {
  const level = { crates: [['R'], ['Y'], ['B']], cups: [['B1'], ['Y', 'R']] };
  const game = attempt(rules, level);
  assert.ok(game.open(0, 0));
  for (let i = 1; i <= 40; i++) game.step(i * 75);
  assert.equal(game.lost, true);
  assert.equal(game.result, null);
  assert.equal(game.open(2, 3000), false);
});

test('more stars beat less; the faster time breaks ties', () => {
  const friend = { seconds: 60, stars: 2 };
  assert.equal(compare({ seconds: 61, stars: 3 }, friend), 1);
  assert.equal(compare({ seconds: 59, stars: 1 }, friend), -1);
  assert.equal(compare({ seconds: 59, stars: 2 }, friend), 1);
  assert.equal(compare({ seconds: 61, stars: 2 }, friend), -1);
  assert.equal(compare(friend, friend), 0);
  assert.equal(clock(60), '1:00');
  assert.equal(clock(5), '0:05');
});

test('belt eases between the native idle, busy, and last-crate speeds', () => {
  assert.equal(idleTickMs, 214);
  assert.equal(beltPace(214, 30, false, false), 160.5);
  assert.equal(beltPace(214, 60, false, false), 107);
  assert.equal(beltPace(107, 60, false, true), 70);
  assert.equal(beltPace(70, 50, true, true), 98.8);
  assert.equal(beltPace(107, 250, true, false), 214);
});

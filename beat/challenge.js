'use strict';

function readChallenge(hash, campaign, specials) {
  const match = /^#(d?)(\d{1,4})-(\d{1,5})-([1-3])$/.exec(hash);
  if (!match) return null;
  const [, daily, n, time, score] = match;
  const level = (daily ? specials : campaign)[+n - 1];
  const seconds = +time;
  if (!level || seconds < 1 || seconds > 35999) return null;
  return { level, title: daily ? 'Daily special' : `Level ${+n}`, seconds, stars: +score, hash };
}

const clock = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const compare = (you, friend) => Math.sign(you.stars - friend.stars || friend.seconds - you.seconds);
const placeIndex = (challenge, campaignLength, size, count) => {
  const daily = challenge.hash.startsWith('#d');
  const number = Number(challenge.hash.slice(daily ? 2 : 1).split('-')[0]) - 1;
  return daily ? (campaignLength + number) % count : Math.floor(number / size);
};
const idleTickMs = 214;

function beltPace(pace, elapsed, settled, allOpened) {
  const goal = settled ? idleTickMs : allOpened ? 70 : 107;
  return pace + (goal - pace) * Math.min(1, elapsed / (goal < pace ? 60 : 250));
}

function attempt(rules, level) {
  const state = rules.start(level);
  let began = null, result = null, lost = false;
  return {
    state,
    get result() { return result; },
    get lost() { return lost; },
    elapsed(now) { return began === null ? 0 : Math.min(35999, Math.round((now - began) / 1000)); },
    open(column, now) {
      if (lost || result || !level.crates[column] || !rules.canTap(level, state, column)) return false;
      began ??= now;
      rules.tap(level, state, column);
      return true;
    },
    step(now, on) {
      if (began === null || lost || result) return;
      if (state.belt.some(Boolean) || !rules.settled(state)) rules.tick(level, state, on);
      if (rules.won(level, state)) {
        result = { stars: 3, seconds: Math.max(1, this.elapsed(now)) };
      } else if (rules.settled(state) && !level.crates.some((_, column) => rules.canTap(level, state, column))) {
        lost = true;
      }
    },
  };
}

if (typeof module !== 'undefined') module.exports = { readChallenge, clock, compare, placeIndex, idleTickMs, beltPace, attempt };

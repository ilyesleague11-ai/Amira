const test = require('node:test');
const assert = require('node:assert/strict');
const AudioMatch = require('../match.js');

test('duplicate-title audio is available to the duplicate catalog slot', () => {
  const tracks = [
    { title: 'Wanderlust' },
    { title: 'Wanderlust (2nd file)', dup: true, baseTitle: 'Wanderlust' },
  ];
  const files = [
    'Wanderlust - The Weeknd.mp3',
    'Wanderlust - The Weeknd (1).mp3',
  ];

  const { matched, extras } = AudioMatch.matchFiles(tracks, files);
  assert.equal(matched.size, 1);
  assert.equal(matched.has(0), true);
  assert.equal(extras.length, 1);
  assert.equal(extras[0].key, AudioMatch.normKey('Wanderlust'));
});

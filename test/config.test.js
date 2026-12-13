import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, parseStationList, DEFAULT_CONFIG } from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig keeps user values over the defaults', () => {
  const config = normalizeConfig({ api_token: ' abc ', stations: 'A,B', noise_threshold: 70 });
  assert.equal(config.api_token, 'abc', 'the token is trimmed');
  assert.equal(config.stations, 'A,B');
  assert.equal(config.noise_threshold, 70);
});

test('normalizeConfig coerces numeric strings coming from a form', () => {
  const config = normalizeConfig({ noise_threshold: '58.5', poll_frequency: '600' });
  assert.equal(config.noise_threshold, 58.5);
  assert.equal(config.poll_frequency, 600);
});

test('normalizeConfig falls back to the defaults for missing or invalid numbers', () => {
  const config = normalizeConfig({ noise_threshold: '', poll_frequency: 'abc' });
  assert.equal(config.noise_threshold, DEFAULT_CONFIG.noise_threshold);
  assert.equal(config.poll_frequency, DEFAULT_CONFIG.poll_frequency);
});

test('normalizeConfig keeps the refresh interval within 5 minutes and 1 hour', () => {
  assert.equal(normalizeConfig({ poll_frequency: 10 }).poll_frequency, 300);
  assert.equal(normalizeConfig({ poll_frequency: 99999 }).poll_frequency, 3600);
});

test('parseStationList splits, trims and deduplicates the identifiers', () => {
  assert.deepEqual(parseStationList(' A , B;C\nA,, '), ['A', 'B', 'C']);
  assert.deepEqual(parseStationList(''), []);
  assert.deepEqual(parseStationList(undefined), []);
});

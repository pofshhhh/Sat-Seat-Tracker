import assert from 'node:assert/strict';
import { groupCenters, openCodes, saturdays } from './docs/seats.js';

assert.equal(saturdays(new Date(2026, 11, 15), 1)[0], '2026-12-19'); // a Tuesday
assert.deepEqual(saturdays(new Date(2026, 11, 19), 0), ['2026-12-19']); // already Saturday
assert.ok(saturdays(new Date(2026, 11, 15), 9).every((d) => new Date(d).getUTCDay() === 6));

const c = (code, city, seatAvailability, state = '') => ({ code, name: 'S' + code, city, state, seatAvailability });
const mn = [c('1', 'ULAANBAATAR', false), c('2', 'ULAANBAATAR CITY', true), c('3', ' Darkhan', false), c('4', 'MEXICO CITY', true)];
assert.deepEqual([...openCodes(mn)], ['2', '4']);
assert.deepEqual(groupCenters(mn).map((g) => [g.name, g.centers.map((x) => x.code)]), [['ULAANBAATAR', ['2', '1']], ['DARKHAN', ['3']], ['MEXICO CITY', ['4']]]);
const us = Array.from({ length: 40 }, (_, i) => c(String(i), 'TOWN' + i, true, i % 2 ? 'TX' : 'CA'));
assert.deepEqual(groupCenters(us).map((g) => g.name), ['CA', 'TX']); // many cities: grouped by state
assert.deepEqual(groupCenters([]), []);
console.log('ok');

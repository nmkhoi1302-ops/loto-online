const assert = require('node:assert/strict');
const { makeTicket, newBag, winningRows, waitingRows } = require('./game');
const { settleRound, transfers } = require('./money');

for (let i = 0; i < 500; i++) {
  const ticket = makeTicket();
  assert.equal(ticket.length, 9);
  assert(ticket.every(row => row.length === 9 && row.filter(Boolean).length === 5));
  for (let c = 0; c < 9; c++) assert.equal(ticket.filter(row => row[c]).length, 5);
  const nums = ticket.flat().filter(Boolean);
  assert.equal(new Set(nums).size, 45);
  assert(nums.every(n => Number.isInteger(n) && n >= 1 && n <= 90));
}
const ticket = [
  [1, 11, 21, 31, 41, 0, 0, 0, 0],
  [2, 12, 22, 32, 42, 0, 0, 0, 0],
  ...Array.from({length:7}, () => [0,0,0,0,0,51,61,71,81])
];
assert.deepEqual(waitingRows(ticket, [1,11,21,31]), [0]);
assert.deepEqual(winningRows(ticket, [1,11,21,31,41]), [0]);

const ledger = new Map();
const players = [{id:'a',key:'a',name:'A'},{id:'b',key:'b',name:'B'},{id:'c',key:'c',name:'C'}];
settleRound(ledger, players, 'a', 10000);
assert.equal(ledger.get('a').balance, 20000);
assert.equal(ledger.get('b').balance, -10000);
assert.equal(ledger.get('c').balance, -10000);
assert.equal(transfers(ledger).reduce((sum, x) => sum + x.amount, 0), 20000);

const bag = newBag();
assert.equal(bag.length, 90);
assert.equal(new Set(bag).size, 90);
const verseSource = require('node:fs').readFileSync(require('node:path').join(__dirname, 'public/verses.js'), 'utf8');
assert.equal((verseSource.match(/'\d{2} –/g) || []).length, 90);
console.log('OK: 500 vé, luật ĐỢI/KINH, túi số, sổ tiền và đủ 90 lời vè.');

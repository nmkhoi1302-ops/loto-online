// Test tính năng mới: đợi, kinh cùng lúc, bốc số
const { spawn } = require('child_process');
const assert = require('assert');
const { io } = require('socket.io-client');
const { winningRows, waitingRows } = require('./game');
const URL = 'http://localhost:3997';
const wait = ms => new Promise(r => setTimeout(r, ms));
const join = (s, d) => new Promise(r => s.emit('join', d, r));
(async () => {
  const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT: 3997, CLAIM_MS: 1500, TIEBREAK_MS: 1500 }, stdio: 'ignore' });
  const socks = [];
  try {
    await wait(700);
    let st; const taunts = [], info = [];
    for (let i = 0; i < 10; i++) {
      const s = io(URL); socks.push(s);
      if (!i) { s.on('state', x => (st = x)); s.on('taunt', x => taunts.push(x)); }
      info.push(await join(s, { name: `P${i}`, code: info[0]?.code }));
    }
    socks[0].emit('doi'); socks[0].emit('speed', 3); socks[0].emit('start');
    let doi = false, winners = [];
    while (winners.length < 2) {
      await wait(300);
      if (!doi) {
        const w = info.findIndex(p => waitingRows(p.ticket, st.called).length);
        if (w >= 0) { socks[w].emit('doi'); socks[w].emit('doi'); await wait(200); assert.strictEqual(taunts.length, 1); assert(st.players[w].waiting); doi = true; }
      }
      winners = info.map((p, i) => [p, i]).filter(([p]) => winningRows(p.ticket, st.called).length).map(x => x[1]);
    }
    socks[winners[0]].emit('kinh'); await wait(150);
    assert.strictEqual(st.status, 'claiming');
    const n = st.called.length;
    socks[winners[1]].emit('kinh'); await wait(300);
    assert.strictEqual(st.called.length, n);
    if (st.status === 'claiming') await wait(1400);
    assert.strictEqual(st.status, 'tiebreak');
    socks[winners[0]].emit('draw'); await wait(2000);
    assert.strictEqual(st.status, 'ended');
    assert.strictEqual(st.winner.draws.length, 2);
    assert(st.winner.draws[0].draw > st.winner.draws[1].draw);
    assert.strictEqual(st.winner.name, st.winner.draws[0].name);
    assert.strictEqual(st.players.reduce((a, p) => a + p.wins, 0), 1);
    socks[0].emit('reset'); await wait(200);
    assert(st.status === 'waiting' && !st.winner && st.players.every(p => !p.waiting));
    console.log(`OK tính năng mới: ${st.players.length} người, đợi + kinh cùng lúc + bốc số`);
  } finally { socks.forEach(s => s.close()); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });

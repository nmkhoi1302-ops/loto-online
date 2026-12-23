// Test sổ tiền, cược và nút chọc ghẹo
const { spawn } = require('child_process');
const assert = require('assert');
const { io } = require('socket.io-client');
const { winningRows } = require('./game');
const { settleRound, transfers } = require('./money');
const URL = 'http://localhost:3995';
const wait = ms => new Promise(r => setTimeout(r, ms));
const join = (s, d) => new Promise(r => s.emit('join', d, r));
(async () => {
  // Ví dụ: A thắng 3, B thắng 1, C thắng 0, cược 10k
  const ledger = new Map(), ps = ['A', 'B', 'C'].map(n => ({ key: n, name: n }));
  ['A', 'A', 'B', 'A'].forEach(w => settleRound(ledger, ps, w, 10000));
  assert.deepStrictEqual([...ledger.values()].map(r => r.balance), [50000, -10000, -40000]);
  assert.deepStrictEqual(transfers(ledger), [{ from: 'C', to: 'A', amount: 40000 }, { from: 'B', to: 'A', amount: 10000 }]);

  const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT: 3995, CLAIM_MS: 500, TIEBREAK_MS: 500 }, stdio: 'ignore' });
  const socks = [];
  try {
    await wait(700);
    let st; const chats = [], info = [];
    const add = async name => {
      const s = io(URL); socks.push(s);
      if (socks.length === 1) { s.on('state', x => (st = x)); s.on('taunt', x => chats.push(x)); }
      const r = await join(s, { name, code: info[0]?.code }); info.push(r); return r;
    };
    for (let i = 0; i < 3; i++) await add(`P${i}`);
    socks[1].emit('bet', 5000); await wait(150); assert.strictEqual(st.bet, 0, 'chỉ chủ phòng đặt cược');
    socks[0].emit('bet', 7000); socks[0].emit('bet', 5000); await wait(150); assert.strictEqual(st.bet, 5000);
    socks[1].emit('quick', 0); socks[1].emit('quick', 1); socks[2].emit('quick', 'gõ bậy'); await wait(200);
    assert.deepStrictEqual(chats, ['P1: Gà quá đi 🐔']);
    let thrown = [], fx = [];
    socks[0].on('nem', x => thrown.push(x)); socks[0].on('fx', x => fx.push(x));
    socks[1].emit('nem', { to: info[1].id, item: 0 }); socks[1].emit('nem', { to: info[2].id, item: 9 });
    socks[1].emit('nem', { to: info[2].id, item: 1 }); socks[1].emit('nem', { to: info[0].id, item: 2 }); await wait(200);
    assert.strictEqual(thrown.length, 1);
    assert.strictEqual(thrown[0].to.name, 'P2');
    socks[0].emit('speed', 3); socks[0].emit('start'); await wait(150);
    socks[0].emit('bet', 20000); await wait(150); assert.strictEqual(st.bet, 5000, 'không đổi cược giữa ván');
    const late = await add('Tre'); await wait(150);
    assert.deepStrictEqual(st.spectators, [late.id]);
    assert.strictEqual(late.quick.length, 8);
    let w = -1;
    while (w < 0) { await wait(500); w = info.slice(0, 3).findIndex(p => winningRows(p.ticket, st.called).length); }
    socks[w].emit('kinh'); await wait(1500);
    assert.strictEqual(st.status, 'ended');
    assert.strictEqual(st.winner.prize, 10000);
    assert.strictEqual(st.ledger.length, 3);
    assert.strictEqual(st.ledger.reduce((a, r) => a + r.balance, 0), 0);
    socks[0].emit('clearLedger'); await wait(150); assert.strictEqual(st.ledger.length, 3);
    socks[0].emit('reset'); await wait(150); assert.strictEqual(st.spectators.length, 0);
    assert.strictEqual(st.ledger.length, 3, 'sổ giữ qua ván mới');
    socks[0].emit('clearLedger'); await wait(150); assert.strictEqual(st.ledger.length, 0);
    console.log('OK cược, sổ tiền, chọc ghẹo, ném đồ');
  } finally { socks.forEach(s => s.close()); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });

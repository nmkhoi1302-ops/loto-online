// Giả lập 10 người chơi trọn một ván
const { spawn } = require('child_process');
const assert = require('assert');
const { io } = require('socket.io-client');
const { makeTicket, winningRows } = require('./game');

const PORT = 3999, URL = `http://localhost:${PORT}`;
const wait = ms => new Promise(r => setTimeout(r, ms));
const join = (s, data) => new Promise(r => s.emit('join', data, r));

(async () => {
  for (let i = 0; i < 2000; i++) {
    const t = makeTicket(), nums = t.flat().filter(Boolean);
    assert.strictEqual(new Set(nums).size, 45);
    t.forEach(row => assert.strictEqual(row.filter(Boolean).length, 5));
    for (let c = 0; c < 9; c++) assert.strictEqual(t.filter(r => r[c]).length, 5);
    assert.strictEqual(winningRows(t, []).length, 0);
  }
  const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT, CLAIM_MS: 300 }, stdio: 'ignore' });
  const socks = [];
  try {
    await wait(700);
    let state; const notices = [], info = [];
    for (let i = 0; i < 10; i++) {
      const s = io(URL, { transports: ['websocket'] });
      socks.push(s);
      if (i === 0) { s.on('state', x => (state = x)); s.on('notice', x => notices.push(x)); }
      info.push(await join(s, { name: `P${i}`, code: info[0]?.code }));
      assert(!info[i].error, info[i].error);
    }
    await wait(200);
    assert.strictEqual(state.players.length, 10);
    socks[1].emit('start'); await wait(200);
    assert.strictEqual(state.status, 'waiting', 'người thường không được bắt đầu');
    socks[0].emit('speed', 3); socks[0].emit('start'); await wait(200);
    socks[1].emit('kinh'); await wait(200);
    assert(notices.some(n => n.includes('kinh trật')));
    // chờ đến khi có người đủ một hàng
    let w = -1;
    while (w < 0) { await wait(500); w = info.findIndex((p, i) => i > 1 && winningRows(p.ticket, state.called).length); }
    socks[w].emit('kinh'); await wait(700);
    assert.strictEqual(state.winner.name, `P${w}`);
    assert.strictEqual(state.status, 'ended');
    socks[0].emit('reset'); await wait(200);
    assert.strictEqual(state.called.length, 0);
    socks[0].close();
    await wait(200);
    const back = io(URL); socks.push(back);
    const r = await join(back, { code: info[0].code, token: info[0].token });
    assert.strictEqual(r.id, info[0].id, 'kết nối lại giữ nguyên chỗ');
    console.log(`OK: 10 người chơi, P${w} kinh sau khi đủ hàng, mọi kiểm tra đạt`);
  } finally { socks.forEach(s => s.close()); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });

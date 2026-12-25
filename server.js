const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const { Server } = require('socket.io');
const { makeTicket, newBag, winningRows, waitingRows } = require('./game');

const { BETS, settleRound, transfers } = require('./money');

const MAX_PLAYERS = 15;
const SPEEDS = [3, 5, 7, 10, 15, 20];             // giây giữa 2 số
const FALSE_KINH_COOLDOWN = 10_000;       // chống bấm Kinh bừa
const EMPTY_ROOM_TTL = 30 * 60_000;
const CLAIM_MS = Number(process.env.CLAIM_MS) || 5000;       // chờ người kinh cùng lúc
const TIEBREAK_MS = Number(process.env.TIEBREAK_MS) || 8000; // quá giờ thì tự bốc
const TAUNTS = [
  'đang đợi rồi, mấy người liệu hồn! 😏',
  'còn đúng 1 số nữa thôi, chuẩn bị chúc mừng đi! 😎',
  'đợi nè! Ai rảnh thì vỗ tay trước đi 👏',
  'sắp kinh rồi, buồn giùm mấy người ghê 🤭',
  'đang đợi! Tim ai đập nhanh thì giơ tay 💓',
];

const app = express();
app.use(express.static(path.join(__dirname, 'public')));
// Health check để Render và công cụ giám sát kiểm tra tiến trình.
app.get('/healthz', (_req, res) => res.status(200).json({ ok: true, service: 'loto-online', storage: 'ram' }));
const server = http.createServer(app);
const io = new Server(server);
const rooms = new Map();                  // trạng thái phòng đang chạy trong RAM; không lưu bền vững

// Có cược thì chỉ người có mặt lúc bắt đầu ván mới được tính
const canPlay = (room, p) => !room.bet || !room.roundPlayers || room.roundPlayers.some(x => x.id === p.id);

// Câu chọc ghẹo bấm sẵn (không cho gõ tự do)
const QUICK = ['Gà quá đi 🐔', 'Ván này của tao 😎', 'Chuẩn bị tiền đi 💸', 'Đen thôi, đỏ quên đi 😂',
  'Quay lẹ lên coi! ⏩', 'Hên thôi chứ hay gì 🙄', 'Khóc đi cưng 😭', 'Chúc mừng nha 👏'];

const cleanName = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 16);

function publicState(room) {
  return {
    code: room.code,
    locked: !!room.locked,
    status: room.status,                  // waiting | playing | paused | claiming | tiebreak | ended
    round: room.round,
    bet: room.bet,
    ledger: [...room.ledger.values()].sort((a, b) => b.balance - a.balance),
    transfers: transfers(room.ledger),
    spectators: [...room.players.values()].filter(p => !canPlay(room, p)).map(p => p.id),
    contest: room.contest && {
      players: room.contest.players.map(p => ({ id: p.id, name: p.name, draw: room.contest.draws.get(p.id) ?? null })),
    },
    speed: room.speed,
    called: room.called,
    winner: room.winner,
    players: [...room.players.values()].map(p => ({
      id: p.id, name: p.name, avatar: p.avatar, online: !!p.socketId, host: p.id === room.hostId, wins: p.wins, waiting: p.waitRows.size > 0,
    })),
  };
}
const broadcast = room => io.to(room.code).emit('state', publicState(room));
const notice = (room, text) => io.to(room.code).emit('notice', text);

function stopTimer(room) { clearInterval(room.timer); room.timer = null; }
function startTimer(room) { stopTimer(room); room.timer = setInterval(() => draw(room), room.speed * 1000); }

function draw(room) {
  if (room.status !== 'playing') return;
  const n = room.bag.pop();
  if (n !== undefined) room.called.push(n);
  // Hết số: dừng quay nhưng vẫn cho Kinh số cuối
  if (!room.bag.length) { room.status = 'ended'; stopTimer(room); }
  broadcast(room);
}

function resetRound(room) {
  stopTimer(room);
  clearTimeout(room.phaseTimer);
  room.players.forEach(p => p.waitRows.clear());
  Object.assign(room, { status: 'waiting', bag: newBag(), called: [], winner: null, contest: null, roundPlayers: null, round: (room.round || 0) + 1 });
}

function declareWinner(room, player, draws) {
  clearTimeout(room.phaseTimer);
  player.wins++;
  const row = winningRows(player.ticket, room.called)[0];
  let prize = 0;
  if (room.bet && room.roundPlayers.length > 1) {
    settleRound(room.ledger, room.roundPlayers, player.name.toLowerCase(), room.bet);
    prize = room.bet * (room.roundPlayers.length - 1);
  }
  room.winner = { prize, name: player.name, numbers: player.ticket[row].filter(Boolean), draws };
  room.status = 'ended';
  room.contest = null;
  broadcast(room);
}

// Hết giờ nhận Kinh: 1 người thì thắng luôn, nhiều người thì bốc số phân thắng bại
function closeClaims(room) {
  clearTimeout(room.phaseTimer);
  const { players } = room.contest;
  if (players.length === 1) return declareWinner(room, players[0]);
  room.status = 'tiebreak';
  room.phaseTimer = setTimeout(() => players.forEach(p => drawLot(room, p)), TIEBREAK_MS);
  broadcast(room);
}

// Mỗi người bốc 1 số không trùng nhau, số lớn nhất thắng
function drawLot(room, player) {
  const c = room.contest;
  if (room.status !== 'tiebreak' || !c.players.includes(player) || c.draws.has(player.id)) return;
  let n;
  do { n = crypto.randomInt(1, 91); } while ([...c.draws.values()].includes(n));
  c.draws.set(player.id, n);
  if (c.draws.size < c.players.length) return broadcast(room);
  const result = c.players.map(p => ({ name: p.name, draw: c.draws.get(p.id) })).sort((a, b) => b.draw - a.draw);
  const best = c.players.find(p => c.draws.get(p.id) === result[0].draw);
  declareWinner(room, best, result);
}

function createRoom() {
  let code;
  do { code = String(crypto.randomInt(1000, 10000)); } while (rooms.has(code));
  const room = { code, players: new Map(), bet: 0, ledger: new Map(), hostId: null, speed: 5, timer: null, cleanup: null, locked: false };
  resetRound(room);
  rooms.set(code, room);
  return room;
}

// Chủ phòng rớt mạng thì chuyển quyền cho người đang online
function ensureHost(room) {
  if (room.players.get(room.hostId)?.socketId) return;
  const next = [...room.players.values()].find(p => p.socketId);
  if (next) room.hostId = next.id;
}

io.on('connection', socket => {
  let room = null, player = null;

  function leave(remove) {
    if (!room || !player) return;
    if (player.socketId === socket.id) player.socketId = null;
    if (remove) room.players.delete(player.id);
    socket.leave(room.code);
    ensureHost(room);
    broadcast(room);
    const r = room;
    if (![...r.players.values()].some(p => p.socketId)) {
      stopTimer(r);
      if (r.status === 'playing') r.status = 'paused';
      clearTimeout(r.cleanup);
      r.cleanup = setTimeout(() => { rooms.delete(r.code); }, EMPTY_ROOM_TTL);
      r.cleanup.unref();
    }
    room = player = null;
  }

  // Vào phòng mới, vào phòng có sẵn, hoặc kết nối lại bằng token
  socket.on('listRooms', reply => {
    if (typeof reply !== 'function') return;
    reply([...rooms.values()].map(r => ({ code: r.code, count: [...r.players.values()].filter(p => p.socketId).length, status: r.status, locked: !!r.locked, round: r.round })).filter(r => r.count > 0).sort((a,b) => b.count-a.count));
  });

  socket.on('join', (data, reply) => {
    if (typeof reply !== 'function') return;
    const { code, name, token, avatar } = data || {};
    leave(false);
    let target = code ? rooms.get(String(code)) : null;
    if (code && !target) return reply({ error: 'Không tìm thấy phòng này.' });
    if (target?.locked && !token) return reply({ error: 'Phòng đang khóa, chủ gánh chưa mở cho người mới.' });

    let p = target && token ? [...target.players.values()].find(x => x.token === token) : null;
    if (!p) {
      const nick = cleanName(name);
      if (!nick) return reply({ error: 'Nhập tên trước đã.' });
      if (target && target.players.size >= MAX_PLAYERS) return reply({ error: 'Phòng đã đầy.' });
      if (target && [...target.players.values()].some(x => x.name.toLowerCase() === nick.toLowerCase()))
        return reply({ error: 'Tên này có người dùng rồi.' });
      target = target || createRoom();
      p = { id: crypto.randomUUID(), token: crypto.randomUUID(), name: nick, avatar: Number.isInteger(avatar) && avatar >= 0 && avatar < 20 ? avatar : 0, ticket: makeTicket(), wins: 0, blockedUntil: 0, waitRows: new Set() };
      target.players.set(p.id, p);
    }
    if (p.socketId && p.socketId !== socket.id) io.sockets.sockets.get(p.socketId)?.disconnect(true);
    room = target; player = p;
    clearTimeout(room.cleanup);
    p.socketId = socket.id;
    socket.join(room.code);
    ensureHost(room);
    reply({ code: room.code, token: p.token, id: p.id, ticket: p.ticket, quick: QUICK });
    broadcast(room);
  });

  socket.on('newTicket', reply => {
    if (!room || room.status !== 'waiting' || typeof reply !== 'function') return;
    player.ticket = makeTicket();
    player.waitRows.clear();
    reply(player.ticket);
  });

  // Các lệnh chỉ chủ phòng được dùng
  const hostOnly = fn => arg => { if (room && player.id === room.hostId) fn(arg); };

  socket.on('start', hostOnly(() => {
    if (room.status !== 'waiting' && room.status !== 'paused') return;
    // Chốt danh sách người tham gia ngay khi mở ván
    room.roundPlayers ||= [...room.players.values()].filter(p => p.socketId)
      .map(p => ({ id: p.id, key: p.name.toLowerCase(), name: p.name }));
    room.status = 'playing';
    startTimer(room);
    broadcast(room);
  }));
  socket.on('pause', hostOnly(() => {
    if (room.status !== 'playing') return;
    room.status = 'paused';
    stopTimer(room);
    broadcast(room);
  }));
  socket.on('speed', hostOnly(s => {
    if (!SPEEDS.includes(Number(s))) return;
    room.speed = Number(s);
    if (room.status === 'playing') startTimer(room);
    broadcast(room);
  }));
  socket.on('reset', hostOnly(() => { resetRound(room); broadcast(room); }));
  socket.on('lockRoom', hostOnly(value => { room.locked = !!value; notice(room, room.locked ? '🔒 Chủ gánh đã khóa phòng.' : '🔓 Phòng đã mở cho người mới.'); broadcast(room); }));
  socket.on('kick', hostOnly(id => { const target = room.players.get(String(id)); if (!target || target.id === player.id) return; const targetSocket = target.socketId && io.sockets.sockets.get(target.socketId); if (targetSocket) { targetSocket.emit('notice', 'Bạn đã được chủ gánh mời ra khỏi phòng.'); targetSocket.emit('kicked'); setTimeout(() => targetSocket.disconnect(true), 120); } room.players.delete(target.id); ensureHost(room); broadcast(room); }));
  socket.on('closeRoom', hostOnly(() => { stopTimer(room); clearTimeout(room.phaseTimer); io.to(room.code).emit('roomClosed'); rooms.delete(room.code); }));

  // Server tự đối chiếu, không tin dữ liệu từ máy người chơi
  socket.on('kinh', () => {
    if (!room || !['playing', 'paused', 'ended', 'claiming'].includes(room.status) || room.winner) return;
    if (room.contest?.players.includes(player)) return;
    if (!canPlay(room, player)) return socket.emit('notice', 'Bạn vào giữa ván cược, chờ ván sau nhé.');
    if (Date.now() < player.blockedUntil) return socket.emit('notice', 'Chờ vài giây rồi hãy Kinh tiếp.');
    if (!winningRows(player.ticket, room.called).length) {
      player.blockedUntil = Date.now() + FALSE_KINH_COOLDOWN;
      io.to(room.code).emit('fx', 'kinhTrat');
      return notice(room, `${player.name} kinh trật! 😜`);
    }
    if (!room.contest) {
      stopTimer(room);
      room.status = 'claiming';
      room.contest = { players: [], draws: new Map() };
      const r = room;
      r.phaseTimer = setTimeout(() => closeClaims(r), CLAIM_MS);
    }
    room.contest.players.push(player);
    // Không còn ai khác đủ hàng thì khỏi chờ
    const pending = [...room.players.values()]
      .some(p => !room.contest.players.includes(p) && canPlay(room, p) && winningRows(p.ticket, room.called).length);
    if (pending) broadcast(room); else closeClaims(room);
  });

  socket.on('doi', () => {
    if (!room || !['playing', 'paused'].includes(room.status) || !canPlay(room, player)) return;
    const fresh = waitingRows(player.ticket, room.called).filter(i => !player.waitRows.has(i));
    if (!fresh.length) return;
    fresh.forEach(i => player.waitRows.add(i));
    io.to(room.code).emit('fx', 'doi');
    io.to(room.code).emit('taunt', `${player.name} ${TAUNTS[crypto.randomInt(TAUNTS.length)]}`);
    broadcast(room);
  });

  socket.on('draw', () => { if (room) drawLot(room, player); });

  // Cược chỉ đổi được trước khi bắt đầu ván
  socket.on('bet', hostOnly(v => {
    if (room.status !== 'waiting' || !BETS.includes(v)) return;
    room.bet = v;
    notice(room, v ? `Mức cược ván này: ${v / 1000}k` : 'Ván này không cược');
    broadcast(room);
  }));
  socket.on('clearLedger', hostOnly(() => {
    if (room.status !== 'waiting') return;
    room.ledger.clear();
    broadcast(room);
  }));

  let lastReaction = 0;
  socket.on('reaction', emoji => { if (!room || !['👏','😂','🔥','❤️','😱'].includes(emoji) || Date.now()-lastReaction < 1200) return; lastReaction=Date.now(); io.to(room.code).emit('taunt', `${player.name}: ${emoji}`); });

  let lastQuick = 0;
  socket.on('quick', i => {
    if (!room || !QUICK[i] || Date.now() - lastQuick < 3000) return;
    lastQuick = Date.now();
    io.to(room.code).emit('taunt', `${player.name}: ${QUICK[i]}`);
  });

  let lastThrow = 0;
  socket.on('nem', data => {
    const { to, item } = data || {};
    const target = room?.players.get(to);
    if (!target || target === player || ![0, 1, 2, 3].includes(item) || Date.now() - lastThrow < 3000) return;
    lastThrow = Date.now();
    const brief = p => ({ id: p.id, name: p.name });
    io.to(room.code).emit('nem', { from: brief(player), to: brief(target), item });
  });

  socket.on('exit', () => leave(true));
  socket.on('disconnect', () => leave(false));
});

const PORT = process.env.PORT || 3000;

function boot() {
  server.listen(PORT, () => console.log(`Lô tô chạy tại http://localhost:${PORT} (RAM mode)`));
}

function shutdown(signal) {
  console.log(`[server] Nhận ${signal}, đang đóng...`);
  for (const room of rooms.values()) stopTimer(room);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 8000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
boot();

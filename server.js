const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const { Server } = require('socket.io');
const { makeTicket, newBag, winningRows } = require('./game');

const MAX_PLAYERS = 15;
const SPEEDS = [3, 5, 7, 10];             // giây giữa 2 số
const FALSE_KINH_COOLDOWN = 10_000;       // chống bấm Kinh bừa
const EMPTY_ROOM_TTL = 30 * 60_000;

const app = express();
app.use(express.static(path.join(__dirname, 'public')));
const server = http.createServer(app);
const io = new Server(server);
const rooms = new Map();                  // lưu trong RAM

const cleanName = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 16);

function publicState(room) {
  return {
    code: room.code,
    status: room.status,                  // waiting | playing | paused | ended
    speed: room.speed,
    called: room.called,
    winner: room.winner,
    players: [...room.players.values()].map(p => ({
      id: p.id, name: p.name, online: !!p.socketId, host: p.id === room.hostId, wins: p.wins,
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
  Object.assign(room, { status: 'waiting', bag: newBag(), called: [], winner: null });
}

function createRoom() {
  let code;
  do { code = String(crypto.randomInt(1000, 10000)); } while (rooms.has(code));
  const room = { code, players: new Map(), hostId: null, speed: 5, timer: null, cleanup: null };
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
      r.cleanup = setTimeout(() => rooms.delete(r.code), EMPTY_ROOM_TTL);
      r.cleanup.unref();
    }
    room = player = null;
  }

  // Vào phòng mới, vào phòng có sẵn, hoặc kết nối lại bằng token
  socket.on('join', (data, reply) => {
    if (typeof reply !== 'function') return;
    const { code, name, token } = data || {};
    leave(false);
    let target = code ? rooms.get(String(code)) : null;
    if (code && !target) return reply({ error: 'Không tìm thấy phòng này.' });

    let p = target && token ? [...target.players.values()].find(x => x.token === token) : null;
    if (!p) {
      const nick = cleanName(name);
      if (!nick) return reply({ error: 'Nhập tên trước đã.' });
      if (target && target.players.size >= MAX_PLAYERS) return reply({ error: 'Phòng đã đầy.' });
      if (target && [...target.players.values()].some(x => x.name.toLowerCase() === nick.toLowerCase()))
        return reply({ error: 'Tên này có người dùng rồi.' });
      target = target || createRoom();
      p = { id: crypto.randomUUID(), token: crypto.randomUUID(), name: nick, ticket: makeTicket(), wins: 0, blockedUntil: 0 };
      target.players.set(p.id, p);
    }
    if (p.socketId && p.socketId !== socket.id) io.sockets.sockets.get(p.socketId)?.disconnect(true);
    room = target; player = p;
    clearTimeout(room.cleanup);
    p.socketId = socket.id;
    socket.join(room.code);
    ensureHost(room);
    reply({ code: room.code, token: p.token, id: p.id, ticket: p.ticket });
    broadcast(room);
  });

  socket.on('newTicket', reply => {
    if (!room || room.status !== 'waiting' || typeof reply !== 'function') return;
    player.ticket = makeTicket();
    reply(player.ticket);
  });

  // Các lệnh chỉ chủ phòng được dùng
  const hostOnly = fn => arg => { if (room && player.id === room.hostId) fn(arg); };

  socket.on('start', hostOnly(() => {
    if (room.status !== 'waiting' && room.status !== 'paused') return;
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

  // Server tự đối chiếu, không tin dữ liệu từ máy người chơi
  socket.on('kinh', () => {
    if (!room || room.status === 'waiting' || room.winner) return;
    if (Date.now() < player.blockedUntil) return socket.emit('notice', 'Chờ vài giây rồi hãy Kinh tiếp.');
    const rows = winningRows(player.ticket, room.called);
    if (!rows.length) {
      player.blockedUntil = Date.now() + FALSE_KINH_COOLDOWN;
      return notice(room, `${player.name} kinh trật! 😜`);
    }
    stopTimer(room);
    room.status = 'ended';
    player.wins++;
    room.winner = { name: player.name, numbers: player.ticket[rows[0]].filter(Boolean) };
    broadcast(room);
  });

  socket.on('exit', () => leave(true));
  socket.on('disconnect', () => leave(false));
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Lô tô chạy tại http://localhost:${PORT}`));

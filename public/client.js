const socket = io();
const $ = id => document.getElementById(id);
let me = null, state = null, marked = new Set(), lastSpoken = null, toastTimer;

// sessionStorage: mỗi tab là một người chơi, tải lại trang vẫn giữ chỗ
const store = {
  get() { try { return JSON.parse(sessionStorage.getItem('loto')); } catch { return null; } },
  set(v) { try { v ? sessionStorage.setItem('loto', JSON.stringify(v)) : sessionStorage.removeItem('loto'); } catch {} },
};

$('code').value = new URLSearchParams(location.search).get('phong') || '';

function toast(text) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('toast').hidden = true), 3500);
}

function join(data) {
  socket.emit('join', data, res => {
    if (res.error) {
      store.set(null); me = null;
      $('lobby').hidden = false; $('game').hidden = true;
      $('error').textContent = res.error;
      return;
    }
    me = res;
    setTrack();
    const saved = store.get();
    // Chỉ giữ đánh dấu nếu vẫn là tờ cũ
    const sameTicket = saved?.ticket === String(res.ticket);
    marked = new Set(sameTicket ? saved.marked : []);
    state = null;
    save();
    $('lobby').hidden = true; $('game').hidden = false;
    renderTicket();
    renderQuick(res.quick);
  });
}
const save = () => store.set({ code: me.code, token: me.token, ticket: String(me.ticket), marked: [...marked] });

socket.on('connect', () => {
  const saved = store.get();
  const invited = new URLSearchParams(location.search).get('phong');
  if (saved && (!invited || invited === saved.code)) join(saved);
});
socket.on('notice', toast);

$('joinBtn').onclick = () => join({ name: $('name').value, code: $('code').value.trim(), avatar });
for (const id of ['name', 'code']) $(id).onkeydown = e => { if (e.key === 'Enter') $('joinBtn').click(); };

function renderTicket() {
  $('ticket').replaceChildren(...me.ticket.map(row => {
    const div = document.createElement('div');
    div.className = 'row';
    div.append(...row.map(n => {
      const el = document.createElement(n ? 'button' : 'span');
      el.className = 'cell' + (marked.has(n) ? ' marked' : '');
      if (n) {
        el.textContent = n;
        el.onclick = () => {
          if (!state?.called.includes(n)) return toast(`Số ${n} chưa được gọi`);
          marked.has(n) ? marked.delete(n) : marked.add(n);
          el.classList.toggle('marked');
          save();
        };
      }
      return el;
    }));
    return div;
  }));
}

// ---- Giọng đọc và nhạc nền: mỗi lần mở game đều bật ----
let voice = true, musicWanted = true;

// Mỗi số có 2 câu vè (so và vb), đổi qua lại theo ván
const clip = new Audio();
let fallback = null;
// Câu dài hơn nhịp quay thì đọc nhanh lên một chút để không bị cắt ngang
clip.onloadedmetadata = () => {
  const room = (state?.speed || 5) - 0.3;
  clip.playbackRate = Math.min(1.35, Math.max(1, clip.duration / room));
};
clip.onplay = () => { if (!clip.muted) Music.duck(true); };
clip.onpause = clip.onended = () => Music.duck(false);
clip.onerror = () => { // thiếu câu thứ hai thì đọc câu đầu
  if (!fallback) return Music.duck(false);
  clip.src = fallback;
  fallback = null;
  clip.play().catch(() => {});
};
function callNumber(n) {
  const second = (state.round + n) % 2 === 1;
  fallback = second ? `so${n}.mp3` : null;
  clip.muted = false;
  clip.src = second ? `vb${n}.mp3` : `so${n}.mp3`;
  clip.play().catch(() => {});
}
function stopCall() { fallback = null; clip.pause(); Music.duck(false); }

function soundButtons() {
  $('voiceBtn').textContent = `🔊 Đọc số: ${voice ? 'Bật' : 'Tắt'}`;
  $('musicBtn').textContent = `🎵 Nhạc: ${musicWanted ? 'Bật' : 'Tắt'}`;
}
// Trình duyệt chỉ cho phát tiếng khi người chơi chạm vào trang.
// Chạm lần nào cũng kiểm tra lại, lỡ bị chặn hoặc bị ngắt thì bật tiếp
let clipReady = false;
function unlockSound() {
  if (musicWanted && !Music.playing()) { setTrack(); Music.start(); }
  if (clipReady || !clip.paused) return;
  clipReady = true;
  clip.muted = true;
  clip.src = 'so1.mp3';
  clip.play().then(() => { if (clip.muted) clip.pause(); }).catch(() => (clipReady = false));
}
// Nhạc chờ ở màn hình ngoài, nhạc nền khi đã vào phòng
function setTrack() {
  me ? Music.track(TUY_CHINH.nhacNen, STEP) : Music.track(TUY_CHINH.nhacCho, 0.26);
}
setTrack();
soundButtons();
for (const type of ['click', 'touchend', 'keydown']) {
  document.addEventListener(type, e => {
    if (!['voiceBtn', 'musicBtn'].includes(e.target.id)) unlockSound();
  }, true);
}

socket.on('state', s => {
  if (!me) return;
  // Bỏ đánh dấu các số không còn nằm trong số đã gọi (ví dụ ván mới)
  const stale = [...marked].filter(n => !s.called.includes(n));
  if (stale.length) { stale.forEach(n => marked.delete(n)); save(); renderTicket(); }
  state = s;
  const isHost = s.players.find(p => p.id === me.id)?.host;
  const last = s.called.at(-1);

  $('roomCode').textContent = s.code;
  $('ball').textContent = last ?? '–';
  state = s;
  if (!s.called.length) stopCall();
  if (voice && last && last !== lastSpoken && s.status !== 'waiting') callNumber(last);
  lastSpoken = last ?? null;
  $('recent').textContent = s.called.slice(-6, -1).reverse().join(' · ');
  $('status').textContent = s.winner
    ? `🎉 ${s.winner.name} KINH! (${s.winner.numbers.join(', ')})`
    : { waiting: isHost ? 'Mời đủ người rồi bấm Bắt đầu' : 'Chờ chủ phòng bắt đầu',
        playing: `Đang quay số (${s.called.length}/90)`,
        paused: 'Tạm dừng',
        claiming: 'Có người KINH! Ai cũng đủ hàng thì bấm ngay',
        tiebreak: 'Đang bốc số phân thắng bại',
        ended: 'Đã gọi hết số' }[s.status];

  $('hostBar').hidden = !isHost;
  $('bet').value = s.bet;
  $('bet').disabled = s.status !== 'waiting';
  $('betInfo').textContent = !s.bet ? '' : s.spectators.includes(me.id)
    ? `Cược ${money(s.bet)} - bạn vào giữa ván, chờ ván sau`
    : `💰 Cược ván này: ${money(s.bet)}/người`;
  $('clearLedgerBtn').hidden = !isHost;
  $('clearLedgerBtn').disabled = s.status !== 'waiting' || !s.ledger.length;
  renderLedger(s);
  $('startBtn').textContent = { waiting: 'Bắt đầu', playing: 'Tạm dừng', paused: 'Tiếp tục', claiming: 'Chờ', tiebreak: 'Chờ', ended: 'Bắt đầu' }[s.status];
  $('startBtn').disabled = ['claiming', 'tiebreak', 'ended'].includes(s.status);
  $('speed').value = s.speed;
  const inContest = s.contest?.players.some(p => p.id === me.id);
  $('kinhBtn').disabled = s.spectators.includes(me.id) || s.status === 'waiting' || s.status === 'tiebreak' || !!s.winner || !!inContest;
  updateDoi();
  updateOverlay();
  $('ticketBtn').hidden = s.status !== 'waiting';

  const called = new Set(s.called);
  $('board').replaceChildren(...Array.from({ length: 90 }, (_, i) => {
    const el = document.createElement('span');
    el.textContent = i + 1;
    if (called.has(i + 1)) el.className = 'on';
    return el;
  }));
  $('count').textContent = s.players.length;
  $('players').replaceChildren(...s.players.map(p => {
    const li = document.createElement('li');
    const who = Object.assign(document.createElement('span'), { className: 'who',
      textContent: `${p.name}${p.host ? ' 👑' : ''}${p.waiting ? ' 🔥 đang đợi' : ''} — thắng ${p.wins} ván` });
    li.append(p.online ? '🟢' : '⚪', picture(avatarOf(p.avatar), 'mini'), who);
    if (p.id !== me.id) li.append(...THROWS.map((icon, item) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: icon,
        onclick: () => socket.emit('nem', { to: p.id, item }) });
      b.setAttribute('aria-label', `Ném ${THROW_NAMES[item]} vào ${p.name}`);
      return b;
    }));
    return li;
  }));
});

$('startBtn').onclick = () => socket.emit(state.status === 'playing' ? 'pause' : 'start');
$('resetBtn').onclick = () => {
  if (state.status === 'ended' || state.status === 'waiting' || confirm('Bỏ ván đang chơi?')) socket.emit('reset');
};
$('speed').onchange = e => socket.emit('speed', Number(e.target.value));
$('kinhBtn').onclick = () => socket.emit('kinh');
$('doiBtn').onclick = () => {
  shouted = new Set(waitingNow());
  socket.emit('doi');
  updateDoi();
};
$('drawBtn').onclick = () => socket.emit('draw');
$('closeBtn').onclick = () => { dismissed = state.round; updateOverlay(); };
$('ticketBtn').onclick = () => socket.emit('newTicket', t => { me.ticket = t; marked.clear(); save(); renderTicket(); });
$('voiceBtn').onclick = () => {
  voice = !voice;
  soundButtons();
  if (!voice) return stopCall();
  const last = state?.called.at(-1);
  if (last) callNumber(last);
};
$('musicBtn').onclick = () => {
  // Đang chờ chạm lần đầu thì bấm nút này là phát luôn
  musicWanted = !Music.playing();
  musicWanted ? Music.start() : Music.stop();
  soundButtons();
};
$('copyBtn').onclick = async () => {
  const link = `${location.origin}/?phong=${me.code}`;
  try { await navigator.clipboard.writeText(link); toast('Đã chép link mời'); }
  catch { prompt('Chép link này gửi bạn bè:', link); }
};
$('exitBtn').onclick = () => { socket.emit('exit'); store.set(null); location.href = '/'; };

// ---- Báo đợi ----
let shouted = new Set();
function waitingNow() {
  if (!state) return [];
  const called = new Set(state.called);
  return me.ticket.map((row, i) => (row.filter(n => n && called.has(n)).length === 4 ? i : -1)).filter(i => i >= 0);
}
function updateDoi() {
  if (!state.called.length) shouted.clear();
  const live = state.status === 'playing' || state.status === 'paused';
  $('doiBtn').disabled = !live || state.spectators.includes(me.id) || !waitingNow().some(i => !shouted.has(i));
}
// Thông báo nổi trên đầu màn hình, giữ tối đa 3 cái
socket.on('taunt', text => {
  const item = Object.assign(document.createElement('div'), { textContent: text });
  $('tauntBox').append(item);
  while ($('tauntBox').children.length > 3) $('tauntBox').firstChild.remove();
  setTimeout(() => item.remove(), 4000);
});

// ---- Bảng chúc mừng và phân thắng bại ----
let dismissed = 0, fireworksOn = false, celebrated = 0;
function updateOverlay() {
  const { winner, contest, status, round } = state;
  const tie = status === 'tiebreak';
  const show = tie || (!!winner && dismissed !== round);
  $('overlay').hidden = !show;
  fireworks(show && !!winner);
  if (!show) return;
  $('cardPic').replaceChildren(...(tie ? [] : [picture(TUY_CHINH.meme.thang.hinh, 'card-pic')]));
  if (!tie && celebrated !== round) { celebrated = round; sfx('thang'); }
  $('cardTitle').textContent = tie ? '⚔️ Kinh cùng lúc!' : '🏆 CHÚC MỪNG NGƯỜI THẮNG';
  $('cardName').textContent = tie ? '' : winner.name;
  $('cardInfo').textContent = tie ? `Ai bốc số lớn nhất sẽ thắng (quá 8 giây máy tự bốc)` : `Hàng thắng: ${winner.numbers.join(' - ')}${winner.prize ? ` · Ăn ${money(winner.prize)}` : ''}`;
  const rows = tie ? contest.players : winner.draws || [];
  $('cardList').replaceChildren(...rows.map(p => {
    const li = document.createElement('li');
    li.textContent = `${p.name}: ${p.draw ?? '...'}`;
    return li;
  }));
  $('drawBtn').hidden = !(tie && contest.players.some(p => p.id === me.id && p.draw === null));
  $('closeBtn').hidden = tie;
}

function fireworks(on) {
  if (on === fireworksOn) return;
  fireworksOn = on;
  const canvas = $('fireworks'), ctx = canvas.getContext('2d');
  if (!on) return ctx.clearRect(0, 0, canvas.width, canvas.height);
  let sparks = [], frame = 0;
  (function tick() {
    if (!fireworksOn) return ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (canvas.width !== innerWidth || canvas.height !== innerHeight) { canvas.width = innerWidth; canvas.height = innerHeight; }
    if (frame++ % 30 === 0 && frame < 600) {
      const x = canvas.width * (.15 + Math.random() * .7), y = canvas.height * (.1 + Math.random() * .45);
      const color = `hsl(${Math.random() * 360} 100% 65%)`;
      for (let i = 0; i < 60; i++) {
        const a = Math.random() * Math.PI * 2, v = 1 + Math.random() * 4;
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 60, color });
      }
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    sparks = sparks.filter(p => p.life-- > 0);
    for (const p of sparks) {
      p.x += p.vx; p.y += p.vy; p.vy += .05;
      ctx.globalAlpha = p.life / 60;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, 3, 3);
    }
    requestAnimationFrame(tick);
  })();
}

// ---- Nút chọc ghẹo ----
function renderQuick(list) {
  $('quick').replaceChildren(...list.map((text, i) => Object.assign(document.createElement('button'), {
    type: 'button', textContent: text, onclick: () => socket.emit('quick', i),
  })));
}

// ---- Sổ tiền ----
function money(v) { return `${v / 1000}k`; }
const signed = v => (v > 0 ? '+' : '') + money(v);
function renderLedger(s) {
  if (!s.ledger.length) return $('ledger').replaceChildren('Chưa có ván cược nào.');
  const table = document.createElement('table');
  const addRow = (cells, tag) => {
    const tr = table.insertRow();
    tr.append(...cells.map(c => Object.assign(document.createElement(tag), { textContent: c })));
  };
  addRow(['Người chơi', 'Thắng/Chơi', 'Lời/Lỗ'], 'th');
  s.ledger.forEach(r => addRow([r.name, `${r.wins}/${r.games}`, signed(r.balance)], 'td'));
  const pay = s.transfers.map(t => Object.assign(document.createElement('p'), {
    textContent: `${t.from} trả ${t.to}: ${money(t.amount)}`,
  }));
  $('ledger').replaceChildren(table, ...pay);
}
$('bet').onchange = e => socket.emit('bet', Number(e.target.value));
$('clearLedgerBtn').onclick = () => { if (confirm('Xóa sổ tiền? Chỉ xóa khi đã trả xong.')) socket.emit('clearLedger'); };
$('copyLedgerBtn').onclick = async () => {
  const text = ['SỔ LÔ TÔ', ...state.ledger.map(r => `${r.name}: thắng ${r.wins}/${r.games}, ${signed(r.balance)}`),
    ...state.transfers.map(t => `${t.from} trả ${t.to}: ${money(t.amount)}`)].join('\n');
  try { await navigator.clipboard.writeText(text); toast('Đã chép sổ'); }
  catch { prompt('Chép nội dung này:', text); }
};

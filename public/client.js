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

function refreshRooms() { socket.emit('listRooms', rooms => { $('roomList').replaceChildren(...(rooms.length ? rooms.map(r => { const card=document.createElement('div'); card.className='room-item'; const info=document.createElement('div'); const name=document.createElement('strong'); name.textContent=`Phòng ${r.code}`; const meta=document.createElement('small'); meta.textContent=`${r.count}/15 người · ${({waiting:'Đang chờ',playing:'Đang chơi',paused:'Tạm dừng',claiming:'Có người KINH',tiebreak:'Phân thắng bại',ended:'Đã kết thúc'})[r.status] || r.status}${r.locked?' · 🔒':''}`; info.append(name,meta); const btn=document.createElement('button'); btn.textContent=r.locked?'Đang khóa':'Vào gánh'; btn.disabled=r.locked; btn.onclick=()=>{ $('code').value=r.code; join({name:$('name').value,code:r.code,avatar}); window.scrollTo({top:0,behavior:'smooth'}); }; card.append(info,btn); return card; }) : [Object.assign(document.createElement('p'),{className:'muted',textContent:'Chưa có gánh nào đang mở. Mày có thể tự mở gánh mới.'})])); }); }
$('refreshRooms').onclick=refreshRooms; setInterval(()=>{ if (!$('lobby').hidden) refreshRooms(); },7000);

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
  refreshRooms();
  const saved = store.get();
  const invited = new URLSearchParams(location.search).get('phong');
  if (saved && (!invited || invited === saved.code)) join(saved);
});
socket.on('notice', toast);
socket.on('kicked', () => { store.set(null); me=null; state=null; $('game').hidden=true; $('lobby').hidden=false; refreshRooms(); });
socket.on('roomClosed', () => { toast('Gánh đã được chủ phòng đóng.'); store.set(null); me=null; state=null; $('game').hidden=true; $('lobby').hidden=false; refreshRooms(); });

$('joinBtn').onclick = () => join({ name: $('name').value, code: $('code').value.trim(), avatar });
for (const id of ['name', 'code']) $(id).onkeydown = e => { if (e.key === 'Enter') $('joinBtn').click(); };

function renderTicket() {
  $('ticket').replaceChildren(...me.ticket.map(row => {
    const div = document.createElement('div');
    div.className = 'row';
    div.append(...row.map(n => {
      const el = document.createElement(n ? 'button' : 'span');
      const autoMarked = !!n && !!state?.called.includes(n);
      el.className = 'cell' + ((marked.has(n) || autoMarked) ? ' marked' : '') + (autoMarked ? ' auto-marked' : '');
      if (n) {
        el.textContent = n;
        el.onclick = () => {
          if (!state?.called.includes(n)) return toast(`Số ${n} chưa được gọi`);
          toast(`Số ${n} đã được hệ thống tự động đánh dấu ✓`);
        };
      }
      return el;
    }));
    return div;
  }));
}

// ---- Giọng đọc và nhạc nền: mỗi lần mở game đều bật ----
let voice = true, musicWanted = true;

// Cả 90 số nằm trong một file giong.mp3 nên máy nào nghe cũng giống nhau.
// VOICE_MARKS[n - 1] = [giây bắt đầu, độ dài] của số n
const VOICE_MARKS = [[0.5,0.519],[1.519,0.651],[2.67,0.612],[3.782,0.598],[4.88,0.508],[5.889,0.881],[7.269,0.62],[8.39,0.793],[9.683,0.771],[10.954,0.751],[12.205,0.765],[13.471,0.801],[14.772,0.802],[16.074,0.852],[17.427,0.773],[18.7,0.933],[20.134,0.828],[21.462,1.021],[22.983,1.022],[24.505,0.748],[25.752,0.987],[27.239,1.123],[28.862,0.965],[30.326,0.979],[31.805,0.957],[33.262,1.108],[34.871,1.086],[36.456,1.146],[38.102,1.058],[39.66,0.799],[40.96,1.022],[42.482,1.128],[44.11,1.007],[45.617,1.256],[47.373,0.995],[48.868,1.047],[50.415,1.112],[52.027,1.069],[53.596,0.996],[55.092,0.981],[56.573,0.961],[58.034,1.018],[59.552,1.07],[61.122,1.104],[62.726,1.125],[64.35,1.231],[66.081,1.154],[67.736,1.123],[69.358,1.043],[70.902,0.786],[72.188,0.963],[73.65,1.0],[75.15,0.985],[76.636,1.165],[78.301,0.987],[79.788,1.084],[81.372,0.998],[82.871,1.152],[84.523,1.086],[86.109,0.848],[87.457,1.285],[89.242,1.107],[90.849,1.025],[92.374,1.163],[94.037,1.108],[95.645,1.159],[97.304,1.23],[99.034,1.308],[100.842,1.164],[102.506,0.804],[103.81,0.98],[105.29,1.044],[106.834,0.98],[108.315,1.046],[109.86,1.04],[111.4,1.157],[113.057,1.072],[114.629,1.15],[116.279,1.391],[118.17,0.873],[119.543,1.059],[121.102,1.232],[122.834,1.023],[124.357,1.079],[125.937,1.084],[127.521,1.078],[129.099,1.049],[130.648,1.045],[132.193,1.141],[133.834,0.968]];
let voiceCtx, voiceBuffer, voiceLoading, voiceNode;

function loadVoice() {
  voiceCtx ||= new (window.AudioContext || window.webkitAudioContext)();
  voiceLoading ||= fetch('giong.mp3')
    .then(r => { if (!r.ok) throw new Error('thiếu giong.mp3'); return r.arrayBuffer(); })
    .then(data => new Promise((ok, fail) => voiceCtx.decodeAudioData(data, ok, fail)))
    .then(buffer => (voiceBuffer = buffer))
    .catch(() => { voiceLoading = null; toast('Không tải được giọng đọc'); });
  return voiceLoading;
}
async function callNumber(n) {
  stopCall();
  if (!voice || state?.called.at(-1) !== n) return;
  const line = window.LOTO_VERSES?.[n - 1] || `Số ${n}, mời cả gánh dò số!`;
  $('verseLine').textContent = line;
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const spokenLine = line.replace(/^\d+\s*[–-]\s*/, '');
    const utter = new SpeechSynthesisUtterance(`Số ${n}. ${spokenLine}`);
    utter.lang = 'vi-VN'; utter.rate = 0.94; utter.pitch = 1.05;
    window.speechSynthesis.speak(utter);
  } else {
    toast(`Số ${n}: ${line}`);
  }
}
// Báo bắt đầu ván: kèn, câu thông báo (file batdau.mp3) và popup cho mọi người
let startBuffer;
async function announceStart() {
  const item = Object.assign(document.createElement('div'), { textContent: '📣 Chủ phòng bắt đầu ván mới, dò số nha!' });
  $('tauntBox').append(item);
  setTimeout(() => item.remove(), 3000);
  if (!voice) return;
  voiceCtx ||= new (window.AudioContext || window.webkitAudioContext)();
  voiceCtx.resume();
  const t = voiceCtx.currentTime;
  [67, 72, 76, 79].forEach((note, i) => tone(voiceCtx, voiceCtx.destination, note, t + i * 0.13, i === 3 ? 0.45 : 0.16, 'square', 0.16));
  Music.duck(true);
  setTimeout(() => { if (!voiceNode) Music.duck(false); }, 2800);
  try {
    startBuffer ||= await voiceCtx.decodeAudioData(await (await fetch('batdau.mp3')).arrayBuffer());
    const node = voiceCtx.createBufferSource();
    node.buffer = startBuffer;
    node.connect(voiceCtx.destination);
    node.start(Math.max(voiceCtx.currentTime, t + 0.75));
  } catch {} // thiếu file thì vẫn còn tiếng kèn
}
function stopCall() {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  const node = voiceNode;
  voiceNode = null;
  node?.stop();
  Music.duck(false);
}

function soundButtons() {
  $('voiceBtn').textContent = `🎙️ MC số + vè: ${voice ? 'Bật' : 'Tắt'}`;
  $('musicBtn').textContent = `🎵 Nhạc: ${musicWanted ? 'Bật' : 'Tắt'}`;
}
// Trình duyệt chỉ cho phát tiếng khi người chơi chạm vào trang.
// Chạm lần nào cũng kiểm tra lại, lỡ bị chặn hoặc bị ngắt thì bật tiếp
function unlockSound() {
  if (musicWanted && !Music.playing()) { setTrack(); Music.start(); }
  voiceCtx?.resume();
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
  // Chỉ báo khi mở ván mới, không báo khi Tiếp tục sau tạm dừng
  if (state?.status === 'waiting' && s.status === 'playing') announceStart();
  state = s;
  // Tự dò: mọi số trên vé đã xuất hiện trong danh sách gọi đều được tô ngay.
  // Đánh dấu thủ công cũ chỉ giữ cho các số vẫn thuộc ván hiện tại.
  const ticketNumbers = new Set(me.ticket.flat().filter(Boolean));
  const calledOnTicket = s.called.filter(n => ticketNumbers.has(n));
  calledOnTicket.forEach(n => marked.add(n));
  const stale = [...marked].filter(n => !s.called.includes(n));
  if (stale.length) stale.forEach(n => marked.delete(n));
  save();
  renderTicket();
  const rowCounts = me.ticket.map(row => row.filter(n => n && s.called.includes(n)).length);
  $('rowStats').replaceChildren(...rowCounts.map((count,i)=>{ const d=document.createElement('div'); d.className='row-stat'; const b=document.createElement('b'); b.textContent=`${count}/5 · thiếu ${5-count}`; d.append(b,document.createTextNode(`Hàng ${i+1}`)); return d; }));
  $('nearAlert').hidden = !rowCounts.some(n => n===4) || s.spectators.includes(me.id) || !!s.winner;
  const isHost = s.players.find(p => p.id === me.id)?.host;
  const last = s.called.at(-1);

  $('roomCode').textContent = s.code;
  $('roundLabel').textContent = s.round || 1;
  $('ball').textContent = last ?? '–';
  if (!s.called.length) stopCall();
  if (voice && last && last !== lastSpoken && s.status !== 'waiting') callNumber(last);
  lastSpoken = last ?? null;
  $('recent').textContent = s.called.slice(-6, -1).reverse().join('  ·  ') || 'Chưa có số nào';
  $('calledCount').textContent = `${s.called.length}/90 số`;
  $('calledProgress').style.width = `${s.called.length / 90 * 100}%`;
  $('status').textContent = s.winner
    ? `🎉 ${s.winner.name} KINH! (${s.winner.numbers.join(', ')})`
    : { waiting: isHost ? 'Mời đủ người rồi bấm Bắt đầu' : 'Chờ chủ phòng bắt đầu',
        playing: `Đang quay số (${s.called.length}/90)`,
        paused: 'Tạm dừng',
        claiming: 'Có người KINH! Ai cũng đủ hàng thì bấm ngay',
        tiebreak: 'Đang bốc số phân thắng bại',
        ended: 'Đã gọi hết số' }[s.status];

  $('hostBar').hidden = !isHost;
  $('lockBtn').textContent = s.locked ? '🔓 Mở phòng' : '🔒 Khóa phòng';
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
    if (called.has(i + 1)) { el.className = 'on'; el.setAttribute('aria-label', `Số ${i + 1} đã gọi`); }
    else el.setAttribute('aria-label', `Số ${i + 1} chưa gọi`);
    return el;
  }));
  $('count').textContent = s.players.length;
  $('leaderboard').replaceChildren(...[...s.players].sort((a,b)=>b.wins-a.wins).map((p,i)=>{ const d=document.createElement('div'); d.className='rank-row'; d.innerHTML=''; const a=document.createElement('span'); a.textContent=`${['🥇','🥈','🥉'][i]||'🏅'} ${p.name}`; const b=document.createElement('strong'); b.textContent=`${p.wins} thắng`; d.append(a,b); return d; }));
  $('players').replaceChildren(...s.players.map(p => {
    const li = document.createElement('li');
    const who = Object.assign(document.createElement('span'), { className: 'who',
      textContent: `${p.name}${p.host ? ' 👑' : ''}${p.waiting ? ' 🔥 đang đợi' : ''} — thắng ${p.wins} ván${p.wins >= 5 ? ' · 👑 Vua KINH' : p.wins >= 3 ? ' · 🌟 Tay chơi đỏ vận' : p.waiting ? ' · 🔥 Thánh Đợi' : ''}` });
    li.append(p.online ? '🟢' : '⚪', picture(avatarOf(p.avatar), 'mini'), who);
    if (isHost && p.id !== me.id) { const kick=Object.assign(document.createElement('button'),{type:'button',textContent:'✕',title:`Mời ${p.name} ra`,onclick:()=>{if(confirm(`Mời ${p.name} ra khỏi phòng?`)) socket.emit('kick',p.id);}}); li.append(kick); }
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
$('lockBtn').onclick = () => socket.emit('lockRoom', !state?.locked);
$('closeRoomBtn').onclick = () => { if (confirm('Đóng gánh và đưa tất cả người chơi về sảnh?')) socket.emit('closeRoom'); };
$('fullscreenBtn').onclick = async () => { try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen(); else await document.exitFullscreen(); } catch { toast('Trình duyệt không hỗ trợ toàn màn hình.'); } };
document.querySelectorAll('[data-reaction]').forEach(b => b.onclick = () => socket.emit('reaction', b.dataset.reaction));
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

const socket = io();
const $ = id => document.getElementById(id);
let me = null, state = null, marked = new Set(), voice = false, lastSpoken = null, toastTimer;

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
    const saved = store.get();
    // Chỉ giữ đánh dấu nếu vẫn là tờ cũ
    const sameTicket = saved?.ticket === String(res.ticket);
    marked = new Set(sameTicket ? saved.marked : []);
    state = null;
    save();
    $('lobby').hidden = true; $('game').hidden = false;
    renderTicket();
  });
}
const save = () => store.set({ code: me.code, token: me.token, ticket: String(me.ticket), marked: [...marked] });

socket.on('connect', () => {
  const saved = store.get();
  const invited = new URLSearchParams(location.search).get('phong');
  if (saved && (!invited || invited === saved.code)) join(saved);
});
socket.on('notice', toast);

$('joinBtn').onclick = () => join({ name: $('name').value, code: $('code').value.trim() });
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

function speak(n) {
  if (!voice || !window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(`Số ${n}`);
  u.lang = 'vi-VN';
  speechSynthesis.speak(u);
}

socket.on('state', s => {
  if (!me) return;
  // Ván mới thì xóa đánh dấu
  if (state && state.called.length && !s.called.length) { marked.clear(); save(); renderTicket(); }
  state = s;
  const isHost = s.players.find(p => p.id === me.id)?.host;
  const last = s.called.at(-1);

  $('roomCode').textContent = s.code;
  $('ball').textContent = last ?? '–';
  if (last && last !== lastSpoken && s.status !== 'waiting') speak(last);
  lastSpoken = last ?? null;
  $('recent').textContent = s.called.slice(-6, -1).reverse().join(' · ');
  $('status').textContent = s.winner
    ? `🎉 ${s.winner.name} KINH! (${s.winner.numbers.join(', ')})`
    : { waiting: isHost ? 'Mời đủ người rồi bấm Bắt đầu' : 'Chờ chủ phòng bắt đầu',
        playing: `Đang quay số (${s.called.length}/90)`,
        paused: 'Tạm dừng',
        ended: 'Đã gọi hết số' }[s.status];

  $('hostBar').hidden = !isHost;
  $('startBtn').textContent = { waiting: 'Bắt đầu', playing: 'Tạm dừng', paused: 'Tiếp tục', ended: 'Bắt đầu' }[s.status];
  $('startBtn').disabled = s.status === 'ended';
  $('speed').value = s.speed;
  $('kinhBtn').disabled = s.status === 'waiting' || !!s.winner;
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
    li.textContent = `${p.online ? '🟢' : '⚪'} ${p.name}${p.host ? ' 👑' : ''} — thắng ${p.wins} ván`;
    return li;
  }));
});

$('startBtn').onclick = () => socket.emit(state.status === 'playing' ? 'pause' : 'start');
$('resetBtn').onclick = () => {
  if (state.status === 'ended' || state.status === 'waiting' || confirm('Bỏ ván đang chơi?')) socket.emit('reset');
};
$('speed').onchange = e => socket.emit('speed', Number(e.target.value));
$('kinhBtn').onclick = () => socket.emit('kinh');
$('ticketBtn').onclick = () => socket.emit('newTicket', t => { me.ticket = t; marked.clear(); save(); renderTicket(); });
$('voiceBtn').onclick = () => {
  voice = !voice;
  $('voiceBtn').textContent = `🔊 Đọc số: ${voice ? 'Bật' : 'Tắt'}`;
  if (voice && state?.called.length) speak(state.called.at(-1));
};
$('copyBtn').onclick = async () => {
  const link = `${location.origin}/?phong=${me.code}`;
  try { await navigator.clipboard.writeText(link); toast('Đã chép link mời'); }
  catch { prompt('Chép link này gửi bạn bè:', link); }
};
$('exitBtn').onclick = () => { socket.emit('exit'); store.set(null); location.href = '/'; };

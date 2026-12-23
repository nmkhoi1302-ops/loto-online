// Sân khấu, avatar, meme, âm thanh hài, ném đồ
const THROWS = ['🍅', '🩴', '🌹', '🥚'];
const THROW_NAMES = ['cà chua', 'dép', 'hoa', 'trứng'];
const isImage = s => /\.(png|jpe?g|gif|webp)$/i.test(s);
function picture(value, cls) {
  const el = document.createElement(isImage(value) ? 'img' : 'span');
  el.className = cls;
  if (isImage(value)) { el.src = value; el.alt = ''; } else el.textContent = value;
  return el;
}

// Âm thanh hài tạo bằng máy
let fxCtx;
function sfx(kind) {
  if (!voice) return; // tắt Đọc số thì tắt luôn tiếng hiệu ứng
  fxCtx ||= new (window.AudioContext || window.webkitAudioContext)();
  fxCtx.resume();
  const t = fxCtx.currentTime, out = fxCtx.destination;
  const play = (note, at, len, type, vol, slide) => tone(fxCtx, out, note, t + at, len, type, vol, slide);
  if (kind === 'kinhTrat') [58, 57, 56].forEach((n, i) => play(n, i * 0.3, i === 2 ? 0.8 : 0.28, 'sawtooth', 0.18, 1.1));
  if (kind === 'doi') for (let i = 0; i < 16; i++) play(36 + (i % 2), i * 0.06, 0.07, 'triangle', 0.2 + i * 0.015);
  if (kind === 'thang') [72, 76, 79, 84, 79, 84].forEach((n, i) => play(n, i * 0.13, 0.3, 'square', 0.12));
  if (kind === 'nem') { play(70, 0, 0.3, 'sine', 0.25, 2.5); play(40, 0.6, 0.2, 'square', 0.2, 2); }
}

function showMeme(type) {
  const m = TUY_CHINH.meme[type];
  const box = document.createElement('div');
  box.className = 'meme';
  box.append(picture(m.hinh, 'meme-pic'), Object.assign(document.createElement('p'), { textContent: m.chu || '' }));
  $('fx').querySelector('.meme')?.remove();
  $('fx').append(box);
  setTimeout(() => box.remove(), 2200);
}

socket.on('fx', type => { showMeme(type); sfx(type); });
socket.on('nem', ({ from, to, item }) => {
  const fly = Object.assign(document.createElement('div'), { className: 'fly', textContent: THROWS[item] });
  const text = Object.assign(document.createElement('div'), {
    className: 'fly-text', textContent: `${from.name} ném ${THROW_NAMES[item]} vào ${to.id === me?.id ? 'BẠN' : to.name}!`,
  });
  $('fx').append(fly, text);
  sfx('nem');
  if (to.id === me?.id) setTimeout(() => { $('game').classList.add('shake'); setTimeout(() => $('game').classList.remove('shake'), 500); }, 600);
  setTimeout(() => { fly.remove(); text.remove(); }, 1800);
});

// ---- Màn hình vào game ----
let avatar = 0;
try { avatar = Number(localStorage.getItem('avatar')) || 0; } catch {}
if (!TUY_CHINH.avatar[avatar]) avatar = 0;
const avatarOf = i => TUY_CHINH.avatar[i] ?? TUY_CHINH.avatar[0];

$('sign').textContent = document.title = TUY_CHINH.tenGame;
$('mascot').append(picture(TUY_CHINH.linhVat, 'mascot-pic'));
let line = 0;
const speakLine = () => ($('bubble').textContent = TUY_CHINH.cauLinhVat[line++ % TUY_CHINH.cauLinhVat.length] || '');
speakLine();
setInterval(speakLine, 3500);
$('mascot').onclick = speakLine;
$('avatars').append(...TUY_CHINH.avatar.slice(0, 20).map((value, i) => {
  const b = Object.assign(document.createElement('button'), { type: 'button', className: 'ava' });
  b.setAttribute('aria-label', `Avatar ${i + 1}`);
  b.setAttribute('aria-pressed', i === avatar);
  b.append(picture(value, 'ava-pic'));
  b.onclick = () => {
    avatar = i;
    try { localStorage.setItem('avatar', i); } catch {}
    [...$('avatars').children].forEach((x, j) => x.setAttribute('aria-pressed', j === i));
  };
  return b;
}));
// Màn "mở gánh": cú chạm này cho phép trình duyệt phát nhạc
if (store.get()) $('splash').hidden = true;
$('splash').onclick = () => ($('splash').hidden = true);

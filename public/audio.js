// Âm thanh: câu hô lô tô và nhạc nền tự soạn (không dùng nhạc có bản quyền)
const WORDS = ['', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
function numberWords(n) {
  if (n < 10) return WORDS[n];
  const t = Math.floor(n / 10), u = n % 10;
  const head = t === 1 ? 'mười' : `${WORDS[t]} mươi`;
  const tail = u === 1 && t > 1 ? 'mốt' : u === 5 ? 'lăm' : u === 4 && t > 1 ? 'tư' : WORDS[u];
  return u ? `${head} ${tail}` : head;
}

// Câu vần theo số cuối. Muốn thêm câu của gánh mình thì sửa ở đây
const RHYMES = [
  ['Cả nhà hồi hộp, tim đập thình thịch', 'Ai đang sắp trúng thì cười khúc khích'],
  ['Trời mưa ướt áo, ướt luôn cái cột', 'Tiền vô không thấy, chỉ thấy tiền rớt'],
  ['Đêm nay trăng sáng, đứng đợi chờ ai', 'Tờ dò còn trống, trách ai bây giờ'],
  ['Chiều nay em bước ngang qua', 'Anh ơi ở lại đừng về với má'],
  ['Làm ăn thua lỗ, tiền bạc hao tốn', 'Ngồi dò mỏi mắt, đừng có lộn xộn'],
  ['Người thương đi mãi, biệt tích biệt tăm', 'Đợi hoài không tới, buồn muốn đi nằm'],
  ['Anh ơi anh ráng, đừng có mếu máo', 'Thua thì chịu thua, đừng có nói láo'],
  ['Trúng thì khao gánh, đừng có bỏ chạy', 'Con số may mắn, chờ ai nhìn thấy'],
  ['Chị em xúm lại, ngồi lê đôi tám', 'Ai mà kinh trước, cho xin một đám'],
  ['Thương ai thì nói, đừng có làm thinh', 'Ai đang sắp đợi, coi chừng giật mình'],
];
function callText(n, long) {
  const num = numberWords(n);
  if (!long) return `Con số ${num}. ${num}!`;
  const pair = RHYMES[n % 10];
  return `Cờ ra con mấy, con mấy gì ra. ${pair[Math.floor(n / 10) % 2]}. Là con ${num}, số ${num}!`;
}

// Nhạc nền: nhịp ùm-pa, giai điệu nhí nhảnh và tiếng mõ
const MELODY = [72, 76, 79, 76, 81, 79, 76, 0, 74, 77, 81, 77, 79, 0, 67, 0,
  72, 76, 79, 84, 81, 79, 76, 72, 74, 0, 79, 77, 72, 0, 72, 0];
const BASS = [48, 55, 48, 55, 50, 57, 43, 55];
const STEP = 0.2; // giây mỗi nốt

function tone(ctx, out, note, at, len, type, vol, slide) {
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  const f = 440 * 2 ** ((note - 69) / 12);
  osc.type = type;
  osc.frequency.setValueAtTime(slide ? f * slide : f, at);
  if (slide) osc.frequency.exponentialRampToValueAtTime(f, at + 0.05);
  gain.gain.setValueAtTime(vol, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + len);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + len);
}
function playStep(ctx, out, i, at) {
  const m = MELODY[i % MELODY.length];
  if (m) tone(ctx, out, m, at, STEP * 1.1, 'square', 0.09, 0.94);
  if (i % 2 === 0) tone(ctx, out, BASS[(i / 2) % BASS.length], at, STEP * 1.6, 'triangle', 0.3);
  else { tone(ctx, out, 64, at, 0.09, 'triangle', 0.1); tone(ctx, out, 67, at, 0.09, 'triangle', 0.1); }
  if (i % 8 === 6 || i % 8 === 7) tone(ctx, out, 96, at, 0.05, 'sine', 0.18, 1.5); // mõ
}

// Có file public/nhac.mp3 thì phát file đó, không có thì dùng nhạc tự soạn
const Music = {
  on: false, ctx: null, out: null, timer: null, file: null, level: 0.5,
  async start() {
    this.on = true;
    if (this.file === null) {
      try {
        const res = await fetch('nhac.mp3', { method: 'HEAD' });
        this.file = res.ok ? Object.assign(new Audio('nhac.mp3'), { loop: true }) : false;
      } catch { this.file = false; }
    }
    if (!this.on) return;
    if (this.file) { this.file.volume = this.level; return this.file.play().catch(() => {}); }
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.out = this.ctx.createGain();
      this.out.gain.value = this.level;
      this.out.connect(this.ctx.destination);
    }
    this.ctx.resume();
    clearInterval(this.timer);
    let i = 0, next = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => {
      if (next < this.ctx.currentTime) next = this.ctx.currentTime;
      while (next < this.ctx.currentTime + 0.5) { playStep(this.ctx, this.out, i++, next); next += STEP; }
    }, 100);
  },
  stop() {
    this.on = false;
    clearInterval(this.timer);
    this.file && this.file.pause();
    this.ctx && this.ctx.suspend();
  },
  duck(quiet) { // nhỏ nhạc khi đang hô số
    const v = quiet ? this.level * 0.25 : this.level;
    if (this.file) this.file.volume = v;
    if (this.out) this.out.gain.value = v;
  },
};

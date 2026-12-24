// Âm thanh. Giọng số so1.mp3..so90.mp3 tạo bằng Piper, bộ giọng vi_VN-vais1000 (dữ liệu VAIS-1000, CC BY 4.0).
// Nhạc nền: có public/nhac.mp3 thì phát file đó, không có thì dùng nhạc tự soạn bên dưới.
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

const Music = {
  on: false, ctx: null, out: null, timer: null, file: null, useSynth: false, level: 0.35, src: 'nhac.mp3', step: STEP,
  // Phải gọi ngay trong lúc người dùng bấm, nếu không trình duyệt sẽ chặn
  start() {
    this.on = true;
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.out = this.ctx.createGain();
      this.out.gain.value = this.level;
      this.out.connect(this.ctx.destination);
    }
    this.ctx.resume();
    if (this.useSynth) return this.synth();
    this.file ||= Object.assign(new Audio(), { loop: true });
    if (this.file.dataset.src !== this.src) {
      this.file.dataset.src = this.file.src = this.src;
      this.file.onerror = () => { this.useSynth = true; if (this.on) this.synth(); };
    }
    this.file.volume = this.level;
    this.file.play().catch(() => {});
  },
  // Đổi giữa nhạc chờ và nhạc trong phòng
  track(src, step) {
    if (this.src === src) return;
    const playing = this.on;
    this.file?.pause();
    clearInterval(this.timer);
    Object.assign(this, { src, step, useSynth: false });
    if (playing) this.start();
  },
  playing() {
    if (!this.on) return false;
    return this.useSynth ? this.ctx.state === 'running' : !!this.file && !this.file.paused;
  },
  synth() {
    clearInterval(this.timer);
    let i = 0, next = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => {
      if (next < this.ctx.currentTime) next = this.ctx.currentTime;
      while (next < this.ctx.currentTime + 0.5) { playStep(this.ctx, this.out, i++, next); next += this.step; }
    }, 100);
  },
  stop() {
    this.on = false;
    clearInterval(this.timer);
    this.file?.pause();
    this.ctx?.suspend();
  },
  duck(quiet) { // nhỏ nhạc khi đang đọc số
    const v = quiet ? this.level * 0.08 : this.level;
    if (this.file) this.file.volume = v;
    if (this.out) this.out.gain.value = v;
  },
};

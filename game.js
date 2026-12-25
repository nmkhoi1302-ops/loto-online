// Luật chơi thuần (không phụ thuộc mạng) - sửa luật thì sửa ở đây
const crypto = require('crypto');

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

// Cột 1: 1-9, cột 2: 10-19, ..., cột 9: 80-90
const COLUMNS = range(0, 8).map(c => range(c === 0 ? 1 : c * 10, c === 8 ? 90 : c * 10 + 9));

// Tờ dò 9 hàng x 9 cột, mỗi hàng 5 số, mỗi cột 5 số, ô trống = 0
function makeTicket() {
  const left = Array(9).fill(5);
  const grid = range(0, 8).map(() => {
    const cols = shuffle(range(0, 8)).sort((a, b) => left[b] - left[a]).slice(0, 5);
    cols.forEach(c => left[c]--);
    return range(0, 8).map(c => (cols.includes(c) ? 1 : 0));
  });
  shuffle(grid);
  COLUMNS.forEach((pool, c) => {
    const nums = shuffle([...pool]).slice(0, 5).sort((a, b) => a - b);
    grid.forEach(row => { if (row[c]) row[c] = nums.shift(); });
  });
  return grid;
}

const newBag = () => shuffle(range(1, 90));

// Trả về chỉ số các hàng đã đủ 5 số
function winningRows(ticket, called) {
  const set = new Set(called);
  return ticket.map((row, i) => (row.filter(Boolean).every(n => set.has(n)) ? i : -1)).filter(i => i >= 0);
}

// Chỉ số các hàng đang "đợi": đã ra 4 số, còn thiếu 1
function waitingRows(ticket, called) {
  const set = new Set(called);
  return ticket.map((row, i) => (row.filter(n => n && set.has(n)).length === 4 ? i : -1)).filter(i => i >= 0);
}

module.exports = { makeTicket, newBag, winningRows, waitingRows };

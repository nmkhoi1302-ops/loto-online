// Sổ tiền: chỉ ghi nợ, không chuyển tiền
const BETS = [0, 2000, 5000, 10000, 20000];

// Người thắng nhận mức cược từ mỗi người còn lại
function settleRound(ledger, players, winnerKey, bet) {
  for (const { key, name } of players) {
    const row = ledger.get(key) || { name, balance: 0, wins: 0, games: 0 };
    row.name = name;
    row.games++;
    if (key === winnerKey) { row.wins++; row.balance += bet * (players.length - 1); }
    else row.balance -= bet;
    ledger.set(key, row);
  }
}

// Ghép người nợ với người được nhận, ít lần chuyển tiền
function transfers(ledger) {
  const rows = [...ledger.values()];
  const debt = rows.filter(r => r.balance < 0).map(r => ({ name: r.name, left: -r.balance })).sort((a, b) => b.left - a.left);
  const credit = rows.filter(r => r.balance > 0).map(r => ({ name: r.name, left: r.balance })).sort((a, b) => b.left - a.left);
  const out = [];
  for (let i = 0, j = 0; i < debt.length && j < credit.length;) {
    const amount = Math.min(debt[i].left, credit[j].left);
    out.push({ from: debt[i].name, to: credit[j].name, amount });
    if (!(debt[i].left -= amount)) i++;
    if (!(credit[j].left -= amount)) j++;
  }
  return out;
}

module.exports = { BETS, settleRound, transfers };

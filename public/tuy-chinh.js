// ============ FILE TÙY CHỈNH: sửa chữ trong dấu nháy '...' rồi lưu ============
// Hình: ghi emoji ('🐔') hoặc tên file ảnh đã up vào thư mục public ('meo.png')
const TUY_CHINH = {
  // Tên trên biển hiệu màn hình vào game
  tenGame: 'Gánh Lô Tô của Mkhoi',

  // Linh vật và mấy câu nó nói (thêm bớt thoải mái, nhớ dấu phẩy cuối dòng)
  linhVat: '🎱',
  cauLinhVat: [
    'Vô đây là xác định mất tiền nha 😏',
    'Hôm nay ai đãi trà sữa đây?',
    'Dò cho kỹ, đừng đổ thừa tui!',
    'Gà thì ngồi ngoài cổ vũ nha 🐔',
    'Lô tô hông? Lô tô nè bà con!',
  ],

  // Avatar để người chơi chọn (tối đa 20)
  avatar: ['🐔', '🐱', '🐸', '🐷', '🐶', '🐵', '🦊', '🐼', '🤡', '👻'],

  // Ảnh meme theo tình huống
  meme: {
    kinhTrat: { hinh: '🤡', chu: 'Quê chưa, kinh trật!' },
    doi: { hinh: '👀', chu: 'Căng nha, có người đợi!' },
    thang: { hinh: '🥳' },
  },

  // File nhạc trong thư mục public. Không có file thì dùng nhạc tự soạn
  nhacCho: 'nhac-cho.mp3', // màn hình vào game
  nhacNen: 'nhac.mp3',     // trong phòng chơi
};

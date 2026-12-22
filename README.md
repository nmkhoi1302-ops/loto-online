# Lô Tô nhà cái Khôi đẹp trai

## Chạy trên máy (cần Node.js 18 trở lên)
    npm install
    npm start
Mở http://localhost:3000. Người cùng Wi-Fi vào bằng http://<IP-máy-bạn>:3000.

## Đưa lên mạng (ví dụ Render)
1. Đưa thư mục này lên một repo GitHub.
2. Trên render.com chọn New > Web Service, chọn repo.
3. Build command: `npm install` - Start command: `npm start`.
4. Lấy link được cấp gửi cho bạn bè.

Gói miễn phí có thể ngủ khi lâu không có ai vào, lần mở đầu sẽ chậm.

## Luật
- Tờ dò 9x9, mỗi hàng 5 số, số từ 1 đến 90.
- Đủ 5 số trên một hàng thì bấm KINH. Server tự kiểm tra; kinh trật bị khóa 10 giây.
- Người bấm đúng đầu tiên thắng.

## Cấu trúc
- `game.js`: luật chơi
- `server.js`: phòng chơi, quay số
- `public/`: giao diện
- `npm test`: giả lập 10 người chơi

Lưu ý: dữ liệu phòng nằm trong RAM, khởi động lại server là mất.

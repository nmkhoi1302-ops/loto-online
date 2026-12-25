# Gánh Lô Tô của Mkhoi — RAM Edition

## Deploy trên Render Free
- Runtime: Node
- Build Command: `npm install`
- Start Command: `npm start`
- Root Directory: để trống
- Instance: Free
- Không cần PostgreSQL hoặc Environment Variables.

## Lưu ý dữ liệu
Phòng chơi và sổ tiền chỉ được giữ trong RAM của tiến trình. Khi Render khởi động lại, ngủ rồi thức dậy, hoặc deploy phiên bản mới, phòng và sổ tiền đang hoạt động sẽ mất. Đây là chủ đích của bản RAM Edition; hãy dùng **Chép sổ** để lưu sổ tiền ra ngoài trước khi kết thúc.

## Tính năng chính
- Tối đa 15 người/phòng; mã phòng 4 chữ số; tự chuyển chủ phòng khi chủ rời mạng.
- Vé 9x9, 5 số mỗi hàng; đổi vé trước khi bắt đầu.
- Tốc độ gọi số 3/5/7/10/15/20 giây; cược 0/2k/5k/10k/20k.
- Tự động đánh dấu số đã gọi trên vé.
- ĐỢI/KINH được máy chủ kiểm tra; xử lý nhiều người KINH và bốc số phân thắng bại.
- Sổ tiền trong phòng, Chép sổ, câu chọc ghẹo và ném vật phẩm.

## Chạy local
```bash
npm install
npm start
```
Mở `http://localhost:3000`.

## Kiểm tra
```bash
npm test
```

# Gánh Lô Tô của Mkhoi — v17 RAM Edition

## Triển khai Render (giữ cấu hình hiện tại)
- Runtime: Node
- Build Command: `npm install`
- Start Command: `npm start`
- Root Directory: để trống
- Instance: Free
- Không cần PostgreSQL, database hoặc Environment Variables.

## Cập nhật GitHub
1. Tải và giải nén file ZIP v17.
2. Mở repository `loto-online` trên GitHub.
3. Upload toàn bộ nội dung bên trong thư mục v17 vào thư mục gốc repository, cho phép ghi đè file cũ.
4. Commit thay đổi. Render sẽ tự deploy nếu Auto-Deploy đang bật.
5. Chờ deploy hoàn tất rồi mở trang game, thử tạo phòng và tham gia bằng một thiết bị/tab khác.

## Chức năng v17
- Giao diện mới toàn bộ sảnh chờ và phòng chơi, responsive cho điện thoại/máy tính.
- Sảnh công khai liệt kê các phòng đang có người online; tự làm mới định kỳ.
- Vé tự đánh dấu số đã gọi; thống kê số đã có/còn thiếu theo từng hàng; cảnh báo hàng còn thiếu 1 số để KINH.
- Lịch sử số và bảng 90 số; hiệu ứng kết quả, bảng xếp hạng thắng trong phòng, danh hiệu vui.
- Không có chat chữ theo lựa chọn; giữ câu chọc ghẹo nhanh, biểu cảm và ném vật phẩm.
- Chủ gánh có thể khóa/mở phòng, mời người chơi ra, đóng phòng; máy chủ xác thực quyền.
- Sổ tiền, Chép sổ, kết quả ván và xử lý phân thắng bại giữ theo luật hiện tại.
- 90 lời xướng phong cách vui hội miền Nam; trình duyệt đọc số + lời vè bằng giọng tiếng Việt nếu hỗ trợ Speech Synthesis.
- Bật/tắt âm thanh, nhạc và chế độ toàn màn hình.

## Luật và dữ liệu
Giữ các giới hạn và luật cốt lõi của v16.2: tối đa 15 người/phòng; mã 4 chữ số; vé 9x9, 5 số mỗi hàng; cược 0/2k/5k/10k/20k; tốc độ 3/5/7/10/15/20 giây; ĐỢI/KINH do máy chủ xác thực; KINH trật chờ 10 giây; xử lý KINH đồng thời theo bộ đếm hiện tại; tự chuyển chủ khi chủ mất kết nối; phòng không còn người online được dọn sau 30 phút.

Sổ tiền chỉ ghi công nợ, không chuyển tiền thật. Phòng và sổ tiền chỉ lưu trong RAM. Khi Render ngủ, khởi động lại hoặc deploy, dữ liệu đang hoạt động có thể mất. Dùng **Chép sổ** trước khi kết thúc nếu cần giữ công nợ.

## Chạy local
```bash
npm install
npm start
```
Mở `http://localhost:3000`.

## Kiểm thử
```bash
npm test
```
`node test.js` kiểm tra sinh vé, túi số, điều kiện ĐỢI/KINH và sổ tiền. Kiểm thử trình duyệt nhiều người cần chạy ứng dụng với các phiên riêng.

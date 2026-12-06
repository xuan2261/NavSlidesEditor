# Trình chiếu trực tiếp

NavSlides Editor đi kèm một **chế độ trình chiếu trực tiếp** tích hợp sẵn được hỗ trợ bởi Socket.IO. Trình chiếu từ một máy và để người xem theo dõi trên trình duyệt của họ — không cần dịch vụ bên ngoài. Người trình bày giữ một **presenter token do máy chủ cấp** nên chỉ người chủ trì (host) mới có thể điều khiển bộ slide.

## Các chế độ

- **Live View** (`/live/:roomCode`): trình xem chỉ đọc phản chiếu các thay đổi slide theo thời gian thực
- **Speaker View** (`/speaker/:roomCode`): bảng điều khiển của người trình bày với ghi chú, bản xem trước slide kế tiếp và bộ đếm giờ; nhận token capability qua URL fragment (`#cap=...`)
- **Remote Control** (`/remote/:roomCode`): điều khiển bộ slide từ điện thoại hoặc máy tính bảng; nhận token capability qua URL fragment (`#cap=...`)
- **Chú thích**: công cụ bút, con trỏ laser, bút tô sáng và tẩy đồng bộ tới mọi người xem theo thời gian thực và **được lưu theo từng slide** khi người xem tham gia lại

## Điều khiển của người trình bày

- **Điều hướng kiểu PowerPoint**: `F5`, `Home`, `End` và các phím mũi tên
- **Lớp phủ màn hình đen / trắng**: nhấn `B` hoặc `W` để làm trống chế độ xem của khán giả
- **Bộ đếm giờ trực tiếp dùng chung** được đồng bộ giữa chế độ người trình bày và người xem

## Bắt đầu một phiên

1. Mở một bài trình chiếu trong trình soạn thảo
2. Nhấp **Share → Present Live**
3. Chia sẻ mã phòng được tạo hoặc URL với người xem

Trạng thái phòng nằm trong bộ nhớ trên máy chủ (`server/services/live-rooms.js`); phòng được giữ trong khoảng thời gian chờ kết nối lại 60 giây (reconnect grace window) trước khi dọn dẹp và hết hạn khi người trình bày ngắt kết nối.

## Ghi chú triển khai

- Truyền tải thời gian thực: Socket.IO qua đường dẫn (**path**) `/ws` trên namespace mặc định `/` (không phải namespace `/ws`)
- Các sự kiện thay đổi slide được phát tới mọi người xem trong phòng
- Nét chú thích dùng cùng socket để giữ độ trễ dưới một khung hình
- Token capability của liên kết `/speaker/:roomCode` và `/remote/:roomCode` được truyền trong URL fragment (`#cap=...`, không gửi trong HTTP request), còn các endpoint REST của người trình bày (`GET /api/live/room/:code/annotations` và `DELETE /api/live/room/:code`) yêu cầu header `Authorization: Bearer <presenterToken>`

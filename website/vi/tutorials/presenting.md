# Trình Chiếu & Xuất

## Chế độ trình chiếu

Nhấn nút **Present** (biểu tượng play) ở thanh công cụ phía trên bên phải để chọn:

- **From beginning (`F5`)** — mở toàn bộ bài trình chiếu từ slide đầu tiên trong một cửa sổ mới.
- **From current slide (`Shift+F5`)** — bắt đầu trình chiếu ngay tại slide đang chọn.

### Các điều khiển trong chế độ trình chiếu

| Phím              | Hành động                             |
| ----------------- | ------------------------------------- |
| `Right` / `Space` | Slide tiếp theo                       |
| `Left`            | Slide trước đó                        |
| `S`               | Mở ghi chú người trình bày            |
| `F`               | Bật/tắt toàn màn hình                 |
| `Escape`          | Thoát toàn màn hình hoặc đóng lớp phủ |
| `O`               | Tổng quan / lưới slide                |

## Xem trước nhanh trong trình soạn thảo

Để kiểm tra nhanh thay đổi mà không phải đi qua toàn bộ bài trình chiếu:

- **Trình chiếu từ slide hiện tại (`Shift+F5`)**: chọn **Present → From current slide (`Shift+F5`)** để mở slide hiện tại ở chế độ trình chiếu đầy đủ trong cửa sổ mới.
- **Xem trước chuyển cảnh (`Transition Preview`)**: mở tab **Transitions** trên dải lệnh và nhấn **Preview** để xem thử hiệu ứng chuyển slide.
- **Xem trước hiệu ứng (`Animation Preview`)**: mở tab **Animations** (hoặc thanh tiêu đề của **Animation Timeline**) và nhấn **Preview** để chạy thử các bước fragment trên slide.

## Ghi chú người trình bày

1. Trong trình soạn, mở mục **Speaker Notes** trong **Properties Panel** bên phải.
2. Gõ ghi chú người trình bày của bạn cho slide hiện tại.
3. Trong chế độ trình chiếu, nhấn `S` để mở chế độ xem người trình bày (**Speaker View**) với ghi chú, bộ đếm thời gian trình bày và bản xem trước slide tiếp theo.

## Giao diện & Mẫu thiết kế

Mở tab **Design → Themes** trên dải lệnh để chọn:

- **41 preset thiết kế** dựa trên token thuộc 7 danh mục (`minimal`, `editorial`, `developer`, `corporate`, `creative`, `earthy`, `bold`), hỗ trợ xem trực tiếp và nút **Apply to all** để xóa các ghi đè riêng của từng slide.
- **12 theme nền reveal.js** tích hợp sẵn: `Black`, `White`, `League`, `Beige`, `Sky`, `Night`, `Serif`, `Simple`, `Solarized`, `Blood`, `Moon`, `Dracula`.

Giao diện ảnh hưởng đến màu nền, màu chữ và kiểu tiêu đề. Định dạng ở cấp phần tử được ưu tiên hơn các mặc định của giao diện.

## Chân trang & số trang

1. Bật/tắt chân trang và số trang tại **Design → Footer** (**Footer On/Off**, **Numbers On/Off** và chọn định dạng `1 / 10` hoặc `1`).
2. Cấu hình chi tiết trong mục **Slide Footer** của **Properties Panel** bên phải:
   - **Basic / Sequence** — hiển thị nhãn mục của từng slide (`Basic`) hoặc chuỗi các mục với mục đang hoạt động được tô sáng (`Sequence`).
   - **Số trang** — bật/tắt **Show page number on this slide** cho từng slide riêng lẻ.
   - **Kiểu dáng** — chọn phông chữ, cỡ chữ, màu đang hoạt động (**Active**) và màu chưa hoạt động (**Inactive color**).

_(Chân trang chỉ hiển thị nhãn mục Basic/Sequence và số trang; bộ đếm thời gian trình bày nằm trong **Speaker View** / **Remote Control**, còn đồng hồ đếm ngược trên slide là phần tử trò chơi `Countdown`.)_

## Tùy chọn xuất

Mở menu **File** ở góc trên bên trái để sử dụng các tùy chọn xuất chính thức:

### Export PDF

Chọn **File → Export PDF** để mở chế độ xem tối ưu cho in ấn trong tab mới với một trang cho mỗi slide và các trạng thái fragment được mở rộng thành trang riêng, sẵn sàng lưu PDF qua hộp thoại in của trình duyệt.

### Export PPTX

Chọn **File → Export PPTX**, rồi chọn chế độ phù hợp. Xem [Nhập & Xuất PPTX](/vi/features/pptx-import-export) về khôi phục Original, xuất Edited đã xác thực và tạo Reconstructed; các chế độ không có chung một cam kết về khả năng chỉnh sửa hay độ trung thực.

### Export HTML

Chọn **File → Export HTML** để đóng gói các tài nguyên runtime cục bộ bắt buộc thành một tệp `.html` **offline di động** duy nhất. (Nếu cần bản HTML tham chiếu tài nguyên `/vendor/` từ máy chủ đang chạy, bạn có thể tải trực tiếp qua endpoint `GET /api/presentations/:id/export`.) Xem [Xuất & Chia sẻ](/vi/features/export) để biết giới hạn đối với tài nguyên và iframe bên ngoài.

### Export Project

Chọn **File → Export Project** để xuất toàn bộ gói dự án `.navslides` phục vụ sao lưu hoặc nhập lại vào một phiên bản NavSlides Editor khác.

## Chia sẻ

1. Nhấn nút **Share** ở góc trên bên phải và chọn **Share Link** (cũng có thể chọn **Present Live** hoặc **View Analytics** tại menu này).
2. Tạo liên kết chỉ xem, có thể kèm tên, mật khẩu hoặc thời hạn hết hạn.
3. Người xem cần truy cập được phiên bản đang chạy qua mạng và đáp ứng yêu cầu mật khẩu, thời hạn của liên kết. Điều này không cho phép cộng tác chỉnh sửa.
4. Thu hồi liên kết để gỡ quyền truy cập đó. Xem [Xuất & Chia sẻ](/vi/features/export).

### Ví dụ: slide đã xuất

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/slide-export.html" style="width:100%;height:220px;border:none"></iframe>
</div>

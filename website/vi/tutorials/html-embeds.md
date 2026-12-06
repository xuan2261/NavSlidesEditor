# HTML Embeds & Công Cụ Nhúng

Nhúng nội dung tương tác tùy chỉnh trực tiếp lên slide của bạn — trực quan hóa D3, bản phác thảo p5.js, sơ đồ Mermaid, mô phỏng STEM, hoạt ảnh Anime.js, cảnh 3D Three.js, hoặc lưới toán học tham số.

## Chèn HTML / D3 embed

1. Chọn **Insert → Embed → Add HTML embed** trên dải lệnh (ribbon).
2. Hộp thoại **HTML / D3 Embed** (`HtmlEditorModal`) mở ra với một mẫu biểu đồ phân tán D3 khởi đầu.
3. Viết bất kỳ mã HTML/CSS/JavaScript hợp lệ nào — mã chạy bên trong một **iframe được cô lập (sandbox)** nên không thể truy cập DOM trang cha, bộ nhớ cục bộ của trang cha hoặc API desktop.
4. Cấu hình mục **Resource and portable capabilities** (`htmlDependencies`) ngay trong modal nếu mã của bạn cần tải tài nguyên từ bên ngoài:
   - **Allow declared hosted network origins**: bật tùy chọn này để cho phép nạp tài nguyên từ các nguồn URL đã khai báo (mọi kết nối mạng khác đều bị chặn).
   - **I declare this embed can run offline with only the listed resources**: đánh dấu nếu embed đủ điều kiện chạy ngoại tuyến chỉ với các tài nguyên đã liệt kê.
   - **Static resources (JSON)** & **Dynamic resources (JSON)**: khai báo danh sách các tài nguyên với `url` và `kind` (`script`, `style`, `image`, `media`, `font`, `frame`, `connect`). Các `fetch`, worker hoặc socket không khai báo sẽ không được chứng nhận di động khi xuất **File → Export HTML**.
5. Nhấn **Apply** để chèn lên slide (hoặc **Cancel** để hủy).

::: warning
**File → Export HTML** kiểm tra chặt chẽ tính di động ngoại tuyến dựa trên các khai báo `htmlDependencies` và sẽ không tải xuống tệp nếu kiểm tra thất bại. Nếu embed phụ thuộc dịch vụ hoặc script trực tuyến không thể đóng gói, hãy dùng liên kết chia sẻ trực tuyến (**Share**) hoặc tự tải tài nguyên về dự án.
:::

### Kết quả mẫu

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/d3-scatter.html" style="width:100%;height:220px;border:none"></iframe>
</div>

## Dùng p5.js trong HTML embed

NavSlides Editor không có nút `p5` riêng trên thanh công cụ — để chèn bản phác thảo p5.js:

1. Chọn **Insert → Embed → Add HTML embed** để tạo một HTML embed mới.
2. Dán mã HTML hoàn chỉnh chứa `setup()` và `draw()` cùng thẻ nạp thư viện p5.js.
3. Trong phần `htmlDependencies` của `HtmlEditorModal`, thêm URL thư viện p5.js (với `"kind": "script"`) vào **Static resources (JSON)** và bật **Allow declared hosted network origins**.
4. Nhấn **Apply** để hiển thị bản phác thảo trên slide.

### Kết quả mẫu

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/p5-stars.html" style="width:100%;height:220px;border:none"></iframe>
</div>

## Các công cụ nhúng khác trong Insert → Embed & Advanced

Ngoài HTML embed tự do, dải lệnh **Insert** cung cấp sẵn các công cụ nhúng chuyên dụng:

- **Trong `Insert → Embed`**:
  - **Add Mermaid diagram**: mở trình soạn thảo nguồn Mermaid (`HtmlEditorModal`) và kết xuất lưu đồ hoặc biểu đồ tuần tự qua pipeline HTML embed cô lập.
  - **Add STEM simulation**: chèn mô phỏng tương tác trực tuyến từ các nhà cung cấp được hỗ trợ (**PhET**, **GeoGebra**, **Desmos**, **CircuitJS/Falstad**) bằng URL hoặc ID (yêu cầu kết nối mạng khi trình chiếu).
- **Trong `Insert → Advanced`**:
  - **Kinetic Text**: 10 mẫu hiệu ứng chữ động dựng sẵn + **Custom Code**.
  - **Math Grid (`Parametric Math Grid`)**: vẽ lưới hoặc bề mặt toán học tham số $(x(u,v), y(u,v))$ và chèn dưới dạng đồ họa vector.
  - **Anime.js**: thư viện mẫu hoạt ảnh SVG/CSS/JS dựng sẵn bằng Anime.js.
  - **Three.js**: thư viện mẫu cảnh 3D tương tác bằng Three.js.

## Mẹo

- Để chỉnh sửa lại mã sau khi chèn, nhấn đúp vào phần tử HTML embed hoặc nhấn **Edit HTML / D3 Code** trong **Properties Panel**.
- Dùng kích thước tương đối theo khung nhìn iframe (`width: 100%; height: 100%` hoặc `window.innerWidth` / `window.innerHeight`) để canvas tự co giãn vừa vặn khi bạn đổi kích thước phần tử trên slide.
- Để kiểm tra nhanh embed trên slide hiện tại trong chế độ trình chiếu, chọn **Present → From current slide (`Shift+F5`)**.
- Các embed hỗ trợ tương tác chuột và cuộn trong chế độ trình chiếu ngay bên trong iframe sandbox.

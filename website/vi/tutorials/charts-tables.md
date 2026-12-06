# Biểu Đồ & Bảng

## Biểu đồ

Chèn các trực quan hóa dữ liệu trực tiếp lên slide của bạn.

1. Chọn **Insert → Content → Chart** trên dải lệnh (ribbon).
2. Một phần tử biểu đồ xuất hiện trên slide. Chọn phần tử để chỉnh sửa trực tiếp dữ liệu và kiểu dáng trong **Properties Panel** bên phải (mọi thay đổi cập nhật ngay lập tức mà không cần mở modal hay nhấn Apply).
3. Chọn **Chart Type** từ **6 loại biểu đồ**: **Bar**, **Line**, **Pie**, **Doughnut**, **Radar**, hoặc **Polar Area**.
4. Nhập danh sách nhãn trục phân loại vào ô **Labels** (phân tách bằng dấu phẩy).
5. Với từng chuỗi dữ liệu, chỉnh **Series Label**, nhập danh sách số ở ô **Values** (phân tách bằng dấu phẩy), và chọn **Color**; nhấn **Add Series** để thêm chuỗi hoặc **Remove** để xóa bớt chuỗi. Bạn cũng có thể bật **Stacked**, **Fill area under line** (với biểu đồ Line), đặt vị trí **Legend**, và nhập tiêu đề trục.

Biểu đồ được hiển thị bằng Chart.js và cập nhật trực tiếp khi bạn thay đổi dữ liệu.

![Một phần tử biểu đồ cột trên slide với dải lệnh Design đang mở](/img/editor-chart-element.png)

### Kết quả mẫu

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/chart-bar.html" style="width:100%;height:260px;border:none"></iframe>
</div>

## Bảng

1. Chọn **Insert → Content → Table** trên dải lệnh và kéo chọn số hàng × cột mong muốn.
2. Một phần tử bảng xuất hiện trên slide. Nhấn đúp để chỉnh sửa trực tiếp trên slide hoặc chỉnh từng ô trong mục **Edit Cells** của **Properties Panel**.
3. Trong **Properties Panel**, cấu hình:
   - **+Row / -Row / +Col / -Col** — thêm hoặc xóa hàng và cột
   - **Header row** — bật/tắt kiểu dáng hàng tiêu đề
   - **Colors & Border** — nền tiêu đề (`Header BG`), chữ tiêu đề (`Header Text`), màu chữ, màu đường viền và kiểu viền
   - **Font Size**, căn lề từng ô, khoảng đệm ô (`cell padding`) và gộp/tách ô

### Kết quả mẫu

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/table.html" style="width:100%;height:180px;border:none"></iframe>
</div>

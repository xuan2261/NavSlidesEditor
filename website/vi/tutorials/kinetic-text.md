# Văn Bản Động (Kinetic Text)

Công cụ Kinetic Text cho phép bạn chèn các hiệu ứng văn bản động với một thư viện mẫu — không cần lập trình.

## Mở thư viện

Chọn **Insert → Advanced → Kinetic Text** trên dải lệnh (ribbon). Một hộp thoại mở ra với danh sách **11 tùy chọn** ở bên trái (10 mẫu hiệu ứng chữ động dựng sẵn và tùy chọn **Custom Code**) cùng các điều khiển tham số ở bên phải.

## Quy trình

1. **Chọn một mẫu** từ cột bên trái (hoặc chọn **Custom Code** để tự nhập mã HTML/CSS động của riêng bạn).
2. **Gõ văn bản của bạn** vào ô **Text** (đối với 10 mẫu dựng sẵn).
3. **Điều chỉnh tham số**: **Font Size** (`12–120`), **Duration (s)** (`0.5–10`), **Text Color**, và **Background** (nếu chọn **Custom Code**, nhập trực tiếp mã HTML vào vùng soạn thảo).
4. Nhấn **Insert** để đặt hiệu ứng lên slide hiện tại dưới dạng một phần tử HTML embed.

Sau khi chèn, bạn có thể đổi kích thước và định vị lại phần tử như bất kỳ phần tử nào khác. Để chỉnh sửa mã HTML sau này, nhấn đúp vào phần tử (hoặc nhấn **Edit HTML / D3 Code** trong Properties Panel) để mở trình soạn HTML.

## Các mẫu

### Typewriter

Các ký tự xuất hiện từng cái một với con trỏ nhấp nháy, giống như văn bản đang được gõ.

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/kinetic-typewriter.html" style="width:100%;height:100px;border:none"></iframe>
</div>

### Word Reveal

Các từ mờ dần và trượt lên từng cái một với thời gian xếp so le.

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/kinetic-word-reveal.html" style="width:100%;height:100px;border:none"></iframe>
</div>

### Revolve

Văn bản lật vào từ phía sau qua một phép xoay trục Y 3D, rồi trôi nhẹ nhàng.

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/kinetic-revolve.html" style="width:100%;height:120px;border:none"></iframe>
</div>

### Wave

Các chữ cái nhấp nhô lên xuống theo một mẫu sóng sin xếp so le.

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/kinetic-wave.html" style="width:100%;height:100px;border:none"></iframe>
</div>

### Split-Flap

Các chữ cái lật xuống như bảng giờ khởi hành sân bay — mỗi ký tự xoay từ phía trên.

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/kinetic-splitflap.html" style="width:100%;height:100px;border:none"></iframe>
</div>

### Fade Cascade

Các chữ cái mờ-vào từng cái một, tạo ra một sự tiết lộ tăng dần.

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/kinetic-fade.html" style="width:100%;height:100px;border:none"></iframe>
</div>

### Circular Orbit

Văn bản sắp xếp dọc theo một vòng tròn, xoay liên tục.

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/kinetic-circular.html" style="width:100%;height:220px;border:none"></iframe>
</div>

### Glitch

Hiệu ứng nhiễu kỹ thuật số với sự tách kênh màu lục lam và đỏ tươi.

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/kinetic-glitch.html" style="width:100%;height:110px;border:none"></iframe>
</div>

### Bounce In

Các chữ cái rơi từ trên xuống với độ nảy vọt như lò xo.

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/kinetic-bounce.html" style="width:100%;height:110px;border:none"></iframe>
</div>

### Stagger from Center

Các chữ cái bật ra ngoài từ trung tâm kèm xoay.

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/kinetic-stagger.html" style="width:100%;height:100px;border:none"></iframe>
</div>

### Custom Code

Tùy chọn thứ 11 cho phép bạn tự viết hoặc dán mã HTML/CSS/JavaScript đầy đủ (`<!DOCTYPE html>...`) để tạo hoạt ảnh chữ động tùy biến hoàn toàn ngoài 10 mẫu dựng sẵn.

## Mẹo

- Sau khi chèn, đổi kích thước phần tử để vừa với bố cục slide của bạn.
- Các mẫu dựng sẵn tải Google Fonts (`Barlow` / `Inter`) qua `@import`; khi trình chiếu ngoại tuyến không có kết nối mạng, phông chữ sẽ **tự động lùi về phông sans-serif hệ thống** mà hoạt ảnh vẫn chạy bình thường.
- HTML được tạo ra chạy bên trong iframe độc lập — hoạt động ổn định trong bản xuất và liên kết chia sẻ.
- Để chỉnh sửa hiệu ứng sau khi chèn, nhấn đúp vào phần tử (hoặc nhấn **Edit HTML / D3 Code** trong Properties Panel) để mở trình soạn HTML.
- Các hiệu ứng phát lại mỗi khi slide trở nên hoạt động trong chế độ trình chiếu.

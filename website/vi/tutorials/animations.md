# Hiệu Ứng & Mảnh (Fragment)

Trong NavSlides Editor, hoạt ảnh theo từng bước trên slide hoạt động dựa trên hệ thống **Fragment của Reveal.js**.

## 13 hiệu ứng Fragment của Reveal.js

Mỗi phần tử được bật Fragment sẽ ẩn/chờ theo trạng thái mặc định và chạy hiệu ứng khi bạn nhấn phím mũi tên hoặc nhấp chuột trong chế độ trình chiếu:

| Hiệu ứng          | Mô tả                           |
| ----------------- | ------------------------------- |
| `Fade In`         | Hiện mờ dần vào                 |
| `Fade Out`        | Mờ dần rồi ẩn đi                |
| `Fade Up`         | Trượt lên kèm hiện mờ dần       |
| `Fade Down`       | Trượt xuống kèm hiện mờ dần     |
| `Fade Left`       | Trượt sang trái kèm hiện mờ dần |
| `Fade Right`      | Trượt sang phải kèm hiện mờ dần |
| `Strike`          | Gạch ngang phần tử              |
| `Grow`            | Phóng to nhẹ để nhấn mạnh       |
| `Shrink`          | Thu nhỏ nhẹ                     |
| `Zoom In`         | Phóng to từ kích thước nhỏ      |
| `Highlight Red`   | Tô nổi màu đỏ                   |
| `Highlight Green` | Tô nổi màu xanh lá              |
| `Highlight Blue`  | Tô nổi màu xanh dương           |

### Kết quả mẫu

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/animations.html" style="width:100%;height:200px;border:none"></iframe>
</div>

## Cấu hình qua tab Animations hoặc Properties Panel

Bạn có thể gắn và chỉnh hiệu ứng Fragment cho phần tử theo một trong hai cách đồng bộ nhau:

**Cách 1 — Tab Animations trên dải lệnh (ribbon):**

1. Chọn một phần tử trên canvas.
2. Mở tab **Animations** trên dải lệnh và bật công tắc **Animation** sang **On**.
3. Mở danh sách chọn hiệu ứng và chọn 1 trong **13 hiệu ứng Fragment**.
4. Đặt thứ tự xuất hiện tại ô **Order (`Step`)** từ `1` đến `20`. (Nếu nhiều phần tử có cùng số bước, tab **Animations** sẽ hiện cảnh báo _Duplicate order_ để bạn dễ nhận biết.)
5. Nhấn **Preview** để xem thử chuỗi hiệu ứng ngay trên slide.

**Cách 2 — Properties Panel bên phải:**

1. Chọn phần tử trên slide.
2. Trong mục **Element**, đánh dấu **Fragment (animate in)**.
3. Chọn kiểu hiệu ứng ở mục **Animation** và đặt thứ tự **Order** (`1–20`).

## Dòng thời gian hiệu ứng (`Animation Timeline`)

Để sắp xếp trực quan thứ tự các bước hiệu ứng trên cả slide:

1. Mở tab **View** trên dải lệnh và nhấn **Timeline**.
2. Bảng **Animation Timeline** mở ra ở phía dưới trình soạn thảo, chia thành cột **Initial** (các phần tử chưa gắn fragment) và các cột **Step 1**, **Step 2**, v.v.
3. Kéo-thả phần tử từ **Initial** hoặc từ một cột bước sang cột **Step** khác — hoặc kéo vào vùng **Drop here for new step** — để sắp xếp lại trình tự hiệu ứng.
4. Bạn có thể đổi trực tiếp loại hiệu ứng ngay trên thẻ phần tử trong cột bước, rồi nhấn **Preview** để chạy thử toàn bộ chuỗi bước.

::: tip
Các phần tử có cùng số **Step** (`1–20`) sẽ kích hoạt đồng thời trong một lần bấm chuyển bước khi trình chiếu, rất hữu ích khi bạn muốn làm nổi bật cùng lúc một hình minh họa và chú thích của nó.
:::

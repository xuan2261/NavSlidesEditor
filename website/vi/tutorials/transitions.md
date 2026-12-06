# Chuyển Cảnh

Kiểm soát cách các slide chuyển tiếp trong khi trình chiếu.

## 6 chuyển cảnh tích hợp sẵn

Mở tab **Transitions** trên dải lệnh (ribbon) và chọn kiểu chuyển cảnh trong nhóm **Transition**:

| Chuyển cảnh | Mô tả                            |
| ----------- | -------------------------------- |
| `none`      | Chuyển tức thì, không hiệu ứng   |
| `fade`      | Mờ chéo giữa các slide           |
| `slide`     | Các slide trượt theo chiều ngang |
| `convex`    | Xoay lồi 3D                      |
| `concave`   | Xoay lõm 3D                      |
| `zoom`      | Phóng to / thu nhỏ               |

Khi đang chọn một slide, việc chọn chuyển cảnh trong nhóm **Transition** sẽ áp dụng **riêng cho slide đó** (ghi đè mặc định toàn bài trình chiếu). Nhấn nút đặt lại (**Use presentation default**) ngay bên cạnh nếu bạn muốn slide quay lại dùng mặc định chung.

## Hướng, thời lượng, tốc độ và tự động chuyển (`Auto-Advance`)

Tất cả các điều khiển chuyển cảnh nằm ngay trên tab **Transitions** của dải lệnh:

- **Hướng và thời lượng riêng của slide (nhóm `Slide`)**:
  - **Direction**: chọn hướng chuyển cảnh cho slide hiện tại (`default`, `left`, `right`, `up`, `down`).
  - **Duration**: nhập thời lượng tùy chỉnh từ `0` đến `10000 ms`.
- **Tốc độ chung (nhóm `Speed`)**: chọn **Default** (thời gian chuẩn), **Fast** (nhanh), hoặc **Slow** (chậm rãi).
- **Tự động chuyển slide (nhóm `Auto-Advance`)**: bật **On/Off** để tự động chuyển sang slide tiếp theo và đặt khoảng thời gian chờ từ `1` đến `120 sec`.
- **Xem trước (nhóm `Preview`)**: nhấn **Preview** để xem thử hiệu ứng chuyển cảnh của slide hiện tại.

## Auto-Animate

Để tạo hiệu ứng biến hình mượt mà (morph) giữa hai slide liên tiếp:

1. Trong **Slide Panel** bên trái, nhấp chuột phải vào ảnh thu nhỏ của slide và chọn **Enable Auto-Animate** (chọn lại **Disable Auto-Animate** khi muốn tắt).
2. Nhân đôi slide (nhấp chuột phải vào ảnh thu nhỏ → **Duplicate**) và sắp xếp lại vị trí, kích thước hoặc kiểu dáng các phần tử trên slide kế tiếp.
3. Các phần tử giữ nguyên `data-id` khớp nhau giữa hai slide sẽ tự động biến hình mượt mà khi trình chiếu.

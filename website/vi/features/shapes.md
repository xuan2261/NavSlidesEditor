# Hình khối & Phần tử

NavSlides Editor cung cấp sẵn một bộ hình khối vector mà bạn có thể đặt, tạo kiểu và tạo hoạt ảnh trên bất kỳ slide nào.

## Chèn một hình khối

1. Nhấp chuột phải vào vùng canvas của slide và chọn **Insert → Shape**, hoặc nhấp nút **Shapes** trên dải lệnh **Insert**.
2. Thư viện hiển thị **15 hình khối** được chia thành **4 nhóm**:
   - **Hình học (Geometric)**: Hình chữ nhật (`Rectangle`), Hình chữ nhật bo góc (`Rounded Rect`), Hình tròn (`Circle`), Tam giác (`Triangle`), Hình thoi (`Diamond`), Lục giác (`Hexagon`), Ngũ giác (`Pentagon`)
   - **Điều hướng (Directional)**: Mũi tên phải (`Arrow Right`), Đường thẳng (`Line`)
   - **Tự nhiên (Organic)**: Đám mây (`Cloud`), Ngôi sao (`Star`), Dấu ngoặc (`Bracket`)
   - **3D**: Hình trụ (`Cylinder`), Hình bình hành (`Parallelogram`), Hình thang (`Trapezoid`)

3. Nhấp vào hình khối mong muốn. Nó sẽ được đặt lên slide.

## Thay đổi kích thước và định vị

- **Kéo** phần tử để di chuyển vị trí.
- **Kéo một tay nắm ở góc** để thay đổi kích thước (giữ `Shift` để khóa tỷ lệ khung hình).
- **Kéo tay nắm xoay** (vòng tròn phía trên phần tử) để xoay; giữ `Shift` để bắt theo bước 15°.
- Dùng bảng thuộc tính bên phải để nhập giá trị pixel chính xác cho X, Y, chiều rộng, chiều cao và góc xoay.

## Tạo kiểu cho hình khối

Khi một hình khối được chọn, bảng thuộc tính bên phải hiển thị các tùy chọn tạo kiểu:

| Thuộc tính                        | Tùy chọn                                                                    |
| --------------------------------- | --------------------------------------------------------------------------- |
| Màu tô (`Fill`)                   | Màu đặc hoặc không (trong suốt; hình khối nhập từ PPTX còn hỗ trợ gradient) |
| Màu viền (`Stroke Color`)         | Bất kỳ màu nào, hoặc `none`                                                 |
| Độ rộng viền (`Stroke Width`)     | `0–20 px`                                                                   |
| Bán kính bo góc (`Corner Radius`) | `0–100 px` (cho `Rectangle` và `Rounded Rect`)                              |
| Độ mờ (`Opacity`)                 | `0–100%`                                                                    |
| Đổ bóng                           | Bật/tắt, độ lệch, độ nhòe và màu trong điều khiển chung của phần tử         |
| Nhãn văn bản                      | Nhập chữ bên trong hình khối kèm cỡ chữ và màu chữ                          |

## Tùy chọn cho đường thẳng và Smart Connector

Đối với phần tử **Line** (được chèn từ nhóm Điều hướng hoặc nút **Line** / **Arrow** trên dải lệnh **Insert**):

- **Đầu mũi tên (`Start Marker` & `End Marker`)**: `None`, `Arrow`, `Circle`, `Square`, `Diamond`
- **Độ rộng nét (`1–20 px`)** và **kiểu nét (`Line Style`)**: `Solid`, `Dashed`, `Long Dashed`, `Dotted`
- **Smart Connector (`Connector attachments`)**: gắn điểm đầu (`Start`) và điểm cuối (`End`) vào các phần tử khác trên cùng slide theo 9 điểm neo (`Center`, `Top`, `Top right`, `Right`, `Bottom right`, `Bottom`, `Bottom left`, `Left`, `Top left`), hoặc chọn `Free endpoint` để đặt tự do
- Đường thẳng sẽ bắt theo các góc 45° khi bạn giữ `Shift` lúc kéo/chỉnh sửa

## Phân lớp

Dùng các điều khiển lớp để điều chỉnh thứ tự xếp chồng của các phần tử chồng lên nhau:

- **Bring to Front** — đưa ra trước tất cả các phần tử khác
- **Send to Back** — đưa ra sau tất cả các phần tử khác
- **Bring Forward** — đưa lên một lớp
- **Send Backward** — đưa xuống một lớp

Nhấp chuột phải vào một phần tử và chọn tùy chọn lớp, hoặc dùng các nút trên thanh công cụ.

## Nhóm các phần tử

Chọn nhiều phần tử (nhấp một phần tử, rồi `Shift+click` các phần tử khác, hoặc kéo một khung chọn) và nhấn `Ctrl+G` để nhóm chúng lại. Một tập hợp phần tử đã nhóm có thể được di chuyển và thay đổi kích thước như một khối duy nhất.

Nhấn `Ctrl+Shift+G` để bỏ nhóm.

::: tip
Nhóm hữu ích khi xây dựng sơ đồ hoặc các thành phần slide mà bạn muốn tái sử dụng. Sau khi nhóm, nhấp chuột phải và chọn **Save as Template** để thêm nhóm vào thư viện mẫu của bạn.
:::

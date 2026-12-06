# Hình Khối & Bản Vẽ

Hướng dẫn này bao gồm **15 hình khối** dựng sẵn, bản vẽ vector SVG, gói ký hiệu kỹ thuật và lưới toán học tham số.

## Chèn hình khối

1. Mở tab **Insert** và nhấn **Shapes** trong nhóm **Shapes** trên dải lệnh.
2. Chọn từ **15 hình khối** thuộc 4 nhóm:
   - **Hình học (Geometric)**: `Rectangle`, `Rounded Rect`, `Circle`, `Triangle`, `Diamond`, `Hexagon`, `Pentagon`
   - **Điều hướng (Directional)**: `Arrow Right`, `Line`
   - **Tự nhiên (Organic)**: `Cloud`, `Star`, `Bracket`
   - **3D**: `Cylinder`, `Parallelogram`, `Trapezoid`
3. Hình khối xuất hiện trên slide. Kéo để định vị lại, kéo các tay nắm để đổi kích thước hoặc tay nắm xoay ở phía trên để xoay. (Trong nhóm **Shapes** của dải lệnh còn có nút chèn nhanh **Line**, **Arrow**, **Callout** và **Icon**.)

![Một phần tử hình khối được chọn trên slide](/img/editor-shape-element.png)

## Thuộc tính hình khối

Chọn một hình khối để cấu hình trong **Properties Panel** bên phải:

- **Shape kind** — chuyển đổi giữa các loại hình khối
- **Fill** — màu tô của hình khối
- **Stroke Color & Stroke Width** — màu và độ dày đường viền (`0–20px`)
- **Opacity** — độ mờ từ `0%` đến `100%`
- **Corner Radius** — bán kính bo góc (`0–100px`) cho `Rectangle` và `Rounded Rect`
- **Label Text** — thêm văn bản hiển thị bên trong hình khối (kèm cỡ chữ và màu chữ)
- Với **Line / Arrow**: hỗ trợ **Line Style** (`Solid`, `Dashed`, `Long Dashed`, `Dotted`), **Start/End Marker** (`None`, `Arrow`, `Circle`, `Square`, `Diamond`) và **Connector attachments** để neo đầu nối vào các phần tử khác.

### Kết quả mẫu

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/shapes.html" style="width:100%;height:140px;border:none"></iframe>
</div>

## Bản vẽ vector & đường dẫn SVG

1. Chọn **Insert → Embed → Add drawing** (biểu tượng bút chì) trên dải lệnh để chèn một phần tử bản vẽ SVG lên slide (hoặc dùng **Add SVG** để tải lên tệp `.svg` từ máy tính).
2. Chọn phần tử để cấu hình **Drawing path data** (mảng JSON các đường dẫn SVG kèm `stroke`, `strokeWidth`, `opacity`) ngay trong **Properties Panel** bên phải.
3. Phần tử bản vẽ có thể được chọn, di chuyển, đổi kích thước và xóa giống như bất kỳ phần tử slide nào khác.

## Gói ký hiệu kỹ thuật (Technical Symbols)

1. Mở tab **Insert** và nhấn biểu tượng **Technical symbols** trong nhóm **Shapes**.
2. Chọn ký hiệu thuộc 4 nhóm chuyên ngành:
   - **UML**: `Class`, `Decision`
   - **Mạng (Network)**: `Router`, `Wi-Fi`
   - **Mạch (Circuit)**: `Resistor`, `Battery`
   - **Cloud**: `Cloud`, `Database`
3. Ký hiệu được chèn dưới dạng phần tử SVG, hình khối hoặc biểu tượng có thể di chuyển, đổi kích thước và tạo kiểu độc lập.

## Lưới toán học tham số (Parametric Math Grid)

1. Mở **Insert → Advanced → Math Grid** trên dải lệnh.
2. Chọn một mẫu dựng sẵn hoặc nhập biểu thức tham số cho $x(u,v)$ và $y(u,v)$, thiết lập miền giá trị `u`/`v`, số đường chia, màu sắc, độ dày nét và độ mờ.
3. Nhấn **Insert** để đặt lưới toán học vector lên slide.

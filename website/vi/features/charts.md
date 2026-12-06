# Biểu đồ

NavSlides Editor cung cấp sẵn một trình chỉnh sửa biểu đồ được hỗ trợ bởi [Chart.js](https://www.chartjs.org/), cho phép bạn tạo trực quan hóa dữ liệu trực tiếp trên slide mà không cần công cụ bên ngoài.

## Chèn một biểu đồ

1. Dùng tab dải lệnh **Insert** và chọn **Chart** (hoặc nhấp chuột phải vào canvas và chọn **Insert → Chart**).
2. Một biểu đồ cột (bar) với dữ liệu mẫu được đặt trên slide.
3. Khi biểu đồ được chọn, chọn một trong 6 loại biểu đồ từ tab **Format** (`Chart Design`) hoặc **Properties Panel** bên phải:
   - **Bar** — biểu đồ cột
   - **Line** — biểu đồ đường với tùy chọn tô vùng
   - **Pie** — biểu đồ tròn theo tỷ lệ
   - **Doughnut** — biểu đồ tròn có lỗ ở giữa
   - **Radar** — biểu đồ radar/mạng nhện đa trục
   - **PolarArea** — biểu đồ vùng tỏa tròn

## Chỉnh sửa dữ liệu biểu đồ

Khi chọn biểu đồ trên slide, mọi dữ liệu được chỉnh trực tiếp trong **Properties Panel** bên phải và cập nhật tức thì trên canvas:

- **Labels (comma-separated)**: nhập các nhãn danh mục cách nhau bằng dấu phẩy.
- Với từng chuỗi dữ liệu (`Series 1`, `Series 2`, …): chỉnh **Series Label** (tên chuỗi), **Values (comma-separated)** (danh sách giá trị số cách nhau bằng dấu phẩy) và **Color** (màu của chuỗi).
- Nhấn **Add Series** để thêm chuỗi dữ liệu mới, hoặc **Remove** để xóa một chuỗi (giữ tối thiểu 1 chuỗi).

## Tạo kiểu biểu đồ

Khi biểu đồ được chọn, **Properties Panel** cung cấp các tùy chọn tạo kiểu thực tế sau:

| Tùy chọn               | Mô tả                                                                                    |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| `Chart Type`           | Chuyển đổi giữa 6 loại biểu đồ: `Bar`, `Line`, `Pie`, `Doughnut`, `Radar`, `PolarArea`   |
| `Fill area under line` | Tô vùng màu bên dưới đường (hiển thị khi chọn biểu đồ `Line`)                            |
| `Stacked`              | Xếp chồng các chuỗi dữ liệu trên biểu đồ                                                 |
| `Legend position`      | Đặt vị trí chú giải (`right`, `left`, `top`, `bottom`, `topRight`)                       |
| Tiêu đề trục           | Nhập nhãn cho trục danh mục (`Category axis title`) và trục giá trị (`Value axis title`) |
| `Color`                | Đặt màu riêng cho từng chuỗi dữ liệu                                                     |

## Thay đổi kích thước và định vị

Thay đổi kích thước và di chuyển phần tử biểu đồ như bất kỳ phần tử nào khác — kéo để di chuyển vị trí, kéo các góc để điều chỉnh tỷ lệ.

::: tip
Để có biểu đồ chất lượng xuất bản, hãy cân nhắc xuất trực quan hóa dữ liệu của bạn từ một công cụ chuyên dụng (matplotlib, R ggplot2) và chèn nó dưới dạng hình ảnh. Trình chỉnh sửa biểu đồ tích hợp sẵn phù hợp nhất cho các biểu đồ nhanh, có thể chỉnh sửa ngay trên slide.
:::

## Định dạng dữ liệu ví dụ

Trong **Properties Panel**, bạn nhập trực tiếp nhãn và giá trị dạng danh sách phân tách bằng dấu phẩy cho từng chuỗi:

```text
Labels:          Q1, Q2, Q3, Q4
Series 1 Label:  Series 1
Series 1 Values: 42, 58, 63, 71
Series 2 Label:  Series 2
Series 2 Values: 35, 47, 52, 60
```

# Slide Học Thuật

Hướng dẫn này chỉ cách xây dựng một bài thuyết trình học thuật chỉn chu: chân trang theo phần, phương trình LaTeX, sơ đồ TikZ, bố cục hai cột, và xuất ngoại tuyến.

## 1. Chọn mẫu thiết kế Academic

1. Tạo một bài trình chiếu mới từ màn hình chính (bạn có thể bắt đầu từ bản trống hoặc chọn mẫu trong danh mục **Academic**).
2. Khi đã vào trình soạn thảo, mở thẻ **Design** trong dải lệnh (ribbon).
3. Mở thư viện **Themes** và chọn mẫu thiết kế (preset) **Academic Paper**. Điều này áp dụng:
   - Một cặp phông chữ serif sạch sẽ
   - Bảng màu học thuật độ tương phản cao
   - Kiểu chữ và khoảng cách phù hợp cho bài thuyết trình học thuật

## 2. Thiết lập chuỗi chân trang

Hệ thống chân trang hiển thị tên phần hoặc thanh tiến trình theo từng phần ở cuối mỗi slide.

1. Trên tab **Design** của dải lệnh, bật **Footer On** trong nhóm **Footer** (và bật **Numbers On** nếu muốn hiển thị số trang).
2. Bỏ chọn phần tử trên canvas và mở mục **Slide Footer** ngay trong **Properties Panel** bên phải.
3. Trong phần **Footer Style**, chọn chế độ hiển thị:
   - **Basic** — nhập tên phần riêng cho từng slide ở ô _Section name (footer)_.
   - **Sequence** — hiển thị chuỗi tiến trình gồm tất cả các phần và tự làm nổi bật phần của slide hiện tại.
4. Khi chọn **Sequence**, nhấn **+ Add Section** trong mục **Section Titles** để thêm tên các phần (ví dụ: `Introduction`, `Methods`, `Results`, `Discussion`; nhấn `×` để xóa).
5. Chọn từng slide và nhấp chọn phần tương ứng ở mục **Active Section** trong **Properties Panel** (hoặc chọn **None** nếu không gắn phần).
6. Tùy chỉnh kiểu hiển thị ngay bên dưới: **Font**, **Size** (`8–32`), màu phần đang hoạt động (**Active**), và màu các phần chưa hoạt động (**Inactive color** ở chế độ `Sequence`).

::: tip
Chân trang tự động làm nổi bật phần đang hoạt động khi bạn tiến qua bài trình chiếu. Điều này cho khán giả của bạn một cảm giác liên tục về việc bạn đang ở đâu trong bài thuyết trình.
:::

## 3. Thêm phương trình LaTeX

1. Điều hướng đến một slide nơi bạn muốn hiển thị một kết quả (ví dụ, phần Results).
2. Trên dải lệnh, chọn **Insert → Add LaTeX / TikZ** (`Σ` trong nhóm **Content**).
3. Hộp thoại modal chia đôi màn hình (**LaTeX / TikZ**) mở ra với bảng ký hiệu và khung nhập mã ở **bên trái**. Gõ một phương trình hiển thị:

```latex
\[
  \chi^2 = \sum_{i=1}^{N} \left(\frac{y_i - f(x_i;\boldsymbol{\theta})}{\sigma_i}\right)^2
\]
```

4. Bản xem trước trực tiếp hiển thị phương trình đã kết xuất ở **bên phải** modal.
5. Nhấn **Apply** để nhúng phương trình lên slide (hoặc **Cancel** để hủy).
6. Đổi kích thước và định vị lại khối LaTeX khi cần (nhấn đúp để mở lại modal chỉnh sửa).

## 4. Thêm một sơ đồ TikZ

Cho một sơ đồ phương pháp hoặc lược đồ:

1. Chèn một khối LaTeX khác.
2. Trong trình soạn, gõ một sơ đồ TikZ:

```latex
\begin{tikzpicture}[node distance=1.8cm]
  \node[draw, rectangle, rounded corners] (obs) {Observations};
  \node[draw, rectangle, rounded corners, right of=obs, xshift=1cm] (model) {Model};
  \node[draw, diamond, below of=model] (fit) {Fit?};
  \node[draw, rectangle, rounded corners, below of=fit] (out) {Best-fit params};

  \draw[->] (obs) -- (model) node[midway, above] {input};
  \draw[->] (model) -- (fit);
  \draw[->] (fit) -- node[right] {yes} (out);
  \draw[->] (fit.west) -- ++(-0.8,0) |- node[left, near start] {no} (model.west);
\end{tikzpicture}
```

## 5. Tạo một bố cục hai cột

Reveal.js dùng HTML, nên bạn có thể dùng một **lưới hai cột** bên trong một slide:

1. Chọn **Insert → Text Box** và đổi kích thước để chiếm nửa trái của slide.
2. Chèn thêm một **Text Box** thứ hai (hoặc khối hình ảnh/LaTeX) ở nửa phải.
3. Chọn cả hai phần tử (`Shift+click`) và dùng các nút căn lề trong **Home → Arrange** (ví dụ **Align top**, **Distribute H**) để căn thẳng hàng.

Ngoài ra, bạn có thể nhấn **Insert Template** ở dưới cùng của **Slide Panel** bên trái (hoặc **Design → Layouts**) để chèn nhanh bố cục hai cột đã định vị sẵn.

## 6. Sử dụng khối mã với tô màu cú pháp

1. Chọn **Insert → Content → Code block** trên dải lệnh (hoặc nhấn đúp vào khối mã sẵn có để mở hộp thoại **Code Block**).
2. Chọn ngôn ngữ từ danh sách 24 ngôn ngữ được hỗ trợ (ví dụ: `Python`, `R`, `C++`, `JavaScript`).
3. Gõ hoặc dán mã của bạn rồi nhấn **Apply**:

```python
import numpy as np
from scipy.optimize import minimize

def neg_log_likelihood(theta, x, y, sigma):
    model = theta[0] * x + theta[1]
    return 0.5 * np.sum(((y - model) / sigma) ** 2)

result = minimize(neg_log_likelihood, x0=[1, 0], args=(x_data, y_data, sigma_data))
```

4. Mã được kết xuất với tô màu cú pháp bằng `highlight.js` (hỗ trợ 10 theme và đánh dấu dòng theo từng bước qua **Walkthrough Steps** trong **Properties Panel**).

## 7. Xuất HTML ngoại tuyến để dùng tại hội nghị

Trước bài thuyết trình của bạn, hãy xuất bài trình chiếu dưới dạng một gói HTML di động ngoại tuyến:

1. Nhấn **File → Export HTML**.
2. Trình soạn thảo sẽ đóng gói các tài nguyên runtime cục bộ bắt buộc vào một tệp `.html` di động duy nhất (nếu thiếu tài nguyên bắt buộc hoặc có HTML embed phụ thuộc mạng chưa khai báo hợp lệ, quá trình xuất sẽ báo lỗi và chặn tải xuống).
3. Lưu tệp `.html` vào ổ USB hoặc máy tính xách tay của bạn.
4. Mở tệp trên máy trình chiếu và kiểm tra khi ngắt mạng. Các iframe/mô phỏng bên ngoài (như STEM simulation hoặc tài nguyên CDN bên ngoài) vẫn cần truy cập mạng; xem [Xuất & Chia sẻ](/vi/features/export).

::: tip
Hãy kiểm tra bản xuất ngoại tuyến trước hội nghị. Mở tệp trên chính máy tính bạn sẽ dùng để trình chiếu, không chỉ trên máy phát triển của bạn.
:::

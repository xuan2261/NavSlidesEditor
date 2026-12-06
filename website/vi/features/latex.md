# LaTeX & Math

NavSlides Editor cung cấp hỗ trợ hạng nhất cho ký hiệu toán học và sơ đồ thông qua hai hệ thống bổ trợ cho nhau: **KaTeX** cho math nội dòng và display, và **TikZJax** cho sơ đồ vector.

## Chèn một khối LaTeX

1. Trên tab dải lệnh **Insert**, nhấp **Add LaTeX / TikZ** (`Σ`) — hoặc nhấp chuột phải vào vùng canvas của slide rồi chọn **Insert → LaTeX**, hay nhấn **Edit LaTeX / TikZ** trong bảng thuộc tính của phần tử đã chọn.
2. Một **hộp thoại modal chia đôi khung căn giữa** (`LaTeX / TikZ`) sẽ mở ra:
   - **Bên trái**: bảng ký hiệu nhanh (symbol palette) và vùng nhập mã nguồn LaTeX / TikZ kèm kiểm tra cú pháp tức thì.
   - **Bên phải**: khung **xem trước trực tiếp** cập nhật ngay khi bạn gõ.
3. Nhấn **Apply** để lưu và nhúng kết quả kết xuất lên slide của bạn, hoặc nhấn **Cancel** (hay `Escape`) để đóng hộp thoại mà không lưu thay đổi.

::: tip
Bạn có thể thay đổi kích thước và di chuyển khối LaTeX giống như bất kỳ phần tử nào khác — kéo để di chuyển, kéo các góc để điều chỉnh tỷ lệ.
:::

## Display math với KaTeX

KaTeX được dùng để kết xuất ký hiệu math LaTeX tiêu chuẩn. Dùng `\[...\]` hoặc môi trường `equation` cho display math:

```latex
\[
  \hat{H}\psi = E\psi
\]
```

```latex
\begin{equation}
  \nabla \cdot \mathbf{E} = \frac{\rho}{\varepsilon_0}
\end{equation}
```

### Phương trình được căn chỉnh

```latex
\begin{align}
  f(x) &= x^2 + 3x + 2 \\
       &= (x+1)(x+2)
\end{align}
```

### Phân số, tổng và tích phân

```latex
\[
  \int_0^\infty e^{-x^2}\, dx = \frac{\sqrt{\pi}}{2}
\]
```

```latex
\[
  \sum_{n=0}^{\infty} \frac{x^n}{n!} = e^x
\]
```

## Sơ đồ TikZ

Đối với đồ họa vector và sơ đồ phức tạp, NavSlides Editor hỗ trợ **TikZJax** — một bản port WebAssembly của PGF/TikZ chạy hoàn toàn trong trình duyệt.

### Ví dụ đơn giản

```latex
\begin{tikzpicture}
  \draw[thick, ->] (0,0) -- (3,0) node[right] {$x$};
  \draw[thick, ->] (0,0) -- (0,3) node[above] {$y$};
  \draw[blue, thick] (0,0) parabola (2,2);
  \node at (1.5,0.8) [right] {$y = x^2$};
\end{tikzpicture}
```

### Sơ đồ khối

```latex
\begin{tikzpicture}[node distance=2cm, auto]
  \node[draw, rectangle] (A) {Input};
  \node[draw, rectangle, right of=A] (B) {Process};
  \node[draw, rectangle, right of=B] (C) {Output};
  \draw[->] (A) -- (B);
  \draw[->] (B) -- (C);
\end{tikzpicture}
```

::: warning
Kết xuất TikZ dùng WebAssembly và có thể mất một chút thời gian ở lần tải đầu tiên. Sơ đồ phức tạp với nhiều node có thể kết xuất chậm hơn trong bản xem trước trực tiếp.
:::

## Math nội dòng trong phần tử văn bản

Phần tử văn bản hỗ trợ các nút toán nội dòng KaTeX (`MathNode` trong TipTap, lưu dưới dạng `<span data-math-latex="...">`):

- Khi đang chỉnh sửa văn bản, nhấp vào một nút toán nội dòng đã hiển thị để sửa mã LaTeX ngay tại chỗ (`Enter` để áp dụng, `Escape` để hủy).
- Việc gõ cặp dấu `$...$` thông thường không tự chuyển thành nút toán; để tạo phương trình mới hoặc công thức dạng khối căn giữa, hãy dùng **Insert → Content → Add LaTeX / TikZ** (`Σ`) hoặc trình chỉnh sửa cấu trúc công thức đối với công thức nhập từ PowerPoint.

## Các gói và lệnh KaTeX thông dụng

KaTeX hỗ trợ một tập con lớn của LaTeX. Các lệnh thường dùng:

| Lệnh                              | Kết quả                   |
| --------------------------------- | ------------------------- |
| `\frac{a}{b}`                     | Phân số                   |
| `\sqrt{x}`                        | Căn bậc hai               |
| `\vec{v}`, `\mathbf{v}`           | Ký hiệu vector            |
| `\hat{x}`, `\tilde{x}`            | Dấu phụ (accent)          |
| `\text{word}`                     | Văn bản bên trong math    |
| `\begin{pmatrix}...\end{pmatrix}` | Ma trận                   |
| `\left( ... \right)`              | Dấu ngoặc tự động co giãn |

Xem [bảng hỗ trợ KaTeX](https://katex.org/docs/support_table.html) đầy đủ để có tài liệu tham khảo hoàn chỉnh.

## Khắc phục sự cố kết xuất

**Bản xem trước hiển thị thông báo lỗi**
Kiểm tra mã nguồn LaTeX để tìm lỗi cú pháp — thiếu `\end{}`, dấu ngoặc không khớp, hoặc lệnh không được hỗ trợ.

**Kết quả TikZ trống**
Đảm bảo bạn có một khối `\begin{tikzpicture}...\end{tikzpicture}`. Một số thư viện PGF (ví dụ `tikz-cd`) có thể không có sẵn trong TikZJax.

**Biểu thức math nội dòng chưa cập nhật**
Nhấp vào nút toán nội dòng, sửa mã trong ô nhập tại chỗ và nhấn `Enter` (nhấn `Escape` sẽ hủy thay đổi). Nếu cần khối phương trình mới, chèn qua **Insert → Content → Add LaTeX / TikZ**.

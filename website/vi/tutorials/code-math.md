# Mã, LaTeX & Markdown

Hướng dẫn này bao gồm các khối mã, phần tử LaTeX/TikZ, và các khối Markdown.

## Khối mã

1. Chọn **Insert → Content → Code block** trên dải lệnh (ribbon).
2. Một phần tử khối mã xuất hiện và mở hộp thoại **Code Block** (sau này nhấn đúp vào phần tử hoặc nhấn **Edit Code** trong Properties Panel để mở lại).
3. Chọn một trong **24 ngôn ngữ** được hỗ trợ (`Plain Text`, `JavaScript`, `TypeScript`, `Python`, `Java`, `C`, `C++`, `C#`, `Go`, `Rust`, `PHP`, `Ruby`, `Swift`, `Kotlin`, `R`, `Scala`, `HTML`, `CSS`, `JSON`, `YAML`, `Bash/Shell`, `SQL`, `Markdown`, `LaTeX`) và chọn **1 trong 10 theme** tô màu cú pháp (7 theme tối như `Monokai`, `GitHub Dark`, `Tokyo Night`, `Night Owl` và 3 theme sáng như `Atom One Light`, `GitHub Light`, `Visual Studio`).
4. Viết hoặc dán mã của bạn rồi nhấn **Apply** để lưu (**Cancel** để hủy).
5. Trong **Properties Panel** bên phải, bạn có thể chỉnh cỡ chữ, bo góc và cấu hình **Walkthrough Steps** (`+ Add`, nhãn bước, khoảng dòng `startLine`/`endLine`, và `Default Step`) để làm nổi bật từng đoạn mã khi thuyết trình.

![Một phần tử mã được tô màu cú pháp trên slide](/img/editor-code-element.png)

### Kết quả mẫu

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/code-block.html" style="width:100%;height:260px;border:none"></iframe>
</div>

## LaTeX & TikZ

1. Nhấn **Insert → Content → Add LaTeX / TikZ** (`Σ`) trên dải lệnh.
2. Một phần tử LaTeX xuất hiện trên slide và mở hộp thoại **LaTeX / TikZ** (sau này nhấn đúp vào phần tử hoặc nhấn **Edit LaTeX / TikZ** ở bảng bên phải để mở lại).
3. Trong hộp thoại modal, bảng ký hiệu/mẫu gợi ý và khung nhập mã nguồn nằm ở **bên trái**, còn bản **xem trước trực tiếp** nằm ở **bên phải** (kèm kiểm tra cú pháp phía dưới khung nhập).
4. Nhập mã LaTeX — toán hiển thị, phương trình căn lề, hoặc sơ đồ TikZ — và kiểm tra bản xem trước ở bên phải.
5. Nhấn **Apply** để lưu lên slide (hoặc **Cancel** để hủy).

![Một phần tử LaTeX/toán đã hiển thị trên slide](/img/editor-latex-element.png)

### Kết quả mẫu

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/latex-equation.html" style="width:100%;height:100px;border:none"></iframe>
</div>

::: tip
Đối với sơ đồ TikZ, trình soạn dùng TikZJax để hiển thị phía máy khách. Bao bọc mã của bạn trong `\begin{tikzpicture}...\end{tikzpicture}`.
:::

## Khối Markdown

1. Chọn **Insert → Content → Markdown** trên dải lệnh.
2. Một phần tử Markdown xuất hiện trên slide. Chọn phần tử để chỉnh sửa trực tiếp nội dung **Markdown Content**, màu chữ và cỡ chữ ngay trong **Properties Panel** bên phải.
3. Viết Markdown chuẩn — tiêu đề, danh sách, liên kết, đậm/nghiêng, khối mã — kết quả sẽ kết xuất trực tiếp lên slide.

Các khối Markdown hữu ích để chèn nhanh văn bản đã định dạng mà không cần tạo kiểu thủ công.

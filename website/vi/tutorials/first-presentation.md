# Bài Trình Chiếu Đầu Tiên Của Bạn

Hướng dẫn này sẽ dẫn bạn qua việc tạo một bài trình chiếu hoàn chỉnh từ đầu — từ một bộ slide trắng đến tệp HTML đã xuất.

![NavSlides Editor với một bộ slide đang mở](/img/editor-empty.png)

## 1. Tạo một bài trình chiếu mới

1. Mở NavSlides Editor trong trình duyệt của bạn (mặc định: `http://127.0.0.1:3002`, hoặc `http://localhost:5173` khi chạy Vite dev server).
2. Trên màn hình chính, nhấn **New Presentation** (hoặc duyệt trực tiếp trong **Template Gallery**).
3. Một hộp thoại hiện ra yêu cầu bạn đặt tên cho bài trình chiếu. Nhập tên (ví dụ: "My First Deck") và chọn điểm khởi đầu.

## 2. Chọn một mẫu hoặc bố cục

Ở màn hình chính, bạn có thể bắt đầu từ **Blank** (slide trống) hoặc chọn từ **89 mẫu dựng sẵn** ở trang chủ (cùng 10 mẫu chủ đề khởi đầu nhanh và các bộ mẫu theo lĩnh vực). Sau khi vào trình soạn thảo, bạn cũng có thể áp dụng hoặc chèn thêm từ **35 bố cục slide** tích hợp sẵn (qua **Insert Template** ở bảng slide bên trái hoặc **Design → Layouts**).

Trong hướng dẫn này, hãy chọn **Blank** rồi áp dụng bố cục **Title Slide** trong trình soạn thảo (hoặc chọn một mẫu khởi đầu có sẵn slide tiêu đề), rồi nhấn **Create**.

## 3. Chỉnh sửa slide tiêu đề

Bạn sẽ thấy một slide với hai chỗ dành sẵn cho văn bản: một tiêu đề lớn và một phụ đề nhỏ hơn.

1. **Nhấn đúp vào tiêu đề** ("Click to add title") để vào chế độ chỉnh sửa.
2. Gõ tiêu đề bài trình chiếu của bạn — ví dụ, _Introduction to Reveal.js_.
3. Nhấn `Escape` để hoàn tất chỉnh sửa tiêu đề.
4. **Nhấn đúp vào phụ đề** và gõ tên bạn hoặc một mô tả ngắn.
5. Nhấn `Escape` lần nữa.

Để thay đổi cỡ chữ:

1. Nhấn đúp vào tiêu đề để vào lại chế độ chỉnh sửa.
2. Chọn toàn bộ văn bản (`Ctrl+A`).
3. Dùng ô cỡ chữ trên thanh công cụ và đổi sang cỡ bạn muốn.
4. Nhấn `Escape`.

## 4. Thêm một slide mới

1. Trong **bảng slide** bên trái, nhấn nút **+** ở dưới cùng, hoặc nhấn chuột phải vào một slide hiện có và chọn **Add Slide After**.
2. Một slide trống mới xuất hiện.
3. Nhấn vào ảnh thu nhỏ của slide mới để chuyển đến nó.

## 5. Thêm một hộp văn bản và một hình ảnh

**Thêm một hộp văn bản:**

1. Mở tab **Insert** trên dải lệnh (ribbon) và nhấn **Text Box**.
2. Một hộp văn bản xuất hiện. Nhấn đúp vào nó và gõ nội dung.
3. Dùng các điều khiển định dạng trên tab **Home** (hoặc **Format**) để định dạng văn bản (đậm, màu, cỡ chữ, v.v.).

**Thêm một hình ảnh:**

1. Trên tab **Insert**, nhấn **Picture** để tải tệp từ máy tính (hoặc nhấn nút liên kết **Add image from URL** ngay cạnh đó để dán URL ảnh).
2. Chọn một hình ảnh từ máy tính của bạn.
3. Hình ảnh xuất hiện trên slide. Kéo để định vị nó, và kéo các góc để đổi kích thước.

## 6. Áp dụng một giao diện

1. Mở thẻ **Design** trong dải lệnh (ribbon).
2. Nhấn **Themes** để mở ThemeGallery, nơi hiển thị 41 mẫu thiết kế (preset) dựa trên token thuộc 7 danh mục cùng với **12 theme nền reveal.js** tích hợp sẵn (bao gồm `Blood`).
3. Nhấn vào bất kỳ mẫu thiết kế (preset) hoặc theme nền nào để áp dụng.
4. Nền và kiểu chữ cập nhật trên tất cả các slide ngay lập tức. Dùng **Apply to all** để xóa các tùy chỉnh riêng cho từng slide.

## 7. Thêm một chuyển cảnh cho slide

1. Nhấn vào một slide trong bảng bên trái để chọn nó.
2. Mở tab **Transitions** trên dải lệnh (ribbon).
3. Trong nhóm **Transition**, mở trình chọn chuyển cảnh và chọn **Fade** để áp dụng cho slide hiện tại (hoặc nhấn nút đặt lại bên cạnh để dùng mặc định toàn bài).
4. Trong nhóm **Slide** và **Speed**, bạn cũng có thể đặt hướng chuyển cảnh (`default`, `left`, `right`, `up`, `down`), thời lượng riêng (`0–10000 ms`), và tốc độ chung: **Default**, **Fast**, hoặc **Slow**.

## 8. Trình chiếu

1. Nhấn nút **Present** (biểu tượng play) ở góc trên bên phải dải lệnh, hoặc nhấn `F5`.
2. Bài trình chiếu vào chế độ toàn màn hình qua reveal.js.
3. Dùng **các phím mũi tên** để chuyển slide.
4. Nhấn **S** để mở cửa sổ **ghi chú người trình bày** trong một tab trình duyệt riêng.
5. Nhấn **Escape** để thoát toàn màn hình.

## 9. Xuất ra HTML

1. Nhấn **File → Export HTML**.
2. Lưu tệp `.html` vào máy tính của bạn — thao tác này đóng gói các tài nguyên runtime cục bộ bắt buộc thành bản HTML offline di động (portable).
3. Mở tệp trong trình duyệt để kiểm tra trực tiếp ngay cả khi ngoại tuyến.

::: tip
**File → Export HTML** tạo HTML offline di động tự chứa tài nguyên runtime cục bộ (các nội dung nhúng bên ngoài như liên kết CDN/iframe vẫn phụ thuộc mạng). Nếu cần bản HTML tham chiếu runtime `/vendor/` từ máy chủ đang chạy, bạn có thể tải trực tiếp qua endpoint `GET /api/presentations/:id/export`. Xem [Xuất & Chia sẻ](/vi/features/export) và kiểm tra trên máy trình chiếu.
:::

Chúc mừng — bạn đã xây dựng và xuất bài trình chiếu đầu tiên của mình!

**Bước tiếp theo:**

- [Hướng dẫn Slide Học thuật](/vi/tutorials/academic-slides) — chân trang, LaTeX, bố cục hai cột
- [Sử dụng LaTeX & Toán học](/vi/tutorials/using-latex) — đi sâu vào phương trình và sơ đồ TikZ

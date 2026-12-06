# Xuất & Chia sẻ

NavSlides Editor hỗ trợ nhiều định dạng xuất để bạn có thể chia sẻ bài trình chiếu trong mọi bối cảnh — trực tiếp trên web, ngoại tuyến tại hội nghị, hoặc nhúng vào một tài liệu.

## Xuất HTML (tiêu chuẩn và ngoại tuyến)

Menu **File → Export** trong trình soạn thảo cung cấp hai hình thức HTML khác nhau về cách đóng gói runtime:

- **HTML ngoại tuyến (`File → Export → Export HTML`)**: nhúng các tài nguyên runtime `/vendor/` cục bộ bắt buộc đã được công bố vào chính tệp `.html` tải về và sẽ chặn xuất nếu thiếu tài nguyên bắt buộc. Điều này không làm cho mọi iframe, script, media hoặc dịch vụ bên ngoài tự hoạt động ngoại tuyến.
- **HTML tiêu chuẩn (`GET /api/presentations/:id/export`)**: tạo tệp `.html` tham chiếu runtime cục bộ `/vendor/` do manifest quản lý, không dùng CDN. Đây không phải tệp tự chứa ngoại tuyến; khi mở cần giữ tài nguyên `/vendor/` và media được tham chiếu ở trạng thái truy cập được.

::: tip
Xem [Export Fidelity and Known Limitations](https://github.com/xuan2261/NavSlidesEditor/blob/main/docs/export-fidelity-and-limits.md#revealjs-runtime-contract) để biết nguồn quản lý runtime và yêu cầu tài nguyên. Khi trình chiếu ở nơi Wi-Fi không ổn định, hãy dùng **File → Export → Export HTML** và kiểm tra trước bộ slide trên máy trình chiếu (các nội dung nhúng bên ngoài, nhà cung cấp AI và đồng bộ đám mây vẫn cần kết nối mạng tương ứng).
:::

## PDF

Xuất một **PDF sẵn sàng để in** bằng hộp thoại in của trình duyệt với kiểu in của reveal.js được áp dụng.

- Nhấp **File → Export → Export PDF**.
- Trình soạn thảo mở một chế độ xem tối ưu cho in trong tab mới với tất cả fragment được mở rộng.
- Dùng **Ctrl+P** (hoặc Cmd+P) và chọn "Save as PDF" trong hộp thoại in.
- Đặt lề thành "None" để có kết quả tốt nhất.

::: warning
Xuất PDF dựa vào bộ máy in của trình duyệt. Bố cục phức tạp, phông chữ tùy chỉnh hoặc sơ đồ TikZ có thể kết xuất hơi khác so với trên màn hình. Hãy kiểm tra bản xem trước in trước khi hoàn tất.
:::

## PPTX (PowerPoint)

Nhấp **File → Export → Export PPTX** (hoặc xem [Nhập & Xuất PPTX](/vi/features/pptx-import-export)) để chọn giữa **Download Original**, **Export Validated Edited Revision** và **Generate Reconstructed PPTX**. Các chế độ có giới hạn khác nhau về khôi phục, xác thực và khả năng chỉnh sửa; tệp được tạo không phải là bằng chứng đã xác thực độ trung thực khi chỉnh sửa trong Microsoft Office hoặc Google Slides.

## Gói dự án & Tùy chọn đáp án

- **Export Project (`File → Export → Export Project`)**: đóng gói toàn bộ bài trình chiếu cùng tài nguyên và manifest thành tệp lưu trữ di động `.navslides` để mở lại hoặc chuyển sang máy chủ NavSlides khác (nhập lại qua **File → File → Open Project** hoặc thanh bên trang chủ).
- **Include answers in PDF / reconstructed PPTX**: hộp kiểm trong mục **Export** của menu **File** cho phép kèm đáp án và lời giải thích của giáo viên khi xuất PDF hoặc PPTX dựng lại (hệ thống nhắc không phát các tệp này cho học viên).

## Liên kết chia sẻ

Tạo một **URL chỉ xem** mà người khác có thể mở trong trình duyệt. Liên kết chia sẻ không cấp quyền cộng tác chỉnh sửa.

- Nhấp **Share → Share Link**.
- Có thể đặt tên liên kết, mật khẩu hoặc thời hạn hết hạn.
- Sao chép và chia sẻ URL.

::: tip
Liên kết chia sẻ yêu cầu phiên bản NavSlides Editor của bạn có thể truy cập được từ internet (hoặc mạng cục bộ của bạn). Nếu chạy cục bộ sau tường lửa, hãy chia sẻ tệp HTML hoặc `.navslides` đã xuất thay thế.
:::

## Lưu lên GitHub (`Save to GitHub`)

Đẩy các bài trình chiếu của bạn lên một **kho lưu trữ GitHub** để sao lưu và xem trực tuyến qua `htmlpreview.github.io`.

### Thiết lập GitHub

1. Tạo một [Fine-grained Personal Access Token](https://github.com/settings/personal-access-tokens/new) trên GitHub với **Repository access** chọn kho đích và **Permissions → Contents: Read and write**.
2. Mở bài trình chiếu trong trình soạn thảo và chọn **File → Publish → Save to GitHub**.
3. Chỉ cần nhập 3 trường: **Repository Owner** (tên người dùng hoặc tổ chức), **Repository Name** và **Personal Access Token**, rồi nhấn **Save Settings**.

Cấu hình này được lưu một lần trong `server/data/` và tái sử dụng cho các lần đẩy sau.

### Đẩy một bài trình chiếu

1. Mở **File → Publish → Save to GitHub**, nhập một thông điệp commit tùy chọn và nhấn **Push to GitHub**.
2. NavSlides Editor ghi `presentation.html` và `presentation.json` vào thư mục `<ten_bai_trinh_chieu>/` trong kho lưu trữ, đồng thời tự động tạo hoặc cập nhật tệp `README.md` ở gốc kho.
3. Trong `README.md`, mỗi bài trình chiếu được gắn liên kết mở trực tiếp qua `https://htmlpreview.github.io/?...` để xem trong trình duyệt mà không cần cài đặt thêm (bạn cũng có thể bật GitHub Pages trên kho nếu muốn tự lưu trữ tĩnh).

Mỗi lần đẩy tạo một commit mới trong kho GitHub của bạn.

## Lịch sử phiên bản cục bộ

NavSlides Editor quản lý lịch sử phiên bản cục bộ cho mỗi bài trình chiếu (`server/data/history/<id>/`, tối đa 50 snapshot mỗi bài) thông qua **snapshot đặt tên thủ công**:

- Mở **File → History → Version History** (hoặc **File → Version History**).
- Nhập tên tùy chọn và nhấn **Save** để tạo một snapshot tại thời điểm hiện tại (hệ thống không tự động chụp mỗi lần lưu và không kéo commit từ GitHub).
- Nhấp **Restore** trên bất kỳ snapshot nào để khôi phục (trạng thái hiện tại sẽ được sao lưu thành một snapshot dự phòng trước khi ghi đè) hoặc nhấn xóa từng snapshot riêng lẻ.

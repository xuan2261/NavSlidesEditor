# Video & Âm Thanh

## Video

### Từ một URL

1. Chọn **Insert → Media → Add video from URL** (biểu tượng Video trên dải lệnh).
2. Dán URL video (HTTP(S), đường dẫn dự án, đường dẫn tải lên hoặc data URL — hỗ trợ MP4, WebM, Ogg).
3. Phần tử video xuất hiện trên slide với các điều khiển phát.

### Bằng cách tải lên

1. Chọn **Insert → Media → Audio / Upload** trên dải lệnh (hoặc chọn tệp có sẵn từ **Open media library** / **Open file browser**).
2. Chọn tệp video (`video/*`) hoặc âm thanh (`audio/*`) từ máy tính của bạn.
3. Tệp được tải lên máy chủ và nhúng vào slide.

### Thuộc tính phát và hiển thị

Chọn phần tử video để cấu hình trong **Properties Panel** bên phải:

- **Source URL** — chỉnh sửa trực tiếp đường dẫn nguồn của media.
- **Poster Image URL** — hình ảnh thu nhỏ hiển thị trước khi bắt đầu phát.
- **Object Fit** — chọn cách khung hình vừa với phần tử: `contain`, `cover`, `fill`, hoặc `none`.
- **Start Time / End Time** — cắt khoảng thời lượng phát theo giây (bước `0.1`; đặt `End Time = 0` để phát đến hết tệp).
- **Playback Speed** — chỉnh tốc độ phát từ `0.25x` đến `4x` (bước `0.25`).
- **Volume** — đặt âm lượng mặc định từ `0` đến `1` (bước `0.05`).
- **Show controls** — hiện/ẩn thanh điều khiển phát.
- **Autoplay** — bắt đầu phát khi slide trở nên hoạt động.
- **Loop** — phát lặp lại khi kết thúc.
- **Muted** — bắt đầu ở trạng thái tắt tiếng (bắt buộc cho tự động phát trên hầu hết trình duyệt).

::: tip
Để tự động phát hoạt động ở hầu hết các trình duyệt, bạn cũng cần bật **Muted**. Các trình duyệt chặn tự động phát khi chưa tắt tiếng để ngăn âm thanh không mong muốn.
:::

## Âm thanh

1. Chọn **Insert → Media → Audio / Upload** trên dải lệnh để tải lên tệp âm thanh từ máy tính (hoặc chọn từ **Open media library** / **Open file browser**).
2. Bạn cũng có thể chỉnh trực tiếp **Source URL** trong bảng thuộc tính bên phải.
3. Một phần tử trình phát âm thanh xuất hiện trên slide.

Phần tử âm thanh hỗ trợ đầy đủ **Start Time / End Time**, **Playback Speed** (`0.25x–4x`), **Volume** (`0–1`), cùng các tùy chọn **Show controls**, **Autoplay**, **Loop**, và **Muted**.

## Trợ năng (Accessibility) cho Video & Âm thanh

Cả phần tử Video và Âm thanh đều có mục **Accessibility** trong bảng thuộc tính bên phải:

- **Transcript** (Bản ghi lời) — nhập toàn bộ nội dung văn bản của bài nói hoặc âm thanh.
- **Audio description** (Mô tả âm thanh) — mô tả bằng văn bản cho các nội dung hình ảnh quan trọng.
- **Caption tracks** (Phụ đề / Captions) — nhấn **Add track** để gắn tệp phụ đề WebVTT (HTTP(S), đường dẫn dự án hoặc base64 WebVTT), đặt **Language**, **Label**, loại (`captions`, `subtitles`, `descriptions`, `chapters`, `metadata`), sắp xếp thứ tự (`Up` / `Down`) và chọn **Default track**.

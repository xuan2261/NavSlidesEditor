# Biên soạn có hỗ trợ AI

NavSlides Editor bộc lộ một **nhà cung cấp AI** dạng cắm-thêm qua nhóm route `/api/ai` (`POST /api/ai/test-connection`, `POST /api/ai/rewrite`, `POST /api/ai/generate-outline`, `POST /api/ai/translate`) để tạo dàn ý, tinh chỉnh văn bản và dịch nội dung slide trực tiếp từ trình soạn thảo.

## Chức năng

- **Tạo dàn ý bài trình chiếu** (`/api/ai/generate-outline`) từ một chủ đề hoặc câu lệnh (client sau đó dựng các slide cục bộ từ dàn ý)
- **Viết lại** (`/api/ai/rewrite`) văn bản đã chọn để phù hợp giọng điệu, độ dài hoặc sửa lỗi ngữ pháp
- **Dịch** (`/api/ai/translate`) nội dung văn bản trên slide sang ngôn ngữ đích
- **Kiểm tra kết nối** (`/api/ai/test-connection`) tới nhà cung cấp AI đã nhập trước khi lưu

::: tip Design Ideas (phi AI)
Bảng **Design Ideas** gợi ý bố cục và giao diện dựa trên quy tắc heuristic cục bộ (hoàn toàn **phi AI**), không gọi tới `/api/ai` hay dịch vụ AI bên ngoài.
:::

## Cấu hình và bảo vệ endpoint

Nhà cung cấp AI (`openai`, `gemini`, hoặc `custom` tương thích OpenAI), API key, model và endpoint tùy chỉnh được cấu hình trong giao diện **Settings → AI Configuration** và lưu vào tệp `settings.json` trong `server/data/` — **không** cấu hình qua biến môi trường. Biến môi trường AI duy nhất được hỗ trợ là `NAVSLIDES_AI_TIMEOUT_MS` để chỉnh thời gian chờ request gọi AI (mặc định 30 giây).

Khi dùng endpoint tùy chỉnh (`custom`), bộ bảo vệ phía máy chủ (`server/services/ai-endpoint-guard.js`) kiểm tra chống SSRF và DNS-rebinding (ghim kết nối vào địa chỉ IP đã xác thực), **chặn hoàn toàn** `localhost`, `*.localhost`, các địa chỉ loopback và dải IP nội bộ/riêng tư — do đó **không hỗ trợ** các mô hình chạy cục bộ trên `localhost` hay mạng nội bộ.

Các route `/api/ai` chỉ áp dụng giới hạn tần suất (rate limit) chung của `/api/` trong `server/index.js`; NavSlides không có cấu hình hạn mức hay ngân sách AI riêng.

## Quan điểm về quyền riêng tư

Các lệnh gọi AI là tùy chọn theo từng hành động — không có nội dung slide nào rời khỏi máy chủ trừ khi người dùng nhấp một nút AI. Điều này quan trọng đối với các phiên bản tự lưu trữ xử lý tài liệu nhạy cảm.

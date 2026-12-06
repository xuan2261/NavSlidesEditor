# Chế độ Game

Biến bất kỳ bộ slide nào thành một hoạt động tương tác với khán giả. Chế độ Game tái sử dụng bộ máy slide để kết xuất game trong khi một phòng Socket.IO riêng thu thập đầu vào của người chơi, theo dõi điểm số và hiển thị bảng xếp hạng.

## Các loại game

NavSlides đi kèm **20 loại phần tử game tương tác** (11 trò chơi hỗ trợ chế độ trực tiếp nhiều người chơi và 9 trò chơi chạy cục bộ tại lớp học):

### Trò chơi hỗ trợ trực tiếp (11 loại)

| Game                | Mã loại         | Chức năng                                                                   |
| ------------------- | --------------- | --------------------------------------------------------------------------- |
| Name Picker         | `name-picker`   | Bộ chọn ngẫu nhiên kiểu vòng quay hoặc xúc xắc (gọi tên ngẫu nhiên)         |
| Hot Potato Quiz     | `hot-potato`    | Chuyền câu hỏi tính giờ với bảng xếp hạng tùy chọn                          |
| Jeopardy            | `jeopardy`      | Bảng chủ đề theo đội với các giá trị điểm và ô cược Daily Double            |
| Four Corners        | `four-corners`  | Người chơi chọn một trong bốn đáp án/góc với chế độ loại trực tiếp tùy chọn |
| Relay Race          | `relay-race`    | Đua theo đội qua một bộ câu hỏi chia theo vòng                              |
| Trivia Championship | `trivia-champ`  | Đố vui nhiều vòng với vòng chớp nhoáng (lightning) và jackpot               |
| Scattergories       | `scattergories` | Động não theo chủ đề tính giờ, chấm điểm dựa trên đáp án độc nhất           |
| Live Poll           | `poll`          | Thăm dò ý kiến do người trình bày điều khiển với kết quả tổng hợp công khai |
| Word Cloud          | `word-cloud`    | Tổng hợp phản hồi của khán giả thành đám mây từ khóa                        |
| Matching            | `matching`      | Hoạt động ghép cặp khái niệm                                                |
| Quiz                | `quiz`          | Bài kiểm tra tương tác với trộn câu hỏi, giới hạn lượt thử và hiển thị điểm |

### Trò chơi lớp học cục bộ (9 loại)

| Game                                | Mã loại       | Chức năng                                                                                                                                                                                                                                                                                           |
| ----------------------------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lucky Wheel                         | `lucky-wheel` | Vòng quay may mắn có trọng số và tùy chọn loại bỏ sau khi quay                                                                                                                                                                                                                                      |
| Countdown                           | `countdown`   | Đồng hồ đếm ngược hiển thị ngay trên slide với thông điệp hết giờ                                                                                                                                                                                                                                   |
| Scoreboard                          | `scoreboard`  | Bảng điểm nhiều đội với bước cộng/trừ và ràng buộc biến                                                                                                                                                                                                                                             |
| Memory                              | `memory`      | Trò chơi lật thẻ ghi nhớ ghép cặp                                                                                                                                                                                                                                                                   |
| Flashcards                          | `flashcards`  | Bộ thẻ học tập hai mặt có thể xáo trộn                                                                                                                                                                                                                                                              |
| Sorting                             | `sorting`     | Kéo-thả phân loại mục vào đúng nhóm                                                                                                                                                                                                                                                                 |
| Crossword                           | `crossword`   | Ô chữ tương tác theo lưới hàng và cột                                                                                                                                                                                                                                                               |
| Word Search                         | `word-search` | Tìm từ ẩn theo nhiều hướng trong bảng chữ cái                                                                                                                                                                                                                                                       |
| **Duel Quiz** _(mới trong v1.18.0)_ | `duel-quiz`   | Đấu trường đối kháng 2 đội với thanh máu HP, hệ số sát thương combo (`Double Strike` / `Triple Strike`), màn hình giải thích bắt buộc, vòng hồi kết đột tử (Sudden Death) từ ngân hàng câu hỏi dự phòng, tùy chọn phụ lục PDF/PPTX (`includeAppendix`) và mẫu dựng sẵn `digi-logic-gates-duel-quiz` |

### Duel Quiz (`duel-quiz`, mới trong v1.18.0)

**Duel Quiz** là trò chơi đối kháng 2 đội theo lượt chạy cục bộ dành cho ôn tập trên lớp:

- **Cấu trúc câu hỏi**: từ 4 đến 20 câu trắc nghiệm một lựa chọn (4 phương án), mỗi câu kèm lời giải thích bắt buộc hiển thị ở pha `REVEAL`, cùng tối đa 5 câu dự phòng cho vòng hồi kết đột tử (Sudden Death) khi hòa điểm.
- **Sát thương & combo**: câu hỏi khó tùy chọn gây sát thương gấp `×1.5`, và trả lời đúng liên tiếp kích hoạt chuỗi combo (`Double Strike` từ 2 câu, `Triple Strike` từ 3 câu, `Nx Strike` trở lên).
- **Đội chơi & giao diện**: 2 đội tùy chỉnh với 4 avatar SVG (`svg:knight-a`, `svg:knight-b`, `svg:mech-a`, `svg:mech-b`), giao diện `blueprint` hoặc `neutral`, trình hướng dẫn tạo 3 bước và mẫu dựng sẵn `digi-logic-gates-duel-quiz`.
- **Phím tắt**: `1`–`4` chọn đáp án trong pha `QUESTION`, `Space` tạm dừng/tiếp tục đồng hồ, `Enter` chuyển pha (`SETUP` → `INTRO` → `TURN_START` → `QUESTION` → `REVEAL` → `ATTACK` → `GAME_OVER` / `SUMMARY`), và `Escape` thoát tiêu điểm.
- **Phụ lục in ấn**: bật `includeAppendix` để đính kèm các slide câu hỏi vào bản xuất PDF và PPTX dựng lại (tùy chọn **Include answers in PDF / reconstructed PPTX** sẽ hiển thị thêm đáp án đúng và giải thích cho giáo viên).

Một game chỉ là một **loại phần tử** khác mà bạn chèn lên slide, nên một bài trình chiếu có sẵn có thể được nâng lên thành game mà không cần biên soạn một tệp riêng.

## Vai trò

- **Người chủ trì (host) / người trình bày**: chạy bộ slide và điều khiển game bằng phím tắt người trình bày (HUD, bộ đếm giờ, hiện đáp án, bảng xếp hạng, tạm dừng, chọn đội)
- **Người chơi**: tham gia từ trang dành riêng cho người chơi tại `/player/:slideId/:elementId` hoặc `/game/join` bằng mã game và biệt danh, rồi trả lời từ thiết bị của mình

## Khi nào nên dùng

- Bài giảng và workshop nơi bạn muốn kiểm tra mức độ hiểu bài nhanh
- Các phiên hội nghị nơi bạn muốn thu thập ý kiến khán giả
- Hoạt động trong lớp học không cần đến một LMS nặng nề

Trạng thái game và điểm số được xử lý qua namespace `/games` của Socket.IO trên đường dẫn `/ws` (`server/services/game-socket-handler.js`), tách biệt với các phòng trình chiếu trực tiếp.

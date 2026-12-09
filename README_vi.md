# NavSlides Editor

[![CI](https://github.com/xuan2261/NavSlidesEditor/actions/workflows/github-actions-ci-pipeline-lint-unit-coverage-e2e-load-smoke.yml/badge.svg?branch=main)](https://github.com/xuan2261/NavSlidesEditor/actions/workflows/github-actions-ci-pipeline-lint-unit-coverage-e2e-load-smoke.yml)
[![Latest release](https://img.shields.io/github/v/release/xuan2261/NavSlidesEditor?display_name=tag)](https://github.com/xuan2261/NavSlidesEditor/releases/latest)
[![License](https://img.shields.io/github/license/xuan2261/NavSlidesEditor)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/xuan2261/NavSlidesEditor?style=flat)](https://github.com/xuan2261/NavSlidesEditor/stargazers)
[![GitHub forks](https://img.shields.io/github/forks/xuan2261/NavSlidesEditor?style=flat)](https://github.com/xuan2261/NavSlidesEditor/forks)

Trình soạn thảo bài trình chiếu WYSIWYG tự lưu trữ, xây dựng trên nền [reveal.js](https://revealjs.com/). Soạn thảo, trình chiếu và phát trực tiếp slide ngay trên trình duyệt — không tài khoản, không đám mây, không theo dõi. Đồng thời hỗ trợ đóng gói thành ứng dụng desktop độc lập qua Electron.

Phiên bản package trong mã nguồn là **1.20.0**, do [package.json](package.json) quản lý. [runtime-versions.json](runtime-versions.json) quản lý riêng các phiên bản runtime và toolchain được khóa. Phiên bản package không tự chứng minh trạng thái qualification hay phát hành; xem artifact công bố tại [Releases](https://github.com/xuan2261/NavSlidesEditor/releases).

<p align="center">
  <img src="website/public/img/editor-empty.png" alt="Không gian làm việc NavSlides Editor gồm ribbon, danh sách slide, canvas và bảng thuộc tính" width="100%">
</p>

<p align="center">
  <a href="#vì-sao-chọn-navslides">Vì sao chọn NavSlides</a> ·
  <a href="#cài-đặt--bắt-đầu-nhanh">Cài đặt nhanh</a> ·
  <a href="#tham-quan-giao-diện">Tham quan giao diện</a> ·
  <a href="#tài-liệu">Tài liệu</a> ·
  <a href="#duy-trì-mã-nguồn-mở">Duy trì</a> ·
  <a href="#tính-năng">Tính năng</a> ·
  <a href="#đóng-góp">Đóng góp</a>
</p>

## Vì sao chọn NavSlides

Hầu hết công cụ làm slide đều phải đánh đổi quyền riêng tư, khả năng soạn nội dung kỹ thuật hoặc quyền kiểm soát triển khai. NavSlides mang lại lựa chọn mã nguồn mở chạy trên trình duyệt đáp ứng cả ba:

- **Làm chủ dữ liệu cục bộ** — bài thuyết trình nằm ngay trên hệ thống tệp của người vận hành; mặc định không cần tài khoản NavSlides, dịch vụ đám mây hay telemetry.
- **Soạn thảo kỹ thuật chuyên sâu** — mã nguồn, Markdown, LaTeX/TikZ, biểu đồ, sơ đồ, HTML nhúng, đa phương tiện và phần tử tương tác nằm cùng một slide.
- **Phân phối linh hoạt** — chạy trực tiếp trên trình duyệt, phát sóng cho người xem theo thời gian thực, hoặc xuất sang HTML, HTML ngoại tuyến, PDF, PPTX và gói dự án `.navslides`.
- **Nhiều phương thức triển khai** — cùng một mã nguồn chạy qua Docker, Node.js hoặc gói ứng dụng desktop Electron.

Đối tượng sử dụng chính gồm giảng viên, nhà nghiên cứu, sinh viên, diễn giả kỹ thuật và người ưu tiên quyền riêng tư. Phạm vi được giữ rõ ràng: NavSlides là trình soạn thảo tự lưu trữ cho **một người dùng** (single-user), không phải SaaS đa người thuê hay dịch vụ cộng tác thời gian thực trên cùng tệp. Hệ thống hỗ trợ đúng một tiến trình máy chủ; không hỗ trợ worker ngang, cluster mode hay phân tách tenant. Triển khai ra Internet bắt buộc phải đặt sau lớp xác thực bên ngoài nêu tại [Mô hình bảo mật](#mô-hình-bảo-mật) và [hướng dẫn triển khai](docs/deployment-guide.md).

## Cài đặt & bắt đầu nhanh

### Docker (khuyên dùng cho server)

Yêu cầu Docker 20.10+ và Docker Compose v2+.

**Khuyến cáo rủi ro bảo mật container cho v1.20.0:** người vận hành đã chấp nhận các phát hiện Trivy mức HIGH/CRITICAL ở chế độ _khuyến cáo_ (`user-risk-accepted`) cho triển khai riêng, một người dùng. Đây không phải chứng nhận vượt qua quét bảo mật container. Trước khi triển khai, kiểm tra `container-trivy.json`, `container-sbom.spdx.json` và `container-supply-chain-receipt.json` đi kèm image; không công khai dịch vụ trực tiếp ra Internet.

```bash
git clone https://github.com/xuan2261/NavSlidesEditor.git && cd NavSlidesEditor
docker compose up -d
```

Mở `http://127.0.0.1:3002` theo mặc định. Container lắng nghe trên `0.0.0.0` bên trong nhưng chỉ publish ra loopback của máy chủ trừ khi đặt `NAVSLIDES_PUBLISH_HOST`. Dùng `docker compose logs -f` để xem log, hoặc `docker compose up -d --build` sau khi cập nhật mã nguồn. Image chạy với non-root UID/GID cố định `10001:10001`; Compose chỉ báo healthy sau khi `GET /health/ready` xác nhận lưu trữ, quyền sở hữu gói và phục hồi khởi động.

Đổi cổng bằng cách chỉnh `docker-compose.yml` và giữ biến loopback:

```yaml
ports:
  - '${NAVSLIDES_PUBLISH_HOST:-127.0.0.1}:8080:3002'
```

### Ứng dụng Desktop (Electron)

Theo chính sách phát hành `release-target-policy-v5` ([`config/release-target-policy.json`](config/release-target-policy.json)), sản phẩm công khai cho **`v1.20.0`** gồm image Docker build sẵn (kèm khuyến cáo bảo mật container ở chế độ `user-risk-accepted`) và bộ cài Windows NSIS cùng bản portable (`NavSlides Editor Setup 1.20.0.exe` và `NavSlides Editor 1.20.0.exe`) phát hành trên [Releases](https://github.com/xuan2261/NavSlidesEditor/releases). Ký số Authenticode trên Windows là **tùy chọn**: khi biến `WINDOWS_SIGNING_*` không được cấu hình, bản build phát hành ở chế độ `authenticode-unsigned` kèm thông báo công khai, đối chiếu SHA-256 và chứng thực SLSA provenance (`gh attestation verify`).

Các cổng kiểm chứng vật lý Windows OfficeCLI (`officecli-physical`) và Microsoft PowerPoint visual-oracle G5 (`fidelity-powerpoint`) **không được chọn** (`not-selected`) cho `v1.20.0`: nhập/xuất PPTX chỉ được kiểm chứng bởi bộ corpus importer tự động trên Linux và bộ kiểm thử trình duyệt, không tuyên bố tương thích pixel-perfect với PowerPoint. Xem chi tiết tại [hướng dẫn phát hành](docs/deployment-guide.md#release).

Gói desktop Linux và macOS vẫn là bản build từ mã nguồn tại máy (`not-selected` trong luồng phát hành tự động); bản Windows cũng có thể build cục bộ bằng Node.js `>=22.22.2`, `>=24.15.0` hoặc `>=26`:

```bash
git clone https://github.com/xuan2261/NavSlidesEditor.git && cd NavSlidesEditor && npm install
npm run electron:build:linux   # → dist-electron/ (.AppImage + .deb)
npm run electron:build:mac     # → dist-electron/ (.zip)
npm run electron:build:win     # → dist-electron/ (.exe installer + bản portable)
npm run electron:dev           # chạy chế độ phát triển
```

Cài đặt bản build cục bộ trên Linux (sau khi chạy `npm run electron:build:linux`):

```bash
sudo dpkg -i dist-electron/navslides-editor_1.20.0_amd64.deb
chmod +x dist-electron/NavSlides\ Editor-1.20.0.AppImage && ./dist-electron/NavSlides\ Editor-1.20.0.AppImage
```

Dữ liệu desktop lưu tại `~/.config/NavSlides Editor/` trên Linux, `~/Library/Application Support/NavSlides Editor/` trên macOS và `%APPDATA%/NavSlides Editor/` trên Windows.

### Chạy bằng Node.js từ mã nguồn

Yêu cầu Node.js `>=22.22.2`, `>=24.15.0` hoặc `>=26` và npm. CI/container dùng Node.js 22.23.3 trên Debian Trixie Slim (image production bỏ npm khỏi runtime cuối).

```bash
git clone https://github.com/xuan2261/NavSlidesEditor.git && cd NavSlidesEditor && npm install
npm run dev
```

Chế độ dev chạy Vite tại `http://localhost:5173` (proxy `/api`, `/share`, `/uploads`, `/vendor`, `/ws` sang Express cổng `3002`). Cho môi trường production cục bộ:

```bash
npm run build   # biên dịch React → client/dist/
npm start       # phục vụ client/dist/ + API tại cổng 3002 (hoặc PORT=8080 npm start)
```

### Tạo bài thuyết trình đầu tiên

1. Mở trang chủ (dashboard) và chọn **New Presentation**.
2. Bắt đầu từ slide trống hoặc chọn một trong **89 mẫu dựng sẵn** (templates).
3. Nhấp vào hộp văn bản để chỉnh trực tiếp; dùng tab **Home** và tab ngữ cảnh **Format** để định dạng.
4. Thêm slide hoặc phần tử từ tab **Insert**. Thay đổi được tự động lưu sau độ trễ ngắn.
5. Chọn **Present**, **Share** hoặc **File → Export** khi sẵn sàng.

## Tham quan giao diện

<table>
  <tr>
    <td width="50%">
      <img src="website/public/img/home-dashboard.png" alt="Trang chủ NavSlides Editor với danh sách bài thuyết trình, mẫu và nút nhập tệp">
      <br><sub><strong>Trang chủ:</strong> tạo mới, nhập PPTX/PDF/Markdown/.navslides, quản lý và mở lại bài thuyết trình.</sub>
    </td>
    <td width="50%">
      <img src="website/public/img/editor-chart-element.png" alt="Chỉnh sửa biểu đồ cột trong NavSlides Editor">
      <br><sub><strong>Soạn thảo trực quan:</strong> làm việc với biểu đồ, theme, thiết lập slide và ghi chú diễn giả trên cùng màn hình.</sub>
    </td>
  </tr>
  <tr>
    <td colspan="2">
      <img src="website/public/img/editor-code-element.png" alt="Khối mã JavaScript có tô sáng cú pháp trong NavSlides Editor">
      <br><sub><strong>Nội dung kỹ thuật:</strong> kết hợp mã nguồn có highlight, LaTeX, TikZ, bảng, đa phương tiện và sơ đồ với nội dung slide thông thường.</sub>
    </td>
  </tr>
</table>

## Tài liệu

| Tài liệu     | English                                                                                                | Tiếng Việt                                                                                             |
| ------------ | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Bắt đầu      | [Getting Started](https://xuan2261.github.io/NavSlidesEditor/guide/getting-started)                    | [Bắt đầu](https://xuan2261.github.io/NavSlidesEditor/vi/guide/getting-started)                         |
| Cài đặt      | [Installation Guide](https://xuan2261.github.io/NavSlidesEditor/guide/installation)                    | [Hướng dẫn cài đặt](https://xuan2261.github.io/NavSlidesEditor/vi/guide/installation)                  |
| Bài đầu tiên | [First Presentation Tutorial](https://xuan2261.github.io/NavSlidesEditor/tutorials/first-presentation) | [Bài trình chiếu đầu tiên](https://xuan2261.github.io/NavSlidesEditor/vi/tutorials/first-presentation) |
| Phím tắt     | [Keyboard Shortcuts](https://xuan2261.github.io/NavSlidesEditor/guide/keyboard-shortcuts)              | [Phím tắt](https://xuan2261.github.io/NavSlidesEditor/vi/guide/keyboard-shortcuts)                     |

Điều hướng dành cho người bảo trì & AI: [mục tiêu dự án](docs/project-overview-pdr.md), [kiến trúc hệ thống](docs/system-architecture.md), [chuẩn mã nguồn](docs/code-standards.md), [triển khai & phát hành](docs/deployment-guide.md), [giới hạn xuất/nhập](docs/export-fidelity-and-limits.md), cùng [lộ trình](docs/project-roadmap.md) và [changelog](docs/project-changelog.md).

## Duy trì mã nguồn mở

NavSlides là dự án công khai theo giấy phép [AGPL-3.0](https://www.gnu.org/licenses/agpl-3.0.en.html), được bảo trì bởi [@xuan2261](https://github.com/xuan2261). Mọi bản phát hành, quy trình kiểm chứng, quyết định kiến trúc và giới hạn đã biết đều được lưu công khai ngay trong kho mã.

| Hạng mục duy trì                       | Nguồn đối chiếu                                                                                                                                                                   |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mã nguồn & giấy phép copyleft          | [Repository](https://github.com/xuan2261/NavSlidesEditor) · [LICENSE](LICENSE)                                                                                                    |
| Lịch sử phát hành & chính sách release | [GitHub Releases](https://github.com/xuan2261/NavSlidesEditor/releases) · [release policy](config/release-target-policy.json) · [release guide](docs/deployment-guide.md#release) |
| Kiểm thử liên tục (CI)                 | [CI workflow](.github/workflows/github-actions-ci-pipeline-lint-unit-coverage-e2e-load-smoke.yml) · [hướng dẫn kiểm thử](#kiểm-thử--hiệu-năng)                                    |
| Kiến trúc & ranh giới tin cậy          | [System architecture](docs/system-architecture.md) · [Mô hình bảo mật](#mô-hình-bảo-mật) · [hướng dẫn triển khai](docs/deployment-guide.md)                                       |
| Lộ trình & thay đổi                    | [Roadmap](docs/project-roadmap.md) · [changelog](docs/project-changelog.md)                                                                                                       |

## Tính năng

### Chỉnh sửa (Editing)

- **Soạn thảo WYSIWYG** — nhấp và gõ trực tiếp trên slide với TipTap rich text
- **Giao diện dải lệnh (Ribbon UI)** — các tab `Home / Insert / Design / Transitions / Animations / View` thay thế thanh công cụ cũ; ghi nhớ tab đang mở (`Ctrl+Alt+R` để ẩn/hiện). Độ rộng hẹp gom nhóm phụ vào menu **More**
- **Tab ngữ cảnh `Format`** — tự hiện khi chọn phần tử và đổi tên theo loại đối tượng (`Shape Format / Picture Format / Table Design / Chart Design / Code / Media`), tự ẩn khi bỏ chọn
- **Thanh trạng thái kiểu PowerPoint** — thanh trượt zoom kèm `− / + / Fit`, vị trí slide (`Slide X / Y`), nút chuyển chế độ `Normal / Slide Sorter / Present` đồng bộ một trạng thái zoom duy nhất
- **Bố cục thích ứng & Slide Navigator chuẩn truy cập** — giữ canvas làm trung tâm trên mọi kích thước; thanh slide neo từ 1024 px, bảng `Properties / Design Ideas` neo trên màn hình rộng hoặc mở dạng overlay ở màn hình nhỏ
- **Định dạng phong phú** — tiêu đề, đậm/nghiêng/gạch chân/gạch ngang, màu chữ, highlight, họ chữ, cỡ chữ, độ đậm (`font weight`), giãn dòng (`line height`), căn lề, danh sách, bảng, khối mã, liên kết, ảnh, công thức toán nội tuyến (`inline math`)
- **Chọn nhiều & Nhóm** — giữ `Shift` để chọn nhiều phần tử; nhóm/bỏ nhóm (`Ctrl+G` / `Ctrl+Shift+G`), căn lề/phân bố đều, xoay góc tự do hoặc bám mốc 15° (`Shift`)
- **Đường gióng thông minh & thước đo** — căn chỉnh 6 px theo mép phần tử hoặc tâm canvas; kéo đường gióng cố định từ thước pixel (nhấp đúp đường gióng để xóa)
- **Kiểm soát đối tượng & bo góc** — khóa vị trí, đổi thứ tự z-order, đổ bóng, giữ tỷ lệ khung hình (`Shift`), bo góc ảnh & khối mã
- **Tìm & thay thế (`Ctrl+F`)** — tìm trên mọi slide có phân biệt hoa/thường, điều hướng kết quả, thay thế một hoặc tất cả
- **Hoàn tác / làm lại (`Ctrl+Z` / `Ctrl+Y`)** — lịch sử tối đa 50 bước; **Clipboard** (`Ctrl+C/X/V`, `Ctrl+D`)
- **Tự động lưu & Bảng lệnh** — auto-save mỗi 1.5 giây kèm `Ctrl+S` lưu ngay và nút `Retry` khi lỗi mạng; **Command Palette (`Ctrl+K`)** tra cứu nhanh lệnh
- **Hỗ trợ bút & cảm ứng** — chuột, bút và cảm ứng dùng chung Pointer Events; hỗ trợ chụm 2 ngón phóng to/thu nhỏ trên tablet và trackpad
- **Tiện ích bổ sung** — giao diện trình chiếu mờ còn 15% khi rảnh, tour hướng dẫn onboarding (React-Joyride), nhấp chuột phải ảnh/video để **Copy URL**

### Loại phần tử (19 Element Types)

NavSlides Editor có đúng **19 loại phần tử chuẩn** trong [`ELEMENT_DEFAULTS`](client/src/data/element-defaults.js) (dải lệnh Insert hiển thị hơn 30 nút vì hình khối, gói ký hiệu kỹ thuật và 20 biến thể game mở các biến thể con của phần tử gốc):

1. `text` — văn bản phong phú TipTap (kèm công thức toán nội tuyến `inline math`)
2. `image` — tải lên hoặc URL, crop, pan, bộ lọc, bo góc, lật ảnh và siêu dữ liệu trợ năng (alt text, ảnh trang trí, mô tả dài)
3. `shape` — 15 hình khối vector thuộc 4 nhóm (Hình học, Điều hướng, Tự nhiên, 3D) tùy chỉnh tô/viền/độ mờ/bo góc
4. `code` — tô sáng cú pháp với 10 theme và 24 ngôn ngữ, hỗ trợ bo góc và chế độ Walkthrough
5. `latex` — khối toán LaTeX và sơ đồ TikZ qua KaTeX + TikZJax kèm modal chia đôi xem trước trực tiếp
6. `html` — nhúng HTML/CSS/JS hoặc D3 cô lập trong iframe sandbox (gồm các preset tương tác offline như Ray Optics, Image Compare, Music Notation, Gantt Mermaid và sơ đồ Neural Network)
7. `markdown` — soạn Markdown và render thành HTML định dạng sẵn
8. `chart` — 6 loại biểu đồ Chart.js (`bar`, `line`, `pie`, `doughnut`, `radar`, `polar area`) chỉnh sửa ngay trong Properties
9. `video` — phát qua URL hoặc tải lên với cắt đầu/cuối, tốc độ phát, phụ đề/track trợ năng
10. `audio` — âm thanh qua URL hoặc tải lên kèm cắt đoạn, tốc độ phát, bản ghi lời (transcript)
11. `table` — bảng kéo đổi kích thước, sửa trực tiếp trên ô, hỗ trợ rich text hỗn hợp và gộp/tách ô (`mergedCells`)
12. `qrcode` — tạo mã QR từ URL hoặc văn bản bất kỳ
13. `icon` — 3,448 biểu tượng vector tìm kiếm được, đổi màu tô/nét tự do
14. `callout` — vòng tròn đánh số chú thích tùy chỉnh màu và kích thước
15. `drawing` — bản vẽ vector theo dữ liệu đường dẫn SVG (chỉnh sửa mảng path trong Properties Panel)
16. `line` — đường nối thẳng/cong kèm mũi tên và cơ chế Smart Connector gắn vào phần tử cùng slide
17. `svg` — mã SVG nội tuyến có lọc an toàn và ghi đè màu tô/viền
18. `timeline` — phần tử dòng thời gian hiển thị sự kiện theo mốc
19. `game` — **20 biến thể game tương tác chuẩn** ([`game-registry.js`](shared/src/education/game-registry.js)): **11 trò chơi hỗ trợ trực tiếp** (`name-picker`, `hot-potato`, `jeopardy`, `four-corners`, `relay-race`, `trivia-champ`, `scattergories`, `poll`, `word-cloud`, `matching`, `quiz`) và **9 trò chơi chỉ chạy cục bộ** (`lucky-wheel`, `countdown`, `scoreboard`, `memory`, `flashcards`, `sorting`, `crossword`, `word-search` và **`duel-quiz`** — đấu trắc nghiệm 2 đội HP/combo/hồi kết đột tử trong v1.18.0)

_Action/Hotspot là siêu dữ liệu gắn trên phần tử gốc và Smart Connector mở rộng `line`, không tính là loại phần tử riêng._

### Slide & Bố cục

- **35 bố cục (layouts)** thuộc 6 nhóm (`basic`, `content`, `layout`, `data`, `structure`, `ending`) kèm layout masters tái sử dụng
- **89 mẫu dựng sẵn (built-in templates)** trọn bộ trong [built-in-templates.json](server/data/built-in-templates.json), gồm mô phỏng STEM tương tác, bài giảng học thuật và bộ `digi-logic-gates-duel-quiz`
- **Slide dọc (vertical / child slides)** hạng nhất — tạo, chọn, sửa và xuất trực tiếp từ Slide Panel
- **Nền từng slide** — màu đơn sắc, gradient CSS, ảnh hoặc **8 nền FX động** (`type: 'fx'`)
- **Hoạt ảnh Fragment** — 13 hiệu ứng reveal.js với trình chỉnh sửa tiến trình (Animation Timeline) và modal xem trước
- **Khác** — bật/tắt số trang theo slide, slide ẩn, hệ thống footer (`Basic` / `Sequence`), và cài đặt trình chiếu toàn cục (`Auto-slide`, `Loop`, chế độ điều hướng)

### Trình chiếu trực tiếp (Live Presentation)

Phát sóng theo thời gian thực qua Socket.IO (path `/ws`, namespace mặc định `/`) kèm token năng lực cấp từ máy chủ: chế độ **diễn giả** (`/speaker/:roomCode` với ghi chú, slide kế tiếp, đồng hồ), **điều khiển từ xa** (`/remote/:roomCode`), **người xem** (`/live/:roomCode`), công cụ chú thích đồng bộ trực tiếp và lưu lại khi vào lại (bút vẽ, con trỏ laser, bút tô sáng, xóa), màn đen/trắng (`B` / `W`), hẹn giờ chung và điều hướng kiểu PowerPoint. Token đặc quyền truyền qua URL fragment (không gửi lên HTTP request) hoặc header `Authorization: Bearer`.

### Chế độ trò chơi (Game Mode)

Toàn bộ **20 biến thể game chuẩn** đều chơi được cục bộ ngay khi thuyết trình; **11 biến thể** hỗ trợ phòng chơi trực tiếp qua namespace `/games` với trang tham gia cho người chơi (`/player/:slideId/:elementId` hoặc `/game/join`), bảng xếp hạng, tính điểm và phím tắt điều khiển (`G`, `Space`, `Enter`, `R`, `L`, `P`, `+`/`-`). **`Duel Quiz`** (`duel-quiz`) hỗ trợ đấu 2 đội cục bộ (HP, sát thương cơ bản, combo _Double Strike_, câu hỏi khó, câu dự phòng hồi kết đột tử và xuất phụ lục PPTX/PDF kèm ghi chú diễn giả). Endpoint `POST /api/games` là ranh giới khởi tạo cục bộ; thao tác tham gia/điều khiển phòng vẫn kiểm tra token năng lực và phiên từ server.

### Công cụ AI

AI copywriter (viết lại nội dung slide), AI outline generator (tạo dàn ý bài thuyết trình từ prompt), AI translate (dịch nội dung slide) và thư viện ảnh/GIF tích hợp Unsplash và Giphy. Kiểm tra kết nối và cấu hình nhà cung cấp (`openai`, `gemini`, `custom`) ngay trong **Settings → AI Configuration** (bị bảo vệ chống SSRF/DNS rebinding bởi `ai-endpoint-guard.js`).

### Giao diện (Themes & Templates)

- **12 theme nền reveal.js** (`black`, `white`, `league`, `beige`, `sky`, `night`, `serif`, `simple`, `solarized`, `blood`, `moon`, `dracula`) và **6 chuyển cảnh** (`none`, `fade`, `slide`, `convex`, `concave`, `zoom`)
- **41 preset thiết kế dựa trên token** thuộc 7 nhóm (`minimal`, `editorial`, `developer`, `corporate`, `creative`, `earthy`, `bold` — gồm `Datum CAD` và `Latent Dark`) trong ThemeGallery hỗ trợ xem live và áp dụng toàn bộ chỉ một bước undo
- **8 nền canvas FX động** (`gradient-blob`, `starfield`, `matrix-rain`, `constellation`, `particle-burst`, `knowledge-graph`, `orbit-ring`, `sparkle-trail`)
- **Design Ideas panel** (gợi ý bố cục + theme bằng heuristic, không dùng AI), mẫu người dùng tự lưu và giao diện Editor Sáng/Tối

### Xuất bản, Nhập tệp & Chia sẻ

- **Trình chiếu (`F5` / `Shift+F5`)**: Reveal.js 6.0.2 toàn màn hình, nhấn `S` mở ghi chú diễn giả
- **Export HTML & Offline HTML**: bản HTML chuẩn dùng runtime `/vendor/reveal.js/dist` cục bộ do manifest quản lý; nút **Export HTML** trên trình soạn thảo xuất gói offline HTML nhúng đủ tài nguyên đã xác minh (báo lỗi nếu thiếu asset bắt buộc; nội dung nhúng ngoài không mặc nhiên hoạt động offline — xem [giới hạn xuất bản](docs/export-fidelity-and-limits.md#revealjs-runtime-contract))
- **Export PDF**: bố cục in một slide mỗi trang, bung toàn bộ fragment
- **Export PPTX**: kết hợp đối tượng PowerPoint chỉnh sửa được + Playwright raster fallback cho thành phần phức tạp; hỗ trợ giữ bản gốc/chỉnh sửa hợp lệ đối với gói đã nhập; cảnh báo rõ cho action trình duyệt, Smart Connector, layout master, alt text và phụ đề media
- **Chia sẻ & Đẩy GitHub & Lưu trữ dự án**: liên kết `/share/:token` có tùy chọn mật khẩu; đẩy lên GitHub kèm `README.md` tự sinh; nhập Markdown; xuất/nhập gói `.navslides` (manifest `v2.0` / tương thích ngược `v1.1`)
- **Nhập PPTX (`pptxtojson`)**: xếp hàng có giới hạn, kiểm tra cấu trúc ZIP, số entry, dung lượng giải nén và CRC32 fail-closed; mặc định chặn URL media ngoài và tắt chuyển đổi EMF/WMF trừ khi quản trị viên cấu hình chính sách tin cậy. Xem [luồng nhập PPTX](docs/pptx-import-fidelity-report.md#current-import-lifecycle-and-evidence) và [chính sách triển khai](docs/deployment-guide.md#pptx-import-policy)

### Đồng bộ đám mây (rclone) & Lịch sử phiên bản

Đồng bộ một bài hoặc toàn bộ lên Proton Drive hay bất kỳ remote rclone nào (Google Drive, S3, v.v.). Bài thông thường tải lên HTML + JSON; bài gốc gói PPTX đính kèm thêm `package/manifest.json` và blob đã kiểm băm để khôi phục nguyên bản. Image Docker tích hợp sẵn rclone `1.75.1`; bản Desktop yêu cầu cài `rclone` riêng trên máy. Hỗ trợ lưu các snapshot đặt tên theo bài thuyết trình để khôi phục hoặc xóa từng bản.

## Dữ liệu & Lưu trữ

Toàn bộ dữ liệu nằm trong `server/data/` (bài thuyết trình, mẫu, token chia sẻ, cấu hình GitHub, cài đặt, thống kê, siêu dữ liệu media, lịch sử snapshot, cấu hình rclone) và `server/uploads/` (tệp đa phương tiện). Docker sử dụng hai named volume `revealjs-data` và `revealjs-uploads`.

Sao lưu đồng thời cả hai volume khi dịch vụ đã dừng bằng `npm run backup:docker`; chỉ khôi phục vào các volume rỗng bằng `npm run restore:docker -- -BackupDirectory <path>`. Xem [hướng dẫn sao lưu/khôi phục Docker](docs/deployment-guide.md#backup-and-restore-docker).

---

## Mô hình bảo mật

NavSlides Editor thiết kế cho một người dùng tự lưu trữ, nơi nội dung lập trình được là tính năng cốt lõi. HTML nhúng, CSS tùy chỉnh, SVG nội tuyến, HTML từ Markdown và HTML reveal.js xuất ra được coi là **nội dung đáng tin cậy của tác giả**.

Tuy nhiên mọi ranh giới tin cậy vẫn phải bảo vệ chặt chẽ:

- Tệp tải lên hoặc gói nhập không tin cậy: SVG tải lên được làm sạch khi upload lẫn khi phục vụ (kể cả tệp cũ) với header sandbox CSP, `nosniff` và same-origin resource policy
- Liên kết chia sẻ công khai không được làm lộ quyền admin/editor
- Phòng ngừa rò rỉ bí mật, path traversal, SSRF, command injection và mất dữ liệu
- `/api/analytics/:id` là route dành riêng cho chủ sở hữu/người soạn thảo: token chia sẻ không ủy quyền truy cập route này và phản hồi che token gốc; khi công khai `/share/:token` qua proxy, luôn giữ `/api/analytics`, các API bài thuyết trình và giao diện soạn thảo sau lớp xác thực bên ngoài

---

## Đẩy lên GitHub

1. Tạo [Fine-grained Personal Access Token](https://github.com/settings/personal-access-tokens/new) với quyền **Contents: Read and write** cho repo đích.
2. Trong editor chọn **File → Publish → Save to GitHub**, nhập `owner`, tên `repo` và `token` → **Save Settings**.
3. Chọn **Push to GitHub** (tùy chọn commit message) để tạo cấu trúc:

```
my-repo/
├── README.md                          ← tự động tạo mục lục liên kết
├── my_first_talk/
│   ├── presentation.html              ← xem được qua preview trình duyệt
│   └── presentation.json              ← dữ liệu gốc
└── another_presentation/
```

---

## Phím tắt

### Trình soạn thảo (Editor)

| Phím tắt                       | Tác dụng                                  |
| ------------------------------ | ----------------------------------------- |
| `Ctrl+Z`                       | Hoàn tác (Undo)                           |
| `Ctrl+Y` / `Ctrl+Shift+Z`      | Làm lại (Redo; `Ctrl+Shift+Z` trong text) |
| `Ctrl+C` / `Ctrl+X` / `Ctrl+V` | Sao chép / cắt / dán phần tử              |
| `Ctrl+D`                       | Nhân bản phần tử                          |
| `Ctrl+A`                       | Chọn tất cả phần tử                       |
| `Ctrl+F`                       | Tìm kiếm & thay thế                       |
| `Ctrl+K`                       | Mở bảng lệnh (Command Palette)            |
| `Ctrl+S`                       | Lưu ngay                                  |
| `Ctrl+M`                       | Chèn slide mới                            |
| `Ctrl+G` / `Ctrl+Shift+G`      | Nhóm / bỏ nhóm phần tử                    |
| `Ctrl+]` / `Ctrl+[`            | Đưa lên trước / đưa ra sau                |
| `Ctrl+0` / `Ctrl++` / `Ctrl+-` | Vừa khung / phóng to / thu nhỏ            |
| `Tab` / `Shift+Tab`            | Chuyển qua lại giữa các phần tử           |
| `Delete` / `Backspace`         | Xóa phần tử đang chọn                     |
| `Escape`                       | Bỏ chọn / thoát sửa / đóng bảng           |
| `Shift+kéo` / `Shift+xoay`     | Giữ tỷ lệ khi resize / bám góc 15°        |
| `Ctrl+Alt+R`                   | Ẩn/hiện dải lệnh Ribbon                   |

### Chế độ trình chiếu (Presentation Mode)

| Phím tắt                     | Tác dụng                               |
| ---------------------------- | -------------------------------------- |
| `F5` / `Shift+F5`            | Trình chiếu từ đầu / từ slide hiện tại |
| `Arrow Left` / `Arrow Right` | Slide trước / slide tiếp theo          |
| `Home` / `End`               | Slide đầu / slide cuối                 |
| `B` / `W`                    | Màn hình đen / màn hình trắng          |
| `Escape`                     | Kết thúc trình chiếu                   |
| `S`                          | Mở chế độ ghi chú diễn giả             |
| `Ctrl+Shift+O`               | Bút vẽ (`Ctrl+P` dành cho in)          |
| `Ctrl+I`                     | Con trỏ laser                          |
| `Y`                          | Bút tô sáng (Highlighter)              |
| `E`                          | Xóa chú thích (Eraser)                 |

### Chế độ trò chơi (Người trình bày)

Chỉ bật các phím được biến thể game đang chạy hỗ trợ.

| Phím tắt  | Tác dụng                       |
| --------- | ------------------------------ |
| `G`       | Bật/tắt thanh HUD              |
| `Space`   | Bắt đầu / dừng bộ đếm          |
| `Enter`   | Câu hỏi hoặc giai đoạn kế tiếp |
| `R`       | Hiện kết quả / đáp án          |
| `L`       | Mở bảng xếp hạng               |
| `P`       | Tạm dừng / tiếp tục đồng hồ    |
| `+` / `-` | Tăng / giảm 10 giây            |

---

## Requirements

Các giá trị trong mã nguồn bên dưới theo [package.json](package.json), [runtime-versions.json](runtime-versions.json), manifest của [server](server/package.json) và [client](client/package.json), cùng [`ELEMENT_DEFAULTS`](client/src/data/element-defaults.js). Đây là phiên bản và số lượng được khai báo, không phải bằng chứng cài đặt, qualification runtime hay phát hành. Package desktop Electron được đóng gói riêng, không thuộc npm workspaces; `website` là workspace thứ tư.

<!-- navslides-facts:start -->

| Fact         | Value                        |
| ------------ | ---------------------------- |
| version      | 1.20.0                       |
| workspaces   | server,client,shared,website |
| node.minimum | 22.22.2                      |
| reveal       | 6.0.2                        |
| tiptap       | 3.35.1                       |
| elements     | 19                           |

<!-- navslides-facts:end -->

| Phương thức  | Yêu cầu                                                     |
| ------------ | ----------------------------------------------------------- |
| Desktop app  | Node.js `>=22.22.2`, `>=24.15.0` hoặc `>=26` (chỉ để build) |
| Docker       | Docker 20.10+ và Docker Compose v2+                         |
| Node.js      | Node.js `>=22.22.2`, `>=24.15.0` hoặc `>=26` và npm         |
| Load Testing | [k6](https://k6.io/docs/get-started/installation/)          |

---

## Kiểm thử & Hiệu năng

Quy trình kiểm tra tiêu chuẩn:

1. Lint, kiểm chứng tài liệu và build:
   ```bash
   npm run lint
   npm run docs:verify
   npm run build
   ```
2. Unit tests (Vitest):
   ```bash
   npm run test
   ```
3. Kiểm thử trình duyệt (Playwright):
   ```bash
   npm run test:e2e
   ```
4. Chỉ số corpus PPTX theo parser:
   ```bash
   npm run test:pptx:corpus-metrics  # `npm run test:corpus` là bí danh tương thích
   npm run test:pptx:best-effort     # kèm smoke kiểm thử trình duyệt
   ```
5. Kiểm chứng importer PPTX gắn manifest (fail-closed trên 11 bộ mẫu chuẩn):
   ```bash
   npm run test:pptx:importer-qualification
   npm run test:pptx:strict          # bí danh cũ
   ```
6. Audit bố cục trên trình duyệt thực & Load tests (`k6`):
   ```bash
   npm run test:pptx:browser-audit
   npm run test:load:api
   npm run test:load:ws
   ```

(Cổng visual oracle với Microsoft PowerPoint `npm run test:pptx:oracle:*` ở trạng thái **không chọn** cho `v1.20.0` theo `release-target-policy-v5`.)

### Quy ước E2E

- Dùng `testPresentation` từ `tests/e2e/fixtures/test-fixtures.js` để tạo/dọn bài thuyết trình tự động.
- Ưu tiên selector `data-testid`; đặt page objects trong `tests/e2e/pages/` với tên kebab-case.
- Chờ theo trạng thái (`expect.poll`, locator assertion, `waitForResponse`), không dùng `waitForTimeout`.

---

## Tech Stack

| Lớp                    | Công nghệ                                                                                       |
| ---------------------- | ----------------------------------------------------------------------------------------------- |
| Frontend               | React 18, Vite 8, React Router 7                                                                |
| Quản lý trạng thái     | Zustand (3 stores: editor, presentation, UI)                                                    |
| Rich text editor       | TipTap (phiên bản khóa ở [Requirements](#requirements))                                         |
| Engine trình chiếu     | reveal.js (phiên bản khóa ở [Requirements](#requirements); tài nguyên `/vendor/reveal.js/dist`) |
| Công thức & Sơ đồ      | KaTeX, TikZJax                                                                                  |
| Biểu đồ                | Chart.js 4                                                                                      |
| Tô sáng cú pháp        | highlight.js                                                                                    |
| Markdown               | Bộ chuyển đổi tích hợp + marked.js (export)                                                     |
| Biểu tượng             | Lucide (giao diện editor) + inline SVG (biểu tượng slide)                                       |
| Xuất PowerPoint        | pptxgenjs + Playwright raster fallback                                                          |
| Nhập PowerPoint        | pptxtojson (runtime); pptx2json (chỉ dùng cho benchmark sandbox)                                |
| Backend                | Node.js `>=22.22.2`, `>=24.15.0` hoặc `>=26` (CI/container: 22.23.3), Express 4                 |
| Kết nối thời gian thực | Socket.IO                                                                                       |
| Ứng dụng Desktop       | Electron 44.11.5                                                                                |
| Đồng bộ đám mây        | rclone                                                                                          |
| Kiểm tra dữ liệu       | Zod (endpoint thay đổi dữ liệu)                                                                 |
| Kiểm thử               | Vitest, Playwright, k6                                                                          |
| Lint & Format          | ESLint 9 (flat config), Prettier                                                                |
| Lưu trữ                | Tệp JSON + hệ thống tệp cục bộ                                                                  |

---

## Đóng góp

Hoan nghênh đóng góp qua [Issues](https://github.com/xuan2261/NavSlidesEditor/issues) và [Pull Requests](https://github.com/xuan2261/NavSlidesEditor/pulls). Với các thay đổi lớn về API, lưu trữ, bảo mật hoặc tương thích định dạng, hãy mở issue trao đổi trước khi triển khai.

1. Fork kho mã và tạo nhánh từ **`main`**.
2. Cài đặt phụ thuộc bằng `npm install`.
3. Đọc [chuẩn mã nguồn](docs/code-standards.md) và [kiến trúc hệ thống](docs/system-architecture.md).
4. Chạy các kiểm thử liên quan từ mục [Kiểm thử & Hiệu năng](#kiểm-thử--hiệu-năng).
5. Mở PR mô tả rõ vấn đề, quyết định, tác động bảo mật và bằng chứng kiểm chứng (kèm ảnh trước/sau nếu thay đổi giao diện).

Quyền điều phối và phát hành hiện thuộc [@xuan2261](https://github.com/xuan2261).

---

## License

NavSlides Editor được cấp phép theo GNU Affero General Public License v3.0. Xem [LICENSE](LICENSE).

# NavSlides Editor

A self-hostable WYSIWYG presentation editor được xây dựng dựa trên [reveal.js](https://revealjs.com/). Build và trình chiếu slide trực tiếp trên trình duyệt — không cần tài khoản, không cần đám mây, không bị theo dõi. Đồng thời cung cấp dưới dạng ứng dụng desktop độc lập thông qua Electron.

Phiên bản package trong mã nguồn là **1.18.0**, do [package.json](package.json)
quản lý. [runtime-versions.json](runtime-versions.json) quản lý riêng các phiên
bản runtime và toolchain được khóa. Phiên bản package không chứng minh đã đạt
qualification hoặc đã phát hành; xem artifact đã công bố tại
[Releases](https://github.com/xuan2261/NavSlidesEditor/releases).

## Features

### Editing

- **WYSIWYG editing** — click và nhập liệu trực tiếp trên slide với trình soạn thảo văn bản phong phú TipTap
- **Rich formatting** — tiêu đề, in đậm/in nghiêng/gạch chân/gạch ngang, màu chữ, đánh dấu chữ, phông chữ, cỡ chữ, căn lề, danh sách, bảng, khối mã, liên kết, hình ảnh
- **Multi-select** — nhấn Shift và click để chọn nhiều thành phần, di chuyển hoặc xóa chúng cùng lúc
- **Group / ungroup** — nhóm nhiều thành phần để chọn, di chuyển, và thay đổi kích thước như một khối thống nhất
- **Align & distribute** — căn lề các thành phần được chọn sang trái/giữa/phải/trên/giữa/dưới, hoặc phân bố đều
- **Element rotation** — xoay bất kỳ thành phần nào bằng cách kéo tay cầm xoay hoặc nhập giá trị độ
- **Smart guides & snapping** — các đường căn chỉnh xuất hiện khi kéo gần cạnh của các đối tượng khác hoặc trung tâm canvas; bật/tắt bằng biểu tượng nam châm
- **Rulers & guides** — bật/tắt thước đo pixel ở cạnh trên/trái; kéo từ thước đo xuống canvas để đặt các đường gióng cố định; nhấp đúp vào một đường gióng để xóa nó
- **Element controls** — thay đổi kích thước, định vị, khóa, thứ tự z (z-order), đổ bóng, khóa tỷ lệ khung hình (giữ Shift khi thay đổi kích thước)
- **Round corners** — có thể điều chỉnh độ cong của các góc đối với hình ảnh và khối mã
- **Find & replace** — nhấn Ctrl+F để tìm kiếm văn bản trên tất cả các slide (có phân biệt chữ hoa/chữ thường), điều hướng giữa các kết quả, thay thế một hoặc toàn bộ
- **Undo / redo** — Ctrl+Z / Ctrl+Y với lịch sử 50 bước
- **Clipboard** — Ctrl+C/X/V và Ctrl+D để sao chép/cắt/dán/nhân bản đối tượng
- **Auto-save** — tự động lưu với thời gian trễ 1.5 giây kèm hiển thị mốc thời gian lưu gần nhất
- **Translucent Presenter UI** — các công cụ trôi nổi và điều hướng slide sẽ mờ đi còn 15% độ rọi khi không thao tác, giúp giảm thiểu sự phân tâm trong lúc trình bày
- **Interactive Onboarding** — tour hướng dẫn sản phẩm từng bước toàn diện sử dụng React-Joyride để hỗ trợ người dùng mới

### Element Types

NavSlides Editor có **19 loại phần tử chuẩn**. Dải lệnh Insert hiển thị hơn 30 hành động vì hình khối, gói biểu tượng kỹ thuật và game (10 biến thể) là các biến thể con của những loại phần tử hiện có.

- **Text boxes** — nội dung HTML phong phú với đầy đủ định dạng TipTap
- **Images** — tải lên hoặc qua URL, cắt (crop), thu phóng (pan), bộ lọc độ sáng/độ tương phản/ảnh đen trắng, bo góc
- **Shapes** — hình chữ nhật, hình tròn, hình tam giác, mũi tên, ngôi sao, đường kẻ với các tùy chọn về màu tô/viền/độ mờ/bo góc
- **Code blocks** — code được làm nổi bật cú pháp với 10 themes và hơn 25 ngôn ngữ, có bo góc
- **LaTeX / TikZ** — các khối toán học LaTeX đầy đủ và sơ đồ TikZ được render qua KaTeX và TikZJax, kèm theo trình soạn thảo chia đôi màn hình có live preview
- **Inline math** — hiển thị KaTeX dạng nội tuyến (inline) và khối (display) bên trong văn bản
- **HTML embeds** — nhúng tùy ý HTML/CSS/JS hoặc trực quan hóa D3 thông qua iframe
- **Markdown blocks** — viết mã Markdown thô và nó sẽ được render thành nội dung có định dạng
- **Charts** — biểu đồ cột, đường, tròn, doughnut, radar, và vùng cực qua Chart.js với dữ liệu có thể chỉnh sửa
- **Video / audio** — nhúng các tệp phương tiện qua URL hoặc tải lên với các phím điều khiển, tùy chọn tự động phát, lặp lại, và tắt tiếng
- **Tables** — đối tượng bảng có thể kéo/thay đổi kích thước với hàng tiêu đề, khả năng chỉnh sửa trực tiếp trên ô (inline cell editing), và tùy chỉnh phong cách
  Ô bảng hỗ trợ định dạng rich text hỗn hợp cùng ô văn bản thuần giữ nguyên ký tự; xem [ranh giới fidelity của bảng và đoạn văn](docs/pptx-import-fidelity-report.md#table-and-paragraph-repair-boundary-2026-10-12-working-tree).
- **Icons** — thư viện có thể tìm kiếm với hơn 60 biểu tượng SVG dạng Lucide có thể tùy chỉnh màu sắc và đường viền
- **Callout bubbles** — các vòng tròn chú thích có đánh số với khả năng tùy chỉnh màu sắc và kích thước
- **Game** — 10 loại game tương tác: name picker, hot potato, Jeopardy, four corners, relay race, trivia champ, scattergories, live poll, word cloud và matching

Các công cụ dạy học có thể khám phá từ tab **Insert**: Mermaid diagram, STEM simulation, LaTeX / TikZ, technical symbols và Games.

### Slides

- **Full-Deck Templates** — hơn 20 mẫu trọn bộ, bao gồm mô phỏng tương tác và bộ slide quiz
- **Slide templates** — trống, tiêu đề, hai cột, ba cột, hình ảnh+văn bản, tiêu đề phần, so sánh, số lớn
- **Global Settings** — quản lý tập trung các cấu hình Reveal.js (auto-slide, loop, navigation modes)
- **Slide backgrounds** — màu đơn sắc, dải màu gradient CSS, hoặc hình ảnh cho từng slide thông qua popup trên thanh công cụ
- **Fragment animations** — hoạt ảnh xuất hiện cho từng đối tượng, có kèm trình chỉnh sửa tiến trình trực quan
- **Per-slide page numbers** — bật/tắt đánh số trang riêng cho từng slide; các slide bị bỏ qua sẽ không tính vào số trang
- **Hidden slides** — đánh dấu slide là ẩn để bỏ qua trong quá trình trình chiếu

### Footer System

- **Basic mode** — nhãn phần ở bên trái, số trang ở bên phải
- **Sequence mode** — định nghĩa tiêu đề các phần (ví dụ: Intro / Methods / Results / Discussion) được trải đều ở phía dưới; phần đang hiển thị sẽ in đậm, các phần khác sẽ mờ đi; có thể tùy chỉnh màu sắc
- **Footer styling** — cấu hình font chữ, kích cỡ, màu đang hoạt động và không hoạt động

### Themes & Templates

- **11 reveal.js themes** — black, white, league, beige, sky, night, serif, simple, solarized, moon, dracula
- **Transitions** — none, fade, slide, convex, concave, zoom
- **Preset themes** — 39 preset thiết kế dựa trên token thuộc 7 nhóm, hiển thị trong ThemeGallery của dải lệnh Design
- **Custom templates** — tạo, chỉnh sửa, và quản lý các mẫu bài thuyết trình có thể tái sử dụng của riêng bạn; bắt đầu các bài thuyết trình mới từ bất kỳ mẫu nào
- **Dark / light editor theme** — chuyển đổi giao diện trình chỉnh sửa giữa chế độ tối (dark mode) và sáng (light mode)

### Export & Sharing

- **Present mode** — trình chiếu toàn màn hình với reveal.js kèm theo ghi chú diễn giả (nhấn phím `S`)
- **Advanced Markdown Import** — tạo toàn bộ bài thuyết trình từ Markdown với sự hỗ trợ cho các attributes nâng cao của slide
- **Export HTML** — tải xuống dưới dạng tệp HTML độc lập
- **Export offline HTML** — nhúng runtime cục bộ đã được kiểm tra và tài nguyên được hỗ trợ; thiếu tài nguyên bắt buộc sẽ làm export thất bại. Nội dung nhúng hoặc dịch vụ bên ngoài không mặc nhiên hoạt động offline. Xem [giới hạn export](docs/export-fidelity-and-limits.md#revealjs-runtime-contract).
- **Export PDF** — bố cục in sẵn sàng với một trang trên mỗi slide, các trạng thái fragment được mở rộng, kèm tính năng khởi tạo iframe cải tiến cho nội dung nhúng
- **Export PPTX** — tạo tệp PowerPoint để chia sẻ với người dùng không chuyên kỹ thuật
- **Shareable links** — tạo các URL công khai để xem bản trình bày mà không cần vào trình chỉnh sửa; bật/tắt tính năng này tùy từng file
- **GitHub integration** — push các bài thuyết trình trực tiếp lên kho lưu trữ GitHub cùng với tệp README được tạo tự động

### Cloud Sync

- **Proton Drive sync** — đồng bộ slide của bạn lên Proton Drive qua rclone; định cấu hình credentials trong ứng dụng, có thể đồng bộ các bài thuyết trình riêng lẻ hoặc tất cả cùng lúc
- **Configurable remote** — hoạt động với bất kỳ nhà cung cấp đám mây nào được rclone hỗ trợ (Proton Drive, Google Drive, S3, v.v.)

### Version History

- **Named snapshots** — lưu các phiên bản được đặt tên của bài thuyết trình tại bất kỳ thời điểm nào
- **Restore** — khôi phục mọi snapshot trước đó, ghi đè lên trạng thái hiện tại
- **Delete** — xóa các snapshot riêng lẻ

---

## Installation

### Option A — Desktop App (Electron)

Theo chính sách phát hành `release-target-policy-v5` ([`config/release-target-policy.json`](config/release-target-policy.json)), sản phẩm công khai cho `v1.18.0` bao gồm **image Docker build sẵn** (kèm khuyến cáo bảo mật container ở chế độ `user-risk-accepted`) và **gói cài đặt Windows NSIS + bản portable `.exe`** build trên GitHub Actions (được kiểm chứng runtime closure và GitHub Actions SLSA provenance qua `gh attestation verify`) tại [Releases](https://github.com/xuan2261/NavSlidesEditor/releases). Ký số Authenticode trên Windows là **tùy chọn**: khi biến `WINDOWS_SIGNING_*` không được cấu hình, bản build chưa ký được phát hành ở chế độ `authenticode-unsigned` kèm thông báo công khai, kiểm tra SHA-256 và chứng thực SLSA provenance.

Các cổng kiểm chứng vật lý Windows OfficeCLI (`officecli-physical`) và Microsoft PowerPoint visual-oracle G5 (`fidelity-powerpoint`) **không được chọn** (`not-selected`) cho `v1.18.0`: nhập/xuất PPTX trong phiên bản này chỉ được kiểm chứng bởi bộ corpus importer tự động trên Linux và bộ kiểm thử trình duyệt, không tuyên bố tương thích pixel-perfect với PowerPoint. Xem chi tiết tại [hướng dẫn phát hành](docs/deployment-guide.md#release).

#### Gói Linux / macOS và build tại máy

Gói desktop cho Linux và macOS vẫn là bản build từ mã nguồn tại máy (`not-selected` trong luồng phát hành tự động); bản Windows cũng có thể build cục bộ bằng các lệnh bên dưới. Trang [Releases](https://github.com/xuan2261/NavSlidesEditor/releases) đồng thời lưu lịch sử các phiên bản trước như v1.17.0.

**Cài đặt `.deb` trên Linux:**

```bash
sudo dpkg -i revealjs-editor_1.0.0_amd64.deb
```

**Bản `.AppImage` trên Linux:**

```bash
chmod +x Slides\ Editor-1.0.0.AppImage
./Slides\ Editor-1.0.0.AppImage
```

#### Build from source

Yêu cầu **Node.js >=22.22.2, >=24.15.0 hoặc >=26**; CI/container dùng Node.js 22.23.3.

```bash
git clone https://github.com/xuan2261/NavSlidesEditor.git
cd NavSlidesEditor
npm install
```

Tiến hành build cho nền tảng của bạn:

```bash
npm run electron:build:linux   # → .AppImage + .deb
npm run electron:build:mac     # → .zip (giải nén lấy file .app)
npm run electron:build:win     # → file installer .exe + bản portable
```

Đầu ra sẽ nằm trong thư mục `dist-electron/`.

Hoặc chạy ở chế độ dev mà không cần build bộ cài:

```bash
npm run electron:dev
```

#### Data location

Ứng dụng desktop lưu trữ dữ liệu tại thư mục dữ liệu hệ điều hành của bạn:

| Platform | Path                                              |
| -------- | ------------------------------------------------- |
| Linux    | `~/.config/NavSlides Editor/`                     |
| macOS    | `~/Library/Application Support/NavSlides Editor/` |
| Windows  | `%APPDATA%/NavSlides Editor/`                     |

---

### Option B — Docker (khuyên dùng cho server)

Yêu cầu [Docker](https://docs.docker.com/get-docker/) và [Docker Compose](https://docs.docker.com/compose/install/).

**Rủi ro bảo mật của ứng viên v1.18.0:** người vận hành đã chấp nhận các phát hiện Trivy mức HIGH/CRITICAL chưa khắc phục ở chế độ _khuyến cáo_ cho triển khai riêng, một người dùng. Đây không phải kết quả kiểm tra bảo mật đạt chuẩn. Trước khi triển khai, xem `container-trivy.json`, `container-sbom.spdx.json` và `container-supply-chain-receipt.json` đi kèm image; không công khai dịch vụ trực tiếp ra Internet.

#### 1. Clone repository

```bash
git clone https://github.com/xuan2261/NavSlidesEditor.git
cd NavSlidesEditor
```

#### 2. Khởi chạy với Docker Compose

```bash
docker compose up -d
```

Quá trình này sẽ:

- Build giao diện React và đóng gói cùng với máy chủ Express
- Cài đặt rclone để hỗ trợ đồng bộ đám mây
- Khởi chạy container trên cổng **3002**
- Tạo 2 named volumes để giữ lại dữ liệu khi bạn restart:
  - `revealjs-data` — dữ liệu slide, templates, share tokens, version history
  - `revealjs-uploads` — hình ảnh, video và audio được upload

Mở `http://localhost:3002` trong trình duyệt của bạn.

#### Các lệnh hữu ích

```bash
# Xem logs
docker compose logs -f

# Dừng container
docker compose down

# Rebuild sau khi pull các thay đổi mã nguồn mới
docker compose up -d --build

# Xóa toàn bộ container VÀ volumes (điều này sẽ xóa tất cả dữ liệu thuyết trình và các nội dung đã tải lên)
docker compose down -v
```

#### Chạy trên một cổng tùy chỉnh

Sửa tệp `docker-compose.yml` và thay đổi host port (phía bên trái của port mapping):

```yaml
ports:
  - '8080:3002' # ứng dụng lúc này truy cập tại http://localhost:8080
```

---

### Option C — Node.js / npm from source

Yêu cầu **Node.js >=22.22.2, >=24.15.0 hoặc >=26** và npm. CI và image container Debian Trixie Slim khóa Node.js 22.23.3.

#### 1. Clone repository

```bash
git clone https://github.com/xuan2261/NavSlidesEditor.git
cd NavSlidesEditor
```

#### 2. Cài đặt các dependencies

```bash
npm install
```

#### 3a. Development mode

Khởi chạy đồng thời cả máy chủ Vite dev và Express API server (tính năng hot-reload sẽ được bật):

```bash
npm run dev
```

| Dịch vụ               | URL                   |
| --------------------- | --------------------- |
| Frontend (Vite)       | http://localhost:5173 |
| Backend (Express API) | http://localhost:3002 |

Mở `http://localhost:5173`. Máy chủ dev của Vite sẽ tự động proxy tới `/api` và `/uploads` sang Express server.

#### 3b. Production mode

Build ứng dụng frontend, sau đó serve toàn bộ từ Express server trên cùng một cổng:

```bash
npm run build   # biên dịch mã React → client/dist/
npm start       # serve thư mục client/dist/ + API tại cổng 3002
```

Mở `http://localhost:3002`.

#### Chạy trên một cổng tùy chỉnh

```bash
PORT=8080 npm start
```

---

## Data & Persistence

Dữ liệu và package authority nằm trong `server/data/`; tài nguyên đã tải lên nằm trong `server/uploads/`. Docker lưu hai thư mục trong các named volumes được khai báo ở `docker-compose.yml`.

Sao lưu cả hai volume tại cùng một điểm nhất quán khi dịch vụ đã dừng bằng `npm run backup:docker`. Chỉ khôi phục vào các volume rỗng bằng `npm run restore:docker -- -BackupDirectory <path>`; manifest kiểm tra cả hai archive trước khi giải nén. Sao chép riêng `presentations.json` không giữ đủ package, media và lịch sử. Xem [hướng dẫn backup/restore](docs/deployment-guide.md#backup-and-restore-docker).

---

## Save to GitHub

Bạn có thể push các bài slide lên repository trên GitHub trực tiếp từ trong editor.

### 1. Tạo GitHub Personal Access Token

Truy cập **GitHub → Settings → Developer settings → [Fine-grained personal access tokens](https://github.com/settings/personal-access-tokens/new)** và tạo một token với:

| Setting                    | Value                                              |
| -------------------------- | -------------------------------------------------- |
| **Repository access**      | **Only select repositories** → Chọn repo mong muốn |
| **Permissions → Contents** | **Read and write**                                 |

### 2. Tạo một target repository

Hãy tạo một kho repo rỗng trên GitHub (ví dụ: `presentations`).

### 3. Cấu hình trong editor

1. Mở bất kỳ bài thuyết trình nào và nhấp vào nút **GitHub**.
2. Nhập tên GitHub của bạn dưới dạng **Repository Owner**.
3. Điền vào tên repository.
4. Paste token ở phía trên và bấm **Save Settings**.

### 4. Push một bài presentation

Bấm nút **GitHub** → có thể nhập commit message nếu muốn → **Push to GitHub**.

```
my-repo/
├── README.md                          ← tự động tạo nội dung có link
├── my_first_talk/
│   ├── presentation.html              ← xem trực tiếp tại browser
│   └── presentation.json              ← file dữ liệu dự án gốc
└── another_presentation/
    ├── presentation.html
    └── presentation.json
```

---

## Cloud Sync (Proton Drive)

Đồng bộ mọi bản thuyết trình lên Proton Drive hoặc bất cứ nhà cung cấp đám mây nào khác hỗ trợ rclone.

1. Bấm nút **Sync** phía trên cùng ứng dụng.
2. Nhập thông tin đăng nhập của Proton Drive.
3. Chọn **Connect** để thử kết nối.
4. Chọn **Sync This Presentation** hoặc **Sync All** để bắt đầu upload lên đám mây.

Các slide sẽ được export theo cấu trúc HTML + JSON và được tự động upload via rclone. Bản cài đặt Docker đã bao gồm sẵn rclone. Đối với ứng dụng Desktop, bạn cần cài đặt rclone riêng trên hệ điều hành của mình.

---

## Reverse Proxy (optional)

**Nginx:**

```nginx
server {
    listen 443 ssl;
    server_name slides.example.com;

    ssl_certificate     /etc/letsencrypt/live/slides.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/slides.example.com/privkey.pem;

    client_max_body_size 100M;

    location / {
        proxy_pass         http://localhost:3002;
        proxy_http_version 1.1;
        proxy_set_header   Host $host;
        proxy_set_header   X-Real-IP $remote_addr;
        proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
    }
}
```

**Caddy:**

```
slides.example.com {
    reverse_proxy localhost:3002
}
```

---

## Keyboard Shortcuts

| Shortcut                  | Action                                |
| ------------------------- | ------------------------------------- |
| `Ctrl+Z`                  | Undo (Hoàn tác)                       |
| `Ctrl+Y` / `Ctrl+Shift+Z` | Redo (Làm lại)                        |
| `Ctrl+C`                  | Copy phần tử                          |
| `Ctrl+X`                  | Cut phần tử                           |
| `Ctrl+V`                  | Paste phần tử                         |
| `Ctrl+D`                  | Duplicate (Nhân bản) phần tử          |
| `Ctrl+F`                  | Find & replace (Tìm kiếm & thay thế)  |
| `Delete` / `Backspace`    | Xóa đối tượng được chọn               |
| `Escape`                  | Bỏ chọn / dừng chỉnh sửa / đóng panel |
| `Shift+drag`              | Giữ tỷ lệ (aspect ratio) khi resize   |
| `Shift+rotate`            | Bám góc 15 độ khi rotate              |
| `S` (lúc trình chiếu)     | Mở speaker notes view                 |

---

## Requirements

Các giá trị trong mã nguồn bên dưới theo [package.json](package.json),
[runtime-versions.json](runtime-versions.json), manifest của
[server](server/package.json) và [client](client/package.json), cùng
[`ELEMENT_DEFAULTS`](client/src/data/element-defaults.js). Đây là phiên bản và
số lượng được khai báo, không phải bằng chứng cài đặt, qualification runtime
hay phát hành. Package desktop Electron được đóng gói riêng, không thuộc npm
workspaces; `website` là workspace thứ tư.

<!-- navslides-facts:start -->

| Fact         | Value                        |
| ------------ | ---------------------------- |
| version      | 1.18.0                       |
| workspaces   | server,client,shared,website |
| node.minimum | 22.22.2                      |
| reveal       | 6.0.2                        |
| tiptap       | 3.35.1                       |
| elements     | 19                           |

<!-- navslides-facts:end -->

| Method       | Requirement                                                 |
| ------------ | ----------------------------------------------------------- |
| Desktop app  | Node.js >=22.22.2, >=24.15.0 hoặc >=26 (chỉ dành cho build) |
| Docker       | Docker 20.10+ và Docker Compose v2+                         |
| Node.js      | Node.js >=22.22.2, >=24.15.0 hoặc >=26 và npm               |
| Load Testing | [k6](https://k6.io/docs/get-started/installation/)          |

---

## Testing & Performance

Quy trình kiểm tra thường chạy theo thứ tự:

1. Lint và build:
   ```bash
   npm run lint
   npm run build
   ```
2. Unit tests:
   ```bash
   npm run test
   ```
3. Browser tests:
   ```bash
   npm run test:e2e
   ```
4. PPTX corpus check:
   ```bash
   npm run test:corpus
   ```
5. Load tests với `k6`:
   ```bash
   npm run test:load:api
   npm run test:load:ws
   ```

Cài `k6` theo hướng dẫn chính thức nếu muốn chạy load suite local.

---

## Tech Stack

| Layer                | Technology                                                 |
| -------------------- | ---------------------------------------------------------- |
| Frontend             | React 18, Vite 8                                           |
| Rich text editor     | TipTap (phiên bản khóa ở [Requirements](#requirements))    |
| Presentation engine  | reveal.js (phiên bản khóa ở [Requirements](#requirements)) |
| Math rendering       | KaTeX                                                      |
| Diagrams             | TikZJax                                                    |
| Charts               | Chart.js 4                                                 |
| Syntax highlighting  | highlight.js                                               |
| Markdown             | Built-in converter + marked.js (export)                    |
| Icons                | Lucide (bộ ui trình chỉnh sửa) + inline SVG (slide icons)  |
| PowerPoint export    | pptxgenjs                                                  |
| Backend              | Node.js, Express 4                                         |
| Desktop app          | Electron                                                   |
| Cloud sync           | rclone                                                     |
| Testing              | Vitest, Playwright, k6                                     |
| Linting & Formatting | ESLint, Prettier                                           |
| Storage              | JSON files + local filesystem                              |

---

## License

NavSlides Editor được cấp phép theo GNU Affero General Public License v3.0. Xem [LICENSE](LICENSE).

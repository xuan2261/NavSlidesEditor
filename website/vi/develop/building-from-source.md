# Build từ mã nguồn

Cách chạy NavSlides Editor cục bộ để phát triển. Yêu cầu **Node.js >=22.22.2, >=24.15.0 hoặc >=26** và npm. CI và image container Debian Trixie Slim khóa Node.js 22.23.3. [`runtime-versions.json`](https://github.com/xuan2261/NavSlidesEditor/blob/main/runtime-versions.json) quản lý các phiên bản khóa này, không phải trạng thái qualification hay phát hành.

## Clone và cài đặt

```bash
git clone https://github.com/xuan2261/NavSlidesEditor.git
cd NavSlidesEditor
npm install
```

`npm install` chạy một bước `postinstall` (`npm run vendor`) để sao chép các asset reveal.js đi kèm vào đúng chỗ.

## Chạy ở chế độ phát triển

```bash
npm run dev
```

Lệnh này khởi động Vite dev server (client) trên **5173** và Express API trên **3002** đồng thời. Vite dev server proxy `/api`, `/share`, `/uploads`, `/vendor`, và `/ws` tới `:3002`, vì vậy hãy mở **http://localhost:5173** trong khi phát triển.

## Build production

```bash
npm run build       # biên dịch React → client/dist/
npm start           # phục vụ client đã build + API trên cổng :3002
PORT=8080 npm start # chạy trên cổng tùy chỉnh
```

## Ứng dụng desktop (Electron)

Sử dụng **Electron 44.11.5** (khai báo trong `runtime-versions.json`):

```bash
npm run electron:dev          # chạy ở chế độ dev (không đóng gói)
npm run electron:build:win    # Trình cài đặt NSIS .exe + bản portable cho Windows
npm run electron:build:linux  # gói Linux .AppImage + .deb (build cục bộ)
npm run electron:build:mac    # gói macOS .zip (build cục bộ)
```

## Docker

```bash
docker compose up -d          # khởi chạy máy chủ trên cổng :3002 với named volume bền vững
docker compose logs -f        # theo dõi nhật ký (logs)
docker compose down -v        # dừng container + xóa volume
```

## Kiểm thử

```bash
npm run test                             # kiểm thử đơn vị (Vitest)
npm run test:e2e                         # kiểm thử đầu-cuối (Playwright)
npm run test:pptx:corpus-metrics         # chỉ số fidelity & round-trip PPTX theo parser (alias: npm run test:corpus)
npm run test:pptx:best-effort            # chỉ số không nghiêm ngặt importer + kiểm tra trình duyệt smoke
npm run test:pptx:importer-qualification # cổng kiểm chứng importer PPTX gắn manifest (alias cũ: npm run test:pptx:strict)
npm run test:pptx:browser-audit          # kiểm tra bố cục PPTX trên trình duyệt thật (smoke; dùng :full cho toàn bộ 5 bộ slide)
npm run test:load:api                    # kiểm thử tải k6 — REST API
npm run test:load:ws                     # kiểm thử tải k6 — WebSocket / Socket.IO
```

Chạy một file kiểm thử đơn lẻ bằng `npx vitest run <path>` hoặc `npx playwright test <path>`.

## Trang tài liệu

```bash
npm run docs:dev      # chạy trang VitePress này cục bộ
npm run docs:build    # build bản production
npm run docs:verify   # đối chiếu các thông số tài liệu với mã nguồn chuẩn
```

Xem thêm: [Kiến trúc](/vi/develop/architecture) · [Đóng góp](/vi/develop/contributing).

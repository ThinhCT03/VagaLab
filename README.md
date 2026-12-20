# VagaLab.vn

Bộ tài liệu khởi tạo dự án VagaLab Signature NFC Card, thẻ NFC PCB Art · 13/12/2026. Đã có Slice 1 (khung Next static export, Worker, D1 local, dữ liệu giả) Slice 2 (trang chủ, /docs, /b2b, bản nháp /privacy) Slice 3A (migration 0002, vòng đời thẻ, lớp truy cập dữ liệu, chỉ kiểm thử với dữ liệu giả) Slice 3B (công cụ vận hành tạo lô thẻ giả SYNTHETIC trong D1 local riêng) và Slice 3C (quy trình QA, phát hành, cách ly, tạm khóa, thu hồi, hủy lô, diễn tập sự cố và sao lưu/khôi phục D1 local, xem docs/RUNBOOK.md) chạy local. Chưa có hạ tầng staging hoặc production.

Slice 4 (đăng nhập chủ thẻ bằng ID và PIN, phiên, đổi PIN, giới hạn số lần thử) và Slice 5 (kích hoạt thẻ, chuyển hướng trực tiếp qua `/t/{id}`, sửa đích, đếm lượt mở, xóa dữ liệu thẻ) đã chạy và kiểm thử local với thẻ giả. Slice 6 (trang Bio, lưu danh bạ vCard, chế độ báo mất) cũng đã chạy local với thẻ giả; riêng VietQR còn đóng.

Chạy local: `npm ci`, `npm run dev-vars:init` (tạo `.dev.vars` với khóa ngẫu nhiên), `npm run db:local`, `npm run build`, `npm run preview` rồi mở http://localhost:8787. Kiểm tra migration qua Wrangler trong thư mục tạm: `npm run db:verify`.

Lô thẻ giả (chỉ local, không bao giờ là thẻ thật): `npm run operator:init` rồi `npm run issue:synthetic -- --sku VL-SC1 --revision 1.0 --count 10`. Lô kết thúc ở RECONCILED, thẻ vẫn PROVISIONED. Hướng dẫn đầy đủ: [docs/OPERATOR.md](docs/OPERATOR.md).

Thử luồng chủ thẻ với thẻ giả trong thư mục tạm riêng: `npm run test:e2e:auth`. Nếu `npm run build` báo EPERM (thư mục build thuộc tài khoản Windows khác), thêm `-- --isolated`. Để mở thử trên trình duyệt, chạy `npm run test:e2e:auth -- --isolated --serve` rồi vào http://localhost:8789. Nếu cổng này đang được dùng, đặt biến môi trường `VAGALAB_AUTH_PORT=8799`. Các lệnh build tách riêng: `npm run build:isolated` và `npm run test:e2e:isolated`.

## Bắt đầu với Claude Code

Mở thư mục gốc. Claude dùng [CLAUDE.md](CLAUDE.md) và [cấu hình quyền](.claude/settings.json). Giao từng phần theo [lộ trình](docs/ROADMAP.md). Có thể bắt đầu bằng yêu cầu sau.

> Đọc CLAUDE.md, docs/ROADMAP.md và docs/ARCHITECTURE.md. Thực hiện Slice 1, giữ nguyên bộ tài liệu. Dùng dữ liệu giả và D1 local. Kiểm tra trang tĩnh, đường dẫn Worker và khả năng chạy thuật toán xác thực. Báo kết quả từng lệnh và các bước còn phải kiểm tra trên staging. Chưa triển khai lên mạng hoặc phát hành thẻ thật.

## Tài liệu hiện hành · Rev 1.1

| Khi cần | Mở tài liệu |
| --- | --- |
| So sánh đối thủ, giá, chi phí, kế hoạch thử nghiệm | [Thị trường](docs/MARKET.md) |
| Ý tưởng, phạm vi MVP, luồng khách và chủ thẻ | [Product specification](docs/SPEC.md) |
| Chọn chip, kiểm tra LED, NFC và QR | [Hardware](docs/HARDWARE.md) |
| Thiết kế giao diện, nội dung và trạng thái | [Design system](docs/DESIGN_SYSTEM.md) |
| Cấu trúc mã nguồn, triển khai, chi phí hạ tầng | [Architecture](docs/ARCHITECTURE.md) |
| Request, response, quyền truy cập, mã lỗi | [API](docs/API.md) |
| Schema SQL và cập nhật đồng thời | [Database](docs/DATABASE.md) |
| PIN, cấp thẻ, bảo vệ dữ liệu, rà soát pháp lý | [Security](docs/SECURITY.md) |
| Công cụ vận hành: lập, nhập và đối soát lô thẻ giả | [Operator](docs/OPERATOR.md) |
| Quy trình QA, phát hành, xử lý sự cố lô thẻ giả | [Runbook](docs/RUNBOOK.md) |
| Kế hoạch staging (chưa tạo, chờ duyệt) | [Staging](docs/STAGING.md) |
| Thứ tự triển khai và điều kiện mở bán | [Roadmap](docs/ROADMAP.md) |

Quyết định kỹ thuật trong Rev 1.1 là phương án đề xuất để triển khai nhất quán. Giá và ngưỡng kinh doanh là giả thuyết cần thử. Báo giá, mẫu mạch, kết quả kiểm thử thiết bị, liên hệ bán hàng và chính sách dịch vụ còn chờ xác nhận.

## Lưu trữ · Rev 1.0

[Bản Markdown chuyển từ Word](docs/project_idea/VagaLab-Rev1.md) giữ lại ý tưởng, bảng, mã và chỉ dẫn cũ để đối chiếu. File Word gốc nằm cùng thư mục. Các ví dụ cấu hình trong bản cũ chỉ có giá trị lịch sử.

## Cấu hình dự kiến

Dùng binding D1 `DB` cho từng môi trường. Cấu hình công khai gồm `APP_ORIGIN`, `NEXT_PUBLIC_ZALO_URL` và `NEXT_PUBLIC_MESSENGER_URL`. Chỉ dùng đường dẫn đã xác nhận. Thiếu kênh liên hệ thì ẩn kênh đó.

Giữ `PIN_PEPPER_V1` và `RATE_LIMIT_KEY` trong kho bí mật của Worker. Ở local, tự sinh hai giá trị thử độc lập trong `.dev.vars`. Không đưa bí mật vào biến NEXT_PUBLIC, tệp Markdown, ảnh chụp, hội thoại hay mã nguồn. [Hướng dẫn Cloudflare](https://developers.cloudflare.com/workers/configuration/secrets/).

Quyền trong [Claude Code](https://code.claude.com/docs/en/permissions) hỗ trợ kiểm soát thao tác. Kiểm tra nội dung npm scripts trước khi chạy vì quyền chạy script cũng áp dụng cho mã bên trong script. Cấu hình này không thay thế việc cách ly dữ liệu thật.

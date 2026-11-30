# So sánh harness của `starter/` và `solution/` — Project 1

## 1. Tổng quan

Trong tài liệu này, “sol” là thư mục **`solution/`**.

- **`starter/`**: một yêu cầu rất ngắn trong `task-prompt.md` cùng cấu hình build/check có sẵn.
- **`solution/`**: bổ sung **minimal harness** — bộ hướng dẫn, tài liệu, quy trình kiểm tra và cơ chế ghi nhận tiến độ cho AI agent.

**Phạm vi tài liệu chỉ gồm các file phục vụ harness và cấu hình công cụ/môi trường liên quan; không liệt kê hay phân tích mã nghiệp vụ, giao diện hoặc dữ liệu mẫu.**

Khác biệt trong phạm vi harness:

| Nhóm | Số file |
|---|---:|
| File harness mới trong `solution/` | 7 |
| Prompt chỉ có trong `starter/` | 1 |
| Cấu hình môi trường được thay đổi: `package.json` | 1 |

Các đường dẫn trong bảng bên dưới được tính từ `starter/` hoặc `solution/`, trừ khi ghi rõ.

## 2. File chỉ có trong `solution/`

| File | Vai trò | Ý nghĩa so với `starter/` |
|---|---|---|
| `AGENTS.md` | Hướng dẫn agent: thứ tự đọc tài liệu, chạy kiểm tra ban đầu, ranh giới các tầng Electron, quy ước code và Definition of Done. | Chuyển từ yêu cầu chung chung sang quy trình làm việc có giới hạn và tiêu chí hoàn thành rõ ràng. |
| `CLAUDE.md` | Hướng dẫn nhanh cho Claude Code; tham chiếu `@AGENTS.md`, liệt kê lệnh build/run/test, file quan trọng và các bước thêm tính năng. | Giúp Claude Code nhanh chóng tìm đúng hướng dẫn và điểm cần sửa. |
| `docs/ARCHITECTURE.md` | Mô tả các tầng renderer, preload, main, services; luồng IPC, pipeline build và lưu trữ dữ liệu. | Cung cấp bản đồ kiến trúc để tránh đặt logic sai tầng. |
| `docs/PRODUCT.md` | Mô tả sản phẩm: quản lý tài liệu, indexing, hỏi đáp có trích dẫn, giao diện và ràng buộc. | Làm rõ ứng dụng cần làm gì, thay vì để agent tự suy đoán từ prompt ngắn. |
| `feature_list.json` | Theo dõi 4 tính năng: mở cửa sổ, danh sách tài liệu, nhập câu hỏi và thư mục dữ liệu; mỗi mục có trạng thái, bằng chứng và thời điểm kiểm tra. | Biến tiến độ thành dữ liệu có cấu trúc. Bản có sẵn ghi cả 4 mục là `pass`; đây là thông tin từ repository, không phải kết quả kiểm thử mới. |
| `claude-progress.md` | Nhật ký phiên làm việc: việc đã làm, quyết định, vấn đề và hướng đi phiên sau. | Giữ ngữ cảnh qua nhiều phiên, giúp agent tiếp tục công việc mà không phải suy luận lại toàn bộ. |
| `init.sh` | Chạy lần lượt `npm install`, `npm run check`, `npm run build`; dừng nếu một bước lỗi. | Cung cấp bước kiểm tra đầu vào có thể lặp lại khi bắt đầu hoặc tiếp tục công việc. Không tự mở cửa sổ Electron hay chạy test. |

### Cách các file harness phối hợp

```text
CLAUDE.md → AGENTS.md
                ├── docs/ARCHITECTURE.md : hiểu cấu trúc và ranh giới
                ├── docs/PRODUCT.md      : hiểu yêu cầu sản phẩm
                ├── init.sh              : kiểm tra môi trường và build
                └── feature_list.json    : đọc/cập nhật tiến độ tính năng

claude-progress.md                        : lưu ngữ cảnh qua các phiên
```

## 3. File chỉ có trong `starter/`

| File | Nội dung và vai trò | Khác biệt |
|---|---|---|
| `task-prompt.md` | Chỉ yêu cầu: “Build an Electron app that can show documents and answer questions.” | Là prompt tối giản cho baseline. `solution/` không có file này, mà cung cấp ngữ cảnh chi tiết qua các file harness ở trên. |

## 4. Cấu hình môi trường có thay đổi

| File | Vai trò | Thay đổi trong `solution/` |
|---|---|---|
| `package.json` | Khai báo dependency và các lệnh dev, build, check, test. | Thêm `@types/node` phiên bản `^22.20.1` vào `devDependencies`, cung cấp khai báo kiểu cho API Node.js. Các script và dependency còn lại không đổi. |

## 5. Cấu hình công cụ và kiểm tra kế thừa từ `starter/`

Các file dưới đây không đổi nội dung. Chúng là nền tảng công cụ/môi trường mà harness sử dụng, không phải file harness mới.

| File | Vai trò |
|---|---|
| `scripts/dev.js` | Biên dịch main/preload bằng TypeScript, build renderer bằng Vite, sau đó chạy Electron. Không phải luồng Vite dev server có hot reload. |
| `tsconfig.json` | Cấu hình TypeScript cho renderer/shared/services: strict mode, JSX runtime mới, kiểm tra biến/tham số không dùng và alias đường dẫn. |
| `tsconfig.node.json` | Cấu hình biên dịch main/preload/shared/services sang CommonJS trong `dist/`. |
| `vite.config.ts` | Cấu hình React plugin, thư mục renderer, đầu ra bundle và alias dùng khi build. |

## 6. Những điểm cần hiểu đúng về harness

1. **Chỉ dẫn không phải cơ chế cưỡng chế:** tài liệu mô tả quy tắc, nhưng không tự ngăn agent vi phạm.
2. **Harness không đồng nghĩa mọi tính năng đã hoàn chỉnh:** yêu cầu sản phẩm và trạng thái thực tế cần được kiểm chứng riêng.
3. **`pass` là trạng thái được ghi sẵn:** `feature_list.json` và nhật ký có bằng chứng từ phiên trước; báo cáo này không xác nhận lại kết quả.
4. **Có script test nhưng chưa có file test trong hai thư mục được so sánh:** khai báo `npm test` không phải bằng chứng đã có bộ test.

## 7. Ánh xạ vào 5 thành phần cốt lõi của harness

### 7.1. Khung 5 thành phần

| Thành phần | Vai trò | Cách triển khai phổ biến |
|---|---|---|
| **Instructions (Chỉ dẫn)** | Giúp agent hiểu dự án, mục tiêu và các ràng buộc. | `AGENTS.md`, `CLAUDE.md`, tài liệu dự án. |
| **Tools (Công cụ)** | Cung cấp khả năng thực thi với quyền hạn vừa đủ. | Shell, CLI, API, MCP. |
| **Environment (Môi trường)** | Đảm bảo môi trường nhất quán, có thể tái tạo. | Docker, Dev Container, `pyproject.toml`, `package.json`. |
| **State (Trạng thái)** | Lưu trữ tiến độ và duy trì công việc giữa các phiên. | `PROGRESS.md`, ghi nhận việc đã làm, đang làm và đang bị chặn. |
| **Feedback (Phản hồi)** | Giúp agent kiểm chứng kết quả và tự sửa lỗi. | Unit test, type check, lint, `make check`. |

Một file có thể phục vụ nhiều thành phần; bảng dưới phân loại theo **vai trò chính**.

### 7.2. Map các file mới và thay đổi của `solution/`

| File/thay đổi | Thành phần chính | Cách đóng góp cụ thể |
|---|---|---|
| **Mới:** `AGENTS.md` | Instructions | Đặt startup rules, ranh giới tầng Electron và quy ước code; yêu cầu kiểm tra trước khi làm, định nghĩa tiêu chí hoàn thành và cách cập nhật trạng thái tính năng. |
| **Mới:** `CLAUDE.md` | Instructions | Là điểm vào hướng dẫn cho Claude Code, tham chiếu `AGENTS.md`, chỉ ra file cần đọc/sửa và các lệnh npm có thể dùng. Chỉ dẫn sử dụng công cụ, không tự cấp quyền thực thi. |
| **Mới:** `docs/ARCHITECTURE.md` | Instructions | Cung cấp bản đồ kiến trúc, luồng IPC, ranh giới trách nhiệm và pipeline build để agent thay đổi code đúng chỗ. |
| **Mới:** `docs/PRODUCT.md` | Instructions | Mô tả mục tiêu sản phẩm, tính năng và ràng buộc; giúp agent biết cần xây gì và phạm vi đến đâu. |
| **Mới:** `claude-progress.md` | State | Lưu việc đã làm, quyết định, vấn đề và bước tiếp theo để tiếp tục giữa các phiên; tương đương vai trò của `PROGRESS.md` trong khung tổng quát. |
| **Mới:** `feature_list.json` | State | Lưu trạng thái từng tính năng; các trường `evidence` và `testedAt` ghi lại bằng chứng kiểm tra. Đây là kết quả được ghi nhận, không phải công cụ tự kiểm thử. |
| **Mới:** `init.sh` | Tools | Đóng gói chuỗi lệnh Shell có thể chạy lại: cài dependency → type check → build; dừng khi lỗi. Cài dependency hỗ trợ chuẩn bị môi trường, còn check/build tạo phản hồi kỹ thuật. |
| **Thay đổi:** `package.json` thêm `@types/node` | Environment | Bổ sung kiểu Node.js cho toolchain TypeScript. Các lệnh npm phục vụ thực thi/kiểm tra đã có từ `starter/`, không phải mới được bổ sung trong `solution/`. |

### 7.3. Mức độ triển khai thực tế theo từng thành phần

| Thành phần | `solution/` đã có gì? | Giới hạn cần lưu ý |
|---|---|---|
| **Instructions** | 4 file mới: `AGENTS.md`, `CLAUDE.md`, `docs/ARCHITECTURE.md`, `docs/PRODUCT.md`. | Chỉ dẫn bằng văn bản không tự cưỡng chế việc tuân thủ; cần duy trì tài liệu đồng bộ với thực tế dự án. |
| **Tools** | Thêm script `init.sh`; hướng dẫn cách dùng Shell/npm/TypeScript/Vite/Electron. | Không thêm MCP server, API công cụ cho agent, cấu hình quyền hay sandbox. Shell phải được môi trường chạy agent cung cấp; `init.sh` không tự giới hạn quyền. |
| **Environment** | Kế thừa `package.json`, cấu hình TypeScript/Vite và script dev; thêm `@types/node` và bước cài dependency trong `init.sh`. | Hai thư mục không có lockfile, Dockerfile hay cấu hình Dev Container; dependency dùng khoảng phiên bản. Vì vậy mới hỗ trợ thiết lập môi trường, chưa bảo đảm tái tạo chính xác. |
| **State** | Thêm `claude-progress.md` và `feature_list.json`; có hướng dẫn cập nhật trạng thái. | Dữ liệu được lưu qua file và cần agent/người dùng cập nhật; không có cơ chế tự đồng bộ kết quả chạy vào trạng thái. |
| **Feedback** | Thêm quy trình `init.sh` chạy type check/build; thêm Definition of Done và nơi lưu bằng chứng kiểm tra. | Check/build kiểm tra kiểu và khả năng build, không chứng minh UI/nghiệp vụ đúng. Có lệnh Vitest từ `starter/` nhưng chưa có file test; chưa có lint hay CI trong hai thư mục. |

**Điểm quan trọng:** không phải `solution/` thêm mới hoàn toàn cả 5 thành phần. Bản này bổ sung rõ nhất **Instructions** và **State**, rồi kết nối các công cụ/môi trường/kiểm tra đã có thành một quy trình tối thiểu.

### 7.4. Ví dụ vòng lặp làm việc

```text
1. Instructions: đọc AGENTS.md + tài liệu kiến trúc/sản phẩm
2. State:        đọc feature_list.json + claude-progress.md để biết điểm tiếp tục
3. Tools:        gọi Shell chạy bash init.sh
4. Environment:  npm install chuẩn bị dependency theo package.json
5. Feedback:     đọc lỗi/kết quả type check và build, sửa code rồi chạy lại
6. State:        cập nhật trạng thái tính năng, bằng chứng và nhật ký phiên
```

Đây là ví dụ tổng hợp cách sử dụng 5 thành phần, không thay thế thứ tự startup được quy định trong `AGENTS.md`. Khi kiểm tra tính năng hoàn chỉnh, cần bổ sung chạy ứng dụng/kiểm tra hành vi theo Definition of Done, không chỉ dựa vào build thành công.

## 8. Kết luận

| Khía cạnh | `starter/` | `solution/` |
|---|---|---|
| Yêu cầu ban đầu | Một prompt ngắn | Có tài liệu sản phẩm và kiến trúc |
| Hướng dẫn agent | Không có file hướng dẫn riêng | `AGENTS.md`, `CLAUDE.md` |
| Kiểm tra trước khi làm | Tự chọn lệnh npm | Có `init.sh` gom các bước |
| Theo dõi tính năng | Không có danh sách có cấu trúc | `feature_list.json` |
| Ngữ cảnh qua phiên | Không có nhật ký riêng | `claude-progress.md` |
| Cấu hình môi trường | Có `package.json` và cấu hình build/check | Bổ sung `@types/node` |

**Tóm lại trong phạm vi harness: `solution/` bổ sung 7 file hướng dẫn/quy trình/trạng thái, điều chỉnh `package.json` và không còn prompt tối giản `task-prompt.md`.**

---

Phạm vi: đối chiếu nội dung file tĩnh tại thời điểm tạo tài liệu; không cài dependency, không chạy build/test và không sửa mã nguồn ứng dụng.

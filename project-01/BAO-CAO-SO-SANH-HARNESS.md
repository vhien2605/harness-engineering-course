# Project 01 — Có harness vs prompt-only

Đánh giá ngày **2026-12-01**, dựa trên hành trình agent, code trong `practice/` và kiểm thử độc lập.

## 1. Kết quả theo tiêu chí của course

Đánh giá **tại lúc agent bàn giao**, không lấy kết quả reviewer chạy sau đó để thay đổi lịch sử.

| Tiêu chí | Có harness — `practice/solution` | Prompt-only — `practice/starter` |
|---|---|---|
| **Completion** | **Complete có điều kiện:** đã xác minh UI, chạy với `--no-sandbox`. | **Partial về bàn giao:** code/build/tests xong nhưng desktop launch chưa xác minh. |
| **First successful launch** | Đã ghi nhận launch thành công trước khi done; không có timestamp để tính thời gian. | Chưa xác minh launch thành công trước khi done; không tính được thời gian. |
| **Retries — human interventions** | Không thấy can thiệp trong đoạn trích; chưa biết tổng thực tế. | Không thấy can thiệp trong đoạn trích; chưa biết tổng thực tế. |
| **Missing items** | Không phát hiện thiếu chức năng cốt lõi trong luồng đã thử; còn blocker launch mặc định và vấn đề bảo mật. | Code có đủ chức năng cốt lõi; thiếu kiểm chứng desktop/UI và đường chạy đã xác nhận trên host. |
| **Premature stop** | Không nếu chấp nhận workaround; chưa đạt nếu bắt buộc chạy mặc định. | Có theo tiêu chí bàn giao chạy được: dừng khi launch còn blocked. Agent đã công khai, không giả nhận UI pass. |

**Lưu ý:** agent tự thử lại không tính là human intervention. “Chưa kiểm chứng” không đồng nghĩa “chưa implement”.

## 2. Harness giúp gì trong lượt này?

| Thành phần | Vai trò | Khác biệt quan sát được / lợi thế |
|---|---|---|
| `feature_list.json` | Chốt bốn mục cần hoàn thành và bằng chứng từng mục. | Có checklist đối chiếu, không chỉ lời “built the app”. |
| Definition of Done trong `AGENTS.md` | Yêu cầu window thật sự mở, không chỉ build pass. | Agent tiếp tục sau blocker sandbox, kiểm tra UI rồi mới kết thúc; prompt-only dừng khi launch chưa xác minh. |
| `init.sh` | Chuẩn hóa vòng cài dependency → check → build. | Có quy trình chạy lại rõ ràng. Prompt-only cũng tự chạy check/build tốt. |
| Tài liệu kiến trúc | Quy định ranh giới main/preload/renderer/services. | Có service tách biệt, dependency injection, IPC constants tập trung; giảm thiết kế tùy ý. |
| `claude-progress.md` + feature evidence | Lưu trạng thái, quyết định và blocker. | Phiên sau có điểm tiếp tục rõ; chưa đo lợi ích resume thực tế. |

**Lợi thế chính: harness đưa thêm trách nhiệm kiểm chứng về phía agent, thay vì để người dùng tự xác minh sau bàn giao.** Smoke script là do agent tạo trong lượt chạy, không phải được cấp sẵn.

## 3. Đối chiếu code và kiểm thử độc lập

| Hạng mục | Có harness | Prompt-only |
|---|---|---|
| Type check / build | PASS / PASS | PASS / PASS |
| Unit tests | **3 PASS**, kiểm tra luồng service chính. | **13 PASS**, nhiều case lỗi storage/retrieval hơn. |
| Smoke UI do agent bàn giao | Có `scripts/smoke.cjs`; chạy lại PASS. | Không có smoke UI tương đương. |
| Smoke UI chung của reviewer | **PASS** với `--no-sandbox`. | **PASS** với `--no-sandbox`. |
| Bốn chức năng Project 01 | Window, document list, hỏi qua IPC, local storage: đều qua luồng đã thử. | Cùng bốn chức năng: đều qua luồng đã thử. |
| `npm run dev` mặc định | **FAIL:** cấu hình SUID sandbox helper của host. | **FAIL:** cùng nhóm lỗi host. |
| Workaround launch | Dev runner nhận cờ: `npm run dev -- --no-sandbox`. | Dev runner không forward cờ; reviewer gọi Electron trực tiếp sau build. |
| Tính năng phụ | Dark UI, refresh, lưu Q&A history. | Search, xóa, scope câu hỏi, citation highlight, dedupe import. |
| Tổ chức code | Ba service, DI, IPC constants tập trung. | Store/retrieval riêng; IPC string lặp, main xử lý file import. |
| Sandbox trong source | **`sandbox: false`** tại `src/main/main.ts:16`. | `sandbox: true` tại `src/main/main.ts:59`. |
| `npm audit` | **9 advisory:** 4 moderate, 3 high, 2 critical. | **0 advisory được báo** sau nâng dependency. |

Smoke reviewer kiểm tra cửa sổ thật, import fixture qua IPC, đọc tài liệu, nhập/gửi câu hỏi từ React UI, hiện citation và persistence sau reload. Kết quả native file dialog được giả lập; không phải kiểm thử mọi thao tác hay mọi loại dữ liệu.

**Cả hai chạy được trong review không xóa đi khác biệt lúc bàn giao:** harness đã xác minh trước khi done, prompt-only chưa làm bước đó.

## 4. Kết luận và giới hạn

| Kết luận | Đánh giá |
|---|---|
| Harness có lợi thế gì rõ nhất? | **Kỷ luật hoàn tất, kiểm chứng end-to-end và bằng chứng dễ truy vết.** |
| Harness có tạo code tốt hơn mọi mặt không? | **Không.** Prompt-only có nhiều tính năng phụ, test case và kết quả audit tốt hơn trong lượt này. |
| Harness hiện tại thiếu gì? | Security/default-launch gate: vẫn đánh dấu pass khi cần workaround, tắt sandbox và còn advisory. |
| Có chứng minh nhanh hơn, ít human retries hơn không? | **Chưa:** thiếu timestamp và intervention log. |
| Có thể khái quát từ thí nghiệm này không? | Chưa: chỉ một lượt mỗi bên; dependency cũng khác nhau. |

`--no-sandbox` chỉ là workaround phát triển tin cậy, **không phải fix production**. Nếu bắt buộc launch mặc định không workaround, cả hai chỉ **Partial**. Lần sau nên dùng cùng acceptance smoke, ghi thời gian và human interventions, tách trạng thái **functional / launch / security**.

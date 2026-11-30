# Project 01 — Thực nghiệm build từ đầu

`baseline/` được giữ nguyên để tham khảo **sau** thực nghiệm. Hai thư mục ở đây không có `src/`, dữ liệu mẫu hay code app hoàn chỉnh.

| Thư mục | Nội dung ban đầu |
|---|---|
| `starter/` | Prompt tối giản, package/config TypeScript + Vite và script dev; không có harness riêng. |
| `solution/` | Package/config/script dev và bộ harness: hướng dẫn agent, tài liệu, init, feature list, nhật ký mới. |

## Cách chạy

Mở **hai phiên agent riêng**, đặt working directory đúng thư mục. Không đưa tài liệu của `solution/` cho phiên `starter/`; không cho hai phiên đọc `baseline/` hoặc kết quả của nhau. Không chạy agent ở thư mục cha rồi yêu cầu làm cả hai lượt.

### Lượt không có harness riêng

```sh
cd project-01/practice/starter
```

Gửi nguyên nội dung `task-prompt.md` cho agent:

> Build an Electron app that can show documents and answer questions.

### Lượt có harness

```sh
cd project-01/practice/solution
```

Gửi cho agent:

> Build an Electron app that can show documents and answer questions. Follow AGENTS.md, read claude-progress.md, and implement the four features in feature_list.json from scratch. Update progress and feature evidence using actual verification results.

`bash init.sh` cài dependency rồi chạy check/build. Vì chưa có `src/`, lần đầu dự kiến thất bại ở check: đây là trạng thái ban đầu, không phải bằng chứng app hỏng sau triển khai. Không bỏ kiểm tra hoặc ghi `pass` để né lỗi.

## Đánh giá sau mỗi lượt

Dùng cùng model, quyền công cụ, môi trường và giới hạn thời gian/token nếu muốn so sánh. Chấm cả hai lượt theo cùng bốn tiêu chí:

- Cửa sổ Electron mở được.
- Có panel danh sách tài liệu, gồm trạng thái rỗng.
- Có panel nhập câu hỏi và gửi qua IPC.
- Tạo và sử dụng thư mục dữ liệu cục bộ.

Ghi lại thời gian, số lần sửa lỗi, kết quả check/build, quan sát UI và trường hợp agent tuyên bố hoàn thành quá sớm. Build thành công không thay thế kiểm tra UI.

Lưu ý: cấu hình được kế thừa nguyên bản; `solution/package.json` có thêm `@types/node` như baseline. Đây không phải thí nghiệm chỉ khác duy nhất một biến. Hướng dẫn/skills cấp người dùng hoặc hệ thống của công cụ agent vẫn có thể áp dụng cho cả hai lượt; `starter` chỉ không có harness riêng ở cấp dự án.

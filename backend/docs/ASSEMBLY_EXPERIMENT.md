# Thống kê chọn số và ghép vé trên /analyze

## Bộ ghép dựa trên bằng chứng lịch sử

Ứng viên mới `logistic_history_assembly`, policy `historical-assembly-v1`, được chốt riêng; snapshot cũ và các cách ghép cũ giữ nguyên làm đối chứng. Cờ AI_LAB_CHALLENGERS_ENABLED cũng áp dụng cho ứng viên này.

- Dùng Logistic không feedback trên đúng lịch sử hợp lệ trước kỳ. Xét toàn bộ C(12,6)=924 tổ hợp từ 12 số có điểm cao nhất; không sinh candidate ngẫu nhiên và không dùng seed.
- Điểm một tổ hợp = trung bình điểm Logistic chia nền 6/N + 0,15 × trung bình tín hiệu cặp − chi phí trùng với các vé đã chọn. Tín hiệu cặp là tanh(log(lift)); lift = ((số kỳ cùng xuất hiện + 32 × nền cặp)/(T+32))/nền cặp, với nền cặp=30/(N×(N−1)). Chi phí trùng là 0,10 × trung bình (số chung/6)^2; bằng 0 cho vé đầu. Đây là objective cố định, không phải xác suất của vé.
- Chọn lần lượt 5 tổ hợp khác nhau có điểm tốt nhất; hòa điểm xử lý theo thứ tự ranking có tie-break số tăng dần. Toàn bộ số trong vé thuộc top 12 theo dữ liệu, không thêm số để tăng độ phủ toàn miền. Hai lịch sử có cùng điểm số nhưng đồng xuất hiện khác nhau có thể chọn tổ hợp khác nhau.
- Đóng băng `selectionEvidence` trên từng snapshot: phiên bản, khoảng dữ liệu, số kỳ, điểm ghép và thành phần, hạng/điểm từng số, số lần xuất hiện, số lần trong 10 kỳ gần nhất, số kỳ vắng, tần suất suy giảm và đóng góp logit của bốn feature theo trọng số đã học. Lưu thêm ba cặp có lift cao nhất trong vé và số lần đồng xuất hiện. Compact projection/API giữ bằng chứng này; GET không dựng lý do từ dữ liệu sau kỳ quay.
- UI giải thích mỗi số từ dấu và độ lớn đóng góp đã lưu; không coi mọi feature là tín hiệu dương. Không có đóng góp dương thì nói rõ. Điểm chưa hiệu chuẩn, khoảng vắng không có nghĩa “đến lượt”; đồng xuất hiện quá khứ không xác nhận sẽ lặp lại. Bộ mới được ghim trước trong khu vực thử nghiệm để dễ xem, không tuyên bố thắng đối chứng.
- Benchmark thời gian thêm cùng ứng viên trên đúng prefix trước target, cùng ngân sách, xuất cả bằng chứng và chẩn đoán. So cặp prospective mở rộng sang ứng viên mới, bỏ `historyAssemblyPolicy` khi so cấu hình scorer vì đây là cấu hình ghép vé. Chính sách chưa được tự chọn/promote theo kết quả; cần các kỳ tương lai để xác nhận hiệu quả.

Kiểm thử bổ sung: MEGA/POWER, tính quyết định khi đổi thứ tự input, 5 vé khác nhau trong top 12, kiểm tra lại count/lift/đóng góp, phản ứng với lịch sử cặp khi điểm từng số bằng nhau, bằng chứng bất biến khi dữ liệu sau đó đổi, serialize và đọc lại qua predictions; UI thể hiện lý do đã lưu và phân biệt đối chứng cũ. Test PostgreSQL đọc lại selectionEvidence được bổ sung nhưng cần cấu hình database test riêng.

## Hiện tượng và bằng chứng

Tỷ lệ có vé khớp ≥3 không phân biệt chọn thiếu số với chọn được số nhưng rải trên nhiều vé. Trang thực tế `https://analyze-frontend.onrender.com/analyze` dùng backend `https://analyze-project.onrender.com`, gọi `GET /api/ai-lab/predictions?category=MEGA&async=true` rồi đọc `/api/page-jobs/{id}`.

Kiểm tra production ngày 15/12/2026: tính lại giao số trên 185 vé của recency (21 kỳ) và shrunk_frequency (16 kỳ), đối chiếu actualNumbers với `GET /api/numbers?category=MEGA`; không thấy sai lệch số khớp hoặc tỷ lệ. Đây là đối chiếu nội bộ database, không phải xác minh độc lập nguồn Vietlott. Chưa có chẩn đoán rải số hoặc phép so sánh cách ghép trên cùng tập kỳ ở trang dự đoán.

## Phạm vi triển khai

API predictions giữ nguyên các trường cũ, thêm `assemblyExperiment`. Tính từ compact read projection đã kiểm tra snapshot trước kỳ, không fit lại hoặc sinh vé quá khứ. Đọc thống kê không ghi ledger, không đọc lại toàn bộ raw history. Cache chung 30 giây và version của page job được đổi theo code thống kê.

- Mỗi hàng tổng hợp là một model/cohort (modelVersion, codeVersion, configurationHash); không gộp phiên bản.
- Chỉ nhận đủ 5 slot, 5 vé khác nhau kể cả sau sắp số, cùng history và cohort. Mỗi vé có 6 số phân biệt trong miền của loại xổ số.
- Sau 19:00 giờ Việt Nam, cả 5 vé phải SETTLED cùng actualNumbers/resultFingerprint. Tính lại giao số để kiểm tra matched; loại dữ liệu sai thay vì sửa ledger trong GET. Kết quả sửa lại dùng settlement mới nhất.
- Hợp vé: tập số khác nhau của cả 5 vé. `unionHits` là giao với kết quả; `bestTicketHits` là số khớp lớn nhất trên một vé; `assemblyGap = unionHits - bestTicketHits`.
- Với mỗi mức k=3/4/5: cơ hội = số kỳ unionHits≥k; đạt = số kỳ bestTicketHits≥k; bị rải = cơ hội−đạt; chuyển đổi = đạt/cơ hội. Không có cơ hội trả null, không phải 0%. Tỷ lệ kỳ đạt = đạt/tổng kỳ đã đối soát, gồm cả kỳ không trúng.
- Hiển thị độ rộng hợp vé TB/min/max, histogram hợp vé và vé tốt nhất 0–6, khoảng Wilson 95% mô tả (không điều chỉnh nhiều phép so sánh), chi tiết từng kỳ/vé với số đúng được đánh dấu; lọc mô hình và lọc kỳ union≥3/best≤2; xuất JSON.
- So cặp ghép gốc, phủ rộng, tập trung, kết hợp chỉ khi cùng category/ngày, modelVersion/codeVersion, historyHash, ranking đã lưu, cấu hình scorer và fingerprint kết quả. Bỏ riêng các cấu hình generator khi so scorer. Mỗi cặp cohort giữ riêng, cùng tập kỳ và đúng 5 vé mỗi phía. Ranking thiếu không được suy diễn hoặc tạo lại.

Phần bộ thử nghiệm hiển thị lại các vé đã lưu cho kỳ tới từ groups của cùng API, không tự sinh khi mở trang. Nút chốt/đối soát dùng POST `/api/ai-lab/run?async=true` có sẵn; chỉ sau người dùng bấm, giữ cơ chế freshness/cutoff/first snapshot. Sau tác vụ, trang GET lại predictions; lỗi NOT_SAVED/BUSY/CAPTURE_DISABLED được báo đúng. Đổi loại hủy xử lý phản hồi cũ; tác vụ server đã nhận vẫn có thể tiếp tục.

Benchmark chỉ tải khi người dùng mở phần nghiên cứu rồi bấm chạy. Giữ cách chia thời gian/tuning trước outer của runner hiện có; thêm cùng chỉ số assembly vào summary và giữ diagnostics từng kỳ trong JSON. Budget summary dùng budget thực của request (1–5), không mặc định sai thành 5. Phát lại là dữ liệu phát triển, không được nhập vào ledger tương lai; không tự promote cấu hình theo kết quả đã biết.

## Kiểm chứng và giới hạn

Các test tái hiện hợp vé đúng 6 nhưng best chỉ 2; mức ≥3/4/5; mẫu số cơ hội bằng 0; thiếu/trùng vé; settlement sai/thu hồi/sửa; cutoff 19:00; khác lịch sử/ranking/phiên bản không được so cặp; thứ tự snapshot không đổi kết quả; category không lẫn; API chỉ đọc không fit/ghi. Test PostgreSQL `ResearchStorePostgresTest` bổ sung chốt, đối soát và đọc lại thống kê qua store/service mới, cần database test riêng qua WORKSPACE_TEST_JDBC.

Chạy frontend build + test:ci và backend mvn verify; ghi kết quả thực tế khi bàn giao. Kiểm thử PostgreSQL bị skip khi không có cấu hình database test. Chưa triển khai hoặc xác minh luồng mới trên Render trong lượt thay đổi này. Khi triển khai cần bấm chốt, ghi HTTP/status tác vụ, đọc lại vé sau tải trang, đối chiếu settlement với API numbers và thống kê trên cùng nhóm phiên bản. Chưa có kết luận tăng khả năng trúng; độ phủ nhiều số tự nó không chứng minh chất lượng chọn số.

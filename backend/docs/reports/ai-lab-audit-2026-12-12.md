# Đối chiếu AI Lab đã chốt trước kỳ — 12/12/2026

## Nguồn và phép tính

- Nguồn: bản đọc `/api/ai-lab?category=MEGA|POWER&page=...` từ Render đã lưu tại thư mục tạm `ai-lab-render-20261212` trong phiên làm việc. MEGA có 740 hàng; POWER chỉ có 500 hàng đọc được, ba trang POWER cuối bị lỗi/trống. Không coi đây là dữ liệu trực tiếp đang chạy tại thời điểm đọc báo cáo.
- Chỉ nhận batch năm vé có đủ slot 0–4, cùng cohort, settlement `SETTLED`, sáu số kết quả giống nhau và `matched` khớp phép giao hai tập sáu số. Mỗi kỳ/thuật toán tính một lần nếu bất kỳ vé nào khớp từ ba số. Không chọn lại tham số theo kết quả của kỳ được đánh giá.
- Các số dưới đây là kết quả các dự đoán đã lưu trước kỳ, không phải kết quả backtest tạo lại vé. Chúng không đo trực tiếp chất lượng gợi ý thay một số vừa thêm.

## Kết quả quan sát

| Loại | Thuật toán | Kỳ hợp lệ | Kỳ có vé khớp ≥3 | Khớp ≥4 | Số khớp trung bình/vé |
| --- | --- | ---: | ---: | ---: | ---: |
| MEGA | Recency | 20 | 4 | 0 | 0,860 |
| MEGA | Tần suất làm trơn | 15 | 3 | 0 | 0,867 |
| MEGA | Logistic gốc | 20 | 0 | 0 | 0,780 |
| MEGA | Logistic ghép kết hợp | 11 | 2 | 0 | 0,909 |
| MEGA | Logistic học phản hồi + độ phủ | 14 | 2 | 0 | 0,871 |
| POWER | Recency | 11 | 1 | 0 | 0,636 |
| POWER | Logistic + độ phủ | 11 | 2 | 0 | 0,727 |
| POWER | Logistic ghép kết hợp | 10 | 2 | 0 | 0,560 |

Trên cùng 15 kỳ MEGA có đủ cả Recency và Tần suất làm trơn, mỗi mô hình đạt 3/15 kỳ; sáu kỳ trúng không trùng nhau, nên hợp hai bộ năm vé đạt 6/15. So sánh này giữ ngân sách mười vé, không chứng minh tín hiệu dự đoán vì còn cần đối chứng mười vé ngẫu nhiên và thêm kỳ độc lập.

## Đối chứng và giới hạn kết luận

Với vé sáu số chọn đều, xác suất một vé khớp ≥3 số là 2,383% cho MEGA và 1,333% cho POWER (phân phối siêu bội). Nếu năm vé độc lập, xác suất có ít nhất một vé khớp ≥3 là khoảng 11,36% MEGA và 6,49% POWER. Đây chỉ là mức tham chiếu lý thuyết: các vé AI Lab cùng mô hình có tương quan và các mô hình đã được xem nhiều lần. MEGA Recency 4/20 so với kỳ vọng 2,27/20 theo tham chiếu này, nhưng xác suất đuôi nhị thức xấp xỉ 18,6%; chưa đủ bằng chứng khẳng định mô hình hơn ngẫu nhiên. Trung bình một vé chọn đều kỳ vọng 0,800 số khớp ở MEGA, 0,655 ở POWER.

Đối chiếu theo thời gian không cho thấy Recency MEGA đang tăng: 10 kỳ đầu đạt 2/10, 10 kỳ gần nhất cũng 2/10. Báo cáo phát triển `concentration-study-2026-11-15.json` trên 19 kỳ MEGA khác cho thấy uniform 3/19, tần suất 1/19, Logistic gốc 2/19 kỳ có vé khớp ≥3; đó là replay phát triển, không được gộp vào mẫu production ở trên.

**Khoảng trống chính:** API danh sách AI Lab đang trả vé và settlement nhưng bỏ bảng điểm toàn bộ số đã lưu trong snapshot. Do đó bản xuất đã đọc không thể tái hiện chính xác gợi ý thay số của các kỳ cũ để so cặp vé gốc/vé sau thay. Chưa có đo lường cho quy tắc “thay số hạng thấp bằng số hạng cao”. Điểm AI Lab hiện là điểm xếp hạng chưa hiệu chuẩn thành xác suất trúng; thứ hạng cao hơn không đồng nghĩa tỷ lệ trúng đã được chứng minh cao hơn.

## Việc cần kiểm chứng trước khi nói phương pháp thay số tốt hơn

Đọc lại snapshot có `explanation` đã lưu trước từng kỳ từ cùng nguồn dữ liệu, tạo đúng một cặp thay theo quy tắc hiện tại cho mỗi vé hợp lệ, rồi tính kết quả cặp trên từng kỳ đã chốt. Báo cáo số kỳ/vé đủ điểm, số kỳ đạt ≥3 của gốc và sau thay, chênh lệch ghép cặp và từng lần tăng/giảm. Giữ kỳ đánh giá ngoài giai đoạn chọn quy tắc; đối chiếu cả ngân sách vé và phương pháp ngẫu nhiên. Nếu Render tiếp tục lỗi, cần bản xuất snapshot đầy đủ từ hệ thống lưu trữ để làm phép đo này; không thay bằng kết quả đã nhìn thấy sau giờ quay.

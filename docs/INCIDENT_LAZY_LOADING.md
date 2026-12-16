# T?i tang d?n AI Lab và d? doán

## Hi?n tu?ng và cách tái hi?n
M? /ai-lab ho?c /analyze: giao di?n tru?c dây nh?n toàn b? nhóm mô hình.

## B?ng ch?ng tru?c khi s?a
ForecastApiService g?i GET /api/ai-lab và /api/ai-lab/predictions qua page jobs. Controller tr? toàn b? groups. Ðây là lu?ng d?c, không thay d?i luu d? li?u.

## Nguyên nhân và ph?m vi s?a
Thêm GET /api/ai-lab/incremental v?i count m?c d?nh 1, hasMore; nút Show thêm tang count và g?i API l?i. Gi? endpoint cu d? tuong thích. Ðua assembly experiment lên tru?c danh sách d? doán. Backend v?n t?ng h?p toàn b? d? li?u qua cache hi?n có; chua t?i uu truy v?n hay tính toán theo nhóm.

## Ki?m ch?ng b?t bu?c
Frontend build thành công; test:ci 114/114 d?t, g?m ki?m tra request count=1 r?i count=2. Backend mvn verify du?c ch?y. Chua do th?i gian trên deployment, chua xác nh?n thao tác giao di?n th?c t? qua trình duy?t. Không có thay d?i lu?ng ghi và không tuyên b? dã xác minh luu d? li?u.

## K?t qu? bàn giao
Gi?m s? nhóm truy?n v? và render ban d?u. Show thêm t?i l?i ph?n danh sách tích luy; không ph?i truy v?n ch? riêng nhóm m?i. Hi?u nang t?ng h?p backend c?n do thêm trên deployment.

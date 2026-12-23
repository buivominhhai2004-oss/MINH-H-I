# Kế hoạch: Ứng dụng Kiểm kê thanh lý

## Trải nghiệm chính
- Thay trang mẫu tại `/` bằng ứng dụng tiếng Việt, chạy tốt trên điện thoại và máy tính, ưu tiên thao tác kiểm kê nhanh.
- Quản lý nhiều đợt độc lập; mở đợt, tìm/lọc sản phẩm, xem tổng số dòng và tổng số lượng; tạo, sửa và xóa có xác nhận.
- Nhập tên, phân loại, màu, phần trăm tùy ý 0–100, nhiều tình trạng/lỗi, ghi chú, số lượng mặc định 1 và một ảnh tùy chọn. Hỗ trợ chụp/chọn ảnh, xem và thay ảnh.
- Chỉ cộng số lượng khi toàn bộ trường nhận diện trùng trong cùng đợt; ảnh không tham gia so khớp. Khác một trường thì tạo dòng mới.
- Xuất Excel `.xlsx` gồm chi tiết có ảnh nhúng và sheet tổng hợp đúng theo đợt đang mở.
- Thêm màn hình đăng nhập để lưu dữ liệu theo tài khoản và dùng lại trên nhiều thiết bị. Chờ câu trả lời về hồ sơ cá nhân trước khi viết bất kỳ mã đăng nhập nào.

## Dữ liệu và bảo vệ
- Dùng Lovable Cloud để lưu đợt, dòng kiểm kê, danh mục và ảnh lâu dài; mỗi bảng có quyền truy cập theo tài khoản.
- Thiết kế thao tác cộng dồn để an toàn khi hai thiết bị nhập cùng lúc; không gộp dữ liệu giữa hai đợt.
- Lưu ảnh nguyên bản trong kho riêng tư; danh sách chỉ căn ảnh trong ô vuông mà không bóp méo.
- Giữ bản nhập chưa đồng bộ trên thiết bị khi mất mạng và báo rõ trạng thái đồng bộ.

## Chi tiết kỹ thuật
- Dùng trang và thành phần hiện có của TanStack Start, thiết kế màu qua token trong `src/styles.css`, và kiểm thử quy tắc nhận diện dòng/cộng số lượng.
- Dùng đăng nhập Lovable Cloud; chỉ tạo bảng hồ sơ nếu người dùng yêu cầu. Email xác nhận giữ theo mặc định.
- Tách bảng đợt và dòng kiểm kê bằng mã đợt; tạo khóa nhận diện và thao tác upsert nguyên tử để xử lý nhập đồng thời.
- Dùng kho ảnh riêng tư, giới hạn quyền đọc/ghi theo chủ tài khoản; tạo `.xlsx` trong trình duyệt với ảnh nhúng trực tiếp.
- Kiểm tra trang chính, luồng tạo đợt/nhập/tìm/lọc/xuất và bố cục điện thoại trước khi hoàn tất.

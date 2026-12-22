# NexusPort App

## Bản Android 1.0.1

Dashboard thống kê toàn bộ chuyến theo tài xế: tổng, chưa hoàn tất, hoàn thành,
đã hủy. Số liệu lấy từ backend, độc lập với trang đang xem; backend cũ được hỗ trợ
bằng tổng của các bộ lọc. Danh sách chuyến có phân trang và tự cập nhật khi trở lại
app/nhận sự kiện. Nút Thông tin mở bảng trượt gồm xe, lịch hẹn, cont, loại hàng,
khối lượng, seal và vị trí thực tế của đúng lượt.

Backend đi kèm bổ sung `summary` cho API danh sách và `containers` cho API chi tiết
chuyến. Cần triển khai các thay đổi backend cùng app để nhận đủ thông tin vị trí và
báo sự cố qua `POST /api/driver/trips/:id/incidents`. API xác minh chuyến thuộc tài
xế; báo cáo từ tài xế được chuyển tới điều độ, không tự tạo phí hư hỏng.

Build APK đã nhúng JavaScript (không cần Metro):

```powershell
npm run build:apk
```

Cần Android SDK, JDK 17+ và hai địa chỉ `EXPO_PUBLIC_API_URL`,
`EXPO_PUBLIC_NODE_CORE_URL` trong `.env.local`. APK ở `dist/apk/`. Cấu hình hiện tại
sử dụng khóa debug của dự án cho bản cài thử; chưa cấu hình khóa phát hành Play Store.
Không đưa khóa ký hoặc token vào Git. Thư mục android/ được sinh bởi Expo prebuild
nếu chưa tồn tại; version và versionCode lấy từ app.json khi sinh mới.

## Chạy ứng dụng

Bản 1.0.4 tải sẵn chuyến đang hoạt động ngay sau khi có booking, không phải đợi
thống kê chuyến. Màn Hành trình lần đầu có màn tải riêng, không hiện tạm timeline,
điểm giao nhận hay bản đồ. Quay lại tab hiện ngay tiến độ vừa xem và cập nhật nền;
dữ liệu tạm chỉ nằm trong phiên đăng nhập, tách theo booking/container. Yêu cầu
tải sẵn và màn hình dùng chung một request. Cập nhật nền dùng chỉ báo nhỏ, thao tác
kéo để làm mới chỉ hiện khi người dùng chủ động kéo. Đổi chuyến không phải chờ
yêu cầu của chuyến cũ.

1. Chạy backend Express và database của `NexusPort-Backend-Website`.
2. `npm install`, sau đó `npm run web` trong repo này.
3. Khi chạy local, app dùng Express ở cổng `3001` và Node Core ở cổng `4000`. Trên trình duyệt mặc định là `localhost`. Expo trên điện thoại dùng địa chỉ LAN của máy chạy Metro. Nếu backend chạy trên máy khác, đặt `EXPO_PUBLIC_API_URL` và `EXPO_PUBLIC_NODE_CORE_URL` trong `.env.local` rồi khởi động lại Expo.
4. APK Android ký release dùng `https://api.nexusport.io.vn` và `https://node-core-production-dad3b405.up.railway.app`. Có thể build APK trên cùng máy đang dùng `.env.local` để phát triển. Bản 1.0.3 sửa địa chỉ Node Core cũ trả HTTP 404 “Application not found”, khiến màn hình không tải được hành trình và khóa xác nhận. Cài bản mới rồi cập nhật lại để lấy tiến độ từ máy chủ; không cần tạo lại booking hay xác nhận lại bước đã được lưu.

Các lệnh khởi động dùng `scripts/expo.cjs` để bỏ HTTP metadata cache của Expo SDK 54, tránh lỗi `Body is unusable: Body has already been read` khi cache không ghi/đọc được. Metro vẫn giữ cache và app vẫn gọi backend bình thường. Không cần sửa `node_modules` hoặc cài lại thư viện. Nếu không kết nối được dịch vụ Expo, dùng `npm run web:offline`; chế độ này chỉ bỏ các request của công cụ Expo, không tắt request backend trong app.

## Cấu trúc

```text
app/                         # Expo Router: màn hình và khai báo route
src/
  config/api.ts              # Một nơi cấu hình địa chỉ backend
  lib/apiClient.ts           # HTTP, JWT, timeout, lỗi và sự kiện hết phiên
  features/
    auth/
      types.ts               # Kiểu user và session
      roles.ts               # Vai trò được hỗ trợ và route tương ứng
      sessionStorage.ts      # Lưu, đọc, xóa phiên; loại bỏ phiên demo cũ
      authService.ts         # API đăng nhập và khôi phục phiên
      AuthProvider.tsx       # Trạng thái phiên dùng chung trong React
    driver/
      services/              # API chuyến xe và Socket.IO
    bookings/
      types.ts               # Booking, container, thông báo và hồ sơ tài xế
      bookingService.ts      # API booking được giao và thông báo
      BookingProvider.tsx    # Dữ liệu chung, tự cập nhật khi app mở
      bookingPresentation.ts # Nhãn trạng thái và định dạng thời gian
      components/            # Card booking, thông báo và các khối dùng chung
tests/                       # Kiểm tra hợp đồng HTTP và vòng đời phiên
```

Thêm tính năng mới dưới `src/features/<tên>/`; đặt API trong `services/`, xử lý state/tải dữ liệu trong `hooks/`, giao diện dùng lại trong `components/`. Các request HTTP đi qua `src/lib/apiClient.ts`. Không tự cấp role, hardcode token hay lưu mật khẩu trên client.

## Đăng nhập thật

- `POST /api/auth/login`: gửi username/email và password; lưu JWT cùng thông tin user do backend trả về. Mật khẩu không được lưu.
- `GET /api/auth/me`: kiểm tra phiên khi mở/reload app. Lỗi mạng cho phép thử lại; token hết hạn hoặc tài khoản bị khóa sẽ yêu cầu đăng nhập lại.
- Quyền truy cập route được kiểm tra bằng `Stack.Protected`; backend tiếp tục kiểm tra quyền và quyền sở hữu dữ liệu.
- App hỗ trợ Driver, Gate Officer, Yard Operator và Berth Staff (dùng giao diện Yard hiện có). Các role quản trị/nhà vận chuyển sử dụng website. Chọn vai trò khác với tài khoản thật sẽ bị từ chối.
- Phiên giả lập cũ không có JWT sẽ được xóa. Cần đăng nhập lại bằng tài khoản thật do admin cấp.
- Trang chủ Driver dùng booking được giao, thông báo và lịch hẹn thật. Lịch sử chuyến mở danh sách chuyến đã hoàn thành. Các API tự giới hạn dữ liệu theo tài khoản đăng nhập.

## Luồng demo booking

Xem [hướng dẫn demo](docs/driver-booking-demo.md). Backend cần migration `20261017_014_driver_booking_feed.sql` (đã áp dụng trên database đang kết nối). Khi thay source backend, khởi động lại Express nếu không dùng nodemon.

Admin cấp Driver theo thứ tự: chọn vai trò → chọn công ty vận tải → chọn hồ sơ tài xế của công ty → lưu tài khoản. Tài khoản và liên kết được lưu trong một transaction. Công ty quản lý hồ sơ trong `drivers`, tài khoản nằm trong `users`, liên kết qua `drivers.user_id`; công ty của Driver được xác định từ hồ sơ, không suy đoán theo tên hoặc gán thêm membership nhà vận chuyển.

App gọi `/api/driver-bookings/feed` mỗi 8 giây khi đang mở. Thông báo được lưu tại backend và phát sinh từ booking được phân công, duyệt, đổi lịch hoặc hủy/từ chối. Chạm thông báo mở đúng chi tiết booking. Lịch hẹn chỉ hiển thị booking đã duyệt/sẵn sàng. Thông báo đẩy khi đóng app chưa nằm trong phạm vi này.

## Phạm vi dữ liệu

Đăng nhập, danh tính, booking được giao, chi tiết hàng/xe, thông báo, lịch hẹn, API chuyến xe và điều hướng Yard đã nối backend. Các màn hình QR check-in, tra cứu container và nghiệp vụ Gate/Yard còn dữ liệu mẫu; cần tích hợp API riêng trước khi sử dụng nghiệp vụ thật.

## Smart Route (NXP-114)

Chạy Node Core tại `http://localhost:4000` cùng database PostgreSQL và các migration Smart Route. Nếu Node Core có địa chỉ khác, đặt `EXPO_PUBLIC_NODE_CORE_URL` trong `.env.local`. Các request dùng JWT của phiên đăng nhập hiện tại. Node Core xác định hồ sơ Driver qua `drivers.user_id`.

Mở **Smart Route** từ trang chủ hoặc **Booking → container → Smart Route**. Tuyến luôn được giới hạn theo booking và container; sau khi Gate xác nhận xe qua cổng, app lấy Operation Order và Yard Location qua `/api/v1/drivers/me/routes`. Sơ đồ hiển thị đường nội bộ, các Block/Slot, sức chứa ô, tuyến khả dụng và khu vực hạn chế/ùn tắc. Đây là bản đồ bãi theo mốc xác nhận, không phải định vị GPS.

Driver xác nhận **đã đến điểm giao nhận** qua endpoint `progress`, chờ Yard hoàn tất Operation Order, rồi xác nhận tình trạng container qua `confirm-container` (`OK`, `DAMAGED`, `ISSUE`, ghi chú tối đa 1.000 ký tự). App chuyển sang tuyến đến cổng ra khi backend xác nhận toàn bộ booking đủ điều kiện. Gate In / Gate Out do nhân viên cổng xác nhận; Driver không tự thay đổi hai trạng thái này. Điều độ theo dõi cùng trạng thái từ backend.

Màn hình tải lại mỗi 15 giây, khi app hoạt động trở lại và khi nhận sự kiện Yard/Dispatcher từ Node Core. Khi điểm đến, điều kiện đường hoặc phiên bản bản đồ thay đổi, app hiển thị tuyến mới; nếu không có tuyến khả dụng sẽ hiện thông báo từ backend. Lỗi kết nối tắt thao tác xác nhận và ẩn tuyến cũ cho đến khi tải lại thành công. Dữ liệu bản đồ thiếu hoặc hết hạn không được thay bằng tuyến GPS giả định.

## Kiểm tra

```sh
npm run test:auth
npm run test:bookings
npm run test:smart-route
npx tsc --noEmit
npx expo export --platform web
```

Các test auth dùng HTTP/storage giả lập để kiểm tra hợp đồng và các tình huống lỗi, không tạo hoặc sửa tài khoản trong database.

export const studioRoutesVi = Object.freeze({
  '#composer': 'Soạn thử',
  '#assistants': 'Trợ lý',
  '#squads': 'Nhóm trợ lý',
  '#workflows': 'Quy trình',
  '#tools': 'Công cụ',
  '#numbers': 'Số điện thoại',
  '#voices': 'Thư viện giọng nói',
  '#keys': 'Khóa API',
  '#files': 'Tệp',
  '#staff': 'Điện thoại nhân viên',
  '#suites': 'Bộ kiểm thử',
  '#evals': 'Đánh giá',
  '#boards': 'Bảng theo dõi',
  '#cases': 'Yêu cầu hỗ trợ',
  '#issues': 'Sự cố',
  '#monitors': 'Giám sát',
  '#notifiers': 'Thông báo',
  '#calls': 'Nhật ký cuộc gọi',
  '#chats': 'Nhật ký trò chuyện',
  '#sessions': 'Nhật ký phiên',
  '#outputs': 'Kết quả có cấu trúc',
  '#analytics': 'Phân tích chất lượng',
  '#metrics': 'Chỉ số',
  '#connections': 'Kết nối',
  '#integrations': 'Tích hợp',
  '#organization': 'Tổ chức',
  '#privacy': 'Quyền riêng tư',
  '#members': 'Thành viên'
})

const shellVi = Object.freeze({
  'Yardline · Management': 'Yardline · Quản trị',
  'Display language': 'Ngôn ngữ giao diện',
  'Switching language will discard this unsaved assistant draft. Continue?': 'Đổi ngôn ngữ sẽ bỏ bản nháp trợ lý chưa lưu. Anh có muốn tiếp tục không?',
  'Open your workspace': 'Mở không gian làm việc',
  'Choose the management token file from your local studio to manage assistants, phone numbers and keys.': 'Chọn tệp mã truy cập của Studio trên máy để quản lý trợ lý, số điện thoại và khóa API.',
  'Management token': 'Mã truy cập quản trị',
  'Unlock workspace': 'Mở khóa',
  'Choose token file': 'Chọn tệp mã truy cập',
  'Unable to unlock. Check the studio token and try again.': 'Không thể mở khóa. Hãy kiểm tra mã truy cập Studio rồi thử lại.',
  'Select the small token file created by this studio.': 'Hãy chọn tệp mã truy cập do Studio này tạo.',
  'Unable to open this view. Check your connection and unlock the workspace again.': 'Không thể mở trang. Hãy kiểm tra kết nối rồi mở khóa lại.',
  'Loading…': 'Đang tải…',
  'Lock workspace': 'Khóa Studio',
  'Expand sidebar': 'Mở rộng thanh bên',
  'Collapse sidebar': 'Thu gọn thanh bên',
  'Search navigation': 'Tìm trong menu',
  Search: 'Tìm kiếm',
  Menu: 'Menu',
  Manage: 'Quản trị',
  Workspace: 'Không gian làm việc',
  Build: 'Xây dựng',
  Test: 'Kiểm thử',
  Observe: 'Theo dõi',
  Settings: 'Cài đặt',
  'Dispatch handset ↗': 'Điện thoại điều phối ↗',
  'Sample desk ↗': 'Bản dùng thử ↗',
  owner: 'Chủ sở hữu',
  admin: 'Quản trị viên',
  editor: 'Biên tập viên',
  viewer: 'Người xem'
})

export function studioLocale(value) {
  return value === 'vi' ? 'vi' : 'en'
}

export function studioTranslator(locale, translations = shellVi) {
  return text => locale === 'vi' && Object.hasOwn(translations, text) ? translations[text] : text
}

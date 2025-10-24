-- Thêm dữ liệu mẫu
USE ibanking;
GO
-- Clean existing data (DEV only)
IF OBJECT_ID('finance.Ledger') IS NOT NULL DELETE FROM finance.Ledger;
IF OBJECT_ID('payments.Otps') IS NOT NULL DELETE FROM payments.Otps;
IF OBJECT_ID('payments.PaymentStateChange') IS NOT NULL DELETE FROM payments.PaymentStateChange;
IF OBJECT_ID('payments.PaymentIntents') IS NOT NULL DELETE FROM payments.PaymentIntents;
IF OBJECT_ID('students.TuitionClearancer') IS NOT NULL DELETE FROM students.TuitionClearancer;
IF OBJECT_ID('students.TuitionInvoices') IS NOT NULL DELETE FROM students.TuitionInvoices;
IF OBJECT_ID('students.StudentCourses') IS NOT NULL DELETE FROM students.StudentCourses;
IF OBJECT_ID('auth.Accounts') IS NOT NULL DELETE FROM auth.Accounts;
IF OBJECT_ID('auth.Users') IS NOT NULL DELETE FROM auth.Users;
IF OBJECT_ID('logging.EmailLogs') IS NOT NULL DELETE FROM logging.EmailLogs;
GO
/* ---------------------- USERS ---------------------------------
   bcrypt hash below corresponds to plaintext password: demo123
   (reused from your previous seed to keep consistency)
------------------------------------------------------------------- */
DECLARE @bcrypt_demo123 NVARCHAR(255) = N'$2b$12$ket45.MPJF3YlefAw6pmyuxHANrJ.j1ZuePim.GvCE5qphHa7ctWm';

INSERT INTO auth.Users (fullname, mssv, day_of_birth, address, email, phone, password_hash)
VALUES
(N'Lê Công Tuấn', N'52200033', '2001-01-01', N'Hà Nội', N'biyeo126@gmail.com', N'0912345678', @bcrypt_demo123),
(N'Huỳnh Tấn Nhã', N'52200026', '2001-02-02', N'Hồ Chí Minh', N'huynhtannha54@gmail.com', N'0987654321', @bcrypt_demo123),
(N'Lê Thị Mỹ Phụng', N'52200264', '2001-03-03', N'Đà Nẵng', N'phungcandy04@gmail.com', N'0909090909', @bcrypt_demo123),
(N'Phạm Minh D', N'20210004', '2001-04-04', N'Cần Thơ', N'phamminhd@example.com', N'0934567890',@bcrypt_demo123),
(N'Võ Thị E', N'20210005', '2001-05-05', N'Hải Phòng', N'vothie@example.com', N'0971122334', @bcrypt_demo123);
GO

-- Accounts (mỗi user 1 tài khoản)
INSERT INTO auth.Accounts (user_id, balance)
SELECT user_id, 500000000 FROM auth.Users WHERE mssv = '52200033'
UNION ALL
SELECT user_id, 200000000 FROM auth.Users WHERE mssv = '52200026'
UNION ALL
SELECT user_id, 100000000 FROM auth.Users WHERE mssv = '52200264';

-- TuitionInvoices (hóa đơn học phí)
INSERT INTO students.TuitionInvoices (mssv, student_name, amount_due, status)
VALUES
(N'52200033', N'Lê Công Tuấn', 4500000, 'UNPAID'),
(N'52200026', N'Huỳnh Tấn Nhã', 3500000, 'UNPAID'),
(N'52200264', N'Lê Thị Mỹ Phụng', 2500000, 'PAID');

-- Sinh viên 52200033
INSERT INTO students.StudentCourses (mssv, course_code, course_name, price, payment_status, semester)
VALUES
(N'52200033', N'CS101', N'Cơ sở lập trình',       2000000, N'Chưa thanh toán', N'HK1-2024-2025'),
(N'52200033', N'MA101', N'Toán cao cấp',           2500000, N'Chưa thanh toán', N'HK1-2024-2025'),
(N'52200033', N'EN101', N'Tiếng Anh cơ bản',       1500000, N'Chưa thanh toán', N'HK1-2024-2025'),
(N'52200033', N'CS201', N'Cấu trúc dữ liệu',       2200000, N'Chưa thanh toán', N'HK2-2024-2025'),
(N'52200033', N'OS101', N'Hệ điều hành',           2300000, N'Chưa thanh toán', N'HK2-2024-2025'),
(N'52200033', N'WEB101', N'Lập trình Web',         2400000, N'Chưa thanh toán', N'HK2-2024-2025');

-- Sinh viên 52200026
INSERT INTO students.StudentCourses (mssv, course_code, course_name, price, payment_status, semester)
VALUES
(N'52200026', N'CS101', N'Cơ sở lập trình',       2000000, N'Chưa thanh toán', N'HK1-2024-2025'),
(N'52200026', N'PH101', N'Vật lý đại cương',      1800000, N'Chưa thanh toán', N'HK1-2024-2025'),
(N'52200026', N'EN101', N'Tiếng Anh cơ bản',      1500000, N'Chưa thanh toán', N'HK1-2024-2025'),
(N'52200026', N'CS201', N'Cấu trúc dữ liệu',      2200000, N'Chưa thanh toán', N'HK2-2024-2025'),
(N'52200026', N'MA201', N'Xác suất thống kê',     2100000, N'Chưa thanh toán', N'HK2-2024-2025'),
(N'52200026', N'WEB101', N'Lập trình Web',        2400000, N'Chưa thanh toán', N'HK2-2024-2025'),
(N'52200026', N'AI101', N'Trí tuệ nhân tạo cơ bản',2600000, N'Chưa thanh toán', N'HK2-2024-2025');

-- Sinh viên 52200264
INSERT INTO students.StudentCourses (mssv, course_code, course_name, price, payment_status, semester)
VALUES
(N'52200264', N'MA101', N'Toán cao cấp',           2500000, N'Đã thanh toán',  N'HK1-2024-2025'),
(N'52200264', N'EN101', N'Tiếng Anh cơ bản',       1500000, N'Đã thanh toán',  N'HK1-2024-2025'),
(N'52200264', N'CS101', N'Cơ sở lập trình',        2000000, N'Đã thanh toán',  N'HK1-2024-2025'),
(N'52200264', N'OS101', N'Hệ điều hành',           2300000, N'Chưa thanh toán',N'HK2-2024-2025'),
(N'52200264', N'WEB101', N'Lập trình Web',         2400000, N'Chưa thanh toán',N'HK2-2024-2025'),
(N'52200264', N'AI101', N'Trí tuệ nhân tạo cơ bản',2600000, N'Chưa thanh toán',N'HK2-2024-2025');



-- PaymentIntents (yêu cầu thanh toán)
INSERT INTO payments.PaymentIntents (user_id, invoice_id, mssv, amount, status)
SELECT u.user_id, i.invoice_id, u.mssv, i.amount_due, 'PENDING_OTP'
FROM auth.Users u
JOIN students.TuitionInvoices i ON u.mssv = i.mssv;

-- PaymentStateChange (lịch sử thay đổi trạng thái)
INSERT INTO payments.PaymentStateChange (payment_intent_id, old_status, new_status)
SELECT payment_intent_id, NULL, 'PENDING_OTP'
FROM payments.PaymentIntents;

-- Otps (mã OTP giả định cho mỗi thanh toán)
INSERT INTO payments.Otps (account_id, payment_intent_id, code_hash, expires_at)
SELECT a.account_id, p.payment_intent_id, 'hashed_otp_123', DATEADD(MINUTE, 5, SYSUTCDATETIME())
FROM auth.Accounts a
JOIN payments.PaymentIntents p ON a.user_id = p.user_id;

-- Ledger (ghi nhận giao dịch cho sinh viên đã trả)
INSERT INTO finance.Ledger (account_id, payment_intent_id, amount, balance_before, balance_after, type)
SELECT a.account_id, p.payment_intent_id, p.amount, a.balance + p.amount, a.balance, 'DEBIT'
FROM auth.Accounts a
JOIN payments.PaymentIntents p ON a.user_id = p.user_id
WHERE p.mssv = '52200264';

-- IdempotencyKeys (mẫu key chống duplicate request)
INSERT INTO payments.IdempotencyKeys (payment_intent_id, key_value)
SELECT TOP 1 payment_intent_id, 'IDEMP-KEY-001'
FROM payments.PaymentIntents;

-- TuitionClearancer (ghi nhận thanh toán thành công cho sinh viên đã trả)
INSERT INTO students.TuitionClearancer (invoice_id, payment_intent_id, mssv, amount, status, cleared_at)
SELECT i.invoice_id, p.payment_intent_id, i.mssv, i.amount_due, 'CLEARED', SYSUTCDATETIME()
FROM students.TuitionInvoices i
JOIN payments.PaymentIntents p ON i.invoice_id = p.invoice_id
WHERE i.status = 'PAID';

-- EmailLogs (log email thông báo thanh toán)
INSERT INTO logging.EmailLogs (payment_intent_id, to_address, subject, body, sent_at, status)
SELECT p.payment_intent_id, u.email, 
       N'Xác nhận thanh toán học phí', 
       N'Bạn đã thanh toán thành công học phí.', 
       SYSUTCDATETIME(), 
       'SENT'
FROM payments.PaymentIntents p
JOIN auth.Users u ON p.user_id = u.user_id
WHERE p.mssv = '52200264';

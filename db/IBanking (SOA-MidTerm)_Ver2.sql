USE master
GO

ALTER DATABASE ibanking SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
GO
DROP DATABASE ibanking;
GO

IF DB_ID('ibanking') IS NOT NULL
    DROP DATABASE ibanking;
GO

CREATE DATABASE ibanking;
GO

USE ibanking;
GO

CREATE SCHEMA auth;
GO
CREATE SCHEMA payments;
GO
CREATE SCHEMA finance;
GO
CREATE SCHEMA students;
GO
CREATE SCHEMA logging;
GO

CREATE TABLE auth.[Users] (
    user_id UNIQUEIDENTIFIER DEFAULT NEWID() PRIMARY KEY,
    fullname NVARCHAR(100) NOT NULL UNIQUE,
	mssv NVARCHAR(50) NOT NULL UNIQUE,
	day_of_birth NVARCHAR (50) NOT NULL,
	address NVARCHAR (50) NOT NULL,
    email NVARCHAR(200) NOT NULL UNIQUE,
    phone NVARCHAR(20),
    password_hash NVARCHAR(255) NOT NULL,
    created_at DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME()
);

CREATE TABLE auth.[Accounts] (
    account_id UNIQUEIDENTIFIER DEFAULT NEWID() PRIMARY KEY,
    user_id UNIQUEIDENTIFIER NOT NULL,
    balance DECIMAL(18,2) NOT NULL DEFAULT 0,
    created_at DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_Accounts_User FOREIGN KEY(user_id) REFERENCES auth.Users(user_id),
    CONSTRAINT CK_Accounts_Balance CHECK (balance >= 0)
);
CREATE INDEX IX_Accounts_UserId ON auth.Accounts(user_id);

CREATE TABLE students.[TuitionInvoices] (
    invoice_id UNIQUEIDENTIFIER DEFAULT NEWID() PRIMARY KEY,
	user_id UNIQUEIDENTIFIER NOT NULL,
    mssv NVARCHAR(50) NOT NULL,
	semester NVARCHAR(50) NOT NULL,
    student_name NVARCHAR(200),
    amount_due DECIMAL(18,2) NOT NULL,
	content NVARCHAR(200) NOT NULL,
    status NVARCHAR(20) NOT NULL, -- UNPAID, PAID
    last_checked_at DATETIME2(3),
    created_at DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
	CONSTRAINT FK_TuitionInvoices_Users_mssv FOREIGN KEY(mssv) REFERENCES auth.Users(mssv),
	CONSTRAINT FK_TuitionInvoices_Users_user_id FOREIGN KEY(user_id) REFERENCES auth.Users(user_id)
);
CREATE INDEX IX_TuitionInvoices_MSSV ON students.TuitionInvoices(mssv);

CREATE TABLE students.[TuitionClearancer] (
    clear_id UNIQUEIDENTIFIER DEFAULT NEWID() PRIMARY KEY,
    invoice_id UNIQUEIDENTIFIER NOT NULL,
    payment_intent_id UNIQUEIDENTIFIER,
    mssv NVARCHAR(50) NOT NULL,
    amount DECIMAL(18,2) NOT NULL,
    status NVARCHAR(20) NOT NULL,
    cleared_at DATETIME2(3),
    CONSTRAINT FK_Clearancer_Invoice FOREIGN KEY(invoice_id) REFERENCES students.TuitionInvoices(invoice_id),
);

CREATE TABLE students.[StudentCourses] (
    course_id UNIQUEIDENTIFIER DEFAULT NEWID() PRIMARY KEY, -- ID duy nhất cho từng môn học
    mssv NVARCHAR(50) NOT NULL, -- Mã số sinh viên
    course_code NVARCHAR(20) NOT NULL, -- Mã môn (viết tắt)
    course_name NVARCHAR(200) NOT NULL, -- Tên môn học
    price DECIMAL(18,2) NOT NULL, -- Giá tiền môn học
    payment_status NVARCHAR(20) NOT NULL DEFAULT 'Chưa thanh toán', -- Trạng thái thanh toán
    semester NVARCHAR(20) NOT NULL, -- Học kỳ (ví dụ: 2024_HK1, 2024_HK2)
    created_at DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
    updated_at DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_StudentCourses_Users FOREIGN KEY(mssv) REFERENCES auth.Users(mssv)
);
CREATE INDEX IX_StudentCourses_MSSV ON students.StudentCourses(mssv);
CREATE INDEX IX_StudentCourses_Semester ON students.StudentCourses(semester);


CREATE TABLE payments.[PaymentIntents] (
    payment_intent_id UNIQUEIDENTIFIER DEFAULT NEWID() PRIMARY KEY,
    user_id UNIQUEIDENTIFIER NOT NULL,
    invoice_id UNIQUEIDENTIFIER NULL,
    mssv NVARCHAR(50),
    amount DECIMAL(18,2) NOT NULL,
    status NVARCHAR(20) NOT NULL DEFAULT 'PENDING_OTP',
    last_error NVARCHAR(1000),
    created_at DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
    updated_at DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_PaymentIntents_User FOREIGN KEY(user_id) REFERENCES auth.Users(user_id),
    CONSTRAINT FK_PaymentIntents_Invoice FOREIGN KEY(invoice_id) REFERENCES students.TuitionInvoices(invoice_id)
);
CREATE INDEX IX_PaymentIntents_UserId ON payments.PaymentIntents(user_id);

CREATE TABLE payments.[PaymentStateChange] (
    change_id UNIQUEIDENTIFIER DEFAULT NEWID() PRIMARY KEY,
    payment_intent_id UNIQUEIDENTIFIER NOT NULL,
    old_status NVARCHAR(20),
    new_status NVARCHAR(20),
    changed_at DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_StateChange_PaymentIntent FOREIGN KEY(payment_intent_id) REFERENCES payments.PaymentIntents(payment_intent_id)
);


CREATE TABLE payments.[Otps] (
    otp_id UNIQUEIDENTIFIER DEFAULT NEWID() PRIMARY KEY,
    account_id UNIQUEIDENTIFIER NOT NULL,
    payment_intent_id UNIQUEIDENTIFIER NOT NULL,
    code_hash NVARCHAR(255) NOT NULL,
    expires_at DATETIME2(3) NOT NULL,
    attempts INT NOT NULL DEFAULT 0,
    valid BIT NOT NULL DEFAULT 1,
    created_at DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_Otp_Account FOREIGN KEY(account_id) REFERENCES auth.Accounts(account_id),
    CONSTRAINT FK_Otp_PaymentIntent FOREIGN KEY(payment_intent_id) REFERENCES payments.PaymentIntents(payment_intent_id)
);
CREATE INDEX IX_Otps_PaymentIntent ON payments.Otps(payment_intent_id);


CREATE TABLE finance.[Ledger] (
    ledger_id UNIQUEIDENTIFIER DEFAULT NEWID() PRIMARY KEY,
    account_id UNIQUEIDENTIFIER NOT NULL,
    payment_intent_id UNIQUEIDENTIFIER,
    amount DECIMAL(18,2) NOT NULL,
    balance_before DECIMAL(18,2) NOT NULL,
    balance_after DECIMAL(18,2) NOT NULL,
    type NVARCHAR(20) NOT NULL, -- DEBIT, CREDIT
    created_at DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_Ledger_Account FOREIGN KEY(account_id) REFERENCES auth.Accounts(account_id),
    CONSTRAINT FK_Ledger_PaymentIntent FOREIGN KEY(payment_intent_id) REFERENCES payments.PaymentIntents(payment_intent_id)
);
CREATE INDEX IX_Ledger_Account ON finance.Ledger(account_id);

CREATE TABLE payments.[IdempotencyKeys] (
    key_id UNIQUEIDENTIFIER DEFAULT NEWID() PRIMARY KEY,
    payment_intent_id UNIQUEIDENTIFIER NOT NULL,
    key_value NVARCHAR(200) NOT NULL,
    created_at DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_Idempotency_Key UNIQUE (key_value),
    CONSTRAINT FK_Idempotency_PaymentIntent FOREIGN KEY(payment_intent_id) REFERENCES payments.PaymentIntents(payment_intent_id)
);

CREATE TABLE logging.[EmailLogs] (
    email_id UNIQUEIDENTIFIER DEFAULT NEWID() PRIMARY KEY,
    payment_intent_id UNIQUEIDENTIFIER,
    to_address NVARCHAR(200),
    subject NVARCHAR(500),
    body NVARCHAR(MAX),
    sent_at DATETIME2(3),
    status NVARCHAR(20),
    CONSTRAINT FK_EmailLog_PaymentIntent FOREIGN KEY(payment_intent_id) REFERENCES payments.PaymentIntents(payment_intent_id)
);
CREATE INDEX IX_EmailLogs_PaymentIntent ON logging.EmailLogs(payment_intent_id);

ALTER TABLE students.TuitionClearancer
ADD CONSTRAINT FK_Clearancer_PaymentIntent
FOREIGN KEY (payment_intent_id)
REFERENCES payments.PaymentIntents(payment_intent_id);
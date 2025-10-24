USE ibanking;

SET XACT_ABORT ON;
BEGIN TRY
  BEGIN TRAN;

  -- 1) Mỗi invoice chỉ có 1 intent đang hoạt động (PENDING_OTP, OTP_SENT)
  IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'UX_PaymentIntents_Active_Invoice'
      AND object_id = OBJECT_ID('payments.PaymentIntents')
  )
  CREATE UNIQUE INDEX UX_PaymentIntents_Active_Invoice
  ON payments.PaymentIntents (invoice_id)
  WHERE status IN ('PENDING_OTP','OTP_SENT');

  -- 2) (tuỳ chọn) Mỗi MSSV chỉ có 1 intent đang hoạt động
  IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'UX_PaymentIntents_Active_MSSV'
      AND object_id = OBJECT_ID('payments.PaymentIntents')
  )
  CREATE UNIQUE INDEX UX_PaymentIntents_Active_MSSV
  ON payments.PaymentIntents (mssv)
  WHERE status IN ('PENDING_OTP','OTP_SENT');

  -- 3) Mỗi intent chỉ có 1 OTP còn hiệu lực
  IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'UX_Otps_Active_PerIntent'
      AND object_id = OBJECT_ID('payments.Otps')
  )
  CREATE UNIQUE INDEX UX_Otps_Active_PerIntent
  ON payments.Otps (payment_intent_id)
  WHERE valid = 1;

  -- 4) Mỗi (mssv, semester) chỉ có 1 invoice đang chờ (pending)
  CREATE UNIQUE INDEX UX_Invoices_PendingPerStudentSemester
  ON students.TuitionInvoices (mssv, semester)
  WHERE status = N'Đang chờ xác nhận';

  COMMIT TRAN;
END TRY
BEGIN CATCH
  IF @@TRANCOUNT > 0 ROLLBACK TRAN;
  THROW;
END CATCH;

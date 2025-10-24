const express = require("express");
const bodyParser = require("body-parser");
const paymentRoutes = require("./routes/paymentRouter");
const { cleanupExpiredLocks } = require("./services/paymentLockService");

const app = express();
app.use(bodyParser.json());

app.use("/payments", paymentRoutes);

setInterval(async () => {
  try {
    await cleanupExpiredLocks();
  } catch (err) {
    console.error("Cleanup expired locks error:", err.message);
  }
}, 60 * 1000);

const PORT = process.env.PORT || 4002;
app.listen(PORT, () =>
  console.log(`🚀 Payment Service running at http://localhost:${PORT}`)
);

const app = require("./app");
require("dotenv").config();

const PORT = process.env.PORT || 4004; // tuition adapter chạy port riêng
app.listen(PORT, () => {
  console.log(`🚀 Tuition Adapter Service running at http://localhost:${PORT}`);
});

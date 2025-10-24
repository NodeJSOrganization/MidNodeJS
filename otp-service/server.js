const app = require("./app");
require("dotenv").config();

const PORT = process.env.PORT || 4003;
app.listen(PORT, () => {
  console.log(`🚀 OTP Service running at http://localhost:${PORT}`);
});

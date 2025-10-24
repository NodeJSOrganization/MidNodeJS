const express = require("express");
const otpRouter = require("./routes/otpRouter");

const app = express();
app.use(express.json());

app.use("/otp", otpRouter);

module.exports = app;

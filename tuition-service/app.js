const express = require("express");
const tuitionRouter = require("./routes/tuitionRouter");

const app = express();
app.use(express.json());

app.use("/tuition", tuitionRouter);
//app.get("/", (req, res) => res.send("✅ Tuition Service is alive"));

module.exports = app;

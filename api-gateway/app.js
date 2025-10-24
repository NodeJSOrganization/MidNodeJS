const express = require("express");
const { createProxyMiddleware } = require("http-proxy-middleware");
const path = require("path");

const app = express();

// Serve static (css, js, img)
app.use("/css", express.static(path.join(__dirname, "../src/public/css")));
app.use("/js", express.static(path.join(__dirname, "../src/public/js")));
app.use("/img", express.static(path.join(__dirname, "../src/public/img")));

app.use(
  "/components",
  express.static(path.join(__dirname, "../src/views/pages/components"))
);
// Serve HTML pages
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "../src/views/pages/login.html"));
});
// phục vụ trang
app.use("/pages", express.static(path.join(__dirname, "../views/pages")));

app.get("/pages/:page", (req, res) => {
  res.sendFile(path.join(__dirname, `../src/views/pages/${req.params.page}`));
});

function withAuthProxy(target, rewritePath) {
  return createProxyMiddleware({
    target,
    changeOrigin: true,
    pathRewrite: rewritePath,
    onProxyReq: (proxyReq, req, res) => {
      // Forward Authorization header
      if (req.headers.authorization) {
        proxyReq.setHeader("Authorization", req.headers.authorization);
      }
    },
  });
}

// Proxy Auth Service
app.use(
  "/api/auth",
  createProxyMiddleware({
    target: "http://auth-service:4001",
    changeOrigin: true,
    pathRewrite: { "^/api/auth": "/auth" },
  })
);

// Proxy OTP Service
app.use(
  "/api/otp",
  createProxyMiddleware({
    target: "http://otp-service:4003",
    changeOrigin: true,
    pathRewrite: { "^/api/otp": "/otp" },
  })
);

// Proxy Tuition Adapter Service (port 4004)
app.use(
  "/api/tuition",
  withAuthProxy("http://tuition-service:4004", { "^/api/tuition": "/tuition" })
);

// Proxy Payment Service (port 4002) nếu có
app.use(
  "/api/payments",
  createProxyMiddleware({
    target: "http://payment-service:4002",
    changeOrigin: true,
    pathRewrite: { "^/api/payments": "/payments" },
  })
);

// Proxy Account Ledger Service (port 4005) nếu có
app.use(
  "/api/accounts",
  createProxyMiddleware({
    target: "http://account-ledger-service:4005",
    changeOrigin: true,
    pathRewrite: { "^/api/accounts": "/api/accounts" },
  })
);

app.use(
  "/api/ledger",
  createProxyMiddleware({
    target: "http://account-ledger-service:4005",
    changeOrigin: true,
    pathRewrite: { "^/api/ledger": "/api/ledger" }, // giữ nguyên prefix /api/
  })
);
module.exports = app;
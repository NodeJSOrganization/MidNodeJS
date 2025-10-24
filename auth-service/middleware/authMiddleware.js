const jwt = require("jsonwebtoken");

function authenticate(req, res, next) {
  const hdr = req.headers.authorization || "";
  const [scheme, token] = hdr.split(" ");
  if (!token || scheme.toLowerCase() !== "bearer") {
    return res.status(401).json({ message: "Thiếu hoặc sai định dạng Bearer token" });
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    return next();
  } catch (err) {
    const code = err.name === "TokenExpiredError" ? 401 : 403;
    return res.status(code).json({ message: err.message });
  }
}

module.exports = authenticate;
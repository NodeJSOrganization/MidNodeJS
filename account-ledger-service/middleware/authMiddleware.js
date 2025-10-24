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
    console.error("JWT verify failed:", e.name, e.message);
    return res.status(401).json({ message: "Unauthorized" });
  }
}

module.exports = authenticate;
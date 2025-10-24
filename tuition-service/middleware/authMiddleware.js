const jwt = require("jsonwebtoken");

function authenticate(req, res, next) {
  console.log("🟢 [AUTH] Middleware triggered");
  console.log("🟢 Authorization header:", req.headers.authorization);

  const hdr = req.headers.authorization || "";
  const [scheme, token] = hdr.split(" ");

  if (!token || scheme.toLowerCase() !== "bearer") {
    return res
      .status(401)
      .json({ message: "Thiếu hoặc sai định dạng Bearer token" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    console.log("🟢 Authenticated user:", decoded);
    req.user = decoded;
    next();
  } catch (err) {
    console.error("JWT verify failed:", err.name, err.message);
    return res.status(401).json({ message: "Unauthorized" });
  }
}
module.exports = authenticate;

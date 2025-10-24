const express = require("express");
const { login, me } = require("../controllers/authController");
// authMiddleware đang export default -> require thẳng function
const authenticate = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/login", login);
router.get("/me", authenticate, me);
 
module.exports = router;

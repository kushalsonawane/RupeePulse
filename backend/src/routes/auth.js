const express = require("express");
const router = express.Router();
const { register, login, getMe, updateBudgets } = require("../controllers/authController");
const { protect } = require("../middleware/auth");

router.post("/register", register);
router.post("/login", login);
router.get("/me", protect, getMe);
router.put("/budgets", protect, updateBudgets);

module.exports = router;

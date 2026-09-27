const express = require("express");
const router = express.Router();
const {
  syncTransactions,
  getTransactions,
  updateTransaction,
  deleteTransaction,
  getMonthlySummary,
} = require("../controllers/transactionController");
const { protect } = require("../middleware/auth");

// All routes are protected by JWT auth
router.use(protect);

router.post("/sync", syncTransactions);
router.get("/", getTransactions);
router.get("/summary", getMonthlySummary);
router.put("/:id", updateTransaction);
router.delete("/:id", deleteTransaction);

module.exports = router;

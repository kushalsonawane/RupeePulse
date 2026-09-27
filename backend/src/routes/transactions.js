const express = require("express");
const router = express.Router();
const {
  syncTransactions,
  getTransactions,
  getMonthlySummary,
  deleteTransaction,
} = require("../controllers/transactionController");
const { protect } = require("../middleware/auth");

// All routes are protected
router.use(protect);

router.post("/sync", syncTransactions);
router.get("/", getTransactions);
router.get("/summary", getMonthlySummary);
router.delete("/:id", deleteTransaction);

module.exports = router;

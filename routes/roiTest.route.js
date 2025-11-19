const express = require("express");
const router = express.Router();

const { calculateDailyROIForUsers } = require("../services/dailyRoi");
const { tradingNodeCron } = require("../utils/levelIncome.calculation");

router.get("/run-daily-roi", async (req, res) => {
  try {
    console.log("🚀 Manual ROI Trigger Started...");

    await calculateDailyROIForUsers();        // Trading Profit ROI
    await tradingNodeCron();                  // Level Income / Generation Income

    console.log("🎉 Manual ROI Trigger Finished!");

    res.status(200).json({
      success: true,
      message: "Manual ROI calculation completed.",
    });
  } catch (error) {
    console.log("❌ Error running manual ROI:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;

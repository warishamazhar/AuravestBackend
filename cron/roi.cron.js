const cron = require("node-cron");
const {UserModel} = require("../models/user.model");

// Run every day at 12 AM
cron.schedule("0 0 * * *", async () => {
  try {
    await UserModel.updateMany({}, { todayRoiCollected: false });
    console.log("🌙 Reset all users' todayRoiCollected to FALSE (midnight reset)");
  } catch (err) {
    console.error("❌ Error resetting ROI flags:", err.message);
  }
});

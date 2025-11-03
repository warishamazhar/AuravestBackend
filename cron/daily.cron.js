const cron = require("node-cron");
const { calculateDailyROIForUsers } = require("../services/dailyRoi");
const { tradingNodeCron } = require("../utils/levelIncome.calculation");


// Run every day at 00:00 (midnight)
cron.schedule("0 0 * * *", async () => {
  await calculateDailyROIForUsers();
  // await tradingNodeCron();
});

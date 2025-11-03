const { distributeGenerationROI } = require("../controllers/roi.controller");
const { IncomeModel } = require("../models/income.model");
const roiHistory = require("../models/roiHistory");
const { UserModel } = require("../models/user.model");
const { generateCustomId } = require("../utils/generator.uniqueid");

exports.calculateDailyROIForUsers = async () => {
  try {
    console.log("🚀 Starting Daily ROI Calculation...");

    const users = await UserModel.find().populate("incomeDetails");

    if (!users || users.length === 0) {
      console.log("⚠️ No users found in database.");
      return;
    }

    for (let user of users) {
      if (user.todayRoiCollected) {
        console.log(`❌ ROI already collected today for ${user.username}.`);
        continue;
      }

      if (user.investment < 50) {
        console.log(`❌ Minimum ₹50 investment required for ${user.username}.`);
        continue;
      }

      let roiPercent = 0;
      if (user.investment >= 50 && user.investment <= 1000) roiPercent = 0.26;
      else if (user.investment >= 1010 && user.investment <= 5000) roiPercent = 0.33;
      else if (user.investment >= 5100) roiPercent = 0.4;

      if (roiPercent === 0) {
        console.log(`❌ No ROI slab matched for ${user.username}.`);
        continue;
      }

      const finalROI = (user.investment * roiPercent) / 100;

      let income = user.incomeDetails;
      if (!income) {
        income = await IncomeModel.create({ user: user._id });
        user.incomeDetails = income._id;
        await user.save();
      }

      income.income.currentIncome += finalROI;
      income.income.totalIncome += finalROI;
      await income.save();
      const id = generateCustomId({ prefix: 'YMK-TD', max: 14, min: 14 });
      const newMonthly = new CommissionIncome({ id, user: user._id, income:finalROI, percentage: roiPercent, amount: Number(user.investment),type: "Trading Profit Income", status: "Completed"});
      await newMonthly.save();
      user.todayRoiCollected = true;
      await user.save();
      await distributeGenerationROI(user._id, finalROI);

      console.log(`✅ ${user.username} received ROI: ₹${finalROI.toFixed(2)}`);
    }

    console.log("🎉 Daily ROI calculation completed for all users!");
  } catch (err) {
    console.error("❌ Error during ROI calculation:", err.message);
  }
};

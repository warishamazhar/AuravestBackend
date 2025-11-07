const { isAddress } = require("ethers");
const { CommissionIncome } = require("../models/commission.model");
const { IncomeModel } = require("../models/income.model");
const { PackageModel } = require("../models/package.model");
const { TransactionModel } = require("../models/transaction.model");
const { UserModel } = require("../models/user.model");
const {
  generatorUniqueId,
  generateCustomId,
} = require("../utils/generator.uniqueid");
const { levelIncomeCalculate } = require("../utils/levelIncome.calculation");
const { sendUsdtWithdrawal } = require("../utils/wallet.token");
const { getOtpGenerate } = require("../utils/getOtpGenerate");
const { sendToOtp } = require("../utils/sendtootp.nodemailer");

// 1.WALLET INVESTMENT
exports.WalletInvestmentRequest = async (req, res) => {
  const { amount, packageId } = req.body;
  if (req.body.txResponse === undefined)
    return res
      .status(500)
      .json({ success: false, message: "Transaction response is required." });
  if (!amount || amount <= 0 || !packageId)
    return res
      .status(500)
      .json({ success: false, message: "Amount & Package ID are required." });
  
  // Minimum deposit validation
  const amountNumber = Number(amount);
  if (amountNumber < 100)
    return res
      .status(400)
      .json({ success: false, message: "Minimum deposit amount is $100." });

  const { from, to, hash } = req.body.txResponse;
  try {
    const user = await UserModel.findById(req.user._id);
    if (!user)
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    const id = generateCustomId({ prefix: "YMK-TX", max: 14, min: 14 });
    const packageFind = await PackageModel.findById(packageId);
    if (!packageFind)
      return res
        .status(500)
        .json({ success: false, message: "Package not exist." });
    // if(packageFind.users.includes(user._id)) return res.status(500).json({success:false,message:"Already package purchased."});
    const newTransaction = new TransactionModel({
      id,
      user: user._id,
      package: packageFind._id,
      investment: amountNumber,
      hash,
      clientAddress: from,
      mainAddress: process.env.WALLET_ADDRESS,
      role: "USER",
      type: "Deposit",
      status: "Completed",
    });
    user.transactions.push(newTransaction._id);
    user.packages.push(packageFind._id);
    user.investment += amountNumber;
    // Automatically lock capital amount when investment is made
    user.active.isCapitalLocked = true;
    packageFind.users.push(user._id);
    await packageFind.save();
    if (!user.active.isActive) {
      user.active.isActive = true;
      user.active.activeDate = new Date();
    }
    await newTransaction.save();
    if (user.sponsor) {
      // const sponsor = await IncomeModel.findOne({user:user.sponsor}).populate({ path: 'referralIncome.history', select: 'fromUser user' });
      // if (sponsor) {
      //     const alreadyReceived = sponsor.referralIncome.history.some( ref => ref.fromUser.toString() === user._id.toString());
      //     if (!alreadyReceived) {
      //         const refIncome = (amount * 5) / 100;
      //         const id = generateCustomId({prefix:'YMK-REF',max:14,min:14});
      //         const newReferral = new CommissionIncome({id, amount: amount, income: refIncome, user: sponsor.user, fromUser: user._id, percentage: 5,type:"Referral Income", status: "Completed" });
      //         sponsor.income.currentIncome += refIncome;
      //         sponsor.income.totalIncome += refIncome;
      //         sponsor.referralIncome.income += refIncome;
      //         sponsor.referralIncome.history.push(newReferral._id);
      //         await newReferral.save();
      //         await sponsor.save();
      //     }
      // }
      await levelIncomeCalculate({
        userId: user._id,
        amount: amountNumber,
        levelPercentages: [0.05, 0.03, 0.02],
        levelActive: false,
      });
    }
    await user.save();
    res.status(200).json({
      success: true,
      message: "Package added successfully",
      data: user,
    });
  } catch (error) {
    console.log(error);
    res
      .status(500)
      .json({ success: false, message: "Server error", error: error.message });
  }
};

// exports.WalletWithdrawalRequest = async (req, res) => {
//     try {
//         const { amount } = req.body
//         if (!amount) res.status(500).json({ success: false, message: 'Amount is required.' });
//         const user = await UserModel.findById(req.user._id);
//         const incomeDetail = await IncomeModel.findById(user.incomeDetails,{"income.currentIncome":1,"withdrawal":1});

//         if (!user) res.status(500).json({ success: false, message: 'User does not exist.' });
//         const amountNumber = Number(amount);
//         if (incomeDetail.income.currentIncome < amountNumber) return res.status(500).json({ success: false, message: `Insufficient USDT balance.` });
//         const hash = await sendUsdtWithdrawal({ amount:amountNumber*0.9, toAddress: user.account, symbol: "USDT" });
//         if (!hash) return res.status({ success: false, message: 'Withdrawal failed. Possibly insufficient platform balance.' });
//         const id = await generateCustomId({ prefix: "YMK-TX", min: 10, max: 10 });
//         const newWith = new TransactionModel({ id, clientAddress: user.account, mainAddress: process.env.WALLET_ADDRESS, hash,percentage:10,role:'USER', investment: amount,user:user._id, status: "Completed", type: "Withdrawal" });
//         incomeDetail.withdrawal.amount += Number(amount);
//         incomeDetail.income.currentIncome -= Number(amount);
//         incomeDetail.withdrawal.history.push(newWith._id);
//         await user.save();
//         await incomeDetail.save();
//         await newWith.save();
//         res.status(201).json({ success: true, message: 'Withdrawal successful.' })
//     } catch (error) {
//         console.error(error);
//         res.status(500).json({ success: false, message: error.message })
//     }
// }



exports.WalletWithdrawalRequest = async (req, res) => {
  try {
    const { amount, walletAddress } = req.body;

    // Validate basic input
    if (!amount || amount <= 0 || !walletAddress)
      return res
        .status(400)
        .json({ success: false, message: "Amount and wallet address are required." });

    const user = await UserModel.findById(req.user._id);
    if (!user)
      return res.status(404).json({ success: false, message: "User does not exist." });

    // Validate wallet address
    if (!isAddress(walletAddress))
      return res
        .status(400)
        .json({ success: false, message: "Invalid Wallet Address." });

    // Check if current income is on hold
    if (user.active.isCurrentIncomeHold)
      return res.status(409).json({
        success: false,
        message: "Your current income is on hold. Please try again later.",
      });

    const incomeDetail = await IncomeModel.findById(user.incomeDetails, {
      "income.currentIncome": 1,
      withdrawal: 1,
    });
    if (!incomeDetail)
      return res
        .status(404)
        .json({ success: false, message: "Income details not found." });

    const amountNumber = Number(amount);

    // Minimum and maximum withdrawal checks
    if (amountNumber < 10)
      return res
        .status(403)
        .json({ success: false, message: "Minimum withdrawal amount is $10." });
    if (amountNumber > 500)
      return res
        .status(403)
        .json({ success: false, message: "Maximum withdrawal amount is $500." });

    // Calculate withdrawable amount (exclude locked capital if locked)
    const capitalAmount = user.investment || 0;
    const currentIncome = incomeDetail.income.currentIncome || 0;
    let withdrawableAmount = currentIncome;
    
    // If capital is locked, exclude capital amount from withdrawable balance
    if (user.active.isCapitalLocked && capitalAmount > 0) {
      withdrawableAmount = currentIncome - capitalAmount;
      if (withdrawableAmount < 0) withdrawableAmount = 0;
    }

    // Check if user has enough withdrawable balance
    if (withdrawableAmount < amountNumber) {
      const lockedMessage = user.active.isCapitalLocked 
        ? ` Your capital amount of $${capitalAmount} is locked. Only $${withdrawableAmount.toFixed(2)} is available for withdrawal.`
        : "";
      return res.status(409).json({
        success: false,
        message:
          `Insufficient balance. Please try again with an amount within your available limit.${lockedMessage}`,
      });
    }

    // Check 3x initial investment limit
    const maxWithdrawLimit = user.investment * 3;
    const newTotalWithdrawn = incomeDetail.withdrawal.amount + amountNumber;
    if (newTotalWithdrawn > maxWithdrawLimit) {
      return res.status(400).json({
        success: false,
        message:
          "You have reached the maximum withdrawal limit of 3x your initial investment. Please make a new investment.",
      });
    }

    // Calculate gas fee (4% of total amount)
    const gasFeePercentage = 4;
    const gasFee = (amountNumber * gasFeePercentage) / 100;
    const netAmount = amountNumber - gasFee;

    // Generate transaction
    const id = await generateCustomId({ prefix: "YMK-TX", min: 10, max: 10 });
    const newWith = new TransactionModel({
      id,
      clientAddress: walletAddress,
      mainAddress: process.env.WALLET_ADDRESS,
      percentage: 10,
      role: "USER",
      investment: amountNumber, // Total amount requested
      gasFee: gasFee, // Gas fee (4% of total)
      netAmount: netAmount, // Amount user will receive (total - gas fee)
      user: user._id,
      status: "Processing",
      type: "Withdrawal",
    });

    // Update income and withdrawal history
    incomeDetail.withdrawal.amount += amountNumber;
    incomeDetail.income.currentIncome -= amountNumber;
    incomeDetail.withdrawal.history.push(newWith._id);

    await user.save();
    await incomeDetail.save();
    await newWith.save();

    res.status(201).json({
      success: true,
      message:
        "Your withdrawal request has been placed successfully. Settlement will be done within 24 hours.",
      data: {
        totalAmount: amountNumber,
        gasFee: gasFee,
        netAmount: netAmount,
        transactionId: newWith._id,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: error.message });
  }
};


exports.WalletWithdrawalAccepted = async (req, res) => {
  try {
    const { status, id } = req.body;
    if (!id || !status)
      return res
        .status(500)
        .json({ success: false, message: "ID & Status are required." });
    const newWith = await TransactionModel.findById(id);
    if (!newWith)
      return res.status(500).json({ success: false, message: "TX does not exist." });
    const user = await UserModel.findById(newWith.user);
    const incomeDetail = await IncomeModel.findById(user.incomeDetails, {
      "income.currentIncome": 1,
      withdrawal: 1,
    });
    if (!user)
      return res.status(500).json({ success: false, message: "User does not exist." });
    if (status === "Completed") {
      newWith.status = "Completed";
      // Note: Admin should transfer netAmount (not full investment amount)
      // The gas fee (4%) is kept by admin
    } else if (status === "Cancelled") {
      newWith.status = "Cancelled";
      incomeDetail.withdrawal.amount -= Number(newWith.investment);
      incomeDetail.income.currentIncome += Number(newWith.investment);
    }
    await incomeDetail.save();
    await newWith.save();
    res.status(201).json({ 
      success: true, 
      message: `Withdrawal ${status} Successful.`,
      data: {
        totalAmount: newWith.investment,
        gasFee: newWith.gasFee || 0,
        netAmount: newWith.netAmount || 0,
        status: newWith.status,
        note: status === "Completed" ? `Transfer net amount of $${newWith.netAmount || newWith.investment} to user. Gas fee of $${newWith.gasFee || 0} is retained by admin.` : "Withdrawal cancelled. Full amount returned to user balance."
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.WalletDepositAmount = async (req, res) => {
  try {
    const { amount } = req.body;
    const user = await UserModel.findById(req.user._id);
    if (!user)
      res.status(500).json({ success: false, message: "User does not exist." });
    if (!amount || amount <= 0)
      res.status(500).json({ success: false, message: "Amount is required." });

    // Minimum deposit validation
    const amountNumber = Number(amount);
    if (amountNumber < 100)
      return res
        .status(400)
        .json({ success: false, message: "Minimum deposit amount is $100." });

    const id = await generateCustomId({ prefix: "YMK-TX", min: 10, max: 10 });
    const newWith = new TransactionModel({
      id,
      clientAddress: "Manually Investment",
      role: "USER",
      investment: amount,
      user: user._id,
      status: "Processing",
      type: "Deposit",
    });
    await newWith.save();
    return res.status(201).json({
      success: true,
      message:
        "Your deposit request has been placed successfully. Settlement will be done within 24 hours.",
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getDepositHistory = async (req, res) => {
  try {
    const user = await UserModel.findById(req.user._id);
    if (!user)
      res.status(500).json({ success: false, message: "User does not exist." });
    const data = await TransactionModel.find({
      user: user._id,
      type: "Deposit",
      // clientAddress: "Manually Investment",  
    });
    return res
      .status(200)
      .json({ success: true, message: "Get Deposit History", data });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.WalletDepositAmountAdmin = async (req, res) => {
  try {
    const { depositId } = req.params;

    const { status } = req.body;

    const newWith = await TransactionModel.findById(depositId);
    if (!newWith)
      res.status(500).json({ success: false, message: "TX does not exist." });
    const user = await UserModel.findById(newWith.user);
    if (!user)
      res.status(500).json({ success: false, message: "User does not exist." });
    if (status === "Cancelled") {
      newWith.status = status;
      return res.status(201).json({
        success: true,
        message: "deposit request has been Cancelled successfully",
      });
    }
    newWith.status = status;
    const IncomeDetail = await IncomeModel.findById(user.incomeDetails);
    IncomeDetail.income.depositWallet += Number(newWith.investment);
    await IncomeDetail.save();
    await newWith.save();
    return res.status(201).json({
      success: true,
      message: "deposit request has been Approved successfully",
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.getDepositHistoryAdmin = async (req, res) => {
  try {
    const data = await TransactionModel.find({
      type: "Deposit",
      clientAddress: "Manually Investment",
      status: "Processing",
    }).populate("user", "username id");
    return res
      .status(200)
      .json({ success: true, message: "Get Deposit History", data });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getCompletedDepositHistory = async (req, res) => {
  try {
    const data = await TransactionModel.find({
      type: "Deposit",
      clientAddress: "Manually Investment",
      status: "Completed",
    }).populate("user", "username id");
    return res
      .status(200)
      .json({ success: true, message: "Get Deposit History", data });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getRejectedDepositHistory = async (req, res) => {
  try {
    const data = await TransactionModel.find({
      type: "Deposit",
      clientAddress: "Manually Investment",
      status: "Cancelled",
    }).populate("user", "username id");
    return res
      .status(200)
      .json({ success: true, message: "Get Deposit History", data });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: error.message });
  }
};

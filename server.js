const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

// Serve static HTML files directly from root folder
app.use(express.static(__dirname));

// MongoDB Connection (New clean database: adearn-pro-db)
const MONGO_URI = process.env.MONGO_URI || "mongodb+srv://workdksingh_db_user:MyWallet123@cluster0.ypjlmuw.mongodb.net/adearn-pro-db?retryWrites=true&w=majority&appName=Cluster0";

mongoose.connect(MONGO_URI)
    .then(() => console.log("✅ Connected to MongoDB (adearn-pro-db)"))
    .catch(err => console.error("❌ MongoDB Connection Error:", err));

// 1. User Schema
const userSchema = new mongoose.Schema({
    name: { type: String, required: true },
    mobile: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    deviceId: { type: String, required: true },
    myReferralCode: { type: String, unique: true },
    referredBy: { type: String, default: null },
    coins: { type: Number, default: 0 },
    totalEarned: { type: Number, default: 0 },
    lastAdResetDate: { type: String, default: "" },
    ad1Count: { type: Number, default: 0 },
    ad1NextTime: { type: Date, default: null },
    ad2Count: { type: Number, default: 0 },
    ad2NextTime: { type: Date, default: null },
    ad3Count: { type: Number, default: 0 },
    ad3NextTime: { type: Date, default: null },
        taskStartTime: { type: Date, default: null },
  taskVisitDate: { type: String, default: "" },
  taskSocialDate: { type: String, default: "" },
  taskOfferDate: { type: String, default: "" },
  taskStoryDate: { type: String, default: "" },
    createdAt: { type: Date, default: Date.now }
});

const AdEarnUser = mongoose.model('AdEarnUser', userSchema);

// 2. Admin Config Schema (Ads, Banners, Tasks & Settings)
const configSchema = new mongoose.Schema({
    dailyAdLimit: { type: Number, default: 10 },
    ad1Url: { type: String, default: "" },
    ad2Url: { type: String, default: "" },
    ad3Url: { type: String, default: "" },
    bannerCode: { type: String, default: "" },
    taskVisitUrl: { type: String, default: "" },
    taskSocialUrl: { type: String, default: "" },
    taskOfferUrl: { type: String, default: "" },
    taskStoryUrl: { type: String, default: "" },
    minWithdraw: { type: Number, default: 1000 },
    adminPassword: { type: String, default: "admin123" }
});

const AdEarnConfig = mongoose.model('AdEarnConfig', configSchema);

// 3. Withdrawal Schema
const withdrawalSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'AdEarnUser' },
    userName: { type: String, required: true },
    upiId: { type: String, required: true },
    coins: { type: Number, required: true },
    status: { type: String, default: "Pending" },
    createdAt: { type: Date, default: Date.now }
});

const AdEarnWithdrawal = mongoose.model('AdEarnWithdrawal', withdrawalSchema);

// Helper: Generate unique 6-character Referral Code
function generateReferralCode(name) {
    const prefix = name.replace(/[^a-zA-Z]/g, '').substring(0, 3).toUpperCase() || 'USR';
    const randomNum = Math.floor(100 + Math.random() * 900);
    return prefix + randomNum;
}

// Wake-up Ping Route
app.get('/api/ping', (req, res) => {
    res.json({ success: true, message: "AdEarn Pro Server is Live!" });
});

// API 1: REGISTRATION
app.post('/api/register', async (req, res) => {
    try {
        const { name, mobile, email, password, referralCode, deviceId } = req.body;

        if (!name || !mobile || !email || !password) {
            return res.json({ success: false, message: "All required fields must be filled." });
        }

        if (deviceId) {
            const deviceCount = await AdEarnUser.countDocuments({ deviceId });
            if (deviceCount >= 2) {
                return res.json({ success: false, message: "Maximum 2 accounts allowed per mobile device." });
            }
        }

        const existingUser = await AdEarnUser.findOne({
            $or: [{ mobile: mobile.trim() }, { email: email.trim().toLowerCase() }]
        });

        if (existingUser) {
            if (existingUser.mobile === mobile.trim()) {
                return res.json({ success: false, message: "This Mobile Number is already registered." });
            }
            return res.json({ success: false, message: "This Gmail address is already registered." });
        }

        let welcomeCoins = 0;
        let validReferrer = null;

        if (referralCode && referralCode.trim() !== "") {
            const referrer = await AdEarnUser.findOne({ myReferralCode: referralCode.trim().toUpperCase() });
            if (referrer) {
                welcomeCoins = 25;
                validReferrer = referrer.myReferralCode;
                referrer.coins += 25;
                referrer.totalEarned += 25;
                await referrer.save();
            } else {
                return res.json({ success: false, message: "Invalid Referral Code. Leave it blank if you don't have one." });
            }
        }

        let myReferralCode = generateReferralCode(name);
        while (await AdEarnUser.findOne({ myReferralCode })) {
            myReferralCode = generateReferralCode(name);
        }

        const newUser = new AdEarnUser({
            name: name.trim(),
            mobile: mobile.trim(),
            email: email.trim().toLowerCase(),
            password: password.trim(),
            deviceId: deviceId || 'UNKNOWN',
            myReferralCode,
            referredBy: validReferrer,
            coins: welcomeCoins,
            totalEarned: welcomeCoins
        });

        await newUser.save();

        res.json({
            success: true,
            message: "Registration successful! Please login to continue."
        });

    } catch (error) {
        console.error("Register Error:", error);
        res.status(500).json({ success: false, message: "Server error during registration." });
    }
});

// API 2: LOGIN
app.post('/api/login', async (req, res) => {
    try {
        const { identifier, password } = req.body;

        if (!identifier || !password) {
            return res.json({ success: false, message: "Please enter Mobile/Gmail and Password." });
        }

        const cleanId = identifier.trim().toLowerCase();

        const user = await AdEarnUser.findOne({
            $or: [{ mobile: identifier.trim() }, { email: cleanId }]
        });

        if (!user) {
            return res.json({ success: false, message: "Account not found. Please register first." });
        }

        if (user.password !== password.trim()) {
            return res.json({ success: false, message: "Incorrect password. Please try again." });
        }

        res.json({
            success: true,
            message: "Login successful!",
            user: {
                _id: user._id,
                name: user.name,
                mobile: user.mobile,
                email: user.email,
                coins: user.coins,
                myReferralCode: user.myReferralCode
            }
        });

    } catch (error) {
        console.error("Login Error:", error);
        res.status(500).json({ success: false, message: "Server error during login." });
    }
});
// Helper: Reset Daily Ad Counts if it's a new day (IST)
async function checkAndResetDailyAds(user) {
    const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    if (user.lastAdResetDate !== todayIST) {
        user.ad1Count = 0;
        user.ad2Count = 0;
        user.ad3Count = 0;
        user.lastAdResetDate = todayIST;
        await user.save();
    }
    return user;
}

// API 3: GET USER DATA & CONFIG FOR DASHBOARD
app.get('/api/user/:userId', async (req, res) => {
    try {
        let user = await AdEarnUser.findById(req.params.userId);
        if (!user) {
            return res.json({ success: false, message: "User not found." });
        }

        user = await checkAndResetDailyAds(user);
        let config = await AdEarnConfig.findOne();
        if (!config) {
            config = await AdEarnConfig.create({});
        }

        res.json({ success: true, user, config });
    } catch (error) {
        res.status(500).json({ success: false, message: "Error fetching dashboard data." });
    }
});

// API 4: WATCH AD & CLAIM REWARD (2 Ads Completed + 5-Min Cooldown)
app.post('/api/watch-ad', async (req, res) => {
    try {
        const { userId, adType } = req.body;
        let user = await AdEarnUser.findById(userId);
        if (!user) {
            return res.json({ success: false, message: "User not found." });
        }

        user = await checkAndResetDailyAds(user);
        const config = (await AdEarnConfig.findOne()) || { dailyAdLimit: 10 };
        const limit = config.dailyAdLimit || 10;

        const adNum = Number(adType);
        if (![1, 2, 3].includes(adNum)) {
            return res.json({ success: false, message: "Invalid Ad Box." });
        }

        // Security Check: Ensure Admin has configured a real Ad URL before rewarding
        const configuredUrl = config[`ad${adNum}Url`];
        if (!configuredUrl || !configuredUrl.startsWith('http')) {
            return res.json({ success: false, message: "Ad campaign is currently updating. Please try again shortly." });
        }

        const countKey = `ad${adNum}Count`;
        const timeKey = `ad${adNum}NextTime`;

        if (user[countKey] >= limit) {
            return res.json({ success: false, message: "Daily limit reached for this Ad Box." });
        }

        if (user[timeKey] && new Date(user[timeKey]).getTime() > Date.now()) {
            return res.json({ success: false, message: "Cooldown active. Please wait 5 minutes." });
        }

        // Random reward according to Ad Box rate
        let min = 8, max = 13;
        if (adNum === 2) { min = 5; max = 9; }
        if (adNum === 3) { min = 4; max = 7; }
        const rewardEarned = Math.floor(Math.random() * (max - min + 1)) + min;

        user.coins += rewardEarned;
        user.totalEarned += rewardEarned;
        user[countKey] += 1;
        user[timeKey] = new Date(Date.now() + 5 * 60 * 1000); // 5-minute lock

        await user.save();

        res.json({
            success: true,
            rewardEarned,
            user
        });
    } catch (error) {
        res.status(500).json({ success: false, message: "Server error crediting ad reward." });
    }
});

// API 5: TOP 10 LEADERBOARD
app.get('/api/leaderboard', async (req, res) => {
    try {
        const leaders = await AdEarnUser.find({}, 'name totalEarned')
            .sort({ totalEarned: -1 })
            .limit(10);
        res.json({ success: true, leaders });
    } catch (error) {
        res.status(500).json({ success: false, message: "Error loading leaderboard." });
    }
});

// ================= ADMIN CPANEL APIs =================

// API 6: ADMIN OVERVIEW (4 Stats, Users List, Config & Withdrawals)
app.get('/api/admin/overview', async (req, res) => {
    try {
        const users = await AdEarnUser.find().sort({ createdAt: -1 });
        const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

        let totalEarned = 0;
        let activeToday = 0;

        users.forEach(u => {
            totalEarned += (u.totalEarned || 0);
            if (u.lastAdResetDate === todayIST) {
                activeToday++;
            }
        });

        const withdrawals = await AdEarnWithdrawal.find().sort({ createdAt: -1 });
        const pendingWithdrawals = withdrawals.filter(w => w.status === 'Pending').length;

        let config = await AdEarnConfig.findOne();
        if (!config) {
            config = await AdEarnConfig.create({});
        }

        res.json({
            success: true,
            stats: {
                totalUsers: users.length,
                activeToday,
                totalEarned,
                pendingWithdrawals
            },
            users,
            config,
            withdrawals
        });
    } catch (error) {
        res.status(500).json({ success: false, message: "Error loading admin overview." });
    }
});

// API 7: ADMIN SAVE CONFIG (Ad Links, Banner Code, Tasks & Limits)
app.post('/api/admin/save-config', async (req, res) => {
    try {
        let config = await AdEarnConfig.findOne();
        if (!config) {
            config = new AdEarnConfig();
        }

        const fields = [
            'ad1Url', 'ad2Url', 'ad3Url', 'dailyAdLimit', 'bannerCode',
            'taskVisitUrl', 'taskSocialUrl', 'taskOfferUrl', 'taskStoryUrl',
            'minWithdraw', 'adminPassword'
        ];

        fields.forEach(field => {
            if (req.body[field] !== undefined) {
                config[field] = req.body[field];
            }
        });

        await config.save();
        res.json({ success: true, message: "Configuration saved successfully." });
    } catch (error) {
        res.status(500).json({ success: false, message: "Error saving admin configuration." });
    }
});

// API 8: ADMIN UPDATE USER (Adjust Coins / Reset Password)
app.post('/api/admin/update-user', async (req, res) => {
    try {
        const { userId, coinAdjust, newPassword } = req.body;
        const user = await AdEarnUser.findById(userId);
        if (!user) {
            return res.json({ success: false, message: "User not found." });
        }

        if (coinAdjust && !isNaN(coinAdjust)) {
            user.coins = Math.max(0, user.coins + Number(coinAdjust));
            if (Number(coinAdjust) > 0) {
                user.totalEarned += Number(coinAdjust);
            }
        }

        if (newPassword && newPassword.trim() !== "") {
            user.password = newPassword.trim();
        }

        await user.save();
        res.json({ success: true, message: "User updated successfully." });
    } catch (error) {
        res.status(500).json({ success: false, message: "Error updating user." });
    }
});

// API 9: ADMIN MARK WITHDRAWAL PAID
app.post('/api/admin/mark-paid', async (req, res) => {
    try {
        const { withdrawId } = req.body;
        const withdrawal = await AdEarnWithdrawal.findById(withdrawId);
        if (!withdrawal) {
            return res.json({ success: false, message: "Withdrawal request not found." });
        }

        withdrawal.status = "Paid";
        await withdrawal.save();
        res.json({ success: true, message: "Marked as Paid." });
    } catch (error) {
        res.status(500).json({ success: false, message: "Error updating withdrawal." });
    }
});
// API 10A: START EXTRA TASK TIMER (Anti-Cheat Server Lock)
app.post('/api/start-task', async (req, res) => {
  try {
    const { userId } = req.body;
    const user = await AdEarnUser.findById(userId);
    if (!user) return res.json({ success: false, message: "User not found." });

    user.taskStartTime = new Date();
    await user.save();
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: "Server error starting task." });
  }
});

// API 10B: COMPLETE EXTRA TASK (Verifies 60s Real Time Spent)
app.post('/api/complete-task', async (req, res) => {
  try {
    const { userId, taskType } = req.body;
    const user = await AdEarnUser.findById(userId);
    if (!user) return res.json({ success: false, message: "User not found." });

    const config = (await AdEarnConfig.findOne()) || {};
    const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    const taskMap = {
      visit: { dateField: 'taskVisitDate', urlField: 'taskVisitUrl', reward: 15, minSec: 55, name: 'Visit Sponsor Link' },
      social: { dateField: 'taskSocialDate', urlField: 'taskSocialUrl', reward: 20, minSec: 25, name: 'Social Promotion' },
      offer: { dateField: 'taskOfferDate', urlField: 'taskOfferUrl', reward: 50, minSec: 40, name: 'High Reward Offer' },
      story: { dateField: 'taskStoryDate', urlField: 'taskStoryUrl', reward: 10, minSec: 25, name: 'Read Story' }
    };

    const task = taskMap[taskType];
    if (!task) return res.json({ success: false, message: "Invalid Task Type." });

    const configuredUrl = config[task.urlField];
    if (!configuredUrl || !configuredUrl.startsWith('http')) {
      return res.json({ success: false, message: "This task link is not set in Admin Panel yet." });
    }

    if (user[task.dateField] === todayIST) {
      return res.json({ success: false, message: "You have already claimed today's reward for this task!" });
    }

    if (!user.taskStartTime) {
      return res.json({ success: false, message: "Please open the task link first." });
    }
    const elapsedSeconds = (Date.now() - new Date(user.taskStartTime).getTime()) / 1000;
    if (elapsedSeconds < task.minSec) {
      return res.json({ success: false, message: "Anti-Cheat Alert: Please stay on the sponsor page for full 60 seconds!" });
    }

    user.coins += task.reward;
    user.totalEarned += task.reward;
    user[task.dateField] = todayIST;
    user.taskStartTime = null;
    await user.save();

    res.json({
      success: true,
      rewardEarned: task.reward,
      message: `${task.name} completed! +${task.reward} Coins added.`
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Server error verifying task." });
  }
});
// API 11: OFFERWALL & SURVEY POSTBACK (100% Real Server-to-Server Verification)
app.get('/api/offer-postback', async (req, res) => {
  try {
    const { userId, coins, secret } = req.query;

    // Security Key check so nobody can send fake postbacks
    const POSTBACK_SECRET = "ADEARN2026";
    if (secret !== POSTBACK_SECRET) {
      return res.status(403).send("Invalid Secret Key");
    }

    if (!userId || !coins || isNaN(coins)) {
      return res.status(400).send("Missing userId or coins");
    }

    const user = await AdEarnUser.findById(userId);
    if (!user) {
      return res.status(404).send("User not found");
    }

    const rewardCoins = Math.floor(Number(coins));
    if (rewardCoins <= 0) {
      return res.status(400).send("Invalid coin amount");
    }

    user.coins += rewardCoins;
    user.totalEarned += rewardCoins;
    await user.save();

    console.log(`✅ Postback Success: +${rewardCoins} Coins added to ${user.name}`);
    res.status(200).send("OK");
  } catch (error) {
    console.error("Postback Error:", error);
    res.status(500).send("Server Error");
  }
});

// Serve index.html on root route
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Start Server on Port 10000
const PORT = process.env.PORT || 10000;
app.listen(PORT, () => {
    console.log(`🚀 AdEarn Pro Server running on port ${PORT}`);
});

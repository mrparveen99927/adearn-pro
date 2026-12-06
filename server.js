const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

// Serve static HTML files directly from root folder (no public folder)
app.use(express.static(__dirname));

// MongoDB Connection (Uses Render Environment Variable or fallback URI)
const MONGO_URI = process.env.MONGO_URI || "mongodb+srv://workdksingh_db_user:MyWallet123@cluster0.ypjlmuw.mongodb.net/adearn-pro-db?retryWrites=true&w=majority&appName=Cluster0";

mongoose.connect(MONGO_URI)
    .then(() => console.log("✅ Connected to MongoDB (center-wallet)"))
    .catch(err => console.error("❌ MongoDB Connection Error:", err));

// User Schema for Registration & Login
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
    createdAt: { type: Date, default: Date.now }
});

const AdEarnUser = mongoose.model('AdEarnUser', userSchema);

// Helper to generate unique 6-character Referral Code
function generateReferralCode(name) {
    const prefix = name.replace(/[^a-zA-Z]/g, '').substring(0, 3).toUpperCase() || 'USR';
    const randomNum = Math.floor(100 + Math.random() * 900);
    return prefix + randomNum;
}
// Wake-up Ping Route
app.get('/api/ping', (req, res) => {
    res.json({ success: true, message: "AdEarn Pro Server is Live!" });
});

// 1. REGISTRATION API (Requires Name, Mobile, Gmail, Password; Optional Referral Code)
app.post('/api/register', async (req, res) => {
    try {
        const { name, mobile, email, password, referralCode, deviceId } = req.body;

        if (!name || !mobile || !email || !password) {
            return res.json({ success: false, message: "All required fields must be filled." });
        }

        // Anti-Fraud: Check max 2 accounts per Device ID
        if (deviceId) {
            const deviceCount = await AdEarnUser.countDocuments({ deviceId });
            if (deviceCount >= 2) {
                return res.json({ success: false, message: "Maximum 2 accounts allowed per mobile device." });
            }
        }

        // Check if Mobile or Gmail already exists
        const existingUser = await AdEarnUser.findOne({
            $or: [{ mobile: mobile }, { email: email.toLowerCase() }]
        });

        if (existingUser) {
            if (existingUser.mobile === mobile) {
                return res.json({ success: false, message: "This Mobile Number is already registered." });
            }
            return res.json({ success: false, message: "This Gmail address is already registered." });
        }

        // Check Referral Code (Optional)
        let welcomeCoins = 0;
        let validReferrer = null;

        if (referralCode && referralCode.trim() !== "") {
            const referrer = await AdEarnUser.findOne({ myReferralCode: referralCode.trim().toUpperCase() });
            if (referrer) {
                welcomeCoins = 25; // 25 Welcome Bonus Coins for valid referral
                validReferrer = referrer.myReferralCode;
                referrer.coins += 25;
                referrer.totalEarned += 25;
                await referrer.save();
            } else {
                return res.json({ success: false, message: "Invalid Referral Code. Leave it blank if you don't have one." });
            }
        }

        // Generate unique referral code for new user
        let myReferralCode = generateReferralCode(name);
        while (await AdEarnUser.findOne({ myReferralCode })) {
            myReferralCode = generateReferralCode(name);
        }

        // Save new user to MongoDB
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

// 2. LOGIN API (Login with Mobile Number OR Gmail + Password)
app.post('/api/login', async (req, res) => {
    try {
        const { identifier, password } = req.body;

        if (!identifier || !password) {
            return res.json({ success: false, message: "Please enter Mobile/Gmail and Password." });
        }

        const cleanId = identifier.trim().toLowerCase();

        // Find user by either Mobile OR Email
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

// Serve index.html on root route
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Serve dashboard.html explicitly
app.get('/dashboard.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'dashboard.html'));
});

// Start Server on Port 10000
const PORT = process.env.PORT || 10000;
app.listen(PORT, () => {
    console.log(`🚀 AdEarn Pro Server running on port ${PORT}`);
});

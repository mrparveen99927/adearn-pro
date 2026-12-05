const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 10000;

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb+srv://workdksingh_db_user:MyWallet123@cluster0.ypjlmuw.mongodb.net/center-wallet?retryWrites=true&w=majority&appName=Cluster0';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Connect to MongoDB Database
mongoose.connect(MONGODB_URI)
  .then(() => console.log('MongoDB Connected Successfully!'))
  .catch(err => console.error('MongoDB Connection Error:', err));

// Helper to get User Real IP Address
function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'Unknown IP';
}

// Updated User Schema (Supports Mobile & Gmail separately + userId)
const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  userId: { type: String, required: true, unique: true }, // Primary Mobile
  mobile: { type: String, required: true, unique: true },
  gmail: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  deviceId: { type: String, required: true },
  lastLoginIp: { type: String, default: '' },
  myReferralCode: { type: String, unique: true },
  referredBy: { type: String, default: '' },
  coins: { type: Number, default: 0 },
  totalEarned: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now }
});

const AdEarnUser = mongoose.model('AdEarnUser', userSchema);

// 1. Server Ping API
app.get('/api/ping', (req, res) => {
  res.json({ success: true, message: 'Server is awake!' });
});

// 2. Register New User API
app.post('/api/register', async (req, res) => {
  try {
    const { name, mobile, gmail, password, referralCode, deviceId } = req.body;

    if (!name || !mobile || !gmail || !password) {
      return res.json({ success: false, message: 'Name, Mobile Number, Gmail, and Password are required.' });
    }

    const cleanMobile = String(mobile).trim();
    const cleanGmail = String(gmail).trim().toLowerCase();
    const cleanDeviceId = deviceId || 'UNKNOWN';

    // Check Device Limit (Max 2 accounts per Mobile Device)
    if (cleanDeviceId !== 'UNKNOWN') {
      const deviceAccounts = await AdEarnUser.countDocuments({ deviceId: cleanDeviceId });
      if (deviceAccounts >= 2) {
        return res.json({ success: false, message: 'Maximum 2 accounts are allowed per mobile device.' });
      }
    }

    // Check if Mobile or Gmail already exists
    const existingMobile = await AdEarnUser.findOne({ mobile: cleanMobile });
    if (existingMobile) {
      return res.json({ success: false, message: 'This Mobile Number is already registered.' });
    }

    const existingGmail = await AdEarnUser.findOne({ gmail: cleanGmail });
    if (existingGmail) {
      return res.json({ success: false, message: 'This Gmail address is already registered.' });
    }

    // Generate unique referral code
    const myRef = 'REF' + Math.floor(100000 + Math.random() * 900000);
    let welcomeCoins = 0;

    if (referralCode) {
      const referrer = await AdEarnUser.findOne({ myReferralCode: referralCode.trim().toUpperCase() });
      if (referrer) {
        welcomeCoins = 25;
        referrer.coins += 25;
        referrer.totalEarned += 25;
        await referrer.save();
      }
    }

    const clientIp = getClientIp(req);

    const newUser = await AdEarnUser.create({
      name: name.trim(),
      userId: cleanMobile,
      mobile: cleanMobile,
      gmail: cleanGmail,
      password: password.trim(),
      deviceId: cleanDeviceId,
      lastLoginIp: clientIp,
      myReferralCode: myRef,
      referredBy: referralCode ? referralCode.trim().toUpperCase() : '',
      coins: welcomeCoins,
      totalEarned: welcomeCoins
    });

    res.json({ success: true, user: newUser, loginIp: clientIp });
  } catch (err) {
    console.error('Register Error:', err);
    res.json({ success: false, message: 'Registration failed. Please check details and try again.' });
  }
});

// 3. Login User API (Login via Mobile Number OR Gmail)
app.post('/api/login', async (req, res) => {
  try {
    const { loginId, userId, password } = req.body;
    const identifier = (loginId || userId || '').trim().toLowerCase();

    if (!identifier || !password) {
      return res.json({ success: false, message: 'Please enter Mobile Number or Gmail and Password.' });
    }

    const user = await AdEarnUser.findOne({
      $or: [
        { mobile: identifier },
        { gmail: identifier },
        { userId: identifier }
      ]
    });

    if (!user || user.password !== password.trim()) {
      return res.json({ success: false, message: 'Invalid Mobile Number/Gmail or Password.' });
    }

    const clientIp = getClientIp(req);
    user.lastLoginIp = clientIp;
    await user.save();

    res.json({ success: true, user, loginIp: clientIp });
  } catch (err) {
    console.error('Login Error:', err);
    res.json({ success: false, message: 'Login error. Please try again.' });
  }
});

// 4. Fetch User Data API (For Dashboard)
app.get('/api/user/:userId', async (req, res) => {
  try {
    const id = req.params.userId;
    const user = await AdEarnUser.findOne({
      $or: [{ userId: id }, { mobile: id }, { gmail: id }]
    });
    if (!user) {
      return res.json({ success: false, message: 'User not found.' });
    }
    res.json({ success: true, user, config: {} });
  } catch (err) {
    res.json({ success: false, message: 'Error loading user profile.' });
  }
});

app.listen(PORT, () => {
  console.log(`Server is running live on port ${PORT}`);
});

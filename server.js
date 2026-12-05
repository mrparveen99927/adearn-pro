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

// User Schema for Registration & Login
const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  userId: { type: String, required: true, unique: true }, // Mobile Number or Gmail
  password: { type: String, required: true },
  deviceId: { type: String, required: true },
  myReferralCode: { type: String, unique: true },
  referredBy: { type: String, default: '' },
  coins: { type: Number, default: 0 },
  totalEarned: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now }
});

const AdEarnUser = mongoose.model('AdEarnUser', userSchema);
// 1. Server Wake-up Ping API
app.get('/api/ping', (req, res) => {
  res.json({ success: true, message: 'Server is awake!' });
});

// 2. Register New User API (Saves data in MongoDB)
app.post('/api/register', async (req, res) => {
  try {
    const { name, userId, password, referralCode, deviceId } = req.body;

    if (!name || !userId || !password) {
      return res.json({ success: false, message: 'Name, Mobile/Gmail, and Password are required.' });
    }

    const existingUser = await AdEarnUser.findOne({ userId });
    if (existingUser) {
      return res.json({ success: false, message: 'This Mobile Number or Gmail is already registered.' });
    }

    // Generate unique referral code for the new user
    const myRef = 'REF' + Math.floor(100000 + Math.random() * 900000);
    let welcomeCoins = 0;

    // Optional referral code check
    if (referralCode) {
      const referrer = await AdEarnUser.findOne({ myReferralCode: referralCode.toUpperCase() });
      if (referrer) {
        welcomeCoins = 25;
        referrer.coins += 25;
        referrer.totalEarned += 25;
        await referrer.save();
      }
    }

    const newUser = await AdEarnUser.create({
      name,
      userId,
      password,
      deviceId: deviceId || 'UNKNOWN',
      myReferralCode: myRef,
      referredBy: referralCode ? referralCode.toUpperCase() : '',
      coins: welcomeCoins,
      totalEarned: welcomeCoins
    });

    res.json({ success: true, user: newUser });
  } catch (err) {
    console.error('Register Error:', err);
    res.json({ success: false, message: 'Registration failed. Please try again.' });
  }
});

// 3. Login User API (Matches ID & Password from MongoDB)
app.post('/api/login', async (req, res) => {
  try {
    const { userId, password } = req.body;

    if (!userId || !password) {
      return res.json({ success: false, message: 'Please enter ID and Password.' });
    }

    const user = await AdEarnUser.findOne({ userId });
    if (!user || user.password !== password) {
      return res.json({ success: false, message: 'Invalid Mobile/Gmail or Password.' });
    }

    res.json({ success: true, user });
  } catch (err) {
    console.error('Login Error:', err);
    res.json({ success: false, message: 'Login error. Please try again.' });
  }
});

// 4. Fetch User Data API (For Dashboard)
app.get('/api/user/:userId', async (req, res) => {
  try {
    const user = await AdEarnUser.findOne({ userId: req.params.userId });
    if (!user) {
      return res.json({ success: false, message: 'User not found.' });
    }
    res.json({ success: true, user, config: {} });
  } catch (err) {
    res.json({ success: false, message: 'Error loading user profile.' });
  }
});

// Start Server on Render Port
app.listen(PORT, () => {
  console.log(`Server is running live on port ${PORT}`);
});

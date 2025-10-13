const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Verification = require("../models/Verification");
const nodemailer = require("nodemailer");

// Lazily create a transporter. If SMTP env vars are not set (or are placeholders),
// create an Ethereal test account for development so emails are previewable.
let _transporter = null;
let _etherealTestAccount = null;

async function getTransporter() {
  if (_transporter) return _transporter;

  const hasSmtp =
    process.env.SMTP_HOST &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS &&
    process.env.SMTP_HOST !== "smtp.example.com";

  if (hasSmtp) {
    _transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : undefined,
      secure: process.env.SMTP_SECURE === "true",
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    console.log("Using configured SMTP host:", process.env.SMTP_HOST);
    return _transporter;
  }

  // No SMTP configured: create Ethereal test account and transporter
  const testAccount = await nodemailer.createTestAccount();
  _etherealTestAccount = testAccount;
  _transporter = nodemailer.createTransport({
    host: "smtp.ethereal.email",
    port: 587,
    secure: false,
    auth: { user: testAccount.user, pass: testAccount.pass },
  });
  console.log("Using Ethereal test account:", testAccount.user);
  return _transporter;
}

async function sendOtpEmail(to, otp) {
  const transporter = await getTransporter();
  if (!transporter || typeof transporter.sendMail !== "function") {
    console.error("Mailer transporter is invalid:", transporter);
    throw new Error("Mailer transporter not available");
  }

  const html = `<p>Your verification code is <strong>${otp}</strong>. It expires in 10 minutes.</p>`;

  const info = await transporter.sendMail({
    from: process.env.SMTP_FROM || "no-reply@example.com",
    to,
    subject: "Your verification code",
    html,
  });

  // If using Ethereal or test account, log preview URL (ethereal provides preview URL)
  try {
    const preview = nodemailer.getTestMessageUrl(info);
    if (preview) console.log("OTP email preview URL:", preview);
  } catch (e) {
    // ignore
  }

  return info;
}

const router = express.Router();

const JWT_SECRET = process.env.JWT_SECRET || "devsecret";
const JWT_EXPIRES = process.env.JWT_EXPIRES || "7d";

function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES });
}

// Signup (optional admin create with ADMIN_SECRET)
// Signup requires a valid otp record for the email
router.post("/signup", async (req, res) => {
  try {
    const { name, email, password, adminSecret, otp } = req.body;
    if (!name || !email || !password || !otp)
      return res.status(400).json({ message: "Missing fields or otp" });

    // validate otp
    const verification = await Verification.findOne({
      email,
      otp,
      purpose: "signup",
    });
    if (!verification)
      return res.status(400).json({ message: "Invalid or expired OTP" });

    const existing = await User.findOne({ email });
    if (existing)
      return res.status(409).json({ message: "Email already in use" });

    const hashed = await bcrypt.hash(password, 10);
    const role =
      adminSecret && adminSecret === process.env.ADMIN_SECRET
        ? "admin"
        : "user";
    const user = new User({ name, email, password: hashed, role });
    await user.save();

    const token = signToken({ id: user._id, role: user.role });
    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 1000 * 60 * 60 * 24 * 7,
    });

    res.status(201).json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Signin
router.post("/signin", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ message: "Missing fields" });

    const user = await User.findOne({ email });
    if (!user) return res.status(401).json({ message: "Invalid credentials" });

    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(401).json({ message: "Invalid credentials" });

    const token = signToken({ id: user._id, role: user.role });
    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 1000 * 60 * 60 * 24 * 7,
    });

    res.json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Request OTP for signup (sends email)
router.post("/request-otp", async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: "Missing email" });

    // generate 6-digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    // store verification
    await Verification.create({ email, otp, purpose: "signup" });

    // try to send email if transporter configured
    try {
      await sendOtpEmail(email, otp);
    } catch (e) {
      // log and continue — OTP is still stored and can be validated
      console.warn("Failed to send OTP email:", e.message);
    }

    res.json({
      ok: true,
      message: "OTP generated (and emailed if mail configured)",
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Request OTP for password reset
router.post("/request-password-otp", async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: "Missing email" });

    const user = await User.findOne({ email });
    if (!user)
      return res.status(404).json({ message: "No user with that email" });

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    await Verification.create({ email, otp, purpose: "reset" });
    try {
      await sendOtpEmail(email, otp);
    } catch (e) {
      console.warn("Failed to send OTP email:", e.message);
    }
    res.json({ ok: true, message: "OTP generated for password reset" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Reset password using OTP
router.post("/reset-password", async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;
    if (!email || !otp || !newPassword)
      return res.status(400).json({ message: "Missing fields" });

    const verification = await Verification.findOne({
      email,
      otp,
      purpose: "reset",
    });
    if (!verification)
      return res.status(400).json({ message: "Invalid or expired OTP" });

    const user = await User.findOne({ email });
    if (!user)
      return res.status(404).json({ message: "No user with that email" });

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();

    res.json({ ok: true, message: "Password reset successful" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Signout
// Signout - clear the token cookie with the same options used when setting it
router.post("/signout", (req, res) => {
  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  };

  // Clear cookie by setting it to empty and setting immediate expiry
  res.cookie("token", "", cookieOptions);
  // Also attempt express clearCookie for completeness
  try {
    res.clearCookie("token", { path: "/" });
  } catch (e) {
    // ignore
  }

  res.json({ ok: true });
});

// GET current user from cookie
const { requireAuth } = require("../middleware/auth");
router.get("/me", requireAuth, async (req, res) => {
  try {
    const user = await User.findById(req.userId, "-password").lean();
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json({ user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;

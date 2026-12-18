const crypto = require("crypto");
const express = require("express");
const nodemailer = require("nodemailer");
const User = require("../models/user");
const UserSession = require("../models/UserSession");
const isUser = require("../middleware/isUser");

const router = express.Router();

async function createUserSession(user) {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + 8 * 60 * 60 * 1000);

  await UserSession.create({
    userId: user._id,
    tokenHash,
    expiresAt,
  });

  return {
    token,
    expiresAt,
    user: {
      id: user._id.toString(),
      username: user.username,
      email: user.email,
    },
  };
}

function registerUser(user, password) {
  return new Promise((resolve, reject) => {
    User.register(user, password, (error, registeredUser) => {
      if (error) {
        reject(error);
      } else {
        resolve(registeredUser);
      }
    });
  });
}

function authenticateUser(email, password) {
  return new Promise((resolve, reject) => {
    User.authenticate()(email, password, (error, user) => {
      if (error) {
        reject(error);
      } else {
        resolve(user || null);
      }
    });
  });
}

async function sendSignupEmail(user) {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS || !process.env.EMAIL_RECEIVER) {
    return;
  }

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });

  await transporter.sendMail({
    from: `"Kismat Ki Property" <${process.env.EMAIL_USER}>`,
    to: process.env.EMAIL_RECEIVER,
    subject: "New User Signup",
    text: `A new user has registered:\n\nUsername: ${user.username}\nEmail: ${user.email}`,
  });
}

router.post("/signup", async (req, res) => {
  const { username, email, password } = req.body || {};
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const normalizedUsername = typeof username === "string" ? username.trim() : "";

  if (
    normalizedUsername.length < 2 ||
    normalizedUsername.length > 60 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ||
    typeof password !== "string" ||
    password.length < 8 ||
    password.length > 128
  ) {
    return res.status(400).json({
      message: "Enter a valid name and email; password must be 8–128 characters.",
    });
  }

  try {
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(409).json({ message: "An account with this email already exists." });
    }

    const user = await registerUser(
      new User({ username: normalizedUsername, email: normalizedEmail }),
      password
    );
    const session = await createUserSession(user);

    try {
      await sendSignupEmail(user);
    } catch (emailError) {
      console.error("Signup notification email failed:", emailError);
    }

    return res.status(201).json({
      message: "Account created successfully.",
      ...session,
    });
  } catch (error) {
    if (error.code === 11000 || error.name === "UserExistsError") {
      return res.status(409).json({ message: "An account with this email already exists." });
    }
    console.error("Signup error:", error);
    return res.status(500).json({ message: "Unable to create the account." });
  }
});

router.post("/login", async (req, res) => {
  const { email, password } = req.body || {};
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";

  if (
    !normalizedEmail ||
    typeof password !== "string" ||
    password.length === 0 ||
    password.length > 128
  ) {
    return res.status(400).json({ message: "Enter your email and password." });
  }

  try {
    const user = await authenticateUser(normalizedEmail, password);
    if (!user) {
      return res.status(401).json({ message: "Email or password is incorrect." });
    }

    return res.json(await createUserSession(user));
  } catch (error) {
    console.error("User login error:", error);
    return res.status(500).json({ message: "Unable to sign in right now." });
  }
});

router.get("/me", isUser, (req, res) => {
  res.json({ user: req.user });
});

router.post("/logout", isUser, async (req, res) => {
  try {
    await UserSession.deleteOne({ tokenHash: req.userSessionTokenHash });
    return res.json({ message: "Signed out." });
  } catch (error) {
    console.error("User logout error:", error);
    return res.status(500).json({ message: "Unable to sign out right now." });
  }
});

module.exports = router;

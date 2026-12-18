const express = require("express");
const bcrypt = require("bcrypt");
const crypto = require("crypto");
const AdminAccount = require("../models/AdminAccount");
const AdminSession = require("../models/AdminSession");
const isAdmin = require("../middleware/isAdmin");

const router = express.Router();

router.post("/login", async (req, res) => {
  const { adminId, password } = req.body || {};

  if (
    typeof adminId !== "string" ||
    typeof password !== "string" ||
    adminId.length > 128 ||
    password.length < 12 ||
    password.length > 256
  ) {
    return res.status(400).json({ message: "Enter a valid admin ID and password" });
  }

  try {
    const account = await AdminAccount.findOne({ adminId: "admin" });
    if (!account) {
      return res.status(503).json({ message: "Run the local admin setup command first" });
    }

    const idMatches = adminId.trim().toLowerCase() === "admin";
    const passwordMatches = await bcrypt.compare(password, account.passwordHash);

    if (!idMatches || !passwordMatches) {
      return res.status(401).json({ message: "Incorrect admin ID or password" });
    }

    const token = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const expiresAt = new Date(Date.now() + 8 * 60 * 60 * 1000);

    await AdminSession.create({ adminId: "admin", tokenHash, expiresAt });
    return res.json({ token, expiresAt });
  } catch (error) {
    console.error("Admin login error:", error);
    return res.status(500).json({ message: "Unable to complete admin login" });
  }
});

router.get("/verify", isAdmin, (req, res) => {
  res.json({ authenticated: true });
});

router.post("/logout", isAdmin, async (req, res) => {
  try {
    await AdminSession.deleteOne({ tokenHash: req.adminTokenHash });
    return res.json({ message: "Signed out" });
  } catch (error) {
    console.error("Admin logout error:", error);
    return res.status(500).json({ message: "Unable to complete admin sign out" });
  }
});

module.exports = router;

const crypto = require("crypto");
const AdminSession = require("../models/AdminSession");

const isAdmin = async (req, res, next) => {
  const authorization = req.header("Authorization") || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!token || token.length > 128) {
    return res.status(401).json({ message: "No valid admin session" });
  }

  try {
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const session = await AdminSession.findOne({
      tokenHash,
      adminId: "admin",
      expiresAt: { $gt: new Date() },
    });

    if (!session) {
      return res.status(401).json({ message: "Invalid or expired admin session" });
    }

    req.adminTokenHash = tokenHash;
    req.user = { role: "admin", sub: "admin" };
    return next();
  } catch (err) {
    console.error("Admin session verification error:", err);
    return res.status(500).json({ message: "Unable to verify admin session" });
  }
};

module.exports = isAdmin;

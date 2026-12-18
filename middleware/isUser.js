const crypto = require("crypto");
const User = require("../models/user");
const UserSession = require("../models/UserSession");

const isUser = async (req, res, next) => {
  const authorization = req.header("Authorization") || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!token || token.length > 128) {
    return res.status(401).json({ message: "Sign in to continue." });
  }

  try {
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const session = await UserSession.findOne({
      tokenHash,
      expiresAt: { $gt: new Date() },
    });

    if (!session) {
      return res.status(401).json({ message: "Your session has expired. Please sign in again." });
    }

    const user = await User.findById(session.userId).select("username email");
    if (!user) {
      await UserSession.deleteOne({ _id: session._id });
      return res.status(401).json({ message: "Your account is no longer available." });
    }

    req.user = {
      id: user._id.toString(),
      username: user.username,
      email: user.email,
    };
    req.userSessionTokenHash = tokenHash;
    return next();
  } catch (error) {
    console.error("User session verification error:", error);
    return res.status(500).json({ message: "Unable to verify your sign-in." });
  }
};

module.exports = isUser;

const mongoose = require("mongoose");

const adminAccountSchema = new mongoose.Schema(
  {
    adminId: {
      type: String,
      required: true,
      unique: true,
      enum: ["admin"],
      default: "admin",
      immutable: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("AdminAccount", adminAccountSchema);

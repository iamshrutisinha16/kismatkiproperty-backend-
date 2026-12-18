const path = require("path");
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
const AdminAccount = require("../models/AdminAccount");

require("dotenv").config({ path: path.resolve(__dirname, "..", ".env") });

function readHidden(prompt) {
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    if (!input.isTTY || typeof input.setRawMode !== "function") {
      reject(new Error("Run this setup command in an interactive terminal."));
      return;
    }

    let value = "";
    let finished = false;
    process.stdout.write(prompt);
    input.setRawMode(true);
    input.setEncoding("utf8");
    input.resume();

    const cleanup = () => {
      if (finished) return;
      finished = true;
      input.setRawMode(false);
      input.pause();
      input.removeListener("data", onData);
      process.stdout.write("\n");
    };

    const onData = (chunk) => {
      for (const character of chunk) {
        if (character === "\u0003") {
          cleanup();
          reject(new Error("Admin setup cancelled."));
          return;
        }

        if (character === "\r" || character === "\n") {
          cleanup();
          resolve(value);
          return;
        }

        if (character === "\u007f" || character === "\b") {
          const characters = Array.from(value);
          if (characters.length) {
            characters.pop();
            value = characters.join("");
            process.stdout.write("\b \b");
          }
        } else if (character >= " " && character !== "\u007f") {
          value += character;
          process.stdout.write("*");
        }
      }
    };

    input.on("data", onData);
  });
}

async function setupAdmin() {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is required to save the admin account.");
  }

  await mongoose.connect(process.env.MONGO_URI);
  try {
    const password = await readHidden("Create admin password (minimum 12 characters): ");
    const confirmation = await readHidden("Confirm admin password: ");

    if (password.length < 12) {
      throw new Error("Password must be at least 12 characters long.");
    }
    if (password !== confirmation) {
      throw new Error("Passwords do not match.");
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await AdminAccount.findOneAndUpdate(
      { adminId: "admin" },
      { $set: { passwordHash }, $setOnInsert: { adminId: "admin" } },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
    );

    console.log("Admin password saved securely. Admin ID is: admin");
  } finally {
    await mongoose.disconnect();
  }
}

setupAdmin().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

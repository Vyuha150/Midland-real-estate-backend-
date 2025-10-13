#!/usr/bin/env node
/**
 * modify-admin.js
 * - By default attempts to update email `cli-admin@gmail.com` -> `admin@gmail.com`.
 * - If `admin@gmail.com` already exists, deletes `cli-admin@gmail.com` instead.
 * Usage:
 *   node ./scripts/modify-admin.js
 *   node ./scripts/modify-admin.js --source cli-admin@gmail.com --target admin@gmail.com
 *   node ./scripts/modify-admin.js --delete --source cli-admin@gmail.com
 */

const mongoose = require("mongoose");
const User = require("../src/models/User");
require("dotenv").config({
  path: require("path").resolve(__dirname, "..", ".env"),
});

function parseArgs() {
  const raw = process.argv.slice(2);
  const args = {};
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    if (a.startsWith("--")) {
      const k = a.slice(2);
      const v = raw[i + 1] && !raw[i + 1].startsWith("--") ? raw[i + 1] : true;
      args[k] = v;
      if (v !== true) i++;
    }
  }
  return args;
}

async function main() {
  const args = parseArgs();
  const source = args.source || "cli-admin@gmail.com";
  const target = args.target || "admin@gmail.com";
  const doDelete = args.delete === true || args.action === "delete";

  if (!process.env.MONGO_URI) {
    console.error("MONGO_URI not set in env (backend/.env)");
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log("Connected to MongoDB");

  const srcUser = await User.findOne({ email: source });
  if (!srcUser) {
    console.log("Source user not found:", source);
    process.exit(0);
  }

  if (doDelete) {
    await User.deleteOne({ email: source });
    console.log("Deleted user with email", source);
    process.exit(0);
  }

  const targetUser = await User.findOne({ email: target });
  if (targetUser) {
    console.log("Target email already exists:", target);
    console.log("Deleting source user instead to avoid conflict:", source);
    await User.deleteOne({ email: source });
    console.log("Deleted user with email", source);
    process.exit(0);
  }

  // perform update
  srcUser.email = target;
  await srcUser.save();
  console.log("Updated user email:", {
    id: srcUser._id.toString(),
    email: srcUser.email,
  });
  process.exit(0);
}

main().catch((err) => {
  console.error("Error:", err);
  process.exit(1);
});

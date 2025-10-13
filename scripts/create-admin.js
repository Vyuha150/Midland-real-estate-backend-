#!/usr/bin/env node
/**
 * Simple CLI to create an admin user.
 * Usage:
 *   node ./scripts/create-admin.js --name "Admin" --email admin@example.com --password secret
 * If args are not provided, the script will prompt interactively.
 */

const readline = require("readline");
const bcrypt = require("bcrypt");
const mongoose = require("mongoose");
const User = require("../src/models/User");
require("dotenv").config({
  path: require("path").resolve(__dirname, "..", ".env"),
});

function ask(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) =>
    rl.question(question, (ans) => {
      rl.close();
      resolve(ans);
    })
  );
}

async function main() {
  // simple arg parser (no external deps)
  const rawArgs = process.argv.slice(2);
  const args = {};
  for (let i = 0; i < rawArgs.length; i++) {
    const a = rawArgs[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const val =
        rawArgs[i + 1] && !rawArgs[i + 1].startsWith("--")
          ? rawArgs[i + 1]
          : true;
      args[key] = val;
      if (val !== true) i++;
    } else if (a.startsWith("-")) {
      const key = a.slice(1);
      const val =
        rawArgs[i + 1] && !rawArgs[i + 1].startsWith("-")
          ? rawArgs[i + 1]
          : true;
      args[key] = val;
      if (val !== true) i++;
    }
  }

  const name = args.name || args.n;
  const email = args.email || args.e;
  const password = args.password || args.p;
  const adminSecret = args.adminSecret || args.s || process.env.ADMIN_SECRET;

  if (!process.env.MONGO_URI) {
    console.error("MONGO_URI not set in environment (.env)");
    process.exit(1);
  }

  // If not provided, prompt for missing values
  const finalName = name || (await ask("Name: "));
  const finalEmail = email || (await ask("Email: "));
  const finalPassword = password || (await ask("Password: "));

  if (!adminSecret) {
    console.error(
      "\nNo ADMIN_SECRET configured in env and none provided via --adminSecret."
    );
    console.error(
      "This script requires the ADMIN_SECRET value to create an admin. Set ADMIN_SECRET in backend/.env or pass --adminSecret."
    );
    process.exit(1);
  }

  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("Connected to MongoDB");

    // Check existing
    const existing = await User.findOne({ email: finalEmail });
    if (existing) {
      console.error("A user with that email already exists. Aborting.");
      process.exit(1);
    }

    const hashed = await bcrypt.hash(finalPassword, 10);
    const user = new User({
      name: finalName,
      email: finalEmail,
      password: hashed,
      role: "admin",
    });
    await user.save();
    console.log("Admin user created:", {
      id: user._id.toString(),
      email: user.email,
    });
    process.exit(0);
  } catch (err) {
    console.error("Error creating admin:", err);
    process.exit(1);
  }
}

main();

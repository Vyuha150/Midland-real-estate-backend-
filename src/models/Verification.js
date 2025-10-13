const { Schema, model } = require("mongoose");

const verificationSchema = new Schema(
  {
    email: { type: String, required: true, index: true },
    otp: { type: String, required: true },
    purpose: { type: String, required: true, default: "signup" },
  },
  { timestamps: true }
);

// expire docs after 10 minutes
verificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 600 });

module.exports = model("Verification", verificationSchema);

const { Schema, model } = require("mongoose");

const contactSchema = new Schema(
  {
    subject: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    email: { type: String, trim: true }, // Optional - from authenticated user or manual entry
    name: { type: String, trim: true }, // Optional - from authenticated user or manual entry
    userId: { type: Schema.Types.ObjectId, ref: "User" }, // Optional - if user is logged in
    status: {
      type: String,
      enum: ["new", "read", "replied", "closed"],
      default: "new",
    },
    priority: {
      type: String,
      enum: ["low", "medium", "high"],
      default: "medium",
    },
    adminNotes: { type: String }, // Internal notes for admin
    replyMessage: { type: String }, // Admin reply message
    repliedAt: { type: Date },
    repliedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

module.exports = model("Contact", contactSchema);

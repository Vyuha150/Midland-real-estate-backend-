const { Schema, model } = require("mongoose");

const propertyAnalyticsSchema = new Schema(
  {
    propertyId: {
      type: Schema.Types.ObjectId,
      ref: "Property",
      required: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: false, // Allow anonymous views
    },
    // For anonymous users or additional tracking
    sessionId: { type: String },
    ipAddress: { type: String },
    userAgent: { type: String },

    // View details
    viewType: {
      type: String,
      enum: ["view", "like", "inquiry", "share"],
      default: "view",
    },

    // Additional data for context
    referrer: { type: String }, // Where they came from
    duration: { type: Number }, // How long they viewed (in seconds)

    // Geo information (optional)
    country: { type: String },
    city: { type: String },
  },
  {
    timestamps: true,
    // Create compound index for better query performance
    index: [
      { propertyId: 1, createdAt: -1 },
      { userId: 1, createdAt: -1 },
      { viewType: 1, createdAt: -1 },
    ],
  }
);

// Add virtual for property reference
propertyAnalyticsSchema.virtual("property", {
  ref: "Property",
  localField: "propertyId",
  foreignField: "_id",
  justOne: true,
});

// Add virtual for user reference
propertyAnalyticsSchema.virtual("user", {
  ref: "User",
  localField: "userId",
  foreignField: "_id",
  justOne: true,
});

// Ensure virtual fields are serialized
propertyAnalyticsSchema.set("toJSON", { virtuals: true });
propertyAnalyticsSchema.set("toObject", { virtuals: true });

module.exports = model("PropertyAnalytics", propertyAnalyticsSchema);

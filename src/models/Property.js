const { Schema, model } = require("mongoose");

const propertySchema = new Schema(
  {
    // Basic Information
    propertyName: { type: String, required: true },
    purpose: { type: String, enum: ["sale", "rent", "lease"], required: true },
    price: { type: Number, required: true },
    propertyType: {
      type: String,
      enum: ["flats", "house", "villa", "plot", "office", "shop", "warehouse"],
      required: true,
    },
    propertyCategory: {
      type: String,
      enum: ["residential", "commercial", "industrial", "agricultural"],
      required: true,
    },
    location: { type: String, required: true },

    // Property Details
    bedrooms: { type: String },
    bathrooms: { type: String },
    area: { type: String },
    areaUnit: { type: String, default: "sq_yard" },
    dimensionsLength: { type: String },
    dimensionsWidth: { type: String },
    dimensionsUnit: { type: String, default: "feet" },
    carpetArea: { type: String },
    carpetAreaUnit: { type: String, default: "sq_ft" },
    builtUpArea: { type: String },
    builtUpAreaUnit: { type: String, default: "sq_ft" },
    furnished: {
      type: String,
      enum: ["furnished", "semi-furnished", "unfurnished"],
      default: "unfurnished",
    },
    flooring: { type: String, default: "tiles" },
    boundaryWall: { type: String },
    locationMapUrl: { type: String },
    plotArea: { type: String },
    plotAreaUnit: { type: String, default: "sq_yard" },
    plotLength: { type: String },
    plotWidth: { type: String },
    plotFacing: { type: String, default: "north" },
    plotBoundaryWall: { type: String },
    bhk: { type: String },
    facing: { type: String },

    // Amenities
    amenities: [{ type: String }],

    // Media
    images: [{ type: String }], // URLs or paths to images
    virtualTour: { type: String },

    // Additional Information
    description: { type: String },
    ownerName: { type: String, required: true },
    ownerPhone: { type: String, required: true },
    ownerEmail: { type: String, required: true },
    availableFrom: { type: Date },

    // Meta information
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "sold", "rented"],
      default: "pending",
    },
    featured: { type: Boolean, default: false },
    views: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = model("Property", propertySchema);

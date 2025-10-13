const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const Property = require("../models/Property");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

// Create uploads directory if it doesn't exist
const uploadsDir = path.join(__dirname, "../../uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure multer for image uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(
      null,
      file.fieldname + "-" + uniqueSuffix + path.extname(file.originalname)
    );
  },
});

const fileFilter = (req, file, cb) => {
  // Accept only image files
  if (file.mimetype.startsWith("image/")) {
    cb(null, true);
  } else {
    cb(new Error("Only image files are allowed"), false);
  }
};

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
    files: 10, // Maximum 10 files
  },
});

// POST /api/properties - Create new property (auth required)
router.post("/", requireAuth, upload.array("images", 10), async (req, res) => {
  try {
    const propertyData = req.body;

    // Add uploaded image paths
    const imagePaths = req.files
      ? req.files.map((file) => `/uploads/${file.filename}`)
      : [];

    // Parse amenities if it's a string
    if (typeof propertyData.amenities === "string") {
      try {
        propertyData.amenities = JSON.parse(propertyData.amenities);
      } catch (e) {
        propertyData.amenities = [];
      }
    }

    const property = new Property({
      ...propertyData,
      images: imagePaths,
      userId: req.userId,
      ownerEmail: propertyData.ownerEmail || req.userEmail || "",
    });

    await property.save();

    res.status(201).json({
      message: "Property created successfully",
      property: property,
    });
  } catch (err) {
    console.error("Property creation error:", err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// GET /api/properties/featured - Get featured properties (public)
router.get("/featured", async (req, res) => {
  try {
    const limit = req.query.limit || 6; // Default to 6 featured properties

    const properties = await Property.find({
      status: "approved",
      featured: true,
    })
      .populate("userId", "name email")
      .sort({ createdAt: -1 })
      .limit(Number(limit));

    res.json({
      properties,
      total: properties.length,
    });
  } catch (err) {
    console.error("Featured properties fetch error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/properties - Get all properties (public)
router.get("/", async (req, res) => {
  try {
    const {
      purpose,
      propertyType,
      location,
      minPrice,
      maxPrice,
      bedrooms,
      page = 1,
      limit = 12,
    } = req.query;

    const query = { status: "approved" }; // Only show approved properties

    if (purpose) query.purpose = purpose;
    if (propertyType) query.propertyType = propertyType;
    if (location) query.location = location;
    if (bedrooms) query.bedrooms = bedrooms;
    if (minPrice || maxPrice) {
      query.price = {};
      if (minPrice) query.price.$gte = Number(minPrice);
      if (maxPrice) query.price.$lte = Number(maxPrice);
    }

    const skip = (page - 1) * limit;
    const properties = await Property.find(query)
      .populate("userId", "name email")
      .sort({ featured: -1, createdAt: -1 })
      .skip(skip)
      .limit(Number(limit));

    const total = await Property.countDocuments(query);

    res.json({
      properties,
      pagination: {
        current: Number(page),
        pages: Math.ceil(total / limit),
        total,
      },
    });
  } catch (err) {
    console.error("Properties fetch error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/properties/my - Get user's properties (auth required)
router.get("/my", requireAuth, async (req, res) => {
  try {
    const properties = await Property.find({ userId: req.userId }).sort({
      createdAt: -1,
    });

    res.json({ properties });
  } catch (err) {
    console.error("My properties fetch error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/properties/:id - Get single property
router.get("/:id", async (req, res) => {
  try {
    const property = await Property.findById(req.params.id).populate(
      "userId",
      "name email"
    );

    if (!property) {
      return res.status(404).json({ message: "Property not found" });
    }

    // Increment views count
    await Property.findByIdAndUpdate(req.params.id, { $inc: { views: 1 } });

    res.json({ property });
  } catch (err) {
    console.error("Property fetch error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// PUT /api/properties/:id - Update property (auth required, owner only)
router.put(
  "/:id",
  requireAuth,
  upload.array("images", 10),
  async (req, res) => {
    try {
      const property = await Property.findById(req.params.id);

      if (!property) {
        return res.status(404).json({ message: "Property not found" });
      }

      // Check if user owns the property
      if (property.userId.toString() !== req.userId) {
        return res
          .status(403)
          .json({ message: "Not authorized to update this property" });
      }

      const updateData = req.body;

      // Handle new images
      if (req.files && req.files.length > 0) {
        const newImagePaths = req.files.map(
          (file) => `/uploads/${file.filename}`
        );
        updateData.images = [...(property.images || []), ...newImagePaths];
      }

      // Parse amenities if it's a string
      if (typeof updateData.amenities === "string") {
        try {
          updateData.amenities = JSON.parse(updateData.amenities);
        } catch (e) {
          // keep existing or empty array
        }
      }

      const updatedProperty = await Property.findByIdAndUpdate(
        req.params.id,
        updateData,
        { new: true }
      );

      res.json({
        message: "Property updated successfully",
        property: updatedProperty,
      });
    } catch (err) {
      console.error("Property update error:", err);
      res.status(500).json({ message: "Server error" });
    }
  }
);

// DELETE /api/properties/:id - Delete property (auth required, owner only)
router.delete("/:id", requireAuth, async (req, res) => {
  try {
    const property = await Property.findById(req.params.id);

    if (!property) {
      return res.status(404).json({ message: "Property not found" });
    }

    // Check if user owns the property or is admin
    if (property.userId.toString() !== req.userId && req.userRole !== "admin") {
      return res
        .status(403)
        .json({ message: "Not authorized to delete this property" });
    }

    // Delete image files
    if (property.images && property.images.length > 0) {
      property.images.forEach((imagePath) => {
        const fullPath = path.join(__dirname, "../..", imagePath);
        if (fs.existsSync(fullPath)) {
          fs.unlinkSync(fullPath);
        }
      });
    }

    await Property.findByIdAndDelete(req.params.id);

    res.json({ message: "Property deleted successfully" });
  } catch (err) {
    console.error("Property delete error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/properties/admin/all - Get all properties for admin (admin only)
router.get("/admin/all", requireAuth, async (req, res) => {
  try {
    // Check if user is admin
    if (req.userRole !== "admin") {
      return res
        .status(403)
        .json({ message: "Access denied. Admin privileges required." });
    }

    const {
      purpose,
      propertyType,
      location,
      status,
      minPrice,
      maxPrice,
      bedrooms,
      page = 1,
      limit = 1000,
    } = req.query;

    const query = {}; // Admin can see all properties regardless of status

    if (purpose) query.purpose = purpose;
    if (propertyType) query.propertyType = propertyType;
    if (location) query.location = location;
    if (status) query.status = status;
    if (bedrooms) query.bedrooms = bedrooms;
    if (minPrice || maxPrice) {
      query.price = {};
      if (minPrice) query.price.$gte = Number(minPrice);
      if (maxPrice) query.price.$lte = Number(maxPrice);
    }

    const skip = (page - 1) * limit;
    const properties = await Property.find(query)
      .populate("userId", "name email")
      .sort({ featured: -1, createdAt: -1 })
      .skip(skip)
      .limit(Number(limit));

    const total = await Property.countDocuments(query);

    res.json({
      properties,
      pagination: {
        current: Number(page),
        pages: Math.ceil(total / limit),
        total,
      },
    });
  } catch (err) {
    console.error("Admin properties fetch error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;

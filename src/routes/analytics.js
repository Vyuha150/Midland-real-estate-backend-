const express = require("express");
const PropertyAnalytics = require("../models/PropertyAnalytics");
const Property = require("../models/Property");
const { requireAuth, optionalAuth } = require("../middleware/auth");

const router = express.Router();

// POST /api/analytics/track - Track property view/interaction
router.post("/track", optionalAuth, async (req, res) => {
  try {
    const {
      propertyId,
      viewType = "view",
      duration = 0,
      referrer,
      sessionId,
    } = req.body;

    if (!propertyId) {
      return res.status(400).json({ message: "Property ID is required" });
    }

    // Check if property exists
    const property = await Property.findById(propertyId);
    if (!property) {
      return res.status(404).json({ message: "Property not found" });
    }

    // Get client information
    const ipAddress =
      req.ip || req.connection.remoteAddress || req.headers["x-forwarded-for"];
    const userAgent = req.headers["user-agent"];

    // Create analytics record
    const analyticsData = {
      propertyId,
      viewType,
      duration,
      referrer,
      sessionId,
      ipAddress,
      userAgent,
    };

    // Add user ID if authenticated
    if (req.userId) {
      analyticsData.userId = req.userId;
    }

    const analytics = new PropertyAnalytics(analyticsData);
    await analytics.save();

    // Update property view count if it's a view
    if (viewType === "view") {
      await Property.findByIdAndUpdate(
        propertyId,
        { $inc: { views: 1 } },
        { new: true }
      );
    }

    res.status(201).json({
      message: "Analytics tracked successfully",
      analyticsId: analytics._id,
    });
  } catch (err) {
    console.error("Analytics tracking error:", err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// GET /api/analytics/property/:propertyId - Get analytics for specific property (admin only)
router.get("/property/:propertyId", requireAuth, async (req, res) => {
  try {
    const { propertyId } = req.params;
    const { page = 1, limit = 50, viewType, startDate, endDate } = req.query;

    // TODO: Add admin role check here when user roles are implemented

    const query = { propertyId };

    if (viewType) {
      query.viewType = viewType;
    }

    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }

    const analytics = await PropertyAnalytics.find(query)
      .populate("user", "name email role")
      .populate("property", "propertyName location price")
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .exec();

    const total = await PropertyAnalytics.countDocuments(query);

    res.json({
      analytics,
      currentPage: page,
      totalPages: Math.ceil(total / limit),
      totalRecords: total,
    });
  } catch (err) {
    console.error("Get property analytics error:", err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// GET /api/analytics/summary/:propertyId - Get summary analytics for specific property
router.get("/summary/:propertyId", requireAuth, async (req, res) => {
  try {
    const { propertyId } = req.params;
    const { days = 30 } = req.query;

    // TODO: Add admin role check here when user roles are implemented

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    const pipeline = [
      {
        $match: {
          propertyId: propertyId,
          createdAt: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: "$viewType",
          count: { $sum: 1 },
          uniqueUsers: { $addToSet: "$userId" },
          uniqueIPs: { $addToSet: "$ipAddress" },
        },
      },
      {
        $project: {
          viewType: "$_id",
          count: 1,
          uniqueUsers: { $size: "$uniqueUsers" },
          uniqueIPs: { $size: "$uniqueIPs" },
        },
      },
    ];

    const summaryData = await PropertyAnalytics.aggregate(pipeline);

    // Get daily view trends
    const dailyTrends = await PropertyAnalytics.aggregate([
      {
        $match: {
          propertyId: propertyId,
          viewType: "view",
          createdAt: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: { format: "%Y-%m-%d", date: "$createdAt" },
          },
          views: { $sum: 1 },
        },
      },
      {
        $sort: { _id: 1 },
      },
    ]);

    res.json({
      summary: summaryData,
      dailyTrends,
      dateRange: {
        from: startDate,
        to: new Date(),
      },
    });
  } catch (err) {
    console.error("Get property analytics summary error:", err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// GET /api/analytics/dashboard - Get overall analytics dashboard (admin only)
router.get("/dashboard", requireAuth, async (req, res) => {
  try {
    const { days = 30 } = req.query;

    // TODO: Add admin role check here when user roles are implemented

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    // Overall statistics
    const totalViews = await PropertyAnalytics.countDocuments({
      viewType: "view",
      createdAt: { $gte: startDate },
    });

    const totalLikes = await PropertyAnalytics.countDocuments({
      viewType: "like",
      createdAt: { $gte: startDate },
    });

    const totalInquiries = await PropertyAnalytics.countDocuments({
      viewType: "inquiry",
      createdAt: { $gte: startDate },
    });

    // Top viewed properties
    const topProperties = await PropertyAnalytics.aggregate([
      {
        $match: {
          viewType: "view",
          createdAt: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: "$propertyId",
          views: { $sum: 1 },
          uniqueUsers: { $addToSet: "$userId" },
        },
      },
      {
        $lookup: {
          from: "properties",
          localField: "_id",
          foreignField: "_id",
          as: "property",
        },
      },
      {
        $unwind: "$property",
      },
      {
        $project: {
          propertyId: "$_id",
          propertyName: "$property.propertyName",
          location: "$property.location",
          price: "$property.price",
          views: 1,
          uniqueUsers: { $size: "$uniqueUsers" },
        },
      },
      {
        $sort: { views: -1 },
      },
      {
        $limit: 10,
      },
    ]);

    // Daily analytics trends
    const dailyAnalytics = await PropertyAnalytics.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
            viewType: "$viewType",
          },
          count: { $sum: 1 },
        },
      },
      {
        $group: {
          _id: "$_id.date",
          views: {
            $sum: {
              $cond: [{ $eq: ["$_id.viewType", "view"] }, "$count", 0],
            },
          },
          likes: {
            $sum: {
              $cond: [{ $eq: ["$_id.viewType", "like"] }, "$count", 0],
            },
          },
          inquiries: {
            $sum: {
              $cond: [{ $eq: ["$_id.viewType", "inquiry"] }, "$count", 0],
            },
          },
        },
      },
      {
        $sort: { _id: 1 },
      },
    ]);

    res.json({
      overview: {
        totalViews,
        totalLikes,
        totalInquiries,
        period: `${days} days`,
      },
      topProperties,
      dailyAnalytics,
      dateRange: {
        from: startDate,
        to: new Date(),
      },
    });
  } catch (err) {
    console.error("Get analytics dashboard error:", err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// GET /api/analytics/all - Get all property analytics (admin only)
router.get("/all", requireAuth, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 50,
      viewType,
      startDate,
      endDate,
      days = 30,
    } = req.query;

    // TODO: Add admin role check here when user roles are implemented

    const query = {};

    // Date filtering - either use startDate/endDate or days parameter
    if (startDate || endDate || days) {
      query.createdAt = {};

      if (startDate && endDate) {
        query.createdAt.$gte = new Date(startDate);
        query.createdAt.$lte = new Date(endDate);
      } else if (days) {
        const daysAgo = new Date();
        daysAgo.setDate(daysAgo.getDate() - parseInt(days));
        query.createdAt.$gte = daysAgo;
      }
    }

    if (viewType && viewType !== "all") {
      query.viewType = viewType;
    }

    const analytics = await PropertyAnalytics.find(query)
      .populate("user", "name email role")
      .populate("property", "propertyName location price propertyType")
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .exec();

    const total = await PropertyAnalytics.countDocuments(query);

    res.json({
      analytics,
      currentPage: page,
      totalPages: Math.ceil(total / limit),
      totalRecords: total,
    });
  } catch (err) {
    console.error("Get all analytics error:", err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

module.exports = router;

const express = require("express");
const Contact = require("../models/Contact");
const User = require("../models/User");
const { requireAuth } = require("../middleware/auth");
const { requireAdmin } = require("../middleware/admin");

const router = express.Router();

// POST /api/contact - Submit feedback/contact form
router.post("/", async (req, res) => {
  try {
    const { subject, message, email, name } = req.body;

    if (!subject || !message) {
      return res
        .status(400)
        .json({ message: "Subject and message are required" });
    }

    // Create contact data with provided email/name from form
    let contactData = {
      subject: subject.trim(),
      message: message.trim(),
      email: email && email.trim() ? email.trim() : undefined,
      name: name && name.trim() ? name.trim() : undefined,
    };

    // Check if user is authenticated (optional) - set userId if authenticated
    const token = req.cookies.token;
    let tokenVerificationFailed = false;
    if (token) {
      try {
        const jwt = require("jsonwebtoken");
        const JWT_SECRET = process.env.JWT_SECRET || "devsecret";
        const decoded = jwt.verify(token, JWT_SECRET);
        const user = await User.findById(decoded.id);
        if (user) {
          contactData.userId = user._id;
          // Note: We keep the provided email/name from form, don't override with user data
        }
      } catch (e) {
        // If token is invalid, set flag to provide better error message
        tokenVerificationFailed = true;
        console.log("Token verification failed in contact route:", e.message);
      }
    }

    // Validation: For anonymous users, require email
    if (!contactData.userId && !contactData.email) {
      if (tokenVerificationFailed) {
        return res.status(401).json({
          message:
            "Your session has expired. Please sign out and sign back in to continue.",
        });
      }
      return res.status(400).json({
        message: "Email is required for anonymous submissions",
      });
    }

    const contact = new Contact(contactData);
    await contact.save();

    res.status(201).json({
      message: "Feedback submitted successfully",
      id: contact._id,
    });
  } catch (err) {
    console.error("Contact submission error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/contact - Get all contact messages (admin only)
router.get("/", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { status, priority, page = 1, limit = 20 } = req.query;

    const query = {};
    if (status) query.status = status;
    if (priority) query.priority = priority;

    const skip = (page - 1) * limit;
    const contacts = await Contact.find(query)
      .populate("userId", "name email")
      .populate("repliedBy", "name email")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit));

    const total = await Contact.countDocuments(query);

    res.json({
      contacts,
      pagination: {
        current: Number(page),
        pages: Math.ceil(total / limit),
        total,
      },
    });
  } catch (err) {
    console.error("Contacts fetch error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/contact/:id - Get single contact message (admin only)
router.get("/:id", requireAuth, requireAdmin, async (req, res) => {
  try {
    const contact = await Contact.findById(req.params.id)
      .populate("userId", "name email")
      .populate("repliedBy", "name email");

    if (!contact) {
      return res.status(404).json({ message: "Contact message not found" });
    }

    // Mark as read if it's new
    if (contact.status === "new") {
      contact.status = "read";
      await contact.save();
    }

    res.json({ contact });
  } catch (err) {
    console.error("Contact fetch error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// PUT /api/contact/:id - Update contact message (admin only)
router.put("/:id", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { status, priority, adminNotes } = req.body;

    const updateData = {};
    if (status) updateData.status = status;
    if (priority) updateData.priority = priority;
    if (adminNotes !== undefined) updateData.adminNotes = adminNotes;

    if (status === "replied") {
      updateData.repliedAt = new Date();
      updateData.repliedBy = req.userId;
    }

    const contact = await Contact.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
    })
      .populate("userId", "name email")
      .populate("repliedBy", "name email");

    if (!contact) {
      return res.status(404).json({ message: "Contact message not found" });
    }

    res.json({
      message: "Contact message updated successfully",
      contact,
    });
  } catch (err) {
    console.error("Contact update error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// DELETE /api/contact/:id - Delete contact message (admin only)
router.delete("/:id", requireAuth, requireAdmin, async (req, res) => {
  try {
    const contact = await Contact.findByIdAndDelete(req.params.id);

    if (!contact) {
      return res.status(404).json({ message: "Contact message not found" });
    }

    res.json({ message: "Contact message deleted successfully" });
  } catch (err) {
    console.error("Contact delete error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/contact/stats/summary - Get contact statistics (admin only)
router.get("/stats/summary", requireAuth, requireAdmin, async (req, res) => {
  try {
    const stats = await Contact.aggregate([
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
        },
      },
    ]);

    const priorityStats = await Contact.aggregate([
      {
        $group: {
          _id: "$priority",
          count: { $sum: 1 },
        },
      },
    ]);

    const total = await Contact.countDocuments();
    const thisMonth = await Contact.countDocuments({
      createdAt: {
        $gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
      },
    });

    res.json({
      total,
      thisMonth,
      byStatus: stats,
      byPriority: priorityStats,
    });
  } catch (err) {
    console.error("Contact stats error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;

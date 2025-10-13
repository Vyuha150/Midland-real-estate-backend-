const jwt = require("jsonwebtoken");

const JWT_SECRET = process.env.JWT_SECRET || "devsecret";

function requireAuth(req, res, next) {
  const token =
    (req.cookies && req.cookies.token) ||
    (req.header &&
      req.header("Authorization") &&
      req.header("Authorization").replace("Bearer ", ""));
  if (!token) return res.status(401).json({ message: "Unauthorized" });

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.userId = payload.id;
    req.userRole = payload.role; // set role from token when available
    next();
  } catch (err) {
    return res.status(401).json({ message: "Unauthorized" });
  }
}

function optionalAuth(req, res, next) {
  const token =
    (req.cookies && req.cookies.token) ||
    (req.header &&
      req.header("Authorization") &&
      req.header("Authorization").replace("Bearer ", ""));

  if (token) {
    try {
      const payload = jwt.verify(token, JWT_SECRET);
      req.userId = payload.id;
      req.userRole = payload.role;
      req.userEmail = payload.email;
    } catch (err) {
      // Token is invalid, but continue without authentication
      console.log("Invalid token in optionalAuth:", err.message);
    }
  }

  next();
}

module.exports = { requireAuth, optionalAuth };

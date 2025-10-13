function requireAdmin(req, res, next) {
  // token verification should already have set req.userId and req.userRole
  const role =
    req.userRole || (req.user && req.user.role) || (req.userId && req.userRole);
  if (role !== "admin")
    return res.status(403).json({ message: "Forbidden - admin only" });
  next();
}

module.exports = { requireAdmin };

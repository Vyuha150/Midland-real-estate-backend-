const express = require("express");
const dotenv = require("dotenv");
const cookieParser = require("cookie-parser");
const cors = require("cors");
const path = require("path");
const { connectDB } = require("./config/db");
const authRoutes = require("./routes/auth");
const usersRoutes = require("./routes/users");
const propertiesRoutes = require("./routes/properties");
const contactRoutes = require("./routes/contact");
const analyticsRoutes = require("./routes/analytics");

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;

app.use(express.json());
app.use(cookieParser());

app.use(
  cors({
    origin: [
      "http://localhost:3000",
      "http://localhost:5173", 
      "http://localhost:8080",
      "https://midlandrealestateservices.com",
      "https://www.midlandrealestateservices.com",
      process.env.CLIENT_ORIGIN
    ].filter(Boolean),
    credentials: true,
  })
);

// Serve static files (uploaded images)
app.use("/uploads", express.static(path.join(__dirname, "../uploads")));

app.use("/api/auth", authRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/properties", propertiesRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/analytics", analyticsRoutes);

app.get("/", (req, res) => res.send("Midland backend running"));

connectDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server listening on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Failed to connect to DB", err);
    process.exit(1);
  });

module.exports = app;

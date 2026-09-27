const User = require("../models/User");
const jwt = require("jsonwebtoken");

// Generate JWT token
const generateToken = (id) => {
  const secret = process.env.JWT_SECRET || "rupeepulse_default_jwt_secret_key_12345";
  return jwt.sign({ id }, secret, { expiresIn: "30d" });
};

// @route   POST /api/auth/register
// @desc    Register a new user
// @access  Public
const register = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: "All fields are required" });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters long" });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      return res.status(400).json({ message: "Please provide a valid email address" });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: "Email already registered" });
    }

    const user = await User.create({ name, email, password });

    res.status(201).json({
      _id: user._id,
      name: user.name,
      email: user.email,
      budgets: user.budgets,
      token: generateToken(user._id),
    });
  } catch (error) {
    console.error("Register Error:", error);
    res.status(500).json({ message: error.message || "Server error during registration" });
  }
};

// @route   POST /api/auth/login
// @desc    Login existing user
// @access  Public
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password required" });
    }

    const user = await User.findOne({ email });
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    res.json({
      _id: user._id,
      name: user.name,
      email: user.email,
      budgets: user.budgets,
      token: generateToken(user._id),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error during login" });
  }
};

// @route   GET /api/auth/me
// @desc    Get current logged in user profile
// @access  Private
const getMe = async (req, res) => {
  res.json({
    _id: req.user._id,
    name: req.user.name,
    email: req.user.email,
    budgets: req.user.budgets,
  });
};

// @route   PUT /api/auth/budgets
// @desc    Update user monthly budget limits
// @access  Private
const updateBudgets = async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { budgets: req.body },
      { new: true, runValidators: true }
    ).select("-password");

    res.json({ budgets: user.budgets });
  } catch (error) {
    res.status(500).json({ message: "Failed to update budgets" });
  }
};

// @route   PUT /api/auth/profile

// @desc    Update user profile details (name, email)
// @access  Private
const updateProfile = async (req, res) => {
  try {
    const { name, email } = req.body;
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (name) user.name = name.trim();
    if (email && email.toLowerCase() !== user.email) {
      const existing = await User.findOne({ email: email.toLowerCase() });
      if (existing) {
        return res.status(400).json({ message: "Email is already taken by another account" });
      }
      user.email = email.toLowerCase().trim();
    }

    await user.save();

    res.json({
      _id: user._id,
      name: user.name,
      email: user.email,
      budgets: user.budgets,
    });
  } catch (error) {
    console.error("updateProfile error:", error);
    res.status(500).json({ message: "Failed to update profile" });
  }
};

module.exports = { register, login, getMe, updateBudgets, updateProfile };


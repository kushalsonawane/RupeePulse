const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: 6,
    },
    budgets: {
      food: { type: Number, default: 5000 },
      travel: { type: Number, default: 3000 },
      bills: { type: Number, default: 5000 },
      shopping: { type: Number, default: 3000 },
      entertainment: { type: Number, default: 2000 },
      others: { type: Number, default: 2000 },
    },
  },
  { timestamps: true }
);

// Hash password before saving (Proper Mongoose async hook without next callback)
userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  this.password = await bcrypt.hash(this.password, 10);
});

// Compare password
userSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model("User", userSchema);

const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    mobile: {
      type: String,
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
    },
    googleId: {
      type: String,
      trim: true,
    },
    authProvider: {
      type: String,
      enum: ['pin', 'google', 'both'],
      default: 'pin',
    },
    pinHash: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

userSchema.index(
  { mobile: 1 },
  { unique: true, partialFilterExpression: { mobile: { $type: 'string' } } }
);
userSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { email: { $type: 'string' } } }
);
userSchema.index(
  { googleId: 1 },
  { unique: true, partialFilterExpression: { googleId: { $type: 'string' } } }
);

function serializeUser(userDoc) {
  return {
    id: String(userDoc._id),
    name: userDoc.name,
    mobile: userDoc.mobile || null,
    email: userDoc.email || null,
    authProvider: userDoc.authProvider || 'pin',
    createdAt: userDoc.createdAt,
  };
}

const User = mongoose.model('User', userSchema);

module.exports = { User, serializeUser };

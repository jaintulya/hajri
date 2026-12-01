const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 80,
    },
    mobile: {
      type: String,
      trim: true,
      match: /^\d{10}$/,
      default: undefined,
    },
    pinHash: {
      type: String,
      default: undefined,
    },
    googleId: {
      type: String,
      trim: true,
      default: undefined,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: undefined,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    versionKey: false,
  }
);

userSchema.index(
  { mobile: 1 },
  { unique: true, partialFilterExpression: { mobile: { $type: 'string' } } }
);
userSchema.index(
  { googleId: 1 },
  { unique: true, partialFilterExpression: { googleId: { $type: 'string' } } }
);
userSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { email: { $type: 'string' } } }
);

userSchema.path('name').validate(function validateAuthMethod() {
  const hasPinAuth = Boolean(this.mobile && this.pinHash);
  const hasGoogleAuth = Boolean(this.googleId && this.email);
  return hasPinAuth || hasGoogleAuth;
}, 'Either mobile with PIN or Google account is required.');

module.exports = mongoose.models.User || mongoose.model('User', userSchema);

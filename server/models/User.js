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
    username: {
      type: String,
      trim: true,
      maxlength: 50,
      default: undefined,
      set(val) {
        if (typeof val === 'string' && val.trim()) {
          const clean = val.trim();
          this.usernameLower = clean.toLowerCase();
          return clean;
        }
        this.usernameLower = undefined;
        return undefined;
      },
      validate: {
        validator(val) {
          if (val === undefined || val === null) return true;
          return (
            !/\s/.test(val) &&
            /[A-Z]/.test(val) &&
            /\d/.test(val) &&
            /[^A-Za-z0-9\s]/.test(val)
          );
        },
        message: 'Username must contain 1 capital letter, 1 number, and 1 special character.',
      },
    },
    usernameLower: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 50,
      default: undefined,
    },
    pinHash: {
      type: String,
      select: false,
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

userSchema.pre('validate', function syncUsernameLower(next) {
  if (typeof this.username === 'string' && this.username.trim()) {
    this.username = this.username.trim();
    this.usernameLower = this.username.toLowerCase();
  } else {
    this.username = undefined;
    this.usernameLower = undefined;
  }
  next();
});

userSchema.index(
  { usernameLower: 1 },
  { unique: true, partialFilterExpression: { usernameLower: { $type: 'string' } } }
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
  const hasUsernameAuth = Boolean(this.username && this.pinHash);
  const hasGoogleAuth = Boolean(this.googleId && this.email);
  return hasUsernameAuth || hasGoogleAuth;
}, 'Either username with PIN or Google account is required.');

module.exports = mongoose.models.User || mongoose.model('User', userSchema);

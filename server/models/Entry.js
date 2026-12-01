const mongoose = require('mongoose');
const { isValidYMD } = require('../lib/dates');
const { ENTRY_TYPES } = require('../lib/salary');

const entrySchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    workerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Worker',
      required: true,
    },
    type: {
      type: String,
      required: true,
      enum: ENTRY_TYPES,
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: (v) => Number.isInteger(v) && v > 0,
        message: 'Amount must be a whole rupee amount above 0.',
      },
    },
    date: {
      type: String,
      required: true,
      validate: {
        validator: (v) => isValidYMD(v),
        message: 'Entry date must be a valid YYYY-MM-DD string.',
      },
    },
    note: {
      type: String,
      default: '',
      trim: true,
      maxlength: 200,
    },
    carriedFrom: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Settlement',
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

entrySchema.index({ ownerId: 1, workerId: 1, date: 1 });
entrySchema.index({ carriedFrom: 1 });

module.exports = mongoose.models.Entry || mongoose.model('Entry', entrySchema);

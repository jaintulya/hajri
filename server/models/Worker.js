const mongoose = require('mongoose');
const { isValidYMD } = require('../lib/dates');

const ymdValidator = {
  validator: (v) => isValidYMD(v),
  message: 'Date must be a valid YYYY-MM-DD string.',
};

const optionalYmdValidator = {
  validator: (v) => v === null || v === undefined || isValidYMD(v),
  message: 'Date must be a valid YYYY-MM-DD string or null.',
};

const workerSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    mobile: {
      type: String,
      default: null,
      validate: {
        validator: (v) => v === null || v === undefined || /^\d{10}$/.test(v),
        message: 'Mobile number must be 10 digits or empty.',
      },
    },
    category: {
      type: String,
      required: true,
      enum: ['house', 'business', 'other'],
    },
    customCategory: {
      type: String,
      trim: true,
      maxlength: 40,
      default: '',
    },
    role: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
    },
    monthlySalary: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: (v) => Number.isInteger(v) && v > 0,
        message: 'Monthly salary must be a whole rupee amount above 0.',
      },
    },
    cycleStartDay: {
      type: Number,
      required: true,
      min: 1,
      max: 31,
      validate: {
        validator: (v) => Number.isInteger(v) && v >= 1 && v <= 31,
        message: 'Cycle start day must be between 1 and 31.',
      },
    },
    startDate: {
      type: String,
      required: true,
      validate: ymdValidator,
    },
    weeklyOff: {
      type: Number,
      default: null,
      validate: {
        validator: (v) => v === null || v === undefined || (Number.isInteger(v) && v >= 0 && v <= 6),
        message: 'Weekly off must be 0 to 6 or null.',
      },
    },
    weeklyOffDays: {
      type: [Number],
      default: undefined,
      validate: {
        validator: (arr) =>
          arr === undefined ||
          (Array.isArray(arr) &&
            arr.every((v) => Number.isInteger(v) && v >= 0 && v <= 6)),
        message: 'Weekly off days must contain integers from 0 to 6.',
      },
    },
    leftDate: {
      type: String,
      default: null,
      validate: optionalYmdValidator,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

workerSchema.index({ ownerId: 1, name: 1 });

module.exports = mongoose.models.Worker || mongoose.model('Worker', workerSchema);

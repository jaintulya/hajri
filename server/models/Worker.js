const mongoose = require('mongoose');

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
      trim: true,
    },
    category: {
      type: String,
      required: true,
      enum: ['house', 'business'],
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
    },
    cycleStartDay: {
      type: Number,
      required: true,
      min: 1,
      max: 31,
    },
    startDate: {
      type: String,
      required: true,
    },
    weeklyOff: {
      type: Number,
      default: null,
      min: 0,
      max: 6,
    },
    leftDate: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

workerSchema.index({ ownerId: 1, leftDate: 1, name: 1 });

const Worker = mongoose.model('Worker', workerSchema);

module.exports = { Worker };

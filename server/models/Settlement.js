const mongoose = require('mongoose');

const settlementSchema = new mongoose.Schema(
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
    cycleStart: {
      type: String,
      required: true,
    },
    cycleEnd: {
      type: String,
      required: true,
    },
    breakdown: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    payable: {
      type: Number,
      required: true,
      min: 0,
    },
    paidOn: {
      type: String,
      required: true,
    },
    method: {
      type: String,
      required: true,
      enum: ['cash', 'upi', 'bank'],
    },
  },
  {
    timestamps: true,
  }
);

settlementSchema.index({ workerId: 1, cycleStart: 1 }, { unique: true });

const Settlement = mongoose.model('Settlement', settlementSchema);

module.exports = { Settlement };

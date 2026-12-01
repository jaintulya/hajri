const mongoose = require('mongoose');
const { isValidYMD } = require('../lib/dates');
const { PAYMENT_METHODS } = require('../lib/salary');

const ymdValidator = {
  validator: (v) => isValidYMD(v),
  message: 'Date must be a valid YYYY-MM-DD string.',
};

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
      validate: ymdValidator,
    },
    cycleEnd: {
      type: String,
      required: true,
      validate: ymdValidator,
    },
    breakdown: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    payable: {
      type: Number,
      required: true,
    },
    paidOn: {
      type: String,
      required: true,
      validate: ymdValidator,
    },
    method: {
      type: String,
      required: true,
      enum: PAYMENT_METHODS,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

settlementSchema.index({ workerId: 1, cycleStart: 1 }, { unique: true });
settlementSchema.index({ ownerId: 1, workerId: 1, cycleStart: -1 });

module.exports = mongoose.models.Settlement || mongoose.model('Settlement', settlementSchema);

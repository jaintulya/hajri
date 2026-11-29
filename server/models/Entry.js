const mongoose = require('mongoose');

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
      enum: ['advance', 'extra'],
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
    },
    date: {
      type: String,
      required: true,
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
  }
);

entrySchema.index({ ownerId: 1, workerId: 1, date: 1 });

function serializeEntry(doc) {
  return {
    id: String(doc._id),
    workerId: String(doc.workerId),
    type: doc.type,
    amount: doc.amount,
    date: doc.date,
    note: doc.note || '',
    carriedFrom: doc.carriedFrom ? String(doc.carriedFrom) : null,
    createdAt: doc.createdAt,
  };
}

const Entry = mongoose.model('Entry', entrySchema);

module.exports = { Entry, serializeEntry };

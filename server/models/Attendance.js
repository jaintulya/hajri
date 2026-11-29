const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema(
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
    date: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      required: true,
      enum: ['present', 'half', 'absent', 'paid_leave', 'holiday'],
    },
  },
  {
    timestamps: true,
  }
);

attendanceSchema.index({ workerId: 1, date: 1 }, { unique: true });
attendanceSchema.index({ ownerId: 1, date: 1 });

const Attendance = mongoose.model('Attendance', attendanceSchema);

module.exports = { Attendance };

const mongoose = require('mongoose');
const { isValidYMD } = require('../lib/dates');
const { ATTENDANCE_STATUSES } = require('../lib/salary');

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
      validate: {
        validator: (v) => isValidYMD(v),
        message: 'Attendance date must be a valid YYYY-MM-DD string.',
      },
    },
    status: {
      type: String,
      required: true,
      enum: ATTENDANCE_STATUSES,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

attendanceSchema.index({ workerId: 1, date: 1 }, { unique: true });
attendanceSchema.index({ ownerId: 1, date: 1 });

module.exports = mongoose.models.Attendance || mongoose.model('Attendance', attendanceSchema);

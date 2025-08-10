import mongoose, { Document, Schema } from "mongoose";

export interface IDriverAvailability extends Document {
  driverId: mongoose.Types.ObjectId;
  start: Date; // ISO start time
  end: Date; // ISO end time
  note?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DriverAvailabilitySchema = new Schema<IDriverAvailability>(
  {
    driverId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    start: { type: Date, required: true },
    end: { type: Date, required: true },
    note: { type: String },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

DriverAvailabilitySchema.index({ driverId: 1, start: 1, end: 1 });

const DriverAvailability = mongoose.model<IDriverAvailability>(
  "DriverAvailability",
  DriverAvailabilitySchema
);

export default DriverAvailability;

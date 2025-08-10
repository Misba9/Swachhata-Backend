import mongoose, { Document, Schema } from "mongoose";

export interface IDriverLocation extends Document {
  driverId: mongoose.Types.ObjectId;
  location: {
    lat: number;
    lng: number;
  };
  isOnline: boolean;
  isOnTrip: boolean;
  currentRequestId?: mongoose.Types.ObjectId;
  lastUpdated: Date;
  createdAt: Date;
}

const DriverLocationSchema = new Schema<IDriverLocation>(
  {
    driverId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    location: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
    },
    isOnline: { type: Boolean, default: false },
    isOnTrip: { type: Boolean, default: false },
    currentRequestId: { type: Schema.Types.ObjectId, ref: "CollectionRequest" },
    lastUpdated: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Index for efficient location queries
DriverLocationSchema.index({ location: "2dsphere" });
DriverLocationSchema.index({ isOnline: 1, isOnTrip: 1 });

const DriverLocation = mongoose.model<IDriverLocation>(
  "DriverLocation",
  DriverLocationSchema
);

export default DriverLocation;

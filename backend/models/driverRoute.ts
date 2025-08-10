import mongoose, { Document, Schema } from "mongoose";

export interface IRouteStop extends Document {
  location: {
    lat: number;
    lng: number;
  };
  address: string;
  estimatedTime: string;
  areaName: string;
  isCompleted: boolean;
  completedAt?: Date;
}

export interface IDriverRoute extends Document {
  driverId: mongoose.Types.ObjectId;
  date: Date;
  stops: IRouteStop[];
  isActive: boolean;
  startTime?: Date;
  endTime?: Date;
  totalDistance: number;
  estimatedDuration: number; // in minutes
  createdAt: Date;
  updatedAt: Date;
}

const RouteStopSchema = new Schema<IRouteStop>({
  location: {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
  },
  address: { type: String, required: true },
  estimatedTime: { type: String, required: true },
  areaName: { type: String, required: true },
  isCompleted: { type: Boolean, default: false },
  completedAt: { type: Date },
});

const DriverRouteSchema = new Schema<IDriverRoute>(
  {
    driverId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    date: { type: Date, required: true },
    stops: [RouteStopSchema],
    isActive: { type: Boolean, default: true },
    startTime: { type: Date },
    endTime: { type: Date },
    totalDistance: { type: Number, default: 0 },
    estimatedDuration: { type: Number, default: 0 },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Index for efficient queries
DriverRouteSchema.index({ driverId: 1, date: 1 });
DriverRouteSchema.index({ "stops.location": "2dsphere" });

const DriverRoute = mongoose.model<IDriverRoute>(
  "DriverRoute",
  DriverRouteSchema
);

export default DriverRoute;

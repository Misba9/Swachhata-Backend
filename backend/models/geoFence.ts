import mongoose, { Document, Schema } from "mongoose";

export interface IGeoFence extends Document {
  name: string;
  area: {
    type: "Polygon";
    coordinates: number[][][];
  };
  center: {
    lat: number;
    lng: number;
  };
  radius: number; // in meters
  description: string;
  isActive: boolean;
  notificationMessage: string;
  createdAt: Date;
  updatedAt: Date;
}

const GeoFenceSchema = new Schema<IGeoFence>(
  {
    name: { type: String, required: true },
    area: {
      type: {
        type: String,
        enum: ["Polygon"],
        required: true,
      },
      coordinates: { type: [[[Number]]], required: true },
    },
    center: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
    },
    radius: { type: Number, required: true },
    description: { type: String },
    isActive: { type: Boolean, default: true },
    notificationMessage: { type: String, required: true },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Index for efficient geo-spatial queries
GeoFenceSchema.index({ area: "2dsphere" });
GeoFenceSchema.index({ center: "2dsphere" });

const GeoFence = mongoose.model<IGeoFence>("GeoFence", GeoFenceSchema);

export default GeoFence;

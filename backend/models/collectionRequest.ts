import mongoose, { Document, Schema } from "mongoose";

export interface ICollectionRequest extends Document {
  userId: mongoose.Types.ObjectId;
  requestType: "collection" | "complaint" | "cd-waste";
  contactName: string;
  contactPhone: string;
  wasteType?: string;
  debrisType?: string;
  address: string;
  // Geographic metadata for aggregations
  city?: string | null;
  district?: string | null;
  state?: string | null;
  pickupCoords: {
    lat: number;
    lng: number;
  };
  pickupDate: string;
  pickupTime: string;
  quantity?: string;
  volume?: string;
  weight?: number;
  instructions?: string;
  accessNotes?: string;
  hazardous?: boolean;
  loadingHelp?: boolean;
  photos?: string[];
  status:
    | "pending"
    | "queued"
    | "assigned"
    | "in-progress"
    | "completed"
    | "cancelled";
  priority: "low" | "normal" | "high" | "emergency";
  queuePosition?: number;
  estimatedWaitTime?: number; // in minutes
  assignedDriver?: mongoose.Types.ObjectId;
  driverLocation?: {
    lat: number;
    lng: number;
    timestamp: Date;
  };
  estimatedArrival?: Date;
  actualArrival?: Date;
  actualCompletion?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const CollectionRequestSchema = new Schema<ICollectionRequest>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    requestType: {
      type: String,
      enum: ["collection", "complaint", "cd-waste"],
      required: true,
    },
    contactName: { type: String, required: true },
    contactPhone: { type: String, required: true },
    wasteType: { type: String },
    debrisType: { type: String },
    address: { type: String, required: true },
    city: { type: String, required: false, index: true },
    district: { type: String, required: false, index: true },
    state: { type: String, required: false, index: true },
    pickupCoords: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
    },
    pickupDate: { type: String, required: true },
    pickupTime: { type: String, required: true },
    quantity: { type: String },
    volume: { type: String },
    weight: { type: Number },
    instructions: { type: String },
    accessNotes: { type: String },
    hazardous: { type: Boolean, default: false },
    loadingHelp: { type: Boolean, default: false },
    photos: [{ type: String }],
    status: {
      type: String,
      enum: [
        "pending",
        "queued",
        "assigned",
        "in-progress",
        "completed",
        "cancelled",
      ],
      default: "pending",
    },
    priority: {
      type: String,
      enum: ["low", "normal", "high", "emergency"],
      default: "normal",
    },
    queuePosition: { type: Number },
    estimatedWaitTime: { type: Number }, // in minutes
    assignedDriver: { type: Schema.Types.ObjectId, ref: "User" },
    driverLocation: {
      lat: { type: Number },
      lng: { type: Number },
      timestamp: { type: Date },
    },
    estimatedArrival: { type: Date },
    actualArrival: { type: Date },
    actualCompletion: { type: Date },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Useful indexes for area aggregations
CollectionRequestSchema.index({ state: 1, city: 1 });
CollectionRequestSchema.index({ state: 1, district: 1 });
CollectionRequestSchema.index({ createdAt: -1 });

const CollectionRequest = mongoose.model<ICollectionRequest>(
  "CollectionRequest",
  CollectionRequestSchema
);

export default CollectionRequest;

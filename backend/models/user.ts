import mongoose, { Document, Schema, Model } from "mongoose";
import bcrypt from "bcrypt";

// Interface for the User document
export interface IUser extends Document {
  name: string;
  email: string;
  password: string;
  phoneNumber: string;
  isDriver: boolean;
  age?: number;
  dlNumber?: string;
  accountNumber?: string;
  licenseNumber?: string;
  tokenUid: string;
  comparePassword(candidatePassword: string): Promise<boolean>;
}

// Interface for User methods
interface IUserMethods {
  comparePassword(candidatePassword: string): Promise<boolean>;
}

// Interface for User model
interface UserModel extends Model<IUser, {}, IUserMethods> {}

const UserSchema = new Schema<IUser, UserModel, IUserMethods>(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    phoneNumber: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    isDriver: { type: Boolean, default: false },
    age: { type: Number, required: false },
    dlNumber: { type: String, unique: true, sparse: true },
    accountNumber: { type: String, unique: true, sparse: true },
    licenseNumber: { type: String, unique: true, sparse: true },
    tokenUid: { type: String, default: "", required: true },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Hash password before saving
UserSchema.pre("save", async function (next) {
  // Type guard to ensure we're working with a user document
  if (!this.isModified("password")) return next();

  try {
    this.password = await bcrypt.hash(this.password, 12);
    next();
  } catch (error) {
    next(error as Error);
  }
});

// Compare password method
UserSchema.methods.comparePassword = async function (
  candidatePassword: string
): Promise<boolean> {
  return await bcrypt.compare(candidatePassword, this.password);
};

const User = mongoose.model<IUser, UserModel>("User", UserSchema);

export default User;

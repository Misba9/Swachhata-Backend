import jwt from "jsonwebtoken";

export default function generateToken(data: Record<string, any>) {
  return jwt.sign(data, process.env.JWT_SECRET as string, {
    expiresIn: "30d",
  });
}

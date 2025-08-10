import type { NextFunction, Request, Response } from "express";
import User from "../models/user";
import jwt from "jsonwebtoken";
import Admin from "../models/admin";

export default async function verifyToken(
  req: Request,
  res: Response,
  next: NextFunction
) {
  if (
    ["/api/sign-in/login", "/api/sign-in/register"].includes(req.originalUrl)
  ) {
    next();
    return;
  }

  try {
    const token = req.header("Authorization")?.replace("Bearer ", "");

    if (!token) {
      res
        .status(401)
        .json({ message: "No token, authorization denied", logout: true });
      return;
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as Record<
      string,
      string
    >;

    if (req.originalUrl.startsWith("/api/admin")) {
      const admin = (await Admin.findById(decoded.id)) as Record<
        string,
        any
      > | null;

      if (!admin) {
        res.status(401).json({ message: "Token is not valid", logout: true });
        return;
      }

      if (req.originalUrl.includes("/api/admin/verify")) {
        res.status(200).json({
          success: true,
          message: "Token is valid",
          user: {
            username: admin.username,
            admin: true,
          },
        });
        return;
      }

      if (admin.tokenUid !== decoded.uid) {
        res.status(401).json({ message: "Unauthorised Access", logout: true });
        return;
      }

      (req as any).admin = {
        id: admin._id.toString(),
        username: admin.username,
      };
      next();
      return;
    }

    const user = (await User.findById(decoded.id)) as Record<
      string,
      any
    > | null;

    if (!user) {
      res.status(401).json({ message: "Token is not valid", logout: true });
      return;
    }
    if (user.tokenUid !== decoded.uid) {
      res.status(401).json({ message: "Unauthorised Access", logout: true });
      return;
    }

    if (req.originalUrl.includes("/api/verify")) {
      res.status(200).json({
        success: true,
        message: "Token is valid",
        user: {
          name: user.name,
          email: user.email,
          phone: user.phoneNumber,
          isDriver: user.isDriver,
        },
      });
      return;
    }

    if (req.query.driver) (req as any).driverData = user;
    else (req as any).userData = user;

    (req as any).user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      phoneNumber: user.phoneNumber,
      isDriver: user.isDriver,
    };
    next();
  } catch (error: Error | any) {
    console.log(error);
    res.status(401).json({ message: "Internal Server Error", logout: true });
    return;
  }
}

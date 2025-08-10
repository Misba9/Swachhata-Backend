import type { Request, Response } from "express";
import Admin from "../../models/admin";
import generateToken from "../../utils/generateToken";
import { uid } from "uid";

export const adminLogin = async (req: Request, res: Response) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      res.status(400).json({ error: "Username and Password are required" });
      return;
    }

    // no need to hash password here because we are not storing password as plain text
    const adminData = await Admin.findOne({ username, password }).exec();

    if (!adminData) {
      res.status(400).json({ error: "Invalid Username Or Password" });
      return;
    }
    const tokenUid = uid(32);
    const token = generateToken({ id: adminData._id, username, uid: tokenUid });

    adminData.tokenUid = tokenUid;
    await adminData.save();

    res.json({
      success: true,
      token,
      user: {
        username,
        admin: true,
      },
    });
  } catch (error) {
    console.error("Error in admin login:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const adminLogout = async (req: Request, res: Response) => {
  try {
    const adminId = (req as any).admin?.id;
    if (!adminId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const admin = await Admin.findById(adminId);
    if (admin) {
      admin.tokenUid = "";
      await admin.save();
    }

    res.json({
      success: true,
      message: "Admin logged out successfully",
    });
  } catch (error) {
    console.error("Error in admin logout:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

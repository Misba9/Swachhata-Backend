import type { Request, Response } from "express";
import User from "../../models/user";

export default async function editProfile(req: Request, res: Response) {
  const { user_id } = req.query;
  const { name, email, phone } = req.body;

  try {
    const user = await User.findByIdAndUpdate(user_id, { name, email, phone });
    res.json({ success: true, user });
  } catch (error) {
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
}

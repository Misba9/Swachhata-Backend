import type { Request, Response } from "express";
import User from "../../models/user";

export default async function signOut(req: Request, res: Response) {
  const { user_id } = req.query;
  await User.findByIdAndUpdate(user_id, { tokenUid: null });
  res.json({ success: true });
}

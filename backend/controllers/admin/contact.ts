import type { Request, Response } from "express";
import Contact from "../../models/contacts";

export async function createContact(req: Request, res: Response) {
  const { title, subTitle, phone, icon } = req.body;
  const contact = await Contact.create({
    title,
    subTitle,
    phone,
    icon,
  });
  res.status(201).json(contact);
}

export async function getContacts(req: Request, res: Response) {
  const contacts = await Contact.find();
  res.status(200).json(contacts);
}

export async function deleteContact(req: Request, res: Response) {
  const { id } = req.query;
  await Contact.findByIdAndDelete(id);
  res.status(200).json({ message: "Contact deleted successfully" });
}

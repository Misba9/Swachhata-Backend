import type { Request, Response } from "express";
import User from "../../models/user";
import generateToken from "../../utils/generateToken";
import { uid } from "uid";

export default async function signIn(
  req: Request,
  res: Response
): Promise<void> {
  const { type } = req.params;
  if (type == "login") {
    const { email, password, driver = false } = req.body;
    if (!email || !password) {
      res.status(400).json({ error: "Email and Password are required" });
      return;
    }

    if (driver) {
      const driverData = await User.findOne({
        email,
        isDriver: true,
      }).exec();

      if (!driverData) {
        res.status(400).json({ error: "Invalid Email Or Password" });
        return;
      }

      // Check Password
      const isMatch = await driverData.comparePassword(password);
      if (!isMatch) {
        res.status(400).json({ error: "Invalid credentials" });
        return;
      }

      const tokenUid = uid(32);
      const token = generateToken({
        id: driverData._id,
        email,
        uid: tokenUid,
        isDriver: true,
      });

      driverData.tokenUid = tokenUid;
      await driverData.save();

      res.json({
        success: true,
        token,
        user: {
          email,
          name: driverData.name,
          phone: driverData.phoneNumber,
          driver: driverData.isDriver,
          driverData: {
            age: driverData.age,
            dlNumber: driverData.dlNumber,
            accountNumber: driverData.accountNumber,
            licenseNumber: driverData.licenseNumber,
          },
        },
      });
      return;
    } else {
      const userData = await User.findOne({
        email,
      }).exec();

      if (!userData) {
        res.status(400).json({ error: "Invalid Email Or Password" });
        return;
      }

      // Check Password
      const isMatch = await userData.comparePassword(password);
      if (!isMatch) {
        res.status(400).json({ error: "Invalid credentials" });
        return;
      }

      const tokenUid = uid(30);
      const token = generateToken({
        id: userData._id,
        email,
        uid: tokenUid,
        isDriver: false,
      });

      userData.tokenUid = tokenUid;
      await userData.save();

      res.json({
        success: true,
        token,
        user: {
          email,
          name: userData.name,
          phone: userData.phoneNumber,
          driver: userData.isDriver,
        },
      });
      return;
    }
  } else if (type == "register") {
    const {
      name = "",
      email,
      password,
      phoneNumber,
      driver = false,
    } = req.body;
    if (!email.trim() || !password.trim()) {
      res.status(400).json({ error: "Email and Password are required" });
      return;
    }

    // Registration logic here
    if (driver) {
      const { name, age, dlNumber, accountNumber, licenseNumber } = req.body;
      if (
        !name.trim() ||
        !age.trim() ||
        !dlNumber.trim() ||
        !phoneNumber.trim() ||
        !accountNumber.trim() ||
        !licenseNumber.trim()
      ) {
        res
          .status(400)
          .json({ error: "All fields are required for driver registration" });
        return;
      }

      const existingDriver = await User.findOne({
        $or: [
          { email, isDriver: true },
          { dlNumber, isDriver: true },
          { phoneNumber, isDriver: true },
          { accountNumber, isDriver: true },
          { licenseNumber, isDriver: true },
        ],
      }).exec();

      if (existingDriver) {
        res.status(400).json({ error: "Driver already exists" });
        return;
      }

      const tokenUid = uid(32);
      const newDriver = new User({
        name,
        age,
        email,
        password,
        isDriver: true,
        dlNumber,
        phoneNumber,
        accountNumber,
        licenseNumber,
        tokenUid,
      });

      try {
        await newDriver.save();

        const token = generateToken({
          id: newDriver._id,
          email,
          uid: tokenUid,
          isDriver: true,
        });

        res.status(201).json({
          message: "Driver registered successfully",
          token,
          user: {
            email,
            name,
            phone: phoneNumber,
            driver: true,
            driverData: {
              age,
              dlNumber,
              accountNumber,
              licenseNumber,
            },
          },
        });
        return;
      } catch (error: Error | any) {
        const isDuplicateEmail =
          "keyPattern" in error && "email" in error.keyPattern;
        res.status(500).json({
          error: isDuplicateEmail
            ? "Driver already registered as a user with this email"
            : "Error registering driver",
        });
        return;
      }
    } else {
      const existingUser = await User.findOne({
        email,
      }).exec();

      if (existingUser) {
        res.status(400).json({ error: "User already exists" });
        return;
      }

      const tokenUid = uid(30);
      const newUser = new User({
        name,
        email,
        phoneNumber,
        password,
        tokenUid,
      });

      try {
        await newUser.save();

        const token = generateToken({
          id: newUser._id,
          email,
          uid: tokenUid,
          isDriver: false,
        });

        res.status(201).json({
          message: "User registered successfully",
          token,
          user: {
            email,
            name,
            phone: phoneNumber,
            driver: false,
          },
        });
        return;
      } catch (error: Error | any) {
        const isDuplicateEmail =
          "keyPattern" in error && "email" in error.keyPattern;
        const isDuplicatePhone =
          "keyPattern" in error && "phoneNumber" in error.keyPattern;

        res.status(500).json({
          error: isDuplicateEmail
            ? "An account already exists with this email"
            : isDuplicatePhone
            ? "An account already exists with this phone number"
            : "Error registering user",
        });
        return;
      }
    }
  }
  res.status(400).json({ error: "Invalid Request type" });
  return;
}

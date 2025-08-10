import type { Request, Response } from "express";
import CollectionRequest from "../../models/collectionRequest";
import User from "../../models/user";
import DriverLocation from "../../models/driverLocation";
import Feedback from "../../models/feedback";

export const getDashboardStats = async (req: Request, res: Response) => {
  try {
    // Get total pickups (completed requests)
    const totalPickups = await CollectionRequest.countDocuments({
      status: "completed",
    });

    // Get active users (users who made requests in last 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const activeUsers = await User.countDocuments({
      isDriver: false,
      isAdmin: false,
      createdAt: { $gte: thirtyDaysAgo },
    });

    // Get active drivers (online drivers)
    const activeDrivers = await DriverLocation.countDocuments({
      isOnline: true,
    });

    // Get total revenue (mock calculation - you can implement real payment logic) - currently not needed because we don't have a payment system
    // const revenue = totalPickups * 50; // Assuming ₹50 per pickup

    // Get pending complaints
    const complaints = await CollectionRequest.countDocuments({
      requestType: "complaint",
      status: { $in: ["pending", "assigned"] },
    });

    res.json({
      success: true,
      data: {
        totalPickups,
        activeUsers,
        activeDrivers,
        revenue: 0,
        complaints,
      },
    });
  } catch (error) {
    console.error("Error fetching dashboard stats:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const getWasteTypeStats = async (req: Request, res: Response) => {
  try {
    const wasteTypes = await CollectionRequest.aggregate([
      {
        $match: {
          requestType: "collection",
          status: "completed",
        },
      },
      {
        $group: {
          _id: "$wasteType",
          count: { $sum: 1 },
        },
      },
      {
        $project: {
          type: "$_id",
          count: 1,
          _id: 0,
        },
      },
    ]);

    // Fill in missing waste types with 0 count
    const allWasteTypes = ["Domestic", "Construction", "Bulk", "Electronic"];
    const result = allWasteTypes.map((type) => {
      const found = wasteTypes.find((wt) => wt.type === type);
      return {
        type,
        count: found ? found.count : 0,
      };
    });

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error("Error fetching waste type stats:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const getPickupsOverTime = async (req: Request, res: Response) => {
  try {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const pickupsOverTime = await CollectionRequest.aggregate([
      {
        $match: {
          status: "completed",
          createdAt: { $gte: sevenDaysAgo },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: "%a",
              date: "$createdAt",
            },
          },
          pickups: { $sum: 1 },
        },
      },
      {
        $project: {
          date: "$_id",
          pickups: 1,
          _id: 0,
        },
      },
      {
        $sort: { date: 1 },
      },
    ]);

    res.json({
      success: true,
      data: pickupsOverTime,
    });
  } catch (error) {
    console.error("Error fetching pickups over time:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const getUserDriverRatio = async (req: Request, res: Response) => {
  try {
    const totalUsers = await User.countDocuments({
      isDriver: false,
      isAdmin: false,
    });

    const totalDrivers = await User.countDocuments({
      isDriver: true,
    });

    res.json({
      success: true,
      data: [
        { name: "Users", value: totalUsers },
        { name: "Drivers", value: totalDrivers },
      ],
    });
  } catch (error) {
    console.error("Error fetching user driver ratio:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

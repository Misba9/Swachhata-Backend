import type { Request, Response } from "express";
import CollectionRequest from "../../models/collectionRequest";
import Feedback from "../../models/feedback";

// Normalize city/district/state values
const normalize = (value?: string | null) =>
  (value || "").trim();

export const getAreaData = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    // If client provides explicit filters, use them; else infer from user's latest request
    const { state: stateFilter, city: cityFilter, district: districtFilter } =
      (req.query as any) || {};

    let state = normalize(stateFilter);
    let city = normalize(cityFilter);
    let district = normalize(districtFilter);

    if (!state) {
      const latestWithState = await CollectionRequest.findOne({ userId, state: { $exists: true, $ne: null } })
        .sort({ createdAt: -1 })
        .lean();
      state = normalize(latestWithState?.state || "");
    }

    if (!state) {
      // Fallback: no state available yet. Mark user's area as rank 1 with no stats.
      const userRequests = await CollectionRequest.find({ userId });

      const completedRequests = userRequests.filter((r) => r.status === "completed").length;
      const pendingRequests = userRequests.filter((r) => r.status === "pending").length;
      const scheduledRequests = userRequests.filter((r) => r.status === "assigned").length;

      const complaints = userRequests.filter((r) => r.requestType === "complaint");
      const resolvedComplaints = complaints.filter((r) => r.status === "completed").length;
      const unresolvedComplaints = complaints.filter((r) => r.status !== "completed").length;

      // Build 7 days of zero activity
      const daysShort = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - 6);
      startDate.setHours(0, 0, 0, 0);
      const dailyActivityData: any[] = [];
      for (let i = 0; i < 7; i++) {
        const d = new Date(startDate);
        d.setDate(startDate.getDate() + i);
        dailyActivityData.push({
          day: daysShort[d.getDay()],
          garbagePickups: 0,
          newComplaints: 0,
          resolved: 0,
          unresolved: 0,
        });
      }

      const currentAreaName = city || district || "Your Area";
      res.json({
        success: true,
        data: {
          areaData: {
            name: currentAreaName,
            score: 0,
            rank: 1,
            improvement: "+0",
            previousWeek: "last week",
          },
          garbageRequests: {
            completed: completedRequests,
            pending: pendingRequests,
            scheduled: scheduledRequests,
          },
          complaints: {
            resolved: resolvedComplaints,
            unresolved: unresolvedComplaints,
          },
          dailyActivityData,
      leaderboard: [],
          areas: {
            state: "",
            cities: [],
            districts: [],
          },
        },
      });
      return;
    }

    // Aggregate request stats within user's state
    const matchStage: any = { state };
    if (city) matchStage.city = city;
    if (district) matchStage.district = district;

    const overallInState = await CollectionRequest.aggregate([
      { $match: { state } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          completed: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } },
          pending: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } },
          assigned: { $sum: { $cond: [{ $eq: ["$status", "assigned"] }, 1, 0] } },
          complaintsResolved: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ["$requestType", "complaint"] }, { $eq: ["$status", "completed"] }] },
                1,
                0,
              ],
            },
          },
          complaintsUnresolved: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ["$requestType", "complaint"] }, { $ne: ["$status", "completed"] }] },
                1,
                0,
              ],
            },
          },
        },
      },
    ]);

    const areaBreakdownByCity = await CollectionRequest.aggregate([
      { $match: { state } },
      {
        $group: {
          _id: { city: "$city" },
          city: { $first: "$city" },
          total: { $sum: { $cond: [{ $eq: ["$requestType", "collection"] }, 1, 0] } },
          completed: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ["$requestType", "collection"] }, { $eq: ["$status", "completed"] }] },
                1,
                0,
              ],
            },
          },
        },
      },
      { $sort: { completed: -1, total: -1 } },
    ]);

    const areaBreakdownByDistrict = await CollectionRequest.aggregate([
      { $match: { state } },
      {
        $group: {
          _id: { district: "$district" },
          district: { $first: "$district" },
          total: { $sum: { $cond: [{ $eq: ["$requestType", "collection"] }, 1, 0] } },
          completed: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ["$requestType", "collection"] }, { $eq: ["$status", "completed"] }] },
                1,
                0,
              ],
            },
          },
        },
      },
      { $sort: { completed: -1, total: -1 } },
    ]);

    // Determine the current area name and its rank/score
    const currentAreaName = city || district || "Unknown";
    const rankingList = city ? areaBreakdownByCity : areaBreakdownByDistrict;
    const index = rankingList.findIndex((r: any) => (city ? normalize(r.city) === normalize(city) : normalize(r.district) === normalize(district)));
    const rank = rankingList.length === 0 ? 1 : index === -1 ? rankingList.length : index + 1;
    const areasCount = rankingList.length;

    // Build leaderboard (top 5 by completion rate)
    const leaderboard = (rankingList.slice(0, 5) as any[]).map((r, i) => ({
      rank: i + 1,
      name: city ? r.city || "Unknown" : r.district || "Unknown",
      completed: r.completed || 0,
      total: r.total || 0,
    }));

    // Compute user's request-based counters
    const userRequests = await CollectionRequest.find({ userId, ...(state ? { state } : {}) });

    const completedRequests = userRequests.filter((r) => r.status === "completed").length;
    const pendingRequests = userRequests.filter((r) => r.status === "pending").length;
    const scheduledRequests = userRequests.filter((r) => r.status === "assigned").length;

    const complaints = userRequests.filter((r) => r.requestType === "complaint");
    const resolvedComplaints = complaints.filter((r) => r.status === "completed").length;
    const unresolvedComplaints = complaints.filter((r) => r.status !== "completed").length;

    // Daily activity (last 7 days) for this area within the state
    const now = new Date();
    const startDate = new Date(now);
    startDate.setDate(startDate.getDate() - 6);
    startDate.setHours(0, 0, 0, 0);

    const matchAreaStage: any = { state };
    if (city) matchAreaStage.city = city;
    if (district) matchAreaStage.district = district;

    const daily = await CollectionRequest.aggregate([
      { $match: { ...matchAreaStage, createdAt: { $gte: startDate } } },
      {
        $project: {
          day: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          requestType: 1,
          status: 1,
        },
      },
      {
        $group: {
          _id: "$day",
          garbagePickups: {
            $sum: { $cond: [{ $and: [{ $eq: ["$requestType", "collection"] }, { $eq: ["$status", "completed"] }] }, 1, 0] },
          },
          newComplaints: { $sum: { $cond: [{ $eq: ["$requestType", "complaint"] }, 1, 0] } },
          resolved: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } },
          unresolved: { $sum: { $cond: [{ $ne: ["$status", "completed"] }, 1, 0] } },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    // Fill missing days and map to desired format
    const dailyActivityData: any[] = [];
    const daysShort = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    for (let i = 0; i < 7; i++) {
      const d = new Date(startDate);
      d.setDate(startDate.getDate() + i);
      const key = d.toISOString().slice(0, 10);
      const rec = daily.find((x: any) => x._id === key);
      dailyActivityData.push({
        day: daysShort[d.getDay()],
        garbagePickups: rec?.garbagePickups || 0,
        newComplaints: rec?.newComplaints || 0,
        resolved: rec?.resolved || 0,
        unresolved: rec?.unresolved || 0,
      });
    }

    // Build list of areas in user's state for dropdown (both cities and districts)
    const citiesInState = areaBreakdownByCity
      .map((c: any) => c.city)
      .filter((c: any) => c && c.trim().length > 0);
    const districtsInState = areaBreakdownByDistrict
      .map((d: any) => d.district)
      .filter((d: any) => d && d.trim().length > 0);

    res.json({
      success: true,
      data: {
        areaData: {
          name: currentAreaName,
          rank,
          areaCount: areasCount,
          improvement: "+0",
          previousWeek: "last week",
        },
        garbageRequests: {
          completed: completedRequests,
          pending: pendingRequests,
          scheduled: scheduledRequests,
        },
        complaints: {
          resolved: resolvedComplaints,
          unresolved: unresolvedComplaints,
        },
        dailyActivityData,
        leaderboard,
        areas: {
          state,
          cities: citiesInState,
          districts: districtsInState,
        },
      },
    });
  } catch (error) {
    console.error("Error fetching area data:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

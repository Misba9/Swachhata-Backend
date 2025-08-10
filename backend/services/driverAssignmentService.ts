import DriverLocation from "../models/driverLocation";
import CollectionRequest from "../models/collectionRequest";
import User from "../models/user";
import SocketManager from "../socket/socketManager";
import DriverRoute from "../models/driverRoute";

// Helper function to calculate distance between two coordinates
const calculateDistance = (
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number => {
  const R = 6371; // Earth's radius in kilometers
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

// Helper function to calculate estimated wait time
const calculateEstimatedWaitTime = async (): Promise<number> => {
  const onlineDrivers = await DriverLocation.countDocuments({
    isOnline: true,
    isOnTrip: false,
  });
  const queuedRequests = await CollectionRequest.countDocuments({
    status: { $in: ["pending", "queued"] },
    assignedDriver: { $exists: false },
  });

  if (onlineDrivers === 0) {
    return 120; // 2 hours default when no drivers
  }

  // Rough estimate: 30 minutes per request per driver
  const estimatedMinutes = Math.ceil((queuedRequests / onlineDrivers) * 30);
  return Math.max(estimatedMinutes, 15); // Minimum 15 minutes
};

// Helper function to assign queue position
const assignQueuePosition = async (): Promise<number> => {
  const lastQueuedRequest = await CollectionRequest.findOne({
    status: { $in: ["pending", "queued"] },
    assignedDriver: { $exists: false },
  }).sort({ queuePosition: -1 });

  return (lastQueuedRequest?.queuePosition || 0) + 1;
};

// Helper function to determine request priority
const determinePriority = (
  requestType: string,
  hazardous: boolean = false
): "low" | "normal" | "high" | "emergency" => {
  if (hazardous) return "emergency";

  switch (requestType) {
    case "complaint":
      return "high"; // Complaints are high priority
    case "cd-waste":
      return "normal"; // CD waste is normal priority
    case "collection":
      return "normal"; // Regular collection is normal priority
    default:
      return "normal";
  }
};

class DriverAssignmentService {
  private static instance: DriverAssignmentService | null = null;

  public static getInstance(): DriverAssignmentService {
    if (!DriverAssignmentService.instance) {
      DriverAssignmentService.instance = new DriverAssignmentService();
    }
    return DriverAssignmentService.instance;
  }

  // Find the nearest available driver
  private async findNearestAvailableDriver(pickupCoords: {
    lat: number;
    lng: number;
  }) {
    const onlineDrivers = await DriverLocation.find({
      isOnline: true,
      isOnTrip: false,
    }).populate("driverId", "name phoneNumber");

    if (onlineDrivers.length === 0) return null;

    let nearestDriver = null;
    let minDistance = Infinity;

    for (const driverLocation of onlineDrivers) {
      const distance = calculateDistance(
        pickupCoords.lat,
        pickupCoords.lng,
        driverLocation.location.lat,
        driverLocation.location.lng
      );

      if (distance < minDistance) {
        minDistance = distance;
        nearestDriver = driverLocation;
      }
    }

    return nearestDriver;
  }

  // Find the driver whose current trip will likely finish soonest (by remaining stops)
  private async findSoonestFinishingDriver() {
    // Get online drivers currently on a trip
    const onTripDrivers = await DriverLocation.find({ isOnline: true, isOnTrip: true }).select("driverId");
    if (onTripDrivers.length === 0) return null;

    const driverIds = onTripDrivers.map((d) => d.driverId);
    const routes = await DriverRoute.find({ driverId: { $in: driverIds }, isActive: true });
    if (routes.length === 0) return null;

    let best: { driverId: any; remaining: number } | null = null;
    for (const route of routes) {
      const remaining = route.stops.filter((s) => !s.isCompleted).length;
      if (best === null || remaining < best.remaining) {
        best = { driverId: route.driverId, remaining };
      }
    }
    return best ? best.driverId : null;
  }

  // Process a new request and assign driver if available
  public async processNewRequest(requestData: any) {
    try {
      const { pickupCoords, requestType, hazardous } = requestData;

      // Determine priority
      const priority = determinePriority(requestType, hazardous);

      // Try to find nearest available driver (free)
      const nearestDriver = await this.findNearestAvailableDriver(pickupCoords);

      let status = "pending";
      let assignedDriver = null;
      let queuePosition = null;
      let estimatedWaitTime = null;

      if (nearestDriver) {
        // Driver available - assign immediately
        status = "assigned";
        assignedDriver = nearestDriver.driverId;
      } else {
        // No free drivers: pick the driver whose trip will finish soonest
        const soonestDriver = await this.findSoonestFinishingDriver();
        if (soonestDriver) {
          status = "assigned";
          assignedDriver = soonestDriver as any;
        } else {
          // Truly no online drivers: queue request
          status = "queued";
          queuePosition = await assignQueuePosition();
          estimatedWaitTime = await calculateEstimatedWaitTime();
        }
      }

      // Create the request with assignment data
      const request = await CollectionRequest.create({
        ...requestData,
        status,
        priority,
        assignedDriver,
        queuePosition,
        estimatedWaitTime,
      });

      if (assignedDriver) {
        // Notify the assigned driver immediately
        await this.notifyDriver(assignedDriver.toString(), request);
      } else {
        // Notify all online drivers about the new request
        await this.notifyAllDrivers(request);
      }

      return {
        request,
        status,
        assignedDriver,
        estimatedWaitTime,
        queuePosition,
      };
    } catch (error) {
      console.error("Error processing new request:", error);
      throw error;
    }
  }

  // Notify a specific driver about a new assignment
  private async notifyDriver(driverId: string, request: any) {
    try {
      const socketManager = SocketManager.getInstance();
      if (socketManager) {
        socketManager.emitRequestAssignment(driverId, request);

        // Also emit to admin
        socketManager.emitRequestStatusToAdmin(
          request._id.toString(),
          "assigned",
          driverId
        );
      }
    } catch (error) {
      console.error("Error notifying driver:", error);
    }
  }

  // Notify all online drivers about a new request
  private async notifyAllDrivers(request: any) {
    try {
      const socketManager = SocketManager.getInstance();
      if (socketManager) {
        const onlineDrivers = socketManager.getOnlineDrivers();

        // Emit to all online drivers
        onlineDrivers.forEach((driverId) => {
          socketManager.emitToDriver(driverId, "newRequestAvailable", {
            requestId: request._id,
            requestType: request.requestType,
            address: request.address,
            priority: request.priority,
            createdAt: request.createdAt,
          });
        });

        // Emit to admin
        socketManager.emitRequestStatusToAdmin(
          request._id.toString(),
          "queued",
          ""
        );
      }
    } catch (error) {
      console.error("Error notifying all drivers:", error);
    }
  }

  // Handle driver going online - try to assign queued requests
  public async handleDriverOnline(
    driverId: string,
    location: { lat: number; lng: number }
  ) {
    try {
      // Find the highest priority queued request
      const queuedRequest = await CollectionRequest.findOne({
        status: { $in: ["pending", "queued"] },
        assignedDriver: { $exists: false },
      }).sort({ priority: -1, createdAt: 1 });

      if (queuedRequest) {
        // Assign the request to this driver
        await CollectionRequest.findByIdAndUpdate(queuedRequest._id, {
          assignedDriver: driverId,
          status: "assigned",
          queuePosition: null,
          estimatedWaitTime: null,
        });

        // Notify the driver
        await this.notifyDriver(driverId, queuedRequest);

        // Update other queued requests' positions
        await this.updateQueuePositions();

        return queuedRequest;
      }

      return null;
    } catch (error) {
      console.error("Error handling driver online:", error);
      return null;
    }
  }

  // Handle driver completing a request - try to assign next queued request
  public async handleRequestCompleted(driverId: string) {
    try {
      // Find the next highest priority queued request
      const nextRequest = await CollectionRequest.findOne({
        status: { $in: ["pending", "queued"] },
        assignedDriver: { $exists: false },
      }).sort({ priority: -1, createdAt: 1 });

      if (nextRequest) {
        // Assign the request to this driver
        await CollectionRequest.findByIdAndUpdate(nextRequest._id, {
          assignedDriver: driverId,
          status: "assigned",
          queuePosition: null,
          estimatedWaitTime: null,
        });

        // Notify the driver
        await this.notifyDriver(driverId, nextRequest);

        // Update other queued requests' positions
        await this.updateQueuePositions();

        return nextRequest;
      }

      return null;
    } catch (error) {
      console.error("Error handling request completion:", error);
      return null;
    }
  }

  // Update queue positions for remaining queued requests
  private async updateQueuePositions() {
    try {
      const queuedRequests = await CollectionRequest.find({
        status: { $in: ["pending", "queued"] },
        assignedDriver: { $exists: false },
      }).sort({ priority: -1, createdAt: 1 });

      // Update queue positions
      for (let i = 0; i < queuedRequests.length; i++) {
        const requestAtIndex = queuedRequests[i];
        if (!requestAtIndex) continue;
        await CollectionRequest.findByIdAndUpdate(requestAtIndex._id, {
          queuePosition: i + 1,
        });
      }

      // Update estimated wait times
      const estimatedWaitTime = await calculateEstimatedWaitTime();
      await CollectionRequest.updateMany(
        {
          status: { $in: ["pending", "queued"] },
          assignedDriver: { $exists: false },
        },
        { estimatedWaitTime }
      );
    } catch (error) {
      console.error("Error updating queue positions:", error);
    }
  }

  // Get all available requests for a driver
  public async getAvailableRequests(driverId: string) {
    try {
      // Get assigned requests for this driver
      const assignedRequests = await CollectionRequest.find({
        assignedDriver: driverId,
        status: { $in: ["assigned", "in-progress"] },
      }).populate("userId", "name phoneNumber");

      // Get available requests (not assigned to anyone)
      const availableRequests = await CollectionRequest.find({
        status: { $in: ["pending", "queued"] },
        assignedDriver: { $exists: false },
      })
        .populate("userId", "name phoneNumber")
        .sort({ priority: -1, createdAt: 1 })
        .limit(10);

      return {
        assigned: assignedRequests,
        available: availableRequests,
      };
    } catch (error) {
      console.error("Error getting available requests:", error);
      throw error;
    }
  }

  // Accept a request (manual assignment)
  public async acceptRequest(driverId: string, requestId: string) {
    try {
      // Check if request exists and is available
      const request = await CollectionRequest.findOne({
        _id: requestId,
        status: { $in: ["pending", "queued"] },
        assignedDriver: { $exists: false },
      });

      if (!request) {
        throw new Error("Request not found or already assigned");
      }

      // Check if driver is online
      const driverLocation = await DriverLocation.findOne({
        driverId,
        isOnline: true,
      });

      if (!driverLocation) {
        throw new Error("You must be online to accept requests");
      }

      // Assign the request to the driver
      const updatedRequest = await CollectionRequest.findByIdAndUpdate(
        requestId,
        {
          assignedDriver: driverId,
          status: "assigned",
          queuePosition: null,
          estimatedWaitTime: null,
        },
        { new: true }
      ).populate("userId", "name phoneNumber");

      // Notify the user who made the request
      const socketManager = SocketManager.getInstance();
      if (socketManager) {
        socketManager.emitToUser(request.userId.toString(), "requestStatusUpdate", {
          requestId,
          status: "assigned",
          driverId,
          timestamp: new Date(),
        });
      }

      return updatedRequest;
    } catch (error) {
      console.error("Error accepting request:", error);
      throw error;
    }
  }
}

export default DriverAssignmentService;

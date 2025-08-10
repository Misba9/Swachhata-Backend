import { Server as SocketIOServer } from "socket.io";
import { Server as HTTPServer } from "http";
import jwt from "jsonwebtoken";
import DriverLocation from "../models/driverLocation";
import CollectionRequest from "../models/collectionRequest";
import DriverRoute from "../models/driverRoute";
import { checkGeoFenceEntry } from "../controllers/admin/geoFenceController";

interface AuthenticatedSocket {
  userId: string;
  userType: "user" | "driver" | "admin";
  isDriver: boolean;
}

class SocketManager {
  private io: SocketIOServer;
  private userSockets: Map<string, string> = new Map(); // userId -> socketId
  private driverSockets: Map<string, string> = new Map(); // driverId -> socketId
  private static instance: SocketManager | null = null;

  constructor(server: HTTPServer) {
    this.io = new SocketIOServer(server, {
      cors: {
        origin: "*",
        methods: ["GET", "POST"],
      },
    });

    this.setupMiddleware();
    this.setupEventHandlers();
  }

  public static getInstance(): SocketManager | null {
    return SocketManager.instance;
  }

  public static initialize(server: HTTPServer): SocketManager {
    if (!SocketManager.instance) {
      SocketManager.instance = new SocketManager(server);
    }
    return SocketManager.instance;
  }

  private setupMiddleware() {
    this.io.use(async (socket, next) => {
      try {
        const token = socket.handshake.auth.token;
        if (!token) {
          return next(new Error("Authentication error"));
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;
        const isDriver = Boolean(decoded.isDriver);
        socket.data.user = {
          userId: decoded.id,
          userType: isDriver ? "driver" : "user",
          isDriver,
        };

        next();
      } catch (error) {
        next(new Error("Authentication error"));
      }
    });
  }

  private setupEventHandlers() {
    this.io.on("connection", (socket) => {
      const user = socket.data.user as AuthenticatedSocket;
      console.log(`User connected: ${user.userId} (${user.userType})`);

      // Store socket mapping
      this.userSockets.set(user.userId, socket.id);
      if (user.isDriver) {
        this.driverSockets.set(user.userId, socket.id);
      }

      // Handle live driver location updates via socket
      socket.on(
        "updateLocation",
        async (data: {
          lat: number;
          lng: number;
          isOnline?: boolean;
          isOnTrip?: boolean;
        }) => {
          if (!user.isDriver) return;

          try {
            // Build partial update to avoid flipping flags unintentionally
            const partial: any = {
              driverId: user.userId,
              location: { lat: data.lat, lng: data.lng },
              lastUpdated: new Date(),
            };
            if (typeof data.isOnline === "boolean") partial.isOnline = data.isOnline;
            if (typeof data.isOnTrip === "boolean") partial.isOnTrip = data.isOnTrip;

            await DriverLocation.findOneAndUpdate(
              { driverId: user.userId },
              partial,
              { upsert: true }
            );

            // If driver explicitly reports online and not on trip, try to auto-assign
            try {
              if (partial.isOnline === true && partial.isOnTrip !== true) {
                const { default: DriverAssignmentService } = await import(
                  "../services/driverAssignmentService"
                );
                const svc = DriverAssignmentService.getInstance();
                await svc.handleDriverOnline(user.userId, { lat: data.lat, lng: data.lng });
              }
            } catch (assignErr) {
              console.warn("Auto-assign on socket update failed:", assignErr);
            }

            // Check for geo-fence entry
            const triggeredFences = await checkGeoFenceEntry(user.userId, {
              lat: data.lat,
              lng: data.lng,
            });

            // Emit location update to admin and relevant users
            this.io.to("admin").emit("driverLocationUpdate", {
              driverId: user.userId,
              location: { lat: data.lat, lng: data.lng },
              timestamp: new Date(),
            });

            // Notify users who have this driver assigned about live location
            try {
              const activeRequests = await CollectionRequest.find({
                assignedDriver: user.userId,
                status: { $in: ["assigned", "in-progress"] },
              }).select("userId");

              for (const req of activeRequests) {
                const userId = (req as any).userId?.toString?.() || String(req.userId);
                this.emitDriverLocationToUser(userId, user.userId, {
                  lat: data.lat,
                  lng: data.lng,
                  timestamp: new Date(),
                });
              }
            } catch (err) {
              console.error("Error emitting driver location to users:", err);
            }

            // Emit geo-fence notifications if any triggered
            if (triggeredFences.length > 0) {
              this.io.to("admin").emit("geoFenceTriggered", {
                driverId: user.userId,
                fences: triggeredFences,
                timestamp: new Date(),
              });
            }
          } catch (error) {
            console.error("Error updating driver location:", error);
          }
        }
      );

      // Handle request status updates
      socket.on(
        "updateRequestStatus",
        async (data: {
          requestId: string;
          status: string;
          estimatedArrival?: string;
        }) => {
          if (!user.isDriver) return;

          try {
            const updateData: any = { status: data.status };
            if (data.estimatedArrival) {
              updateData.estimatedArrival = new Date(data.estimatedArrival);
            }

            if (data.status === "in-progress") {
              updateData.actualArrival = new Date();
            } else if (data.status === "completed") {
              updateData.actualCompletion = new Date();
            }

            const request = await CollectionRequest.findOneAndUpdate(
              {
                _id: data.requestId,
                assignedDriver: user.userId,
              },
              updateData,
              { new: true }
            ).populate("userId", "name phoneNumber");

            if (request) {
              // Emit to admin
              this.io.to("admin").emit("requestStatusUpdate", {
                requestId: data.requestId,
                status: data.status,
                driverId: user.userId,
                estimatedArrival: data.estimatedArrival,
              });

              // Emit to the user who made the request
              const userSocketId = this.userSockets.get(
                request.userId.toString()
              );
              if (userSocketId) {
                this.io.to(userSocketId).emit("requestStatusUpdate", {
                  requestId: data.requestId,
                  status: data.status,
                  estimatedArrival: data.estimatedArrival,
                });
              }
            }
          } catch (error) {
            console.error("Error updating request status:", error);
          }
        }
      );

      // Handle driver accepting a request
      socket.on("acceptRequest", async (data: { requestId: string }) => {
        if (!user.isDriver) return;

        try {
          const { default: DriverAssignmentService } = await import(
            "../services/driverAssignmentService"
          );
          const driverAssignmentService = DriverAssignmentService.getInstance();
          const updatedRequest = await driverAssignmentService.acceptRequest(
            user.userId,
            data.requestId
          );

          if (updatedRequest) {
            // Emit success to driver
            socket.emit("requestAccepted", {
              requestId: data.requestId,
              request: updatedRequest,
            });

            // Emit to admin
            this.io.to("admin").emit("requestStatusUpdate", {
              requestId: data.requestId,
              status: "assigned",
              driverId: user.userId,
              timestamp: new Date(),
            });
          }
        } catch (error) {
          console.error("Error accepting request:", error);
          socket.emit("requestAcceptError", {
            requestId: data.requestId,
            error: (error as Error).message,
          });
        }
      });

      // Handle joining admin room
      socket.on("joinAdmin", () => {
        socket.join("admin");
        console.log(`Admin joined: ${user.userId}`);
      });

      // Handle joining user room for specific request tracking
      socket.on("joinRequestTracking", (requestId: string) => {
        socket.join(`request_${requestId}`);
        console.log(
          `User ${user.userId} joined tracking for request ${requestId}`
        );
      });

      // Handle disconnection
      socket.on("disconnect", () => {
        console.log(`User disconnected: ${user.userId}`);
        this.userSockets.delete(user.userId);
        if (user.isDriver) {
          this.driverSockets.delete(user.userId);

          // Update driver status to offline
          DriverLocation.findOneAndUpdate(
            { driverId: user.userId },
            { isOnline: false, lastUpdated: new Date() }
          ).catch(console.error);
        }
      });
    });
  }

  // Method to emit driver location to specific users
  public emitDriverLocationToUser(
    userId: string,
    driverId: string,
    location: any
  ) {
    const userSocketId = this.userSockets.get(userId);
    if (userSocketId) {
      this.io.to(userSocketId).emit("driverLocation", {
        driverId,
        location,
        timestamp: new Date(),
      });
    }
  }

  // Method to emit request assignment to driver
  public emitRequestAssignment(driverId: string, request: any) {
    const driverSocketId = this.driverSockets.get(driverId);
    if (driverSocketId) {
      this.io.to(driverSocketId).emit("newRequestAssignment", request);
    }
  }

  // Dedicated helper to emit to a driver by driverId
  public emitToDriver(driverId: string, event: string, data: any) {
    const driverSocketId = this.driverSockets.get(driverId);
    if (driverSocketId) {
      this.io.to(driverSocketId).emit(event, data);
    }
  }

  // Method to emit request status to admin
  public emitRequestStatusToAdmin(
    requestId: string,
    status: string,
    driverId: string
  ) {
    this.io.to("admin").emit("requestStatusUpdate", {
      requestId,
      status,
      driverId,
      timestamp: new Date(),
    });
  }

  public emitToUser(userId: string, event: string, data: any) {
    const userSocketId = this.userSockets.get(userId);
    if (userSocketId) {
      this.io.to(userSocketId).emit(event, data);
    }
  }

  // Get all online drivers
  public getOnlineDrivers(): string[] {
    return Array.from(this.driverSockets.keys());
  }

  // Get socket ID for a specific user
  public getUserSocketId(userId: string): string | undefined {
    return this.userSockets.get(userId);
  }

  // Get socket ID for a specific driver
  public getDriverSocketId(driverId: string): string | undefined {
    return this.driverSockets.get(driverId);
  }
}

export default SocketManager;

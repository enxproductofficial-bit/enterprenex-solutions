import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { AuthenticatedUser, extractTokenFromRequest, verifyActiveSessionToken } from '../middleware/auth';
import { corsOriginValidator } from '../middleware/security';

let io: Server | null = null;

const UNIVERSAL_ROLES = new Set(['ALL', 'All', 'EVERYONE', 'Everyone']);

export const initSocketService = (httpServer: HttpServer): Server => {
  io = new Server(httpServer, {
    cors: {
      origin: corsOriginValidator,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      credentials: true
    }
  });

  // Require verified active JWT session before allowing any Socket.IO connection
  io.use(async (socket, next) => {
    try {
      const authToken = typeof socket.handshake.auth?.token === 'string'
        ? socket.handshake.auth.token
        : undefined;
      const token =
        authToken ||
        extractTokenFromRequest(
          socket.handshake.headers as Record<string, any>,
          socket.handshake.query?.token
        );

      if (!token) {
        return next(new Error('Authentication required: Missing session token.'));
      }

      const verifiedUser = await verifyActiveSessionToken(token);
      socket.data.user = verifiedUser;
      next();
    } catch (err: any) {
      next(new Error(err?.message || 'Authentication failed: Invalid or revoked session token.'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const user = socket.data.user as AuthenticatedUser | undefined;
    if (!user) {
      socket.disconnect(true);
      return;
    }

    // Automatically subscribe authenticated socket strictly to its own authorized rooms
    socket.join(`role:${user.role}`);
    socket.join(`email:${user.email.toLowerCase()}`);
    if (user.employeeId) {
      socket.join(`emp:${user.employeeId}`);
    }
    if (user.role === 'Super Admin' || user.role.includes('Director')) {
      socket.join('role:Super Admin');
    }
    if (user.role === 'HR Manager' || user.role.includes('HR') || user.department === 'Human Resources') {
      socket.join('role:HR Manager');
    }

    // Client join_room requests are strictly validated against the verified session user
    socket.on('join_room', (data: { role?: string; employeeId?: string; email?: string } = {}) => {
      let unauthorizedAttempt = false;

      if (data.role) {
        if (data.role === user.role) {
          socket.join(`role:${user.role}`);
        } else {
          unauthorizedAttempt = true;
        }
      }
      if (data.employeeId) {
        if (user.employeeId && data.employeeId === user.employeeId) {
          socket.join(`emp:${user.employeeId}`);
        } else {
          unauthorizedAttempt = true;
        }
      }
      if (data.email) {
        if (data.email.toLowerCase() === user.email.toLowerCase()) {
          socket.join(`email:${user.email.toLowerCase()}`);
        } else {
          unauthorizedAttempt = true;
        }
      }

      if (unauthorizedAttempt) {
        socket.emit('room_error', {
          error: 'Access denied: Cannot subscribe to rooms belonging to another user or role.'
        });
      }
    });

    socket.on('disconnect', () => {
      // socket disconnected
    });
  });

  return io;
};

export const getSocketServer = (): Server | null => {
  return io;
};

export const emitRealtimeNotification = (notification: {
  id: string;
  type: string;
  title: string;
  message: string;
  recipientRole?: string | null;
  recipientEmail?: string | null;
  recipientEmployeeId?: string | null;
  actionUrl?: string | null;
  read?: boolean;
  createdAt: string | Date;
}) => {
  if (!io) return;

  const payload = {
    ...notification,
    createdAt: typeof notification.createdAt === 'string' ? notification.createdAt : notification.createdAt.toISOString()
  };

  // Broadcast to specific recipient if defined
  if (notification.recipientEmail) {
    io.to(`email:${notification.recipientEmail.toLowerCase()}`).emit('ewms_notification', payload);
  } else if (notification.recipientEmployeeId) {
    io.to(`emp:${notification.recipientEmployeeId}`).emit('ewms_notification', payload);
  } else if (notification.recipientRole) {
    if (UNIVERSAL_ROLES.has(notification.recipientRole)) {
      // Explicit company-wide broadcast to authenticated sessions only
      io.emit('ewms_notification', payload);
    } else {
      io.to(`role:${notification.recipientRole}`).emit('ewms_notification', payload);
      // If sent to HR Manager, also send to Super Admin / Director
      if (notification.recipientRole === 'HR Manager') {
        io.to('role:Super Admin').emit('ewms_notification', payload);
      }
    }
  } else {
    // Fail-closed: Never broadcast untargeted notifications to all sockets
    io.to('role:Super Admin').emit('ewms_notification', payload);
  }
};


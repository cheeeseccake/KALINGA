import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateAuthenticatedUser, type HydratedUser } from '../db/users.ts';

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  kalingaUser?: HydratedUser;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty authentication token.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    req.kalingaUser = await getOrCreateAuthenticatedUser({
      uid: decoded.uid,
      email: decoded.email ?? `${decoded.uid}@users.kalinga.local`,
      displayName: decoded.name || decoded.email?.split('@')[0] || 'KALINGA Citizen',
      photoUrl: decoded.picture ?? null,
    });
    if (!req.kalingaUser.isActive) {
      res.status(403).json({ error: 'Forbidden: This account has been deactivated.' });
      return;
    }
    next();
  } catch (error) {
    console.error('Authentication error:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired session token.' });
  }
};

export const requireRoles = (...allowedRoles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    const userRoles = req.kalingaUser?.roles ?? [];
    const hasAccess = userRoles.some((r) => allowedRoles.includes(r.slug));
    if (!hasAccess) {
      res.status(403).json({
        error: 'Forbidden: You do not have permission to access this resource.',
      });
      return;
    }
    next();
  };
};

export const requirePermission = (permissionSlug: string) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    const perms = req.kalingaUser?.permissions ?? [];
    if (!perms.includes(permissionSlug)) {
      res.status(403).json({
        error: 'Forbidden: Missing required permission.',
      });
      return;
    }
    next();
  };
};

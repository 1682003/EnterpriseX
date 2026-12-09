import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { UserRole, UserStatus } from "@prisma/client";

import { env } from "../config/env";
import { prisma } from "../lib/prisma";

export interface AuthenticatedUser {
  id: string;
  organizationId: string;
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const authorization = req.header("authorization");

    if (!authorization || !authorization.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        error: {
          code: "AUTHENTICATION_REQUIRED",
          message: "A valid access token is required."
        }
      });
    }

    const token = authorization.slice(7).trim();

    if (!token) {
      return res.status(401).json({
        success: false,
        error: {
          code: "INVALID_TOKEN",
          message: "Access token is missing."
        }
      });
    }

    let claims: jwt.JwtPayload;

    try {
      const verified = jwt.verify(token, env.JWT_SECRET, {
        algorithms: ["HS256"],
        issuer: "enterprisex-api",
        audience: "enterprisex-client"
      });

      if (typeof verified === "string") {
        throw new Error("Invalid token payload.");
      }

      claims = verified;
    } catch {
      return res.status(401).json({
        success: false,
        error: {
          code: "INVALID_TOKEN",
          message: "Access token is invalid or expired."
        }
      });
    }

    if (
      typeof claims.sub !== "string" ||
      typeof claims.organizationId !== "string" ||
      typeof claims.role !== "string"
    ) {
      return res.status(401).json({
        success: false,
        error: {
          code: "INVALID_TOKEN",
          message: "Access token claims are invalid."
        }
      });
    }

    if (!Object.values(UserRole).includes(claims.role as UserRole)) {
      return res.status(401).json({
        success: false,
        error: {
          code: "INVALID_TOKEN",
          message: "Invalid user role."
        }
      });
    }

    const user = await prisma.user.findFirst({
      where: {
        id: claims.sub,
        organizationId: claims.organizationId,
        status: UserStatus.ACTIVE
      },
      select: {
        id: true,
        organizationId: true,
        email: true,
        name: true,
        role: true,
        status: true
      }
    });

    if (!user || user.role !== claims.role) {
      return res.status(401).json({
        success: false,
        error: {
          code: "ACCOUNT_UNAVAILABLE",
          message: "User account is unavailable."
        }
      });
    }

    res.locals.auth = user;

    return next();
  } catch (error) {
    return next(error);
  }
}

export function requireRoles(...allowedRoles: UserRole[]) {
  return (
    _req: Request,
    res: Response,
    next: NextFunction
  ) => {
    const user = res.locals.auth as AuthenticatedUser | undefined;

    if (!user) {
      return res.status(401).json({
        success: false,
        error: {
          code: "AUTHENTICATION_REQUIRED",
          message: "Authentication is required."
        }
      });
    }

    if (!allowedRoles.includes(user.role)) {
      return res.status(403).json({
        success: false,
        error: {
          code: "INSUFFICIENT_PERMISSIONS",
          message: "You do not have permission to perform this action."
        }
      });
    }

    return next();
  };
}

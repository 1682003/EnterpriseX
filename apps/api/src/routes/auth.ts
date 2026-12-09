import { Router } from "express";
import {
  Prisma,
  UserRole,
  UserStatus
} from "@prisma/client";

import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual
} from "crypto";
import { z } from "zod";

import { env } from "../config/env";
import { prisma } from "../lib/prisma";
import {
  requireAuth,
  requireRoles,
  type AuthenticatedUser
} from "../middleware/auth";

const router = Router();

const ACCESS_TOKEN_LIFETIME = "15m";
const REFRESH_TOKEN_DAYS = 30;

const bootstrapSchema = z.object({
  email: z.string().email().max(254),
  name: z.string().min(2).max(120),
  password: z.string().min(12).max(128)
});

const loginSchema = z.object({
  organizationSlug: z.string().min(1).max(100),
  email: z.string().email().max(254),
  password: z.string().min(1).max(128)
});

const refreshSchema = z.object({
  refreshToken: z.string().min(40).max(500)
});

const createUserSchema = z.object({
  email: z.string().email().max(254),
  name: z.string().min(2).max(120),
  password: z.string().min(12).max(128),
  role: z.nativeEnum(UserRole)
});

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function generateRefreshToken(): string {
  return randomBytes(48).toString("base64url");
}

function refreshExpiry(): Date {
  return new Date(
    Date.now() + REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000
  );
}

function createAccessToken(user: {
  id: string;
  organizationId: string;
  role: UserRole;
}): string {
  return jwt.sign(
    {
      organizationId: user.organizationId,
      role: user.role
    },
    env.JWT_SECRET,
    {
      algorithm: "HS256",
      subject: user.id,
      expiresIn: ACCESS_TOKEN_LIFETIME,
      issuer: "enterprisex-api",
      audience: "enterprisex-client"
    }
  );
}

function safeUser(user: {
  id: string;
  organizationId: string;
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
}) {
  return {
    id: user.id,
    organizationId: user.organizationId,
    email: user.email,
    name: user.name,
    role: user.role,
    status: user.status
  };
}

async function writeAudit(
  organizationId: string,
  actorId: string | null,
  action: string,
  resourceId: string | null,
  req: import("express").Request
) {
  await prisma.auditLog.create({
    data: {
      organizationId,
      actorId,
      action,
      resourceType: "User",
      resourceId,
      ipAddress: req.ip ?? null,
      userAgent: req.get("user-agent") ?? null
    }
  });
}

async function createSession(
  user: {
    id: string;
    organizationId: string;
    role: UserRole;
  },
  req: import("express").Request
) {
  const rawRefreshToken = generateRefreshToken();

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(rawRefreshToken),
      familyId: randomUUID(),
      expiresAt: refreshExpiry(),
      ipAddress: req.ip ?? null,
      userAgent: req.get("user-agent") ?? null
    }
  });

  return {
    accessToken: createAccessToken(user),
    refreshToken: rawRefreshToken,
    tokenType: "Bearer",
    expiresIn: 900
  };
}

function constantTimeSecretMatch(
  supplied: string | undefined,
  expected: string | undefined
): boolean {
  if (!supplied || !expected) {
    return false;
  }

  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);

  if (a.length !== b.length) {
    return false;
  }

  return timingSafeEqual(a, b);
}

/*
 * ONE-TIME ADMIN BOOTSTRAP
 *
 * Organization is fixed to enterprisex-demo.
 * The caller cannot choose an arbitrary organization or role.
 * Bootstrap is permanently closed after the first user is created.
 */
router.post("/bootstrap-admin", async (req, res, next) => {
  try {
    if (!env.BOOTSTRAP_SECRET) {
      return res.status(503).json({
        success: false,
        error: {
          code: "BOOTSTRAP_DISABLED",
          message: "Admin bootstrap is not configured."
        }
      });
    }

    const suppliedSecret = req.header("x-bootstrap-secret");

    if (!constantTimeSecretMatch(suppliedSecret, env.BOOTSTRAP_SECRET)) {
      return res.status(401).json({
        success: false,
        error: {
          code: "INVALID_BOOTSTRAP_SECRET",
          message: "Bootstrap authorization failed."
        }
      });
    }

    const parsed = bootstrapSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues
        }
      });
    }

    const organization = await prisma.organization.findUnique({
      where: {
        slug: "enterprisex-demo"
      }
    });

    if (!organization) {
      return res.status(404).json({
        success: false,
        error: {
          code: "ORGANIZATION_NOT_FOUND",
          message: "Bootstrap organization was not found."
        }
      });
    }

    const passwordHash = await bcrypt.hash(
      parsed.data.password,
      12
    );

    const user = await prisma.$transaction(
      async (tx) => {
        const count = await tx.user.count({
          where: {
            organizationId: organization.id
          }
        });

        if (count > 0) {
          return null;
        }

        return tx.user.create({
          data: {
            organizationId: organization.id,
            email: parsed.data.email.toLowerCase(),
            name: parsed.data.name,
            passwordHash,
            role: UserRole.ADMIN,
            status: UserStatus.ACTIVE
          }
        });
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable
      }
    );

    if (!user) {
      return res.status(409).json({
        success: false,
        error: {
          code: "BOOTSTRAP_ALREADY_COMPLETED",
          message: "An organization administrator already exists."
        }
      });
    }

    await writeAudit(
      organization.id,
      user.id,
      "ADMIN_BOOTSTRAPPED",
      user.id,
      req
    );

    const session = await createSession(user, req);

    return res.status(201).json({
      success: true,
      data: {
        user: safeUser(user),
        ...session
      }
    });
  } catch (error) {
    return next(error);
  }
});

/*
 * LOGIN
 */
router.post("/login", async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues
        }
      });
    }

    const organization = await prisma.organization.findUnique({
      where: {
        slug: parsed.data.organizationSlug
      }
    });

    if (!organization) {
      return res.status(401).json({
        success: false,
        error: {
          code: "INVALID_CREDENTIALS",
          message: "Invalid organization or credentials."
        }
      });
    }

    const user = await prisma.user.findFirst({
      where: {
        organizationId: organization.id,
        email: parsed.data.email.toLowerCase()
      }
    });

    if (!user) {
      await writeAudit(
        organization.id,
        null,
        "AUTH_LOGIN_FAILED",
        null,
        req
      );

      return res.status(401).json({
        success: false,
        error: {
          code: "INVALID_CREDENTIALS",
          message: "Invalid organization or credentials."
        }
      });
    }

    const passwordMatches = await bcrypt.compare(
      parsed.data.password,
      user.passwordHash
    );

    if (!passwordMatches) {
      await writeAudit(
        organization.id,
        user.id,
        "AUTH_LOGIN_FAILED",
        user.id,
        req
      );

      return res.status(401).json({
        success: false,
        error: {
          code: "INVALID_CREDENTIALS",
          message: "Invalid organization or credentials."
        }
      });
    }

    if (user.status !== UserStatus.ACTIVE) {
      return res.status(403).json({
        success: false,
        error: {
          code: "ACCOUNT_INACTIVE",
          message: "This account is not active."
        }
      });
    }

    await prisma.user.update({
      where: {
        id: user.id
      },
      data: {
        lastLoginAt: new Date()
      }
    });

    await writeAudit(
      organization.id,
      user.id,
      "AUTH_LOGIN_SUCCESS",
      user.id,
      req
    );

    const session = await createSession(user, req);

    return res.status(200).json({
      success: true,
      data: {
        user: safeUser(user),
        ...session
      }
    });
  } catch (error) {
    return next(error);
  }
});

/*
 * REFRESH TOKEN ROTATION
 *
 * Raw refresh tokens are never stored in PostgreSQL.
 * A consumed token cannot be reused.
 * Reuse of a revoked token revokes its entire token family.
 */
router.post("/refresh", async (req, res, next) => {
  try {
    const parsed = refreshSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues
        }
      });
    }

    const tokenHash = hashToken(parsed.data.refreshToken);

    const existing = await prisma.refreshToken.findUnique({
      where: {
        tokenHash
      },
      include: {
        user: true
      }
    });

    if (!existing) {
      return res.status(401).json({
        success: false,
        error: {
          code: "INVALID_REFRESH_TOKEN",
          message: "Refresh token is invalid."
        }
      });
    }

    const now = new Date();

    if (existing.revokedAt || existing.expiresAt <= now) {
      await prisma.refreshToken.updateMany({
        where: {
          familyId: existing.familyId,
          revokedAt: null
        },
        data: {
          revokedAt: now
        }
      });

      return res.status(401).json({
        success: false,
        error: {
          code: "REFRESH_TOKEN_REUSED_OR_EXPIRED",
          message: "Refresh token is expired or has already been used."
        }
      });
    }

    if (existing.user.status !== UserStatus.ACTIVE) {
      return res.status(401).json({
        success: false,
        error: {
          code: "ACCOUNT_UNAVAILABLE",
          message: "User account is unavailable."
        }
      });
    }

    const nextRawToken = generateRefreshToken();
    const nextTokenId = randomUUID();
    const nextTokenHash = hashToken(nextRawToken);

    const rotated = await prisma.$transaction(async (tx) => {
      const claimed = await tx.refreshToken.updateMany({
        where: {
          id: existing.id,
          revokedAt: null,
          expiresAt: {
            gt: now
          }
        },
        data: {
          revokedAt: now,
          replacedByTokenId: nextTokenId
        }
      });

      if (claimed.count !== 1) {
        return false;
      }

      await tx.refreshToken.create({
        data: {
          id: nextTokenId,
          userId: existing.userId,
          tokenHash: nextTokenHash,
          familyId: existing.familyId,
          expiresAt: refreshExpiry(),
          ipAddress: req.ip ?? null,
          userAgent: req.get("user-agent") ?? null
        }
      });

      await tx.auditLog.create({
        data: {
          organizationId: existing.user.organizationId,
          actorId: existing.userId,
          action: "AUTH_REFRESH_ROTATED",
          resourceType: "RefreshToken",
          resourceId: existing.id,
          ipAddress: req.ip ?? null,
          userAgent: req.get("user-agent") ?? null
        }
      });

      return true;
    });

    if (!rotated) {
      await prisma.refreshToken.updateMany({
        where: {
          familyId: existing.familyId,
          revokedAt: null
        },
        data: {
          revokedAt: new Date()
        }
      });

      return res.status(401).json({
        success: false,
        error: {
          code: "REFRESH_TOKEN_REPLAY",
          message: "Refresh token reuse detected."
        }
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        accessToken: createAccessToken(existing.user),
        refreshToken: nextRawToken,
        tokenType: "Bearer",
        expiresIn: 900
      }
    });
  } catch (error) {
    return next(error);
  }
});

/*
 * LOGOUT
 */
router.post("/logout", async (req, res, next) => {
  try {
    const parsed = refreshSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues
        }
      });
    }

    const tokenHash = hashToken(parsed.data.refreshToken);

    const existing = await prisma.refreshToken.findUnique({
      where: {
        tokenHash
      }
    });

    if (existing && !existing.revokedAt) {
      await prisma.refreshToken.update({
        where: {
          id: existing.id
        },
        data: {
          revokedAt: new Date()
        }
      });

      await prisma.auditLog.create({
        data: {
          organizationId: (
            await prisma.user.findUniqueOrThrow({
              where: {
                id: existing.userId
              },
              select: {
                organizationId: true
              }
            })
          ).organizationId,
          actorId: existing.userId,
          action: "AUTH_LOGOUT",
          resourceType: "RefreshToken",
          resourceId: existing.id,
          ipAddress: req.ip ?? null,
          userAgent: req.get("user-agent") ?? null
        }
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        message: "Logout completed."
      }
    });
  } catch (error) {
    return next(error);
  }
});

/*
 * CURRENT USER
 */
router.get("/me", requireAuth, (req, res) => {
  const user = res.locals.auth as AuthenticatedUser;

  return res.status(200).json({
    success: true,
    data: {
      user: safeUser(user)
    }
  });
});

/*
 * ADMIN-ONLY USER CREATION
 *
 * organizationId is taken from the authenticated administrator,
 * never from the request body.
 */
router.post(
  "/users",
  requireAuth,
  requireRoles(UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const parsed = createUserSchema.safeParse(req.body);

      if (!parsed.success) {
        return res.status(400).json({
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.issues
          }
        });
      }

      const actor = res.locals.auth as AuthenticatedUser;

      const passwordHash = await bcrypt.hash(
        parsed.data.password,
        12
      );

      const user = await prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            organizationId: actor.organizationId,
            email: parsed.data.email.toLowerCase(),
            name: parsed.data.name,
            passwordHash,
            role: parsed.data.role,
            status: UserStatus.ACTIVE
          }
        });

        await tx.auditLog.create({
          data: {
            organizationId: actor.organizationId,
            actorId: actor.id,
            action: "USER_CREATED",
            resourceType: "User",
            resourceId: created.id,
            after: {
              email: created.email,
              role: created.role,
              status: created.status
            },
            ipAddress: req.ip ?? null,
            userAgent: req.get("user-agent") ?? null
          }
        });

        return created;
      });

      return res.status(201).json({
        success: true,
        data: {
          user: safeUser(user)
        }
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        return res.status(409).json({
          success: false,
          error: {
            code: "USER_ALREADY_EXISTS",
            message: "A user with this email already exists."
          }
        });
      }

      return next(error);
    }
  }
);

export { router as authRouter };

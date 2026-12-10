import { Router, Request, Response, NextFunction } from "express";
import { StockMovementType, UserRole } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRoles, AuthenticatedUser } from "../middleware/auth";

const router = Router();
router.use(requireAuth);

const warehouseRoles = [
  UserRole.ADMIN,
  UserRole.WAREHOUSE_OPERATOR
];

function user(res: Response): AuthenticatedUser {
  return res.locals.auth as AuthenticatedUser;
}

function wrap(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    void handler(req, res, next).catch(next);
  };
}

router.get(
  "/products",
  requireRoles(...warehouseRoles, UserRole.PROCUREMENT_OFFICER, UserRole.SALES_USER),
  wrap(async (req, res) => {
    const current = user(res);
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";

    const products = await prisma.product.findMany({
      where: {
        organizationId: current.organizationId,
        isActive: true,
        ...(search ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { sku: { contains: search, mode: "insensitive" } }
          ]
        } : {})
      },
      orderBy: { name: "asc" },
      take: 200
    });

    res.json({ success: true, data: products });
  })
);

router.get(
  "/warehouses",
  requireRoles(...warehouseRoles, UserRole.PROCUREMENT_OFFICER),
  wrap(async (_req, res) => {
    const current = user(res);

    const warehouses = await prisma.warehouse.findMany({
      where: {
        organizationId: current.organizationId,
        isActive: true
      },
      orderBy: { name: "asc" }
    });

    res.json({ success: true, data: warehouses });
  })
);

router.get(
  "/movements",
  requireRoles(...warehouseRoles, UserRole.FINANCE_OFFICER),
  wrap(async (req, res) => {
    const current = user(res);

    const movements = await prisma.stockMovement.findMany({
      where: {
        organizationId: current.organizationId,
        ...(typeof req.query.productId === "string"
          ? { productId: req.query.productId }
          : {}),
        ...(typeof req.query.warehouseId === "string"
          ? { warehouseId: req.query.warehouseId }
          : {})
      },
      include: {
        product: { select: { id: true, sku: true, name: true, unit: true } },
        warehouse: { select: { id: true, code: true, name: true } }
      },
      orderBy: { occurredAt: "desc" },
      take: 300
    });

    res.json({ success: true, data: movements });
  })
);

router.get(
  "/stock",
  requireRoles(...warehouseRoles, UserRole.FINANCE_OFFICER, UserRole.PROCUREMENT_OFFICER),
  wrap(async (req, res) => {
    const current = user(res);

    const movements = await prisma.stockMovement.findMany({
      where: {
        organizationId: current.organizationId,
        ...(typeof req.query.warehouseId === "string"
          ? { warehouseId: req.query.warehouseId }
          : {}),
        ...(typeof req.query.productId === "string"
          ? { productId: req.query.productId }
          : {})
      },
      include: {
        product: {
          select: {
            id: true,
            sku: true,
            name: true,
            unit: true,
            costPrice: true,
            reorderLevel: true
          }
        },
        warehouse: {
          select: { id: true, code: true, name: true }
        }
      },
      orderBy: { occurredAt: "asc" },
      take: 10000
    });

    const balances = new Map<string, {
      product: typeof movements[number]["product"];
      warehouse: typeof movements[number]["warehouse"];
      quantity: number;
      movementCount: number;
    }>();

    for (const movement of movements) {
      const key = `${movement.productId}:${movement.warehouseId}`;
      const existing = balances.get(key);

      const quantity = Number(movement.quantity);
      const signed = movement.type === StockMovementType.INBOUND
        ? quantity
        : movement.type === StockMovementType.OUTBOUND
          ? -quantity
          : movement.type === StockMovementType.ADJUSTMENT
            ? quantity
            : 0;

      if (existing) {
        existing.quantity += signed;
        existing.movementCount += 1;
      } else {
        balances.set(key, {
          product: movement.product,
          warehouse: movement.warehouse,
          quantity: signed,
          movementCount: 1
        });
      }
    }

    const data = [...balances.values()].map(item => ({
      product: item.product,
      warehouse: item.warehouse,
      quantity: Number(item.quantity.toFixed(4)),
      movementCount: item.movementCount,
      reorderLevel: Number(item.product.reorderLevel),
      belowReorderLevel: item.quantity < Number(item.product.reorderLevel)
    }));

    res.json({ success: true, data });
  })
);

router.post(
  "/adjustments",
  requireRoles(...warehouseRoles),
  wrap(async (req, res) => {
    const current = user(res);

    const schema = z.object({
      productId: z.string().uuid(),
      warehouseId: z.string().uuid(),
      quantity: z.number().finite().refine(value => value !== 0),
      unitCost: z.number().finite().min(0).optional(),
      notes: z.string().trim().min(3).max(500)
    });

    const input = schema.parse(req.body);
    const idempotencyKey = req.header("Idempotency-Key")?.trim();

    if (!idempotencyKey || idempotencyKey.length > 200) {
      return res.status(400).json({
        success: false,
        error: {
          code: "IDEMPOTENCY_KEY_REQUIRED",
          message: "Provide a valid Idempotency-Key header."
        }
      });
    }

    const existing = await prisma.stockMovement.findFirst({
      where: {
        organizationId: current.organizationId,
        idempotencyKey
      }
    });

    if (existing) {
      return res.json({ success: true, data: existing, idempotentReplay: true });
    }

    const [product, warehouse] = await Promise.all([
      prisma.product.findFirst({
        where: {
          id: input.productId,
          organizationId: current.organizationId,
          isActive: true
        }
      }),
      prisma.warehouse.findFirst({
        where: {
          id: input.warehouseId,
          organizationId: current.organizationId,
          isActive: true
        }
      })
    ]);

    if (!product || !warehouse) {
      return res.status(400).json({
        success: false,
        error: {
          code: "INVALID_INVENTORY_REFERENCE",
          message: "Product or warehouse is unavailable in this organization."
        }
      });
    }

    const movement = await prisma.stockMovement.create({
      data: {
        organizationId: current.organizationId,
        productId: product.id,
        warehouseId: warehouse.id,
        type: StockMovementType.ADJUSTMENT,
        quantity: input.quantity.toFixed(4),
        unitCost: input.unitCost?.toFixed(4),
        sourceType: "MANUAL_ADJUSTMENT",
        sourceId: idempotencyKey,
        idempotencyKey,
        notes: input.notes
      }
    });

    res.status(201).json({ success: true, data: movement });
  })
);

router.get(
  "/summary",
  requireRoles(...warehouseRoles, UserRole.FINANCE_OFFICER, UserRole.PROCUREMENT_OFFICER),
  wrap(async (_req, res) => {
    const current = user(res);

    const [products, warehouses, movementCount, movements] = await Promise.all([
      prisma.product.count({
        where: { organizationId: current.organizationId, isActive: true }
      }),
      prisma.warehouse.count({
        where: { organizationId: current.organizationId, isActive: true }
      }),
      prisma.stockMovement.count({
        where: { organizationId: current.organizationId }
      }),
      prisma.stockMovement.findMany({
        where: { organizationId: current.organizationId },
        select: { type: true, quantity: true },
        take: 10000
      })
    ]);

    let inbound = 0;
    let outbound = 0;

    for (const movement of movements) {
      if (movement.type === StockMovementType.INBOUND) inbound += Number(movement.quantity);
      if (movement.type === StockMovementType.OUTBOUND) outbound += Number(movement.quantity);
    }

    res.json({
      success: true,
      data: {
        activeProducts: products,
        activeWarehouses: warehouses,
        movementCount,
        inboundQuantity: Number(inbound.toFixed(4)),
        outboundQuantity: Number(outbound.toFixed(4))
      }
    });
  })
);

export { router as inventoryRouter };

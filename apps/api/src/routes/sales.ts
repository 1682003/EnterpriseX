import { Router, Request, Response, NextFunction } from "express";
import { SalesOrderStatus, UserRole } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRoles, AuthenticatedUser } from "../middleware/auth";

const router = Router();
router.use(requireAuth);

const salesRoles = [
  UserRole.ADMIN,
  UserRole.SALES_USER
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

const orderSchema = z.object({
  number: z.string().trim().min(1).max(50),
  customerId: z.string().uuid(),
  requiredDate: z.coerce.date().optional(),
  notes: z.string().trim().max(1000).optional(),
  lines: z.array(z.object({
    productId: z.string().uuid(),
    quantity: z.number().finite().positive(),
    unitPrice: z.number().finite().min(0),
    taxRate: z.number().finite().min(0).max(100).default(0)
  })).min(1).max(100)
});

router.get(
  "/customers",
  requireRoles(...salesRoles, UserRole.FINANCE_OFFICER),
  wrap(async (_req, res) => {
    const current = user(res);

    const customers = await prisma.customer.findMany({
      where: {
        organizationId: current.organizationId,
        isActive: true
      },
      orderBy: { name: "asc" },
      take: 300
    });

    res.json({ success: true, data: customers });
  })
);

router.get(
  "/orders",
  requireRoles(...salesRoles, UserRole.FINANCE_OFFICER),
  wrap(async (req, res) => {
    const current = user(res);
    const status = req.query.status;

    const orders = await prisma.salesOrder.findMany({
      where: {
        organizationId: current.organizationId,
        ...(typeof status === "string" &&
        Object.values(SalesOrderStatus).includes(status as SalesOrderStatus)
          ? { status: status as SalesOrderStatus }
          : {})
      },
      include: {
        customer: { select: { id: true, code: true, name: true } },
        lines: {
          include: {
            product: { select: { id: true, sku: true, name: true, unit: true } }
          }
        },
        invoices: {
          select: { id: true, number: true, status: true, totalAmount: true }
        }
      },
      orderBy: { orderDate: "desc" },
      take: 200
    });

    res.json({ success: true, data: orders });
  })
);

router.post(
  "/orders",
  requireRoles(...salesRoles),
  wrap(async (req, res) => {
    const current = user(res);
    const input = orderSchema.parse(req.body);

    const customer = await prisma.customer.findFirst({
      where: {
        id: input.customerId,
        organizationId: current.organizationId,
        isActive: true
      }
    });

    if (!customer) {
      return res.status(400).json({
        success: false,
        error: { code: "INVALID_CUSTOMER", message: "Customer not found or inactive." }
      });
    }

    const productIds = [...new Set(input.lines.map(line => line.productId))];

    const products = await prisma.product.findMany({
      where: {
        id: { in: productIds },
        organizationId: current.organizationId,
        isActive: true
      },
      select: { id: true }
    });

    if (products.length !== productIds.length) {
      return res.status(400).json({
        success: false,
        error: { code: "INVALID_PRODUCT", message: "One or more products are invalid." }
      });
    }

    const calculated = input.lines.map(line => {
      const base = line.quantity * line.unitPrice;
      const tax = base * line.taxRate / 100;

      return {
        ...line,
        base,
        tax,
        lineTotal: (base + tax).toFixed(2)
      };
    });

    const subtotal = calculated.reduce((sum, line) => sum + line.base, 0);
    const taxAmount = calculated.reduce((sum, line) => sum + line.tax, 0);

    const order = await prisma.salesOrder.create({
      data: {
        organizationId: current.organizationId,
        customerId: customer.id,
        number: input.number,
        status: SalesOrderStatus.DRAFT,
        requiredDate: input.requiredDate,
        notes: input.notes,
        subtotal: subtotal.toFixed(2),
        taxAmount: taxAmount.toFixed(2),
        totalAmount: (subtotal + taxAmount).toFixed(2),
        lines: {
          create: calculated.map(line => ({
            productId: line.productId,
            quantity: line.quantity.toFixed(4),
            unitPrice: line.unitPrice.toFixed(4),
            taxRate: line.taxRate.toFixed(4),
            lineTotal: line.lineTotal
          }))
        }
      },
      include: {
        customer: true,
        lines: { include: { product: true } }
      }
    });

    res.status(201).json({ success: true, data: order });
  })
);

router.get(
  "/orders/:id",
  requireRoles(...salesRoles, UserRole.FINANCE_OFFICER),
  wrap(async (req, res) => {
    const current = user(res);

    const order = await prisma.salesOrder.findFirst({
      where: {
        id: String(req.params.id),
        organizationId: current.organizationId
      },
      include: {
        customer: true,
        lines: { include: { product: true } },
        invoices: true
      }
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        error: { code: "ORDER_NOT_FOUND", message: "Sales order not found." }
      });
    }

    res.json({ success: true, data: order });
  })
);

router.post(
  "/orders/:id/confirm",
  requireRoles(...salesRoles),
  wrap(async (req, res) => {
    const current = user(res);

    const result = await prisma.salesOrder.updateMany({
      where: {
        id: String(req.params.id),
        organizationId: current.organizationId,
        status: SalesOrderStatus.DRAFT
      },
      data: { status: SalesOrderStatus.CONFIRMED }
    });

    if (result.count !== 1) {
      return res.status(409).json({
        success: false,
        error: {
          code: "ORDER_NOT_CONFIRMABLE",
          message: "Sales order not found or is not in draft status."
        }
      });
    }

    const order = await prisma.salesOrder.findFirst({
      where: {
        id: String(req.params.id),
        organizationId: current.organizationId
      },
      include: {
        customer: true,
        lines: { include: { product: true } }
      }
    });

    res.json({ success: true, data: order });
  })
);

router.get(
  "/summary",
  requireRoles(...salesRoles, UserRole.FINANCE_OFFICER),
  wrap(async (_req, res) => {
    const current = user(res);

    const [totalOrders, draftOrders, confirmedOrders, fulfilledOrders, totals] =
      await Promise.all([
        prisma.salesOrder.count({
          where: { organizationId: current.organizationId }
        }),
        prisma.salesOrder.count({
          where: {
            organizationId: current.organizationId,
            status: SalesOrderStatus.DRAFT
          }
        }),
        prisma.salesOrder.count({
          where: {
            organizationId: current.organizationId,
            status: SalesOrderStatus.CONFIRMED
          }
        }),
        prisma.salesOrder.count({
          where: {
            organizationId: current.organizationId,
            status: SalesOrderStatus.FULFILLED
          }
        }),
        prisma.salesOrder.aggregate({
          where: {
            organizationId: current.organizationId,
            status: { not: SalesOrderStatus.CANCELLED }
          },
          _sum: { totalAmount: true }
        })
      ]);

    res.json({
      success: true,
      data: {
        totalOrders,
        draftOrders,
        confirmedOrders,
        fulfilledOrders,
        orderValue: Number(totals._sum.totalAmount ?? 0)
      }
    });
  })
);

export { router as salesRouter };


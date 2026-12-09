import { Router } from "express";
import { z } from "zod";
import {
  Prisma,
  UserRole,
  PurchaseOrderStatus,
  GoodsReceiptStatus,
  ApprovalStatus,
  StockMovementType
} from "@prisma/client";
import { randomUUID } from "node:crypto";

import { prisma } from "../lib/prisma";
import { AppError } from "../middleware/error-handler";
import {
  requireAuth,
  requireRoles,
  type AuthenticatedUser
} from "../middleware/auth";

const router = Router();

router.use(requireAuth);

const procurementRoles = [
  UserRole.ADMIN,
  UserRole.PROCUREMENT_OFFICER
];

const approvalRoles = [
  UserRole.ADMIN,
  UserRole.DEPARTMENT_MANAGER,
  UserRole.FINANCE_OFFICER
];

const warehouseRoles = [
  UserRole.ADMIN,
  UserRole.WAREHOUSE_OPERATOR
];

function currentUser(res: any): AuthenticatedUser {
  return res.locals.auth as AuthenticatedUser;
}

function audit(
  tx: Prisma.TransactionClient,
  input: {
    organizationId: string;
    actorId: string;
    action: string;
    resourceType: string;
    resourceId: string;
    before?: Prisma.InputJsonValue;
    after?: Prisma.InputJsonValue;
  }
) {
  return tx.auditLog.create({
    data: {
      organizationId: input.organizationId,
      actorId: input.actorId,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      before: input.before,
      after: input.after
    }
  });
}

const purchaseOrderSchema = z.object({
  vendorId: z.string().uuid(),
  number: z.string().trim().min(2).max(50).optional(),
  expectedDate: z.string().datetime().optional(),
  notes: z.string().max(2000).optional(),
  lines: z.array(
    z.object({
      productId: z.string().uuid(),
      description: z.string().max(500).optional(),
      quantity: z.number().positive().finite(),
      unitPrice: z.number().nonnegative().finite(),
      taxRate: z.number().min(0).max(100).default(0)
    })
  ).min(1).max(100)
});

const decisionSchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]),
  note: z.string().max(2000).optional()
});

const receiptSchema = z.object({
  warehouseId: z.string().uuid(),
  number: z.string().trim().min(2).max(50).optional(),
  notes: z.string().max(2000).optional(),
  lines: z.array(
    z.object({
      purchaseOrderLineId: z.string().uuid(),
      quantity: z.number().positive().finite()
    })
  ).min(1).max(100)
});

function generateNumber(prefix: string) {
  return `${prefix}-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

/*
 * GET /api/v1/workflows
 * Organization-scoped purchase-to-pay dashboard.
 */

/*
 * PROCUREMENT CATALOG
 * Organization-scoped vendors, products and warehouses.
 */
router.get("/catalog", async (_req, res, next) => {
  try {
    const user = res.locals.auth as AuthenticatedUser;

    const [vendors, products, warehouses] = await Promise.all([
      prisma.vendor.findMany({
        where: {
          organizationId: user.organizationId,
          isActive: true
        },
        select: {
          id: true,
          code: true,
          name: true,
          paymentTerms: true
        },
        orderBy: { name: "asc" }
      }),
      prisma.product.findMany({
        where: {
          organizationId: user.organizationId,
          isActive: true
        },
        select: {
          id: true,
          sku: true,
          name: true,
          unit: true,
          costPrice: true,
          sellingPrice: true
        },
        orderBy: { name: "asc" }
      }),
      prisma.warehouse.findMany({
        where: {
          organizationId: user.organizationId,
          isActive: true
        },
        select: {
          id: true,
          code: true,
          name: true
        },
        orderBy: { name: "asc" }
      })
    ]);

    return res.status(200).json({
      success: true,
      data: { vendors, products, warehouses }
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const user = currentUser(res);

    const [orders, pendingApprovals, recentReceipts] =
      await Promise.all([
        prisma.purchaseOrder.findMany({
          where: {
            organizationId: user.organizationId
          },
          include: {
            vendor: {
              select: {
                id: true,
                name: true,
                code: true
              }
            },
            lines: true,
            goodsReceipts: {
              select: {
                id: true,
                number: true,
                status: true,
                receivedAt: true
              }
            }
          },
          orderBy: {
            createdAt: "desc"
          },
          take: 100
        }),

        prisma.approvalRequest.count({
          where: {
            organizationId: user.organizationId,
            status: ApprovalStatus.PENDING,
            resourceType: "PURCHASE_ORDER"
          }
        }),

        prisma.goodsReceipt.findMany({
          where: {
            organizationId: user.organizationId
          },
          include: {
            warehouse: {
              select: {
                id: true,
                name: true,
                code: true
              }
            },
            purchaseOrder: {
              select: {
                id: true,
                number: true
              }
            }
          },
          orderBy: {
            receivedAt: "desc"
          },
          take: 20
        })
      ]);

    const summary = {
      totalOrders: orders.length,
      draft: orders.filter(
        order => order.status === PurchaseOrderStatus.DRAFT
      ).length,
      pendingApproval: orders.filter(
        order => order.status === PurchaseOrderStatus.PENDING_APPROVAL
      ).length,
      approved: orders.filter(
        order => order.status === PurchaseOrderStatus.APPROVED
      ).length,
      partiallyReceived: orders.filter(
        order => order.status === PurchaseOrderStatus.PARTIALLY_RECEIVED
      ).length,
      received: orders.filter(
        order => order.status === PurchaseOrderStatus.RECEIVED
      ).length,
      pendingApprovals
    };

    res.json({
      success: true,
      data: {
        summary,
        purchaseOrders: orders,
        recentReceipts
      }
    });
  } catch (error) {
    next(error);
  }
});

/*
 * POST /api/v1/workflows
 * Create a purchase order.
 */
router.post(
  "/",
  requireRoles(...procurementRoles),
  async (req, res, next) => {
    try {
      const user = currentUser(res);
      const input = purchaseOrderSchema.parse(req.body);

      const result = await prisma.$transaction(async tx => {
        const vendor = await tx.vendor.findFirst({
          where: {
            id: input.vendorId,
            organizationId: user.organizationId,
            isActive: true
          }
        });

        if (!vendor) {
          throw new AppError(
            404,
            "VENDOR_NOT_FOUND",
            "Active vendor was not found in this organization."
          );
        }

        const productIds = [
          ...new Set(input.lines.map(line => line.productId))
        ];

        const products = await tx.product.findMany({
          where: {
            id: {
              in: productIds
            },
            organizationId: user.organizationId,
            isActive: true
          },
          select: {
            id: true,
            name: true,
            sku: true
          }
        });

        if (products.length !== productIds.length) {
          throw new AppError(
            400,
            "INVALID_PRODUCTS",
            "One or more products are unavailable in this organization."
          );
        }

        let subtotal = new Prisma.Decimal(0);
        let taxAmount = new Prisma.Decimal(0);

        const lines = input.lines.map(line => {
          const quantity = new Prisma.Decimal(String(line.quantity));
          const unitPrice = new Prisma.Decimal(String(line.unitPrice));
          const taxRate = new Prisma.Decimal(String(line.taxRate));

          const baseAmount = quantity.mul(unitPrice);
          const lineTax = baseAmount.mul(taxRate).div(100);
          const lineTotal = baseAmount.add(lineTax);

          subtotal = subtotal.add(baseAmount);
          taxAmount = taxAmount.add(lineTax);

          return {
            productId: line.productId,
            description: line.description,
            quantity,
            unitPrice,
            taxRate,
            lineTotal: lineTotal.toDecimalPlaces(2)
          };
        });

        const number = input.number ?? generateNumber("PO");

        const order = await tx.purchaseOrder.create({
          data: {
            organizationId: user.organizationId,
            vendorId: vendor.id,
            createdById: user.id,
            number,
            status: PurchaseOrderStatus.DRAFT,
            expectedDate: input.expectedDate
              ? new Date(input.expectedDate)
              : undefined,
            notes: input.notes,
            subtotal: subtotal.toDecimalPlaces(2),
            taxAmount: taxAmount.toDecimalPlaces(2),
            totalAmount: subtotal.add(taxAmount).toDecimalPlaces(2),
            lines: {
              create: lines
            }
          },
          include: {
            vendor: true,
            lines: true
          }
        });

        await audit(tx, {
          organizationId: user.organizationId,
          actorId: user.id,
          action: "PURCHASE_ORDER_CREATED",
          resourceType: "PURCHASE_ORDER",
          resourceId: order.id,
          after: {
            number: order.number,
            status: order.status,
            totalAmount: order.totalAmount.toString()
          }
        });

        return order;
      });

      res.status(201).json({
        success: true,
        data: result
      });
    } catch (error) {
      next(error);
    }
  }
);

/*
 * GET /api/v1/workflows/approvals/pending
 */
router.get("/approvals/pending", async (req, res, next) => {
  try {
    const user = currentUser(res);

    const approvals = await prisma.approvalRequest.findMany({
      where: {
        organizationId: user.organizationId,
        status: ApprovalStatus.PENDING,
        resourceType: "PURCHASE_ORDER"
      },
      include: {
        requestedBy: {
          select: {
            id: true,
            name: true,
            email: true
          }
        }
      },
      orderBy: {
        requestedAt: "asc"
      }
    });

    const orderIds = approvals.map(item => item.resourceId);

    const orders = await prisma.purchaseOrder.findMany({
      where: {
        organizationId: user.organizationId,
        id: {
          in: orderIds
        }
      },
      include: {
        vendor: true,
        lines: true
      }
    });

    const orderMap = new Map(
      orders.map(order => [order.id, order])
    );

    res.json({
      success: true,
      data: approvals.map(approval => ({
        ...approval,
        purchaseOrder: orderMap.get(approval.resourceId) ?? null
      }))
    });
  } catch (error) {
    next(error);
  }
});

/*
 * GET /api/v1/workflows/:id
 * Fetch one purchase order and its workflow history.
 */
router.get("/:id", async (req, res, next) => {
  try {
    const user = currentUser(res);

    const order = await prisma.purchaseOrder.findFirst({
      where: {
        id: String(req.params.id),
        organizationId: user.organizationId
      },
      include: {
        vendor: true,
        lines: {
          include: {
            product: true,
            goodsReceiptLines: {
              include: {
                goodsReceipt: true
              }
            }
          }
        },
        goodsReceipts: {
          include: {
            warehouse: true,
            lines: true
          },
          orderBy: {
            receivedAt: "desc"
          }
        }
      }
    });

    if (!order) {
      throw new AppError(
        404,
        "PURCHASE_ORDER_NOT_FOUND",
        "Purchase order was not found."
      );
    }

    const [approvals, auditLogs] = await Promise.all([
      prisma.approvalRequest.findMany({
        where: {
          organizationId: user.organizationId,
          resourceType: "PURCHASE_ORDER",
          resourceId: order.id
        },
        orderBy: {
          requestedAt: "desc"
        }
      }),

      prisma.auditLog.findMany({
        where: {
          organizationId: user.organizationId,
          resourceType: "PURCHASE_ORDER",
          resourceId: order.id
        },
        orderBy: {
          createdAt: "desc"
        },
        take: 50
      })
    ]);

    res.json({
      success: true,
      data: {
        purchaseOrder: order,
        approvals,
        auditLogs
      }
    });
  } catch (error) {
    next(error);
  }
});

/*
 * POST /api/v1/workflows/:id/submit
 * Submit a draft order for approval.
 */
router.post(
  "/:id/submit",
  requireRoles(...procurementRoles),
  async (req, res, next) => {
    try {
      const user = currentUser(res);

      const result = await prisma.$transaction(async tx => {
        const order = await tx.purchaseOrder.findFirst({
          where: {
            id: String(req.params.id),
            organizationId: user.organizationId
          },
          include: {
            lines: true
          }
        });

        if (!order) {
          throw new AppError(
            404,
            "PURCHASE_ORDER_NOT_FOUND",
            "Purchase order was not found."
          );
        }

        if (order.status !== PurchaseOrderStatus.DRAFT) {
          throw new AppError(
            409,
            "INVALID_WORKFLOW_TRANSITION",
            "Only draft purchase orders can be submitted."
          );
        }

        if (order.lines.length === 0) {
          throw new AppError(
            400,
            "EMPTY_PURCHASE_ORDER",
            "A purchase order must contain at least one line."
          );
        }

        const updated = await tx.purchaseOrder.update({
          where: {
            id: order.id
          },
          data: {
            status: PurchaseOrderStatus.PENDING_APPROVAL
          },
          include: {
            vendor: true,
            lines: true
          }
        });

        const approval = await tx.approvalRequest.create({
          data: {
            organizationId: user.organizationId,
            requestedById: user.id,
            resourceType: "PURCHASE_ORDER",
            resourceId: order.id,
            status: ApprovalStatus.PENDING,
            reason: "Purchase order approval required."
          }
        });

        await audit(tx, {
          organizationId: user.organizationId,
          actorId: user.id,
          action: "PURCHASE_ORDER_SUBMITTED",
          resourceType: "PURCHASE_ORDER",
          resourceId: order.id,
          before: {
            status: order.status
          },
          after: {
            status: updated.status,
            approvalId: approval.id
          }
        });

        return {
          purchaseOrder: updated,
          approval
        };
      });

      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      next(error);
    }
  }
);

/*
 * POST /api/v1/workflows/:id/decision
 * Approve or reject a purchase order.
 */
router.post(
  "/:id/decision",
  requireRoles(...approvalRoles),
  async (req, res, next) => {
    try {
      const user = currentUser(res);
      const input = decisionSchema.parse(req.body);

      const result = await prisma.$transaction(async tx => {
        const order = await tx.purchaseOrder.findFirst({
          where: {
            id: String(req.params.id),
            organizationId: user.organizationId
          }
        });

        if (!order) {
          throw new AppError(
            404,
            "PURCHASE_ORDER_NOT_FOUND",
            "Purchase order was not found."
          );
        }

        if (
          order.status !== PurchaseOrderStatus.PENDING_APPROVAL
        ) {
          throw new AppError(
            409,
            "INVALID_WORKFLOW_TRANSITION",
            "Only purchase orders awaiting approval can receive a decision."
          );
        }

        const approval = await tx.approvalRequest.findFirst({
          where: {
            organizationId: user.organizationId,
            resourceType: "PURCHASE_ORDER",
            resourceId: order.id,
            status: ApprovalStatus.PENDING
          },
          orderBy: {
            requestedAt: "desc"
          }
        });

        if (!approval) {
          throw new AppError(
            409,
            "APPROVAL_NOT_FOUND",
            "No pending approval request exists for this order."
          );
        }

        if (approval.requestedById === user.id) {
          throw new AppError(
            403,
            "SELF_APPROVAL_NOT_ALLOWED",
            "The requester cannot approve or reject their own purchase order."
          );
        }

        const approved = input.action === "APPROVE";

        const updatedOrder = await tx.purchaseOrder.update({
          where: {
            id: order.id
          },
          data: {
            status: approved
              ? PurchaseOrderStatus.APPROVED
              : PurchaseOrderStatus.CANCELLED
          }
        });

        const updatedApproval = await tx.approvalRequest.update({
          where: {
            id: approval.id
          },
          data: {
            status: approved
              ? ApprovalStatus.APPROVED
              : ApprovalStatus.REJECTED,
            decidedById: user.id,
            decidedAt: new Date(),
            decisionNote: input.note
          }
        });

        await audit(tx, {
          organizationId: user.organizationId,
          actorId: user.id,
          action: approved
            ? "PURCHASE_ORDER_APPROVED"
            : "PURCHASE_ORDER_REJECTED",
          resourceType: "PURCHASE_ORDER",
          resourceId: order.id,
          before: {
            status: order.status,
            approvalStatus: approval.status
          },
          after: {
            status: updatedOrder.status,
            approvalStatus: updatedApproval.status,
            decisionNote: input.note ?? null
          }
        });

        return {
          purchaseOrder: updatedOrder,
          approval: updatedApproval
        };
      });

      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      next(error);
    }
  }
);

/*
 * POST /api/v1/workflows/:id/receipts
 *
 * Complete goods receipt:
 * - validate approved purchase order
 * - prevent over-receiving
 * - create receipt and receipt lines
 * - update PO received quantities
 * - create inbound stock movements
 * - update PO status
 * - write audit log
 *
 * Everything runs in one serializable transaction.
 */
router.post(
  "/:id/receipts",
  requireRoles(...warehouseRoles),
  async (req, res, next) => {
    try {
      const user = currentUser(res);
      const input = receiptSchema.parse(req.body);
      const idempotencyKey = req.header("idempotency-key");

      const result = await prisma.$transaction(
        async tx => {
          const order = await tx.purchaseOrder.findFirst({
            where: {
              id: String(req.params.id),
              organizationId: user.organizationId
            },
            include: {
              lines: true
            }
          });

          if (!order) {
            throw new AppError(
              404,
              "PURCHASE_ORDER_NOT_FOUND",
              "Purchase order was not found."
            );
          }

          if (
            order.status !== PurchaseOrderStatus.APPROVED &&
            order.status !== PurchaseOrderStatus.PARTIALLY_RECEIVED
          ) {
            throw new AppError(
              409,
              "PURCHASE_ORDER_NOT_RECEIVABLE",
              "Only approved or partially received purchase orders can receive goods."
            );
          }

          const warehouse = await tx.warehouse.findFirst({
            where: {
              id: input.warehouseId,
              organizationId: user.organizationId,
              isActive: true
            }
          });

          if (!warehouse) {
            throw new AppError(
              404,
              "WAREHOUSE_NOT_FOUND",
              "Active warehouse was not found."
            );
          }

          if (idempotencyKey) {
            const existing = await tx.stockMovement.findFirst({
              where: {
                organizationId: user.organizationId,
idempotencyKey: { startsWith: `${idempotencyKey}:` }
              }
            });

            if (existing) {
              throw new AppError(
                409,
                "DUPLICATE_RECEIPT_REQUEST",
                "This idempotency key has already been processed."
              );
            }
          }

          const orderLineMap = new Map(
            order.lines.map(line => [line.id, line])
          );

          const requestedIds = input.lines.map(
            line => line.purchaseOrderLineId
          );

          if (new Set(requestedIds).size !== requestedIds.length) {
            throw new AppError(
              400,
              "DUPLICATE_RECEIPT_LINES",
              "A purchase order line can appear only once in a receipt."
            );
          }

          const receiptLines = input.lines.map(line => {
            const orderLine = orderLineMap.get(
              line.purchaseOrderLineId
            );

            if (!orderLine) {
              throw new AppError(
                400,
                "INVALID_PURCHASE_ORDER_LINE",
                "A receipt line does not belong to this purchase order."
              );
            }

            const quantity = new Prisma.Decimal(
              String(line.quantity)
            );

            const remaining = orderLine.quantity.sub(
              orderLine.receivedQty
            );

            if (quantity.gt(remaining)) {
              throw new AppError(
                409,
                "OVER_RECEIPT_NOT_ALLOWED",
                `Receipt quantity exceeds the remaining quantity for product ${orderLine.productId}.`
              );
            }

            return {
              orderLine,
              quantity
            };
          });

          const receiptNumber =
            input.number ?? generateNumber("GRN");

          const receipt = await tx.goodsReceipt.create({
            data: {
              organizationId: user.organizationId,
              purchaseOrderId: order.id,
              warehouseId: warehouse.id,
              number: receiptNumber,
              status: GoodsReceiptStatus.COMPLETED,
              notes: input.notes,
              lines: {
                create: receiptLines.map(item => ({
                  productId: item.orderLine.productId,
                  purchaseOrderLineId: item.orderLine.id,
                  quantity: item.quantity,
                  unitCost: item.orderLine.unitPrice
                }))
              }
            },
            include: {
              lines: true,
              warehouse: true
            }
          });

          for (const item of receiptLines) {
            const updatedLine = await tx.purchaseOrderLine.update({
              where: {
                id: item.orderLine.id
              },
              data: {
                receivedQty: {
                  increment: item.quantity
                }
              }
            });

            const movementKey = idempotencyKey
              ? `${idempotencyKey}:${item.orderLine.id}`
              : randomUUID();

            await tx.stockMovement.create({
              data: {
                organizationId: user.organizationId,
                productId: item.orderLine.productId,
                warehouseId: warehouse.id,
                type: StockMovementType.INBOUND,
                quantity: item.quantity,
                unitCost: item.orderLine.unitPrice,
                sourceType: "GOODS_RECEIPT",
                sourceId: receipt.id,
                idempotencyKey: movementKey,
                notes: `Goods receipt ${receipt.number}`
              }
            });

            if (
              updatedLine.receivedQty.gt(updatedLine.quantity)
            ) {
              throw new AppError(
                409,
                "OVER_RECEIPT_NOT_ALLOWED",
                "Received quantity cannot exceed ordered quantity."
              );
            }
          }

          const refreshedLines = await tx.purchaseOrderLine.findMany({
            where: {
              purchaseOrderId: order.id
            }
          });

          const allReceived = refreshedLines.every(
            line => line.receivedQty.gte(line.quantity)
          );

          const updatedOrder = await tx.purchaseOrder.update({
            where: {
              id: order.id
            },
            data: {
              status: allReceived
                ? PurchaseOrderStatus.RECEIVED
                : PurchaseOrderStatus.PARTIALLY_RECEIVED
            }
          });

          await audit(tx, {
            organizationId: user.organizationId,
            actorId: user.id,
            action: "GOODS_RECEIPT_COMPLETED",
            resourceType: "PURCHASE_ORDER",
            resourceId: order.id,
            before: {
              status: order.status
            },
            after: {
              status: updatedOrder.status,
              receiptId: receipt.id,
              receiptNumber: receipt.number,
              warehouseId: warehouse.id
            }
          });

          return {
            receipt,
            purchaseOrder: updatedOrder
          };
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable
        }
      );

      res.status(201).json({
        success: true,
        data: result
      });
    } catch (error) {
      next(error);
    }
  }
);

/*
 * GET /api/v1/workflows/:id/assistant
 *
 * Deterministic workflow assistant.
 * It recommends actions but never performs them automatically.
 */
router.get("/:id/assistant", async (req, res, next) => {
  try {
    const user = currentUser(res);

    const order = await prisma.purchaseOrder.findFirst({
      where: {
        id: String(req.params.id),
        organizationId: user.organizationId
      },
      include: {
        vendor: true,
        lines: {
          include: {
            product: true
          }
        }
      }
    });

    if (!order) {
      throw new AppError(
        404,
        "PURCHASE_ORDER_NOT_FOUND",
        "Purchase order was not found."
      );
    }

    let recommendation: string;
    let nextAction: string;
    let eligibleRoles: UserRole[] = [];

    switch (order.status) {
      case PurchaseOrderStatus.DRAFT:
        recommendation =
          "Review vendor, products, quantities and prices before submitting this order.";
        nextAction = "SUBMIT_FOR_APPROVAL";
        eligibleRoles = procurementRoles;
        break;

      case PurchaseOrderStatus.PENDING_APPROVAL:
        recommendation =
          "This order is awaiting an authorized approver's decision.";
        nextAction = "APPROVE_OR_REJECT";
        eligibleRoles = approvalRoles;
        break;

      case PurchaseOrderStatus.APPROVED:
        recommendation =
          "The order is approved. Warehouse staff can record incoming goods.";
        nextAction = "CREATE_GOODS_RECEIPT";
        eligibleRoles = warehouseRoles;
        break;

      case PurchaseOrderStatus.PARTIALLY_RECEIVED:
        recommendation =
          "Some goods have arrived. Verify remaining quantities before recording another receipt.";
        nextAction = "RECEIVE_REMAINING_GOODS";
        eligibleRoles = warehouseRoles;
        break;

      case PurchaseOrderStatus.RECEIVED:
        recommendation =
          "All ordered quantities have been received. Review inventory movements and close the procurement workflow.";
        nextAction = "REVIEW_COMPLETED_WORKFLOW";
        break;

      case PurchaseOrderStatus.CANCELLED:
        recommendation =
          "This order is cancelled. No further receipt or approval action is allowed.";
        nextAction = "NO_ACTION";
        break;

      default:
        recommendation = "Review the purchase order status.";
        nextAction = "MANUAL_REVIEW";
    }

    const outstandingLines = order.lines.map(line => ({
      productId: line.productId,
      productName: line.product.name,
      orderedQuantity: line.quantity.toString(),
      receivedQuantity: line.receivedQty.toString(),
      remainingQuantity: line.quantity
        .sub(line.receivedQty)
        .toString()
    }));

    res.json({
      success: true,
      data: {
        assistant: "EnterpriseX Deterministic Workflow Assistant",
        provider: "rule-based",
        automatedExecution: false,
        purchaseOrderId: order.id,
        purchaseOrderNumber: order.number,
        currentStatus: order.status,
        recommendation,
        nextAction,
        eligibleRoles,
        outstandingLines
      }
    });
  } catch (error) {
    next(error);
  }
});

export const workflowsRouter = router;


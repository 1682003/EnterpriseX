import express, { type Request, type Response, type NextFunction } from "express";
import { randomUUID, createHash, createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, writeFile, readFile, unlink } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { Prisma } from "@prisma/client";

import { prisma } from "../lib/prisma";
import { requireAuth, requireRoles, type AuthenticatedUser } from "../middleware/auth";
import { AppError } from "../middleware/error-handler";

export const integrationsRouter = express.Router();

integrationsRouter.use(requireAuth);

function auth(res: Response): AuthenticatedUser {
  const user = res.locals.auth as AuthenticatedUser | undefined;
  if (!user) throw new AppError(401, "AUTHENTICATION_REQUIRED", "Login required.");
  return user;
}

function asyncRoute(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

const procurementRoles = ["ADMIN", "PROCUREMENT_OFFICER"] as const;
const financeRoles = ["ADMIN", "FINANCE_OFFICER"] as const;
const warehouseRoles = ["ADMIN", "WAREHOUSE_OPERATOR"] as const;
const adminRoles = ["ADMIN"] as const;

const storageRoot = path.resolve(process.cwd(), "var", "integration-documents");

const emailSchema = z.object({
  recipient: z.string().email().max(254),
  subject: z.string().min(1).max(200),
  template: z.string().min(1).max(80),
  payload: z.record(z.string(), z.unknown()).default({})
});

const documentSchema = z.object({
  fileName: z.string().min(1).max(180),
  mimeType: z.enum([
    "application/pdf",
    "image/png",
    "image/jpeg",
    "text/plain",
    "text/csv"
  ]),
  category: z.string().min(1).max(60).default("GENERAL"),
  contentBase64: z.string().min(1).max(900000)
});

const webhookSchema = z.object({
  eventId: z.string().min(1).max(160),
  eventType: z.string().min(1).max(120),
  payload: z.record(z.string(), z.unknown())
});

function csvEscape(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let quoted = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === '"' && quoted && line[i + 1] === '"') {
      current += '"';
      i++;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      result.push(current);
      current = "";
    } else {
      current += char;
    }
  }

  if (quoted) throw new AppError(400, "INVALID_CSV", "Unclosed CSV quotation.");

  result.push(current);
  return result;
}

integrationsRouter.get("/catalog", (_req, res) => {
  res.json({
    success: true,
    data: {
      integrations: [
        { id: "email", provider: "mock", status: "AVAILABLE", capabilities: ["delivery-records", "retry"] },
        { id: "documents", provider: "local-filesystem", status: "AVAILABLE", capabilities: ["upload", "download", "organization-isolation"] },
        { id: "vendors", provider: "mock", status: "AVAILABLE", capabilities: ["synchronization", "sync-history"] },
        { id: "accounting", provider: "csv", status: "AVAILABLE", capabilities: ["purchase-order-export", "validated-import"] },
        { id: "webhooks", provider: "hmac-sha256", status: "AVAILABLE", capabilities: ["signature-verification", "deduplication"] }
      ]
    }
  });
});

// EMAIL: persisted mock delivery with retry support.
integrationsRouter.post(
  "/email/send",
  requireRoles(...procurementRoles, ...financeRoles),
  asyncRoute(async (req, res) => {
    const user = auth(res);
    const input = emailSchema.parse(req.body);

    const failed = input.recipient.toLowerCase().endsWith(".invalid");

    const delivery = await prisma.integrationDelivery.create({
      data: {
        organizationId: user.organizationId,
        recipient: input.recipient,
        subject: input.subject,
        template: input.template,
        payload: input.payload as Prisma.InputJsonValue,
        provider: "mock",
        status: failed ? "FAILED" : "SENT",
        attempts: 1,
        lastError: failed ? "Mock provider rejected the invalid test recipient." : null,
        sentAt: failed ? null : new Date()
      }
    });

    res.status(201).json({
      success: true,
      data: { delivery, provider: "mock", simulated: true }
    });
  })
);

integrationsRouter.get(
  "/email/deliveries",
  requireRoles(...procurementRoles, ...financeRoles),
  asyncRoute(async (_req, res) => {
    const user = auth(res);

    const deliveries = await prisma.integrationDelivery.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { createdAt: "desc" },
      take: 100
    });

    res.json({ success: true, data: { deliveries } });
  })
);

integrationsRouter.post(
  "/email/:id/retry",
  requireRoles(...procurementRoles, ...financeRoles),
  asyncRoute(async (req, res) => {
    const user = auth(res);

    const delivery = await prisma.integrationDelivery.findFirst({
      where: {
        id: String(req.params.id),
        organizationId: user.organizationId
      }
    });

    if (!delivery) throw new AppError(404, "DELIVERY_NOT_FOUND", "Delivery not found.");
    if (delivery.status !== "FAILED") {
      throw new AppError(409, "DELIVERY_NOT_RETRYABLE", "Only failed deliveries can be retried.");
    }

    const updated = await prisma.integrationDelivery.update({
      where: { id: delivery.id },
      data: {
        status: "SENT",
        attempts: { increment: 1 },
        lastError: null,
        sentAt: new Date()
      }
    });

    res.json({ success: true, data: { delivery: updated, simulated: true } });
  })
);

// DOCUMENTS: base64 upload with size/type checks and organization isolation.
integrationsRouter.post(
  "/documents",
  requireRoles(...procurementRoles, ...financeRoles, ...warehouseRoles),
  asyncRoute(async (req, res) => {
    const user = auth(res);
    const input = documentSchema.parse(req.body);

    const buffer = Buffer.from(input.contentBase64, "base64");

    if (!buffer.length || buffer.length > 650000) {
      throw new AppError(413, "DOCUMENT_SIZE_INVALID", "Document must be between 1 byte and 650 KB.");
    }

    const normalized = buffer.toString("base64").replace(/=+$/, "");
    if (normalized !== input.contentBase64.replace(/=+$/, "")) {
      throw new AppError(400, "INVALID_BASE64", "Document content is not valid base64.");
    }

    const id = randomUUID();
    const storageKey = `${id}.blob`;
    const checksum = createHash("sha256").update(buffer).digest("hex");

    await mkdir(storageRoot, { recursive: true });
    await writeFile(path.join(storageRoot, storageKey), buffer, { flag: "wx" });

    try {
      const document = await prisma.storedDocument.create({
        data: {
          id,
          organizationId: user.organizationId,
          fileName: path.basename(input.fileName),
          storageKey,
          mimeType: input.mimeType,
          sizeBytes: buffer.length,
          checksum,
          category: input.category,
          uploadedBy: user.id
        }
      });

      res.status(201).json({ success: true, data: { document } });
    } catch (error) {
      await unlink(path.join(storageRoot, storageKey)).catch(() => undefined);
      throw error;
    }
  })
);

integrationsRouter.get(
  "/documents",
  requireRoles(...procurementRoles, ...financeRoles, ...warehouseRoles),
  asyncRoute(async (_req, res) => {
    const user = auth(res);

    const documents = await prisma.storedDocument.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        fileName: true,
        mimeType: true,
        sizeBytes: true,
        checksum: true,
        category: true,
        uploadedBy: true,
        createdAt: true
      }
    });

    res.json({ success: true, data: { documents } });
  })
);

integrationsRouter.get(
  "/documents/:id/download",
  requireRoles(...procurementRoles, ...financeRoles, ...warehouseRoles),
  asyncRoute(async (req, res) => {
    const user = auth(res);

    const document = await prisma.storedDocument.findFirst({
      where: {
        id: String(req.params.id),
        organizationId: user.organizationId
      }
    });

    if (!document) throw new AppError(404, "DOCUMENT_NOT_FOUND", "Document not found.");

    const buffer = await readFile(path.join(storageRoot, document.storageKey));

    res.setHeader("Content-Type", document.mimeType);
    res.setHeader("Content-Length", buffer.length);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${document.fileName.replace(/["\\]/g, "_")}"`
    );
    res.send(buffer);
  })
);

// VENDOR: deterministic mock synchronization. Does not alter vendor master data.
integrationsRouter.post(
  "/vendors/sync",
  requireRoles(...procurementRoles),
  asyncRoute(async (_req, res) => {
    const user = auth(res);
    const startedAt = new Date();

    const vendors = await prisma.vendor.findMany({
      where: { organizationId: user.organizationId },
      select: { id: true, code: true, name: true, isActive: true }
    });

    const log = await prisma.vendorSyncLog.create({
      data: {
        organizationId: user.organizationId,
        provider: "mock",
        status: "SUCCESS",
        recordsRead: vendors.length,
        recordsSynced: vendors.length,
        details: {
          mode: "read-only-simulation",
          vendors: vendors.map(vendor => ({
            code: vendor.code,
            name: vendor.name,
            active: vendor.isActive
          }))
        },
        startedAt,
        completedAt: new Date()
      }
    });

    res.json({
      success: true,
      data: {
        sync: log,
        simulated: true,
        message: "Vendor synchronization simulation completed. Master records were not modified."
      }
    });
  })
);

integrationsRouter.get(
  "/vendors/sync-history",
  requireRoles(...procurementRoles),
  asyncRoute(async (_req, res) => {
    const user = auth(res);

    const history = await prisma.vendorSyncLog.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { startedAt: "desc" },
      take: 50
    });

    res.json({ success: true, data: { history } });
  })
);

// ACCOUNTING: purchase-order CSV export.
integrationsRouter.get(
  "/accounting/export",
  requireRoles(...financeRoles),
  asyncRoute(async (req, res) => {
    const user = auth(res);

    const from = req.query.from ? new Date(String(req.query.from)) : new Date("2000-01-01T00:00:00.000Z");
    const to = req.query.to ? new Date(String(req.query.to)) : new Date();

    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
      throw new AppError(400, "INVALID_DATE_RANGE", "Provide a valid date range.");
    }

    const orders = await prisma.purchaseOrder.findMany({
      where: {
        organizationId: user.organizationId,
        orderDate: { gte: from, lte: to }
      },
      include: {
        vendor: true,
        lines: true
      },
      orderBy: { orderDate: "asc" }
    });

    const rows = [
      ["PO Number", "Order Date", "Vendor Code", "Vendor Name", "Status", "Subtotal", "Tax", "Total", "Currency"].map(csvEscape).join(","),
      ...orders.map(order => [
        order.number,
        order.orderDate.toISOString(),
        order.vendor.code,
        order.vendor.name,
        order.status,
        order.subtotal.toString(),
        order.taxAmount.toString(),
        order.totalAmount.toString(),
        "INR"
      ].map(csvEscape).join(","))
    ];

    const csv = rows.join("\r\n");

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="enterprisex-purchase-orders.csv"');
    res.send(csv);
  })
);

// ACCOUNTING: validate and persist CSV import report. It does not post ledger entries.
integrationsRouter.post(
  "/accounting/import",
  requireRoles(...financeRoles),
  asyncRoute(async (req, res) => {
    const user = auth(res);

    const input = z.object({
      fileName: z.string().min(1).max(180),
      csv: z.string().min(1).max(1000000)
    }).parse(req.body);

    const lines = input.csv.replace(/^\uFEFF/, "").split(/\r?\n/).filter(line => line.trim());

    if (lines.length < 2 || lines.length > 5001) {
      throw new AppError(400, "CSV_ROW_COUNT_INVALID", "CSV must contain a header and between 1 and 5000 data rows.");
    }

    const headers = parseCsvLine(lines[0]).map(value => value.trim().toLowerCase());
    const required = ["externalreference", "amount", "currency"];
    const indexes = required.map(name => headers.indexOf(name));

    if (indexes.some(index => index < 0)) {
      throw new AppError(400, "CSV_HEADERS_INVALID", "Required columns: externalReference, amount, currency.");
    }

    const rejected: Array<{ row: number; reason: string }> = [];
    let accepted = 0;

    for (let i = 1; i < lines.length; i++) {
      try {
        const columns = parseCsvLine(lines[i]);
        const reference = columns[indexes[0]]?.trim();
        const amount = Number(columns[indexes[1]]);
        const currency = columns[indexes[2]]?.trim().toUpperCase();

        if (!reference || reference.length > 120) throw new Error("Invalid external reference.");
        if (!Number.isFinite(amount) || amount < 0 || !/^\d+(\.\d{1,2})?$/.test(columns[indexes[1]] ?? "")) {
          throw new Error("Amount must be a non-negative number with at most two decimals.");
        }
        if (!/^[A-Z]{3}$/.test(currency ?? "")) throw new Error("Currency must be a three-letter code.");

        accepted++;
      } catch (error) {
        rejected.push({
          row: i + 1,
          reason: error instanceof Error ? error.message : "Invalid row."
        });
      }
    }

    const report = await prisma.accountingImport.create({
      data: {
        organizationId: user.organizationId,
        fileName: path.basename(input.fileName),
        status: rejected.length ? (accepted ? "PARTIAL" : "REJECTED") : "VALIDATED",
        rowCount: lines.length - 1,
        acceptedCount: accepted,
        rejectedCount: rejected.length,
        rejectedRows: rejected as Prisma.InputJsonValue
      }
    });

    res.status(201).json({
      success: true,
      data: {
        report,
        message: "CSV validation completed. No journal entries were posted."
      }
    });
  })
);

integrationsRouter.get(
  "/accounting/imports",
  requireRoles(...financeRoles),
  asyncRoute(async (_req, res) => {
    const user = auth(res);

    const imports = await prisma.accountingImport.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { createdAt: "desc" },
      take: 50
    });

    res.json({ success: true, data: { imports } });
  })
);

// WEBHOOK: organization-scoped HMAC signature + persistent duplicate prevention.
// Signature is HMAC-SHA256 of the exact JSON.stringify(req.body) representation.
integrationsRouter.post(
  "/webhooks/receive",
  requireRoles(...adminRoles),
  asyncRoute(async (req, res) => {
    const user = auth(res);
    const secret = process.env.INTEGRATION_WEBHOOK_SECRET;

    if (!secret || secret.length < 24) {
      throw new AppError(503, "WEBHOOK_SECRET_NOT_CONFIGURED", "Configure INTEGRATION_WEBHOOK_SECRET with at least 24 characters.");
    }

    const signature = req.header("x-enterprisex-signature") ?? "";
    const expected = createHmac("sha256", secret)
      .update(JSON.stringify(req.body))
      .digest("hex");

    const suppliedBuffer = Buffer.from(signature.replace(/^sha256=/, ""), "hex");
    const expectedBuffer = Buffer.from(expected, "hex");

    if (
      suppliedBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(suppliedBuffer, expectedBuffer)
    ) {
      throw new AppError(401, "INVALID_WEBHOOK_SIGNATURE", "Webhook signature verification failed.");
    }

    const input = webhookSchema.parse(req.body);

    try {
      const event = await prisma.webhookEvent.create({
        data: {
          organizationId: user.organizationId,
          eventId: input.eventId,
          eventType: input.eventType,
          payload: input.payload as Prisma.InputJsonValue,
          status: "RECEIVED",
          processedAt: new Date()
        }
      });

      res.status(201).json({
        success: true,
        data: { event, duplicate: false }
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        res.status(200).json({
          success: true,
          data: { duplicate: true, message: "Event was already received." }
        });
        return;
      }

      throw error;
    }
  })
);

integrationsRouter.get(
  "/webhooks/events",
  requireRoles(...adminRoles),
  asyncRoute(async (_req, res) => {
    const user = auth(res);

    const events = await prisma.webhookEvent.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { receivedAt: "desc" },
      take: 100
    });

    res.json({ success: true, data: { events } });
  })
);

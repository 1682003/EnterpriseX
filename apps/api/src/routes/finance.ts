import { Router, Request, Response, NextFunction } from "express";
import { AccountType, JournalStatus, InvoiceStatus, PaymentMethod, UserRole } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRoles, AuthenticatedUser } from "../middleware/auth";

const router = Router();
router.use(requireAuth);

const financeRoles = [
  UserRole.ADMIN,
  UserRole.FINANCE_OFFICER
];

const salesFinanceRoles = [
  UserRole.ADMIN,
  UserRole.FINANCE_OFFICER,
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

function money(value: number): string {
  return value.toFixed(2);
}

const journalSchema = z.object({
  number: z.string().trim().min(1).max(50).optional(),
  description: z.string().trim().min(2).max(500),
  reference: z.string().trim().max(100).optional(),
  entryDate: z.coerce.date().optional(),
  lines: z.array(z.object({
    accountId: z.string().uuid(),
    description: z.string().trim().max(250).optional(),
    debit: z.number().finite().min(0).default(0),
    credit: z.number().finite().min(0).default(0)
  })).min(2).max(100)
});

const invoiceSchema = z.object({
  customerId: z.string().uuid(),
  number: z.string().trim().min(1).max(50),
  dueDate: z.coerce.date().optional(),
  notes: z.string().trim().max(1000).optional(),
  lines: z.array(z.object({
    productId: z.string().uuid().optional(),
    description: z.string().trim().min(1).max(300),
    quantity: z.number().finite().positive(),
    unitPrice: z.number().finite().min(0),
    taxRate: z.number().finite().min(0).max(100).default(0)
  })).min(1).max(100)
});

const paymentSchema = z.object({
  invoiceId: z.string().uuid(),
  reference: z.string().trim().min(1).max(100),
  method: z.nativeEnum(PaymentMethod),
  amount: z.number().finite().positive(),
  paidAt: z.coerce.date().optional(),
  notes: z.string().trim().max(1000).optional()
});

router.get(
  "/accounts",
  requireRoles(...financeRoles),
  wrap(async (_req, res) => {
    const current = user(res);

    const accounts = await prisma.account.findMany({
      where: { organizationId: current.organizationId },
      orderBy: { code: "asc" }
    });

    res.json({ success: true, data: accounts });
  })
);

router.post(
  "/accounts",
  requireRoles(...financeRoles),
  wrap(async (req, res) => {
    const current = user(res);

    const schema = z.object({
      code: z.string().trim().min(1).max(30),
      name: z.string().trim().min(2).max(150),
      type: z.nativeEnum(AccountType),
      parentId: z.string().uuid().optional(),
      description: z.string().trim().max(500).optional()
    });

    const input = schema.parse(req.body);

    if (input.parentId) {
      const parent = await prisma.account.findFirst({
        where: {
          id: input.parentId,
          organizationId: current.organizationId
        }
      });

      if (!parent) {
        return res.status(400).json({
          success: false,
          error: { code: "INVALID_PARENT_ACCOUNT", message: "Parent account not found." }
        });
      }
    }

    const account = await prisma.account.create({
      data: {
        organizationId: current.organizationId,
        code: input.code,
        name: input.name,
        type: input.type,
        parentId: input.parentId,
        description: input.description
      }
    });

    res.status(201).json({ success: true, data: account });
  })
);

router.get(
  "/journals",
  requireRoles(...financeRoles),
  wrap(async (req, res) => {
    const current = user(res);
    const status = req.query.status;

    const journals = await prisma.journalEntry.findMany({
      where: {
        organizationId: current.organizationId,
        ...(typeof status === "string" &&
        Object.values(JournalStatus).includes(status as JournalStatus)
          ? { status: status as JournalStatus }
          : {})
      },
      include: {
        lines: {
          include: {
            account: {
              select: { id: true, code: true, name: true, type: true }
            }
          }
        }
      },
      orderBy: { entryDate: "desc" },
      take: 200
    });

    res.json({ success: true, data: journals });
  })
);

router.post(
  "/journals",
  requireRoles(...financeRoles),
  wrap(async (req, res) => {
    const current = user(res);
    const input = journalSchema.parse(req.body);

    for (const line of input.lines) {
      if ((line.debit > 0 && line.credit > 0) ||
          (line.debit === 0 && line.credit === 0)) {
        return res.status(400).json({
          success: false,
          error: {
            code: "INVALID_JOURNAL_LINE",
            message: "Each journal line must contain either debit or credit, not both."
          }
        });
      }
    }

    const totalDebit = input.lines.reduce((sum, line) => sum + line.debit, 0);
    const totalCredit = input.lines.reduce((sum, line) => sum + line.credit, 0);

    if (Math.abs(totalDebit - totalCredit) > 0.005) {
      return res.status(400).json({
        success: false,
        error: {
          code: "UNBALANCED_JOURNAL",
          message: "Total debit must equal total credit.",
          details: {
            totalDebit: money(totalDebit),
            totalCredit: money(totalCredit)
          }
        }
      });
    }

    const accountIds = [...new Set(input.lines.map(line => line.accountId))];

    const accounts = await prisma.account.findMany({
      where: {
        id: { in: accountIds },
        organizationId: current.organizationId,
        isActive: true
      },
      select: { id: true }
    });

    if (accounts.length !== accountIds.length) {
      return res.status(400).json({
        success: false,
        error: {
          code: "INVALID_ACCOUNT",
          message: "One or more accounts are unavailable in this organization."
        }
      });
    }

    const number = input.number ?? `JE-${Date.now()}`;

    const journal = await prisma.journalEntry.create({
      data: {
        organizationId: current.organizationId,
        createdById: current.id,
        number,
        description: input.description,
        reference: input.reference,
        entryDate: input.entryDate,
        status: JournalStatus.DRAFT,
        lines: {
          create: input.lines.map(line => ({
            accountId: line.accountId,
            description: line.description,
            debit: money(line.debit),
            credit: money(line.credit)
          }))
        }
      },
      include: { lines: true }
    });

    res.status(201).json({ success: true, data: journal });
  })
);

router.post(
  "/journals/:id/post",
  requireRoles(...financeRoles),
  wrap(async (req, res) => {
    const current = user(res);

    const journal = await prisma.$transaction(async tx => {
      const existing = await tx.journalEntry.findFirst({
        where: {
          id: String(req.params.id),
          organizationId: current.organizationId
        },
        include: { lines: true }
      });

      if (!existing) {
        throw Object.assign(new Error("Journal entry not found."), {
          statusCode: 404,
          code: "JOURNAL_NOT_FOUND"
        });
      }

      if (existing.status !== JournalStatus.DRAFT) {
        throw Object.assign(new Error("Only draft journals can be posted."), {
          statusCode: 409,
          code: "INVALID_JOURNAL_STATUS"
        });
      }

      const debit = existing.lines.reduce((sum, line) => sum + Number(line.debit), 0);
      const credit = existing.lines.reduce((sum, line) => sum + Number(line.credit), 0);

      if (existing.lines.length < 2 || Math.abs(debit - credit) > 0.005 || debit <= 0) {
        throw Object.assign(new Error("Journal is not balanced and cannot be posted."), {
          statusCode: 400,
          code: "UNBALANCED_JOURNAL"
        });
      }

      const result = await tx.journalEntry.updateMany({
        where: {
          id: existing.id,
          organizationId: current.organizationId,
          status: JournalStatus.DRAFT
        },
        data: {
          status: JournalStatus.POSTED,
          postedAt: new Date()
        }
      });

      if (result.count !== 1) {
        throw Object.assign(new Error("Journal state changed. Reload and retry."), {
          statusCode: 409,
          code: "JOURNAL_STATE_CHANGED"
        });
      }

      return tx.journalEntry.findUniqueOrThrow({
        where: { id: existing.id },
        include: { lines: true }
      });
    }, {
      isolationLevel: "Serializable"
    });

    res.json({ success: true, data: journal });
  })
);

router.get(
  "/invoices",
  requireRoles(...salesFinanceRoles),
  wrap(async (_req, res) => {
    const current = user(res);

    const invoices = await prisma.invoice.findMany({
      where: { organizationId: current.organizationId },
      include: {
        customer: { select: { id: true, code: true, name: true } },
        lines: true,
        payments: true
      },
      orderBy: { issueDate: "desc" },
      take: 200
    });

    res.json({ success: true, data: invoices });
  })
);

router.post(
  "/invoices",
  requireRoles(...salesFinanceRoles),
  wrap(async (req, res) => {
    const current = user(res);
    const input = invoiceSchema.parse(req.body);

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

    const productIds = [...new Set(
      input.lines.map(line => line.productId).filter((id): id is string => Boolean(id))
    )];

    if (productIds.length) {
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
    }

    const calculated = input.lines.map(line => {
      const base = line.quantity * line.unitPrice;
      const tax = base * line.taxRate / 100;

      return {
        ...line,
        lineTotal: money(base + tax),
        base,
        tax
      };
    });

    const subtotal = calculated.reduce((sum, line) => sum + line.base, 0);
    const taxAmount = calculated.reduce((sum, line) => sum + line.tax, 0);

    const invoice = await prisma.invoice.create({
      data: {
        organizationId: current.organizationId,
        customerId: customer.id,
        number: input.number,
        status: InvoiceStatus.DRAFT,
        dueDate: input.dueDate,
        notes: input.notes,
        subtotal: money(subtotal),
        taxAmount: money(taxAmount),
        totalAmount: money(subtotal + taxAmount),
        lines: {
          create: calculated.map(line => ({
            productId: line.productId,
            description: line.description,
            quantity: line.quantity.toFixed(4),
            unitPrice: line.unitPrice.toFixed(4),
            taxRate: line.taxRate.toFixed(4),
            lineTotal: line.lineTotal
          }))
        }
      },
      include: { customer: true, lines: true }
    });

    res.status(201).json({ success: true, data: invoice });
  })
);

router.post(
  "/invoices/:id/issue",
  requireRoles(...financeRoles),
  wrap(async (req, res) => {
    const current = user(res);

    const result = await prisma.invoice.updateMany({
      where: {
        id: String(req.params.id),
        organizationId: current.organizationId,
        status: InvoiceStatus.DRAFT
      },
      data: { status: InvoiceStatus.ISSUED }
    });

    if (result.count !== 1) {
      return res.status(409).json({
        success: false,
        error: {
          code: "INVOICE_NOT_ISSUABLE",
          message: "Invoice not found or is not in draft status."
        }
      });
    }

    const invoice = await prisma.invoice.findFirst({
      where: { id: String(req.params.id), organizationId: current.organizationId },
      include: { customer: true, lines: true }
    });

    res.json({ success: true, data: invoice });
  })
);

router.post(
  "/payments",
  requireRoles(...financeRoles),
  wrap(async (req, res) => {
    const current = user(res);
    const input = paymentSchema.parse(req.body);
    const idempotencyKey = req.header("Idempotency-Key")?.trim();

    if (idempotencyKey && idempotencyKey.length > 200) {
      return res.status(400).json({
        success: false,
        error: { code: "INVALID_IDEMPOTENCY_KEY", message: "Idempotency key is too long." }
      });
    }

    const payment = await prisma.$transaction(async tx => {
      if (idempotencyKey) {
        const previous = await tx.payment.findFirst({
          where: {
            organizationId: current.organizationId,
            idempotencyKey
          }
        });

        if (previous) return previous;
      }

      const invoice = await tx.invoice.findFirst({
        where: {
          id: input.invoiceId,
          organizationId: current.organizationId
        }
      });

      const payableStatuses: InvoiceStatus[] = [
        InvoiceStatus.ISSUED,
        InvoiceStatus.PARTIALLY_PAID,
        InvoiceStatus.OVERDUE
      ];

      if (!invoice || !payableStatuses.includes(invoice.status)) {
        throw Object.assign(new Error("Invoice is not available for payment."), {
          statusCode: 400,
          code: "INVOICE_NOT_PAYABLE"
        });
      }

      const outstanding = Number(invoice.totalAmount) - Number(invoice.amountPaid);

      if (input.amount > outstanding + 0.005) {
        throw Object.assign(new Error("Payment exceeds the outstanding invoice amount."), {
          statusCode: 400,
          code: "PAYMENT_EXCEEDS_BALANCE"
        });
      }

      const created = await tx.payment.create({
        data: {
          organizationId: current.organizationId,
          invoiceId: invoice.id,
          reference: input.reference,
          method: input.method,
          amount: money(input.amount),
          paidAt: input.paidAt,
          notes: input.notes,
          idempotencyKey
        }
      });

      const newPaid = Number(invoice.amountPaid) + input.amount;
      const fullyPaid = newPaid >= Number(invoice.totalAmount) - 0.005;

      await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          amountPaid: money(newPaid),
          status: fullyPaid ? InvoiceStatus.PAID : InvoiceStatus.PARTIALLY_PAID
        }
      });

      return created;
    }, {
      isolationLevel: "Serializable"
    });

    res.status(201).json({ success: true, data: payment });
  })
);

router.get(
  "/summary",
  requireRoles(...financeRoles),
  wrap(async (_req, res) => {
    const current = user(res);

    const [accounts, journals, invoices, payments] = await Promise.all([
      prisma.account.count({
        where: { organizationId: current.organizationId, isActive: true }
      }),
      prisma.journalEntry.count({
        where: { organizationId: current.organizationId, status: JournalStatus.POSTED }
      }),
      prisma.invoice.findMany({
        where: {
          organizationId: current.organizationId,
          status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.OVERDUE] }
        },
        select: { totalAmount: true, amountPaid: true }
      }),
      prisma.payment.aggregate({
        where: { organizationId: current.organizationId },
        _sum: { amount: true },
        _count: true
      })
    ]);

    const receivables = invoices.reduce(
      (sum, invoice) => sum + Number(invoice.totalAmount) - Number(invoice.amountPaid),
      0
    );

    res.json({
      success: true,
      data: {
        activeAccounts: accounts,
        postedJournalEntries: journals,
        outstandingReceivables: money(receivables),
        totalPaymentsReceived: money(Number(payments._sum.amount ?? 0)),
        paymentCount: payments._count
      }
    });
  })
);

export { router as financeRouter };


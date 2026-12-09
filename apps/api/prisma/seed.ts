import { PrismaClient, AccountType } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding EnterpriseX database...");

  const organization = await prisma.organization.upsert({
    where: { slug: "enterprisex-demo" },
    update: {},
    create: {
      name: "EnterpriseX Demo Organization",
      slug: "enterprisex-demo",
      currency: "INR",
      timezone: "Asia/Kolkata"
    }
  });

  const organizationId = organization.id;

  const accounts = [
    { code: "1000", name: "Cash and Bank", type: AccountType.ASSET },
    { code: "1100", name: "Accounts Receivable", type: AccountType.ASSET },
    { code: "1200", name: "Inventory", type: AccountType.ASSET },
    { code: "2000", name: "Accounts Payable", type: AccountType.LIABILITY },
    { code: "2100", name: "Tax Payable", type: AccountType.LIABILITY },
    { code: "3000", name: "Owner Equity", type: AccountType.EQUITY },
    { code: "4000", name: "Sales Revenue", type: AccountType.REVENUE },
    { code: "5000", name: "Cost of Goods Sold", type: AccountType.EXPENSE },
    { code: "5100", name: "Operating Expenses", type: AccountType.EXPENSE }
  ];

  for (const account of accounts) {
    await prisma.account.upsert({
      where: {
        organizationId_code: {
          organizationId,
          code: account.code
        }
      },
      update: {
        name: account.name,
        type: account.type
      },
      create: {
        organizationId,
        ...account
      }
    });
  }

  const vendor = await prisma.vendor.upsert({
    where: {
      organizationId_code: {
        organizationId,
        code: "VEN-001"
      }
    },
    update: {},
    create: {
      organizationId,
      code: "VEN-001",
      name: "Demo Office Supplies Pvt Ltd",
      email: "vendor@example.test",
      phone: "9999999999",
      paymentTerms: 30
    }
  });

  const customer = await prisma.customer.upsert({
    where: {
      organizationId_code: {
        organizationId,
        code: "CUS-001"
      }
    },
    update: {},
    create: {
      organizationId,
      code: "CUS-001",
      name: "Demo Enterprise Customer",
      email: "customer@example.test",
      phone: "9888888888",
      creditLimit: 500000
    }
  });

  const warehouse = await prisma.warehouse.upsert({
    where: {
      organizationId_code: {
        organizationId,
        code: "WH-MAIN"
      }
    },
    update: {},
    create: {
      organizationId,
      code: "WH-MAIN",
      name: "Main Warehouse"
    }
  });

  const products = [
    {
      sku: "ERP-LAPTOP-001",
      name: "Business Laptop",
      category: "Electronics",
      unit: "PCS",
      costPrice: 45000,
      sellingPrice: 55000,
      reorderLevel: 5
    },
    {
      sku: "ERP-MOUSE-001",
      name: "Wireless Mouse",
      category: "Accessories",
      unit: "PCS",
      costPrice: 350,
      sellingPrice: 599,
      reorderLevel: 20
    },
    {
      sku: "ERP-KEYBOARD-001",
      name: "Business Keyboard",
      category: "Accessories",
      unit: "PCS",
      costPrice: 700,
      sellingPrice: 1099,
      reorderLevel: 10
    }
  ];

  for (const product of products) {
    await prisma.product.upsert({
      where: {
        organizationId_sku: {
          organizationId,
          sku: product.sku
        }
      },
      update: {},
      create: {
        organizationId,
        ...product
      }
    });
  }

  console.log("Seed completed.");
  console.log({
    organization: organization.slug,
    vendor: vendor.code,
    customer: customer.code,
    warehouse: warehouse.code,
    products: products.length,
    chartOfAccounts: accounts.length
  });
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

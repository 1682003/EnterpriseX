from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.engine import Connection

from app.auth import get_current_user
from app.database import get_db
from app.schemas import (
    DashboardResponse,
    FinanceResponse,
    InventoryResponse,
    ProcurementResponse,
    SalesResponse,
)

router = APIRouter(
    prefix="/api/v1/reports",
    tags=["ERP Reporting"],
)


@router.get("/dashboard", response_model=DashboardResponse)
def dashboard(
    user: dict = Depends(get_current_user),
    db: Connection = Depends(get_db),
):
    org = user["organization_id"]

    query = text("""
        SELECT
            o.currency,
            (SELECT COUNT(*) FROM "Vendor" v
                WHERE v."organizationId" = o.id AND v."isActive" = TRUE) AS vendors,
            (SELECT COUNT(*) FROM "Customer" c
                WHERE c."organizationId" = o.id AND c."isActive" = TRUE) AS customers,
            (SELECT COUNT(*) FROM "Product" p
                WHERE p."organizationId" = o.id AND p."isActive" = TRUE) AS products,
            (SELECT COUNT(*) FROM "PurchaseOrder" po
                WHERE po."organizationId" = o.id) AS purchase_orders,
            (SELECT COUNT(*) FROM "SalesOrder" so
                WHERE so."organizationId" = o.id) AS sales_orders,
            (SELECT COUNT(*) FROM "Invoice" i
                WHERE i."organizationId" = o.id) AS invoices,
            (SELECT COUNT(*) FROM "ApprovalRequest" ar
                WHERE ar."organizationId" = o.id AND ar.status = 'PENDING') AS pending_approvals,
            (SELECT COUNT(*) FROM "StockMovement" sm
                WHERE sm."organizationId" = o.id) AS stock_movements
        FROM "Organization" o
        WHERE o.id = CAST(:org AS uuid) AND o."isActive" = TRUE
    """)

    row = db.execute(query, {"org": org}).mappings().first()

    if not row:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Organization not found.")

    return {
        "organization_id": org,
        "currency": row["currency"],
        "vendors": row["vendors"],
        "customers": row["customers"],
        "products": row["products"],
        "purchase_orders": row["purchase_orders"],
        "sales_orders": row["sales_orders"],
        "invoices": row["invoices"],
        "pending_approvals": row["pending_approvals"],
        "stock_movements": row["stock_movements"],
    }


@router.get("/finance", response_model=FinanceResponse)
def finance(
    user: dict = Depends(get_current_user),
    db: Connection = Depends(get_db),
):
    org = user["organization_id"]

    row = db.execute(text("""
        SELECT
            COUNT(DISTINCT je.id) AS journal_entries,
            COUNT(DISTINCT je.id) FILTER (WHERE je.status = 'POSTED') AS posted_journals,
            COUNT(DISTINCT je.id) FILTER (WHERE je.status = 'DRAFT') AS draft_journals,
            COALESCE(SUM(jl.debit), 0) AS debit_total,
            COALESCE(SUM(jl.credit), 0) AS credit_total
        FROM "JournalEntry" je
        LEFT JOIN "JournalLine" jl ON jl."journalEntryId" = je.id
        WHERE je."organizationId" = CAST(:org AS uuid)
    """), {"org": org}).mappings().one()

    return {
        "organization_id": org,
        **dict(row),
    }


@router.get("/sales", response_model=SalesResponse)
def sales(
    user: dict = Depends(get_current_user),
    db: Connection = Depends(get_db),
):
    org = user["organization_id"]

    row = db.execute(text("""
        SELECT
            (SELECT COUNT(*) FROM "SalesOrder"
                WHERE "organizationId" = CAST(:org AS uuid)) AS sales_orders,
            COUNT(*) AS invoices,
            COUNT(*) FILTER (WHERE status IN ('ISSUED', 'PARTIALLY_PAID', 'OVERDUE'))
                AS issued_invoices,
            COUNT(*) FILTER (WHERE status = 'PAID') AS paid_invoices,
            COALESCE(SUM("totalAmount"), 0) AS invoiced_amount,
            COALESCE(SUM("amountPaid"), 0) AS collected_amount,
            COALESCE(SUM("totalAmount" - "amountPaid"), 0) AS outstanding_amount
        FROM "Invoice"
        WHERE "organizationId" = CAST(:org AS uuid)
          AND status <> 'VOID'
    """), {"org": org}).mappings().one()

    return {
        "organization_id": org,
        **dict(row),
    }


@router.get("/procurement", response_model=ProcurementResponse)
def procurement(
    user: dict = Depends(get_current_user),
    db: Connection = Depends(get_db),
):
    org = user["organization_id"]

    row = db.execute(text("""
        SELECT
            COUNT(*) AS purchase_orders,
            COUNT(*) FILTER (
                WHERE status IN ('DRAFT', 'PENDING_APPROVAL')
            ) AS pending_orders,
            COUNT(*) FILTER (WHERE status = 'APPROVED') AS approved_orders,
            COUNT(*) FILTER (WHERE status = 'RECEIVED') AS received_orders,
            COALESCE(SUM("totalAmount"), 0) AS purchase_value
        FROM "PurchaseOrder"
        WHERE "organizationId" = CAST(:org AS uuid)
          AND status <> 'CANCELLED'
    """), {"org": org}).mappings().one()

    return {
        "organization_id": org,
        **dict(row),
    }


@router.get("/inventory", response_model=InventoryResponse)
def inventory(
    user: dict = Depends(get_current_user),
    db: Connection = Depends(get_db),
):
    org = user["organization_id"]

    row = db.execute(text("""
        SELECT
            (SELECT COUNT(*) FROM "Product"
                WHERE "organizationId" = CAST(:org AS uuid)
                  AND "isActive" = TRUE) AS products,
            (SELECT COUNT(*) FROM "Warehouse"
                WHERE "organizationId" = CAST(:org AS uuid)
                  AND "isActive" = TRUE) AS warehouses,
            COUNT(*) AS stock_movements,
            COALESCE(SUM(quantity) FILTER (WHERE type = 'INBOUND'), 0)
                AS inbound_quantity,
            COALESCE(SUM(quantity) FILTER (WHERE type = 'OUTBOUND'), 0)
                AS outbound_quantity,
            COALESCE(SUM(quantity) FILTER (WHERE type = 'ADJUSTMENT'), 0)
                AS adjustment_quantity
        FROM "StockMovement"
        WHERE "organizationId" = CAST(:org AS uuid)
    """), {"org": org}).mappings().one()

    return {
        "organization_id": org,
        **dict(row),
    }

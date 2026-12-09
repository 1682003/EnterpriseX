from decimal import Decimal

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: str
    service: str


class ReadinessResponse(BaseModel):
    status: str
    database: str


class DashboardResponse(BaseModel):
    organization_id: str
    currency: str
    vendors: int
    customers: int
    products: int
    purchase_orders: int
    sales_orders: int
    invoices: int
    pending_approvals: int
    stock_movements: int


class FinanceResponse(BaseModel):
    organization_id: str
    journal_entries: int
    posted_journals: int
    draft_journals: int
    debit_total: Decimal
    credit_total: Decimal


class SalesResponse(BaseModel):
    organization_id: str
    sales_orders: int
    invoices: int
    issued_invoices: int
    paid_invoices: int
    invoiced_amount: Decimal
    collected_amount: Decimal
    outstanding_amount: Decimal


class ProcurementResponse(BaseModel):
    organization_id: str
    purchase_orders: int
    pending_orders: int
    approved_orders: int
    received_orders: int
    purchase_value: Decimal


class InventoryResponse(BaseModel):
    organization_id: str
    products: int
    warehouses: int
    stock_movements: int
    inbound_quantity: Decimal
    outbound_quantity: Decimal
    adjustment_quantity: Decimal


class RetrievalRequest(BaseModel):
    query: str = Field(min_length=2, max_length=1000)
    limit: int = Field(default=5, ge=1, le=20)


class RetrievalItem(BaseModel):
    document_id: str
    title: str
    chunk_id: str
    content: str
    score: float


class RetrievalResponse(BaseModel):
    query: str
    method: str
    results: list[RetrievalItem]


class AIAnswerRequest(BaseModel):
    question: str = Field(min_length=2, max_length=1000)


class AIAnswerResponse(BaseModel):
    answer: str
    provider: str
    model: str
    evidence_count: int
    limitations: list[str]


class ErrorResponse(BaseModel):
    detail: str

from datetime import date
from decimal import Decimal
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class TransactionRecord(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    transaction_id: str = Field(min_length=1, max_length=100)
    journal_id: str = Field(min_length=1, max_length=100)
    transaction_date: date
    account_code: str = Field(min_length=1, max_length=50)
    description: str = Field(min_length=1, max_length=500)

    debit: Decimal = Field(default=Decimal(0), ge=0)
    credit: Decimal = Field(default=Decimal(0), ge=0)

    currency: str = Field(default="INR", min_length=3, max_length=3)
    reference: str | None = Field(default=None, max_length=150)

    @field_validator("debit", "credit")
    @classmethod
    def validate_money(cls, value: Decimal) -> Decimal:
        if not value.is_finite():
            raise ValueError("Financial amounts must be finite.")
        if value.as_tuple().exponent < -2:
            raise ValueError("Financial amounts cannot have more than two decimal places.")
        return value.quantize(Decimal("0.01"))

    @field_validator("currency")
    @classmethod
    def normalize_currency(cls, value: str) -> str:
        return value.upper()

    @model_validator(mode="after")
    def validate_debit_credit(self):
        if self.debit == 0 and self.credit == 0:
            raise ValueError("A transaction must contain a debit or credit amount.")

        if self.debit > 0 and self.credit > 0:
            raise ValueError("A transaction cannot contain both debit and credit.")

        return self


class JournalSummary(BaseModel):
    journal_id: str
    currency: str
    total_debit: Decimal
    total_credit: Decimal
    difference: Decimal
    balanced: bool
    transaction_count: int


class ProcessingIssue(BaseModel):
    row_number: int
    transaction_id: str | None = None
    error: str


class ProcessingResult(BaseModel):
    total_rows: int
    accepted_rows: int
    rejected_rows: int
    balanced_journals: int
    unbalanced_journals: int
    total_debit: Decimal
    total_credit: Decimal
    issues: list[ProcessingIssue] = Field(default_factory=list)
    journals: list[JournalSummary] = Field(default_factory=list)


class KnowledgeDocument(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    document_id: str = Field(min_length=1, max_length=150)
    title: str = Field(min_length=1, max_length=300)
    content: str = Field(min_length=1)
    source: str = Field(min_length=1, max_length=500)
    document_type: str = "general"
    metadata: dict[str, Any] = Field(default_factory=dict)


class KnowledgeChunk(BaseModel):
    chunk_id: str
    document_id: str
    title: str
    source: str
    document_type: str
    chunk_index: int
    content: str
    metadata: dict[str, Any] = Field(default_factory=dict)

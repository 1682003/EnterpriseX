import re
from collections import Counter

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.engine import Connection

from app.auth import get_current_user
from app.database import get_db
from app.schemas import (
    AIAnswerRequest,
    AIAnswerResponse,
    RetrievalItem,
    RetrievalRequest,
    RetrievalResponse,
)

router = APIRouter(
    prefix="/api/v1/ai",
    tags=["AI Retrieval"],
)

STOP_WORDS = {
    "the", "and", "for", "with", "that", "this", "what", "how",
    "are", "was", "were", "from", "have", "has", "can", "you",
    "your", "about", "into", "our", "their", "does", "did",
}


def tokenize(value: str) -> list[str]:
    words = re.findall(r"[a-zA-Z0-9]+", value.lower())
    return [word for word in words if word not in STOP_WORDS and len(word) > 1]


def score_document(query: str, content: str, title: str) -> float:
    query_words = set(tokenize(query))
    if not query_words:
        return 0.0

    content_words = tokenize(content)
    title_words = set(tokenize(title))
    counts = Counter(content_words)

    overlap = sum(1 for word in query_words if counts[word] > 0)
    title_overlap = sum(1 for word in query_words if word in title_words)

    score = overlap / len(query_words)
    score += (title_overlap / len(query_words)) * 0.5

    return round(min(score, 1.0), 4)


def retrieve(
    request: RetrievalRequest,
    organization_id: str,
    db: Connection,
) -> list[RetrievalItem]:
    rows = db.execute(text("""
        SELECT
            kd.id AS document_id,
            kd.title,
            ec.id AS chunk_id,
            ec.content
        FROM "EmbeddingChunk" ec
        INNER JOIN "KnowledgeDocument" kd ON kd.id = ec."documentId"
        WHERE kd."organizationId" = CAST(:org AS uuid)
          AND kd.status = 'INDEXED'
        ORDER BY ec."chunkIndex"
        LIMIT 1000
    """), {"org": organization_id}).mappings().all()

    results = []

    for row in rows:
        score = score_document(
            request.query,
            row["content"],
            row["title"],
        )

        if score > 0:
            results.append(
                RetrievalItem(
                    document_id=str(row["document_id"]),
                    title=row["title"],
                    chunk_id=str(row["chunk_id"]),
                    content=row["content"],
                    score=score,
                )
            )

    results.sort(key=lambda item: item.score, reverse=True)
    return results[:request.limit]


@router.post("/retrieve", response_model=RetrievalResponse)
def retrieve_knowledge(
    request: RetrievalRequest,
    user: dict = Depends(get_current_user),
    db: Connection = Depends(get_db),
):
    results = retrieve(request, user["organization_id"], db)

    return RetrievalResponse(
        query=request.query,
        method="deterministic_keyword_overlap",
        results=results,
    )


@router.post("/answer", response_model=AIAnswerResponse)
def answer_question(
    request: AIAnswerRequest,
    user: dict = Depends(get_current_user),
    db: Connection = Depends(get_db),
):
    retrieval_request = RetrievalRequest(
        query=request.question,
        limit=5,
    )

    evidence = retrieve(
        retrieval_request,
        user["organization_id"],
        db,
    )

    if evidence:
        answer = (
            "This is a deterministic demonstration response, not an LLM-generated answer. "
            "Potentially relevant organizational knowledge was retrieved. "
            "Review the evidence before making a business decision."
        )
    else:
        answer = (
            "No matching indexed knowledge documents were found for this organization. "
            "No factual business answer can be generated from the available evidence."
        )

    return AIAnswerResponse(
        answer=answer,
        provider="local-mock",
        model="keyword-retrieval-demo",
        evidence_count=len(evidence),
        limitations=[
            "No external LLM is connected.",
            "No semantic vector search is implemented.",
            "Retrieval uses deterministic keyword overlap.",
            "The response is not a substitute for verified financial or legal advice.",
        ],
    )

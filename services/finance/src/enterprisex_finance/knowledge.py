import hashlib
import re

from enterprisex_finance.models import KnowledgeChunk, KnowledgeDocument


def normalize_text(content: str) -> str:

    content = content.replace("\x00", "")
    content = content.replace("\r\n", "\n")
    content = content.replace("\r", "\n")

    lines = [
        re.sub(r"[ \t]+", " ", line).strip()
        for line in content.split("\n")
    ]

    content = "\n".join(lines)

    content = re.sub(r"\n{3,}", "\n\n", content)

    return content.strip()


def chunk_document(
    document: KnowledgeDocument,
    chunk_size: int = 800,
    overlap: int = 100,
) -> list[KnowledgeChunk]:

    if chunk_size <= 0:
        raise ValueError("chunk_size must be positive.")

    if overlap < 0 or overlap >= chunk_size:
        raise ValueError("overlap must be non-negative and smaller than chunk_size.")

    normalized = normalize_text(document.content)

    if not normalized:
        raise ValueError("Document has no usable content.")

    chunks = []
    start = 0
    index = 0

    while start < len(normalized):

        end = min(start + chunk_size, len(normalized))

        if end < len(normalized):
            boundary = normalized.rfind(" ", start, end)

            if boundary > start:
                end = boundary

        content = normalized[start:end].strip()

        if content:

            digest = hashlib.sha256(
                f"{document.document_id}:{index}:{content}".encode()
            ).hexdigest()[:20]

            chunks.append(
                KnowledgeChunk(
                    chunk_id=digest,
                    document_id=document.document_id,
                    title=document.title,
                    source=document.source,
                    document_type=document.document_type,
                    chunk_index=index,
                    content=content,
                    metadata={
                        **document.metadata,
                        "chunk_size": len(content),
                        "source_length": len(normalized),
                        "pipeline_version": "1.0.0",
                    },
                )
            )

            index += 1

        if end >= len(normalized):
            break

        start = max(end - overlap, start + 1)

    return chunks


def ingest_document(
    document: KnowledgeDocument,
    chunk_size: int = 800,
    overlap: int = 100,
) -> list[KnowledgeChunk]:

    return chunk_document(
        document=document,
        chunk_size=chunk_size,
        overlap=overlap,
    )

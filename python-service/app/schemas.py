from typing import Optional

from pydantic import BaseModel, Field


class PdfIngestRequest(BaseModel):
    arxiv_id: str = Field(..., description="arXiv paper ID, e.g. 2401.12345")
    pdf_url: Optional[str] = Field(None, description="Optional override PDF URL")


class TextChunk(BaseModel):
    index: int
    section: Optional[str] = None
    content: str


class PdfIngestResponse(BaseModel):
    arxiv_id: str
    page_count: int
    full_text: str
    chunks: list[TextChunk]
    pdf_base64: str

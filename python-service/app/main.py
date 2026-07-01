import httpx
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.pdf_pipeline import ingest_pdf
from app.schemas import PdfIngestRequest, PdfIngestResponse, TextChunk

app = FastAPI(title="如果论文能说话 - PDF Service", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.post("/v1/pdf/ingest", response_model=PdfIngestResponse)
async def pdf_ingest(body: PdfIngestRequest):
    try:
        result = await ingest_pdf(body.arxiv_id, body.pdf_url)
    except ValueError as exc:
        raise HTTPException(status_code=413, detail=str(exc)) from exc
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"Failed to download PDF: {exc}") from exc

    return PdfIngestResponse(
        arxiv_id=result["arxiv_id"],
        page_count=result["page_count"],
        full_text=result["full_text"],
        chunks=[TextChunk(**c) for c in result["chunks"]],
        pdf_base64=result["pdf_base64"],
    )

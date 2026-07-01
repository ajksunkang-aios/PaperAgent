from __future__ import annotations

import base64
import io
import re
from typing import Optional

import httpx
from pypdf import PdfReader

MAX_PDF_PAGES = 50
CHUNK_SIZE = 1000
CHUNK_OVERLAP = 150

SECTION_PATTERN = re.compile(
    r"^(?:\d+\.?\s+|[A-Z][A-Za-z\s]{2,40}$|Abstract|Introduction|Conclusion|References|Appendix)",
    re.MULTILINE,
)


def arxiv_pdf_url(arxiv_id: str) -> str:
    return f"https://arxiv.org/pdf/{arxiv_id}.pdf"


async def download_pdf(url: str) -> bytes:
    async with httpx.AsyncClient(timeout=120.0, follow_redirects=True) as client:
        response = await client.get(url)
        response.raise_for_status()
        return response.content


def extract_text_and_pages(pdf_bytes: bytes) -> tuple[str, int, list[str]]:
    reader = PdfReader(io.BytesIO(pdf_bytes))
    page_count = len(reader.pages)
    if page_count > MAX_PDF_PAGES:
        raise ValueError(f"PDF exceeds {MAX_PDF_PAGES} pages ({page_count})")

    page_texts: list[str] = []
    for page in reader.pages:
        page_texts.append(page.extract_text() or "")

    full_text = "\n\n".join(page_texts).strip()
    return full_text, page_count, page_texts


def split_into_chunks(full_text: str) -> list[dict]:
    if not full_text:
        return []

    sections = SECTION_PATTERN.split(full_text)
    section_titles = SECTION_PATTERN.findall(full_text)

    blocks: list = []
    if section_titles and len(sections) > 1:
        preamble = sections[0].strip()
        if preamble:
            blocks.append((None, preamble))
        for title, body in zip(section_titles, sections[1:]):
            blocks.append((title.strip(), body.strip()))
    else:
        blocks.append((None, full_text))

    chunks: list[dict] = []
    index = 0
    for section, text in blocks:
        if not text:
            continue
        start = 0
        while start < len(text):
            end = min(start + CHUNK_SIZE, len(text))
            piece = text[start:end].strip()
            if piece:
                chunks.append(
                    {
                        "index": index,
                        "section": section,
                        "content": piece,
                    }
                )
                index += 1
            if end >= len(text):
                break
            start = max(end - CHUNK_OVERLAP, start + 1)

    return chunks


async def ingest_pdf(arxiv_id: str, pdf_url: Optional[str] = None) -> dict:
    url = pdf_url or arxiv_pdf_url(arxiv_id)
    pdf_bytes = await download_pdf(url)
    full_text, page_count, _ = extract_text_and_pages(pdf_bytes)
    chunks = split_into_chunks(full_text)

    return {
        "arxiv_id": arxiv_id,
        "page_count": page_count,
        "full_text": full_text,
        "chunks": chunks,
        "pdf_base64": base64.b64encode(pdf_bytes).decode("ascii"),
    }

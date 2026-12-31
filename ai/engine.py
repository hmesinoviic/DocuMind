"""Text extraction and retrieval primitives; independent from the HTTP layer."""
import hashlib
import io
import math
import os
import re
import unicodedata
import zipfile
from collections import Counter
from pathlib import Path
from docx import Document
from pypdf import PdfReader

DIMENSIONS = 384
MAX_TEXT = 500_000
MAX_PAGES = 300
MAX_CHUNKS = 600
EMBEDDING_VERSION = "hash-v1-384"

def tokens(text: str) -> list[str]:
    text = unicodedata.normalize("NFKC", text).casefold()
    return re.findall(r"[^\W_]+", text, flags=re.UNICODE)

def embedding(text: str) -> list[float]:
    """Deterministic normalized feature-hash vector (lexical, not a neural model)."""
    words = tokens(text)
    features = Counter(words)
    features.update(" ".join(pair) for pair in zip(words, words[1:]))
    vector = [0.0] * DIMENSIONS
    for term, count in features.items():
        digest = hashlib.blake2b(term.encode(), digest_size=8).digest()
        index = int.from_bytes(digest, "little") % DIMENSIONS
        sign = 1 if digest[-1] & 1 else -1
        vector[index] += sign * (1 + math.log(count))
    norm = math.sqrt(sum(x*x for x in vector))
    return [x / norm for x in vector] if norm else vector

import subprocess
import threading
from PIL import Image
from langdetect import detect_langs, DetectorFactory
DetectorFactory.seed = 0
_ocr_lock = threading.Lock()

def language(chunks):
    text = " ".join(c["text"] for c in chunks[:5])[:3000]
    if len(text.strip()) < 45:
        return None
    try:
        result = detect_langs(text)[0]
        return result.lang if result.prob >= .7 else None
    except Exception:
        return None

def ocr(raw: bytes, page=None):
    if not _ocr_lock.acquire(blocking=False):
        raise ValueError("OCR is busy. Try again shortly.")
    try:
        env = {"PATH":os.environ["PATH"], "OMP_THREAD_LIMIT":"1"}
        if page is not None:
            raw = subprocess.run(["pdftoppm","-f",str(page),"-l",str(page),"-scale-to","1600","-singlefile","-gray","-"],
                input=raw,capture_output=True,check=True,timeout=10,env=env).stdout
        with Image.open(io.BytesIO(raw),formats=["PNG","JPEG","PPM"]) as img:
            if img.width*img.height > 12000000:
                raise ValueError("OCR images must be at most 12 megapixels.")
            img.thumbnail((2000,2000))
            buf=io.BytesIO()
            img.convert("L").save(buf,format="PPM")
        return subprocess.run(["tesseract","stdin","stdout","-l",os.getenv("OCR_LANGS","eng")],
            input=buf.getvalue(),capture_output=True,check=True,timeout=15,env=env).stdout.decode("utf-8").strip()
    except (OSError,subprocess.SubprocessError,Image.DecompressionBombError) as exc:
        raise ValueError("OCR failed. Try a clearer, smaller scan.") from exc
    finally:
        _ocr_lock.release()

def extract(filename: str, raw: bytes) -> list[tuple[int | None, str]]:
    suffix = Path(filename).suffix.lower()
    if suffix == ".pdf":
        reader = PdfReader(io.BytesIO(raw), strict=False)
        if reader.is_encrypted:
            raise ValueError("Password-protected PDFs are not supported")
        if len(reader.pages) > MAX_PAGES:
            raise ValueError(f"PDFs must have at most {MAX_PAGES} pages")
        pages = [(i + 1, page.extract_text() or "") for i, page in enumerate(reader.pages)]
        missing = [i for i, text in pages if not text.strip()]
        if len(missing)>5:
            raise ValueError("Split scanned PDFs into batches of up to 5 scanned pages.")
        pages=[(i, text if text.strip() else ocr(raw,i)) for i,text in pages]
    elif suffix in {".png",".jpg",".jpeg"}:
        pages=[(1,ocr(raw))]
    elif suffix in {".xlsx",".pptx"}:
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            if sum(x.file_size for x in z.infolist())>32_000_000 or len(z.infolist())>1800:
                raise ValueError("Office file too large")
            from defusedxml.ElementTree import fromstring
            def texts(el): return "".join(t.text or "" for t in el.findall(".//{*}t"))
            def parts(pattern):
                return sorted([n for n in z.namelist() if re.fullmatch(pattern,n)],key=lambda n:int(re.search(r"\d+",n).group()))
            if suffix==".pptx":
                pages=[(i,"\n".join(texts(p) for p in fromstring(z.read(n)).findall(".//{*}p"))) for i,n in enumerate(parts(r"ppt/slides/slide\d+\.xml"),1)]
            else:
                shared=[texts(s) for s in fromstring(z.read("xl/sharedStrings.xml"))] if "xl/sharedStrings.xml" in z.namelist() else []
                pages=[]
                total=0
                for i,n in enumerate(parts(r"xl/worksheets/sheet\d+\.xml"),1):
                    rows=[]
                    for row in fromstring(z.read(n)).findall(".//{*}row"):
                        values=[]
                        for c in row.findall("{*}c"):
                            v=c.findtext("{*}v") or texts(c)
                            value=shared[int(v)] if c.get("t")=="s" and v else v
                            total+=len(value)+1
                            if total>MAX_TEXT: raise ValueError("Workbook too large")
                            values.append(value)
                        rows.append(" | ".join(values))
                    pages.append((i,"\n".join(rows)))
    elif suffix == ".docx":
        with zipfile.ZipFile(io.BytesIO(raw)) as archive:
            if sum(x.file_size for x in archive.infolist()) > 40_000_000 or len(archive.infolist()) > 1000:
                raise ValueError("DOCX archive is too large")
        document = Document(io.BytesIO(raw))
        paragraphs = [p.text for p in document.paragraphs]
        paragraphs += [" | ".join(c.text for c in row.cells) for t in document.tables for row in t.rows]
        pages = [(None, "\n".join(paragraphs))]
    elif suffix in {".txt", ".md"}:
        pages = [(None, raw.decode("utf-8-sig"))]
    else:
        raise ValueError("Supported files: PDF, DOCX, TXT, MD, PNG and JPEG")
    pages = [(i, re.sub(r"\x00", "", p).strip()) for i, p in pages]
    if not any(p for _, p in pages):
        raise ValueError("No text found. Try a clearer scan.")
    if sum(len(p) for _, p in pages) > MAX_TEXT:
        raise ValueError("Document exceeds the extracted-text limit")
    return pages

def split_pages(pages: list[tuple[int | None, str]], size: int = 850, overlap: int = 120) -> list[dict]:
    if size <= overlap or overlap < 0:
        raise ValueError("Invalid chunk size")
    chunks = []
    for page, text in pages:
        text = re.sub(r"[^\S\n]+", " ", text).strip()
        text = re.sub(r"\n{2,}", "\n", text)
        start = 0
        while start < len(text):
            end = min(start + size, len(text))
            if end < len(text):
                split = max(text.rfind(" ", start + size // 2, end), text.rfind("\n", start + size // 2, end))
                if split > start:
                    end = split
            chunk = text[start:end].strip()
            if chunk:
                chunks.append({"index": len(chunks), "page": page, "text": chunk})
                if len(chunks) > MAX_CHUNKS:
                    raise ValueError("Document has too many chunks")
            if end == len(text):
                break
            start = max(start + 1, end - overlap)
    return chunks

def excerpt_answer(question: str, sources: list[dict]) -> str:
    """A transparent, grounded fallback, not generated reasoning."""
    q = set(tokens(question))
    common = {"what","is","are","the","a","an","and","in","of","to","how","does","do","which","tell","me","about","for","this",
              "ko","šta","sta","je","su","i","u","na","kako","koji","koja","koliko","da","se"}
    q -= common
    if not q:
        return "Please ask a more specific question about your documents."
    scored = []
    for i, source in enumerate(sources, 1):
        sentences = re.split(r"(?<=[.!?])\s+|\n+", source["text"])
        for sentence in sentences:
            match = len(q & set(tokens(sentence)))
            if match:
                scored.append((match, i, sentence.strip()))
    scored.sort(key=lambda x: -x[0])
    seen = set()
    result = []
    minimum = max(1, math.ceil(scored[0][0] * 0.6)) if scored else 1
    for match, i, sentence in scored:
        if match < minimum:
            break
        if sentence and sentence not in seen:
            position = min((sentence.casefold().find(w) for w in q if w in sentence.casefold()), default=0)
            start=max(0,position-75)
            snippet=("…" if start else "")+sentence[start:start+190]+("…" if len(sentence)>start+190 else "")
            result.append(f"{snippet} [{i}]")
            seen.add(sentence)
        if len(result) == 1:
            break
    if not result:
        return "I couldn't find supporting evidence for that question in the selected documents."
    return "\n\n".join(result)

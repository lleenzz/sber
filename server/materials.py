"""Extract text from study documents without executing embedded content."""

import re
from io import BytesIO
from pathlib import PurePosixPath
from xml.etree.ElementTree import ParseError
from zipfile import BadZipFile, ZipFile

from defusedxml.ElementTree import fromstring
from defusedxml.common import DefusedXmlException
from pypdf import PdfReader
from pypdf.errors import PyPdfError

MAX_FILE_BYTES = 10 * 1024 * 1024
MAX_TEXT = 24_000
MAX_PAGES = 100
MAX_MATERIALS = 5
MAX_CONTENT_BYTES = 2 * 1024 * 1024
WORD = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


class MaterialError(ValueError):
    pass


def extract_pdf(data: bytes) -> tuple[str, bool]:
    if not data.startswith(b"%PDF-"):
        raise MaterialError("Файл не распознан как PDF.")
    reader = PdfReader(BytesIO(data))
    if reader.is_encrypted:
        raise MaterialError("PDF защищён паролем. Загрузи копию без пароля.")
    pieces = []
    length = 0
    for index, page in enumerate(reader.pages):
        if index == MAX_PAGES:
            return "\n".join(pieces), True
        contents = page.get_contents()
        if contents is not None and len(contents.get_data()) > MAX_CONTENT_BYTES:
            raise MaterialError("Слишком сложная страница PDF. Попробуй загрузить часть документа.")
        text = (page.extract_text() or "").strip()
        if text:
            pieces.append(text)
            length += len(text) + 1
            if length > MAX_TEXT:
                return "\n".join(pieces), True
    return "\n".join(pieces), False


def extract_docx(data: bytes) -> tuple[str, bool]:
    with ZipFile(BytesIO(data)) as archive:
        if "[Content_Types].xml" not in archive.NameToInfo:
            raise MaterialError("Файл не распознан как DOCX.")
        document = archive.getinfo("word/document.xml")
        if document.file_size > MAX_CONTENT_BYTES:
            raise MaterialError("Слишком большой текст DOCX. Попробуй загрузить часть документа.")
        root = fromstring(archive.read(document))
    if root.tag != WORD + "document":
        raise MaterialError("Файл не распознан как DOCX.")
    paragraphs = (
        "".join(node.text or "" for node in paragraph.iter(WORD + "t"))
        for paragraph in root.iter(WORD + "p")
    )
    return "\n".join(paragraph for paragraph in paragraphs if paragraph.strip()), False


def extract_material(name: str, data: bytes) -> tuple[str, bool]:
    extension = PurePosixPath(name).suffix.lower()
    if extension not in {".pdf", ".docx"}:
        raise MaterialError("Поддерживаются файлы PDF и DOCX.")
    try:
        parser = extract_pdf if extension == ".pdf" else extract_docx
        text, truncated = parser(data)
    except MaterialError:
        raise
    except (PyPdfError, BadZipFile, ParseError, DefusedXmlException, ValueError, RuntimeError,
            KeyError, TypeError, IndexError, AttributeError, OSError, OverflowError) as error:
        raise MaterialError("Не удалось прочитать документ. Проверь формат и целостность файла.") from error
    text = text.strip()
    if not text:
        raise MaterialError("В документе не найден текст. Для скана нужен PDF с текстовым слоем.")
    return text[:MAX_TEXT], truncated or len(text) > MAX_TEXT


def material_context(materials: list[dict], topic: str, message: str) -> list[dict]:
    terms = set(re.findall(r"[^\W\d_]{4,}", (topic + " " + message).casefold()))
    context = []
    # Include a bounded excerpt from each attachment, favoring terms from the student's question.
    for material in materials:
        text = material["text"]
        chunks = (text[index:index + 1200] for index in range(0, len(text), 1000))
        excerpt = max(chunks, key=lambda chunk: len(terms & set(re.findall(r"[^\W\d_]{4,}", chunk.casefold()))))
        context.append({"name": material["name"], "excerpt": excerpt})
    return context

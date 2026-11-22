"""
Quotes and invoices as PDF files (D-079).

A small PDF writer using only the standard library: PDF's built-in
Helvetica fonts, text and lines on A4 pages. A PDF library (ReportLab,
WeasyPrint) would add a large dependency and a server image rebuild for
one page of text; this keeps the server unchanged and works for the
website and the app alike (the file is made on the server).

Limits: the built-in fonts cover Latin text only, so other characters
(e.g. Devanagari) are shown as "?". Names and items are normally typed
in English on PhotoSathi.
"""

from datetime import date

from .models import Document

PAGE_W, PAGE_H = 595, 842  # A4 in points.
MARGIN = 50

# Helvetica character widths (per 1000 units) for what invoices mostly
# contain; anything else uses an average. Enough to right-align amounts
# and wrap lines; it never needs to be exact.
WIDTHS = {
    **dict.fromkeys("0123456789", 556),
    " ": 278,
    ",": 278,
    ".": 278,
    "-": 333,
    ":": 278,
    "/": 278,
    "(": 333,
    ")": 333,
    "i": 222,
    "l": 222,
    "j": 222,
    "t": 278,
    "f": 278,
    "r": 333,
    "I": 278,
    "m": 833,
    "w": 722,
    "M": 833,
    "W": 944,
}
AVERAGE = 556


def npr(amount: int) -> str:
    """NPR with Nepali (lakh) grouping: 150000 -> "NPR 1,50,000"."""
    digits = str(abs(int(amount)))
    if len(digits) > 3:
        head, tail = digits[:-3], digits[-3:]
        groups = []
        while len(head) > 2:
            groups.insert(0, head[-2:])
            head = head[:-2]
        if head:
            groups.insert(0, head)
        digits = ",".join(groups) + "," + tail
    return f"{'-' if amount < 0 else ''}NPR {digits}"


def text_width(text: str, size: float) -> float:
    """Approximate width of `text` in points."""
    return sum(WIDTHS.get(ch, AVERAGE) for ch in text) * size / 1000


def wrap(text: str, size: float, width: float) -> list[str]:
    """Split text into lines that fit `width`, keeping typed line breaks."""
    lines: list[str] = []
    for paragraph in str(text).splitlines() or [""]:
        line = ""
        for word in paragraph.split(" "):
            candidate = f"{line} {word}".strip()
            if text_width(candidate, size) <= width or not line:
                line = candidate
            else:
                lines.append(line)
                line = word
        lines.append(line)
    return lines


def _escape(text: str) -> str:
    """Text safe inside a PDF string, in the fonts' Latin-1 encoding."""
    text = text.encode("latin-1", "replace").decode("latin-1")
    return text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


class Page:
    """Drawing commands for one page, top-down coordinates."""

    def __init__(self) -> None:
        """An empty page."""
        self.ops: list[str] = []

    def text(
        self,
        x: float,
        y: float,
        value: str,
        size: float = 10,
        bold: bool = False,
        right: bool = False,
        grey: bool = False,
    ) -> None:
        """Write `value` with its top-left (or top-right) at x, y."""
        if right:
            x -= text_width(value, size)
        colour = "0.4 0.4 0.4 rg" if grey else "0 0 0 rg"
        font = "F2" if bold else "F1"
        self.ops.append(
            f"BT {colour} /{font} {size} Tf {x:.1f} {PAGE_H - y - size:.1f} Td "
            f"({_escape(value)}) Tj ET"
        )

    def line(self, x1: float, y: float, x2: float, weight: float = 0.5) -> None:
        """A horizontal rule."""
        self.ops.append(
            f"{weight} w 0.75 0.75 0.75 RG "
            f"{x1:.1f} {PAGE_H - y:.1f} m {x2:.1f} {PAGE_H - y:.1f} l S"
        )

    def stream(self) -> bytes:
        """The page's content stream."""
        return "\n".join(self.ops).encode("latin-1")


def build(pages: list[Page]) -> bytes:
    """Assemble pages into a PDF file."""
    objects: list[bytes] = []

    def add(body: bytes) -> int:
        objects.append(body)
        return len(objects)

    catalog = add(b"")  # Filled in once the pages object exists.
    pages_id = add(b"")
    regular = add(
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica "
        b"/Encoding /WinAnsiEncoding >>"
    )
    bold = add(
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold "
        b"/Encoding /WinAnsiEncoding >>"
    )
    kids = []
    for page in pages:
        content = page.stream()
        stream_id = add(
            b"<< /Length %d >>\nstream\n" % len(content) + content + b"\nendstream"
        )
        kids.append(
            add(
                (
                    f"<< /Type /Page /Parent {pages_id} 0 R "
                    f"/MediaBox [0 0 {PAGE_W} {PAGE_H}] "
                    f"/Resources << /Font << /F1 {regular} 0 R /F2 {bold} 0 R >> >> "
                    f"/Contents {stream_id} 0 R >>"
                ).encode()
            )
        )
    refs = " ".join(f"{k} 0 R" for k in kids)
    objects[catalog - 1] = f"<< /Type /Catalog /Pages {pages_id} 0 R >>".encode()
    objects[pages_id - 1] = (
        f"<< /Type /Pages /Kids [{refs}] /Count {len(kids)} >>".encode()
    )

    out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = []
    for number, body in enumerate(objects, start=1):
        offsets.append(len(out))
        out += f"{number} 0 obj\n".encode() + body + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode()
    for offset in offsets:
        out += f"{offset:010d} 00000 n \n".encode()
    out += (
        f"trailer\n<< /Size {len(objects) + 1} /Root {catalog} 0 R >>\n"
        f"startxref\n{xref}\n%%EOF\n"
    ).encode()
    return bytes(out)


def _date(value: date | None) -> str:
    """ "12 Dec 2026"."""
    return value.strftime("%d %b %Y") if value else ""


def document_pdf(document: Document) -> bytes:
    """
    The quote or invoice as a one- or multi-page A4 PDF: who it's from and
    for, the lines, discount and total, and the notes.
    """
    owner = document.owner
    right = PAGE_W - MARGIN
    pages = [Page()]
    page = pages[0]

    # Header: the business on the left, the document on the right.
    page.text(MARGIN, MARGIN, owner.display_name, size=18, bold=True)
    contact = [owner.user.email, ", ".join(filter(None, [owner.city, owner.district]))]
    for i, line in enumerate(filter(None, contact)):
        page.text(MARGIN, MARGIN + 26 + i * 13, line, size=9, grey=True)
    kind = "QUOTE" if document.kind == Document.Kind.QUOTE else "INVOICE"
    page.text(right, MARGIN, kind, size=18, bold=True, right=True)
    page.text(right, MARGIN + 26, document.number, size=10, right=True)
    page.text(
        right,
        MARGIN + 40,
        f"Date: {_date(document.issue_date)}",
        size=9,
        right=True,
        grey=True,
    )
    if document.due_date:
        label = "Valid until" if document.kind == Document.Kind.QUOTE else "Pay by"
        page.text(
            right,
            MARGIN + 53,
            f"{label}: {_date(document.due_date)}",
            size=9,
            right=True,
            grey=True,
        )

    y = MARGIN + 90
    client = document.client
    if client:
        page.text(MARGIN, y, "FOR", size=8, bold=True, grey=True)
        for line in filter(None, [client.name, client.phone, client.email]):
            y += 14
            page.text(MARGIN, y, line, size=10)
        y += 30
    for line in wrap(document.title, 13, right - MARGIN):
        page.text(MARGIN, y, line, size=13, bold=True)
        y += 17
    y += 10

    columns = {"qty": right - 200, "price": right - 95}

    def table_head(p: Page, top: float) -> float:
        p.text(MARGIN, top, "Description", size=9, bold=True)
        p.text(columns["qty"], top, "Qty", size=9, bold=True, right=True)
        p.text(columns["price"], top, "Unit price", size=9, bold=True, right=True)
        p.text(right, top, "Amount", size=9, bold=True, right=True)
        p.line(MARGIN, top + 16, right)
        return top + 24

    y = table_head(page, y)
    for item in document.items:
        quantity = int(item.get("quantity", 0))
        price = int(item.get("unit_price_npr", 0))
        lines = wrap(str(item.get("description", "")), 10, columns["qty"] - MARGIN - 40)
        if y + 14 * len(lines) > PAGE_H - MARGIN - 40:
            page = Page()
            pages.append(page)
            y = table_head(page, MARGIN)
        page.text(columns["qty"], y, str(quantity), size=10, right=True)
        page.text(columns["price"], y, npr(price), size=10, right=True)
        page.text(right, y, npr(quantity * price), size=10, right=True)
        for line in lines:
            page.text(MARGIN, y, line, size=10)
            y += 14
        y += 4
    page.line(MARGIN, y, right)
    y += 12

    def total_row(label: str, value: str, bold: bool = False) -> None:
        nonlocal y
        page.text(
            columns["price"], y, label, size=11 if bold else 10, bold=bold, right=True
        )
        page.text(right, y, value, size=11 if bold else 10, bold=bold, right=True)
        y += 18

    total_row("Subtotal", npr(document.subtotal))
    if document.discount_npr:
        total_row("Discount", npr(-document.discount_npr))
    total_row("Total", npr(document.total), bold=True)
    if document.status == Document.Status.PAID:
        total_row("Status", "PAID", bold=True)

    if document.notes:
        y += 16
        page.text(MARGIN, y, "NOTES", size=8, bold=True, grey=True)
        y += 14
        for line in wrap(document.notes, 9, right - MARGIN):
            if y > PAGE_H - MARGIN - 30:
                page = Page()
                pages.append(page)
                y = MARGIN
            page.text(MARGIN, y, line, size=9)
            y += 12

    for p in pages:
        p.text(
            MARGIN,
            PAGE_H - MARGIN,
            "Amounts in Nepali rupees. Made with PhotoSathi.",
            size=8,
            grey=True,
        )
    return build(pages)

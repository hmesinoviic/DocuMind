import io
import math
import unittest
from docx import Document
from pypdf import PdfWriter
from engine import embedding, extract, split_pages, excerpt_answer

class EngineTests(unittest.TestCase):
    def test_embedding_deterministic_normalized(self):
        a = embedding("Document retention policy")
        self.assertEqual(a, embedding("Document retention policy"))
        self.assertEqual(len(a), 384)
        self.assertAlmostEqual(sum(x*x for x in a), 1)
        self.assertGreater(sum(x*y for x,y in zip(a, embedding("retention policy"))),
                           sum(x*y for x,y in zip(a, embedding("watermelon recipe"))))
    def test_text_and_docx(self):
        self.assertEqual(extract("demo.txt", b"Hello world"), [(None,"Hello world")])
        document = Document(); document.add_paragraph("Project budget is 1200 EUR.")
        out=io.BytesIO(); document.save(out)
        self.assertIn("1200 EUR", extract("test.docx",out.getvalue())[0][1])
    def test_empty_pdf_rejected(self):
        writer = PdfWriter(); writer.add_blank_page(width=200,height=200)
        out=io.BytesIO(); writer.write(out)
        with self.assertRaises(ValueError): extract("scan.pdf",out.getvalue())
    def test_chunking(self):
        chunks = split_pages([(7,"word " * 400)])
        self.assertGreater(len(chunks), 1)
        self.assertTrue(all(x["page"] == 7 and len(x["text"]) <= 850 for x in chunks))
        self.assertEqual([x["index"] for x in chunks],list(range(len(chunks))))
    def test_grounded_answer_and_refusal(self):
        sources=[{"text":"Refund requests must be filed within 30 days."}]
        self.assertIn("30 days",excerpt_answer("What is the refund deadline?",sources))
        self.assertIn("[1]",excerpt_answer("What is the refund deadline?",sources))
        self.assertIn("couldn't find",excerpt_answer("Pineapple recipe?",sources))
    def test_invalid_file(self):
        with self.assertRaises(ValueError): extract("app.exe",b"hello")

if __name__ == "__main__": unittest.main()

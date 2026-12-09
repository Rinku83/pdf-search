const express = require("express");
const multer = require("multer");
const pdfjsLib = require("pdfjs-dist/legacy/build/pdf.js");
const path = require("path");

const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === "application/pdf" || file.originalname.toLowerCase().endsWith(".pdf")) cb(null, true);
    else cb(new Error("Please upload a PDF file."));
  }
});

app.use(express.static(path.join(__dirname, "public")));

app.post("/api/search", upload.single("pdf"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "Please choose a PDF file." });
    const term = String(req.body.term || "").trim();
    if (!term) return res.status(400).json({ error: "Enter a word, number or date to search." });

    const data = new Uint8Array(req.file.buffer);
    const pdf = await pdfjsLib.getDocument({ data }).promise;
    const results = [];
    const needle = term.toLocaleLowerCase();

    for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
      const page = await pdf.getPage(pageNo);
      const content = await page.getTextContent();
      const text = content.items.map(item => item.str).join(" ").replace(/\s+/g, " ").trim();
      const lower = text.toLocaleLowerCase();

      let from = 0;
      while (true) {
        const at = lower.indexOf(needle, from);
        if (at < 0) break;
        const start = Math.max(0, at - 100);
        const end = Math.min(text.length, at + term.length + 140);
        results.push({
          page: pageNo,
          match: text.slice(start, end),
          position: at
        });
        from = at + Math.max(needle.length, 1);
        if (results.length >= 1000) break;
      }
      if (results.length >= 1000) break;
    }
    res.json({ fileName: req.file.originalname, pages: pdf.numPages, term, count: results.length, results });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not read this PDF. It may be damaged or password-protected." });
  }
});

app.get("/health", (_req, res) => res.json({ ok: true }));
app.use((err, _req, res, _next) => res.status(400).json({ error: err.message || "Upload failed." }));

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`PDF Smart Search running on port ${port}`));

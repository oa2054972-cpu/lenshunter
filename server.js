import express from "express";
import multer from "multer";
import FormData from "form-data";
import axios from "axios";
import dotenv from "dotenv";

dotenv.config();
const app = express();
const PORT = process.env.PORT || 3000;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype);
    cb(ok ? null : new Error("الأنواع المدعومة: JPG وPNG وWEBP"), ok);
  }
});

app.use(express.static("public"));

app.post("/api/search", upload.single("image"), async (req, res) => {
  try {
    if (!process.env.SERPAPI_KEY) {
      return res.status(503).json({ error: "أضف مفتاح SerpApi في ملف .env أولاً." });
    }
    if (!req.file) return res.status(400).json({ error: "اختر صورة أولاً." });

    // SerpApi Image API currently accepts images up to 500 KB.
    if (req.file.size > 500 * 1024) {
      return res.status(400).json({ error: "حجم الصورة أكبر من 500 كيلوبايت. اختر صورة أصغر." });
    }

    const form = new FormData();
    form.append("image", req.file.buffer, {
      filename: "search-image",
      contentType: req.file.mimetype
    });
    form.append("api_key", process.env.SERPAPI_KEY);

    const uploaded = await axios.post("https://serpapi.com/image", form, {
      headers: form.getHeaders(),
      maxBodyLength: Infinity,
      timeout: 60000
    });

    if (!uploaded.data.image_id) {
      return res.status(502).json({ error: uploaded.data.error || "تعذر تجهيز الصورة للبحث." });
    }

    const result = await axios.get("https://serpapi.com/search.json", {
      params: {
        engine: "google_lens",
        image_id: uploaded.data.image_id,
        api_key: process.env.SERPAPI_KEY,
        hl: "ar",
        country: "eg",
        type: "all"
      },
      timeout: 90000
    });

    res.json({
      visual_matches: result.data.visual_matches || [],
      exact_matches: result.data.exact_matches || [],
      search_metadata: result.data.search_metadata || {},
      error: result.data.error || null
    });
  } catch (err) {
    const apiMessage = err.response?.data?.error;
    console.error("Image search failed:", apiMessage || err.message);
    res.status(err.response?.status || 500).json({
      error: apiMessage || "حدث خطأ أثناء البحث. تحقق من مفتاح API والاتصال بالإنترنت."
    });
  }
});

app.use((err, _req, res, _next) => {
  res.status(400).json({ error: err.message || "طلب غير صالح." });
});

app.listen(PORT, "0.0.0.0", () => console.log(`Image Finder Pro running on port ${PORT}`));

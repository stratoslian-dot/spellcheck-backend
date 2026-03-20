const express = require("express");
const cors = require("cors");

const app = express();
const PORT = process.env.PORT || 3000;

const LANGUAGETOOL_URL =
  process.env.LANGUAGETOOL_URL ||
  "https://languagetool-production-9700.up.railway.app";

app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.get("/health", (req, res) => {
  res.json({ ok: true });
});

app.post("/check", async (req, res) => {
  try {
    const { text, mode } = req.body || {};

    if (!text || !text.trim()) {
      return res.status(400).json({
        success: false,
        error: "Λείπει το κείμενο."
      });
    }

    if (!mode || !["spellcheck", "grammar"].includes(mode)) {
      return res.status(400).json({
        success: false,
        error: "Το mode πρέπει να είναι spellcheck ή grammar."
      });
    }

    const params = new URLSearchParams();
    params.append("text", text);
    params.append("language", "el");

    const ltResponse = await fetch(`${LANGUAGETOOL_URL}/v2/check`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: params.toString()
    });

    if (!ltResponse.ok) {
      throw new Error(`LanguageTool returned ${ltResponse.status}`);
    }

    const ltData = await ltResponse.json();
    const matches = Array.isArray(ltData.matches) ? ltData.matches : [];

    const filteredMatches = matches.filter((match) => {
      const issueType = match?.rule?.issueType || "";
      const categoryId = match?.rule?.category?.id || "";

      if (mode === "spellcheck") {
        return issueType === "misspelling" || categoryId === "TYPOS";
      }

      if (mode === "grammar") {
        return issueType !== "misspelling";
      }

      return true;
    });

    const results = filteredMatches.map((match) => {
      const original = text.substring(match.offset, match.offset + match.length);
      const suggestion =
        Array.isArray(match.replacements) && match.replacements.length > 0
          ? match.replacements[0].value
          : "";

      return {
        original,
        suggestion,
        message: match.message,
        offset: match.offset,
        length: match.length
      };
    });

    res.json({
      success: true,
      count: results.length,
      results
    });
  } catch (error) {
    console.error("Backend error:", error);
    res.status(500).json({
      success: false,
      error: error.message || "Internal server error"
    });
  }
});

app.listen(PORT, () => {
  console.log(`Backend running on port ${PORT}`);
});

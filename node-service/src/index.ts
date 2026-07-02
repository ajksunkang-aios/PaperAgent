import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { getProvider, listProtocols } from "./llm/provider.js";
import { getLlmConfigHandler, putLlmConfigHandler, testLlmConfigHandler } from "./routes/config.js";
import { initLlmConfig } from "./config/llmConfig.js";
import { streamChat } from "./routes/chat.js";
import {
  embedChunks,
  exportPaperNotes,
  getPaperMeta,
  getPaperPdf,
  loadPaper,
  resetPaper,
  streamInsight,
} from "./routes/paper.js";

initLlmConfig();

const app = express();
const PORT = Number(process.env.PORT ?? 3001);

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());

app.get("/health", (_req, res) => {
  res.json({ status: "ok", protocols: listProtocols() });
});

app.get("/api/config/llm", getLlmConfigHandler);
app.put("/api/config/llm", putLlmConfigHandler);
app.post("/api/config/llm/test", testLlmConfigHandler);

app.post("/api/paper/load", loadPaper);
app.get("/api/paper/meta", getPaperMeta);
app.get("/api/paper/pdf", getPaperPdf);
app.post("/api/paper/embed", embedChunks);
app.get("/api/paper/insight", streamInsight);
app.post("/api/paper/reset", resetPaper);
app.post("/api/paper/export", exportPaperNotes);
app.post("/api/paper/chat", streamChat);

app.listen(PORT, () => {
  console.log(`如果论文能说话 API listening on http://localhost:${PORT}`);
});

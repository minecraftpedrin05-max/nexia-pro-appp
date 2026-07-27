// Roda o modelo de IA numa thread separada (Web Worker), pra thread principal
// (e o React) nunca travarem enquanto a IA tá gerando resposta.

let generatorPromise = null;

function getGenerator() {
  if (!generatorPromise) {
    generatorPromise = import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.2/+esm")
      .then((lib) =>
        lib.pipeline("text-generation", "HuggingFaceTB/SmolLM2-135M-Instruct", {
          dtype: "q4",
          progress_callback: (p) => {
            if (p?.status === "progress" && p.total) {
              self.postMessage({ type: "progress", progress: Math.min(99, Math.round((p.loaded / p.total) * 100)) });
            }
          },
        })
      );
  }
  return generatorPromise;
}

self.addEventListener("message", async (e) => {
  const msg = e.data || {};

  if (msg.type === "load") {
    try {
      await getGenerator();
      self.postMessage({ type: "ready" });
    } catch (err) {
      generatorPromise = null;
      self.postMessage({ type: "load-error", message: (err && err.message) || String(err) });
    }
    return;
  }

  if (msg.type === "generate") {
    const { requestId, chatMessages, options } = msg;
    try {
      const generator = await getGenerator();
      const output = await generator(chatMessages, options);
      const lastTurn = output?.[0]?.generated_text?.at?.(-1);
      const text = (lastTurn?.content || "").trim();
      self.postMessage({ type: "result", requestId, text });
    } catch (err) {
      self.postMessage({ type: "generate-error", requestId, message: (err && err.message) || String(err) });
    }
  }
});

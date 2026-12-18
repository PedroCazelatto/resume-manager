import { describe, expect, it } from "vitest";
import { z } from "zod";
import { LlmError, type LlmClient, type LlmRequest } from "../ports/llm-client";
import { createModelGate } from "./model-gate";

/** A model whose calls end when the test says so, recording the order they started in. */
function manualModel() {
  const started: string[] = [];
  const ends = new Map<string, () => void>();
  const llm: LlmClient = {
    model: "test-model",
    contextTokens: 8192,
    generate: <T,>(request: LlmRequest<T>) =>
      new Promise<T>((resolve) => {
        started.push(request.prompt);
        ends.set(request.prompt, () => resolve({} as T));
      }),
  };
  return { llm, started, ends };
}

const request = (prompt: string, signal?: AbortSignal): LlmRequest<object> => ({ system: "", prompt, schema: z.object({}), temperature: 0, signal });
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("the model gate (F45)", () => {
  it("lets one call through at a time", async () => {
    const { llm, started, ends } = manualModel();
    const queue = createModelGate().client(llm, "queue");

    const first = queue.generate(request("a"));
    const second = queue.generate(request("b"));
    await settle();
    expect(started).toEqual(["a"]);

    ends.get("a")!();
    await first;
    await settle();
    expect(started).toEqual(["a", "b"]);
    ends.get("b")!();
    await second;
  });

  it("lets the extension's call go ahead of the waiting ones, as soon as the current call ends", async () => {
    const { llm, started, ends } = manualModel();
    const gate = createModelGate();
    const queue = gate.client(llm, "queue");
    const extension = gate.client(llm, "first");

    void queue.generate(request("resume step 1"));
    void queue.generate(request("resume step 2"));
    void extension.generate(request("extension"));
    await settle();
    expect(started).toEqual(["resume step 1"]);

    ends.get("resume step 1")!();
    await settle();
    expect(started).toEqual(["resume step 1", "extension"]);

    ends.get("extension")!();
    await settle();
    expect(started).toEqual(["resume step 1", "extension", "resume step 2"]);
  });

  it("drops a waiting call whose run was cancelled, and the next one still gets its turn", async () => {
    const { llm, started, ends } = manualModel();
    const queue = createModelGate().client(llm, "queue");
    const cancel = new AbortController();

    void queue.generate(request("a"));
    const cancelled = queue.generate(request("b", cancel.signal));
    const third = queue.generate(request("c"));
    cancel.abort();
    await expect(cancelled).rejects.toBeInstanceOf(LlmError);

    ends.get("a")!();
    await settle();
    expect(started).toEqual(["a", "c"]);
    ends.get("c")!();
    await third;
  });

  it("frees the gate when a call fails", async () => {
    const gate = createModelGate();
    const failing = gate.client({ model: "m", contextTokens: 1, generate: () => Promise.reject(new LlmError("ollama", "down")) }, "queue");
    const { llm, started, ends } = manualModel();
    const working = gate.client(llm, "queue");

    await expect(failing.generate(request("x"))).rejects.toThrow("down");
    const next = working.generate(request("y"));
    await settle();
    expect(started).toEqual(["y"]);
    ends.get("y")!();
    await next;
  });

  it("keeps the model for every call of one turn, so no waiting call slips in between (F77)", async () => {
    const { llm, started, ends } = manualModel();
    const gate = createModelGate();
    const queue = gate.client(llm, "queue");

    void queue.generate(request("resume step 1"));
    void queue.generate(request("resume step 2"));
    const turn = gate.turn(llm, "first", async (model) => {
      const kind = model.generate(request("page kind"));
      await settle();
      ends.get("page kind")!();
      await kind;
      const fill = model.generate(request("fill"));
      await settle();
      ends.get("fill")!();
      return fill;
    });
    await settle();
    ends.get("resume step 1")!();
    await turn;
    await settle();

    expect(started).toEqual(["resume step 1", "page kind", "fill", "resume step 2"]);
  });

  it("keeps the model's name and context size", () => {
    const { llm } = manualModel();
    const client = createModelGate().client(llm, "first");
    expect(client.model).toBe("test-model");
    expect(client.contextTokens).toBe(8192);
  });
});

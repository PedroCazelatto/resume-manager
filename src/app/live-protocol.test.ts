import { describe, expect, it } from "vitest";
import { allowedOrigin, readClientMessage, readCookie, readServerMessage } from "./live-protocol";

const RUN_ID = "0b6f7d2e-3c1a-4f7e-9a51-2d3c4b5a6f70";

describe("the app's WebSocket (F53)", () => {
  describe("allowedOrigin (Art. III.6)", () => {
    it("lets the app's own pages open it, on 127.0.0.1 or localhost", () => {
      expect(allowedOrigin("http://127.0.0.1:3000", "127.0.0.1:3000")).toBe(true);
      expect(allowedOrigin("http://localhost:3000", "localhost:3000")).toBe(true);
      expect(allowedOrigin("http://localhost:3000", "127.0.0.1:3000")).toBe(true);
    });

    it("refuses any other website", () => {
      expect(allowedOrigin("https://evil.example", "127.0.0.1:3000")).toBe(false);
      expect(allowedOrigin("http://evil.example:3000", "127.0.0.1:3000")).toBe(false);
    });

    it("refuses a site that made its own name point at 127.0.0.1", () => {
      expect(allowedOrigin("http://rebind.example:3000", "rebind.example:3000")).toBe(false);
    });

    it("refuses another port, another scheme, and a request without an origin or a host", () => {
      expect(allowedOrigin("http://127.0.0.1:4000", "127.0.0.1:3000")).toBe(false);
      expect(allowedOrigin("https://127.0.0.1:3000", "127.0.0.1:3000")).toBe(false);
      expect(allowedOrigin("chrome-extension://abcdef", "127.0.0.1:3000")).toBe(false);
      expect(allowedOrigin(undefined, "127.0.0.1:3000")).toBe(false);
      expect(allowedOrigin("http://127.0.0.1:3000", undefined)).toBe(false);
      expect(allowedOrigin("null", "127.0.0.1:3000")).toBe(false);
    });
  });

  describe("readClientMessage", () => {
    it("reads follow and unfollow with a run ID", () => {
      expect(readClientMessage(JSON.stringify({ type: "follow", runId: RUN_ID }))).toEqual({ type: "follow", runId: RUN_ID });
      expect(readClientMessage(JSON.stringify({ type: "unfollow", runId: RUN_ID, extra: 1 }))).toEqual({ type: "unfollow", runId: RUN_ID });
    });

    it("ignores anything else", () => {
      expect(readClientMessage("not json")).toBeNull();
      expect(readClientMessage("[]")).toBeNull();
      expect(readClientMessage(JSON.stringify({ type: "delete", runId: RUN_ID }))).toBeNull();
      expect(readClientMessage(JSON.stringify({ type: "follow" }))).toBeNull();
      expect(readClientMessage(JSON.stringify({ type: "follow", runId: "../../etc" }))).toBeNull();
    });
  });

  describe("readServerMessage", () => {
    it("reads the list, a run's events and their ends", () => {
      const home = { runs: [], list: [], skills: [] };
      expect(readServerMessage(JSON.stringify({ type: "home", home }))).toEqual({ type: "home", home });
      expect(readServerMessage(JSON.stringify({ type: "no-profile" }))).toEqual({ type: "no-profile" });
      const event = { type: "waiting" };
      expect(readServerMessage(JSON.stringify({ type: "run", runId: RUN_ID, event }))).toEqual({ type: "run", runId: RUN_ID, event });
      expect(readServerMessage(JSON.stringify({ type: "run-end", runId: RUN_ID }))).toEqual({ type: "run-end", runId: RUN_ID });
      expect(readServerMessage(JSON.stringify({ type: "run-unknown", runId: RUN_ID }))).toEqual({ type: "run-unknown", runId: RUN_ID });
    });

    it("ignores anything else", () => {
      expect(readServerMessage("{")).toBeNull();
      expect(readServerMessage(JSON.stringify({ type: "other" }))).toBeNull();
      expect(readServerMessage(JSON.stringify({ type: "home" }))).toBeNull();
      expect(readServerMessage(JSON.stringify({ type: "run", runId: RUN_ID }))).toBeNull();
      expect(readServerMessage(JSON.stringify({ type: "run-end" }))).toBeNull();
    });
  });

  describe("readCookie", () => {
    it("finds a cookie by its name", () => {
      expect(readCookie("theme=dark; profile=jane-doe; other=1", "profile")).toBe("jane-doe");
      expect(readCookie("profile=jane%2Ddoe", "profile")).toBe("jane-doe");
    });

    it("answers null without the cookie", () => {
      expect(readCookie(undefined, "profile")).toBeNull();
      expect(readCookie("myprofile=x; profiles=y", "profile")).toBeNull();
    });
  });
});

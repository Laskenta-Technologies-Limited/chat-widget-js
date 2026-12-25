"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const W = require("../src/chat-widget.js");

test("escapeHtml neutralises markup", () => {
  assert.equal(W.escapeHtml('<img src=x onerror="alert(1)">'), "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
});

test("renderMarkdown formats safely", () => {
  const html = W.renderMarkdown("**Hi** *there* `code`\nVisit [our site](https://laskentatech.pro)");
  assert.match(html, /<strong>Hi<\/strong>/);
  assert.match(html, /<em>there<\/em>/);
  assert.match(html, /<code>code<\/code>/);
  assert.match(html, /<br>/);
  assert.match(html, /<a href="https:\/\/laskentatech.pro" target="_blank" rel="noopener noreferrer">our site<\/a>/);
});

test("renderMarkdown never lets scripts through", () => {
  const html = W.renderMarkdown('<script>alert(1)</script> [x](javascript:alert(1))');
  assert.ok(!html.includes("<script>"));
  assert.ok(!html.includes('href="javascript'));
});

test("bare links become anchors", () => {
  assert.match(W.renderMarkdown("see https://example.com now"), /<a href="https:\/\/example.com"/);
});

test("matchFaq picks the best answer", () => {
  const faq = [
    { q: "delivery shipping time", a: "Delivery takes 2 to 4 days." },
    { q: "refund return policy", a: "Refunds within 14 days." },
    { q: "opening hours", a: "We open 8am to 8pm." },
  ];
  assert.equal(W.matchFaq("How long does delivery take?", faq), "Delivery takes 2 to 4 days.");
  assert.equal(W.matchFaq("can I return this and get a refund", faq), "Refunds within 14 days.");
  assert.equal(W.matchFaq("what are your hours", faq), "We open 8am to 8pm.");
  assert.equal(W.matchFaq("tell me a joke", faq), null);
  assert.equal(W.matchFaq("anything", null), null);
});

test("parseSSE splits events and keeps the remainder", () => {
  const { events, rest } = W.parseSSE('data: {"delta":"Hel"}\n\ndata: {"delta":"lo"}\n\ndata: [DO');
  assert.deepEqual(events, ['{"delta":"Hel"}', '{"delta":"lo"}']);
  assert.equal(rest, "data: [DO");
});

test("configFromDataset reads data attributes", () => {
  const cfg = W.configFromDataset({ endpoint: "/chat", title: "Help", faq: '[{"q":"a","a":"b"}]', ignored: "x" });
  assert.deepEqual(cfg, { endpoint: "/chat", title: "Help", faq: [{ q: "a", a: "b" }] });
});

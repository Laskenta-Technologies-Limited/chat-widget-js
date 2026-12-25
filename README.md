# chat-widget-js

![tests](https://github.com/Laskenta-Technologies-Limited/chat-widget-js/actions/workflows/ci.yml/badge.svg)
![size](https://img.shields.io/badge/size-~15kb-brightgreen)
![dependencies](https://img.shields.io/badge/dependencies-none-brightgreen)
![license](https://img.shields.io/badge/license-MIT-green)

Add a modern chat assistant to any website with **one script tag**. No framework, no build step, no dependencies. Connect it to your own AI agent or support backend, or run it in FAQ mode with no backend at all.

Works on WordPress, Wix custom code, Shopify, Laravel, plain HTML and anything else that can load a script.

Built by [Laskenta Technologies Limited](https://laskentatech.pro), an AI agents company. This is the same widget pattern we put on client websites.

## Features

* One tag install with `data-` attributes, or a JavaScript API for full control
* **Streaming replies** (server sent events) or plain JSON replies
* **FAQ mode:** answers common questions offline with keyword matching, and automatically falls back to it if your backend is down
* **WhatsApp handoff** button for customers who prefer a human
* Light, dark or automatic theme, custom accent colour, left or right position
* Remembers the conversation on the visitor's device (localStorage, failure safe)
* Safe rendering: all text is escaped before a tiny markdown formatter adds bold, italics, code and links
* Accessible: dialog role, aria labels, live region, Escape to close, Enter to send
* Full screen on mobile
* Ready made backends for **FastAPI** (streaming, any OpenAI compatible model) and **PHP** (shared hosting)

## Install in 30 seconds

```html
<script src="https://cdn.jsdelivr.net/gh/Laskenta-Technologies-Limited/chat-widget-js@main/src/chat-widget.js"
        data-endpoint="https://api.yoursite.com/chat"
        data-title="Talk to us"
        data-subtitle="Replies in under a minute"
        data-accent="#16a34a"
        data-whatsapp="2348000000000"></script>
```

FAQ only, no server needed:

```html
<script src=".../chat-widget.js"
        data-faq='[{"q":"delivery shipping","a":"We deliver in 1 to 3 days."},{"q":"refund return","a":"Returns within 14 days."}]'></script>
```

## JavaScript API

```html
<script src="chat-widget.js" data-auto-init="false"></script>
<script>
  const chat = ChatWidget.init({
    endpoint: "/chat",
    title: "Brightmart Support",
    greeting: "Hello! How can we help?",
    theme: "auto",
    position: "right",
    headers: { "X-Site": "brightmart" },
    faq: [{ q: "opening hours", a: "We open 8am to 9pm." }],
  });
  // chat.open(), chat.close(), chat.send("Hi"), chat.destroy()
</script>
```

## Backend contract

The widget sends:

```json
POST /chat
{ "message": "Where is my order?", "history": [{"role":"user","content":"..."}], "session_id": "s_abc", "page": "https://..." }
```

Your server replies with either JSON:

```json
{ "reply": "Your order ships tomorrow." }
```

or a `text/event-stream` of `data: {"delta": "partial text"}` lines ending with `data: [DONE]`.

Two working backends are in `server-examples/`:

* `fastapi_server.py` streams from OpenAI, Groq, Together, OpenRouter or a local Ollama server
* `chat.php` for shared hosting, keeps your API key on the server

Never put an API key in front end code.

## Try the demo

```bash
git clone https://github.com/Laskenta-Technologies-Limited/chat-widget-js.git
cd chat-widget-js
python -m http.server 8080
```

Open http://localhost:8080 and ask about delivery, refunds, payments or opening hours.

## Tests

```bash
npm test
```

## Want a real AI agent behind it?

Laskenta Technologies builds AI agents that answer customers, take orders, book appointments and hand off to your team on WhatsApp. support@laskentatech.pro

## License

MIT, Copyright 2026 Laskenta Technologies Limited. If you use it on your site, a star would make our day.

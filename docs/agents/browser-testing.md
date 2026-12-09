# Manually testing file upload in a browser session

The `file_upload` browser tool rejects host filesystem paths in this environment ("no longer accepts host filesystem paths"). Clicking the hidden file input directly doesn't work either — it opens a native OS picker the tool can't see.

To exercise this app's upload area (drag-drop or file dialog) from a live browser session, use `javascript_tool` to construct a `File` in-page and dispatch it through the input's `change` event:

```js
const input = document.querySelector('input[type="file"]');
const bytes = new Uint8Array([1, 2, 3]); // any non-empty payload
const file = new File([bytes], "sample.png", { type: "image/png" });
const dt = new DataTransfer();
dt.items.add(file);
input.files = dt.files;
input.dispatchEvent(new Event("change", { bubbles: true }));
```

This drives the real `onChange` handler and the real `/api/extract` request, so it's suitable for checking the live Processing → Ok/Flagged/Failed status flow end-to-end, not just the pure domain logic.

## Binary-file fetches can come back empty, indistinguishable from a real bug

A `fetch()` of a binary file (PDF, image) from inside a browser session can be silently intercepted and returned as an empty `200`/`204` — this looks exactly like a server bug from inside the browser tool, but isn't one. On one developer's laptop the actual cause was Internet Download Manager hooking PDF responses; in an automated browser-tool session it can be the tool's own download-safety interception. Either way, don't treat an in-browser fetch result on a binary payload as proof of an app bug (or proof of its absence) without cross-checking via `curl` or a plain Node `fetch` outside the browser.

Checking that the fetched bytes actually start with the right magic header (e.g. `%PDF-`) before trusting them turns this failure mode into the app's own friendly error instead of a confusing downstream 500.

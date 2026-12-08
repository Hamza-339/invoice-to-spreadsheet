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

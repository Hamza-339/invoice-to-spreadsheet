# One request per Document, not one request per Batch

The frontend sends each Document in the Batch as its own request to the extraction endpoint, rather than bundling the whole Batch into a single request.

This is forced by Vercel Hobby's request body limit (4.5 MB): a single request carrying up to 10 files at 4 MB each would routinely exceed it. It also means each Document's row in the table can go live as soon as that file's Extraction finishes, instead of the whole Batch blocking on its slowest file. The cost is that a Batch is no longer atomic — some Documents can succeed while others fail or are still Processing — which the UI's per-row Status already accounts for, so this has no further downstream cost.

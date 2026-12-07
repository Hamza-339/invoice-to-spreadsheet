# Stateless server; the browser holds Batch state

The server has no database and no blob storage. Each request processes one Document (Extraction + Reconciliation Check) and returns JSON; the uploaded file and the result are not retained server-side. The browser holds the entire Batch's state in memory for the session, including edits made during Review. Refreshing the page loses the Batch.

We chose this to keep the app at zero running cost on Vercel Hobby and to avoid holding other people's financial documents anywhere after the response is sent. The trade-off is durability: there's no recovery from a refresh, no multi-device continuation, and no server-side audit trail. For a stateless portfolio demo this is the right side of that trade-off; a production tool handling real client invoices would likely need at least a short-lived persisted Batch.

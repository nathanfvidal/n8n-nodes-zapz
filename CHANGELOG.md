# Changelog

## 0.4.0

- New Message operations: Send List, Send Poll, Send Location, Send Contact, Send Link Button, React, Get Many (chat
  history), Get Media (download as base64) and Delete (QR Code connections only).
- New Chat operation: Send Typing.
- New Form operations: Get Many and Get Responses.
- New Template resource with Get Many.
- Errors now show the ZAPZ API explanation and code (for example `nao_suportado`) instead of n8n's generic
  "Your request is invalid" text, also when the node runs as an AI agent tool.

## 0.3.0

- Node interface, messages and README in English, as required for n8n verification.
- Renamed Form parameters to `formId` and `formMessage` (the API fields are unchanged). Workflows built with 0.2.x
  need these two fields filled again.

## 0.2.1

- First release published from GitHub Actions with npm provenance. No code changes since 0.2.0.

## 0.2.0

- First release: ZAPZ API credential, ZAPZ node (10 operations) and ZAPZ Trigger with signature verification.

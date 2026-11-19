---
inclusion: always
---

# Privacy rules

- **Nothing leaves the device.** Family health data (people, conditions, links, confirmed fields) is stored only in the user's browser (IndexedDB), and certificate images are read by OCR running inside the browser. There is no server and no upload. Any code that sends user data over the network is a bug.
- The only network requests allowed are loading the app itself and its OCR model files.
- No analytics or third-party scripts that could receive personal data.
- Provide "Export my data" (JSON) and "Delete everything" buttons that are easy to find.
- Shared views (if built) are files the user explicitly exports and sends themselves.
- Living relatives: show a reminder to ask their permission before recording their health information.
- Test and demo data: only public-domain historical certificates (record source URL + license in `eval/`) or the fictional demo family (watermarked "FICTIONAL"). Never commit real living people's data.
- Never commit secrets or API keys of any kind.

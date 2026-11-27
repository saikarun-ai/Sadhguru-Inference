System Documentation & Setup
Software Requirements Specification (SRS), UML diagrams, and installation & OAuth configuration.

SRS Specification
UML Diagrams
Install & Config
DOC-ID: SADHGURU-SRS-1.2
ISO/IEC/IEEE 29148 Aligned
1. Scope & System Purpose
Sadhguru is a unified multi-provider AI inference engine and OpenAI-compatible gateway supporting 15 cloud, gateway, and local backends, paired with cognitive workflow profiles (Inner Engineering, SatyaSandha Wellness, Standard Engine) and the non-diagnostic Emoja reflection layer.

2. Functional Requirements Matrix
ID	Subsystem	Requirement	Priority
FR-01	Inference Router	Support Direct, Failover Chain, and Side-by-Side Compare (up to 3 providers) routing modes across 15+ providers.	Must
FR-02	Gateway API	Expose OpenAI-compatible POST /api/v1/chat/completions and GET /api/v1/models supporting sadhguru/auto and provider:model addressing.	Must
FR-03	Cognitive Profiles	Provide Inner Engineering, SatyaSandha Wellness, and Standard Engine workflows with fenced <user_message> prompt isolation.	Must
FR-04	Emoja Mirror	Execute text-only SUNO → DRISHTI → MUDRA/RANG/BINDU/KATHA → SETU pipeline producing 3–5 emojis, OKLCH hex palette, pattern, Shatkona scores, and 1 plain sentence.	Must
FR-05	Crisis Gate	Detect acute self-harm/abuse phrases locally; immediately suppress cards, colors, emojis, and audit logs while surfacing CrisisCard helplines.	Critical
FR-06	Emoja Commands	Support /card, /save, /drop (immediate local storage purge), /pause, /resume, /ground, /crisis, /mas, /katha, /consent, /help, and /quit.	Must
FR-07	OAuth PKCE	Provision OpenRouter keys and custom OAuth 2.0 Bearer tokens via popup authorization and /auth/callback postMessage bridge.	Should
FR-08	Intensity Log	Record before/after 1–10 intensity scores, compute deltas, and render trend sparklines with JSON/CSV telemetry export.	Should
3. Non-Functional & Safety Requirements
NFR-01
Security / SSRF
Server proxy validates HTTPS protocol, host allowlists, and DNS resolution to reject loopback and RFC-1918 private IPs.

NFR-02
Key Encryption
Browser-stored provider keys and OAuth tokens are encrypted at rest with WebCrypto AES-256-GCM (PBKDF2 120k iterations) + SHA-256 integrity checks.

NFR-03
Non-Diagnostic Guard
SETU outputs pass DIAGNOSTIC_BAN_REGEX filtering ("you are", "diagnos", "disorder", "I sense that"), verified by self-check T6.

NFR-04
Accessibility
RANG calculates WCAG 2.1 relative luminance contrast ratios across OKLCH palette stops, flagging pairs below 4.5:1.

NFR-05
Timeout Bounds
Upstream hosted inference calls abort at 45s; model catalog discovery and OAuth token exchanges abort at 15s.

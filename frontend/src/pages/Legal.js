import React from "react";

export function PrivacyPolicy() {
  return (
    <div style={{ maxWidth: "760px", margin: "0 auto", lineHeight: 1.7 }}>
      <p style={{ fontSize: "11px", letterSpacing: "0.2em", color: "var(--accent, #c9a96e)", textTransform: "uppercase", fontWeight: 600 }}>
        Legal
      </p>
      <h1 style={{ fontFamily: "'DM Serif Display', serif", fontSize: "30px", fontWeight: 400, marginBottom: "18px" }}>
        Privacy Policy
      </h1>
      <p style={{ color: "var(--text-secondary, #a1a1aa)", marginBottom: "14px" }}>
        BookAI Platform is designed with local-first privacy. AI questions and book lookups are processed against your configured backend and local LM Studio server—no third-party AI API keys are required.
      </p>
      <h2 style={{ fontSize: "17px", marginTop: "20px" }}>Data Stored</h2>
      <p style={{ color: "var(--text-secondary, #a1a1aa)" }}>
        When you create an account, post reviews, save reading progress, or create bookmarks/notes, that data is stored locally in the application&apos;s SQLite database. Passwords are salted and hashed with SHA-256 before storage.
      </p>
      <h2 style={{ fontSize: "17px", marginTop: "20px" }}>External Requests</h2>
      <p style={{ color: "var(--text-secondary, #a1a1aa)" }}>
        Searching or importing public-domain books sends requests to the Project Gutenberg / Gutendex API. No personal account data is sent to Gutendex.
      </p>
    </div>
  );
}

export function TermsOfService() {
  return (
    <div style={{ maxWidth: "760px", margin: "0 auto", lineHeight: 1.7 }}>
      <p style={{ fontSize: "11px", letterSpacing: "0.2em", color: "var(--accent, #c9a96e)", textTransform: "uppercase", fontWeight: 600 }}>
        Legal
      </p>
      <h1 style={{ fontFamily: "'DM Serif Display', serif", fontSize: "30px", fontWeight: 400, marginBottom: "18px" }}>
        Terms of Use
      </h1>
      <p style={{ color: "var(--text-secondary, #a1a1aa)", marginBottom: "14px" }}>
        BookAI Platform is provided open-source under the MIT License for educational and personal use.
      </p>
      <h2 style={{ fontSize: "17px", marginTop: "20px" }}>Public Domain Content</h2>
      <p style={{ color: "var(--text-secondary, #a1a1aa)" }}>
        Free books fetched from Project Gutenberg are in the public domain in the United States. Users are responsible for verifying copyright status in their own jurisdiction.
      </p>
      <h2 style={{ fontSize: "17px", marginTop: "20px" }}>Security Scans</h2>
      <p style={{ color: "var(--text-secondary, #a1a1aa)" }}>
        Automated link checks are provided as a best-effort safety aid and do not guarantee that external files or websites are free of risk.
      </p>
    </div>
  );
}

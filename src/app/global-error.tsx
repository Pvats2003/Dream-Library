"use client";

/**
 * Last resort when even the outer frame fails. Kept plain (no translations,
 * no app styles) because those may be what broke.
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="hi">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#f6f1e7", color: "#1d2a25" }}>
        <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24, textAlign: "center" }}>
          <div>
            <h1 style={{ fontSize: 26, margin: "0 0 8px" }}>कुछ गड़बड़ हो गई</h1>
            <p style={{ fontSize: 17, margin: "0 0 4px" }}>Something went wrong.</p>
            <p style={{ fontSize: 16, color: "#4d5a55", margin: "0 0 24px" }}>आपका डेटा सुरक्षित है। दोबारा कोशिश करें।</p>
            <button
              type="button"
              onClick={() => reset()}
              style={{ height: 48, padding: "0 24px", borderRadius: 12, border: 0, background: "#0e5440", color: "#fff", fontSize: 17, fontWeight: 600 }}
            >
              दोबारा कोशिश करें / Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}

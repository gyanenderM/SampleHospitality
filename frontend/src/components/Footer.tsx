export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div>
          <strong>HavenStay</strong> — Sample Hospitality Reservation Module (Booking.com-style architecture).
          No credentials, certificates, or live payment cards are used.
        </div>
        <div style={{ display: 'flex', gap: '18px', flexWrap: 'wrap' }}>
          <a href="/api/v1/openapi.json" target="_blank" rel="noreferrer">
            OpenAPI 3.0 Spec
          </a>
          <a href="/api/v1/health" target="_blank" rel="noreferrer">
            API Health
          </a>
          <a href="/api/v1/ready" target="_blank" rel="noreferrer">
            Readiness Check
          </a>
        </div>
      </div>
    </footer>
  );
}

export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'HavenStay Hospitality Reservation API',
    version: '1.0.0',
    description:
      'Production-ready Booking.com-style hospitality reservation module API with atomic inventory locking, idempotency, rate plans, promo codes, reviews, and property extranet operations. Zero credentials or certificates required.',
  },
  servers: [{ url: '/api/v1' }],
  paths: {
    '/health': { get: { summary: 'Liveness check', responses: { '200': { description: 'Service is healthy' } } } },
    '/ready': { get: { summary: 'Database readiness check', responses: { '200': { description: 'Service is ready' } } } },
    '/destinations': { get: { summary: 'List active destinations', responses: { '200': { description: 'Destination list' } } } },
    '/properties': { get: { summary: 'Search available properties with filters & sorting', responses: { '200': { description: 'Matching properties' } } } },
    '/properties/{idOrSlug}': { get: { summary: 'Get property details, room offers, rate plans, and reviews', responses: { '200': { description: 'Property detail' } } } },
    '/properties/{id}/reviews': { post: { summary: 'Submit a guest review', responses: { '201': { description: 'Review created' } } } },
    '/quotes': { post: { summary: 'Calculate live stay quote with nightly breakdown, promo code, taxes, and cancellation deadline', responses: { '200': { description: 'Calculated quote' } } } },
    '/promos': { get: { summary: 'List active promotional codes for demo transparency', responses: { '200': { description: 'Promo codes' } } } },
    '/reservations': { post: { summary: 'Atomically create a reservation (supports Idempotency-Key header)', responses: { '201': { description: 'Confirmed reservation' }, '409': { description: 'Insufficient inventory or stop-sell' } } } },
    '/reservations/lookup': { get: { summary: 'Lookup reservation by confirmationCode + pin or email', responses: { '200': { description: 'Reservation details' } } } },
    '/reservations/{code}': { patch: { summary: 'Modify reservation dates, rooms, or special requests', responses: { '200': { description: 'Modified reservation' } } } },
    '/reservations/{code}/cancel': { post: { summary: 'Cancel reservation, calculate refund, and restore inventory', responses: { '200': { description: 'Cancelled reservation' } } } },
    '/extranet/overview': { get: { summary: 'Operations KPIs (occupancy, revenue, arrivals, departures)', responses: { '200': { description: 'KPI overview' } } } },
    '/extranet/reservations': { get: { summary: 'List reservations with filters', responses: { '200': { description: 'Reservation list' } } } },
    '/extranet/reservations/{code}/status': { patch: { summary: 'Transition reservation status (CHECKED_IN, CHECKED_OUT, NO_SHOW, CANCELLED)', responses: { '200': { description: 'Updated reservation' } } } },
    '/extranet/inventory': { get: { summary: 'Get room inventory & rate calendar matrix', responses: { '200': { description: 'Inventory calendar' } } }, patch: { summary: 'Update daily rate, blocked rooms, stop-sell, or min stay', responses: { '200': { description: 'Updated inventory day' } } } },
    '/extranet/audit-logs': { get: { summary: 'Recent system, booking, and inventory audit trail', responses: { '200': { description: 'Audit logs' } } } },
  },
};

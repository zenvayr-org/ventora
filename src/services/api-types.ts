/**
 * GENERATED from the FastAPI OpenAPI document — do not edit by hand.
 * Regenerate: cd services/api && .venv/bin/python scripts/dump_openapi.py
 * Source of truth: docs/openapi.json (same generation run).
 * The API adapter's wire interfaces mirror these operations; contract
 * changes are versioned in docs/INTEGRATION_MATRIX_5.8.md.
 */

export type ApiOperation =
  | { method: "GET"; path: "/api/v1/admin/audit"; operationId: "adminAudit" }
  | { method: "GET"; path: "/api/v1/admin/health"; operationId: "adminHealth" }
  | { method: "GET"; path: "/api/v1/admin/moderation"; operationId: "moderationQueue" }
  | { method: "POST"; path: "/api/v1/admin/moderation/{event_id}/decision"; operationId: "moderationDecision" }
  | { method: "GET"; path: "/api/v1/admin/organizations"; operationId: "adminListOrganizations" }
  | { method: "POST"; path: "/api/v1/admin/organizations/{organization_id}/status"; operationId: "adminSetOrganizationStatus" }
  | { method: "GET"; path: "/api/v1/admin/outbox"; operationId: "adminOutbox" }
  | { method: "POST"; path: "/api/v1/admin/outbox/process"; operationId: "adminProcessOutbox" }
  | { method: "POST"; path: "/api/v1/admin/outbox/{outbox_id}/retry"; operationId: "adminRetryOutbox" }
  | { method: "GET"; path: "/api/v1/admin/overview"; operationId: "adminOverview" }
  | { method: "GET"; path: "/api/v1/admin/payment-reviews"; operationId: "listPaymentReviews" }
  | { method: "POST"; path: "/api/v1/admin/payment-reviews/{review_id}/resolve"; operationId: "resolvePaymentReview" }
  | { method: "POST"; path: "/api/v1/admin/payments/reconcile"; operationId: "reconcilePayments" }
  | { method: "GET"; path: "/api/v1/admin/refunds"; operationId: "listRefunds" }
  | { method: "POST"; path: "/api/v1/admin/refunds/{refund_id}/approve"; operationId: "approveRefund" }
  | { method: "POST"; path: "/api/v1/admin/refunds/{refund_id}/reject"; operationId: "rejectRefund" }
  | { method: "GET"; path: "/api/v1/admin/transactions"; operationId: "adminTransactions" }
  | { method: "GET"; path: "/api/v1/admin/users"; operationId: "adminListUsers" }
  | { method: "POST"; path: "/api/v1/admin/users/{user_id}/status"; operationId: "adminSetUserStatus" }
  | { method: "POST"; path: "/api/v1/auth/forgot-password"; operationId: "requestPasswordReset" }
  | { method: "POST"; path: "/api/v1/auth/refresh"; operationId: "refreshSession" }
  | { method: "POST"; path: "/api/v1/auth/register"; operationId: "register" }
  | { method: "POST"; path: "/api/v1/auth/resend-verification"; operationId: "resendVerification" }
  | { method: "POST"; path: "/api/v1/auth/reset-password"; operationId: "resetPassword" }
  | { method: "POST"; path: "/api/v1/auth/sign-in"; operationId: "signIn" }
  | { method: "POST"; path: "/api/v1/auth/sign-out"; operationId: "signOut" }
  | { method: "POST"; path: "/api/v1/auth/verify-email"; operationId: "verifyEmail" }
  | { method: "GET"; path: "/api/v1/categories"; operationId: "listCategories" }
  | { method: "POST"; path: "/api/v1/check-ins"; operationId: "createCheckin" }
  | { method: "GET"; path: "/api/v1/events"; operationId: "listPublishedEvents" }
  | { method: "GET"; path: "/api/v1/events/{slug}"; operationId: "getPublishedEvent" }
  | { method: "GET"; path: "/api/v1/favorites"; operationId: "listFavorites" }
  | { method: "DELETE"; path: "/api/v1/favorites/{event_id}"; operationId: "removeFavorite" }
  | { method: "PUT"; path: "/api/v1/favorites/{event_id}"; operationId: "addFavorite" }
  | { method: "GET"; path: "/api/v1/health"; operationId: "healthStatus" }
  | { method: "POST"; path: "/api/v1/holds"; operationId: "createHold" }
  | { method: "GET"; path: "/api/v1/holds/{hold_id}"; operationId: "getHold" }
  | { method: "POST"; path: "/api/v1/holds/{hold_id}/release"; operationId: "releaseHold" }
  | { method: "PUT"; path: "/api/v1/layouts/{layout_id}"; operationId: "replaceLayoutDraft" }
  | { method: "POST"; path: "/api/v1/layouts/{layout_id}/publish"; operationId: "publishLayout" }
  | { method: "POST"; path: "/api/v1/media/upload"; operationId: "uploadMedia" }
  | { method: "GET"; path: "/api/v1/media/{name}"; operationId: "getMedia" }
  | { method: "GET"; path: "/api/v1/notifications"; operationId: "listNotifications" }
  | { method: "GET"; path: "/api/v1/notifications/preferences"; operationId: "getNotificationPreferences" }
  | { method: "PUT"; path: "/api/v1/notifications/preferences"; operationId: "updateNotificationPreferences" }
  | { method: "POST"; path: "/api/v1/notifications/{notification_id}/read"; operationId: "markNotificationRead" }
  | { method: "GET"; path: "/api/v1/occurrences/{occurrence_id}/attendees"; operationId: "listAttendees" }
  | { method: "GET"; path: "/api/v1/occurrences/{occurrence_id}/check-ins"; operationId: "listCheckins" }
  | { method: "GET"; path: "/api/v1/occurrences/{occurrence_id}/inventory"; operationId: "inventorySnapshot" }
  | { method: "PUT"; path: "/api/v1/occurrences/{occurrence_id}/inventory-mapping"; operationId: "mapInventory" }
  | { method: "GET"; path: "/api/v1/occurrences/{occurrence_id}/promo-codes"; operationId: "listPromos" }
  | { method: "POST"; path: "/api/v1/occurrences/{occurrence_id}/promo-codes"; operationId: "createPromo" }
  | { method: "POST"; path: "/api/v1/occurrences/{occurrence_id}/promo-codes/validate"; operationId: "validatePromo" }
  | { method: "POST"; path: "/api/v1/occurrences/{occurrence_id}/ticket-types"; operationId: "createTicketType" }
  | { method: "GET"; path: "/api/v1/orders"; operationId: "listOwnOrders" }
  | { method: "POST"; path: "/api/v1/orders"; operationId: "createOrder" }
  | { method: "GET"; path: "/api/v1/orders/{order_id}"; operationId: "getOrder" }
  | { method: "POST"; path: "/api/v1/orders/{order_id}/checkout"; operationId: "createCheckout" }
  | { method: "GET"; path: "/api/v1/orders/{order_id}/receipt"; operationId: "getReceipt" }
  | { method: "POST"; path: "/api/v1/orders/{order_id}/refund-requests"; operationId: "requestRefund" }
  | { method: "GET"; path: "/api/v1/organizations"; operationId: "listMyOrganizations" }
  | { method: "POST"; path: "/api/v1/organizations"; operationId: "createOrganization" }
  | { method: "POST"; path: "/api/v1/organizations/invitations/accept"; operationId: "acceptInvitation" }
  | { method: "GET"; path: "/api/v1/organizations/{organization_id}"; operationId: "getOrganization" }
  | { method: "PATCH"; path: "/api/v1/organizations/{organization_id}"; operationId: "updateOrganization" }
  | { method: "GET"; path: "/api/v1/organizations/{organization_id}/attendees"; operationId: "organizerAttendees" }
  | { method: "GET"; path: "/api/v1/organizations/{organization_id}/attendees.csv"; operationId: "organizerAttendeesCsv" }
  | { method: "GET"; path: "/api/v1/organizations/{organization_id}/dashboard"; operationId: "organizerDashboard" }
  | { method: "GET"; path: "/api/v1/organizations/{organization_id}/events"; operationId: "listOrgEvents" }
  | { method: "POST"; path: "/api/v1/organizations/{organization_id}/events"; operationId: "createEvent" }
  | { method: "POST"; path: "/api/v1/organizations/{organization_id}/invitations"; operationId: "inviteMember" }
  | { method: "GET"; path: "/api/v1/organizations/{organization_id}/members"; operationId: "listOrganizationMembers" }
  | { method: "GET"; path: "/api/v1/organizations/{organization_id}/reports/sales"; operationId: "salesReport" }
  | { method: "POST"; path: "/api/v1/organizations/{organization_id}/staff-assignments"; operationId: "assignStaff" }
  | { method: "GET"; path: "/api/v1/organizations/{organization_id}/venues"; operationId: "listOrgVenues" }
  | { method: "POST"; path: "/api/v1/organizations/{organization_id}/venues"; operationId: "createVenue" }
  | { method: "GET"; path: "/api/v1/organizations/{slug}/profile"; operationId: "getOrganizationProfile" }
  | { method: "GET"; path: "/api/v1/payments/attempts/{attempt_id}"; operationId: "getPaymentAttempt" }
  | { method: "POST"; path: "/api/v1/payments/attempts/{attempt_id}/confirm"; operationId: "confirmPayment" }
  | { method: "POST"; path: "/api/v1/payments/webhooks/{provider}"; operationId: "paymentWebhook" }
  | { method: "GET"; path: "/api/v1/readiness"; operationId: "readinessStatus" }
  | { method: "GET"; path: "/api/v1/recommendations"; operationId: "recommendations" }
  | { method: "GET"; path: "/api/v1/refund-requests"; operationId: "listOwnRefundRequests" }
  | { method: "GET"; path: "/api/v1/staff/occurrences"; operationId: "listStaffOccurrences" }
  | { method: "GET"; path: "/api/v1/studio/events/{event_id}"; operationId: "getStudioEvent" }
  | { method: "PATCH"; path: "/api/v1/studio/events/{event_id}"; operationId: "updateEvent" }
  | { method: "POST"; path: "/api/v1/studio/events/{event_id}/actions/{action}"; operationId: "eventLifecycle" }
  | { method: "POST"; path: "/api/v1/studio/events/{event_id}/occurrences"; operationId: "createOccurrence" }
  | { method: "GET"; path: "/api/v1/tickets"; operationId: "listTickets" }
  | { method: "GET"; path: "/api/v1/tickets/{ticket_id}"; operationId: "getTicket" }
  | { method: "GET"; path: "/api/v1/tickets/{ticket_id}/credential"; operationId: "getTicketCredential" }
  | { method: "POST"; path: "/api/v1/tickets/{ticket_id}/credential/rotate"; operationId: "rotateTicketCredential" }
  | { method: "GET"; path: "/api/v1/tickets/{ticket_id}/pdf"; operationId: "getTicketPdf" }
  | { method: "GET"; path: "/api/v1/tickets/{ticket_id}/qr.png"; operationId: "getTicketQr" }
  | { method: "GET"; path: "/api/v1/users/me"; operationId: "getMyProfile" }
  | { method: "PATCH"; path: "/api/v1/users/me"; operationId: "updateMyProfile" }
  | { method: "GET"; path: "/api/v1/venues"; operationId: "listVenues" }
  | { method: "GET"; path: "/api/v1/venues/{slug}"; operationId: "getVenue" }
  | { method: "PATCH"; path: "/api/v1/venues/{venue_id}"; operationId: "updateVenue" }
  | { method: "GET"; path: "/api/v1/venues/{venue_id}/layouts"; operationId: "listLayouts" }
  | { method: "POST"; path: "/api/v1/venues/{venue_id}/layouts"; operationId: "createLayoutDraft" };

export type ApiPath = ApiOperation["path"];
export type ApiOperationId = ApiOperation["operationId"];

export const API_OPERATION_COUNT = 101;

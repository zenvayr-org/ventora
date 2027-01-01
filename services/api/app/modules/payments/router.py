"""5.5 payment routes. Webhook is unauthenticated by session but verified by
provider signature over the exact raw body; browser redirect is never proof."""
import uuid

from fastapi import APIRouter, Depends, Header, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.modules.identity.deps import Principal, require_csrf
from app.modules.payments import service

router = APIRouter(tags=["Payments"])


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class CheckoutIn(Strict):
    return_url: str | None = Field(default=None, max_length=500)


class RefundIn(Strict):
    reason: str | None = Field(default=None, max_length=500)
    ticket_ids: list[uuid.UUID] | None = None


@router.post("/orders/{order_id}/checkout", operation_id="createCheckout")
def checkout(order_id: uuid.UUID, body: CheckoutIn, db: Session = Depends(get_db),
             principal: Principal = Depends(require_csrf)):
    return service.create_checkout(db, principal.user, order_id, body.return_url)


@router.get("/payments/attempts/{attempt_id}", operation_id="getPaymentAttempt")
def get_payment_attempt(attempt_id: uuid.UUID, db: Session = Depends(get_db),
                        principal: Principal = Depends(require_csrf)):
    return service.get_payment_attempt(db, principal.user, attempt_id)


@router.post("/payments/attempts/{attempt_id}/confirm", operation_id="confirmPayment")
def confirm_payment(attempt_id: uuid.UUID, db: Session = Depends(get_db),
                    principal: Principal = Depends(require_csrf)):
    return service.confirm_payment(db, principal.user, attempt_id)


@router.get("/orders", operation_id="listOwnOrders")
def list_orders(db: Session = Depends(get_db),
                principal: Principal = Depends(require_csrf)):
    return service.list_own_orders(db, principal.user)


@router.get("/refund-requests", operation_id="listOwnRefundRequests")
def list_own_refunds(db: Session = Depends(get_db),
                     principal: Principal = Depends(require_csrf)):
    return service.list_own_refunds(db, principal.user)


@router.get("/orders/{order_id}", operation_id="getOrder")
def get_order(order_id: uuid.UUID, db: Session = Depends(get_db),
              principal: Principal = Depends(require_csrf)):
    return service.get_order(db, principal.user, order_id)


@router.get("/orders/{order_id}/receipt", operation_id="getReceipt")
def get_receipt(order_id: uuid.UUID, db: Session = Depends(get_db),
                principal: Principal = Depends(require_csrf)):
    return service.get_receipt(db, principal.user, order_id)


@router.post("/payments/webhooks/{provider}", operation_id="paymentWebhook")
async def webhook(provider: str, request: Request, db: Session = Depends(get_db)):
    raw = await request.body()
    signature = request.headers.get("x-ventora-signature")
    return service.handle_webhook(db, provider, raw, signature)


@router.post("/orders/{order_id}/refund-requests", status_code=201,
             operation_id="requestRefund")
def request_refund(order_id: uuid.UUID, body: RefundIn, db: Session = Depends(get_db),
                   principal: Principal = Depends(require_csrf),
                   idempotency_key: str | None = Header(default=None, max_length=200)):
    return service.request_refund(db, principal.user, order_id, body.reason,
                                  body.ticket_ids, idempotency_key)


@router.get("/admin/refunds", operation_id="listRefunds")
def list_refunds(status: str | None = None, db: Session = Depends(get_db),
                 principal: Principal = Depends(require_csrf)):
    return service.list_refunds(db, principal.user, status)


@router.post("/admin/refunds/{refund_id}/approve", operation_id="approveRefund")
def approve_refund(refund_id: uuid.UUID, db: Session = Depends(get_db),
                   principal: Principal = Depends(require_csrf)):
    return service.decide_refund(db, principal.user, refund_id, approve=True)


@router.post("/admin/refunds/{refund_id}/reject", operation_id="rejectRefund")
def reject_refund(refund_id: uuid.UUID, db: Session = Depends(get_db),
                  principal: Principal = Depends(require_csrf)):
    return service.decide_refund(db, principal.user, refund_id, approve=False)


@router.get("/admin/payment-reviews", operation_id="listPaymentReviews")
def list_reviews(db: Session = Depends(get_db),
                 principal: Principal = Depends(require_csrf)):
    return service.list_reviews(db, principal.user)


@router.post("/admin/payment-reviews/{review_id}/resolve", operation_id="resolvePaymentReview")
def resolve_review(review_id: uuid.UUID, db: Session = Depends(get_db),
                   principal: Principal = Depends(require_csrf)):
    return service.resolve_review(db, principal.user, review_id)


@router.post("/admin/payments/reconcile", operation_id="reconcilePayments")
def reconcile(db: Session = Depends(get_db),
              principal: Principal = Depends(require_csrf)):
    return service.reconcile(db, principal.user)

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.db import get_db
from app.core.ratelimit import check_rate_limit
from app.core.security import make_access_token, new_token
from app.modules.identity import service
from app.modules.identity.deps import Principal, current_principal, require_csrf
from app.modules.identity.schemas import (
    ForgotIn, MessageOut, PatchMeIn, RefreshIn, RegisterIn, ResetIn, SessionOut, SignInIn, UserOut, VerifyIn,
)

router = APIRouter(tags=["Identity"])
GENERIC_REGISTER = {"message": "If this email can be registered, a verification message has been queued."}
GENERIC_FORGOT = {"message": "If an account exists for this email, a reset message has been queued."}


def _set_web_cookies(response: Response, session_token: str) -> None:
    s = get_settings()
    response.set_cookie(s.session_cookie_name, session_token, httponly=True, samesite="lax",
                        secure=s.secure_cookies, path="/", max_age=s.web_session_days * 86400)
    response.set_cookie(s.csrf_cookie_name, new_token(), httponly=False, samesite="lax",
                        secure=s.secure_cookies, path="/", max_age=s.web_session_days * 86400)


def _clear_cookies(response: Response) -> None:
    s = get_settings()
    response.delete_cookie(s.session_cookie_name, path="/")
    response.delete_cookie(s.csrf_cookie_name, path="/")


def _rate(request: Request, email: str) -> None:
    ip = request.client.host if request.client else "unknown"
    check_rate_limit(f"auth:{ip}:{service.normalize_email(email)}")


@router.post("/auth/register", status_code=201, response_model=MessageOut, operation_id="register")
def register(body: RegisterIn, request: Request, db: Session = Depends(get_db)):
    _rate(request, body.email)
    if service.register(db, body.email, body.display_name, body.password):
        return {"message": "Demo account auto-verified — no verification token needed. You can sign in now.",
                "auto_verified": True}
    return GENERIC_REGISTER


@router.post("/auth/verify-email", response_model=MessageOut, operation_id="verifyEmail")
def verify_email(body: VerifyIn, db: Session = Depends(get_db)):
    service.verify_email(db, body.token)
    return {"message": "Email verified. You can now sign in."}


@router.post("/auth/resend-verification", response_model=MessageOut, operation_id="resendVerification")
def resend(body: ForgotIn, request: Request, db: Session = Depends(get_db)):
    _rate(request, body.email)
    service.resend_verification(db, body.email)
    return GENERIC_REGISTER


@router.post("/auth/sign-in", response_model=SessionOut, operation_id="signIn")
def sign_in(body: SignInIn, request: Request, response: Response, db: Session = Depends(get_db)):
    _rate(request, body.email)
    user = service.authenticate(db, body.email, body.password)
    _, token = service.create_session(db, user, body.client)
    out = {"user": service.user_out(db, user)}
    if body.client == "WEB":
        _set_web_cookies(response, token)
    else:
        out.update(access_token=make_access_token(user.id), refresh_token=token,
                   expires_in_seconds=get_settings().access_token_minutes * 60)
    return out


@router.post("/auth/refresh", response_model=SessionOut, operation_id="refreshSession")
def refresh(body: RefreshIn, request: Request, response: Response, db: Session = Depends(get_db)):
    s = get_settings()
    token = body.refresh_token or request.cookies.get(s.session_cookie_name)
    if not token:
        from app.core.errors import ApiError
        raise ApiError(401, "INVALID_SESSION", "Session is invalid or has expired.")
    if not body.refresh_token:
        # Cookie path requires CSRF double-submit.
        principal = current_principal(request, db)
        require_csrf(request, principal)
    user, row, new_token_value = service.rotate_session(db, token)
    out = {"user": service.user_out(db, user)}
    if row.client == "WEB":
        _set_web_cookies(response, new_token_value)
    else:
        out.update(access_token=make_access_token(user.id), refresh_token=new_token_value,
                   expires_in_seconds=s.access_token_minutes * 60)
    return out


@router.post("/auth/sign-out", status_code=204, operation_id="signOut")
def sign_out(request: Request, response: Response, db: Session = Depends(get_db),
             principal: Principal = Depends(require_csrf)):
    if principal.session is not None:
        service.revoke_family(db, principal.session.family_id)
    _clear_cookies(response)
    response.status_code = 204
    return response


@router.post("/auth/forgot-password", response_model=MessageOut, operation_id="requestPasswordReset")
def forgot(body: ForgotIn, request: Request, db: Session = Depends(get_db)):
    _rate(request, body.email)
    service.forgot_password(db, body.email)
    return GENERIC_FORGOT


@router.post("/auth/reset-password", response_model=MessageOut, operation_id="resetPassword")
def reset(body: ResetIn, db: Session = Depends(get_db)):
    service.reset_password(db, body.token, body.password)
    return {"message": "Password updated. Sign in with your new password."}


@router.get("/users/me", response_model=UserOut, operation_id="getMyProfile")
def me(db: Session = Depends(get_db), principal: Principal = Depends(current_principal)):
    return service.user_out(db, principal.user)


@router.patch("/users/me", response_model=UserOut, operation_id="updateMyProfile")
def patch_me(body: PatchMeIn, db: Session = Depends(get_db),
             principal: Principal = Depends(require_csrf)):
    principal.user.display_name = body.display_name.strip()
    if body.city is not None:
        principal.user.city = body.city.strip() or None
    db.flush()
    return service.user_out(db, principal.user)

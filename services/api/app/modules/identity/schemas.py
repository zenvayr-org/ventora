import uuid

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class RegisterIn(Strict):
    email: EmailStr
    display_name: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=12, max_length=128)


class SignInIn(Strict):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)
    client: str = Field(pattern="^(WEB|NATIVE)$")


class RefreshIn(Strict):
    refresh_token: str | None = None


class ForgotIn(Strict):
    email: EmailStr


class ResetIn(Strict):
    token: str
    password: str = Field(min_length=12, max_length=128)


class VerifyIn(Strict):
    token: str


class PatchMeIn(Strict):
    display_name: str = Field(min_length=1, max_length=120)
    city: str | None = Field(default=None, max_length=120)


class OrgRef(BaseModel):
    id: uuid.UUID
    name: str
    role: str


class UserOut(BaseModel):
    id: uuid.UUID
    email: str
    display_name: str
    city: str | None = None
    roles: list[str]
    organizations: list[OrgRef]


class SessionOut(BaseModel):
    user: UserOut
    access_token: str | None = None
    refresh_token: str | None = None
    expires_in_seconds: int | None = None


class MessageOut(BaseModel):
    message: str
    auto_verified: bool = False

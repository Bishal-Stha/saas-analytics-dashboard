import re
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from backend.models import LEAD_STATUSES

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

LeadStatus = Literal["new", "contacted", "replied", "interested", "won", "lost"]


def _validate_email(value: str) -> str:
    cleaned = value.strip().lower()
    if not _EMAIL_RE.match(cleaned) or len(cleaned) > 255:
        raise ValueError("Enter a valid email address")
    return cleaned


class RegisterRequest(BaseModel):
    email: str
    name: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        return _validate_email(v)

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Name cannot be blank")
        return cleaned


class LoginRequest(BaseModel):
    email: str
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        return _validate_email(v)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=10)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    name: str
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserOut


class LeadCreate(BaseModel):
    business_name: str = Field(min_length=1, max_length=160)
    category: str = Field(min_length=1, max_length=80)
    city: str = Field(min_length=1, max_length=80)
    status: LeadStatus = "new"
    deal_value_usd: float = Field(default=0.0, ge=0.0, le=1_000_000.0)
    notes: str = Field(default="", max_length=2000)

    @field_validator("business_name", "category", "city")
    @classmethod
    def strip_required(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank")
        return cleaned


class LeadUpdate(BaseModel):
    business_name: str | None = Field(default=None, min_length=1, max_length=160)
    category: str | None = Field(default=None, min_length=1, max_length=80)
    city: str | None = Field(default=None, min_length=1, max_length=80)
    status: LeadStatus | None = None
    deal_value_usd: float | None = Field(default=None, ge=0.0, le=1_000_000.0)
    notes: str | None = Field(default=None, max_length=2000)

    @field_validator("business_name", "category", "city")
    @classmethod
    def strip_optional(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank")
        return cleaned


class LeadOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    business_name: str
    category: str
    city: str
    status: str
    deal_value_usd: float
    notes: str
    created_at: datetime
    updated_at: datetime


class LeadListResponse(BaseModel):
    items: list[LeadOut]
    total: int
    limit: int
    offset: int


class OverviewStats(BaseModel):
    total_leads: int
    won_count: int
    lost_count: int
    active_count: int
    win_rate_pct: float
    total_pipeline_value: float
    won_value: float


class TrendPoint(BaseModel):
    date: str
    count: int
    won_count: int
    deal_value_usd: float


class TrendResponse(BaseModel):
    days: int
    bucket: Literal["day", "week"]
    points: list[TrendPoint]


class CategoryStat(BaseModel):
    category: str
    count: int
    won_count: int
    total_value_usd: float
    won_value_usd: float


class StatusStat(BaseModel):
    status: str
    count: int
    total_value_usd: float


class MetaResponse(BaseModel):
    statuses: list[str]
    categories: list[str]


assert set(LEAD_STATUSES) == {"new", "contacted", "replied", "interested", "won", "lost"}

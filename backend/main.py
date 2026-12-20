import os
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, Query, Response, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session

from backend.auth import (
    create_token_pair,
    decode_token,
    get_current_user,
    hash_password,
    verify_password,
)
from backend.database import get_db, init_db
from backend.models import LEAD_CATEGORIES, LEAD_STATUSES, Lead, User
from backend.schemas import (
    CategoryStat,
    LeadCreate,
    LeadListResponse,
    LeadOut,
    LeadUpdate,
    LoginRequest,
    MetaResponse,
    OverviewStats,
    RefreshRequest,
    RegisterRequest,
    StatusStat,
    TokenResponse,
    TrendPoint,
    TrendResponse,
    UserOut,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="SaaS Analytics Dashboard API",
    description="Mini local-business outreach CRM with JWT auth, strict per-user isolation, and SQL GROUP BY analytics.",
    version="1.0.0",
    lifespan=lifespan,
)

_cors_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _get_owned_lead(db: Session, owner_id: int, lead_id: int) -> Lead:
    lead = db.scalar(select(Lead).where(Lead.id == lead_id, Lead.owner_id == owner_id))
    if lead is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lead not found")
    return lead


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/meta", response_model=MetaResponse)
def get_meta() -> MetaResponse:
    return MetaResponse(statuses=list(LEAD_STATUSES), categories=list(LEAD_CATEGORIES))


@app.post("/auth/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)) -> TokenResponse:
    existing = db.scalar(select(User).where(User.email == payload.email))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )
    user = User(
        email=payload.email,
        name=payload.name,
        hashed_password=hash_password(payload.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    tokens = create_token_pair(user.id)
    return TokenResponse(**tokens, user=UserOut.model_validate(user))


@app.post("/auth/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    user = db.scalar(select(User).where(User.email == payload.email))
    if user is None or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    tokens = create_token_pair(user.id)
    return TokenResponse(**tokens, user=UserOut.model_validate(user))


@app.post("/auth/refresh", response_model=TokenResponse)
def refresh_tokens(payload: RefreshRequest, db: Session = Depends(get_db)) -> TokenResponse:
    user_id = decode_token(payload.refresh_token, expected_type="refresh")
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )
    tokens = create_token_pair(user.id)
    return TokenResponse(**tokens, user=UserOut.model_validate(user))


@app.get("/auth/me", response_model=UserOut)
def read_me(current_user: User = Depends(get_current_user)) -> UserOut:
    return UserOut.model_validate(current_user)


@app.get("/leads", response_model=LeadListResponse)
def list_leads(
    search: str | None = Query(default=None, max_length=120),
    lead_status: str | None = Query(default=None, alias="status"),
    category: str | None = Query(default=None, max_length=80),
    limit: int = Query(default=15, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> LeadListResponse:
    filters = [Lead.owner_id == current_user.id]

    if lead_status:
        if lead_status not in LEAD_STATUSES:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail=f"Invalid status filter. Must be one of: {', '.join(LEAD_STATUSES)}",
            )
        filters.append(Lead.status == lead_status)

    if category:
        filters.append(Lead.category == category.strip())

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        filters.append(
            or_(
                Lead.business_name.ilike(pattern),
                Lead.city.ilike(pattern),
                Lead.category.ilike(pattern),
                Lead.notes.ilike(pattern),
            )
        )

    total = db.scalar(select(func.count(Lead.id)).where(*filters)) or 0
    rows = db.scalars(
        select(Lead)
        .where(*filters)
        .order_by(Lead.created_at.desc(), Lead.id.desc())
        .limit(limit)
        .offset(offset)
    ).all()

    return LeadListResponse(
        items=[LeadOut.model_validate(r) for r in rows],
        total=int(total),
        limit=limit,
        offset=offset,
    )


@app.post("/leads", response_model=LeadOut, status_code=status.HTTP_201_CREATED)
def create_lead(
    payload: LeadCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> LeadOut:
    now = datetime.now(timezone.utc)
    lead = Lead(
        owner_id=current_user.id,
        business_name=payload.business_name,
        category=payload.category,
        city=payload.city,
        status=payload.status,
        deal_value_usd=payload.deal_value_usd,
        notes=payload.notes,
        created_at=now,
        updated_at=now,
    )
    db.add(lead)
    db.commit()
    db.refresh(lead)
    return LeadOut.model_validate(lead)


@app.get("/leads/{lead_id}", response_model=LeadOut)
def get_lead(
    lead_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> LeadOut:
    lead = _get_owned_lead(db, current_user.id, lead_id)
    return LeadOut.model_validate(lead)


@app.patch("/leads/{lead_id}", response_model=LeadOut)
def update_lead(
    lead_id: int,
    payload: LeadUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> LeadOut:
    lead = _get_owned_lead(db, current_user.id, lead_id)
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(lead, field, value)
    lead.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(lead)
    return LeadOut.model_validate(lead)


@app.delete("/leads/{lead_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_lead(
    lead_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    lead = _get_owned_lead(db, current_user.id, lead_id)
    db.delete(lead)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.get("/stats/overview", response_model=OverviewStats)
def stats_overview(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> OverviewStats:
    row = db.execute(
        select(
            func.count(Lead.id).label("total_leads"),
            func.coalesce(func.sum(case((Lead.status == "won", 1), else_=0)), 0).label("won_count"),
            func.coalesce(func.sum(case((Lead.status == "lost", 1), else_=0)), 0).label("lost_count"),
            func.coalesce(
                func.sum(case((Lead.status.notin_(["won", "lost"]), 1), else_=0)), 0
            ).label("active_count"),
            func.coalesce(
                func.sum(case((Lead.status != "lost", Lead.deal_value_usd), else_=0.0)), 0.0
            ).label("total_pipeline_value"),
            func.coalesce(
                func.sum(case((Lead.status == "won", Lead.deal_value_usd), else_=0.0)), 0.0
            ).label("won_value"),
        ).where(Lead.owner_id == current_user.id)
    ).one()

    total_leads = int(row.total_leads or 0)
    won_count = int(row.won_count or 0)
    lost_count = int(row.lost_count or 0)
    active_count = int(row.active_count or 0)
    win_rate_pct = round((won_count / total_leads) * 100.0, 1) if total_leads > 0 else 0.0

    return OverviewStats(
        total_leads=total_leads,
        won_count=won_count,
        lost_count=lost_count,
        active_count=active_count,
        win_rate_pct=win_rate_pct,
        total_pipeline_value=round(float(row.total_pipeline_value or 0.0), 2),
        won_value=round(float(row.won_value or 0.0), 2),
    )


@app.get("/stats/trend", response_model=TrendResponse)
def stats_trend(
    days: int = Query(default=90, ge=7, le=365),
    bucket: Literal["day", "week"] = Query(default="day"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> TrendResponse:
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    day_expr = func.date(Lead.created_at)

    rows = db.execute(
        select(
            day_expr.label("day"),
            func.count(Lead.id).label("count"),
            func.coalesce(func.sum(case((Lead.status == "won", 1), else_=0)), 0).label("won_count"),
            func.coalesce(func.sum(Lead.deal_value_usd), 0.0).label("deal_value_usd"),
        )
        .where(Lead.owner_id == current_user.id, Lead.created_at >= cutoff)
        .group_by(day_expr)
        .order_by(day_expr.asc())
    ).all()

    if bucket == "day":
        points = [
            TrendPoint(
                date=str(r.day),
                count=int(r.count),
                won_count=int(r.won_count or 0),
                deal_value_usd=round(float(r.deal_value_usd or 0.0), 2),
            )
            for r in rows
        ]
    else:
        weekly: dict[str, dict[str, float | int]] = {}
        for r in rows:
            day_dt = datetime.strptime(str(r.day), "%Y-%m-%d").date()
            monday = (day_dt - timedelta(days=day_dt.weekday())).isoformat()
            entry = weekly.setdefault(
                monday, {"count": 0, "won_count": 0, "deal_value_usd": 0.0}
            )
            entry["count"] = int(entry["count"]) + int(r.count)
            entry["won_count"] = int(entry["won_count"]) + int(r.won_count or 0)
            entry["deal_value_usd"] = float(entry["deal_value_usd"]) + float(
                r.deal_value_usd or 0.0
            )
        points = [
            TrendPoint(
                date=week_start,
                count=int(vals["count"]),
                won_count=int(vals["won_count"]),
                deal_value_usd=round(float(vals["deal_value_usd"]), 2),
            )
            for week_start, vals in sorted(weekly.items())
        ]

    return TrendResponse(days=days, bucket=bucket, points=points)


@app.get("/stats/by-category", response_model=list[CategoryStat])
def stats_by_category(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[CategoryStat]:
    rows = db.execute(
        select(
            Lead.category.label("category"),
            func.count(Lead.id).label("count"),
            func.coalesce(func.sum(case((Lead.status == "won", 1), else_=0)), 0).label("won_count"),
            func.coalesce(func.sum(Lead.deal_value_usd), 0.0).label("total_value_usd"),
            func.coalesce(
                func.sum(case((Lead.status == "won", Lead.deal_value_usd), else_=0.0)), 0.0
            ).label("won_value_usd"),
        )
        .where(Lead.owner_id == current_user.id)
        .group_by(Lead.category)
        .order_by(func.sum(Lead.deal_value_usd).desc(), Lead.category.asc())
    ).all()

    return [
        CategoryStat(
            category=str(r.category),
            count=int(r.count),
            won_count=int(r.won_count or 0),
            total_value_usd=round(float(r.total_value_usd or 0.0), 2),
            won_value_usd=round(float(r.won_value_usd or 0.0), 2),
        )
        for r in rows
    ]


@app.get("/stats/by-status", response_model=list[StatusStat])
def stats_by_status(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[StatusStat]:
    rows = db.execute(
        select(
            Lead.status.label("status"),
            func.count(Lead.id).label("count"),
            func.coalesce(func.sum(Lead.deal_value_usd), 0.0).label("total_value_usd"),
        )
        .where(Lead.owner_id == current_user.id)
        .group_by(Lead.status)
    ).all()

    by_status = {str(r.status): r for r in rows}
    result: list[StatusStat] = []
    for st in LEAD_STATUSES:
        row = by_status.get(st)
        result.append(
            StatusStat(
                status=st,
                count=int(row.count) if row is not None else 0,
                total_value_usd=round(float(row.total_value_usd or 0.0), 2) if row is not None else 0.0,
            )
        )
    return result

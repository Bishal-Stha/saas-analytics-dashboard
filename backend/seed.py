"""Seed the database with 100% invented demo accounts and fake local-business leads."""

from __future__ import annotations

import random
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.auth import hash_password
from backend.database import SessionLocal, init_db
from backend.models import LEAD_CATEGORIES, LEAD_STATUSES, Lead, User

# Clearly fake demo-only accounts (zero real contact info).
DEMO_USER_EMAIL = "demo@example.com"
DEMO_USER_NAME = "Jordan Rivera (Demo)"
DEMO_USER_PASSWORD = "DemoPass123!"

SECOND_USER_EMAIL = "alex@example.com"
SECOND_USER_NAME = "Alex Morgan (Sample)"
SECOND_USER_PASSWORD = "AlexPass123!"

_ADJECTIVES = [
    "Harborview",
    "Maple Street",
    "Cedar Ridge",
    "Brightside",
    "Cornerstone",
    "Silver Pine",
    "Oakwood",
    "Suncrest",
    "Riverbend",
    "Northgate",
    "Bluebird",
    "Meadowbrook",
    "Copper Lantern",
    "Greenleaf",
    "Beacon Hill",
    "Parkside",
    "Linden",
    "Redwood",
    "Westbrook",
    "Starlight",
]

_NOUNS_BY_CATEGORY: dict[str, list[str]] = {
    "Bakery & Cafe": ["Bakehouse", "Roastery", "Bistro", "Pastry Shop", "Coffee Bar"],
    "Dental Clinic": ["Dental Care", "Family Dentistry", "Smile Studio", "Dental Group"],
    "Fitness Studio": ["Movement Lab", "Pilates Co", "Strength Gym", "Cycle Studio"],
    "Auto Repair": ["Garage", "Motors", "Tire & Brake", "Auto Works"],
    "Hair Salon": ["Salon", "Hair Lounge", "Barber Co", "Style Loft"],
    "Bookstore": ["Books", "Bookshop", "Reading Room", "Paper & Ink"],
    "Plumbing & HVAC": ["Comfort Air", "Plumbing Co", "Mechanical", "Home Climate"],
    "Florist": ["Botanicals", "Flower Shop", "Petal Studio", "Blooms"],
}

_CITIES = [
    "Portland, OR",
    "Austin, TX",
    "Denver, CO",
    "Raleigh, NC",
    "Columbus, OH",
    "Madison, WI",
    "Boise, ID",
    "Burlington, VT",
]

_STATUS_WEIGHTS = [24, 28, 18, 14, 10, 6]

_VALUE_RANGE_BY_CATEGORY: dict[str, tuple[int, int]] = {
    "Bakery & Cafe": (1200, 3200),
    "Dental Clinic": (3800, 8500),
    "Fitness Studio": (2400, 5600),
    "Auto Repair": (2600, 6200),
    "Hair Salon": (1500, 3800),
    "Bookstore": (1100, 2900),
    "Plumbing & HVAC": (4200, 9500),
    "Florist": (1300, 3400),
}

_NOTE_TEMPLATES = [
    "Sent introductory audit email to demo contact inbox.",
    "Left brief voicemail after website speed check.",
    "Replied asking for sample landing page timeline.",
    "Booked discovery call for next Tuesday morning.",
    "Comparing monthly maintenance vs. one-time rebuild.",
    "Interested in online booking flow and mobile polish.",
    "Signed starter redesign package (fake demo deal).",
    "Paused outreach for next quarter budget review.",
]


def _build_leads_for_user(
    owner_id: int,
    count: int,
    seed: int,
    days_back: int = 180,
) -> list[Lead]:
    rng = random.Random(seed)
    now = datetime.now(timezone.utc)
    leads: list[Lead] = []

    for i in range(count):
        category = LEAD_CATEGORIES[i % len(LEAD_CATEGORIES)]
        if rng.random() < 0.45:
            category = rng.choice(LEAD_CATEGORIES)
        adjective = rng.choice(_ADJECTIVES)
        noun = rng.choice(_NOUNS_BY_CATEGORY[category])
        suffix = f" #{(i % 7) + 1}" if i >= len(_ADJECTIVES) * 2 else ""
        business_name = f"{adjective} {noun}{suffix}"
        city = rng.choice(_CITIES)
        status = rng.choices(LEAD_STATUSES, weights=_STATUS_WEIGHTS, k=1)[0]

        low, high = _VALUE_RANGE_BY_CATEGORY[category]
        deal_value = round(rng.randint(low // 50, high // 50) * 50.0, 2)

        # Slightly denser recent activity so 30d/90d/180d charts look lively.
        u = rng.random() ** 0.72
        day_offset = int(u * (days_back - 1))
        hour = rng.randint(8, 18)
        minute = rng.randint(0, 59)
        created_at = (now - timedelta(days=day_offset)).replace(
            hour=hour, minute=minute, second=0, microsecond=0
        )
        updated_at = min(now, created_at + timedelta(hours=rng.randint(1, 72)))

        leads.append(
            Lead(
                owner_id=owner_id,
                business_name=business_name,
                category=category,
                city=city,
                status=status,
                deal_value_usd=deal_value,
                notes=rng.choice(_NOTE_TEMPLATES),
                created_at=created_at,
                updated_at=updated_at,
            )
        )
    return leads


def _get_or_create_user(db: Session, email: str, name: str, password: str) -> User:
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        user = User(email=email, name=name, hashed_password=hash_password(password))
        db.add(user)
        db.flush()
    return user


def seed_database(db: Session, demo_lead_count: int = 180, second_lead_count: int = 24) -> dict[str, int]:
    demo_user = _get_or_create_user(db, DEMO_USER_EMAIL, DEMO_USER_NAME, DEMO_USER_PASSWORD)
    second_user = _get_or_create_user(db, SECOND_USER_EMAIL, SECOND_USER_NAME, SECOND_USER_PASSWORD)

    existing_demo = db.scalar(select(func.count(Lead.id)).where(Lead.owner_id == demo_user.id)) or 0
    existing_second = db.scalar(select(func.count(Lead.id)).where(Lead.owner_id == second_user.id)) or 0

    added_demo = 0
    added_second = 0

    if existing_demo == 0:
        demo_leads = _build_leads_for_user(demo_user.id, demo_lead_count, seed=42, days_back=180)
        db.add_all(demo_leads)
        added_demo = len(demo_leads)

    if existing_second == 0:
        second_leads = _build_leads_for_user(second_user.id, second_lead_count, seed=99, days_back=90)
        db.add_all(second_leads)
        added_second = len(second_leads)

    db.commit()
    return {
        "demo_leads_total": existing_demo + added_demo,
        "demo_leads_added": added_demo,
        "second_leads_total": existing_second + added_second,
        "second_leads_added": added_second,
    }


def main() -> None:
    init_db()
    with SessionLocal() as db:
        summary = seed_database(db)
    print(f"Seed complete: {summary}")


if __name__ == "__main__":
    main()

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from backend.models import LEAD_STATUSES, Lead, User
from backend.seed import (
    DEMO_USER_EMAIL,
    DEMO_USER_PASSWORD,
    SECOND_USER_EMAIL,
    SECOND_USER_PASSWORD,
    seed_database,
)
from tests.conftest import auth_headers, register_user


def test_health_and_meta(client: TestClient) -> None:
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json() == {"status": "ok"}

    meta = client.get("/meta")
    assert meta.status_code == 200
    data = meta.json()
    assert data["statuses"] == list(LEAD_STATUSES)
    assert "Bakery & Cafe" in data["categories"]


def test_auth_register_login_me_and_refresh(client: TestClient) -> None:
    # Missing auth rejected
    assert client.get("/auth/me").status_code == 401
    assert client.get("/leads").status_code == 401

    # Invalid email rejected
    bad_email = client.post(
        "/auth/register",
        json={"email": "not-an-email", "name": "Bad", "password": "Password123!"},
    )
    assert bad_email.status_code == 422

    # Register succeeds
    tokens = register_user(client, "UserOne@Example.com", "User One")
    assert tokens["user"]["email"] == "userone@example.com"
    assert tokens["token_type"] == "bearer"

    # Duplicate email rejected
    dup = client.post(
        "/auth/register",
        json={"email": "userone@example.com", "name": "Dup", "password": "Password123!"},
    )
    assert dup.status_code == 409

    # Wrong password rejected
    bad_login = client.post(
        "/auth/login",
        json={"email": "userone@example.com", "password": "wrong-password"},
    )
    assert bad_login.status_code == 401

    # Valid login + /auth/me
    login = client.post(
        "/auth/login",
        json={"email": "userone@example.com", "password": "StrongPass123!"},
    )
    assert login.status_code == 200
    access = login.json()["access_token"]
    refresh = login.json()["refresh_token"]

    me = client.get("/auth/me", headers=auth_headers(access))
    assert me.status_code == 200
    assert me.json()["name"] == "User One"

    # Refresh token cannot be used as access token
    assert client.get("/auth/me", headers=auth_headers(refresh)).status_code == 401

    # Access token cannot be used as refresh token
    assert client.post("/auth/refresh", json={"refresh_token": access}).status_code == 401

    # Valid refresh yields a working new access token
    refreshed = client.post("/auth/refresh", json={"refresh_token": refresh})
    assert refreshed.status_code == 200
    new_access = refreshed.json()["access_token"]
    assert client.get("/auth/me", headers=auth_headers(new_access)).status_code == 200


def test_leads_crud_and_validation(client: TestClient) -> None:
    tokens = register_user(client, "owner@example.com", "Owner")
    headers = auth_headers(tokens["access_token"])

    # Create validation failure
    bad = client.post(
        "/leads",
        headers=headers,
        json={"business_name": "   ", "category": "Florist", "city": "Boise, ID"},
    )
    assert bad.status_code == 422

    # Create lead
    created = client.post(
        "/leads",
        headers=headers,
        json={
            "business_name": "Oakwood Bakehouse",
            "category": "Bakery & Cafe",
            "city": "Portland, OR",
            "status": "new",
            "deal_value_usd": 2400,
            "notes": "Demo lead note",
        },
    )
    assert created.status_code == 201
    lead = created.json()
    lead_id = lead["id"]
    assert lead["deal_value_usd"] == 2400.0

    # Read lead
    fetched = client.get(f"/leads/{lead_id}", headers=headers)
    assert fetched.status_code == 200
    assert fetched.json()["business_name"] == "Oakwood Bakehouse"

    # Update lead
    patched = client.patch(
        f"/leads/{lead_id}",
        headers=headers,
        json={"status": "won", "deal_value_usd": 2750.5},
    )
    assert patched.status_code == 200
    assert patched.json()["status"] == "won"
    assert patched.json()["deal_value_usd"] == 2750.5

    # Invalid negative value rejected
    neg = client.patch(f"/leads/{lead_id}", headers=headers, json={"deal_value_usd": -10})
    assert neg.status_code == 422

    # Delete lead
    deleted = client.delete(f"/leads/{lead_id}", headers=headers)
    assert deleted.status_code == 204
    assert client.get(f"/leads/{lead_id}", headers=headers).status_code == 404


def test_leads_search_filter_and_pagination(client: TestClient) -> None:
    tokens = register_user(client, "searcher@example.com", "Searcher")
    headers = auth_headers(tokens["access_token"])

    samples = [
        ("Suncrest Dental", "Dental Clinic", "Austin, TX", "contacted", 5000, "Follow up Monday"),
        ("Suncrest Roast", "Bakery & Cafe", "Austin, TX", "won", 2200, "Signed package"),
        ("Northgate Auto", "Auto Repair", "Denver, CO", "new", 4100, "Speed audit sent"),
        ("Maple Florist", "Florist", "Denver, CO", "contacted", 1800, "Left voicemail"),
        ("Beacon Books", "Bookstore", "Madison, WI", "lost", 1500, "Paused for Q3"),
    ]
    for name, cat, city, st, val, notes in samples:
        res = client.post(
            "/leads",
            headers=headers,
            json={
                "business_name": name,
                "category": cat,
                "city": city,
                "status": st,
                "deal_value_usd": val,
                "notes": notes,
            },
        )
        assert res.status_code == 201

    # Search
    s_res = client.get("/leads?search=suncrest", headers=headers)
    assert s_res.status_code == 200
    assert s_res.json()["total"] == 2

    # Filter status + city search
    f_res = client.get("/leads?status=contacted&search=austin", headers=headers)
    assert f_res.status_code == 200
    assert f_res.json()["total"] == 1
    assert f_res.json()["items"][0]["business_name"] == "Suncrest Dental"

    # Filter category
    c_res = client.get("/leads?category=Bookstore", headers=headers)
    assert c_res.status_code == 200
    assert c_res.json()["total"] == 1

    # Pagination
    page1 = client.get("/leads?limit=2&offset=0", headers=headers)
    page2 = client.get("/leads?limit=2&offset=2", headers=headers)
    page3 = client.get("/leads?limit=2&offset=4", headers=headers)
    assert page1.json()["total"] == 5
    assert len(page1.json()["items"]) == 2
    assert len(page2.json()["items"]) == 2
    assert len(page3.json()["items"]) == 1
    seen_ids = {
        item["id"]
        for page in (page1.json()["items"], page2.json()["items"], page3.json()["items"])
        for item in page
    }
    assert len(seen_ids) == 5

    # Invalid status filter returns 422
    assert client.get("/leads?status=bogus", headers=headers).status_code == 422


def test_strict_per_user_isolation(client: TestClient) -> None:
    user_a = register_user(client, "alice@example.com", "Alice")
    user_b = register_user(client, "bob@example.com", "Bob")
    headers_a = auth_headers(user_a["access_token"])
    headers_b = auth_headers(user_b["access_token"])

    created = client.post(
        "/leads",
        headers=headers_a,
        json={
            "business_name": "Alice Private Studio",
            "category": "Fitness Studio",
            "city": "Boise, ID",
            "status": "won",
            "deal_value_usd": 4500,
        },
    )
    assert created.status_code == 201
    lead_id = created.json()["id"]

    # User B cannot list, read, update, or delete Alice's lead
    assert client.get("/leads", headers=headers_b).json()["total"] == 0
    assert client.get(f"/leads/{lead_id}", headers=headers_b).status_code == 404
    assert client.patch(f"/leads/{lead_id}", headers=headers_b, json={"status": "lost"}).status_code == 404
    assert client.delete(f"/leads/{lead_id}", headers=headers_b).status_code == 404

    # User B's analytics are all strictly zero
    ov = client.get("/stats/overview", headers=headers_b).json()
    assert ov == {
        "total_leads": 0,
        "won_count": 0,
        "lost_count": 0,
        "active_count": 0,
        "win_rate_pct": 0.0,
        "total_pipeline_value": 0.0,
        "won_value": 0.0,
    }
    assert client.get("/stats/trend?days=90", headers=headers_b).json()["points"] == []
    assert client.get("/stats/by-category", headers=headers_b).json() == []
    status_stats = client.get("/stats/by-status", headers=headers_b).json()
    assert len(status_stats) == len(LEAD_STATUSES)
    assert all(row["count"] == 0 and row["total_value_usd"] == 0.0 for row in status_stats)


def test_sql_aggregation_accuracy_exact_rows(client: TestClient, db_session: Session) -> None:
    user_info = register_user(client, "metrics@example.com", "Metrics User")
    headers = auth_headers(user_info["access_token"])
    user = db_session.get(User, user_info["user"]["id"])
    assert user is not None

    now = datetime.now(timezone.utc).replace(hour=12, minute=0, second=0, microsecond=0)
    rows = [
        # Inside 30d window
        ("Bakery A", "Bakery & Cafe", "Portland, OR", "won", 2000.0, now - timedelta(days=2)),
        ("Bakery B", "Bakery & Cafe", "Portland, OR", "contacted", 1500.0, now - timedelta(days=2)),
        ("Dental A", "Dental Clinic", "Austin, TX", "interested", 5000.0, now - timedelta(days=10)),
        # Outside 30d, inside 90d window
        ("Dental B", "Dental Clinic", "Austin, TX", "won", 4000.0, now - timedelta(days=45)),
        # Outside 90d, inside 180d window
        ("Auto A", "Auto Repair", "Denver, CO", "lost", 3000.0, now - timedelta(days=120)),
    ]
    for name, cat, city, st, val, ts in rows:
        db_session.add(
            Lead(
                owner_id=user.id,
                business_name=name,
                category=cat,
                city=city,
                status=st,
                deal_value_usd=val,
                notes="Exact aggregation fixture",
                created_at=ts,
                updated_at=ts,
            )
        )
    db_session.commit()

    # Overview: total=5, won=2, lost=1, active=2, win_rate=40.0%, pipeline(excl lost)=12500, won=6000
    ov = client.get("/stats/overview", headers=headers).json()
    assert ov == {
        "total_leads": 5,
        "won_count": 2,
        "lost_count": 1,
        "active_count": 2,
        "win_rate_pct": 40.0,
        "total_pipeline_value": 12500.0,
        "won_value": 6000.0,
    }

    # Trend 30d: 3 leads across 2 dates
    t30 = client.get("/stats/trend?days=30&bucket=day", headers=headers).json()
    assert sum(p["count"] for p in t30["points"]) == 3
    assert sum(p["won_count"] for p in t30["points"]) == 1
    assert sum(p["deal_value_usd"] for p in t30["points"]) == 8500.0

    # Trend 90d: 4 leads
    t90 = client.get("/stats/trend?days=90&bucket=day", headers=headers).json()
    assert sum(p["count"] for p in t90["points"]) == 4
    assert sum(p["won_count"] for p in t90["points"]) == 2
    assert sum(p["deal_value_usd"] for p in t90["points"]) == 12500.0

    # Trend 180d weekly: 5 leads total
    t180w = client.get("/stats/trend?days=180&bucket=week", headers=headers).json()
    assert t180w["bucket"] == "week"
    assert sum(p["count"] for p in t180w["points"]) == 5
    assert sum(p["deal_value_usd"] for p in t180w["points"]) == 15500.0

    # By category
    cats = {r["category"]: r for r in client.get("/stats/by-category", headers=headers).json()}
    assert cats["Dental Clinic"] == {
        "category": "Dental Clinic",
        "count": 2,
        "won_count": 1,
        "total_value_usd": 9000.0,
        "won_value_usd": 4000.0,
    }
    assert cats["Bakery & Cafe"] == {
        "category": "Bakery & Cafe",
        "count": 2,
        "won_count": 1,
        "total_value_usd": 3500.0,
        "won_value_usd": 2000.0,
    }
    assert cats["Auto Repair"]["count"] == 1
    assert cats["Auto Repair"]["won_value_usd"] == 0.0

    # By status (includes zero-count stages)
    sts = {r["status"]: r for r in client.get("/stats/by-status", headers=headers).json()}
    assert sts["won"] == {"status": "won", "count": 2, "total_value_usd": 6000.0}
    assert sts["contacted"] == {"status": "contacted", "count": 1, "total_value_usd": 1500.0}
    assert sts["interested"] == {"status": "interested", "count": 1, "total_value_usd": 5000.0}
    assert sts["lost"] == {"status": "lost", "count": 1, "total_value_usd": 3000.0}
    assert sts["new"] == {"status": "new", "count": 0, "total_value_usd": 0.0}
    assert sts["replied"] == {"status": "replied", "count": 0, "total_value_usd": 0.0}


def test_seed_database_idempotent_and_consistent(client: TestClient, db_session: Session) -> None:
    s1 = seed_database(db_session)
    s2 = seed_database(db_session)
    assert s1["demo_leads_total"] == 180
    assert s1["second_leads_total"] == 24
    assert s2["demo_leads_added"] == 0
    assert s2["second_leads_added"] == 0

    demo_token = client.post(
        "/auth/login",
        json={"email": DEMO_USER_EMAIL, "password": DEMO_USER_PASSWORD},
    ).json()["access_token"]
    second_token = client.post(
        "/auth/login",
        json={"email": SECOND_USER_EMAIL, "password": SECOND_USER_PASSWORD},
    ).json()["access_token"]

    demo_overview = client.get("/stats/overview", headers=auth_headers(demo_token)).json()
    demo_status = client.get("/stats/by-status", headers=auth_headers(demo_token)).json()
    demo_cats = client.get("/stats/by-category", headers=auth_headers(demo_token)).json()

    assert demo_overview["total_leads"] == 180
    assert sum(r["count"] for r in demo_status) == 180
    assert sum(r["count"] for r in demo_cats) == 180
    assert sum(r["won_count"] for r in demo_cats) == demo_overview["won_count"]

    second_overview = client.get("/stats/overview", headers=auth_headers(second_token)).json()
    assert second_overview["total_leads"] == 24

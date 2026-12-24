
from app.models import User
from app.auth.routes import get_current_user


def test_admin_can_read_sync_settings(client, db_session):
    admin = User(
        username="testadmin",
        email="admin@test.com",
        password_hash="test-password",
        role="admin",
        is_active=True,
    )

    db_session.add(admin)
    db_session.commit()
    db_session.refresh(admin)

    app_override(client, admin)

    response = client.get("/api/admin/movie-sync/settings")

    assert response.status_code == 200
    assert response.json()["content_type"] == "movies"
    assert response.json()["is_enabled"] is False


def test_regular_user_cannot_read_sync_settings(client, db_session):
    user = User(
        username="testuser",
        email="user@test.com",
        password_hash="test-password",
        role="user",
        is_active=True,
    )

    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    app_override(client, user)

    response = client.get("/api/admin/movie-sync/settings")

    assert response.status_code == 403
    assert response.json()["detail"] == "Admin access required"


def test_invalid_sync_interval_returns_422(client, db_session):
    admin = User(
        username="testadmin2",
        email="admin2@test.com",
        password_hash="test-password",
        role="admin",
        is_active=True,
    )

    db_session.add(admin)
    db_session.commit()
    db_session.refresh(admin)

    app_override(client, admin)

    response = client.put(
        "/api/admin/movie-sync/settings",
        json={
            "interval_hours": 4,
            "is_enabled": True,
        },
    )

    assert response.status_code == 422


def app_override(client, user):
    from app.main import app

    app.dependency_overrides[get_current_user] = lambda: user

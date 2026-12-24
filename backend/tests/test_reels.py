
from app.models import User, Video, ReelLike, ReelComment, ReelShare
from app.auth.routes import get_current_user
from app.main import app


def create_test_user(db_session):
    user = User(
        username="reeltestuser",
        email="reeltest@example.com",
        password_hash="test-password",
        role="user",
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


def create_test_reel(db_session, user, **overrides):
    reel_data = {
        "user_id": user.id,
        "title": "Test Reel",
        "description": "Testing Reels API",
        "video_url": "https://example.com/test-reel.mp4",
        "thumbnail_url": "https://example.com/thumbnail.jpg",
        "video_type": "reel",
        "is_published": True,
        "views": 0,
    }
    reel_data.update(overrides)

    reel = Video(**reel_data)
    db_session.add(reel)
    db_session.commit()
    db_session.refresh(reel)
    return reel


def authenticate(client, user):
    app.dependency_overrides[get_current_user] = lambda: user


def test_get_published_reels(client, db_session):
    user = create_test_user(db_session)

    create_test_reel(db_session, user)
    create_test_reel(
        db_session,
        user,
        title="Unpublished Reel",
        is_published=False,
    )

    response = client.get("/api/reels/")

    assert response.status_code == 200
    assert len(response.json()) == 1
    assert response.json()[0]["title"] == "Test Reel"
    assert response.json()[0]["username"] == "reeltestuser"


def test_create_reel(client, db_session):
    user = create_test_user(db_session)
    authenticate(client, user)

    response = client.post(
        "/api/reels/",
        json={
            "title": "New Test Reel",
            "description": "Created through API test",
            "video_url": "https://example.com/new-reel.mp4",
            "thumbnail_url": "https://example.com/new-thumbnail.jpg",
            "language_id": None,
        },
    )

    assert response.status_code == 200
    assert response.json()["message"] == "Reel created successfully"
    assert response.json()["reel_id"] > 0


def test_like_and_unlike_reel(client, db_session):
    user = create_test_user(db_session)
    reel = create_test_reel(db_session, user)
    authenticate(client, user)

    like_response = client.post(f"/api/reels/{reel.id}/like")

    assert like_response.status_code == 200
    assert like_response.json()["liked"] is True
    assert db_session.query(ReelLike).count() == 1

    unlike_response = client.post(f"/api/reels/{reel.id}/like")

    assert unlike_response.status_code == 200
    assert unlike_response.json()["liked"] is False
    assert db_session.query(ReelLike).count() == 0


def test_add_and_get_reel_comment(client, db_session):
    user = create_test_user(db_session)
    reel = create_test_reel(db_session, user)
    authenticate(client, user)

    add_response = client.post(
        f"/api/reels/{reel.id}/comments",
        json={"comment_text": "  Great reel!  "},
    )

    assert add_response.status_code == 200
    assert add_response.json()["message"] == "Comment added successfully"

    get_response = client.get(f"/api/reels/{reel.id}/comments")

    assert get_response.status_code == 200
    assert len(get_response.json()) == 1
    assert get_response.json()[0]["comment_text"] == "Great reel!"
    assert get_response.json()[0]["username"] == "reeltestuser"


def test_reject_empty_reel_comment(client, db_session):
    user = create_test_user(db_session)
    reel = create_test_reel(db_session, user)
    authenticate(client, user)

    response = client.post(
        f"/api/reels/{reel.id}/comments",
        json={"comment_text": "   "},
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "Comment cannot be empty"


def test_share_reel(client, db_session):
    user = create_test_user(db_session)
    reel = create_test_reel(db_session, user)
    authenticate(client, user)

    first_response = client.post(f"/api/reels/{reel.id}/share")
    second_response = client.post(f"/api/reels/{reel.id}/share")

    assert first_response.status_code == 200
    assert first_response.json()["shares_count"] == 1
    assert second_response.json()["shares_count"] == 2
    assert db_session.query(ReelShare).count() == 2


def test_increment_reel_view(client, db_session):
    user = create_test_user(db_session)
    reel = create_test_reel(db_session, user)

    response = client.post(f"/api/reels/{reel.id}/view")

    assert response.status_code == 200
    assert response.json()["views"] == 1

    db_session.refresh(reel)
    assert reel.views == 1


def test_missing_reel_returns_404(client):
    response = client.post("/api/reels/99999/view")

    assert response.status_code == 404
    assert response.json()["detail"] == "Reel not found"

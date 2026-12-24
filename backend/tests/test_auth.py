
def test_register_user(client):
    response = client.post(
        "/api/auth/register",
        json={
            "username": "newtestuser",
            "email": "newtest@example.com",
            "password": "TestPassword123"
        }
    )

    assert response.status_code == 200
    assert response.json()["username"] == "newtestuser"


def test_register_duplicate_email(client):
    payload = {
        "username": "firstuser",
        "email": "duplicate@example.com",
        "password": "TestPassword123"
    }

    first = client.post("/api/auth/register", json=payload)

    assert first.status_code == 200

    second = client.post(
        "/api/auth/register",
        json={
            "username": "seconduser",
            "email": "duplicate@example.com",
            "password": "TestPassword123"
        }
    )

    assert second.status_code == 409


def test_login_success(client):
    client.post(
        "/api/auth/register",
        json={
            "username": "loginuser",
            "email": "login@example.com",
            "password": "TestPassword123"
        }
    )

    response = client.post(
        "/api/auth/login",
        json={
            "email": "login@example.com",
            "password": "TestPassword123"
        }
    )

    assert response.status_code == 200
    assert "access_token" in response.json()
    assert response.json()["token_type"] == "bearer"


def test_login_invalid_password(client):
    client.post(
        "/api/auth/register",
        json={
            "username": "wrongpassuser",
            "email": "wrongpass@example.com",
            "password": "TestPassword123"
        }
    )

    response = client.post(
        "/api/auth/login",
        json={
            "email": "wrongpass@example.com",
            "password": "WrongPassword123"
        }
    )

    assert response.status_code == 401


def test_profile_without_token(client):
    response = client.get("/api/auth/me")

    assert response.status_code == 401

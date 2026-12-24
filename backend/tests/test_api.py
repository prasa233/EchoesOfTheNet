
from fastapi.testclient import TestClient

from app.main import app


def test_home_endpoint():
    response = TestClient(app).get("/")

    assert response.status_code == 200
    assert response.json()["project"] == "Echoes Of The Net"
    assert response.json()["status"] == "Running"


def test_health_endpoint():
    response = TestClient(app).get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "healthy"}


def test_unknown_endpoint():
    response = TestClient(app).get("/api/does-not-exist")

    assert response.status_code == 404

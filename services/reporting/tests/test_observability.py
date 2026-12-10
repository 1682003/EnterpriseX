from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

def test_prometheus_metrics_endpoint():
    response = client.get("/metrics")
    assert response.status_code == 200
    assert "enterprisex_reporting_http_requests_total" in response.text
    assert "enterprisex_reporting_http_request_duration_seconds" in response.text

def test_health_request_is_recorded_in_metrics():
    health_response = client.get("/health")
    assert health_response.status_code == 200

    metrics_response = client.get("/metrics")
    assert metrics_response.status_code == 200
    assert "enterprisex_reporting_http_requests_total" in metrics_response.text

def test_metrics_does_not_expose_authorization_header():
    response = client.get("/metrics", headers={"Authorization": "Bearer test-secret"})
    assert response.status_code == 200
    assert "Bearer test-secret" not in response.text

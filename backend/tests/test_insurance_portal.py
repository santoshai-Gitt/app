"""Backend tests for Insurance Portal API"""
import pytest
import requests
import os
import json

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

ADMIN_EMAIL = "admin@insurance.com"
ADMIN_PASSWORD = "Admin@123"


@pytest.fixture(scope="module")
def admin_session():
    """Authenticated admin session"""
    session = requests.Session()
    resp = session.post(f"{BASE_URL}/api/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    assert resp.status_code == 200, f"Admin login failed: {resp.text}"
    return session


class TestAuth:
    """Auth endpoint tests"""

    def test_login_success(self):
        session = requests.Session()
        resp = session.post(f"{BASE_URL}/api/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
        assert resp.status_code == 200
        data = resp.json()
        # API returns user data directly (no "user" wrapper)
        assert "email" in data
        assert data["email"] == ADMIN_EMAIL
        assert data["role"] == "admin"

    def test_login_invalid_credentials(self):
        resp = requests.post(f"{BASE_URL}/api/auth/login", json={"email": ADMIN_EMAIL, "password": "wrongpass"})
        assert resp.status_code == 401

    def test_auth_me(self, admin_session):
        resp = admin_session.get(f"{BASE_URL}/api/auth/me")
        assert resp.status_code == 200
        data = resp.json()
        assert data["email"] == ADMIN_EMAIL

    def test_me_without_auth(self):
        resp = requests.get(f"{BASE_URL}/api/auth/me")
        assert resp.status_code == 401


class TestAgents:
    """Agent CRUD tests"""

    created_agent_id = None

    def test_create_agent(self, admin_session):
        import time
        payload = {
            "first_name": "TEST_John", "last_name": "Doe",
            "email": f"TEST_agent_{int(time.time())}@example.com", "password": "Test@1234"
        }
        resp = admin_session.post(f"{BASE_URL}/api/agents", json=payload)
        assert resp.status_code in [200, 201], f"Create agent failed: {resp.text}"
        data = resp.json()
        assert data["email"] == payload["email"].lower()
        TestAgents.created_agent_id = data["_id"]

    def test_list_agents(self, admin_session):
        resp = admin_session.get(f"{BASE_URL}/api/agents")
        assert resp.status_code == 200
        data = resp.json()
        assert isinstance(data, list)

    def test_get_agent(self, admin_session):
        if not TestAgents.created_agent_id:
            pytest.skip("No agent created")
        resp = admin_session.get(f"{BASE_URL}/api/agents/{TestAgents.created_agent_id}")
        assert resp.status_code == 200

    def test_delete_agent(self, admin_session):
        if not TestAgents.created_agent_id:
            pytest.skip("No agent created")
        resp = admin_session.delete(f"{BASE_URL}/api/agents/{TestAgents.created_agent_id}")
        assert resp.status_code in [200, 204]


class TestCustomers:
    """Customer CRUD tests"""

    created_customer_id = None

    def test_create_customer(self, admin_session):
        payload = {"first_name": "TEST_Jane", "last_name": "Smith", "mobile": "9876543210"}
        resp = admin_session.post(f"{BASE_URL}/api/customers", json=payload)
        assert resp.status_code in [200, 201], f"Create customer failed: {resp.text}"
        data = resp.json()
        assert data["first_name"] == payload["first_name"]
        TestCustomers.created_customer_id = data["_id"]

    def test_list_customers(self, admin_session):
        resp = admin_session.get(f"{BASE_URL}/api/customers")
        assert resp.status_code == 200
        assert isinstance(resp.json(), list)

    def test_delete_customer(self, admin_session):
        if not TestCustomers.created_customer_id:
            pytest.skip("No customer created")
        resp = admin_session.delete(f"{BASE_URL}/api/customers/{TestCustomers.created_customer_id}")
        assert resp.status_code in [200, 204]


class TestLifePolicies:
    """Life Insurance Policy CRUD"""

    created_policy_id = None
    test_customer_id = None

    def test_create_customer_for_policy(self, admin_session):
        payload = {"first_name": "TEST_Policy", "last_name": "Customer", "mobile": "9000000001"}
        resp = admin_session.post(f"{BASE_URL}/api/customers", json=payload)
        assert resp.status_code in [200, 201]
        TestLifePolicies.test_customer_id = resp.json()["_id"]

    def test_create_life_policy(self, admin_session):
        if not TestLifePolicies.test_customer_id:
            pytest.skip("No customer")
        payload = {
            "customer_id": TestLifePolicies.test_customer_id,
            "provider": "LIC", "plan_name": "Jeevan Anand",
            "policy_number": "TEST-POL-001", "start_date": "2024-01-01",
            "premium": 10000, "sum_assured": 500000,
            "payment_mode": "yearly"
        }
        resp = admin_session.post(f"{BASE_URL}/api/life-policies", json=payload)
        assert resp.status_code in [200, 201], f"Create policy failed: {resp.text}"
        data = resp.json()
        assert data["policy_number"] == "TEST-POL-001"
        assert "next_payment_date" in data
        TestLifePolicies.created_policy_id = data["_id"]

    def test_list_life_policies(self, admin_session):
        resp = admin_session.get(f"{BASE_URL}/api/life-policies")
        assert resp.status_code == 200

    def test_delete_life_policy(self, admin_session):
        if not TestLifePolicies.created_policy_id:
            pytest.skip("No policy")
        resp = admin_session.delete(f"{BASE_URL}/api/life-policies/{TestLifePolicies.created_policy_id}")
        assert resp.status_code in [200, 204]

    def test_cleanup_customer(self, admin_session):
        if TestLifePolicies.test_customer_id:
            admin_session.delete(f"{BASE_URL}/api/customers/{TestLifePolicies.test_customer_id}")


class TestHealthPolicies:
    """Health Insurance Policy CRUD"""

    created_policy_id = None
    test_customer_id = None

    def test_create_customer_for_health(self, admin_session):
        payload = {"first_name": "TEST_Health", "last_name": "Customer", "mobile": "9000000002"}
        resp = admin_session.post(f"{BASE_URL}/api/customers", json=payload)
        assert resp.status_code in [200, 201]
        TestHealthPolicies.test_customer_id = resp.json()["_id"]

    def test_create_health_policy(self, admin_session):
        if not TestHealthPolicies.test_customer_id:
            pytest.skip("No customer")
        payload = {
            "customer_id": TestHealthPolicies.test_customer_id,
            "provider": "Star Health", "plan_name": "Family Health",
            "policy_number": "TEST-HEALTH-001", "start_date": "2024-01-01",
            "premium": 15000, "sum_assured": 300000,
            "payment_mode": "yearly",
            "policy_type": "individual"
        }
        resp = admin_session.post(f"{BASE_URL}/api/health-policies", json=payload)
        assert resp.status_code in [200, 201], f"Create health policy failed: {resp.text}"
        data = resp.json()
        assert "next_payment_date" in data
        TestHealthPolicies.created_policy_id = data["_id"]

    def test_delete_health_policy(self, admin_session):
        if not TestHealthPolicies.created_policy_id:
            pytest.skip("No policy")
        resp = admin_session.delete(f"{BASE_URL}/api/health-policies/{TestHealthPolicies.created_policy_id}")
        assert resp.status_code in [200, 204]

    def test_cleanup_customer(self, admin_session):
        if TestHealthPolicies.test_customer_id:
            admin_session.delete(f"{BASE_URL}/api/customers/{TestHealthPolicies.test_customer_id}")


class TestDashboard:
    def test_stats(self, admin_session):
        resp = admin_session.get(f"{BASE_URL}/api/dashboard/stats")
        assert resp.status_code == 200
        data = resp.json()
        assert "total_customers" in data

    def test_charts(self, admin_session):
        resp = admin_session.get(f"{BASE_URL}/api/dashboard/charts")
        assert resp.status_code == 200


class TestReports:
    def test_list_reports(self, admin_session):
        resp = admin_session.get(f"{BASE_URL}/api/reports/policies")
        assert resp.status_code == 200

    def test_export_csv(self, admin_session):
        resp = admin_session.get(f"{BASE_URL}/api/reports/export")
        assert resp.status_code == 200
        assert "text/csv" in resp.headers.get("content-type", "")


class TestNotifications:
    def test_list_notifications(self, admin_session):
        resp = admin_session.get(f"{BASE_URL}/api/notifications")
        assert resp.status_code == 200
        assert isinstance(resp.json(), list)

    def test_mark_all_read(self, admin_session):
        resp = admin_session.put(f"{BASE_URL}/api/notifications/mark-all-read")
        assert resp.status_code == 200

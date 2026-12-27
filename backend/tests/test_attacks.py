"""Safety test: the running API is attacked the way a stranger would do it. Our own test, so it is
no replacement for one by outside people. Every attack must be refused, and none may cause a crash.
"""

import base64
import json
import uuid

import pytest

from app.core.security import create_access_token, hash_password
from app.main import MAX_BODY_BYTES
from app.models.user import User
from tests.conftest import ADMIN_EMAIL, login

API = "/api/v1"
SITE = {"name": "Mine", "lat": 21.5, "lon": 91.9, "radius": 1800, "count": 12, "model": "g45"}


def _closed_routes(app) -> list[tuple[str, str]]:
    return [
        (method.upper(), path.replace("{version}", "1"))
        for path, methods in app.openapi()["paths"].items()
        for method, op in methods.items()
        if op.get("security")
    ]


def _fill(path: str) -> str:
    parts = [str(uuid.uuid4()) if p.startswith("{") else p for p in path.split("/")]
    return "/".join(parts)


def _forged() -> list[str]:
    def part(x: dict) -> str:
        return base64.urlsafe_b64encode(json.dumps(x).encode()).rstrip(b"=").decode()

    claims = {"sub": str(uuid.uuid4()), "type": "access", "iss": "aeolus", "iat": 0, "exp": 2**40}
    good = create_access_token(uuid.uuid4())
    head, body, sign = good.split(".")
    return [
        "nonsense",
        f"{part({'alg': 'none', 'typ': 'JWT'})}.{part(claims)}.",  # "no signature needed"
        f"{head}.{part(claims)}.{sign}",  # another user, the old signature
        f"{head}.{body}.{sign[::-1]}",
    ]


@pytest.fixture
def stranger(client, db, admin_user) -> dict[str, str]:
    """A second account without admin rights."""
    user = User(
        email="second@example.com",
        password_hash=hash_password("another-long-password"),
        role="user",
    )
    db.add(user)
    db.commit()
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}


def test_no_closed_door_opens_without_or_with_a_forged_key(app, client, db):
    routes = _closed_routes(app)
    assert len(routes) > 40
    for method, path in routes:
        for key in (None, *_forged()):
            headers = {"Authorization": f"Bearer {key}"} if key else {}
            r = client.request(method, _fill(path), headers=headers, json={})
            assert r.status_code == 401, (method, path, key, r.status_code)


def test_a_stranger_sees_nothing_of_another_account(app, client, auth_headers, stranger):
    site = client.post(f"{API}/sites", json=SITE, headers=auth_headers).json()
    assert client.get(f"{API}/sites", headers=stranger).json() == []
    tried = 0
    for method, path in _closed_routes(app):
        if "{site_id}" in path and method in ("GET", "DELETE"):
            url = path.replace("{site_id}", site["id"])
            r = client.request(method, _fill(url), headers=stranger)
            # 422: a needed question part is missing. In no case may there be an answer.
            assert r.status_code in (404, 422), (method, path, r.status_code)
            assert "Mine" not in r.text
            tried += 1
    assert tried >= 8
    r = client.patch(f"{API}/sites/{site['id']}", json={"name": "Taken"}, headers=stranger)
    assert r.status_code == 404
    assert client.get(f"{API}/sites/{site['id']}", headers=auth_headers).json()["name"] == "Mine"


def test_a_normal_account_is_no_admin(app, client, stranger):
    admin = [r for r in _closed_routes(app) if "/admin" in r[1] or r[1].endswith("/decisions")]
    assert admin
    for method, path in admin:
        r = client.request(method, _fill(path), headers=stranger, json={})
        assert r.status_code == 403, (method, path, r.status_code)


def test_nobody_can_give_a_site_to_himself(client, auth_headers, stranger):
    owner = client.get(f"{API}/auth/me", headers=auth_headers).json()["id"]
    body = SITE | {"ownerId": owner, "owner_id": owner, "isAdmin": True}
    r = client.post(f"{API}/sites", json=body, headers=stranger)
    assert r.status_code in (201, 422)
    assert client.get(f"{API}/sites", headers=auth_headers).json() == []


SQL = ["' OR '1'='1", "'; DROP TABLE users; --", '" UNION SELECT password_hash FROM users --']


@pytest.mark.parametrize("bad", SQL)
def test_database_commands_in_a_question_do_nothing(client, auth_headers, admin_user, bad):
    for r in (
        login(client, bad, bad),
        client.get(f"{API}/sites/{bad}", headers=auth_headers),
        client.get(f"{API}/turbines", params={"q": bad}, headers=auth_headers),
        client.get(f"{API}/demand/drills", params={"day": bad}),
        client.post(f"{API}/demand/plan", json={"day": bad}),
    ):
        assert r.status_code < 500 and "password_hash" not in r.text
    assert client.get(f"{API}/auth/me", headers=auth_headers).json()["email"] == ADMIN_EMAIL


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT * FROM read_csv('/etc/passwd')",
        "SELECT * FROM read_text('/app/.env')",
        "SELECT * FROM '/app/.env'",
        "COPY (SELECT 1) TO '/tmp/out.csv'",
        "ATTACH '/tmp/x.db'",
        "INSTALL httpfs",
        "SELECT 1; DROP TABLE sites",
        "SELECT getenv('JWT_SECRET')",
    ],
)
def test_the_open_question_box_cannot_leave_its_tables(client, auth_headers, sql):
    r = client.post(f"{API}/analytics/query", json={"sql": sql}, headers=auth_headers)
    assert 400 <= r.status_code < 500 or r.status_code == 503, (sql, r.status_code, r.text[:200])
    assert "root:" not in r.text and "JWT" not in r.json().get("error", {}).get("details", {})


def test_guessing_passwords_is_stopped_and_tells_nothing(client, admin_user):
    wrong = login(client, ADMIN_EMAIL, "wrong-password")
    nobody = login(client, "nobody@example.com", "wrong-password")
    assert wrong.status_code == nobody.status_code == 401
    assert wrong.json() == nobody.json()  # so nobody learns which addresses exist
    codes = [login(client, ADMIN_EMAIL, f"guess-number-{n}").status_code for n in range(6)]
    assert codes[-1] == 429


def test_a_giant_message_is_refused_before_it_is_read(client):
    r = client.post(
        f"{API}/demand/meter",
        content=b"x" * (MAX_BODY_BYTES + 1),
        headers={"Content-Type": "application/json"},
    )
    assert r.status_code == 413 and r.json()["error"]["code"] == "TOO_LARGE"

    def pieces():  # no length is told in advance
        for _ in range(MAX_BODY_BYTES // 1_000_000 + 2):
            yield b"x" * 1_000_000

    r = client.post(f"{API}/demand/plan", content=pieces())
    assert r.status_code == 413


@pytest.mark.parametrize(
    "body",
    [b"{", b"[]", b"null", b'{"day":', b"\xff\xfe\x00", b'{"windMw":1e999}', b"[" * 5000],
)
def test_broken_messages_do_not_crash(client, body):
    head = {"Content-Type": "application/json"}
    for path in ("/demand/plan", "/demand/meter", "/auth/login", "/site-design/plant"):
        r = client.post(f"{API}{path}", content=body, headers=head)
        assert r.status_code < 500, (path, body[:20], r.status_code)


def test_other_websites_may_not_ask_with_a_visitors_browser(client):
    r = client.get("/health", headers={"Origin": "https://evil.example"})
    assert "access-control-allow-origin" not in r.headers
    assert (
        r.headers["x-frame-options"] == "DENY" and r.headers["x-content-type-options"] == "nosniff"
    )


def test_files_of_the_server_stay_closed(client):
    for path in (
        "/.env",
        "/../.env",
        "/%2e%2e/%2e%2e/etc/passwd",
        "/app/core/config.py",
        "/.git/config",
    ):
        assert client.get(path).status_code in (400, 404), path


def test_a_changed_plan_is_noticed(client):
    plan = client.post(f"{API}/demand/plan", json={"day": "2026-09-23", "windMw": 1000}).json()
    assert client.post(f"{API}/demand/plan/verify", json=plan).json()["genuine"] is True
    plan["change"][19] += 1
    assert client.post(f"{API}/demand/plan/verify", json=plan).json()["genuine"] is False

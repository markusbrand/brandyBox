"""Web-related API: preferences, meta version, client ping, OAuth exchange."""

import base64
import uuid
from types import SimpleNamespace
from urllib.parse import parse_qs, urlsplit

import httpx
import pytest
from fastapi.testclient import TestClient

from app.auth.jwt import create_access_token, create_refresh_token
from app.main import app
from app.oauth import google_client
from app.oauth.models import OAuthExchange
from app.users.models import User


@pytest.fixture
def client(tmp_path, monkeypatch):
    """TestClient with isolated storage path (same pattern as test_api)."""
    monkeypatch.setenv("BRANDYBOX_STORAGE_BASE_PATH", str(tmp_path))
    with TestClient(app) as c:
        yield c


def _auth_headers(client: TestClient, email: str = "test@example.com", password: str = "testpass123") -> dict:
    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    token = r.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_meta_version(client: TestClient) -> None:
    r = client.get("/api/meta/version")
    assert r.status_code == 200
    j = r.json()
    assert "api_version" in j
    assert "min_supported_client_version" in j
    assert j.get("google_signin_available") is False


def test_preferences_roundtrip(client: TestClient) -> None:
    h = _auth_headers(client)
    r = client.get("/api/users/me/preferences", headers=h)
    assert r.status_code == 200
    assert r.json()["theme"] == "system"
    r2 = client.patch(
        "/api/users/me/preferences",
        headers=h,
        json={"theme": "dark", "favorite_paths": ["a/b.txt"], "content_background_opacity": 0.5},
    )
    assert r2.status_code == 200, r2.text
    assert r2.json()["theme"] == "dark"
    assert r2.json()["favorite_paths"] == ["a/b.txt"]
    assert r2.json()["content_background_opacity"] == 0.5


# 1×1 transparent PNG (minimal valid file)
_TINY_PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAAKm+XfQAAAAASUVORK5CYII=",
)


def test_upload_background_image_sets_sentinel_and_get_streams_png(client: TestClient) -> None:
    h = _auth_headers(client)
    r = client.post(
        "/api/users/me/background-image",
        headers={**h, "Content-Type": "image/png"},
        content=_TINY_PNG,
    )
    assert r.status_code == 200, r.text
    assert r.json()["content_background_image"] == "bb:server-background"

    r2 = client.get("/api/users/me/background-image", headers=h)
    assert r2.status_code == 200
    assert r2.headers.get("content-type", "").startswith("image/png")
    assert r2.content[:8] == b"\x89PNG\r\n\x1a\n"


def test_delete_background_image_clears_file_and_preference(client: TestClient) -> None:
    h = _auth_headers(client)
    up = client.post(
        "/api/users/me/background-image",
        headers={**h, "Content-Type": "image/png"},
        content=_TINY_PNG,
    )
    assert up.status_code == 200

    rd = client.delete("/api/users/me/background-image", headers=h)
    assert rd.status_code == 200, rd.text
    assert rd.json().get("content_background_image") is None

    rg = client.get("/api/users/me/background-image", headers=h)
    assert rg.status_code == 404


def test_background_image_does_not_leak_into_files_or_folders(client: TestClient) -> None:
    """Internal .brandybox directory and background image must not appear in /api/files/list or /api/files/folders."""
    h = _auth_headers(client)
    up = client.post(
        "/api/users/me/background-image",
        headers={**h, "Content-Type": "image/png"},
        content=_TINY_PNG,
    )
    assert up.status_code == 200

    # Ensure background image is accessible via dedicated endpoint
    rg = client.get("/api/users/me/background-image", headers=h)
    assert rg.status_code == 200

    # Check file list
    r_files = client.get("/api/files/list", headers=h)
    assert r_files.status_code == 200
    files = r_files.json()
    assert not any(".brandybox" in f["path"] for f in files)

    # Check folder list
    r_folders = client.get("/api/files/folders", headers=h)
    assert r_folders.status_code == 200
    folders = r_folders.json()
    assert not any(".brandybox" in f["path"] for f in folders)

    # Check direct access rejection
    r_direct = client.get("/api/files/download", params={"path": ".brandybox/content-bg.png"}, headers=h)
    assert r_direct.status_code == 400

    r_delete = client.delete("/api/files/delete", params={"path": ".brandybox/content-bg.png"}, headers=h)
    assert r_delete.status_code == 400


def test_patch_preferences_to_url_removes_uploaded_background_file(client: TestClient) -> None:
    h = _auth_headers(client)
    up = client.post(
        "/api/users/me/background-image",
        headers={**h, "Content-Type": "image/png"},
        content=_TINY_PNG,
    )
    assert up.status_code == 200

    rp = client.patch(
        "/api/users/me/preferences",
        headers=h,
        json={"content_background_image": "https://example.com/bg.png"},
    )
    assert rp.status_code == 200, rp.text
    assert rp.json()["content_background_image"] == "https://example.com/bg.png"

    rg = client.get("/api/users/me/background-image", headers=h)
    assert rg.status_code == 404


def test_client_ping(client: TestClient) -> None:
    h = _auth_headers(client)
    r = client.post(
        "/api/clients/ping",
        headers=h,
        json={"client_type": "tauri", "client_version": "1.0.0-test", "last_sync_ok": True},
    )
    assert r.status_code == 204, r.text


def test_client_ping_preserves_sync_status(client: TestClient) -> None:
    h = _auth_headers(client)
    # 1. Ping with sync status
    r1 = client.post(
        "/api/clients/ping",
        headers=h,
        json={
            "client_type": "tauri-desktop",
            "client_version": "1.0.0",
            "last_sync_ok": True,
            "last_sync_at": "2026-03-30T10:00:00Z",
        },
    )
    assert r1.status_code == 204, r1.text

    admin_res = client.get("/api/admin/clients", headers=h)
    assert admin_res.status_code == 200
    conn = next(c for c in admin_res.json() if c["client_type"] == "tauri-desktop")
    assert conn["last_sync_ok"] is True
    assert conn["last_sync_at"] is not None
    saved_sync_at = conn["last_sync_at"]

    # 2. Ping without sync status (heartbeat / presence check)
    r2 = client.post(
        "/api/clients/ping",
        headers=h,
        json={
            "client_type": "tauri-desktop",
            "client_version": "1.0.1",
        },
    )
    assert r2.status_code == 204, r2.text

    admin_res2 = client.get("/api/admin/clients", headers=h)
    assert admin_res2.status_code == 200
    conn2 = next(c for c in admin_res2.json() if c["client_type"] == "tauri-desktop")
    assert conn2["client_version"] == "1.0.1"
    assert conn2["last_sync_ok"] is True
    assert conn2["last_sync_at"] == saved_sync_at

    # 3. Ping with failed sync status
    r3 = client.post(
        "/api/clients/ping",
        headers=h,
        json={
            "client_type": "tauri-desktop",
            "client_version": "1.0.1",
            "last_sync_ok": False,
            "last_sync_at": "2026-03-30T11:00:00Z",
        },
    )
    assert r3.status_code == 204, r3.text

    admin_res3 = client.get("/api/admin/clients", headers=h)
    assert admin_res3.status_code == 200
    conn3 = next(c for c in admin_res3.json() if c["client_type"] == "tauri-desktop")
    assert conn3["last_sync_ok"] is False

    # 4. Subsequent heartbeat ping retains the failed sync status
    r4 = client.post(
        "/api/clients/ping",
        headers=h,
        json={
            "client_type": "tauri-desktop",
            "client_version": "1.0.2",
        },
    )
    assert r4.status_code == 204, r4.text

    admin_res4 = client.get("/api/admin/clients", headers=h)
    assert admin_res4.status_code == 200
    conn4 = next(c for c in admin_res4.json() if c["client_type"] == "tauri-desktop")
    assert conn4["client_version"] == "1.0.2"
    assert conn4["last_sync_ok"] is False


def test_oauth_complete_invalid(client: TestClient) -> None:
    r = client.post("/api/auth/oauth/complete", json={"exchange": str(uuid.uuid4())})
    assert r.status_code == 401


@pytest.mark.asyncio
async def test_oauth_complete_success(client: TestClient, session_factory) -> None:
    from app.users.service import get_user_by_email

    ex_id = str(uuid.uuid4())
    async with session_factory() as session:
        user = await get_user_by_email(session, "test@example.com")
        assert user is not None
        session.add(
            OAuthExchange(
                id=ex_id,
                access_token=create_access_token(user.email),
                refresh_token=create_refresh_token(user.email),
            )
        )
    r = client.post("/api/auth/oauth/complete", json={"exchange": ex_id})
    assert r.status_code == 200, r.text
    assert "access_token" in r.json()


@pytest.fixture
async def oauth_user(session_factory):
    email = "google-oauth-test@example.com"
    async with session_factory() as session:
        session.add(User(email=email, first_name="OAuth", last_name="Test", password_hash="unused"))
    yield email
    async with session_factory() as session:
        await session.delete(await session.get_one(User, email))


@pytest.mark.asyncio
async def test_configured_google_oauth_flow(client: TestClient, monkeypatch, session_factory, oauth_user) -> None:
    # Use HTTPS so the test client's cookie jar sends the secure state cookie on callback.
    origin = "https://testserver"
    callback_url = f"{origin}/api/auth/google/callback"
    monkeypatch.setenv("BRANDYBOX_PUBLIC_BASE_URL", origin)
    monkeypatch.setenv("BRANDYBOX_GOOGLE_CLIENT_ID", "test-google-client")
    monkeypatch.setenv("BRANDYBOX_GOOGLE_CLIENT_SECRET", "test-google-secret")
    google_sub = "test-google-subject"
    provider_calls = []

    def mock_google(request: httpx.Request) -> httpx.Response:
        provider_calls.append((request.method, str(request.url)))
        if request.method == "POST" and request.url == "https://oauth2.googleapis.com/token":
            assert parse_qs(request.content.decode()) == {
                "code": ["test-google-code"],
                "client_id": ["test-google-client"],
                "client_secret": ["test-google-secret"],
                "redirect_uri": [callback_url],
                "grant_type": ["authorization_code"],
            }
            return httpx.Response(200, json={"access_token": "test-google-access-token"})
        if request.method == "GET" and request.url == "https://www.googleapis.com/oauth2/v3/userinfo":
            assert request.headers["Authorization"] == "Bearer test-google-access-token"
            return httpx.Response(200, json={"email": oauth_user, "sub": google_sub})
        pytest.fail(f"Unexpected provider request: {request.method} {request.url}")

    monkeypatch.setattr(google_client, "httpx", SimpleNamespace(
        AsyncClient=lambda **kwargs: httpx.AsyncClient(transport=httpx.MockTransport(mock_google), **kwargs),
    ))

    start = client.get(f"{origin}/api/auth/google/start", follow_redirects=False)
    assert start.status_code == 302, start.text
    consent = urlsplit(start.headers["location"])
    assert (consent.scheme, consent.netloc, consent.path) == (
        "https", "accounts.google.com", "/o/oauth2/v2/auth",
    )
    query = parse_qs(consent.query)
    assert query["client_id"] == ["test-google-client"]
    assert query["redirect_uri"] == [callback_url]
    (state,) = query["state"]
    assert start.cookies["oauth_state"] == state

    callback = client.get(
        callback_url, params={"code": "test-google-code", "state": state}, follow_redirects=False,
    )
    assert callback.status_code == 302, callback.text
    login = urlsplit(callback.headers["location"])
    assert (login.scheme, login.netloc, login.path) == ("https", "testserver", "/login")
    (exchange,) = parse_qs(login.query)["exchange"]
    assert provider_calls == [
        ("POST", "https://oauth2.googleapis.com/token"),
        ("GET", "https://www.googleapis.com/oauth2/v3/userinfo"),
    ]
    async with session_factory() as session:
        assert (await session.get_one(User, oauth_user)).google_sub == google_sub

    complete = client.post("/api/auth/oauth/complete", json={"exchange": exchange})
    assert complete.status_code == 200, complete.text
    assert client.post("/api/auth/oauth/complete", json={"exchange": exchange}).status_code == 401

    def assert_signed_in(response: httpx.Response) -> None:
        me = client.get(
            "/api/users/me", headers={"Authorization": f"Bearer {response.json()['access_token']}"},
        )
        assert me.status_code == 200, me.text
        assert me.json()["email"] == oauth_user
        assert me.json()["is_admin"] is False

    assert_signed_in(complete)
    refreshed = client.post("/api/auth/refresh", json={"refresh_token": complete.json()["refresh_token"]})
    assert refreshed.status_code == 200, refreshed.text
    assert_signed_in(refreshed)


def test_admin_clients_and_events(client: TestClient) -> None:
    h = _auth_headers(client)
    client.post(
        "/api/clients/ping",
        headers=h,
        json={"client_type": "web", "client_version": "0.1.0"},
    )
    r = client.get("/api/admin/clients", headers=h)
    assert r.status_code == 200, r.text
    clients = r.json()
    assert any(c["client_type"] == "web" for c in clients)
    r2 = client.get("/api/admin/events", headers=h)
    assert r2.status_code == 200

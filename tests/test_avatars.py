import pytest
from sqlalchemy import func, select

from app.models import UserAvatar

API = "/api/v1/users"

# Smallest valid headers for each allowed type, padded with filler bytes
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 32
WEBP = b"RIFF\x00\x00\x00\x00WEBPVP8 " + b"\x00" * 32


def upload(client, headers, data, filename="me.png", content_type="image/png"):
    return client.put(
        f"{API}/me/avatar",
        files={"file": (filename, data, content_type)},
        headers=headers,
    )


def my_id(client, headers):
    return client.get(f"{API}/me", headers=headers).json()["id"]


def test_new_user_has_no_picture(client, auth_headers):
    user_id = my_id(client, auth_headers)

    assert client.get(f"{API}/me", headers=auth_headers).json()["avatar_updated_at"] is None
    assert client.get(f"{API}/{user_id}").json()["avatar_updated_at"] is None
    assert client.get(f"{API}/{user_id}/avatar").status_code == 404


@pytest.mark.parametrize(
    ("data", "media_type"),
    [(PNG, "image/png"), (JPEG, "image/jpeg"), (WEBP, "image/webp")],
)
def test_upload_and_view_picture(client, auth_headers, data, media_type):
    response = upload(client, auth_headers, data)

    assert response.status_code == 200
    assert response.json()["avatar_updated_at"] is not None
    user_id = response.json()["id"]

    # anyone can see it, and the public profile says there is one
    image = client.get(f"{API}/{user_id}/avatar")
    assert image.status_code == 200
    assert image.content == data
    assert image.headers["content-type"] == media_type
    assert client.get(f"{API}/{user_id}").json()["avatar_updated_at"] is not None


def test_type_comes_from_the_file_not_the_browser(client, auth_headers):
    # a JPEG labelled as PNG is still served as JPEG
    user_id = upload(client, auth_headers, JPEG, content_type="image/png").json()["id"]

    assert client.get(f"{API}/{user_id}/avatar").headers["content-type"] == "image/jpeg"


def test_replacing_picture_keeps_one(client, auth_headers, db):
    first = upload(client, auth_headers, PNG).json()["avatar_updated_at"]
    replaced = upload(client, auth_headers, JPEG).json()
    user_id = replaced["id"]

    # a new timestamp gives the picture a new address, so browsers don't
    # keep showing the old one
    assert replaced["avatar_updated_at"] != first

    assert client.get(f"{API}/{user_id}/avatar").content == JPEG
    assert db.scalar(select(func.count()).select_from(UserAvatar)) == 1


@pytest.mark.parametrize(
    "data",
    [
        b"<svg xmlns='http://www.w3.org/2000/svg'></svg>",
        b"<html><script>alert(1)</script></html>",
        b"GIF89a" + b"\x00" * 32,
        b"",
    ],
)
def test_rejects_files_that_are_not_png_jpeg_or_webp(client, auth_headers, data):
    response = upload(client, auth_headers, data, content_type="image/png")

    assert response.status_code == 400
    assert response.json()["detail"] == "Use a PNG, JPEG or WebP image."


def test_rejects_pictures_over_2_mb(client, auth_headers):
    response = upload(client, auth_headers, PNG + b"\x00" * (2 * 1024 * 1024))

    assert response.status_code == 413
    assert response.json()["detail"] == "Use an image under 2 MB."


def test_remove_picture(client, auth_headers):
    user_id = upload(client, auth_headers, PNG).json()["id"]

    response = client.delete(f"{API}/me/avatar", headers=auth_headers)

    assert response.status_code == 200
    assert response.json()["avatar_updated_at"] is None
    assert client.get(f"{API}/{user_id}/avatar").status_code == 404


def test_picture_needs_login(client):
    assert upload(client, {}, PNG).status_code == 401
    assert client.delete(f"{API}/me/avatar").status_code == 401


def test_deleting_account_deletes_picture(client, auth_headers, db):
    upload(client, auth_headers, PNG)

    client.delete(f"{API}/me", headers=auth_headers)

    assert db.scalar(select(func.count()).select_from(UserAvatar)) == 0

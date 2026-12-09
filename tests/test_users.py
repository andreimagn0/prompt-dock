import pytest
from sqlalchemy import func, select, text
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.core.auth import verify_password
from app.models import Category, Collection, CollectionItem, Comment, Fork, Rating, SavedSkill, Skill, SkillVersion, User

API = "/api/v1/users"
V1 = "/api/v1"


def register(client, username, password="secret123"):
    """Register and log in a user, returning bearer headers for them."""
    client.post(f"{V1}/auth/register", json={"username": username, "email": f"{username}@example.com", "password": password})
    token = client.post(f"{V1}/auth/login", json={"identifier": username, "password": password}).cookies["access_token"]
    return {"Authorization": f"Bearer {token}"}


def stored_user(db, username):
    db.expire_all()
    return db.scalar(select(User).where(User.username == username))


def count(db, model, *where):
    db.expire_all()
    return db.scalar(select(func.count()).select_from(model).where(*where))


def test_get_me(client, auth_headers):
    response = client.get(f"{API}/me", headers=auth_headers)

    assert response.status_code == 200
    assert response.json()["username"] == "jay"
    assert response.json()["email"] == "jay@example.com"


def test_get_me_without_token(client):
    response = client.get(f"{API}/me")

    assert response.status_code == 401


def test_get_me_with_bad_token(client):
    response = client.get(f"{API}/me", headers={"Authorization": "Bearer not-a-real-token"})

    assert response.status_code == 401


def test_update_me(client, auth_headers):
    response = client.put(
        f"{API}/me",
        headers=auth_headers,
        json={"current_password": "secret123", "username": "jay2"},
    )

    assert response.status_code == 200
    assert response.json()["username"] == "jay2"


def test_update_me_wrong_password(client, auth_headers):
    response = client.put(f"{API}/me", headers=auth_headers, json={"current_password": "wrong", "username": "jay2"})

    assert response.status_code == 401


def test_update_me_username_taken(client, auth_headers):
    client.post("/api/v1/auth/register", json={"username": "taken", "email": "taken@example.com", "password": "secret123"})

    response = client.put(f"{API}/me", headers=auth_headers, json={"current_password": "secret123", "username": "taken"})

    assert response.status_code == 409


def test_delete_me(client, auth_headers):
    response = client.delete(f"{API}/me", headers=auth_headers)

    assert response.status_code == 200
    assert client.get(f"{API}/me", headers=auth_headers).status_code == 401


def test_public_profile_hides_email(client, auth_headers):
    response = client.get(f"{API}/1")

    assert response.status_code == 200
    assert response.json()["username"] == "jay"
    assert "email" not in response.json()


def test_public_profile_not_found(client):
    response = client.get(f"{API}/999")

    assert response.status_code == 404


# profile update


def test_update_me_requires_login(client):
    client.cookies.clear()  # login fixtures leave a cookie on the client

    response = client.put(f"{API}/me", json={"current_password": "secret123", "username": "jay2"})

    assert response.status_code == 401


def test_update_me_email(client, auth_headers, db):
    response = client.put(f"{API}/me", headers=auth_headers, json={"current_password": "secret123", "email": "new@example.com"})

    assert response.status_code == 200
    assert response.json() == {
        "id": 1,
        "username": "jay",
        "email": "new@example.com",
        "created_at": response.json()["created_at"],
        "avatar_updated_at": None,
    }
    assert stored_user(db, "jay").email == "new@example.com"


def test_update_me_invalid_email_or_username(client, auth_headers, db):
    bad_email = client.put(f"{API}/me", headers=auth_headers, json={"current_password": "secret123", "email": "not-an-email"})
    bad_username = client.put(f"{API}/me", headers=auth_headers, json={"current_password": "secret123", "username": "a@b"})

    assert bad_email.status_code == 422
    assert bad_username.status_code == 422
    user = stored_user(db, "jay")
    assert (user.username, user.email) == ("jay", "jay@example.com")


def test_update_me_email_taken(client, auth_headers, db):
    register(client, "bob")

    response = client.put(f"{API}/me", headers=auth_headers, json={"current_password": "secret123", "email": "bob@example.com"})

    assert response.status_code == 409
    assert response.json() == {"detail": "Email already taken"}
    assert stored_user(db, "jay").email == "jay@example.com"


def test_update_me_keeping_own_username_and_email(client, auth_headers):
    response = client.put(
        f"{API}/me",
        headers=auth_headers,
        json={"current_password": "secret123", "username": "jay", "email": "jay@example.com"},
    )

    assert response.status_code == 200


def test_update_me_only_changes_current_user(client, auth_headers, db):
    register(client, "bob")
    bob = stored_user(db, "bob")
    bob_hash, bob_created = bob.password_hash, bob.created_at
    jay = stored_user(db, "jay")
    jay_created = jay.created_at

    response = client.put(
        f"{API}/me",
        headers=auth_headers,
        json={
            "current_password": "secret123",
            "username": "jay2",
            # none of these can be set through the settings endpoint
            "id": bob.id,
            "password_hash": "not-a-hash",
            "created_at": "2000-01-01T00:00:00Z",
        },
    )

    assert response.status_code == 200
    assert response.json()["id"] == jay.id
    jay = stored_user(db, "jay2")
    assert jay.id == 1
    assert jay.created_at == jay_created
    assert verify_password("secret123", jay.password_hash)
    bob = stored_user(db, "bob")
    assert (bob.id, bob.email, bob.password_hash, bob.created_at) == (2, "bob@example.com", bob_hash, bob_created)


def test_change_password(client, auth_headers, db):
    old_hash = stored_user(db, "jay").password_hash

    response = client.put(f"{API}/me", headers=auth_headers, json={"current_password": "secret123", "new_password": "brand-new-pass1"})

    assert response.status_code == 200
    assert "brand-new-pass1" not in response.text
    assert "secret123" not in response.text
    assert not {"password", "password_hash", "new_password", "current_password"} & response.json().keys()

    new_hash = stored_user(db, "jay").password_hash
    assert new_hash != old_hash
    assert new_hash != "brand-new-pass1"
    assert "brand-new-pass1" not in new_hash
    assert verify_password("brand-new-pass1", new_hash)

    client.cookies.clear()
    assert client.post(f"{V1}/auth/login", json={"identifier": "jay", "password": "secret123"}).status_code == 401
    assert client.post(f"{V1}/auth/login", json={"identifier": "jay", "password": "brand-new-pass1"}).status_code == 200


def test_change_password_keeps_current_token_valid(client, auth_headers):
    client.put(f"{API}/me", headers=auth_headers, json={"current_password": "secret123", "new_password": "brand-new-pass1"})

    # JWTs are stateless, so tokens issued before the change work until they expire
    assert client.get(f"{API}/me", headers=auth_headers).status_code == 200


def test_change_password_wrong_current_password(client, auth_headers, db):
    old_hash = stored_user(db, "jay").password_hash

    response = client.put(f"{API}/me", headers=auth_headers, json={"current_password": "wrong", "new_password": "brand-new-pass1"})

    assert response.status_code == 401
    assert response.json() == {"detail": "Current password is incorrect"}
    assert stored_user(db, "jay").password_hash == old_hash


@pytest.mark.parametrize("new_password", ["", "short12", "x" * 129])
def test_change_password_length_rejected_without_echo(client, auth_headers, db, new_password):
    old_hash = stored_user(db, "jay").password_hash

    response = client.put(f"{API}/me", headers=auth_headers, json={"current_password": "secret123", "new_password": new_password})

    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "new_password"]
    if new_password:
        assert new_password not in response.text
    assert "secret123" not in response.text
    assert stored_user(db, "jay").password_hash == old_hash


def test_change_password_at_length_limits(client, auth_headers, db):
    for new_password in ("exactly8", "y" * 127 + "1"):
        current = "secret123" if new_password == "exactly8" else "exactly8"
        response = client.put(f"{API}/me", headers=auth_headers, json={"current_password": current, "new_password": new_password})
        assert response.status_code == 200
        assert verify_password(new_password, stored_user(db, "jay").password_hash)


def test_validation_error_does_not_echo_new_password(client, auth_headers):
    # a missing field makes the default 422 body repeat the whole request
    response = client.put(f"{API}/me", headers=auth_headers, json={"new_password": "leak-check-123"})

    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "current_password"]
    assert "leak-check-123" not in response.text


def test_update_me_changes_updated_at(client, auth_headers, db):
    before = stored_user(db, "jay").updated_at

    client.put(f"{API}/me", headers=auth_headers, json={"current_password": "secret123", "username": "jay2"})

    assert stored_user(db, "jay2").updated_at > before


def test_update_me_without_changes_keeps_updated_at(client, auth_headers, db):
    before = stored_user(db, "jay").updated_at

    client.put(f"{API}/me", headers=auth_headers, json={"current_password": "secret123"})

    assert stored_user(db, "jay").updated_at == before


def test_update_me_username_race_returns_409(client, auth_headers, db, monkeypatch):
    register(client, "bob")
    # simulate bob taking the name after the route's check passed
    monkeypatch.setattr("app.repository.user.username_taken", lambda db, username: False)

    response = client.put(f"{API}/me", headers=auth_headers, json={"current_password": "secret123", "username": "bob"})

    assert response.status_code == 409
    assert response.json() == {"detail": "Username or email already taken"}
    assert stored_user(db, "jay") is not None


# account deletion


def test_delete_me_requires_login(client, db):
    register(client, "bob")
    client.cookies.clear()

    response = client.delete(f"{API}/me")

    assert response.status_code == 401
    assert count(db, User) == 1


def test_delete_me_with_cookie_clears_cookie(client, db):
    register(client, "jay")  # leaves jay's login cookie on the client
    assert client.get(f"{API}/me").status_code == 200

    response = client.delete(f"{API}/me")

    assert response.status_code == 200
    assert response.json() == {"message": "Account deleted successfully"}
    set_cookie = response.headers["set-cookie"]
    assert set_cookie.startswith('access_token=""')
    assert "Max-Age=0" in set_cookie
    assert "HttpOnly" in set_cookie
    assert count(db, User) == 0


def make_skill(client, headers, category_id, title="Summarize"):
    response = client.post(
        f"{V1}/skills",
        headers=headers,
        json={"title": title, "description": "d", "content": "c", "category_id": category_id},
    )
    assert response.status_code == 201
    return response.json()["id"]


def engage(client, headers, skill_id):
    """Comment on, rate, save, and fork a skill. Returns the fork copy's id."""
    assert client.post(f"{V1}/community/skills/{skill_id}/comments", headers=headers, json={"content": "Nice"}).status_code == 201
    assert client.put(f"{V1}/community/skills/{skill_id}/rating", headers=headers, json={"value": 4}).status_code == 200
    assert client.post(f"{V1}/community/skills/{skill_id}/save", headers=headers).status_code == 201
    forked = client.post(f"{V1}/community/forks", headers=headers, json={"original_skill_id": skill_id})
    assert forked.status_code == 201
    return forked.json()["forked_skill_id"]


@pytest.fixture
def community(client, db):
    """jay, bob, and carol each own a skill and engage with each other's."""
    category = Category(name="Writing")
    db.add(category)
    db.commit()

    jay = register(client, "jay")
    bob = register(client, "bob")
    carol = register(client, "carol")
    jay_skill = make_skill(client, jay, category.id, "Jay's skill")
    bob_skill = make_skill(client, bob, category.id, "Bob's skill")
    assert client.post(
        f"{V1}/community/skills/{jay_skill}/versions", headers=jay, json={"version_number": 2, "title": "v2"}
    ).status_code == 201

    ids = {
        "jay": jay,
        "bob": bob,
        "carol": carol,
        "jay_skill": jay_skill,
        "bob_skill": bob_skill,
        "bob_fork_of_jay": engage(client, bob, jay_skill),
        "jay_fork_of_bob": engage(client, jay, bob_skill),
        "carol_fork_of_bob": engage(client, carol, bob_skill),
    }
    # jay also comments on bob's fork copy, and bob comments on his own skill
    client.post(f"{V1}/community/skills/{ids['bob_fork_of_jay']}/comments", headers=jay, json={"content": "Hi"})
    client.post(f"{V1}/community/skills/{bob_skill}/comments", headers=bob, json={"content": "Mine"})
    client.cookies.clear()
    return ids


def collect(client, headers, skill_id):
    collection = client.post(f"{V1}/collections", headers=headers, json={"name": "Keep"}).json()
    client.post(f"{V1}/collections/{collection['id']}/skills/{skill_id}", headers=headers)
    return collection["id"]


def test_delete_me_removes_dependent_records(client, db, community):
    jay_id = stored_user(db, "jay").id
    collect(client, community["jay"], community["bob_skill"])
    bobs_collection = collect(client, community["bob"], community["jay_skill"])
    client.cookies.clear()

    response = client.delete(f"{API}/me", headers=community["jay"])

    assert response.status_code == 200
    assert stored_user(db, "jay") is None
    assert count(db, Skill, Skill.user_id == jay_id) == 0
    assert count(db, Comment, Comment.user_id == jay_id) == 0
    assert count(db, Rating, Rating.user_id == jay_id) == 0
    assert count(db, SavedSkill, SavedSkill.user_id == jay_id) == 0
    assert count(db, Fork, Fork.user_id == jay_id) == 0
    assert count(db, SkillVersion, SkillVersion.created_by == jay_id) == 0
    # other users' comments, ratings, saves, and fork records on jay's skill go with it
    for model in (Comment, Rating, SavedSkill, SkillVersion):
        assert count(db, model, model.skill_id == community["jay_skill"]) == 0
    assert count(db, Fork, Fork.original_skill_id == community["jay_skill"]) == 0
    # jay's collections go; bob keeps his, minus jay's skill
    assert count(db, Collection, Collection.user_id == jay_id) == 0
    assert count(db, Collection, Collection.id == bobs_collection) == 1
    assert count(db, CollectionItem) == 0
    # no row points at a missing user or skill
    assert db.execute(text("PRAGMA foreign_key_check")).all() == []


def test_delete_me_leaves_other_users_intact(client, db, community):
    client.delete(f"{API}/me", headers=community["jay"])

    assert count(db, User) == 2
    for name in ("bob", "carol"):
        assert client.get(f"{API}/me", headers=community[name]).status_code == 200

    bob_skill = client.get(f"{V1}/skills/{community['bob_skill']}")
    assert bob_skill.status_code == 200
    assert bob_skill.json()["title"] == "Bob's skill"
    assert bob_skill.json()["average_rating"] == 4.0  # carol's rating only
    comments = client.get(f"{V1}/community/skills/{community['bob_skill']}/comments").json()
    assert sorted(c["content"] for c in comments) == ["Mine", "Nice"]
    assert count(db, SavedSkill) == 1  # carol's save of bob's skill


def test_delete_me_keeps_fork_relationships_valid(client, db, community):
    client.delete(f"{API}/me", headers=community["jay"])

    # bob's copy of jay's deleted skill survives as a standalone skill
    bob_copy = client.get(f"{V1}/skills/{community['bob_fork_of_jay']}")
    assert bob_copy.status_code == 200
    assert bob_copy.json()["parent_skill_id"] is None
    assert count(db, Comment, Comment.skill_id == community["bob_fork_of_jay"]) == 0

    # jay's copy of bob's skill is gone; carol's fork of bob's skill is untouched
    assert client.get(f"{V1}/skills/{community['jay_fork_of_bob']}").status_code == 404
    carol_copy = client.get(f"{V1}/skills/{community['carol_fork_of_bob']}")
    assert carol_copy.json()["parent_skill_id"] == community["bob_skill"]
    db.expire_all()
    forks = db.scalars(select(Fork)).all()
    assert [(f.original_skill_id, f.forked_skill_id) for f in forks] == [
        (community["bob_skill"], community["carol_fork_of_bob"])
    ]


def test_delete_me_rolls_back_on_database_error(client, db, community, monkeypatch):
    before = {model: count(db, model) for model in (User, Skill, Comment, Rating, SavedSkill, SkillVersion, Fork)}

    def failing_commit(session: Session) -> None:
        session.flush()  # the deletes run, then the commit fails
        raise OperationalError("COMMIT", {}, Exception("disk I/O error"))

    monkeypatch.setattr(Session, "commit", failing_commit)
    response = client.delete(f"{API}/me", headers=community["jay"])
    monkeypatch.undo()

    assert response.status_code == 500
    assert response.json() == {"detail": "Could not delete account. Please try again."}
    assert "disk I/O" not in response.text
    assert "set-cookie" not in response.headers
    assert {model: count(db, model) for model in before} == before
    assert client.get(f"{API}/me", headers=community["jay"]).status_code == 200

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.auth import create_access_token
from app.models import Category, Skill, User


def make_user(session: Session, username: str) -> User:
    user = User(username=username, email=f"{username}@example.com", password_hash="hashed")
    session.add(user)
    session.commit()
    return user


def make_skill(session: Session, owner: User, category: Category, public: bool = True) -> Skill:
    skill = Skill(title="Workspace skill", description="A saved skill", content="Prompt", user_id=owner.id, category_id=category.id, is_public=public)
    session.add(skill)
    session.commit()
    return skill


def headers(user: User) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}


def test_workspace_pins_keep_order_and_removing_a_pin_keeps_the_skill(client: TestClient, sessions) -> None:
    with sessions() as session:
        owner = make_user(session, "workspaceowner")
        category = Category(name="Workspace category")
        session.add(category)
        session.commit()
        first = make_skill(session, owner, category)
        second = make_skill(session, owner, category)
        token = headers(owner)
        first_id, second_id = first.id, second.id

    created = client.post("/api/v1/workspaces", headers=token, json={"title": "Writing", "skill_ids": [first_id, second_id]})
    assert created.status_code == 201
    workspace_id = created.json()["id"]
    assert created.json()["skill_ids"] == [first_id, second_id]

    updated = client.put(f"/api/v1/workspaces/{workspace_id}", headers=token, json={"title": "Research", "skill_ids": [second_id]})
    assert updated.status_code == 200
    assert updated.json()["skill_ids"] == [second_id]
    assert client.get(f"/api/v1/skills/{first_id}", headers=token).status_code == 200


def test_workspace_is_private_and_rejects_foreign_private_or_missing_skills(client: TestClient, sessions) -> None:
    with sessions() as session:
        owner = make_user(session, "workspaceprivateowner")
        visitor = make_user(session, "workspaceprivatevisitor")
        category = Category(name="Private workspace category")
        session.add(category)
        session.commit()
        hidden = make_skill(session, owner, category, public=False)
        owner_token, visitor_token = headers(owner), headers(visitor)
        hidden_id = hidden.id

    created = client.post("/api/v1/workspaces", headers=owner_token, json={"title": "Private", "skill_ids": [hidden_id]})
    assert created.status_code == 201
    workspace_id = created.json()["id"]
    assert client.get(f"/api/v1/workspaces/{workspace_id}", headers=visitor_token).status_code == 404
    assert client.get("/api/v1/workspaces", headers=visitor_token).json() == []
    hidden_skill = client.post("/api/v1/workspaces", headers=visitor_token, json={"title": "Hidden", "skill_ids": [hidden_id]})
    missing_skill = client.post("/api/v1/workspaces", headers=visitor_token, json={"title": "Missing", "skill_ids": [99999]})
    assert hidden_skill.status_code == 404
    assert missing_skill.status_code == 404

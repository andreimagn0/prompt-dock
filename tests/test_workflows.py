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
    skill = Skill(title="Summarize", description="Summarize sources", content="Summarize {{topic}}", user_id=owner.id, category_id=category.id, is_public=public)
    session.add(skill)
    session.commit()
    return skill


def headers(user: User) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}


def test_workflow_persists_order_and_is_private_to_its_owner(client: TestClient, sessions) -> None:
    with sessions() as session:
        owner = make_user(session, "workflowowner")
        visitor = make_user(session, "workflowvisitor")
        category = Category(name="Workflow category")
        session.add(category)
        session.commit()
        first = make_skill(session, owner, category)
        second = make_skill(session, owner, category)
        token = headers(owner)
        visitor_token = headers(visitor)
        first_id, second_id = first.id, second.id

    created = client.post("/api/v1/workflows", headers=token, json={
        "title": "Research then summarize",
        "description": "Two ordered steps",
        "steps": [{"skill_id": first_id, "name": "Research"}, {"skill_id": second_id, "name": "Summarize"}],
    })
    assert created.status_code == 201
    workflow_id = created.json()["id"]
    assert [step["name"] for step in created.json()["steps"]] == ["Research", "Summarize"]
    assert client.get(f"/api/v1/workflows/{workflow_id}", headers=visitor_token).status_code == 404
    listed = client.get("/api/v1/workflows", headers=token)
    assert listed.status_code == 200
    assert listed.json()[0]["steps"] == created.json()["steps"]


def test_workflow_rejects_missing_and_foreign_private_skills(client: TestClient, sessions) -> None:
    with sessions() as session:
        owner = make_user(session, "workflowprivateowner")
        visitor = make_user(session, "workflowprivatevisitor")
        category = Category(name="Private workflow category")
        session.add(category)
        session.commit()
        hidden = make_skill(session, owner, category, public=False)
        visitor_token = headers(visitor)
        hidden_id = hidden.id

    private = client.post("/api/v1/workflows", headers=visitor_token, json={
        "title": "Secret step", "steps": [{"skill_id": hidden_id, "name": "Secret"}],
    })
    missing = client.post("/api/v1/workflows", headers=visitor_token, json={
        "title": "Missing step", "steps": [{"skill_id": 99999, "name": "Gone"}],
    })
    assert private.status_code == 404
    assert missing.status_code == 404

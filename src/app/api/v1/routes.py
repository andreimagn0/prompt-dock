from fastapi import APIRouter
from app.routes import (
    auth,
    user,
    category,
    skill,
    community,
    tag,
    collection,
    workspace,
    workflow,
    notification,
)

api_router = APIRouter()

api_router.include_router(auth.router)
api_router.include_router(user.router)
api_router.include_router(category.router)
api_router.include_router(skill.router)
api_router.include_router(tag.router)
api_router.include_router(community.router)
api_router.include_router(collection.router)
api_router.include_router(workspace.router)
api_router.include_router(workflow.router)
api_router.include_router(notification.router)

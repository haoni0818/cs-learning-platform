"""Opt-in class park routes for the disposable home preview only.

The preview owns schema creation. Importing this module registers nothing.
"""
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, Response

from class_relay import roster
import park_ideas as ideas
import park_membership as park


def mount(app, student, teacher, budget, *, principal=None):
    router = APIRouter(prefix="/v1")

    @router.get("/park")
    async def view(request: Request, who=Depends(student)):
        await budget(request, who, "park-read", 90)
        state = request.app.state
        async with state.pool.acquire() as db:
            return await ideas.student_state(db, who, roster(state, who["tenant_id"]))

    @router.post("/park")
    async def place(body: park.Placement, request: Request, who=Depends(student)):
        await budget(request, who, "park-place", 15)
        state = request.app.state
        allowed = roster(state, who["tenant_id"])
        async with state.pool.acquire() as db:
            await ideas.place(db, who, body, allowed=allowed)
            return await ideas.student_state(db, who, allowed)

    @router.post("/park/ideas")
    async def submit(body: ideas.Idea, request: Request, who=Depends(student)):
        await budget(request, who, "park-idea", 10)
        state = request.app.state
        allowed = roster(state, who["tenant_id"])
        async with state.pool.acquire() as db:
            await ideas.submit(db, who, body, allowed=allowed)
            return await ideas.student_state(db, who, allowed)

    @router.get("/park/exhibits/{id}")
    async def exhibit(id: UUID, request: Request, who=Depends(principal or student)):
        await budget(request, who, "park-exhibit", 60)
        state = request.app.state
        async with state.pool.acquire() as db:
            model = await ideas.exhibit(db, who, id, roster(state, who["tenant_id"]))
        return Response(model, media_type="model/gltf-binary",
                        headers={"Cross-Origin-Resource-Policy": "same-origin"})

    @router.get("/teacher/park")
    async def overview(request: Request, who=Depends(teacher)):
        await budget(request, who, "park-teacher", 90)
        async with request.app.state.pool.acquire() as db:
            return await park.teacher_view(db, who)

    @router.post("/teacher/park/moderate")
    async def moderate(body: park.Moderation, request: Request, who=Depends(teacher)):
        await budget(request, who, "park-moderate", 30)
        async with request.app.state.pool.acquire() as db:
            return await park.moderate(db, who, body)

    @router.get("/teacher/park/ideas")
    async def queue(request: Request, who=Depends(teacher)):
        await budget(request, who, "park-queue", 90)
        async with request.app.state.pool.acquire() as db:
            return await ideas.queue(db, who)

    @router.post("/teacher/park/ideas/{id}/reject")
    async def reject(id: UUID, request: Request, who=Depends(teacher)):
        await budget(request, who, "park-review", 30)
        async with request.app.state.pool.acquire() as db:
            return await ideas.review(db, who, id, "reject")

    @router.post("/teacher/park/ideas/{id}/hide")
    async def hide(id: UUID, request: Request, who=Depends(teacher)):
        await budget(request, who, "park-review", 30)
        async with request.app.state.pool.acquire() as db:
            return await ideas.review(db, who, id, "hide")

    @router.post("/teacher/park/ideas/{id}/publish")
    async def publish(id: UUID, request: Request, who=Depends(teacher)):
        await budget(request, who, "park-publish", 10)
        if request.headers.get("content-type", "").split(";")[0].strip().lower() != "application/octet-stream":
            raise HTTPException(415, "Expected application/octet-stream")
        model = await request.body()
        async with request.app.state.pool.acquire() as db:
            return await ideas.review(db, who, id, "publish", model)

    app.include_router(router)

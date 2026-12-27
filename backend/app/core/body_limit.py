"""Refuses a message that is too long before it fills the memory of the server."""

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.errors import error_body


class BodyLimit:
    def __init__(self, app: ASGIApp, max_bytes: int) -> None:
        self.app, self.max_bytes = app, max_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        refuse = JSONResponse(
            error_body("TOO_LARGE", "This message is too large.", {"maxBytes": self.max_bytes}),
            status_code=413,
        )
        told = dict(scope["headers"]).get(b"content-length", b"")
        if told.isdigit() and int(told) > self.max_bytes:
            await refuse(scope, receive, send)
            return
        read, too_long, answered = 0, False, False

        async def counted() -> Message:  # the length is not always told in advance
            nonlocal read, too_long
            message = await receive()
            read += len(message.get("body", b""))
            if read > self.max_bytes:
                too_long = True
                return {"type": "http.disconnect"}
            return message

        async def answer(message: Message) -> None:
            nonlocal answered
            if not too_long:
                await send(message)
            elif not answered:
                answered = True
                await refuse(scope, receive, send)

        await self.app(scope, counted, answer)

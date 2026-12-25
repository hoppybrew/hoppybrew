"""The welcome page of a new install (``modules/first_run.py``).

Public: there is no account yet to sign in with. Every route asks
``first_run`` whether the page is open, and for this visitor.
"""

import threading
from datetime import timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from auth import (
    CSRF_DETAIL,
    CSRF_HEADER,
    create_access_token,
    get_password_hash,
    set_session_cookie,
)
from config import settings
from database import get_db
from Database.Models.users import UserRole, Users
from Database.Schemas.auth import MIN_PASSWORD_LENGTH, UserResponse
from Database.Schemas.strict_input import WriteModel
from logger_config import get_logger
from modules import first_run, install_state
from rate_limit import limiter

router = APIRouter()
logger = get_logger(__name__)

#: The route paths, for the list of public ones in main.py.
SETUP_PATHS = ("/setup", "/setup/account", "/setup/restore")

NAME_TAKEN = "That name belongs to the made-up brewery. Choose another one."

# One process serves the app; two people pressing the button at once must not
# both become the first account.
_one_at_a_time = threading.Lock()


class SetupState(BaseModel):
    #: Is this a new install, waiting for its first account?
    open: bool
    #: Does this visitor need the code from the container's output?
    code: bool


class Visitor(WriteModel):
    code: Optional[str] = Field(default=None, max_length=40)


class FirstAccount(Visitor):
    username: str = Field(min_length=1, max_length=50)
    password: str = Field(min_length=MIN_PASSWORD_LENGTH, max_length=1000)
    #: Fill HoppyBrew with the made-up brewery (``seeds/demo.py``).
    demo: bool = False

    @field_validator("username", mode="before")
    @classmethod
    def _trimmed(cls, value):
        return value.strip() if isinstance(value, str) else value


def _admit(request: Request, db: Session, code: Optional[str]) -> None:
    # A form on another site cannot add the header.
    if not request.headers.get(CSRF_HEADER, "").strip():
        raise HTTPException(status_code=403, detail=CSRF_DETAIL)
    if not first_run.is_open(db):
        raise HTTPException(status_code=409, detail=first_run.ALREADY)
    if first_run.needs_code(request) and not first_run.is_code(code):
        detail = first_run.WRONG_CODE if code else first_run.CODE_NEEDED
        raise HTTPException(status_code=403, detail=detail)


@router.get("/setup", response_model=SetupState, summary="Is this a new install?")
def setup_state(request: Request, db: Session = Depends(get_db)):
    is_open = first_run.is_open(db)
    return SetupState(open=is_open, code=is_open and first_run.needs_code(request))


@router.post(
    "/setup/account", response_model=UserResponse, status_code=201, summary="Make the first account"
)
@limiter.limit(settings.RATE_LIMIT_AUTH)
def first_account(
    request: Request, response: Response, body: FirstAccount, db: Session = Depends(get_db)
):
    """The administrator, signed in."""
    from seeds import demo

    with _one_at_a_time:
        _admit(request, db, body.code)
        if body.username in first_run._demo_names():
            raise HTTPException(status_code=409, detail=NAME_TAKEN)
        user = Users(
            username=body.username,
            email=settings.ADMIN_EMAIL,
            hashed_password=get_password_hash(body.password),
            role=UserRole.admin,
            is_active=True,
        )
        db.add(user)
        install_state.set_marker(db, first_run.SETUP_DONE)
        db.commit()
    logger.info("The first account was made on the welcome page")
    if body.demo and not demo.demo_present(db):
        # The account is there either way: without the example it is an empty
        # HoppyBrew, and the dashboard offers the example again.
        try:
            demo.seed_demo(db, announce=lambda _: None)
        except Exception:
            db.rollback()
            logger.exception("The made-up brewery could not be made")
    db.refresh(user)
    set_session_cookie(response, request, create_access_token({"sub": user.username}))
    return user


@router.post("/setup/restore", status_code=204, summary="Restore a backup instead")
@limiter.limit(settings.RATE_LIMIT_AUTH)
def restore_instead(
    request: Request, response: Response, body: Visitor, db: Session = Depends(get_db)
):
    """Lets this browser upload a backup and restore it, for two hours."""
    _admit(request, db, body.code)
    set_session_cookie(
        response, request, create_access_token(first_run.RESTORE_PASS, timedelta(hours=2))
    )

"""The made-up brewery (``seeds/demo.py``), in and out from the dashboard."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from database import get_db
from seeds import demo

router = APIRouter()

ALREADY_THERE = "The made-up brewery is already there."


@router.post("/demo", status_code=204, summary="Add the made-up brewery")
def add(db: Session = Depends(get_db)):
    if demo.demo_present(db):
        raise HTTPException(status_code=409, detail=ALREADY_THERE)
    demo.seed_demo(db, announce=lambda _: None)


@router.delete("/demo", status_code=204, summary="Remove the made-up brewery")
def remove(db: Session = Depends(get_db)):
    demo.remove_demo(db)

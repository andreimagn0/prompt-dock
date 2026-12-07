"""Fill the local database with presentation data. Development only.

Run from the repo root:
    PYTHONPATH=src uv run python -m app.seed

Docker Compose runs it automatically before the API starts.

Creates three demo users, categories, public and private skills with tags,
version history, forks, ratings, saved skills, and comments, so every
feature can be shown straight after startup.

Safe to run more than once. Each record is looked up first and only created
if it is missing. Existing rows, including anything users changed or added,
are never updated or deleted. The seed skips itself when ENVIRONMENT is not a
local one (development, dev, local, test, testing).
"""

from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import NamedTuple

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import hash_password
from app.core.database import Base, SessionLocal, engine
from app.core.settings import settings
from app.models import (
    Category,
    Comment,
    Fork,
    Rating,
    SavedSkill,
    Skill,
    SkillVersion,
    Tag,
    User,
)
from app.services.community import fork_title

# DEVELOPMENT ONLY. Every demo account uses this password. It is hashed with
# the app's password hasher before it is stored; the plaintext never reaches
# the database. Never run this seed against a deployed database.
DEV_PASSWORD = "password123"

# (username, email)
USERS = [
    ("alice", "alice@example.com"),
    ("bob", "bob@example.com"),
    ("carol", "carol@example.com"),
]

# (name, description)
CATEGORIES = [
    ("Studying & Education", "Study plans, explanations, and exam prep."),
    ("Coding & Technology", "Debugging, code review, and learning to program."),
    ("Writing & Communication", "Emails, editing, and tone."),
    ("Work & Productivity", "Meetings, planning, and getting things done."),
    ("Creative & Design", "Story ideas, brainstorming, and visual concepts."),
    ("Cooking & Recipes", "Meal plans and recipes from what you already have."),
    ("Personal Development", "Reflection, habits, and career growth."),
    ("Research & Analysis", "Summaries, comparisons, and making sense of sources."),
    ("Business & Finance", "Budgets, pricing, and money decisions."),
    ("Entertainment & Hobbies", "Games, travel, and things to do for fun."),
]


class SkillSeed(NamedTuple):
    title: str
    owner: str
    category: str
    description: str
    content: str
    days_ago: int
    is_public: bool = True
    tags: tuple[str, ...] = ()


class VersionSeed(NamedTuple):
    number: int
    title: str
    description: str
    content: str
    days_ago: int


class ForkSeed(NamedTuple):
    original: tuple[str, str]  # (title, owner) of the skill being forked
    owner: str
    days_ago: int
    # None keeps the original's value, like POST /community/forks does
    title: str | None = None
    description: str | None = None
    content: str | None = None


CODE_REVIEW_VERSIONS = [
    VersionSeed(
        1,
        "Code review checklist",
        "Finds bugs in a code snippet.",
        "Review this code and list any bugs or unclear parts:\n\n{code}",
        20,
    ),
    VersionSeed(
        2,
        "Code review checklist",
        "A structured review covering bugs, readability, and tests.",
        "Review this {language} code. Check, in order:\n"
        "1. Bugs and edge cases\n"
        "2. Naming and readability\n"
        "3. Missing tests\n\n"
        "List each issue with the line it applies to.\n\n{code}",
        12,
    ),
    VersionSeed(
        3,
        "Code review checklist",
        "A structured review covering bugs, security, readability, and tests.",
        "Review this {language} code as a senior engineer. Check, in order:\n"
        "1. Bugs and edge cases\n"
        "2. Security problems (injection, secrets in code, unchecked input)\n"
        "3. Naming and readability\n"
        "4. Missing or weak tests\n\n"
        "For each issue, quote the line, explain the problem in one sentence, "
        "and suggest a fix. Finish with the three most important changes.\n\n{code}",
        5,
    ),
]

MEETING_NOTES_VERSIONS = [
    VersionSeed(
        1,
        "Meeting notes to action items",
        "Pulls action items out of meeting notes.",
        "Turn these meeting notes into a list of action items:\n\n{notes}",
        15,
    ),
    VersionSeed(
        2,
        "Meeting notes to action items",
        "Turns raw meeting notes into an action table with owners and due dates.",
        "Turn these meeting notes into a table with the columns Action, Owner, "
        'and Due date. If an owner or date isn\'t mentioned, write "TBD". '
        "Below the table, list any open questions.\n\n{notes}",
        6,
    ),
]

# A skill with version history starts at its latest version's content.
# (skill title, owner) -> versions, oldest first
VERSIONS = {
    ("Code review checklist", "bob"): CODE_REVIEW_VERSIONS,
    ("Meeting notes to action items", "carol"): MEETING_NOTES_VERSIONS,
}

SKILLS = [
    SkillSeed(
        "Plan 5 dinners from my fridge", "alice", "Cooking & Recipes",
        "Turns what you have into a week of dinners.",
        "Here is what is in my fridge: {ingredients}. Plan 5 simple dinners "
        "using mostly these items.",
        24,
        tags=("meal-planning", "recipes", "beginner"),
    ),
    SkillSeed(
        "Explain this error like I'm new", "bob", "Coding & Technology",
        "Plain-language explanations of error messages.",
        "Explain this error message as if I just started programming: {error}",
        21,
        tags=("debugging", "beginner", "explainer"),
    ),
    SkillSeed(
        "Code review checklist", "bob", "Coding & Technology",
        CODE_REVIEW_VERSIONS[-1].description,
        CODE_REVIEW_VERSIONS[-1].content,
        20,
        tags=("code-review", "debugging", "checklist"),
    ),
    SkillSeed(
        "Tone control for emails", "bob", "Writing & Communication",
        "Rewrites an email in a chosen tone.",
        "Rewrite this email to sound {tone}: {email}",
        18,
        tags=("email", "rewriting", "tone"),
    ),
    SkillSeed(
        "Meeting notes to action items", "carol", "Work & Productivity",
        MEETING_NOTES_VERSIONS[-1].description,
        MEETING_NOTES_VERSIONS[-1].content,
        15,
        tags=("meetings", "summaries", "checklist"),
    ),
    SkillSeed(
        "Weekly reflection prompts", "carol", "Personal Development",
        "Five questions for a short end-of-week review.",
        "Ask me five questions, one at a time, to help me reflect on my week. "
        "Cover what went well, what drained my energy, what I learned, and one "
        "thing to change next week. Wait for my answer before asking the next "
        "question.",
        10,
        tags=("reflection", "habits"),
    ),
    SkillSeed(
        "Summarize a research paper", "bob", "Research & Analysis",
        "A structured summary of an academic paper.",
        "Summarize this paper for someone outside the field. Use these "
        "headings: Question, Method, Main findings, Limitations, Why it "
        "matters. Keep it under 300 words.\n\n{paper_text}",
        8,
        tags=("summaries", "research", "explainer"),
    ),
    SkillSeed(
        "Story starter generator", "carol", "Creative & Design",
        "Three short story openings from a genre and a setting.",
        "Write three different opening paragraphs for a {genre} story set in "
        "{setting}. Each should introduce a character and a problem in under "
        "100 words.",
        7,
        tags=("brainstorming", "fiction"),
    ),
    SkillSeed(
        "Board game night picker", "bob", "Entertainment & Hobbies",
        "Picks games for a group based on size and time.",
        "We have {players} players and {time} available. Our games are: "
        "{games}. Suggest a lineup for the night, starting with something "
        "quick, and explain each pick in one sentence.",
        6,
        tags=("games", "planning"),
    ),
    SkillSeed(
        "Interview prep coach", "alice", "Personal Development",
        "Mock interview practice for a specific job posting.",
        "Act as an interviewer for this job posting: {job_posting}. Ask me one "
        "behavioral question at a time, wait for my answer, then give short "
        "feedback on structure and specifics before the next question.",
        4,
        is_public=False,
        tags=("interviews", "career"),
    ),
    SkillSeed(
        "Budget my month", "alice", "Business & Finance",
        "Builds a simple monthly budget.",
        "My monthly income is {income}. My fixed costs are {costs}. Suggest a "
        "simple budget.",
        3,
        tags=("budgeting", "planning", "beginner"),
    ),
    SkillSeed(
        "Study plan generator", "alice", "Studying & Education",
        "Creates a study schedule before an exam.",
        "I have an exam on {topic} in {days} days. Make a daily study plan.",
        2,
        tags=("exam-prep", "planning", "beginner"),
    ),
]

FORKS = [
    # forked, then edited by its new owner
    ForkSeed(
        ("Plan 5 dinners from my fridge", "alice"), "bob", 9,
        title="Plan 5 vegetarian dinners from my fridge",
        description="Fork of the fridge dinner planner, without meat or fish.",
        content="Here is what is in my fridge: {ingredients}. Plan 5 simple "
        "vegetarian dinners using mostly these items. No meat or fish, and "
        "each dinner should take under 30 minutes.",
    ),
    # an unchanged copy, exactly as POST /community/forks makes it
    ForkSeed(("Tone control for emails", "bob"), "carol", 5),
    ForkSeed(
        ("Code review checklist", "bob"), "alice", 3,
        title="Code review checklist for Python",
        description="Python version of the code review checklist.",
        content="Review this Python code as a senior engineer. Check, in order:\n"
        "1. Bugs and edge cases, including None handling and mutable default "
        "arguments\n"
        "2. Security problems (SQL built with f-strings, secrets in code, "
        "unchecked input)\n"
        "3. PEP 8 naming and readability\n"
        "4. Missing or weak pytest tests\n\n"
        "For each issue, quote the line, explain the problem in one sentence, "
        "and suggest a fix.\n\n{code}",
    ),
]

# (rater, (skill title, owner), value). Nobody rates their own skill.
RATINGS = [
    ("bob", ("Plan 5 dinners from my fridge", "alice"), 5),
    ("carol", ("Plan 5 dinners from my fridge", "alice"), 4),
    ("alice", ("Explain this error like I'm new", "bob"), 5),
    ("carol", ("Explain this error like I'm new", "bob"), 4),
    ("alice", ("Code review checklist", "bob"), 5),
    ("carol", ("Code review checklist", "bob"), 5),
    ("alice", ("Tone control for emails", "bob"), 4),
    ("alice", ("Meeting notes to action items", "carol"), 4),
    ("bob", ("Meeting notes to action items", "carol"), 5),
    ("alice", ("Weekly reflection prompts", "carol"), 5),
    ("bob", ("Weekly reflection prompts", "carol"), 4),
    ("alice", ("Summarize a research paper", "bob"), 5),
    ("carol", ("Summarize a research paper", "bob"), 4),
    ("alice", ("Story starter generator", "carol"), 4),
    ("alice", ("Board game night picker", "bob"), 4),
    ("carol", ("Board game night picker", "bob"), 5),
    ("bob", ("Budget my month", "alice"), 4),
    ("carol", ("Budget my month", "alice"), 3),
    ("bob", ("Study plan generator", "alice"), 3),
    ("carol", ("Study plan generator", "alice"), 4),
    ("carol", ("Plan 5 vegetarian dinners from my fridge", "bob"), 5),
]

# (user, (skill title, owner))
SAVED = [
    ("alice", ("Explain this error like I'm new", "bob")),
    ("alice", ("Meeting notes to action items", "carol")),
    ("alice", ("Summarize a research paper", "bob")),
    ("bob", ("Plan 5 dinners from my fridge", "alice")),
    ("bob", ("Weekly reflection prompts", "carol")),
    ("bob", ("Study plan generator", "alice")),
    ("carol", ("Explain this error like I'm new", "bob")),
    ("carol", ("Budget my month", "alice")),
    ("carol", ("Plan 5 vegetarian dinners from my fridge", "bob")),
]

# (author, (skill title, owner), content, hours ago)
COMMENTS = [
    ("bob", ("Plan 5 dinners from my fridge", "alice"),
     "Used this with half a cabbage and a carton of eggs. Got five decent "
     "meals out of it.", 30),
    ("alice", ("Plan 5 dinners from my fridge", "alice"),
     "Nice. Adding \"nothing over 30 minutes\" to the prompt helps on "
     "weeknights.", 26),
    ("carol", ("Explain this error like I'm new", "bob"),
     "Pasted a KeyError from a pandas script and the explanation finally "
     "made sense.", 20),
    ("alice", ("Code review checklist", "bob"),
     "Version 3 is much better. The security section caught a SQL string I "
     "was building by hand.", 40),
    ("bob", ("Code review checklist", "bob"),
     "Thanks. I'm planning a frontend version next.", 36),
    ("bob", ("Meeting notes to action items", "carol"),
     "The owner and due date table is exactly what our standups needed.", 12),
    ("carol", ("Budget my month", "alice"),
     "Would be useful if it asked about irregular costs like car repairs.", 8),
    ("bob", ("Study plan generator", "alice"),
     "Worked well for a 10-day plan. With only 2 days it tries to cram too "
     "much.", 5),
    ("alice", ("Tone control for emails (Fork)", "carol"),
     "What did you change in your copy?", 3),
]


def get_or_create(
    db: Session, model, lookup: dict, created: Counter, **fields
):
    """Return the row matching lookup, creating it only if none exists.

    An existing row is returned as it is; fields are only used for a new row.
    """

    existing = db.scalars(select(model).filter_by(**lookup)).first()
    if existing is not None:
        return existing
    row = model(**lookup, **fields)
    db.add(row)
    db.flush()  # gives the new row an id right away
    created[model.__tablename__] += 1
    return row


def seed(db: Session, now: datetime | None = None) -> Counter:
    """Add any missing presentation data and commit.

    Returns how many rows were created per table; all zeros on a re-run.
    """

    now = now or datetime.now(timezone.utc)
    created: Counter = Counter()

    def ago(days: int = 0, hours: int = 0) -> datetime:
        return now - timedelta(days=days, hours=hours)

    categories = {
        name: get_or_create(
            db, Category, {"name": name}, created, description=description
        )
        for name, description in CATEGORIES
    }

    users = {}
    for username, email in USERS:
        user = db.scalars(select(User).filter_by(username=username)).first()
        if user is None:
            if db.scalars(select(User).filter_by(email=email)).first():
                raise RuntimeError(
                    f"Cannot create demo user {username!r}: another account "
                    f"already uses {email}."
                )
            # hashed only when the user is new, so re-runs stay fast and
            # never touch an existing password
            user = get_or_create(
                db, User, {"username": username}, created,
                email=email, password_hash=hash_password(DEV_PASSWORD),
            )
        users[username] = user

    skills: dict[tuple[str, str], Skill] = {}
    for s in SKILLS:
        versions = VERSIONS.get((s.title, s.owner), [])
        updated_at = ago(versions[-1].days_ago) if versions else ago(s.days_ago)
        skills_before = created[Skill.__tablename__]
        skill = get_or_create(
            db, Skill, {"title": s.title, "user_id": users[s.owner].id}, created,
            description=s.description,
            content=s.content,
            category_id=categories[s.category].id,
            is_public=s.is_public,
            current_version=len(versions) or 1,
            created_at=ago(s.days_ago),
            updated_at=updated_at,
        )
        # Tag only a skill created just now; an existing skill keeps whatever
        # tags its owner gave it, even none.
        if created[Skill.__tablename__] > skills_before:
            skill.tags = [
                get_or_create(db, Tag, {"name": name}, created) for name in s.tags
            ]
        skills[(s.title, s.owner)] = skill

    for (title, owner), versions in VERSIONS.items():
        skill = skills[(title, owner)]
        for v in versions:
            get_or_create(
                db, SkillVersion,
                {"skill_id": skill.id, "version_number": v.number}, created,
                title=v.title,
                description=v.description,
                content=v.content,
                created_by=users[owner].id,
                created_at=ago(v.days_ago),
            )

    for f in FORKS:
        original = skills[f.original]
        owner = users[f.owner]
        title = f.title or fork_title(original.title)
        skills_before = created[Skill.__tablename__]
        forked = get_or_create(
            db, Skill, {"title": title, "user_id": owner.id}, created,
            description=f.description or original.description,
            content=f.content or original.content,
            category_id=original.category_id,
            is_public=original.is_public,
            parent_skill_id=original.id,
            created_at=ago(f.days_ago),
            updated_at=ago(f.days_ago),
        )
        # a new fork copies its original's tags, like POST /community/forks
        if created[Skill.__tablename__] > skills_before:
            forked.tags = list(original.tags)
        skills[(title, f.owner)] = forked
        # Only record the fork for a skill that points at this original, so
        # a user's own skill with the same title is never turned into a fork.
        if forked.parent_skill_id == original.id:
            get_or_create(
                db, Fork, {"forked_skill_id": forked.id}, created,
                original_skill_id=original.id,
                user_id=owner.id,
                created_at=ago(f.days_ago),
            )

    for rater, skill_key, value in RATINGS:
        get_or_create(
            db, Rating,
            {"skill_id": skills[skill_key].id, "user_id": users[rater].id},
            created,
            value=value,
        )

    for username, skill_key in SAVED:
        get_or_create(
            db, SavedSkill,
            {"user_id": users[username].id, "skill_id": skills[skill_key].id},
            created,
        )

    for author, skill_key, content, hours_ago in COMMENTS:
        get_or_create(
            db, Comment,
            {
                "skill_id": skills[skill_key].id,
                "user_id": users[author].id,
                "content": content,
            },
            created,
            created_at=ago(hours=hours_ago),
            updated_at=ago(hours=hours_ago),
        )

    db.commit()
    return created


def main() -> None:
    if not settings.is_local:
        print(
            f"Seed skipped: ENVIRONMENT is {settings.environment!r}. Demo data "
            "with shared passwords is only added in development."
        )
        return

    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        created = seed(db)

    if created:
        summary = ", ".join(f"{table} {n}" for table, n in sorted(created.items()))
        print(f"Seed data added (development only): {summary}.")
    else:
        print("Seed data already present. Nothing added.")
    print(
        "Demo logins (development only, password in README): "
        + ", ".join(username for username, _ in USERS)
    )


if __name__ == "__main__":
    main()

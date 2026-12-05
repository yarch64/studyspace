"""full text indexes

Revision ID: 61a007ed9225
Revises: b1baaea64726
Create Date: 2026-12-06 01:29:12.009177

"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = '61a007ed9225'
down_revision: str | None = 'b1baaea64726'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        CREATE INDEX ix_notes_fts ON notes USING gin (
            to_tsvector(
                'russian',
                coalesce(title, '') || ' ' || coalesce(content, '')
            )
        )
        """
    )
    op.execute(
        """
        CREATE INDEX ix_rooms_fts ON rooms USING gin (
            to_tsvector(
                'russian',
                coalesce(title, '') || ' ' || coalesce(description, '')
            )
        )
        """
    )
    op.execute(
        """
        CREATE INDEX ix_discussions_fts ON discussions USING gin (
            to_tsvector(
                'russian',
                coalesce(title, '') || ' ' || coalesce(main_question, '') || ' '
                || coalesce(description, '')
            )
        )
        """
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_notes_fts")
    op.execute("DROP INDEX IF EXISTS ix_rooms_fts")
    op.execute("DROP INDEX IF EXISTS ix_discussions_fts")

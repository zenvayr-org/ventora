"""5.7 reporting/notifications: outbox status, notification preferences, user city

Revision ID: c57a00000002
Revises: b55a00000001
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = 'c57a00000002'
down_revision: Union[str, Sequence[str], None] = 'b55a00000001'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('outbox', sa.Column('status', sa.Text(), nullable=False,
                                      server_default='PENDING'))
    op.execute("UPDATE outbox SET status='DELIVERED' WHERE delivered_at IS NOT NULL")
    op.create_check_constraint('ck_outbox_status', 'outbox',
                               "status IN ('PENDING','DELIVERED','DEAD_LETTER')")
    op.add_column('users', sa.Column('city', sa.Text()))
    op.create_table(
        'notification_preferences',
        sa.Column('user_id', postgresql.UUID(as_uuid=True),
                  sa.ForeignKey('users.id'), primary_key=True),
        sa.Column('booking_updates', sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column('event_reminders', sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column('saved_event_alerts', sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column('organizer_news', sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False,
                  server_default=sa.text('now()')),
    )


def downgrade() -> None:
    op.drop_table('notification_preferences')
    op.drop_column('users', 'city')
    op.drop_constraint('ck_outbox_status', 'outbox', type_='check')
    op.drop_column('outbox', 'status')

"""5.5/5.6 payments, reviews, receipts, check-in attempts

Revision ID: b55a00000001
Revises: 9c7688a9e079
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = 'b55a00000001'
down_revision: Union[str, Sequence[str], None] = '9c7688a9e079'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('payment_attempts', sa.Column('hosted_checkout_url', sa.Text()))
    op.add_column('payment_attempts', sa.Column('failure_reason', sa.Text()))
    op.add_column('tickets', sa.Column('checkin_blocked', sa.Boolean(),
                                       nullable=False, server_default=sa.false()))
    op.add_column('refunds', sa.Column('requested_by', postgresql.UUID(as_uuid=True),
                                       sa.ForeignKey('users.id')))
    op.add_column('refunds', sa.Column('decided_by', postgresql.UUID(as_uuid=True),
                                       sa.ForeignKey('users.id')))
    op.add_column('refunds', sa.Column('decided_at', sa.DateTime(timezone=True)))
    op.add_column('refunds', sa.Column('provider_idempotency_key', sa.Text(), unique=True))
    op.add_column('refunds', sa.Column('updated_at', sa.DateTime(timezone=True),
                                       nullable=False, server_default=sa.text('now()')))
    op.create_table(
        'payment_reviews',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('order_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('orders.id')),
        sa.Column('payment_attempt_id', postgresql.UUID(as_uuid=True),
                  sa.ForeignKey('payment_attempts.id')),
        sa.Column('reason', sa.Text(), nullable=False),
        sa.Column('status', sa.Text(), nullable=False, server_default='OPEN'),
        sa.Column('amount_minor', sa.BigInteger()),
        sa.Column('currency', sa.CHAR(3)),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False,
                  server_default=sa.text('now()')),
        sa.Column('resolved_at', sa.DateTime(timezone=True)),
        sa.CheckConstraint("status IN ('OPEN','RESOLVED')", name='ck_review_status'),
        sa.PrimaryKeyConstraint('id'))
    op.create_index('payment_reviews_open_idx', 'payment_reviews', ['status', 'created_at'])
    op.create_table(
        'receipts',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('order_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('orders.id'),
                  nullable=False, unique=True),
        sa.Column('payment_attempt_id', postgresql.UUID(as_uuid=True),
                  sa.ForeignKey('payment_attempts.id')),
        sa.Column('reference', sa.Text(), nullable=False, unique=True),
        sa.Column('amount_minor', sa.BigInteger(), nullable=False),
        sa.Column('currency', sa.CHAR(3), nullable=False),
        sa.Column('issued_at', sa.DateTime(timezone=True), nullable=False,
                  server_default=sa.text('now()')),
        sa.PrimaryKeyConstraint('id'))
    op.create_table(
        'checkin_attempts',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('actor_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id'),
                  nullable=False),
        sa.Column('idempotency_key', sa.Text(), nullable=False),
        sa.Column('request_hash', sa.Text(), nullable=False),
        sa.Column('outcome', sa.Text(), nullable=False),
        sa.Column('ticket_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tickets.id')),
        sa.Column('occurrence_id', postgresql.UUID(as_uuid=True),
                  sa.ForeignKey('event_occurrences.id')),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False,
                  server_default=sa.text('now()')),
        sa.UniqueConstraint('actor_id', 'idempotency_key'),
        sa.PrimaryKeyConstraint('id'))


def downgrade() -> None:
    op.drop_table('checkin_attempts')
    op.drop_table('receipts')
    op.drop_table('payment_reviews')
    for col in ('updated_at', 'provider_idempotency_key', 'decided_at', 'decided_by',
                'requested_by'):
        op.drop_column('refunds', col)
    op.drop_column('tickets', 'checkin_blocked')
    op.drop_column('payment_attempts', 'failure_reason')
    op.drop_column('payment_attempts', 'hosted_checkout_url')
